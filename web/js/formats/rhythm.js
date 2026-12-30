// Writing the sequence that the game plays beside a piece of music (AudioRes/Seqs/JaiSeq.arc): silent notes that
// mark the beats, and which chord and scale of the list of the track counts from which moment on. As on the disc
// it has three tracks: one for the tempo, one inside it, and the marks inside that one, each with its own loop.
import { yaz0Compress } from './yaz0.js';

// Bank 0, instrument 239, which it does not have.
const NO_SOUND = [0xe1, 0, 0xef];
// The marks: [note, voice, how many of them in a beat]. The fast one is up to the tempo.
const MARKS = [[0x18, 1, 1], [0x19, 2, 0], [0x1b, 3, 4], [0x1e, 4, 2]], TAG = 'SMGE1';
/** How many fast notes a beat has: the slower the music the more, as the tracks of the game have it. */
export const fastIn = (bpm) => (bpm < 74 ? 12 : bpm < 114 ? 8 : bpm < 161 ? 6 : 4);
/** beats: when each beat falls, in seconds; changes: [{ time, chord, scale }]; length of the audio and loop [from, to],
 *  in seconds; bpm: its tempo; fast: fast notes in a beat; note: what an editor wants to keep with it.
 *  alone: for Galaxy 1. At each beat the game makes the sequence faster or slower to go with the audio, and there it
 *  counts with the beats and the loop of the disc's own audio, which are in its program. So the marks are in the first
 *  track, the only one that has a say in the tempo, and each beat puts the tempo back: nothing is made up for, and
 *  slow, how much longer the game takes to play the audio than it should, has to be right. That track is not a mute
 *  one like the others, so its instrument is one that is not there, in a bank that is: the notes make no sound. */
export function buildRhythm({ beats, changes, length, loop = null, bpm, fast = fastIn(bpm), note = null, alone = false, slow = 1 }) {
  const end = loop ? loop[1] : length, back = loop ? loop[0] : null, tempo = Math.max(20, Math.min(400, Math.round(bpm)));
  // Enough ticks for a thousandth of a second, and a number of them with which the loop is as long as that of the audio.
  let base = 480, least = 9; for (let b = 480; b < 640; b++) { const t = (s) => Math.abs(s * slow * tempo * b / 60 - Math.round(s * slow * tempo * b / 60)), miss = loop ? t(back) + 4 * t(end - back) : 0; if (miss < least - 1e-9) { least = miss; base = b; } }
  const tick = (s) => Math.round(s * slow * tempo * base / 60), last = tick(end), mid = back === null ? null : tick(back);
  // Everything that happens: at which tick, which notes or which chord.
  const at = new Map(), put = (t, k, v) => { if (t < 0 || t >= last) return; if (!at.has(t)) at.set(t, { notes: new Set() }); if (k === 'note') at.get(t).notes.add(v); else at.get(t)[k] = v; }, list = [...beats].sort((x, y) => x - y), usual = 60 / bpm;
  if (!list.length) list.push(0); while (list[0] > 0) list.unshift(list[0] - usual); while (list.at(-1) < end) list.push(list.at(-1) + usual); const ticks = list.map(tick);
  const each = new Map(); // what follows a beat of so many ticks
  const inside = (n) => { if (!each.has(n)) { const m = new Map(); MARKS.forEach(([, , k], i) => { const many = k || fast; for (let j = 0; j < many; j++) { const t = Math.round(j * n / many); if (!m.has(t)) m.set(t, []); m.get(t).push(i); } }); each.set(n, [...m].sort((x, y) => x[0] - y[0])); } return each.get(n); };
  for (const c of changes) put(Math.max(0, tick(c.time)), 'chord', [c.chord, c.scale]); const now = (t) => { let r = changes[0]; for (const c of changes) if (tick(c.time) <= t) r = c; return r && [r.chord, r.scale]; };
  if (mid !== null && changes.length) put(mid, 'chord', now(mid)); if (changes.length && !at.get(0)?.chord) put(0, 'chord', now(0));
  // Beats that nothing interrupts are written once for each length, and called.
  const out = [], u8 = (...b) => out.push(...b), u24 = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255], wait = (n) => { while (n > 0) { const k = Math.min(n, 0x1fffff), b = [k & 127]; for (let r = k >> 7; r; r >>= 7) b.unshift((r & 127) | 128); u8(0xf0, ...b); n -= k; } }, calls = [], subs = new Map();
  const chord = (c) => u8(0xe2, c[1], 0xe3, c[0], ...(alone ? NO_SOUND : [])), strike = (kinds, held) => { for (const i of kinds) { const [key, voice] = MARKS[i]; if (held.has(i)) u8(0x80 | voice); held.add(i); } for (const i of kinds) { u8(MARKS[i][0], MARKS[i][1], 110); if (alone && !i) u8(0xe0, tempo >> 8, tempo & 255); } };
  if (alone) u8(...NO_SOUND); else u8(0xc1, 0, 0, 0, 0); u8(0xd8, 0x62, base >> 8, base & 255, 0xe0, tempo >> 8, tempo & 255); const loops = () => { wait(mid ?? last); const o = out.length; if (mid !== null) { wait(last - mid); u8(0xc7, ...u24(o)); } else { wait(tick(4)); u8(0xc7, ...u24(o)); } u8(0xff); };
  if (!alone) { loops(); out.splice(2, 3, ...u24(out.length)); const second = out.length; u8(0xc1, 0, 0, 0, 0); loops(); out.splice(second + 2, 3, ...u24(out.length)); }
  let t = 0, jump = null, held = new Set(); const quiet = () => { for (const i of held) u8(0x80 | MARKS[i][1]); held = new Set(); }, to = (n) => { wait(n - t); t = n; };
  for (let i = 0; i + 1 < ticks.length && ticks[i] < last; i++) {
    const a = ticks[i], n = ticks[i + 1] - a; if (n < 1) continue; const changesIn = [...at].filter(([k, x]) => x.chord && k > a && k < a + n), whole = a >= 0 && a + n <= last && !changesIn.length && !(mid !== null && mid > a && mid < a + n);
    if (whole) { quiet(); to(a); if (mid === a) jump = out.length; if (at.get(a)?.chord) chord(at.get(a).chord); calls.push([out.length + 1, n]); u8(0xc3, 0, 0, 0); subs.set(n, 0); t = a + n; continue; }
    const events = new Map(inside(n).map(([k, l]) => [a + k, l])); for (const [k] of changesIn) if (!events.has(k)) events.set(k, []); if (at.get(a)?.chord && !events.has(a)) events.set(a, []); if (mid !== null && mid >= a && mid < a + n && !events.has(mid)) events.set(mid, []);
    // A beat cut by the start, by the end or by the place where the music goes on from.
    if (a < 0 && !events.has(0)) events.set(0, []); for (const [k, l] of [...events].sort((x, y) => x[0] - y[0])) { if (k < 0 || k >= last) continue; to(k); if (k === mid) { quiet(); jump = out.length; } if (at.get(k)?.chord) chord(at.get(k).chord); strike(l, held); }
  }
  quiet(); to(last); if (jump !== null) u8(0xc7, ...u24(jump)); else { const o = out.length; wait(tick(4)); u8(0xc7, ...u24(o)); } u8(0xff);
  for (const n of subs.keys()) { subs.set(n, out.length); let p = 0; held = new Set(); for (const [k, l] of inside(n)) { wait(k - p); p = k; strike(l, held); } wait(n - p); quiet(); u8(0xc5); } for (const [o, n] of calls) out.splice(o, 3, ...u24(subs.get(n)));
  // After the last command, where the game never looks: what the editor needs to go on with it another time.
  if (note) { const text = new TextEncoder().encode(TAG + JSON.stringify(note)); u8(...text, text.length >> 8, text.length & 255); } while (out.length % 32 && !note) out.push(0); return Uint8Array.from(out);
}
/** What buildRhythm kept with a sequence, or null when it is not one of its own. */
export function noteOf(d) { const n = (d[d.length - 2] << 8) | d[d.length - 1], text = n > TAG.length && n < d.length - 2 ? new TextDecoder().decode(d.subarray(d.length - 2 - n, d.length - 2)) : ''; if (!text.startsWith(TAG)) return null; try { return JSON.parse(text.slice(TAG.length)); } catch { return null; } }
export const packRhythm = (d) => yaz0Compress(d);
