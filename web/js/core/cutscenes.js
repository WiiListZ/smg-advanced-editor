// The cutscenes of both games. One cutscene is seven small tables: the parts of its time line, parts
// that run beside them, and what happens when each part starts (camera, Mario, actors, sound, wipes).
import { buildBCSV, createTable, newRow } from '../formats/bcsv.js';
import { PLACES1, PLACES2 } from '../data/cutscene-places.js';
import { actionNumber } from '../data/cutscene-words.js';

export const TABLES = ['time', 'subpart', 'camera', 'player', 'action', 'sound', 'wipe'], TRACKS = ['camera', 'player', 'action', 'sound', 'wipe'];
const FILE = /demo(.+?)(time|subpart|player|camera|action|sound|wipe)\.bcsv$/i, NAMES = { time: 'Time', subpart: 'SubPart', camera: 'Camera', player: 'Player', action: 'Action', sound: 'Sound', wipe: 'Wipe' };
const TEXT = 6, INT = 0, COLUMNS = {
  time: [['PartName', TEXT], ['TotalStep', INT], ['SuspendFlag', INT], ['WaitUserInputFlag', INT, 2]], subpart: [['SubPartName', TEXT], ['SubPartTotalStep', INT], ['MainPartName', TEXT], ['MainPartStep', INT]],
  action: [['PartName', TEXT], ['CastName', TEXT], ['CastID', INT], ['ActionType', INT], ['PosName', TEXT], ['AnimName', TEXT]], camera: [['PartName', TEXT], ['CameraTargetName', TEXT], ['CameraTargetCastID', INT], ['AnimCameraName', TEXT], ['AnimCameraStartFrame', INT], ['AnimCameraEndFrame', INT], ['IsContinuous', INT]],
  player: [['PartName', TEXT], ['PosName', TEXT], ['BckName', TEXT], ['Visible', INT, 2]], sound: [['PartName', TEXT], ['Bgm', TEXT], ['SystemSe', TEXT], ['ActionSe', TEXT, 2], ['ReturnBgm', INT], ['BgmWipeoutFrame', INT], ['AllSoundStopFrame', INT, 2]], wipe: [['PartName', TEXT], ['WipeName', TEXT], ['WipeType', INT], ['WipeFrame', INT]],
};
/** Values of something just added. */
export const FRESH = { camera: { CameraTargetCastID: -1, AnimCameraStartFrame: -1, AnimCameraEndFrame: -1, IsContinuous: 0 }, player: { Visible: -1 }, action: { CastID: -1 }, sound: { ReturnBgm: 0, BgmWipeoutFrame: -1, AllSoundStopFrame: -1 }, wipe: { WipeName: 'フェードワイプ', WipeType: 1, WipeFrame: 60 } };

/** Every cutscene of the game: [{ id, sheet, zone, path, files, places: [[zone, name, galaxy]] }]. */
export async function listCutscenes(game) {
  const out = new Map(), v2 = game.id === 'smg2', add = (doc, path, zone) => { for (const f of doc.files) { const m = f.path.split('/').pop().match(FILE); if (!m) continue; const id = `${zone || ''}/${m[1].toLowerCase()}`; if (!out.has(id)) out.set(id, { id, sheet: m[1], zone, path, files: {}, places: [] }); out.get(id).files[m[2].toLowerCase()] = f.path; } };
  if (v2) {
    // Archives made here and not saved yet are only among the open ones.
    const paths = new Map((await game.list('StageData', true)).filter((f) => !f.dir && /Demo\.arc$/i.test(f.path)).map((f) => [`stagedata/${f.path}`.toLowerCase(), `StageData/${f.path}`])); for (const d of game.docs.values()) if (d.arc && /^StageData\/.*Demo\.arc$/i.test(d.path)) paths.set(d.path.toLowerCase(), d.path);
    for (const path of paths.values()) { const doc = await game.archive(path).catch(() => null); if (doc) add(doc, path, path.split('/').pop().replace(/Demo\.arc$/i, '')); }
  }
  else { const doc = await game.archive('ObjectData/DemoSheet.arc'); if (doc) add(doc, 'ObjectData/DemoSheet.arc', null); }
  for (const [sheet, zone, name, galaxy] of v2 ? PLACES2 : PLACES1) { const c = out.get(`${v2 ? zone : ''}/${sheet.toLowerCase()}`); if (c) { c.sheet = sheet; c.places.push([zone, name, galaxy]); } }
  return [...out.values()].filter((c) => c.files.time).sort((a, b) => a.sheet.localeCompare(b.sheet, 'en', { numeric: true }));
}
/** Does the original game play this scene in this zone? */
export const isOfTheGame = (game, sheet, zone) => (game.id === 'smg2' ? PLACES2 : PLACES1).some(([s, z]) => s.toLowerCase() === String(sheet).toLowerCase() && z === zone);
/** One cutscene, open for editing. */
export class Cutscene {
  constructor(game, item, doc) { this.game = game; this.item = item; this.doc = doc; }
  static async open(game, item) { const doc = await game.archive(item.path); return doc ? new Cutscene(game, item, doc) : null; }
  path(kind) {
    const found = this.doc.files.find((f) => { const m = f.path.split('/').pop().match(FILE); return m && m[2].toLowerCase() === kind && m[1].toLowerCase() === this.item.sheet.toLowerCase(); }); if (found) return found.path;
    return this.game.id === 'smg2' ? `csv/Demo${this.item.sheet}${NAMES[kind]}.bcsv` : `demo${this.item.sheet}${kind}.bcsv`.toLowerCase();
  }
  /** @returns {any} */
  table(kind) { return this.doc.table(this.path(kind)); }
  rows(kind) { return this.table(kind)?.rows || []; }
  get targets() { return [this.doc, ...TABLES.map((k) => this.table(k)).filter(Boolean)]; }
  // Makes a table the cutscene does not have; inside an edit.
  need(kind) {
    const v = this.game.id === 'smg2' ? 2 : 1; let t = this.table(kind); if (t) return t;
    this.doc.setFile(this.path(kind), buildBCSV(createTable(COLUMNS[kind].filter((c) => (c[2] || 1) <= v).map(([n, ty]) => [n, ty])))); t = this.table(kind); return t;
  }
  add(kind, values) { const t = this.need(kind), row = newRow(t, { ...FRESH[kind], ...(kind === 'action' ? { ActionType: actionNumber(this.game.id, 'talk') } : {}), ...values }); t.rows.push(row); t.touch(); return row; }
  remove(kind, row) { const t = this.table(kind), i = t?.rows.indexOf(row) ?? -1; if (i >= 0) { const part = row.PartName; t.rows.splice(i, 1); t.touch(); if (part) this.pruneUnusedSub(part); } }

  /** How many events or child sub-parts reference this part/sub-part name. */
  usedBy(name) {
    let n = 0;
    for (const k of TRACKS) for (const r of this.rows(k)) if (r.PartName === name) n++;
    for (const r of this.rows('subpart')) if (r.MainPartName === name) n++;
    return n;
  }
  /** Removes a sub-part once nothing references it anymore. */
  pruneUnusedSub(name) {
    const t = this.table('subpart'); if (!t) return;
    const i = t.rows.findIndex((r) => r.SubPartName === name);
    if (i < 0 || this.usedBy(name) > 0) return;
    t.rows.splice(i, 1); t.touch();
  }
  /** Finds the main part owning a part or sub-part name. */
  mainPartOf(name, layout = this.layout()) {
    let cur = layout.at(name);
    for (let i = 0; i < 8 && cur?.sub; i++) cur = cur.parent;
    return cur && !cur.sub ? cur : null;
  }
  /** Returns a PartName starting at `frame`: the main part at offset 0 (unless a custom length is asked), or a sub-part mid-part. */
  partForFrame(frame, length = null) {
    let l = this.layout();
    if (!l.parts.length) { this.addPart(0, 120, 'Step1'); l = this.layout(); }
    const f = Math.max(0, Math.min(Math.round(frame), Math.max(0, l.total - 1)));
    const part = l.parts.find((p) => f >= p.start && f < p.start + Math.max(1, p.length)) || l.parts.at(-1);
    const offset = Math.max(0, f - part.start);
    if (offset === 0 && (length == null || length === part.length)) return part.name;
    const sub = this.addSub(part.name, offset, Math.max(1, length ?? (part.length - offset)));
    return sub.SubPartName;
  }
  /** Moves an event freely to any `frame`, preserving custom duration and managing sub-parts behind the scenes. */
  moveEventToFrame(kind, row, frame, cameras = null, demo = '') {
    let l = this.layout();
    if (!l.parts.length) { this.addPart(0, 120, 'Step1'); l = this.layout(); }
    const f = Math.max(0, Math.min(Math.round(frame), Math.max(0, l.total - 1)));
    const part = l.parts.find((p) => f >= p.start && f < p.start + Math.max(1, p.length)) || l.parts.at(-1);
    const offset = Math.max(0, f - part.start), oldName = row.PartName;
    const oldSub = this.rows('subpart').find((r) => r.SubPartName === oldName);
    const ownSub = oldSub && this.usedBy(oldName) === 1;
    // A camera that stands still lasts until the next one and a wipe has a length of its own; everything else, a flight too, lasts as long as its part.
    const usesSubLen = kind !== 'wipe' && (kind !== 'camera' || !!row.AnimCameraName);
    const customLen = usesSubLen && ownSub && oldSub.SubPartTotalStep > 0 ? oldSub.SubPartTotalStep : null;
    const keepLen = customLen !== null && customLen !== part.length;
    // Sole user of a sub-part: shift in place unless landing at offset 0 with the part's exact length (or non-sub-length track).
    if (ownSub && (offset > 0 || keepLen)) {
      oldSub.MainPartName = part.name;
      oldSub.MainPartStep = offset;
      this.table('subpart')?.touch();
      return oldName;
    }
    const targetName = offset === 0 && !keepLen ? part.name : this.partForFrame(f, customLen);
    if (targetName === oldName) return targetName;
    row.PartName = targetName;
    this.table(kind)?.touch();
    if (kind === 'camera' && cameras && !row.AnimCameraName && oldName) {
      const stillUsed = this.rows('camera').some((r) => r !== row && r.PartName === oldName);
      const fromId = `e:${demo}[${oldName}]`, toId = `e:${demo}[${targetName}]`;
      if (!stillUsed && !cameras.rows.some((c) => c.id === toId)) {
        const cam = cameras.rows.find((c) => c.id === fromId);
        if (cam) { cam.id = toId; cameras.touch?.(); }
      }
    }
    if (oldName) this.pruneUnusedSub(oldName);
    return targetName;
  }
  /** Moves an event to another main part, keeping its relative offset inside the part (clamped to the new part's length). */
  moveEventToPart(kind, row, partName, cameras = null, demo = '') {
    const l = this.layout(), target = l.parts.find((p) => p.name === partName);
    if (!target) return row.PartName;
    const cur = l.at(row.PartName), oldMain = this.mainPartOf(row.PartName, l);
    const rel = cur && oldMain ? Math.max(0, cur.start - oldMain.start) : 0;
    const clamped = Math.min(rel, Math.max(0, target.length - 1));
    return this.moveEventToFrame(kind, row, target.start + clamped, cameras, demo);
  }
  /** Changes the length (in frames) of any event clip, creating or updating its own sub-part when needed. */
  resizeEvent(kind, row, length, cameras = null, demo = '') {
    const len = Math.max(1, Math.round(length));
    if (kind === 'wipe') { row.WipeFrame = len; this.table('wipe')?.touch(); return; }
    const l = this.layout(), cur = l.at(row.PartName), main = this.mainPartOf(row.PartName, l);
    if (!cur || !main) return;
    const offset = Math.max(0, cur.start - main.start), oldName = row.PartName;
    const oldSub = this.rows('subpart').find((r) => r.SubPartName === oldName);
    if (offset === 0 && len === main.length) {
      if (oldName === main.name) return;
      row.PartName = main.name; this.table(kind)?.touch();
      if (oldName) this.pruneUnusedSub(oldName);
      return;
    }
    if (oldSub && this.usedBy(oldName) === 1) {
      oldSub.SubPartTotalStep = len; this.table('subpart')?.touch();
      return;
    }
    const sub = this.addSub(main.name, offset, len);
    row.PartName = sub.SubPartName; this.table(kind)?.touch();
    if (kind === 'camera' && cameras && !row.AnimCameraName && oldName) {
      const stillUsed = this.rows('camera').some((r) => r !== row && r.PartName === oldName);
      const fromId = `e:${demo}[${oldName}]`, toId = `e:${demo}[${sub.SubPartName}]`;
      if (!stillUsed && !cameras.rows.some((c) => c.id === toId)) {
        const cam = cameras.rows.find((c) => c.id === fromId);
        if (cam) { cam.id = toId; cameras.touch?.(); }
      }
    }
    if (oldName) this.pruneUnusedSub(oldName);
  }
  /** Resets an event clip's length to match the remainder (or full span) of its main part, pruning any unneeded sub-part. */
  resetEventLength(kind, row, cameras = null, demo = '') {
    if (kind === 'wipe' || (kind === 'camera' && !row.AnimCameraName)) return;
    const l = this.layout(), cur = l.at(row.PartName), main = this.mainPartOf(row.PartName, l);
    if (!cur || !main) return;
    const offset = Math.max(0, cur.start - main.start);
    this.resizeEvent(kind, row, Math.max(1, main.length - offset), cameras, demo);
  }
  /** Every event across all tracks that occurs during a main part (at its start or inside it via sub-parts), in chronological order. */
  eventsInPart(part, layout = this.layout()) {
    return TRACKS.flatMap((k) => this.events(k, layout).filter((e) => this.mainPartOf(e.row.PartName, layout)?.row === part.row)).sort((a, b) => a.start - b.start);
  }

  /** Where everything is: { parts, subs, total, at(name) }, in frames (60 a second). */
  layout() {
    const parts = [], subs = [], where = new Map(); let at = 0;
    for (const row of this.rows('time')) { const p = { row, name: row.PartName, start: at, length: Math.max(0, row.TotalStep), index: parts.length }; parts.push(p); if (!where.has(p.name)) where.set(p.name, p); at += p.length; }
    let left = this.rows('subpart').slice();
    for (let pass = 0; left.length && pass < 8; pass++) left = left.filter((row) => { const main = where.get(row.MainPartName); if (!main) return true; const s = { row, name: row.SubPartName, start: main.start + Math.max(0, row.MainPartStep), length: Math.max(0, row.SubPartTotalStep), parent: main, sub: true }; subs.push(s); if (!where.has(s.name)) where.set(s.name, s); return false; });
    const lost = left.map((row) => ({ row, name: row.SubPartName, start: 0, length: row.SubPartTotalStep, parent: null, sub: true }));
    subs.sort((a, b) => a.start - b.start); const ends = []; for (const s of subs) { let lane = ends.findIndex((e) => e <= s.start); if (lane < 0) lane = ends.length; ends[lane] = s.start + Math.max(s.length, 1); s.lane = lane; }
    return { parts, subs, lost, lanes: ends.length, total: at, end: Math.max(at, ...subs.map((s) => s.start + s.length)), at: (name) => where.get(name) || null };
  }
  /** What a kind of track does: [{ row, start, length, part }]. Rows of parts that are gone come with part null. */
  events(kind, layout = this.layout()) {
    const list = this.rows(kind).map((row) => { const part = layout.at(row.PartName); return { row, kind, part, start: part?.start ?? 0, length: part?.length ?? 0 }; });
    if (kind === 'camera') { const s = list.filter((e) => e.part).sort((a, b) => a.start - b.start); s.forEach((e, i) => { const n = s.slice(i + 1).find((x) => x.start > e.start); const left = Math.max(1, (n ? n.start : layout.end) - e.start); e.length = e.row.AnimCameraName ? Math.max(1, Math.min(left, e.part.length || left)) : left; }); }
    return list;
  }
  names() { return new Set([...this.rows('time').map((r) => r.PartName), ...this.rows('subpart').map((r) => r.SubPartName)]); }
  freeName(base) { const have = this.names(); let n = 1; while (have.has(`${base}${n}`)) n++; return `${base}${n}`; }

  // ---- Changes; each is called inside one edit of the history
  addPart(at, length = 120, name = this.freeName('Step')) { const t = this.need('time'), row = newRow(t, { PartName: name, TotalStep: length }); t.rows.splice(at, 0, row); t.touch(); return row; }
  addSub(main, step, length = 60, name = this.freeName('Sub')) { const t = this.need('subpart'), row = newRow(t, { SubPartName: name, SubPartTotalStep: length, MainPartName: main, MainPartStep: step }); t.rows.push(row); t.touch(); return row; }
  movePart(from, to) { const t = this.table('time'), [row] = t.rows.splice(from, 1); t.rows.splice(to, 0, row); t.touch(); }
  /** A part takes what starts with it along; its camera too, when cameras is the zone's table. */
  removePart(name, cameras = null, demo = '') {
    const drop = (kind, test) => { const t = this.table(kind); if (!t) return; t.rows = t.rows.filter((r) => !test(r)); t.touch(); };
    for (const s of this.rows('subpart').filter((r) => r.MainPartName === name).map((r) => r.SubPartName)) if (s !== name) this.removePart(s, cameras, demo);
    drop('time', (r) => r.PartName === name); drop('subpart', (r) => r.SubPartName === name); for (const k of TRACKS) drop(k, (r) => r.PartName === name);
    if (cameras) cameras.rows = cameras.rows.filter((r) => r.id !== `e:${demo}[${name}]`);
  }
  rename(old, name, cameras = null, demo = '') {
    for (const k of ['time', ...TRACKS]) for (const r of this.rows(k)) if (r.PartName === old) r.PartName = name;
    for (const r of this.rows('subpart')) { if (r.SubPartName === old) r.SubPartName = name; if (r.MainPartName === old) r.MainPartName = name; }
    if (cameras) for (const r of cameras.rows) if (r.id === `e:${demo}[${old}]`) r.id = `e:${demo}[${name}]`;
  }
  /** Cuts a part in two at a frame; what started with it stays with the first half. */
  split(part, frame) {
    const t = this.table('time'), name = this.freeName(`${part.name} `), row = { ...part.row, PartName: name, TotalStep: part.length - frame, SuspendFlag: part.row.SuspendFlag }; part.row.TotalStep = frame; part.row.SuspendFlag = 0; t.rows.splice(part.index + 1, 0, row); t.touch();
    for (const r of this.rows('subpart')) if (r.MainPartName === part.name && r.MainPartStep >= frame) { r.MainPartName = name; r.MainPartStep -= frame; } return row;
  }
  /** Duplicates a part right after itself, along with its events and sub-parts. */
  duplicatePart(part) {
    const t = this.table('time'), name = this.freeName(`${part.name} `), copy = { ...part.row, PartName: name };
    t.rows.splice(part.index + 1, 0, copy); t.touch();
    const map = new Map([[part.name, name]]);
    for (const s of [...this.rows('subpart')].filter((r) => r.MainPartName === part.name)) {
      const subName = this.freeName(`${s.SubPartName} `);
      map.set(s.SubPartName, subName);
      const st = this.need('subpart'); st.rows.push({ ...s, SubPartName: subName, MainPartName: name }); st.touch();
    }
    for (const k of TRACKS) {
      const list = this.rows(k).filter((r) => map.has(r.PartName));
      if (!list.length) continue;
      const kt = this.need(k);
      for (const r of list) kt.rows.push({ ...r, PartName: map.get(r.PartName) });
      kt.touch();
    }
    return copy;
  }
  /** Duplicates a single event row in the same part. */
  duplicateEvent(kind, row) {
    const t = this.need(kind), copy = { ...row };
    const i = t.rows.indexOf(row);
    t.rows.splice(i >= 0 ? i + 1 : t.rows.length, 0, copy);
    t.touch();
    return copy;
  }
}
/** The parts a new cutscene begins with: [name, frames]. What happens in them is added where the galaxy is known. */
const STARTS = { blank: [], empty: [['Start', 180]] };
/** Makes the tables of a new cutscene in an archive, from another one or with the parts of a kind of scene. */
export function createCutscene(game, doc, sheet, like = null, template = 'empty') {
  const cut = new Cutscene(game, { sheet, path: doc.path, files: {}, zone: null, places: [] }, doc);
  if (like) { for (const k of TABLES) { const t = like.table(k); if (t) { doc.setFile(cut.path(k), buildBCSV(t)); cut.table(k); } } return cut; }
  for (const k of TABLES) cut.need(k);
  for (const [i, [name, frames]] of (STARTS[template] || STARTS.empty).entries()) cut.addPart(i, frames, name);
  return cut;
}
/** Gives a cutscene's tables another name; inside an edit. */
export function renameCutscene(cut, sheet) {
  const all = TABLES.filter((k) => cut.table(k)).map((k) => [k, cut.path(k), buildBCSV(cut.table(k))]), next = new Cutscene(cut.game, { ...cut.item, sheet }, cut.doc);
  for (const [, path] of all) cut.doc.removeFile(path); for (const [k, , data] of all) cut.doc.setFile(next.path(k), data); return next;
}
/** Takes a cutscene's tables away; inside an edit. */
export function dropCutscene(cut) { for (const k of TABLES) if (cut.table(k)) cut.doc.removeFile(cut.path(k)); }
/** Things that will not work in the game: [{ text, kind, row }]. */
export function problemsOf(cut, { actors = null, cameras = null, demo = '' } = {}) {
  const out = [], l = cut.layout(), seen = new Set(); for (const p of [...l.parts, ...l.subs]) { if (seen.has(p.name)) out.push({ text: `Two steps are called ${p.name}. Only the first one is found.`, row: p.row, kind: p.sub ? 'subpart' : 'time' }); seen.add(p.name); }
  for (const s of l.lost) out.push({ text: `The step ${s.row.MainPartName || '(none)'} this delay belongs to is missing.`, row: s.row, kind: 'subpart' });
  for (const k of TRACKS) for (const e of cut.events(k, l)) if (!e.part) out.push({ text: `Its step ${e.row.PartName || '(none)'} is missing, so it never happens.`, row: e.row, kind: k });
  if (cameras) for (const e of cut.events('camera', l)) if (e.part && !e.row.AnimCameraName && !cameras.rows.some((r) => r.id === `e:${demo}[${e.row.PartName}]`)) out.push({ text: 'The zone has no camera for this step.', row: e.row, kind: 'camera' });
  if (actors) for (const e of cut.events('action', l)) if (e.row.CastName && !actors.has(e.row.CastName)) out.push({ text: `No actor of this kind takes part in the cutscene.`, row: e.row, kind: 'action' });
  return out;
}
