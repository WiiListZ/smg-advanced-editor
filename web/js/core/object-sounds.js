// The sounds of the objects. Galaxy 2 has a table (ActionSound) that says, for every object, which effect
// is heard with which animation, action or call of its program. In both games an animation can also have a
// list of sounds beside it (.bas). Both are shown as one list here.
import { newRow, parseBCSV } from '../formats/bcsv.js';
import { buildBAS, GOES_ON, newBasSound, parseBAS } from '../formats/bas.js';
import { parseRARC } from '../formats/rarc.js';
import { PROGRAM_SOUNDS, WITH_ANIMATION_SOUNDS } from '../data/sound-objects.js';

const TABLE = 'AudioRes/Info/ActionSound.arc', INNER = 'ActionSound.bcsv', EFFECTS = 'ParticleData/Effect.arc';
/** Names the game can keep: those of this table and of the effects of the objects, each counted once. */
export const MOST_NAMES = 1280;
export const WHEN = { animation: 0, action: 1, asked: -1 };
/** Where a sound is heard: [value when it is heard once (one more when it goes on), title, explanation].
 *  @type {[number, string, string][]} */
export const PLACES = [[0, 'From the object', 'Louder when the camera is near it.'], [2, 'Everywhere', 'Always as loud, like the signals of the menus.'], [4, 'Surroundings', 'Part of the background, like wind and water.'], [10, 'From Mario', 'With the sounds Mario makes.'], [6, 'From the Wii Remote', 'Played by its small speaker.'], [8, 'Short tune', 'Stops the music for a moment.']];
export const placeOf = (type) => (type >= 10 ? 10 : type === 8 ? 8 : type & ~1);
const low = (s) => String(s).toLowerCase(), baseName = (p) => p.split('/').pop().replace(/\.[^.]+$/, '');
const CHANGE = { PitchChangeType: -1, VolumeChangeType: -1 };

/** The sounds of the objects of a game without their effects, for what copies an object; null in Galaxy 1. */
export const soundsOf = async (game) => { if (game.id !== 'smg2') return null; const s = await new ObjectSounds(game, null).load().catch(() => null); return s?.table ? s : null; };
export class ObjectSounds {
  constructor(game, sounds) { this.game = game; this.sounds = sounds; }
  async load() {
    this.arc = this.game.id === 'smg2' ? await this.game.archive(TABLE) : null; this.effects = new Set();
    if (this.arc) for (const f of (await this.game.archive(EFFECTS))?.files || []) if (/autoeffectlist/i.test(f.path)) for (const r of this.game.docs.get(EFFECTS.toLowerCase()).table(f.path).rows) if (r.GroupName) this.effects.add(low(r.GroupName));
    return this;
  }
  get table() { return this.arc?.table(INNER) || null; }
  /** Where the rows of every object are. The game reads the rows of an object up to the first of another one. */
  get runs() {
    const t = this.table; if (!t) return new Map(); if (this.at === this.arc.revision && this.kept) return this.kept; const out = new Map();
    for (let i = 0; i < t.rows.length;) { const name = t.rows[i].ObjName, k = low(name); let n = i + 1; while (n < t.rows.length && low(t.rows[n].ObjName) === k) n++; if (name && !out.has(k)) out.set(k, { name, first: i, rows: t.rows.slice(i, n) }); i = n; }
    this.at = this.arc.revision; return (this.kept = out);
  }
  /** Names that can still be added to the table. */
  get room() { if (!this.table) return 0; const all = new Set(this.effects); for (const k of this.runs.keys()) all.add(k); return Math.max(0, MOST_NAMES - all.size); }
  /** Can this object have rows in the table? */
  fits(name) { return !!this.table && (this.runs.has(low(name)) || this.effects.has(low(name)) || this.room > 0); }
  /** Every name with sounds: [{ name, count, program }]. */
  list() {
    const out = new Map(); for (const [k, r] of this.runs) out.set(k, { name: r.name, count: r.rows.length, program: r.name in PROGRAM_SOUNDS });
    for (const name of WITH_ANIMATION_SOUNDS[this.game.id]) if (!out.has(low(name))) out.set(low(name), { name, count: 0, program: false });
    for (const d of this.game.docs.values()) if (d?.files && /^ObjectData\//i.test(d.path) && d.files.some((f) => /\.bas$/i.test(f.path)) && !out.has(low(d.path.slice(11, -4)))) out.set(low(d.path.slice(11, -4)), { name: d.path.slice(11, -4), count: 0, program: false });
    return [...out.values()];
  }
  rowsOf(name) { return this.runs.get(low(name))?.rows || []; }
  archive(name) { return name in PROGRAM_SOUNDS ? Promise.resolve(null) : this.game.archive(`ObjectData/${name}.arc`).catch(() => null); }
  /** Every sound of an object: [{ key, when, trigger, effect, goesOn, start, end, joint, row | bas }]. end null: until the animation ends. doc: its archive. */
  of(name, doc = null) {
    const out = this.rowsOf(name).map((row, i) => ({ key: `row:${i}`, when: row.TriggerType === 0 ? 'animation' : row.TriggerType === 1 ? 'action' : 'asked', trigger: row.TriggerName, effect: row.SoundLabel, goesOn: row.SoundType % 2 === 1, start: Math.max(0, row.StartFrame), end: row.EndFrame > 0 ? row.EndFrame : null, joint: row.JointName, volume: 1, pitch: 1, row }));
    for (const f of doc?.files || []) if (/\.bas$/i.test(f.path)) { let list = []; try { list = parseBAS(f.data); } catch { /* not one of these files */ } list.forEach((s, i) => { const goesOn = !!(s.flags & GOES_ON); out.push({ key: `bas:${low(f.path)}:${i}`, when: 'animation', trigger: baseName(f.path), effect: this.sounds.effectOf(s.id)?.name || null, goesOn, start: s.start, end: goesOn && s.end !== s.start ? s.end : null, joint: '', volume: s.volume / 127, pitch: s.pitch || 1, bas: { path: f.path, index: i, sound: s } }); }); }
    return out;
  }
  /** A new row for an object, after its others. Returns the key of the new sound. */
  addRow(name, { when = 'animation', trigger, effect, goesOn = false, start = 0, end = null, place = 0 }) {
    return this.#insert(name, { ...CHANGE, TriggerName: trigger, SoundLabel: effect, StartFrame: Math.round(start), EndFrame: end === null ? -1 : Math.round(end), TriggerType: WHEN[when], SoundType: place + (goesOn ? 1 : 0) }, `New sound for ${name}`);
  }
  #insert(name, values, label) {
    const t = this.table; if (!t) throw new Error('Galaxy 1 has no table of these sounds'); if (!this.fits(name)) throw new Error(`The game keeps the sounds and effects of at most ${MOST_NAMES} names, and all are taken`);
    const run = this.runs.get(low(name)), at = run ? run.first + run.rows.length : t.rows.length, count = run?.rows.length || 0, row = newRow(t, { ...values, ObjName: run?.name || name });
    this.game.edit(label, [t], () => { t.rows.splice(at, 0, row); }); return `row:${count}`;
  }
  changeRow(row, values, label, merge = null) { const t = this.table; this.game.edit(label, [t], () => { Object.assign(row, values); }, merge); }
  /** A sound beside an animation, in the archive of the object. */
  addBas(name, doc, { trigger, effect, goesOn = false, start = 0, end = null }) {
    const id = this.sounds.effect(effect)?.id; if (id === undefined) throw new Error('This sound was not found');
    return this.#beside(doc, trigger, newBasSound(id, start, goesOn, goesOn ? end ?? start : start), `New sound for ${name}`);
  }
  #beside(doc, trigger, s, label) { const path = this.#basPath(doc, trigger), old = doc.file(path); return this.#write(doc, path, [...(old ? parseBAS(old.data) : []), s], s, label); }
  /** A sound to be put somewhere else. It stays as it is when the one it comes from changes. */
  copyOf(name, i) { return { of: low(name), game: this.game.id, when: i.when, trigger: i.trigger, effect: i.effect, goesOn: i.goesOn, start: i.start, lasts: i.end === null ? null : i.end - i.start, row: i.row ? { ...i.row } : null, sound: i.bas ? { ...i.bas.sound } : null }; }
  /** Puts a copied sound into an object, with everything it had: in the table when it comes from there, beside the animation otherwise,
   *  or where this object can have it. Returns its key. */
  paste(name, doc, c, { when = c.when, trigger = c.trigger, start = c.start } = {}, label = 'Paste a sound') {
    const effect = c.effect ? this.sounds.effect(c.effect) : null, from = Math.max(0, start), end = c.lasts === null ? null : Math.max(from + 1, from + c.lasts), beside = when === 'animation' && !!doc, inTable = this.fits(name) && (!!c.row || !beside);
    if (c.game !== this.game.id && !effect) throw new Error('This game does not have that sound'); if (!inTable && !beside) throw new Error('This object can only have sounds that go with an animation');
    if (!effect && !(inTable ? c.row : c.sound)) throw new Error('This sound was not found');
    // A part of another model is not a part of this one.
    if (inTable) return this.#insert(name, { ...(c.row || { ...CHANGE, SoundType: c.goesOn ? 1 : 0 }), SoundLabel: c.effect, TriggerName: trigger, TriggerType: WHEN[when], StartFrame: Math.round(from), EndFrame: end === null ? -1 : Math.round(end), ...(low(name) === c.of ? {} : { JointName: '' }) }, label);
    const s = { ...(c.sound || newBasSound(effect.id, from, c.goesOn)), start: from, end: c.goesOn && end !== null ? end : from }; if (effect) s.id = effect.id; return this.#beside(doc, trigger, s, label);
  }
  #basPath(doc, trigger) { const has = (re) => doc.files.find((f) => re.test(f.path) && low(baseName(f.path)) === low(trigger)), own = has(/\.bas$/i), move = has(/\.b(ck|ca)$/i); return own?.path || (move ? move.path.replace(/\.\w+$/, '.bas') : `${this.game.id === 'smg1' ? low(trigger) : trigger}.bas`); }
  // The sounds stand in the order they are heard: a sound can change its place in the list. Returns its new key.
  #write(doc, path, list, mine, label, merge = null) { const sorted = list.map((x, i) => [x, i]).sort((a, b) => a[0].start - b[0].start || a[1] - b[1]).map(([x]) => x); this.game.edit(label, [doc], () => { if (sorted.length) doc.setFile(path, buildBAS(sorted)); else doc.removeFile(path); }, merge); return mine ? `bas:${low(path)}:${sorted.indexOf(mine)}` : null; }
  changeBas(doc, { path, index }, values, label, merge = null) { const list = parseBAS(doc.file(path).data), s = list[index]; Object.assign(s, values); return this.#write(doc, path, list, s, label, merge); }
  /** Another animation for a sound that stands beside one. */
  moveBas(doc, { path, index }, trigger, label) { const list = parseBAS(doc.file(path).data), [s] = list.splice(index, 1), to = this.#basPath(doc, trigger); if (low(to) === low(path)) return `bas:${low(path)}:${index}`; const other = doc.file(to), all = [...(other ? parseBAS(other.data) : []), s].map((x, i) => [x, i]).sort((a, b) => a[0].start - b[0].start || a[1] - b[1]).map(([x]) => x); this.game.edit(label, [doc], () => { if (list.length) doc.setFile(path, buildBAS(list)); else doc.removeFile(path); doc.setFile(to, buildBAS(all)); }); return `bas:${low(to)}:${all.indexOf(s)}`; }
  remove(item, doc) {
    if (item.row) { const t = this.table; this.game.edit('Delete a sound', [t], () => { t.rows.splice(t.rows.indexOf(item.row), 1); }); return; }
    const list = parseBAS(doc.file(item.bas.path).data); list.splice(item.bas.index, 1); this.#write(doc, item.bas.path, list, null, 'Delete a sound');
  }
  /** The rows of an object for another name (a copy of it has none): { targets, fn }, or null when there is nothing to copy. full: no room for them. */
  copyFor(from, to) { const rows = this.rowsOf(from), t = this.table; if (!rows.length || this.runs.has(low(to))) return null; if (!this.fits(to)) return { targets: [], fn() {}, full: true }; return { targets: [t], fn: () => { t.rows.push(...rows.map((r) => ({ ...r, ObjName: to }))); }, full: false }; }
  /** Puts the game's own sounds of an object back. */
  async original(name, doc) {
    const targets = [], jobs = [], raw = this.table ? await this.game.readOriginal(TABLE) : null;
    if (raw) { const t = this.table, old = parseBCSV(parseRARC(raw).files.find((f) => low(f.path) === low(INNER)).data).rows, first = old.findIndex((r) => low(r.ObjName) === low(name)), was = []; for (let i = first; i >= 0 && i < old.length && low(old[i].ObjName) === low(name); i++) was.push(old[i]); targets.push(t); jobs.push(() => { const run = this.runs.get(low(name)), at = run ? run.first : t.rows.length; t.rows.splice(at, run?.rows.length || 0, ...was); }); }
    const arc = doc && !doc.created ? await this.game.readOriginal(doc.path) : null;
    if (arc) { const old = parseRARC(arc).files.filter((f) => /\.bas$/i.test(f.path)); targets.push(doc); jobs.push(() => { for (const f of doc.files.filter((x) => /\.bas$/i.test(x.path))) doc.removeFile(f.path); for (const f of old) doc.setFile(f.path, f.data); }); }
    if (targets.length) this.game.edit(`Original sounds of ${name}`, targets, () => jobs.forEach((j) => j()));
  }
}
