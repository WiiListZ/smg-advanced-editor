// The effects that follow the chord of the music: the arpeggio of a Launch Star, coins, flip panels. Their notes
// are in AudioRes/Info/JaiMe.arc; the chords and the beats of each track in JaiChord.arc and JaiSeq.arc.
import { buildMusicalEffects, OP, parseMusicalEffects, partsOf, settingOf, stepsOf, writeNote } from '../formats/musical-effect.js';
import { buildChords, Harmony, parseChords, parseRhythm, PLAIN } from '../formats/chords.js';
import { BEATS, CHORDS } from './songs.js';
import { playEffect } from './arpeggio-player.js';
import { isYaz0, yaz0Decompress } from '../formats/yaz0.js';
import { byNumber, parseRARC } from '../formats/rarc.js';

const FILE = 'AudioRes/Info/JaiMe.arc', NO_CHORDS = 0xffff, ending = (files, ext) => files.find((f) => f.path.toLowerCase().endsWith(ext));
const open = (d) => (isYaz0(d) ? yaz0Decompress(d) : d);
const read = (files) => { const bme = ending(files, '.bme'), bmt = ending(files, '.bmt'); if (!bme || !bmt) throw new Error('The musical effects of the game were not found'); return parseMusicalEffects(bme.data, bmt.data); };
export const MOST_PARTS = 8, MOST_STEPS = 128;
// A note that falls together with a new chord still takes the old one (heard in Galaxy 2): seconds after it from which the new one counts.
const LATE = 0.002;
export class Arpeggios {
  constructor(game, music) { this.game = game; this.music = music; this.songs = new Map(); }
  async load() {
    this.doc = await this.game.archive(FILE); if (!this.doc) throw new Error('The musical effects of the game were not found');
    [this.chordDoc, this.beatDoc] = await Promise.all([CHORDS, BEATS].map((p) => this.game.archive(p).catch(() => null))); await this.music.beside?.load(); return this;
  }
  /** Always what the file says now. */
  get effects() { const now = ending(this.doc.files, '.bme').data, table = ending(this.doc.files, '.bmt').data; if (this.now !== now || this.tableNow !== table) { this.kept = read(this.doc.files); this.now = now; this.tableNow = table; } return this.kept; }
  effect(name) { return this.effects.find((e) => e.name === name) || null; }
  #write(label, list, merge = null, more = [], also = null) { const bme = ending(this.doc.files, '.bme'), bmt = ending(this.doc.files, '.bmt'), out = buildMusicalEffects(list, bme.data); this.game.edit(label, [this.doc, ...more], () => { this.doc.setFile(bme.path, out.bme); this.doc.setFile(bmt.path, out.bmt); also?.(); }, merge); }
  /** fn: gets the effect, gives the one to keep. */
  change(name, label, fn, merge = null) { this.#write(label, this.effects.map((e) => (e.name === name ? fn(e) : e)), merge && `arpeggio:${name}:${merge}`); }
  set(name, values, label, merge) { this.change(name, label, (e) => ({ ...e, ...values }), merge); }
  /** Changes the commands of one part: fn gets them and gives the new ones. */
  setPart(name, slot, fn, label, merge) { this.change(name, label, (e) => ({ ...e, code: e.code.map((c) => (c.op === OP.open && c.args[0] === slot ? { ...c, part: fn(c.part) } : c)) }), merge); }
  /** As setPart, for changes that leave more than one note: an effect that had only one gets a speed, or they would all be heard at once. */
  setNotes(name, slot, fn, label, merge) { this.change(name, label, (e) => paced({ ...e, code: e.code.map((c) => (c.op === OP.open && c.args[0] === slot ? { ...c, part: fn(c.part) } : c)) }), merge); }
  /** Returns the number of the new part. */
  addPart(name, part, label = 'New part') {
    const used = partsOf(this.effect(name)).map((p) => p.args[0]), slot = Array.from({ length: MOST_PARTS }, (_, i) => i).find((i) => !used.includes(i)); if (slot === undefined) throw new Error(`An effect has at most ${MOST_PARTS} parts`);
    this.change(name, label, (e) => { const last = e.code.findLastIndex((c) => c.op === OP.open), i = last < 0 ? e.code.length - 1 : last + 1; return paced({ ...e, code: [...e.code.slice(0, i), { op: OP.open, args: [slot], part }, ...e.code.slice(i)] }); }); return slot;
  }
  removePart(name, slot) { this.change(name, 'Delete a part', (e) => ({ ...e, code: e.code.filter((c) => c.op !== OP.open || c.args[0] !== slot) })); }
  /** How fast its notes follow each other: a kind of beat, or 6 for effects that start at once with a single note. */
  paceOf(e) { return settingOf(e.code || [], OP.pace, true)?.[0] ?? 6; }
  setPace(name, kind) { this.change(name, 'Speed of the notes', (e) => withPace(e, kind)); }
  /** A new effect with the notes of another one, for scripts: the game finds effects by their names. also: changes other files (more) in the same step. */
  copy(from, name, more = [], also = null) { const e = this.effect(from); if (!e?.code) throw new Error('This effect cannot be copied'); if (this.effect(name)) throw new Error('There is already an effect with this name'); this.#write('New musical effect', [...this.effects, { ...e, name }], null, more, also); }
  remove(name, more = [], also = null) { this.#write('Delete a musical effect', this.effects.filter((e) => e.name !== name), null, more, also); }
  isOwn(name) { return /^ME_OWN_/.test(name); }
  async #originals() { const raw = await this.game.readOriginal(FILE); if (!raw) throw new Error('The game folder is needed for the original effect'); return read(parseRARC(raw).files); }
  /** The names of the effects that are not as on the disc. */
  async changed() {
    if (!this.doc.dirty && !this.game.modFiles?.has(FILE.toLowerCase())) return new Set(); const text = (e) => JSON.stringify({ ...e, at: 0 }), old = new Map((await this.#originals().catch(() => [])).map((e) => [e.name, text(e)]));
    return new Set(this.effects.filter((e) => old.has(e.name) && old.get(e.name) !== text(e)).map((e) => e.name));
  }
  async original(name) { const old = (await this.#originals()).find((e) => e.name === name); if (!old?.code) throw new Error('The game has no effect with this name'); this.change(name, 'Original effect', () => old); }

  // ---- The music under it
  #besideOf(id) { const m = this.music, row = m.multi?.rows.find((r) => r.MultiBgmName === id), x = m.songs.get(row?.BgmName || String(id).replace(/^(MBGM|STM)_/, 'BGM_')); return !x || x.chords === NO_CHORDS ? null : x; }
  /** The number of the chord list of a track, or null when it has none: then the game plays an ordinary sound instead. */
  #listOf(id) { return this.#besideOf(id)?.chords ?? null; }
  hasChords(id) { return !!id && !!this.chordDoc && this.#listOf(id) !== null; }
  /** The chords of a track and the sequence that says when each of them comes: { file, beats }, or null. */
  #filesOf(id) {
    const x = id && this.chordDoc && this.beatDoc ? this.#besideOf(id) : null, file = x && byNumber(this.chordDoc.arc, x.chords); if (!file) return null;
    const beats = byNumber(this.beatDoc.arc, x.sequence); return beats ? { file, beats } : null;
  }
  /** { tempo, marks, end, moments: [{ time, until, chord, harmony, number: its place among the chords of the track }], harmonyAt }, or null. */
  harmonyOf(id) {
    const files = this.#filesOf(id); if (!files) return null; const { file, beats } = files, kept = this.songs.get(id); if (kept && kept.from[0] === file.data && kept.from[1] === beats.data) return kept.song;
    const { chords, scales } = parseChords(file.data), r = parseRhythm(open(beats.data)), all = r.changes.filter((c) => chords[c.chord]).map((c) => ({ time: c.time ? c.time + LATE : 0, until: r.end, number: c.chord, chord: chords[c.chord], harmony: new Harmony(chords[c.chord], scales[c.scale] || PLAIN.scale) }));
    // A new scale alone is not another moment: the chord goes on.
    const moments = all.filter((m, i) => !i || m.number !== all[i - 1].number); moments.forEach((m, i) => { if (moments[i + 1]) m.until = moments[i + 1].time; }); const song = moments.length && r.marks[0].length ? { tempo: r.tempo, marks: r.marks, end: r.end, moments, harmonyAt: (t) => (all.findLast((m) => m.time <= t) || all[0]).harmony } : null;
    this.songs.set(id, { from: [file.data, beats.data], song }); return song;
  }
  /** The tracks that have the chords of this one, itself too. */
  tracksLike(id) { const n = this.#listOf(id); return n === null ? [id] : this.music.list().map((t) => t.id).filter((x) => this.#listOf(x) === n); }
  /** Gives a moment of a track another chord, as makeChord writes them: on the disc each moment has one of its own. everywhere: also wherever else the track has the same one. The music stays as it is: only the effects follow the new chord. */
  setChord(id, moment, chord, everywhere = false, merge = null) {
    const file = this.#filesOf(id)?.file, all = this.harmonyOf(id)?.moments, m = all?.[moment]; if (!m) return; const { chords, scales } = parseChords(file.data); for (const x of all) if (x.number === m.number || (everywhere && String(x.chord) === String(m.chord))) chords[x.number] = chord;
    this.game.edit('Chord of the music', [this.chordDoc], () => this.chordDoc.setFile(file.path, buildChords({ chords, scales })), merge && `chord:${id}:${merge}`);
  }
  async #oldChords(id) { const file = this.#filesOf(id)?.file; if (!file) return null; const raw = await this.game.readOriginal(CHORDS); if (!raw) throw new Error('The game folder is needed for the original chords'); return { file, old: parseRARC(raw).files.find((f) => f.path === file.path)?.data }; }
  /** Are the chords of a track not those of the disc? */
  async chordsChanged(id) { if (!this.chordDoc?.dirty && !this.game.modFiles?.has(CHORDS.toLowerCase())) return false; const x = await this.#oldChords(id).catch(() => null); return !!x?.old && String(x.file.data) !== String(x.old); }
  async originalChords(id) { const x = await this.#oldChords(id); if (x?.old) this.game.edit('Original chords', [this.chordDoc], () => this.chordDoc.setFile(x.file.path, x.old)); }
}
const withPace = (e, kind) => { const bare = e.code.filter((c) => c.op !== OP.pace && c.op !== OP.start); return { ...e, code: [{ op: OP.start, args: [kind] }, ...(kind === 6 ? [] : [{ op: OP.pace, args: [kind] }]), ...bare] }; };
/** Does a part of it have more than one step? */
export const hasSteps = (e) => partsOf(e).some((c) => stepsOf(c.part).filter((s) => s.kind !== 'other').length > 1);
const paced = (e) => (settingOf(e.code, OP.pace, true) || !hasSteps(e) || partsOf(e).some((c) => c.part.some((x) => x.op === OP.pace)) ? e : withPace(e, 3));
/** C major at 120 beats a minute, for when no music is chosen. */
export const plainSong = () => { const harmony = new Harmony(PLAIN.chord, PLAIN.scale), marks = [1, 0.5, 0.25, 1 / 6, 1 / 3].map((k) => Array.from({ length: Math.ceil(16 / k) }, (_, i) => i * k / 2)); return { tempo: 120, marks, end: 8, moments: [{ time: 0, until: 8, chord: PLAIN.chord, harmony }], harmonyAt: () => harmony }; };

// ---- Changing the steps of a part: each of these gives the new commands
const loudness = (v) => Math.max(1, Math.min(127, Math.round(v))), put = (code, index, ...made) => [...code.slice(0, index), ...made, ...code.slice(index + 1)], firstStep = (code) => { const i = code.findIndex((c) => c.op === OP.note || c.op === OP.rest); return i < 0 ? code.length - 1 : i; };
/** The next note after one: a step of the chord up from the last note. */
export const FRESH = { from: 'last', tones: [], mix: false, key: 60, slot: 0, by: 1, unit: 'chord', moves: true, random: false };
export const newRest = () => ({ op: OP.rest, args: [] });
export const newNote = (n = FRESH, velocity = 110) => ({ op: OP.note, args: [loudness(velocity)], note: writeNote(n) });
export const setStep = (code, index, command) => put(code, index, command);
export const setVelocity = (code, index, v) => put(code, index, { ...code[index], args: [loudness(v)] });
export const insertStep = (code, index, command) => [...code.slice(0, index), command, ...code.slice(index)];
export const removeStep = (code, index) => put(code, index);
const nextNote = (steps, at) => steps.slice(at + 1).find((x) => x.kind === 'note');
/** Moves one note by some of its own steps, or by semitones when it is always the same one. The next note goes back by as many, so that the others stay where they are; not when all is true. */
export function shiftNote(code, index, by, all = false) {
  const steps = stepsOf(code), at = steps.findIndex((s) => s.index === index), s = steps[at]; if (!s?.note || s.note.random || !by) return code; if (s.note.from === 'fixed' && !s.note.moves) return put(code, index, newNote({ ...s.note, key: Math.max(0, Math.min(127, s.note.key + by)) }, s.velocity)); const out = put(code, index, newNote({ ...s.note, moves: true, by: s.note.by + by }, s.velocity)); if (all) return out;
  const next = nextNote(steps, at); return next?.note && next.note.from === 'last' && !next.note.random && next.note.unit === s.note.unit ? put(out, next.index, newNote({ ...next.note, moves: true, by: next.note.by - by }, next.velocity)) : out;
}
/** Where a note can go: [{ by, key }], for the notes shiftNote gives. options: those of playEffect. */
export function reachOf(effect, slot, index, all, options, most = 24) {
  const out = []; for (let by = -most; by <= most; by++) { const code = (effect.code || []).map((c) => (c.op === OP.open && c.args[0] === slot ? { ...c, part: shiftNote(c.part, index, by, all) } : c)), n = playEffect({ ...effect, code }, { ...options, memory: new Map(options.memory) }).notes.find((x) => x.slot === slot && x.index === index); if (n) out.push({ by, key: n.key }); }
  return out;
}
/** A note becomes a rest. The one after it starts from where this one did, so that the others stay as they are. */
export function silence(code, index) {
  const steps = stepsOf(code), at = steps.findIndex((s) => s.index === index), n = steps[at]?.note, next = nextNote(steps, at), out = put(code, index, newRest()); if (!n || !next?.note || next.note.from !== 'last' || next.note.random || n.random) return out;
  if (n.from === 'last') return n.moves && n.unit !== next.note.unit ? out : put(out, next.index, newNote({ ...next.note, moves: true, by: n.by + next.note.by }, next.velocity));
  return n.moves && n.unit !== next.note.unit ? out : put(out, next.index, newNote({ ...n, unit: next.note.unit, moves: n.moves || next.note.moves, by: n.by + next.note.by }, next.velocity));
}
/** Ready patterns: [title, how each note goes from the one before it].
 *  @type {Record<string, [string, (i: number, n: number) => number]>} */
export const PATTERNS = { up: ['Up', () => 1], down: ['Down', () => -1], updown: ['Up and down', (i, n) => (i < Math.ceil(n / 2) ? 1 : -1)], downup: ['Down and up', (i, n) => (i < Math.ceil(n / 2) ? -1 : 1)], wave: ['Two up, one down', (i) => (i % 3 === 0 ? -1 : 1)], zigzag: ['Zigzag', (i) => (i % 2 ? 2 : -1)] };
/** Fills a part with a pattern of so many notes, from the root of the chord. */
export const fillPattern = (code, id, count, unit = 'chord') => [...code.slice(0, firstStep(code)), ...Array.from({ length: count }, (_, i) => newNote(i ? { ...FRESH, unit, by: PATTERNS[id][1](i, count) } : { ...FRESH, from: 'chord', tones: [2], by: 0, moves: false }, 100 + (i % 4) * 7)), { op: OP.end, args: [] }];
/** The same part again, later and softer, as the stars of the game have. */
export const echoOf = (code, rests = 6, volume = 0.5) => { const i = firstStep(code); return [...code.slice(0, i), ...Array.from({ length: rests }, newRest), ...code.slice(i).map((c) => (c.op === OP.note ? { ...c, args: [loudness(c.args[0] * volume)] } : c))]; };
