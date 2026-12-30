// Plays a musical effect as the game does: over a harmony that changes and in time with the marks of the
// music, which gives a list of notes, and then those notes with the instruments of the game.
import { OP } from '../formats/musical-effect.js';

const LAST = 60, BEATS = [1, 0.5, 0.25, 1 / 6, 1 / 3, 1 / 32], UNITS = ['chord', 'scale', 'semitone', 'octave'], SILENT = 0x7f, MOST = 12, SAME = 1e-4;
/** The moment of the next mark of a kind. same: one at this very moment counts too. Where the music has no marks of that kind they come from its tempo. */
export function nextMark(marks, tempo, kind, time, same) {
  if (kind >= 6) return time; const list = marks?.[kind] || [], from = same ? time - SAME : time + SAME; let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] < from) a = m + 1; else b = m; } if (a < list.length) return list[a];
  const unit = (60 / tempo) * (BEATS[kind] ?? 1), zero = list.at(-1) ?? marks?.[0]?.at(-1) ?? 0; return zero + Math.max(0, Math.ceil((from - zero) / unit - 1e-6)) * unit;
}
/**
 * effect: as parseMusicalEffects gives it. harmonyAt(time): the Harmony of the music. at: when it is started.
 * memory: the notes the effects remember, by their slot; it is changed. Returns { notes: [{ time, until, key,
 * velocity, slot, index: its place in the part, bank, program, release, volume, pan }], rests: [{ time, until,
 * slot, index }], end }.
 */
export function playEffect(effect, { marks = null, tempo = 120, harmonyAt, at = 0, memory = new Map(), random = Math.random }) {
  const notes = [], rests = [], root = { slot: -1, code: effect.code || [], pc: 0, time: at, bank: 0, program: 0xf0, release: 0, low: 0, high: 120, start: LAST, any: false, pace: null, volume: 1, pan: 0.5, remember: 0, key: LAST, last: LAST, fresh: true, loops: [], open: null }, tracks = [root];
  const stop = (t) => { if (t.open) { t.open.until = t.time; t.open = null; } }, rest = (t) => { if (t.pace !== null) t.time = nextMark(marks, tempo, t.pace, t.time, false); };
  const range = (t) => { if (t.key === SILENT || t.high < t.low + 11) return; while (t.key > t.high) t.key -= 12; while (t.key < t.low) t.key += 12; };
  const chosen = (list, mix) => { const out = [...list]; if (mix) for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; } return out; };
  const say = (t, c) => {
    const h = harmonyAt(t.time), a = c.args;
    switch (c.op) {
      case OP.fromLast: t.key = t.last; break;
      case OP.fromChord: t.key = h.pick(chosen(c.list, c.mix)) ?? SILENT; break;
      case OP.fromScale: t.key = chosen(c.list, c.mix).map((x) => (x & 0x80 ? h.scale.up : h.scale.down)[x & 0x7f]).find((n) => n !== undefined && n !== SILENT) ?? SILENT; break;
      case OP.fromList: t.key = chosen(c.list, c.mix)[0] ?? SILENT; break;
      case OP.fromPart: t.key = tracks.find((x) => x.slot === a[0])?.last ?? LAST; break;
      case OP.fromAbove: t.key = tracks.find((x) => x.slot === t.slot - 1)?.last ?? LAST; break;
      case OP.fixed: t.key = a[0]; break;
      case OP.remembered: t.key = memory.get(a[0]) ?? LAST; break;
      case OP.fit: if (t.key !== SILENT) t.key = h.fit(t.key, a[1] === 1, a[0]); break;
      case OP.move: case OP.moveRandom: if (t.key !== SILENT) { const by = c.op === OP.moveRandom ? Math.floor(random() * Math.max(1, a[2])) : a[2], down = a[0] === 3 ? random() < 0.5 : a[0] === 1; t.key = h.step(t.key, UNITS[a[1]] || 'semitone', down ? -by : by, down); range(t); } break;
    }
  };
  const play = (t, c, index) => {
    stop(t); for (const x of c.note) say(t, x);
    if (t.key !== SILENT) {
      if (t.fresh && !t.any) { while (t.key > t.start + 12) t.key -= 12; while (t.key < t.start) t.key += 12; } range(t);
      t.open = { time: t.time, until: null, key: t.key, velocity: c.args[0], slot: t.slot, index, bank: t.bank, program: t.program, release: t.release, volume: t.volume, pan: t.pan }; notes.push(t.open); memory.set(t.remember, t.key); t.last = t.key;
    }
    t.fresh = false; rest(t);
  };
  for (let n = 0; n < 6000 && tracks.length; n++) {
    const t = tracks.reduce((a, b) => (b.time < a.time - 1e-6 || (Math.abs(b.time - a.time) < 1e-6 && b.slot < a.slot) ? b : a)), index = t.pc, c = t.code[t.pc++], a = c?.args;
    if (!c || c.op === OP.end || t.time > at + MOST) { stop(t); tracks.splice(tracks.indexOf(t), 1); continue; }
    switch (c.op) {
      case OP.bank: t.bank = a[0]; break; case OP.program: t.program = a[0]; break; case OP.instrument: t.bank = a[0] >> 8; t.program = a[0] & 0xff; break;
      case OP.release: t.release = a[0]; break; case OP.envelope: t.release = a[4]; break; case OP.pace: t.pace = a[0]; break; case OP.noPace: t.pace = null; break;
      case OP.highest: t.high = a[0]; break; case OP.lowest: t.low = a[0]; break; case OP.first: t.start = a[0]; break; case OP.noFirst: t.any = true; break;
      case OP.pan: t.pan = a[0] / 127; break; case OP.volume: t.volume = a[0] / 32767; break; case OP.remember: t.remember = a[0]; break;
      case OP.start: if (a[0] !== 6) t.time = nextMark(marks, tempo, a[0], t.time, true); break;
      case OP.wait: for (let i = 0; i < a[1]; i++) t.time = nextMark(marks, tempo, a[0], t.time, false); break;
      case OP.loop: t.loops.push({ pc: t.pc, left: a[0] }); break;
      case OP.loopEnd: { const l = t.loops.at(-1); if (l) { if (--l.left > 0) t.pc = l.pc; else t.loops.pop(); } break; }
      case OP.open: if (!tracks.some((x) => x.slot === a[0])) tracks.push({ ...t, slot: a[0], code: c.part, pc: 0, loops: [], open: null, fresh: true }); break;
      case OP.note: play(t, c, index); break; case OP.rest: { stop(t); const from = t.time; rest(t); rests.push({ time: from, until: t.time, slot: t.slot, index }); break; } case OP.tie: rest(t); break; case OP.noteOff: stop(t); break;
    }
  }
  for (const x of notes) x.until ??= x.time + 0.5; return { notes, rests, end: notes.reduce((m, x) => Math.max(m, x.until), at) };
}
/** How long the notes of an instrument go on after they end, in seconds. */
export const releaseOf = (table, note) => (note.release ? Math.max(0.01, (note.release & 0x3fff) / 600) : table.banks.get(note.bank)?.[note.program]?.release ?? 0.2);
/** The recording an instrument plays for a key: { wave, volume, speed }, or null when it has none there. */
export function voiceOf(table, bank, program, key) {
  const zone = table.banks.get(bank)?.[program]?.find((z) => key >= z.low && key <= z.high), level = zone?.waves.at(-1), wave = level ? table.groups.get(level[0])?.get(level[1]) : null;
  return wave ? { wave, volume: level[2], speed: level[3] * (zone.drum ? 1 : 2 ** ((key - wave.key) / 12)) } : null;
}
/** How loud the game plays an effect next to the music, both measured in the real game: there the music goes in a straight line with its volume, notes and effects with the square. */
const BESIDE_MUSIC = 0.8;
/**
 * The sound of the notes: { pcm: [left, right], rate }, from the moment `from`. sounds: the core of the sound
 * effects. under: { pcm, rate, volume }, the music, played from the same moment.
 */
export async function renderEffect(effect, { notes, end }, sounds, { from = 0, rate = 32000, under = null, tail = 0 } = {}) {
  const table = sounds.table, loud = BESIDE_MUSIC * (effect.volume / 127) ** 2, side = effect.pan / 127 - 0.5, list = []; let last = end;
  for (const n of notes) { const v = voiceOf(table, n.bank, n.program, n.key); if (!v) continue; const s = await sounds.sound(v.wave), release = releaseOf(table, n); last = Math.max(last, n.until + release); list.push({ n, pcm: s.pcm[0], loop: s.loop, speed: s.rate * v.speed / rate, release, gain: loud * n.volume * v.volume * (n.velocity / 127) ** 2 }); }
  const size = Math.max(1, Math.ceil((last - from + tail) * rate)), left = new Float32Array(size), right = new Float32Array(size);
  if (under) { const [l, r = l] = under.pcm, step = under.rate / rate; for (let i = 0, x = from * under.rate; i < size; i++, x += step) { const k = Math.floor(x), f = x - k; if (k < 0) continue; if (k + 1 >= l.length) break; left[i] = (l[k] + (l[k + 1] - l[k]) * f) * under.volume; right[i] = (r[k] + (r[k + 1] - r[k]) * f) * under.volume; } }
  for (const { n, pcm, loop, speed, release, gain } of list) {
    const start = Math.round((n.time - from) * rate), off = Math.round((n.until - from) * rate), fade = Math.ceil(release * rate), stop = Math.min(size, off + fade), pan = Math.max(0, Math.min(1, n.pan + side)), gl = gain * Math.cos(pan * Math.PI / 2), gr = gain * Math.sin(pan * Math.PI / 2);
    for (let i = Math.max(0, start), x = 0; i < stop; i++, x += speed) {
      if (loop && loop[1] > loop[0] && x >= loop[1]) x = loop[0] + ((x - loop[0]) % (loop[1] - loop[0])); const k = Math.floor(x); if (k + 1 >= pcm.length) break;
      const e = i < off ? 1 : (1 - (i - off) / fade) ** 2, y = (pcm[k] + (pcm[k + 1] - pcm[k]) * (x - k)) * e; left[i] += y * gl; right[i] += y * gr;
    }
  }
  const whole = (f) => Int16Array.from(f, (x) => Math.max(-32768, Math.min(32767, Math.round(x)))); return { pcm: [whole(left), whole(right)], rate };
}
