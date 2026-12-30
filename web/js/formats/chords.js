// The harmony of the music. Beside each track the game plays a sequence without sound, which marks the beats
// (AudioRes/Seqs/JaiSeq.arc) and says which chord and which scale of a list (AudioRes/Info/JaiChord.arc) the
// music has at each moment. Effects like the arpeggio of a Launch Star take their notes and their time from there.
const NONE = 0x7f, view = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength);
/** { chords: [[bass, root, and up to six more notes]], scales: [{ up, down }] } — notes from 0 (C) to 11 (B). */
export function parseChords(d) {
  if (String.fromCharCode(...d.subarray(4, 8)) !== 'CITS') throw new Error('This is not a list of chords'); const v = view(d), n = v.getUint16(12), m = v.getUint16(14), at = (i) => v.getUint32(16 + i * 4), notes = (o, count) => [...d.subarray(o, o + count)];
  return { chords: Array.from({ length: n }, (_, i) => notes(at(i), 8)), scales: Array.from({ length: m }, (_, i) => ({ up: notes(v.getUint32(at(n + i)), 12), down: notes(v.getUint32(at(n + i) + 4), 12) })) };
}
/** The file again, with these chords and scales. */
export function buildChords({ chords, scales }) {
  const n = chords.length, m = scales.length, first = 16 + (n + m) * 4, after = first + n * 8, size = after + m * 32, d = new Uint8Array((size + 31) & ~31), v = view(d); d.set([0x43, 0x49, 0x54, 0x53], 4); v.setUint32(8, size); v.setUint16(12, n); v.setUint16(14, m);
  chords.forEach((c, i) => { v.setUint32(16 + i * 4, first + i * 8); d.set(c, first + i * 8); }); scales.forEach((s, i) => { const o = after + i * 32; v.setUint32(16 + (n + i) * 4, o); v.setUint32(o, o + 8); v.setUint32(o + 4, o + 20); d.set(s.up, o + 8); d.set(s.down, o + 20); }); return d;
}
/** A chord from its lowest note, its root and the notes it is made of, all from 0 (C) to 11 (B), or null when it has too many of them. */
export function makeChord(bass, root, notes) {
  const left = [...new Set(notes.map(mod))].filter((x) => x !== mod(root)).sort((a, b) => mod(a - root) - mod(b - root)), main = [mod(root)]; for (const [low, high] of [[3, 5], [6, 8], [9, 11]]) { const i = left.findIndex((x) => mod(x - root) >= low && mod(x - root) <= high); if (i >= 0) main.push(...left.splice(i, 1)); }
  // The notes that are not a third, a fifth or a seventh have three places of their own, but any other free one will do.
  while (main.length < 4 && left.length > 3) main.push(left.shift()); if (left.length > 3) return null; const fill = (list, n) => [...list, ...Array(n - list.length).fill(NONE)]; return [mod(bass), ...fill(main, 4), ...fill(left, 3)];
}
/** The usual kinds of chord: [name, notes above the root].
 *  @type {[string, number[]][]} */
export const KINDS = [['Major', [4, 7]], ['Minor', [3, 7]], ['Seventh', [4, 7, 10]], ['Minor seventh', [3, 7, 10]], ['Major seventh', [4, 7, 11]], ['Sixth', [4, 7, 9]], ['Minor sixth', [3, 7, 9]], ['Suspended fourth', [5, 7]], ['Suspended second', [2, 7]], ['Fifth only', [7]], ['With a ninth', [2, 4, 7]], ['Diminished', [3, 6]], ['Diminished seventh', [3, 6, 9]], ['Half diminished', [3, 6, 10]], ['Augmented', [4, 8]]];

// ---- What an effect asks of the harmony
const mod = (n) => ((n % 12) + 12) % 12;
export class Harmony {
  /** chord and scale as parseChords gives them. */
  constructor(chord, scale) { this.chord = chord; this.scale = scale; this.tones = [...new Set([...chord.slice(1), this.bass])].filter((n) => n !== NONE).sort((a, b) => a - b); }
  get root() { return this.chord[1]; }
  get bass() { return this.chord[0] !== NONE ? this.chord[0] : this.chord[1]; }
  /** A note of the chord by its distance from the root, from 0 to 11, or null when the chord does not have it. */
  tone(mask) {
    if (mask === 1) return this.bass; if (mask === 2) return this.root; const within = (list, low, high, not = null) => list.find((n) => n !== NONE && n !== not && mod(n - this.root) >= low && mod(n - this.root) <= high) ?? null, main = this.chord.slice(1, 5);
    return mask === 4 ? within(main, 3, 5) : mask === 8 ? within(main, 6, 8) : mask === 0x20 ? within(main, 9, 11) : mask === 0x10 ? within(this.tones, 8, 9) : mask === 0x40 ? within(this.tones, 1, 3, within(main, 3, 5)) : mask === 0x80 ? within(this.tones, 5, 6) : null;
  }
  /** The first of these kinds of note that the chord has. */
  pick(masks) { for (const m of masks) for (let bit = 1; bit < 256; bit *= 2) if (m & bit) { const n = this.tone(bit); if (n !== null) return n; } return null; }
  // Steps through a list of the twelve notes: from outside of it, going to the nearest one is the first step.
  #walk(list, note, by, down = by < 0) { const all = list.filter((n) => n !== NONE); if (!all.length) return note; const has = (n) => all.includes(mod(n)), way = down ? -1 : 1; let left = Math.abs(by); if (!has(note)) { while (!has(note)) note += way; left--; } while (left-- > 0) do note += way; while (!has(note)); return note; }
  step(note, unit, by, down = by < 0) { return unit === 'chord' ? this.#walk(this.tones, note, by, down) : unit === 'scale' ? this.#walk(down ? this.scale.down : this.scale.up, note, by, down) : note + by * (unit === 'octave' ? 12 : 1); }
  /** The nearest note of the chord or of the scale. way: 0 up, 1 down, 2 either. */
  fit(note, scale, way) { const up = this.#walk(scale ? this.scale.up : this.tones, note, 0), list = (scale ? this.scale.down : this.tones).filter((n) => n !== NONE); let down = note; if (list.length) while (!list.includes(mod(down))) down--; return way === 0 ? up : way === 1 ? down : up - note < note - down ? up : down; }
}
export const LETTERS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (key) => `${LETTERS[mod(key)]}${Math.floor(key / 12) - 1}`;
/** The bass for a chord that takes the place of another: a bass that was one of its notes goes to the nearest note of the new one, any other stays. */
export function bassFor(bass, old, now) { if (!old.includes(bass) || now.includes(bass)) return bass; const far = (n) => Math.min(mod(n - bass), mod(bass - n)); return now.reduce((best, n) => (far(n) < far(best) ? n : best)); }
/** "Am7", "F/C": what the chord is called. A bass that is not one of its notes is only named after the line. */
export function chordName(chord) {
  const h = new Harmony(chord, { up: [], down: [] }); if (h.root === NONE) return 'No chord'; const has = (n) => chord.includes(mod(h.root + n), 1), third = has(4) ? '' : has(3) ? 'm' : null, dim = third === 'm' && has(6) && !has(7), aug = third === '' && has(8) && !has(7);
  return `${LETTERS[mod(h.root)]}${dim ? 'dim' : aug ? 'aug' : third ?? ''}${has(10) ? '7' : has(11) ? 'maj7' : dim && has(9) ? '7' : third !== null && has(9) ? '6' : ''}${third === null ? (has(5) ? 'sus4' : has(2) ? 'sus2' : has(7) && !has(10) && !has(11) ? '5' : '') : ''}${h.bass !== h.root ? `/${LETTERS[mod(h.bass)]}` : ''}`;
}
/** C major at 120 beats a minute, for when no music is chosen. */
export const PLAIN = { chord: [0, 0, 4, 7, NONE, NONE, NONE, NONE], scale: { up: [0, 2, 4, 5, 7, 9, 11, NONE, NONE, NONE, NONE, NONE], down: [0, 2, 4, 5, 7, 9, 11, NONE, NONE, NONE, NONE, NONE] } };

// ---- The sequence
// How many bytes follow each command of a sequence.
const SIZE = { 0xb1: 3, 0xb2: 1, 0xb3: 5, 0xb4: 1, 0xb8: 2, 0xb9: 3, 0xba: 4, 0xbb: 5, 0xc1: 4, 0xc2: 1, 0xc3: 3, 0xc4: 4, 0xc5: 0, 0xc6: 1, 0xc7: 3, 0xc8: 4, 0xc9: 4, 0xca: 4, 0xcb: 2, 0xcc: 0, 0xd0: 2, 0xd1: 2, 0xd2: 1, 0xd3: 1, 0xd4: 2, 0xd5: 2, 0xd6: 2, 0xd7: 2, 0xd8: 3, 0xd9: 3, 0xda: 4, 0xdb: 2, 0xdc: 6, 0xe0: 2, 0xe1: 2, 0xe2: 1, 0xe3: 1, 0xe7: 3, 0xe8: 4, 0xe9: 10, 0xea: 3, 0xeb: 1, 0xec: 8, 0xed: 3, 0xf1: 1, 0xf3: 3, 0xf4: 2, 0xf5: 2, 0xf6: 0, 0xf7: 0, 0xf8: 3, 0xf9: 2, 0xfd: 0, 0xfe: 0 };
// The notes that mark the time, by the number the effects call each of them.
const KEYS = { 0x18: 0, 0x1e: 1, 0x1b: 2, 0x19: 3, 0x1a: 4 };
/** Times in seconds: { tempo, marks: [the times of each kind of beat], changes: [{ time, chord, scale }], end }. */
export function parseRhythm(d) {
  const marks = [[], [], [], [], []], changes = []; let base = 120, tempo = 120, end = 0; const first = { pc: 0, time: 0, back: [], loops: [] }, tracks = [first]; let main = first; // the marks are in the first part, or in the first part of that one
  for (let n = 0; n < 400000; n++) {
    const t = tracks.reduce((a, b) => (b.time < a.time ? b : a), tracks[0]); if (!t || !tracks.includes(main)) break; let o = t.pc; const midi = () => { let x = 0, c; do { c = d[o++]; x = (x << 7) | (c & 0x7f); } while (c & 0x80 && o < d.length); return x; }, wait = (ticks) => { t.time += ticks * 60 / (tempo * base); end = Math.max(end, t.time); }, u24 = (i) => (d[i] << 16) | (d[i + 1] << 8) | d[i + 2], over = () => tracks.splice(tracks.indexOf(t), 1);
    if (o >= d.length) { over(); continue; } const c = d[o++];
    if (c < 0x80) { const voice = d[o]; o += 2; if (t === main && c in KEYS) marks[KEYS[c]].push(t.time); if (!(voice & 7)) wait(midi()); }
    else if (c < 0x90) { /* a note ends */ } else if (c === 0xf0) wait(midi()); else if (c === 0xf1) wait(d[o++]); else if (c === 0xff) { over(); continue; } else if (c === 0xb0) o++;
    else if (SIZE[c] === undefined) { over(); continue; } else {
      const a = o; o += SIZE[c];
      if (c === 0xc1) { const part = { pc: u24(a + 1), time: t.time, back: [], loops: [] }; tracks.push(part); if (d[a] === 0 && main === t) main = part; } else if (c === 0xc3) { t.back.push(o); o = u24(a); } else if (c === 0xc5) { if (!t.back.length) { over(); continue; } o = t.back.pop(); }
      else if (c === 0xc7) { const to = u24(a); if (to <= t.pc) { over(); continue; } o = to; }
      else if (c === 0xcb) t.loops.push({ o, left: (d[a] << 8) | d[a + 1] }); else if (c === 0xcc) { const l = t.loops.at(-1); if (l) { if (--l.left > 0) o = l.o; else t.loops.pop(); } }
      else if (c === 0xd8 && d[a] === 0x62) base = (d[a + 1] << 8) | d[a + 2]; else if (c === 0xe0) tempo = (d[a] << 8) | d[a + 1];
      else if (t === main && (c === 0xe2 || c === 0xe3)) { const last = changes.at(-1), now = { time: t.time, chord: last?.chord ?? 0, scale: last?.scale ?? 0, [c === 0xe3 ? 'chord' : 'scale']: d[a] }; if (last && t.time - last.time < 1e-6) changes[changes.length - 1] = now; else changes.push(now); }
    }
    t.pc = o;
  }
  return { tempo, marks, changes: changes.filter((x, i) => !i || x.chord !== changes[i - 1].chord || x.scale !== changes[i - 1].scale), end };
}
