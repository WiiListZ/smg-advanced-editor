// Where changes are saved: in the game's own files, with the originals kept elsewhere; in a folder made by
// this editor, whose files/ folder mirrors the disc; or in the files of a mod described by a Riivolution XML,
// which can be anywhere beside it.
import { addFiles, addLines, keepRegion, parseRiivolution } from '../formats/riivolution.js';

const slashes = (p) => String(p).replace(/\\/g, '/'), low = (p) => p.toLowerCase(), clean = (p) => slashes(p).replace(/^\/+|\/+$/g, '').replace(/^\.\//, '');
const parent = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/'))), safe = (p) => !p.split('/').some((x) => x === '..' || x.includes(':'));

/** Scripts in a folder that stands for the whole disc: they are of the mod, not of the disc. */
const SCRIPTS = /^scripts\/.*\.(lua|json)$/i;
/** The game's program. It is not among the files of the disc, but it can be changed like one. */
export const PROGRAM = 'main.dol';

export class FolderOverlay {
  constructor(disk, root) { this.disk = disk; this.root = slashes(root); this.key = this.root; this.files = new Map(); }
  async refresh() { this.files = new Map((await this.disk.list(`${this.root}/files`, true)).filter((f) => !f.dir).map((f) => [low(f.path), { path: f.path, abs: `${this.root}/files/${f.path}`, size: f.size, time: f.time }])); }
  /** Where the mod keeps what is not a file of the disc (its scripts). */
  get home() { return this.root; }
  target(path) { return this.files.get(low(path))?.abs || `${this.root}/files/${path}`; }
  /** Takes a changed file away, so that the game's own counts again. */
  async drop(path) { const f = this.files.get(low(path)); if (!f) return; await this.disk.remove(f.abs); this.files.delete(low(path)); }
  async finish() {}
}
/** The game itself is changed. root: a folder of the editor, with the originals of what was changed (originals/) and
 *  the names of the files that were added (added.json): with both of them everything can be put back. */
export class DirectOverlay extends FolderOverlay {
  direct = true; added = new Set();
  /** disc: the folder of the game. */
  constructor(disk, root, disc) { super(disk, root); this.disc = slashes(disc); }
  #at(path) { return path === PROGRAM ? `${this.disc}/sys/${path}` : `${this.disc}/files${path && '/'}${path}`; }
  #kept(path) { return `${this.root}/originals/${path}`; }
  async #copy(from, to) { if (this.disk.copy) { await this.disk.copy(from, to); return; } const d = await this.disk.read(from); if (!d) throw new Error(`${from} could not be read`); await this.disk.write(to, d); }
  // Read again before each change: another window of the editor may have added something.
  async #names() { const d = await this.disk.read(`${this.root}/added.json`).catch(() => null); try { return d ? JSON.parse(new TextDecoder().decode(d)) : []; } catch { return []; } }
  async #note(path, on) { const rest = (await this.#names()).filter((x) => low(x) !== low(path)); await this.disk.write(`${this.root}/added.json`, new TextEncoder().encode(JSON.stringify(on ? [...rest, path] : rest, null, 1))); if (on) this.added.add(low(path)); else this.added.delete(low(path)); }
  async refresh() {
    const kept = (await this.disk.list(`${this.root}/originals`, true).catch(() => [])).filter((f) => !f.dir), added = await this.#names(), dirs = new Map(), files = new Map(), ask = [];
    const look = async (path) => { const at = this.#at(path), dir = parent(at); if (!dirs.has(dir)) dirs.set(dir, new Map((await this.disk.list(dir).catch(() => [])).filter((f) => !f.dir).map((f) => [low(f.path), f]))); return dirs.get(dir).get(low(at.slice(dir.length + 1))); };
    for (const f of kept) { const now = await look(f.path); files.set(low(f.path), { path: f.path, abs: this.#at(f.path), size: now?.size || 0, time: now?.time || 0 }); if (now && now.size === f.size) ask.push(f.path); }
    this.added = new Set(); for (const path of added) { const now = await look(path); if (!now || files.has(low(path))) continue; this.added.add(low(path)); files.set(low(path), { path, abs: this.#at(path), size: now.size, time: now.time }); }
    // Put back by hand, or a fresh copy of the game: not changed any more.
    if (ask.length && this.disk.same) { const r = await this.disk.same(ask.map((p) => [this.#at(p), this.#kept(p)])); ask.forEach((p, i) => { if (r[i]) files.delete(low(p)); }); }
    this.files = files;
  }
  target(path) { return this.files.get(low(path))?.abs || this.#at(path); }
  /** Where the original of a changed file is; null when the game did not have it, undefined when it is not changed. */
  original(path) { const k = low(path), f = this.files.get(k); return !f ? undefined : this.added.has(k) ? null : this.#kept(f.path); }
  /** Before a file is written for the first time: its original is put aside. */
  async keep(path) {
    if (this.files.has(low(path))) return; const at = this.#at(path), name = low(at.slice(parent(at).length + 1)), has = async (where) => (await this.disk.list(where).catch(() => [])).some((f) => !f.dir && low(f.path) === name);
    // Another window may have been here first: what it kept is the original, not the file as it is now.
    if (await has(parent(this.#kept(path)))) return; if ((await this.#names()).some((x) => low(x) === low(path))) { this.added.add(low(path)); return; }
    if (await has(parent(at))) await this.#copy(at, this.#kept(path)); else await this.#note(path, true);
  }
  async drop(path) {
    const f = this.files.get(low(path)); if (!f) return;
    if (this.added.has(low(path))) { await this.disk.remove(f.abs); await this.#note(f.path, false); } else { await this.#copy(this.#kept(f.path), f.abs); await this.disk.remove(this.#kept(f.path)); }
    this.files.delete(low(path));
  }
  /** Files still kept apart, in files/ of the own folder: what the setting "keep apart" had saved there. */
  async waiting() { return (await this.disk.list(`${this.root}/files`, true).catch(() => [])).filter((f) => !f.dir).map((f) => f.path); }
  /** Puts what was kept apart into the game. The code of scripts stays out: only a mod can load it. */
  async moveIn(onStep = null) {
    const list = await this.waiting(); await this.refresh(); let n = 0;
    for (const path of list) {
      onStep?.(path, n++ / list.length); const from = `${this.root}/files/${path}`;
      if (!/^CustomCode\//i.test(path)) { const to = this.target(path); await this.keep(path); await this.#copy(from, to); this.files.set(low(path), { path, abs: to, size: 0, time: 0 }); }
      await this.disk.remove(from);
    }
    await this.refresh(); return list.length;
  }
  /** Takes the changes out of the game and keeps them apart; the game gets its originals back. What was changed in its program is not a file: whoever calls this writes it down. */
  async moveOut(onStep = null) {
    await this.refresh(); const list = [...this.files.values()]; let n = 0;
    for (const f of list) { onStep?.(f.path, n++ / list.length); if (f.path !== PROGRAM) await this.#copy(f.abs, `${this.root}/files/${f.path}`); await this.drop(f.path); }
    return list.length;
  }
}
export class XmlOverlay {
  /** backup: a folder where the first version of every file that gets replaced is kept. */
  constructor(disk, xmlPath, text, { backup = null, base = null } = {}) {
    this.disk = disk; this.xmlPath = slashes(xmlPath); this.key = this.xmlPath; this.text = text; this.backup = backup; this.base = base; this.mod = parseRiivolution(text); this.files = new Map(); this.folders = []; this.added = [];
    const dir = parent(this.xmlPath); this.dir = dir; this.root = /\/riivolution$/i.test(dir) ? parent(dir) : dir; this.slug = this.xmlPath.split('/').pop().replace(/\.xml$/i, '').replace(/[^\w-]+/g, '') || 'mod';
  }
  get game() { return /^RMG/i.test(this.mod.game) ? 'smg1' : /^SB4/i.test(this.mod.game) ? 'smg2' : null; }
  /** The patches the player gets, those of the chosen options first. */
  get patches() {
    const out = [], seen = new Set(); for (const o of this.mod.options) for (const p of o.patches) for (const x of this.mod.patches) if (x.id === p.id && !seen.has(x)) { seen.add(x); out.push({ ...x, params: p.params }); }
    return [...out, ...this.mod.patches.filter((x) => !seen.has(x)).map((x) => ({ ...x, params: {} }))];
  }
  // {$__region}, {$__gameid}, {$__maker} and the parameters of the options.
  #fill(s, params) { const all = { __region: this.region || this.mod.regions[0] || 'E', __gameid: this.mod.game.slice(0, 3), __maker: '01', ...params }; return String(s || '').replace(/\{\$([^}]+)\}/g, (m, k) => all[k] ?? ''); }
  // A path starting with / counts from the card's root; others from the patch's root, or from the XML's own folder.
  #places(patch, external) {
    const e = slashes(external); if (e.startsWith('/')) return [`${this.root}/${clean(e)}`];
    const r = slashes(this.#fill(patch.root, patch.params)), tail = clean(e), at = (b) => (tail && tail !== '.' ? `${b}/${tail}` : b);
    if (r.startsWith('/')) return [at(clean(r) ? `${this.root}/${clean(r)}` : this.root)]; if (r) return [at(`${this.dir}/${clean(r)}`), at(`${this.root}/${clean(r)}`)];
    return [at(this.dir), at(this.root)];
  }
  // The files are counted from the root of the card, the folder above "riivolution". Mods are often unpacked
  // with the XML and its files side by side instead: then the XML's own folder is the root.
  async #findRoot(list) {
    const above = /\/riivolution$/i.test(this.dir) ? parent(this.dir) : this.dir; if (above === this.dir) return; const wanted = new Set();
    for (const p of this.patches) { const r = slashes(this.#fill(p.root, p.params)); if (r.startsWith('/') && clean(r)) wanted.add(low(clean(r).split('/')[0])); for (const it of p.items) { const e = slashes(this.#fill(it.attrs.external, p.params)); if (e.startsWith('/') && clean(e)) wanted.add(low(clean(e).split('/')[0])); } }
    const has = async (dir) => (await list(dir)).some((f) => wanted.has(low(f.path))); this.root = !(await has(above)) && (await has(this.dir)) ? this.dir : above;
  }
  async refresh() {
    await this.#findRoot((dir) => this.disk.list(dir).catch(() => [])); const files = new Map(), folders = [], listed = new Map(), list = async (dir) => { if (!listed.has(dir)) listed.set(dir, await this.disk.list(dir, true).catch(() => [])); return listed.get(dir); };
    const siblings = async (abs) => (await list(parent(abs))).find((f) => !f.dir && low(f.path) === low(abs.slice(parent(abs).length + 1)));
    for (const p of this.patches) for (const it of p.items) {
      if ((it.tag !== 'file' && it.tag !== 'folder') || !it.attrs.external) continue;
      const disc = clean(this.#fill(it.attrs.disc, p.params)), external = this.#fill(it.attrs.external, p.params); if (!safe(disc) || !safe(clean(external))) continue;
      const places = this.#places(p, external);
      if (it.tag === 'file') {
        if (!disc || Number(it.attrs.offset || 0) || Number(it.attrs.fileoffset || 0)) continue; // a piece of a file cannot be edited on its own
        for (const abs of places) { const f = await siblings(abs); if (f && !files.has(low(disc))) { files.set(low(disc), { path: disc, abs, size: f.size, time: f.time }); break; } }
        continue;
      }
      for (const abs of places) {
        const all = await list(abs); if (!all.length) continue; const deep = it.attrs.recursive !== 'false';
        if (it.attrs.disc !== undefined) { folders.push({ disc, abs }); for (const f of all) if (!f.dir && (deep || !f.path.includes('/')) && (disc || !SCRIPTS.test(f.path))) { const path = disc ? `${disc}/${f.path}` : f.path; if (!files.has(low(path))) files.set(low(path), { path, abs: `${abs}/${f.path}`, size: f.size, time: f.time }); } }
        else if (this.base) { // no place on the disc: each file replaces the ones with its name
          const names = (this.names ??= new Map((await this.disk.list(`${this.base}/files`, true)).filter((f) => !f.dir).map((f) => [low(f.path.split('/').pop()), f.path])));
          for (const f of all) if (!f.dir) { const path = names.get(low(f.path.split('/').pop())); if (path && !files.has(low(path))) files.set(low(path), { path, abs: `${abs}/${f.path}`, size: f.size, time: f.time }); }
        }
        break;
      }
    }
    this.files = files; this.folders = folders.sort((a, b) => b.disc.length - a.disc.length); await this.#findScripts();
  }
  get home() { return this.kept || this.#newPlace(this.mod.patches[0]).abs; }
  /** The folders of this mod inside the root: those the XML names, and the ones they are in. The root itself can have other mods in it. */
  get own() { const out = []; for (const f of this.folders) for (let p = f.abs; low(p).startsWith(`${low(this.root)}/`) && !/\/riivolution$/i.test(p); p = parent(p)) if (!out.includes(p)) out.push(p); return out; }
  // Whoever made the mod may have put its scripts beside its files, and not where this editor would.
  async #findScripts() { this.kept = null; for (const at of [this.#newPlace(this.mod.patches[0]).abs, ...this.own]) if ((await this.disk.list(`${at}/scripts`, true).catch(() => [])).some((f) => !f.dir && /\.lua$/i.test(f.path))) { this.kept = at; return; } }
  /** Folders this mod keeps its files in: the only ones written to. */
  get places() { return [...new Set([this.xmlPath, ...this.folders.map((f) => f.abs), ...[...this.files.values()].map((f) => parent(f.abs)), this.#newPlace(this.mod.patches[0]).abs, this.home])]; }
  #newPlace(p) { const r = p ? slashes(this.#fill(p.root, {})) : ''; if (clean(r)) return { abs: this.#places({ ...p, params: {} }, '')[0], external: '' }; return { abs: `${this.dir}/${this.slug}`, external: r.startsWith('/') ? `${this.dir.slice(this.root.length + 1)}/${this.slug}/`.replace(/^\//, '') : `${this.slug}/` }; }
  /** Where a file of the disc goes. One the XML does not cover yet is added to it by finish(). */
  target(path) {
    const own = this.files.get(low(path)); if (own) return own.abs;
    const f = this.folders.find((x) => !x.disc || low(path).startsWith(`${low(x.disc)}/`)); if (f) return `${f.abs}/${path.slice(f.disc ? f.disc.length + 1 : 0)}`;
    const p = this.mod.patches[0], place = this.#newPlace(p); this.added.push({ disc: path, external: place.external + path }); return `${place.abs}/${path}`;
  }
  setText(text) { this.text = text; this.mod = parseRiivolution(text); this.added = []; }
  async finish() { if (!this.added.length) return; this.text = addFiles(this.text, this.mod.patches[0]?.id, this.added); this.mod = parseRiivolution(this.text); this.added = []; await this.disk.write(this.xmlPath, new TextEncoder().encode(this.text)); }
  /** Memory patches (<memory … />) the game needs, added to the XML once. */
  async patch(lines, over = false) { const items = this.mod.patches.flatMap((p) => p.items), have = new Set(items.filter((x) => x.tag === 'memory').map((x) => String(x.attrs.offset || '').toLowerCase())), add = lines.filter((l) => (/^\s*<savegame/i.test(l) ? !items.some((x) => x.tag === 'savegame') : over || !have.has((/offset=["']([^"']*)["']/i.exec(l)?.[1] || '').toLowerCase()))); if (!add.length) return 0; this.text = addLines(this.text, this.mod.patches[0]?.id, add); this.mod = parseRiivolution(this.text); await this.disk.write(this.xmlPath, new TextEncoder().encode(this.text)); return add.length; }
  /** Memory patches are of one region: from now on the XML is only shown with its discs. */
  async onlyRegion(region) { const next = keepRegion(this.text, region); if (next === this.text) return; this.setText(next); await this.disk.write(this.xmlPath, new TextEncoder().encode(next)); }
  /** Keeps the first version of a file about to be replaced. */
  async drop(path) { const f = this.files.get(low(path)); if (!f) return; await this.keep(path); await this.disk.remove(f.abs); this.files.delete(low(path)); }
  async keep(path) { const f = this.files.get(low(path)); if (!f || !this.backup) return; const to = `${this.backup}/${f.path}`, have = await this.disk.list(parent(to)).catch(() => []); if (!have.some((x) => low(x.path) === low(to.split('/').pop()))) { const d = await this.disk.read(f.abs); if (d) await this.disk.write(to, d); } }
}
