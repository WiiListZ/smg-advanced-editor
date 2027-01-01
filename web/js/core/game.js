// One of the two games on disk, seen through what was changed (overlay.js). Without a mod, saving writes into
// the game's own files and their originals are kept. With a mod open, a file is read from the mod when it is
// there and from the game otherwise, and saving only writes into the mod.
import { parseRARC, buildRARC, arcFile, isRARC } from '../formats/rarc.js';
import { endAtLoop } from '../formats/ast.js';
import { parseBCSV, buildBCSV, registerNames } from '../formats/bcsv.js';
import { parseText, buildText } from '../formats/text.js';
import { isYaz0 } from '../formats/yaz0.js';
import { History } from './history.js';
import { settleCameras, settleObjects } from './camera-columns.js';
import { gameArchives } from '../data/archives.js';

export const GAMES = {
  smg1: { id: 'smg1', name: 'Super Mario Galaxy', short: 'Galaxy 1', code: 'RMG' },
  smg2: { id: 'smg2', name: 'Super Mario Galaxy 2', short: 'Galaxy 2', code: 'SB4' },
};
export const REGIONS = { E: 'USA', P: 'Europe', J: 'Japan', K: 'Korea', W: 'Taiwan' };

// A table inside an archive, editable and undoable. Rows keep their identity through undo, so a
// selection made on them stays valid.
export class Table {
  constructor(doc, inner, data) { this.doc = doc; this.inner = inner; Object.assign(this, parseBCSV(data)); this.changed = false; }
  snapshot() { return { fields: this.fields, entrySize: this.entrySize, rows: this.rows.slice(), values: this.rows.map((r) => ({ ...r })) }; }
  restore(s) {
    this.fields = s.fields; this.entrySize = s.entrySize; this.rows = s.rows.slice();
    this.rows.forEach((r, i) => { for (const k in r) if (!(k in s.values[i])) delete r[k]; Object.assign(r, s.values[i]); });
  }
  touch() { this.changed = true; this.doc.touch(); }
  /** After an edit: a table of cameras or objects gets the columns its values need. */
  settle() { if (/cameraparam\.bcam$/i.test(this.inner)) settleCameras(this); else settleObjects(this); }
  has(name) { return this.fields.some((f) => f.name === name); }
  field(name) { return this.fields.find((f) => f.name === name) || null; }
  get key() { return `${this.doc.path}|${this.inner}`; }
}
class Messages {
  constructor(doc, inner, data) { this.doc = doc; this.inner = inner; Object.assign(this, parseText(data)); this.changed = false; }
  snapshot() { return this.messages.map((m) => ({ ...m })); }
  restore(s) { this.messages = s.map((m) => ({ ...m })); }
  touch() { this.changed = true; this.doc.touch(); }
}

export class Archive {
  constructor(game, path, arc) { this.game = game; this.path = path; this.arc = arc; this.tables = new Map(); this.texts = new Map(); this.dirty = false; this.revision = 0; /** Its files as they were when it was opened. */ this.opened = arc.files.map((f) => ({ ...f })); }
  snapshot() { return { files: this.arc.files.map((f) => ({ ...f })), folders: this.arc.folders.slice(), tables: new Map(this.tables), texts: new Map(this.texts) }; }
  restore(s) { this.arc.files = s.files.map((f) => ({ ...f })); this.arc.folders = s.folders.slice(); this.tables = new Map(s.tables); this.texts = new Map(s.texts); }
  touch() { this.dirty = true; this.revision++; this.game.touched.add(this); this.game.history?.noted(this); }
  get files() { return this.arc.files; }
  file(inner) { return arcFile(this.arc, inner); }
  #open(map, Kind, inner) {
    const key = inner.toLowerCase();
    if (!map.has(key)) { const f = this.file(inner); if (!f) return null; map.set(key, new Kind(this, f.path, f.data)); }
    return map.get(key);
  }
  /** @returns {Table} */
  table(inner) {
    // The table of the stars has a column for each zone: their names have to be known before it is read, whoever reads it first.
    if (/scenariodata\.bcsv$/i.test(inner) && !this.tables.has(inner.toLowerCase())) { const z = this.files.find((f) => /zonelist\.bcsv$/i.test(f.path)); if (z) registerNames(this.#open(this.tables, Table, z.path).rows.map((r) => r.ZoneName)); }
    return this.#open(this.tables, Table, inner);
  }
  text(inner) { return this.#open(this.texts, Messages, inner); }
  // Raw bytes of a file; anything parsed from it is dropped, so it is read again from the new bytes.
  setFile(inner, data) {
    const f = this.file(inner), key = inner.toLowerCase();
    if (f) f.data = data; else this.arc.files.push({ path: inner, data, flags: 0x11, id: 0 });
    this.tables.delete(key); this.texts.delete(key);
  }
  removeFile(inner) { const key = inner.toLowerCase(); this.arc.files = this.arc.files.filter((f) => f.path.toLowerCase() !== key); this.tables.delete(key); this.texts.delete(key); }
  flush() {
    for (const t of this.tables.values()) if (t.changed) { const f = this.file(t.inner); if (f) f.data = buildBCSV(t); t.changed = false; }
    for (const t of this.texts.values()) if (t.changed) { const f = this.file(t.inner); if (f) f.data = buildText(t); t.changed = false; }
  }
  build() { this.flush(); return buildRARC(this.arc); }
}
/** Bytes of files outside archives that stay in memory only because they were looked at. */
const LOOKED_AT = 300 * 1024 * 1024;
// A file outside any archive (music, movies…).
export class LooseFile {
  constructor(game, path, data) { this.game = game; this.path = path; this.data = data; /** As it was when it was opened. */ this.first = data; this.dirty = false; }
  get files() { return this.data ? [this] : []; }
  snapshot() { return this.data; }
  restore(s) { this.data = s; }
  touch() { this.dirty = true; this.game.touched.add(this); this.game.history?.noted(this); this.game.keep(this); }
  // Music ends where its loop does; here all of it stays, so that the end can still be moved further on.
  build() { return this.data && /\.ast$/i.test(this.path) ? endAtLoop(this.data) : this.data; }
}

export class Game {
  #alike = new Map();
  /** disk: { read(path) → Uint8Array|null, write(path, data), list(dir, deep) → [{path,size,dir,time}], remove(path) }.
   *  root: folder of the game, or null when only the mod's own files are there. overlay: where changes are saved.
   *  spare: another ObjectData folder, for the objects that neither of them has. behind: folder of a game whose files can be
   *  read but are not listed, while only some files of one's own are open (opened-files.js). */
  constructor({ id, region, root = null, overlay = null, spare = null, behind = null, disk, onChange = null }) {
    this.id = id; this.region = region; this.root = root; this.overlay = overlay; this.spare = spare; this.behind = behind; this.disk = disk; this.info = GAMES[id];
    this.docs = new Map(); this.touched = new Set(); this.listing = new Map(); this.history = new History(onChange);
    this.modFiles = new Set(); this.scripts = null;
    this.history.onSteps = () => this.settle();
    /** Galaxy Level Engine is in it: stars have colours and rules of their own. */
    this.engine = false;
  }
  get dirty() { return this.history.dirty; }
  async refreshMod() { await this.overlay?.refresh(); this.modFiles = new Set(this.overlay ? this.overlay.files.keys() : []); this.listing.clear(); }
  /** Bytes of a game file, the mod's copy first. Paths are relative to the disc's `files` folder. */
  async read(path) {
    const own = this.overlay?.files.get(path.toLowerCase());
    if (own) { const d = await (this.overlay.read ? this.overlay.read(own) : this.disk.read(own.abs)); if (d) return d; }
    return this.readOriginal(path);
  }
  /** Files of an archive as the game has it, or null. */
  async originalFiles(path) { const d = await this.readOriginal(path); return d ? parseRARC(d).files : null; }
  /** A file as it was before anything was changed. With a mod open: as the game set in the editor has it. */
  async readOriginal(path) {
    const kept = this.overlay?.direct ? this.overlay.original(path) : undefined; if (kept) return this.disk.read(kept);
    const from = this.root || this.behind, d = from && kept !== null ? await this.disk.read(`${from}/files/${path}`) : null; if (d || !this.spare || !/^objectdata\//i.test(path)) return d;
    return this.disk.read(`${this.spare}/${path.slice(11)}`);
  }
  /** Archives of ObjectData that are not the mod's, in lower case: "objectdata/coin.arc". */
  async originalObjects() {
    const out = new Set(); for (const dir of [this.root && `${this.root}/files/ObjectData`, this.spare]) if (dir) for (const f of await this.disk.list(dir).catch(() => [])) if (!f.dir) out.add(`objectdata/${f.path.toLowerCase()}`); if (this.overlay?.direct) for (const k of this.overlay.added) out.delete(k); return out;
  }
  async list(dir, deep = false) {
    const key = `${dir}|${deep}`;
    if (!this.listing.has(key)) {
      const seen = new Map(), from = dir ? `${dir.toLowerCase()}/` : '';
      if (this.spare && /^(objectdata)?$/i.test(dir)) { // the spare folder first: the game and the mod come over it
        if (!dir) seen.set('objectdata', { path: 'ObjectData', dir: true, size: 0, time: 0, mod: false });
        if (dir || deep) for (const f of await this.disk.list(this.spare).catch(() => [])) if (!f.dir) { const path = dir ? f.path : `ObjectData/${f.path}`; seen.set(path.toLowerCase(), { ...f, path, mod: false, spare: true }); }
      }
      if (this.root) for (const f of await this.disk.list(`${this.root}/files/${dir}`, deep)) seen.set(f.path.toLowerCase(), { ...f, mod: false });
      for (const f of this.overlay?.files.values() || []) {
        if (!f.path.toLowerCase().startsWith(from)) continue; const parts = f.path.slice(from.length).split('/');
        for (let i = 1; i < parts.length && (deep || i === 1); i++) { const p = parts.slice(0, i).join('/'); if (!seen.has(p.toLowerCase())) seen.set(p.toLowerCase(), { path: p, dir: true, size: 0, time: 0, mod: false }); }
        if (deep || parts.length === 1) { const p = parts.join('/'); seen.set(p.toLowerCase(), { path: p, dir: false, size: f.size, time: f.time, mod: !this.overlay.tree }); }
      }
      this.listing.set(key, [...seen.values()].sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true })));
    }
    return this.listing.get(key);
  }
  /** The files of a folder of the game behind what is open. */
  async listBehind(dir) { const key = `behind|${dir}`; if (!this.behind) return []; if (!this.listing.has(key)) this.listing.set(key, await this.disk.list(`${this.behind}/files/${dir}`).catch(() => [])); return this.listing.get(key); }
  async exists(path) {
    const open = this.docs.get(path.toLowerCase()); if (open?.created) return open.files.length > 0; // made here, or undone
    if (this.modFiles.has(path.toLowerCase())) return true;
    const cut = path.lastIndexOf('/'), name = path.slice(cut + 1).toLowerCase();
    const dir = cut < 0 ? '' : path.slice(0, cut); return (await this.list(dir)).some((f) => f.path.toLowerCase() === name) || (await this.listBehind(dir)).some((f) => f.path.toLowerCase() === name);
  }
  /** An archive for editing: the same object is given every time, so all editors share the changes. */
  async archive(path) {
    const key = path.toLowerCase(); if (this.docs.get(key) instanceof LooseFile) return null; // an .arc of another kind, open as it is
    if (!this.docs.has(key)) {
      const job = this.read(path).then((d) => (d ? new Archive(this, path, parseRARC(d)) : null));
      this.docs.set(key, job);
      try { const doc = await job; if (doc) this.docs.set(key, doc); else this.docs.delete(key); return doc; } catch (e) { this.docs.delete(key); throw new Error(`${path}: ${e.message}`); }
    }
    return this.docs.get(key);
  }
  // Only to look at (models of the 3D view): not kept in memory unless it is already being edited.
  async peek(path) {
    const open = await this.docs.get(path.toLowerCase());
    if (open) return open instanceof LooseFile ? null : open;
    const d = await this.read(path);
    return d ? new Archive(this, path, parseRARC(d)) : null;
  }
  async loose(path) {
    const key = path.toLowerCase();
    if (!this.docs.has(key)) { const d = await this.read(path); if (!d) return null; if (!this.docs.has(key)) this.docs.set(key, new LooseFile(this, path, d)); }
    const doc = this.docs.get(key); if (doc instanceof LooseFile) { this.docs.delete(key); this.docs.set(key, doc); this.#makeRoom(); } return doc;
  }
  // Movies have hundreds of megabytes: of the files that were only looked at, the ones not used for the longest time are let go.
  #makeRoom() {
    const free = [...this.docs].filter(([, d]) => d instanceof LooseFile && d.data && !d.dirty && !d.created && !d.outside); let sum = free.reduce((n, [, d]) => n + d.data.length, 0);
    for (const [k, d] of free.slice(0, -2)) { if (sum <= LOOKED_AT) break; if (this.history.has(d)) continue; sum -= d.data.length; this.docs.delete(k); }
  }
  /** Somebody still had a file that was let go, and changed it: it is the one everybody gets again. */
  keep(doc) { const key = doc.path.toLowerCase(); if (!this.docs.has(key) && !doc.outside) this.docs.set(key, doc); }
  /** An archive that does not exist yet, empty: fill it inside an edit, so that undo empties it again. */
  newArchive(path) {
    const name = path.split('/').pop().replace(/\.arc$/i, ''), old = this.docs.get(path.toLowerCase()); if (old?.created) return old;
    const doc = this.createArchive(path, { root: this.id === 'smg1' ? name.toLowerCase() : name, compressed: true, keepSync: true, files: [], folders: [] }); doc.created = true; return doc;
  }
  /** A loose file that does not exist yet: give it its data inside an edit; without data it is not there. */
  newLoose(path) { const old = this.docs.get(path.toLowerCase()); if (old instanceof LooseFile) { old.created = true; return old; } const doc = new LooseFile(this, path, null); doc.created = true; this.docs.set(path.toLowerCase(), doc); return doc; }
  createArchive(path, arc) { const doc = new Archive(this, path, arc); this.docs.set(path.toLowerCase(), doc); return doc; }
  edit(label, targets, fn, merge) { return this.history.edit(label, targets, fn, merge); }
  /** After an undo or a redo: files that are again as they were saved are not changed any more. */
  settle() { for (const d of [...this.touched]) if ((d instanceof Archive || d instanceof LooseFile) && !d.outside && this.history.knows(d) && this.history.differs((t) => t === d || t.doc === d) === false) { d.dirty = false; this.touched.delete(d); } }
  /** Is a file, as it is now, different from the one of the game? For archives what is inside counts, not how it is packed. */
  async differs(path) {
    const key = path.toLowerCase(), doc = this.docs.get(key), f = this.overlay?.files.get(key); if (!f && !doc?.dirty) return false; const sign = `${f?.size}|${f?.time}|${doc?.dirty ? doc.revision : ''}`, known = this.#alike.get(key); if (known?.sign === sign) return known.differs;
    const was = await this.originalFiles(path).catch(() => null), now = !was ? null : doc instanceof Archive ? (doc.flush(), doc.files) : parseRARC(await this.read(path)).files, old = was && new Map(was.map((x) => [x.path.toLowerCase(), x.data])), differs = !was || was.length !== now.length || !now.every((x) => { const o = old.get(x.path.toLowerCase()); return o && o.length === x.data.length && x.data.every((b, i) => b === o[i]); });
    this.#alike.set(key, { sign, differs }); return differs;
  }
  /** Writes every changed file into the game or the mod. Returns their paths. */
  async save(onProgress = null) { const done = []; try { return await this.#write(done, onProgress); } catch (e) { if (done.length) this.history.halfSaved(); throw e; } }
  async #write(done, onProgress) {
    const mod = this.overlay; if (!mod) throw new Error('No mod is open');
    const list = [...this.touched].sort((a, b) => !!b.gone - !!a.gone); // what goes first: a script that only changed the size of its letters has the same file
    mod.allows?.(list.filter((d) => !d.outside && !(d.created && !d.files.length)).map((d) => d.path)); // before anything is written
    for (const doc of list) {
      onProgress?.(doc.path, done.length, list.length);
      if (doc.outside) { if (doc.gone) await this.disk.remove(doc.outside); else await this.disk.write(doc.outside, doc.build()); doc.dirty = false; this.touched.delete(doc); done.push(doc.path); continue; }
      if (doc.created && !doc.files.length) { // a new archive whose making was undone
        await mod.drop(doc.path); this.modFiles.delete(doc.path.toLowerCase());
        doc.dirty = false; this.touched.delete(doc); continue;
      }
      await new Promise((r) => setTimeout(r, 0));
      if (mod.write) { await mod.write(doc.path, doc.build()); doc.dirty = false; this.touched.delete(doc); done.push(mod.nameOf(doc.path) || doc.path); continue; } // opened on its own
      // Undone after it was saved: the game gets its own file back, and nothing is changed any more.
      if (mod.direct && doc instanceof Archive && mod.original(doc.path) && !(await this.differs(doc.path))) { await mod.drop(doc.path); this.modFiles.delete(doc.path.toLowerCase()); doc.dirty = false; this.touched.delete(doc); done.push(doc.path); continue; }
      const data = doc.build(), abs = mod.target(doc.path); await mod.keep?.(doc.path); await this.disk.write(abs, data);
      mod.files.set(doc.path.toLowerCase(), { path: doc.path, abs, size: data.length, time: Date.now() });
      doc.dirty = false; this.touched.delete(doc); this.modFiles.add(doc.path.toLowerCase()); done.push(doc.path);
    }
    await mod.finish(); this.listing.clear(); this.history.markSaved();
    return done;
  }
  /** Writes a file straight to the disk, with nothing to undo: what the code is built into. */
  async put(path, data) { const mod = this.overlay, abs = mod.target(path); await mod.keep?.(path); await this.disk.write(abs, data); mod.files.set(path.toLowerCase(), { path, abs, size: data.length, time: Date.now() }); this.modFiles.add(path.toLowerCase()); this.docs.delete(path.toLowerCase()); await mod.finish(); this.listing.clear(); }
  /** Puts the originals back: the changes to these files are gone. */
  async takeOut(paths) { const mod = this.overlay; for (const p of paths) { await mod.drop(p); this.modFiles.delete(p.toLowerCase()); } this.forget(); }
  /** The same for some files only, in the middle of the work: what else is open stays, with its changes. */
  async removeOwn(paths) { const mod = this.overlay; for (const p of paths) { const k = p.toLowerCase(), doc = this.docs.get(k); await mod.drop(p); this.modFiles.delete(k); this.docs.delete(k); if (doc) this.touched.delete(doc); } this.listing.clear(); }
  // Drops everything read so far; the next reads come from disk again.
  forget() { this.docs.clear(); this.touched.clear(); this.listing.clear(); this.history.clear(); this.history.markSaved(); }
}
export const looksLikeArchive = (d) => isYaz0(d) || isRARC(d);

// ---- Which game is in a folder --------------------------------------------------------------
/** Finds the `files` + `sys` pair of a game at `dir` or up to two folders below it. */
export async function detectGame(disk, dir) {
  const probe = async (d) => {
    const boot = await disk.read(`${d}/sys/boot.bin`);
    const code = boot && boot.length > 6 ? String.fromCharCode(...boot.subarray(0, 6)) : '';
    const id = code.startsWith('RMG') ? 'smg1' : code.startsWith('SB4') ? 'smg2' : null;
    // A disc made with Galaxy Level Engine is a mod, not the game: SB3 in place of SB4, or the folder only the engine has.
    const top = (await disk.list(`${d}/files`)).map((f) => f.path.toLowerCase()), patched = code.startsWith('SB3') || top.includes('scenariodata');
    if (id || patched) return { id: id || 'smg2', region: code[3] || '?', code, root: d, whole: true, ...(patched ? { patched } : {}) };
    if (!top.includes('stagedata')) return null;
    // Without boot.bin the layout tells the two games apart: Galaxy 1 keeps each stage in one archive.
    const one = (await disk.list(`${d}/files/StageData`)).some((f) => !f.dir && /\.arc$/i.test(f.path));
    const langs = [...top, ...(await disk.list(`${d}/files/LocalizeData`)).map((f) => f.path.toLowerCase())], region = [['us', 'E'], ['eu', 'P'], ['jp', 'J'], ['kr', 'K'], ['as', 'W'], ['tw', 'W'], ['cn', 'W']].find(([k]) => langs.some((x) => new RegExp(`^${k}[a-z]{4,}`).test(x)))?.[1];
    return { id: one ? 'smg1' : 'smg2', region: region || '?', code: '', root: d, whole: top.length > 9 && top.includes('systemdata') };
  };
  dir = dir.replace(/[\\/]+$/, '').replace(/\\/g, '/');
  if (/\/files$/i.test(dir)) dir = dir.slice(0, -6);
  const found = [], look = async (d, depth) => {
    const g = await probe(d).catch(() => null);
    if (g) { found.push(g); return; }
    if (depth < 3) for (const f of await disk.list(d).catch(() => [])) if (f.dir && !/^(files|sys|update)$/i.test(f.path)) await look(`${d}/${f.path}`, depth + 1);
  };
  await look(dir, 0);
  return found;
}
/** Finds the ObjectData folders at `dir` or below it, and which game each is of: [{ dir, id, models }]. */
export async function findObjectData(disk, dir) {
  const found = [], look = async (d, depth) => {
    const list = await disk.list(d).catch(() => []), arcs = list.filter((f) => !f.dir && /\.arc$/i.test(f.path)).map((f) => f.path.slice(0, -4).toLowerCase());
    if (arcs.length && (depth === 0 || /\/objectdata$/i.test(d))) {
      // Each name only one of the games has counts for that game.
      const one = gameArchives('smg1'), two = gameArchives('smg2'), a = arcs.filter((n) => one.has(n) && !two.has(n)).length, b = arcs.filter((n) => two.has(n) && !one.has(n)).length, id = a > b ? 'smg1' : 'smg2', models = arcs.filter((n) => gameArchives(id).get(n)).length;
      if (models) { found.push({ dir: d, id, models }); return; }
    }
    if (depth < 4) for (const f of list) if (f.dir && !/^(sys|update|stagedata|audiores|layoutdata|particledata)$/i.test(f.path)) await look(`${d}/${f.path}`, depth + 1);
  };
  await look(dir.replace(/\\/g, '/').replace(/\/+$/, ''), 0);
  return found;
}
