// The short tunes that follow the chord and the beat of the music, like the arpeggio of a Launch Star
// (AudioRes/Info/JaiMe.arc). defaultme.bme holds a little program for each of them: which instrument
// each of its parts has, and notes that are not fixed but told as "the root of the chord" or "one note
// of the chord higher than the last one". metable.bmt holds their names, volumes and echoes.

// What follows each command: 1, 2 and 3 are the bytes of a number, n is a note described elsewhere, l a list, p a part.
const ARGS = {
  0x00: '1', 0x01: '1', 0x02: '2', 0x03: '2', 0x04: '22222', 0x10: '1p', 0x11: '1', 0x20: '1', 0x24: '', 0x28: '12', 0x2a: '1', 0x2b: '', 0x30: 'j', 0x31: 'j', 0x32: '', 0x33: '2', 0x34: '', 0x35: 'j', 0x36: 'j', 0x38: '', 0x39: '', 0x3a: 'j', 0x3b: 'j',
  0x40: 'n1', 0x41: '311', 0x42: '311', 0x43: '3111', 0x48: '', 0x49: '', 0x4a: '', 0x50: '1', 0x51: '1', 0x52: '1', 0x53: '1', 0x54: '1', 0x55: '', 0x58: '1', 0x59: '1', 0x5a: '2', 0x5b: '2', 0x5c: '1', 0x5d: '2', 0x60: '1', 0x68: '11', 0x69: '11',
  0x70: '', 0x71: '', 0x78: 'j', 0x79: 'j', 0x80: '', 0x81: 'l', 0x82: 'l', 0x83: 'l', 0x84: '1', 0x85: '', 0x86: '1', 0x87: '1', 0x8a: '11', 0x90: '111', 0x91: '111',
};
export const OP = { bank: 0x00, program: 0x01, instrument: 0x02, release: 0x03, envelope: 0x04, open: 0x10, start: 0x20, end: 0x24, wait: 0x28, pace: 0x2a, noPace: 0x2b, loop: 0x33, loopEnd: 0x34, note: 0x40, noteOff: 0x48, tie: 0x49, rest: 0x4a, highest: 0x50, lowest: 0x51, first: 0x52, noFirst: 0x55, pan: 0x58, volume: 0x5a, bend: 0x5b, remember: 0x60, fromLast: 0x80, fromChord: 0x81, fromScale: 0x82, fromList: 0x83, fromPart: 0x84, fromAbove: 0x85, fixed: 0x86, remembered: 0x87, fit: 0x8a, move: 0x90, moveRandom: 0x91 };
class Unknown extends Error {}
const view = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength);

// Commands from a place up to one that ends them: [{ op, args, part?, note?, list?, mix? }].
function read(d, o, end, depth = 0) {
  const out = []; if (depth > 2) throw new Unknown();
  for (let n = 0; n < 4000; n++) {
    const op = d[o++], form = ARGS[op]; if (form === undefined || o > d.length) throw new Unknown(); const c = { op, args: [] };
    for (const f of form) {
      const size = f >= '1' && f <= '3' ? +f : 3; let x = 0; for (let i = 0; i < size; i++) x = x * 256 + d[o++];
      if (f === 'j') throw new Unknown(); else if (f === 'p') c.part = read(d, x, OP.end, depth + 1); else if (f === 'n') c.note = read(d, x, 0x71, depth + 1).slice(1, -1); else if (f === 'l') { c.mix = d[x + 1] !== 0; c.list = [...d.subarray(x + 2, x + 2 + d[x])]; } else c.args.push(x);
    }
    out.push(c); if (op === end) return out;
  }
  throw new Unknown();
}
/** The effects: [{ name, priority, volume, pan, echo, fade, code }]. code null: written in a way the editor does not read, kept as it is. */
export function parseMusicalEffects(bme, bmt) {
  const v = view(bme), t = view(bmt), n = v.getUint32(0), params = t.getUint32(4), names = t.getUint32(8); if (n > 1000 || t.getUint32(0) !== n) throw new Error('This is not the file of the musical effects');
  return Array.from({ length: n }, (_, i) => {
    let o = t.getUint32(names + i * 4), name = ''; while (bmt[o]) name += String.fromCharCode(bmt[o++]); const p = params + i * 8, at = v.getUint32(4 + i * 4); let code = null; try { code = read(bme, at, OP.end); } catch (e) { if (!(e instanceof Unknown)) throw e; }
    return { name, priority: bmt[p], volume: bmt[p + 1], pan: bmt[p + 2], echo: bmt[p + 3], fade: t.getUint16(p + 4), code, at };
  });
}
/** old: the file the effects come from, needed when one of them could not be read. Returns { bme, bmt }. */
export function buildMusicalEffects(effects, old = null) {
  const keep = effects.some((e) => !e.code), out = [], later = [], shared = new Map(), n = effects.length; if (keep && (!old || view(old).getUint32(0) !== n)) throw new Error('One of these effects cannot be moved to another place');
  const put = (x, size) => { for (let i = size - 1; i >= 0; i--) out.push(Math.floor(x / 256 ** i) & 0xff); }, patch = (at, x) => { out[at] = (x >> 16) & 0xff; out[at + 1] = (x >> 8) & 0xff; out[at + 2] = x & 0xff; };
  // The programs of effects that were not read point into the old file, which then stays in front.
  if (keep) for (const x of old) out.push(x); else for (let i = 0; i <= n; i++) put(0, 4);
  const write = (code) => { const parts = []; for (const c of code) { out.push(c.op); let k = 0; for (const f of ARGS[c.op]) if (f === 'p') { parts.push([out.length, c.part]); put(0, 3); } else if (f === 'n') { later.push([out.length, 'note', c.note]); put(0, 3); } else if (f === 'l') { later.push([out.length, 'list', c]); put(0, 3); } else put(c.args[k++], +f); } for (const [at, code] of parts) { patch(at, out.length); write(code); } };
  const starts = effects.map((e) => { if (!e.code) return e.at; const at = out.length; write(e.code); return at; });
  // Notes and lists that are the same stand in the file once.
  for (let i = 0; i < later.length; i++) { const [at, kind, x] = later[i], key = kind + JSON.stringify(kind === 'note' ? x : [x.mix, x.list]); if (!shared.has(key)) { shared.set(key, out.length); if (kind === 'note') write([{ op: 0x70, args: [] }, ...x, { op: 0x71, args: [] }]); else out.push(x.list.length, x.mix ? 1 : 0, ...x.list); } patch(at, shared.get(key)); }
  while (out.length % 32) out.push(0);
  const bme = Uint8Array.from(out), v = view(bme); v.setUint32(0, n); starts.forEach((at, i) => v.setUint32(4 + i * 4, at));
  const names = 16 + n * 8, texts = names + n * 4, size = texts + effects.reduce((s, e) => s + e.name.length + 1, 0), bmt = new Uint8Array((size + 31) & ~31), t = view(bmt); t.setUint32(0, n); t.setUint32(4, 16); t.setUint32(8, names); let o = texts;
  effects.forEach((e, i) => { const p = 16 + i * 8; bmt.set([e.priority, e.volume, e.pan, e.echo], p); t.setUint16(p + 4, e.fade); t.setUint32(names + i * 4, o); for (const ch of e.name) bmt[o++] = ch.charCodeAt(0); o++; });
  return { bme, bmt };
}

// ---- A part as a list of steps, with its settings before them
const STEP = new Set([OP.note, OP.rest, OP.wait, OP.tie, OP.noteOff, OP.loop, OP.loopEnd, OP.start]);
export const partsOf = (effect) => (effect.code || []).filter((c) => c.op === OP.open);
/** The steps of a part: [{ index: its place among the commands, kind: note | rest | other, note, velocity }]. */
export const stepsOf = (code) => { const out = []; let begun = false; code.forEach((c, index) => { if (STEP.has(c.op)) begun = true; if (!begun || c.op === OP.end) return; out.push({ index, kind: c.op === OP.note ? 'note' : c.op === OP.rest ? 'rest' : 'other', note: c.op === OP.note ? readNote(c.note) : null, velocity: c.op === OP.note ? c.args[0] : 0, command: c }); }); return out; };
const headEnd = (code) => { const i = code.findIndex((c) => STEP.has(c.op) || c.op === OP.end || c.op === OP.open); return i < 0 ? code.length : i; };
/** The values of a setting of a part, or null when it does not have it. whole: also after the first step, for the effect itself, which begins with its start. */
export const settingOf = (code, op, whole = false) => code.slice(0, whole ? code.length : headEnd(code)).findLast((c) => c.op === op)?.args || null;
/** Changes a setting; args null takes it away. Returns the new commands. */
export function withSetting(code, op, args) { const n = headEnd(code), head = code.slice(0, n), i = head.findLastIndex((c) => c.op === op); if (args === null) return [...head.filter((c) => c.op !== op), ...code.slice(n)]; if (i >= 0) head[i] = { ...head[i], args }; else head.push({ op, args }); return [...head, ...code.slice(n)]; }
export const instrumentOf = (code) => { let bank = 0, program = 0xf0; for (const c of code.slice(0, headEnd(code))) { if (c.op === OP.bank) bank = c.args[0]; if (c.op === OP.program) program = c.args[0]; if (c.op === OP.instrument) { bank = c.args[0] >> 8; program = c.args[0] & 0xff; } } return { bank, program }; };
export const withInstrument = (code, bank, program) => { const n = headEnd(code), head = code.slice(0, n), first = head.findIndex((c) => c.op <= OP.instrument), rest = head.filter((c) => c.op > OP.instrument); rest.splice(Math.max(0, first), 0, { op: OP.instrument, args: [bank * 256 + program] }); return [...rest, ...code.slice(n)]; };

/** Notes of the chord a note can start from, as the game marks them. */
export const TONES = { bass: 1, root: 2, third: 4, fifth: 8, sixth: 0x10, seventh: 0x20, ninth: 0x40, eleventh: 0x80 };
export const STEPS_OF = ['chord', 'scale', 'semitone', 'octave'];
/** What a note says: { from: last | chord | fixed | remembered, tones, mix, key, slot, by, unit, random }, or null when it is more than that. */
export function readNote(note) {
  const [base, ...rest] = note, out = { from: 'last', tones: [], mix: false, key: 60, slot: 0, by: 0, unit: 'chord', moves: false, random: false }; if (!base) return null;
  if (base.op === OP.fromChord) { out.from = 'chord'; out.tones = base.list; out.mix = base.mix; } else if (base.op === OP.fixed) { out.from = 'fixed'; out.key = base.args[0]; } else if (base.op === OP.remembered) { out.from = 'remembered'; out.slot = base.args[0]; } else if (base.op !== OP.fromLast) return null;
  if (rest.length > 1) return null; const m = rest[0]; if (!m) return out; if ((m.op !== OP.move && m.op !== OP.moveRandom) || m.args[1] > 3) return null;
  out.moves = true; out.unit = STEPS_OF[m.args[1]]; out.random = m.op === OP.moveRandom || m.args[0] === 3; if (out.random && (m.op === OP.moveRandom || m.args[0] !== 3)) return null; out.by = out.random ? m.args[2] : m.args[0] === 1 ? -m.args[2] : m.args[2]; return m.args[0] === 0 || m.args[0] === 1 || m.args[0] === 3 ? out : null;
}
export function writeNote(n) {
  const base = n.from === 'chord' ? { op: OP.fromChord, args: [], mix: !!n.mix, list: n.tones } : n.from === 'fixed' ? { op: OP.fixed, args: [n.key] } : n.from === 'remembered' ? { op: OP.remembered, args: [n.slot] } : { op: OP.fromLast, args: [] };
  return n.moves || n.by ? [base, { op: OP.move, args: [n.random ? 3 : n.by < 0 ? 1 : 0, Math.max(0, STEPS_OF.indexOf(n.unit)), Math.abs(n.by)] }] : [base];
}
