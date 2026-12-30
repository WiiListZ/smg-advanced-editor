// Conversations: which message comes after which, questions, and things that happen in between.
// Super Mario Galaxy 2 keeps them in MSBF files, Super Mario Galaxy in the FLW1 section of its BMG.
// Both are read into the same nodes:
//   { type: 'entry', next }                          where a character starts talking (Galaxy 2)
//   { type: 'message', group, message, next }        shows a message
//   { type: 'branch', condition, arg, yes, no }      goes one way or the other
//   { type: 'event', event, arg, next }              makes something happen, then goes on
// next / yes / no are node numbers, or -1 for the end.
import { BinaryWriter } from './binary.js';

const NONE = 0xffff, link = (x) => (x === NONE ? -1 : x), out = (x) => (x < 0 || x === undefined ? NONE : x);
const magic = (d, o, n) => String.fromCharCode(...d.subarray(o, o + n));
const align = (n, a) => (n + a - 1) & ~(a - 1);

export const CONDITIONS = [
  ['Asks the player', 'The message before it is a question: the first way is the first answer, the second way the other one.', 'question'],
  ['Decided by the character', 'The code of the character answers (the number says which question it is).', 'number'],
  ['Mario is close', 'First way while Mario is within talking distance.'],
  ['Switch A is on', 'First way when switch A of the character is on.'],
  ['Switch B is on', 'First way when switch B of the character is on.'],
  ['Mario has no power-up', 'First way when Mario is not transformed.'],
  ['Mario is Bee Mario', 'First way when Mario is a bee.'],
  ['Mario is Boo Mario', 'First way when Mario is a ghost.'],
  ['The star has appeared', 'First way after the power star of this mission has appeared.'],
  ['Already talked to', 'First way from the second conversation on.'],
  ['Playing as Luigi', 'First way when the player is Luigi.'],
  ['A cutscene is playing', 'First way while a cutscene of the galaxy is on.'],
  ['Message already read', 'First way when the message with this number was read before (kept in the save file).', 'number'],
  ['Message display pattern', 'Used by the Korean version.'],
  ['Galaxy of the observatory', 'Depends on the galaxies opened so far (the number says which rule).', 'number'],
];
export const EVENTS = [
  ['Tell the character', 'Runs something in the code of the character; the number says what.', 'number'],
  ['Tell the character and end', 'Runs something in the code of the character and ends the conversation here.', 'number'],
  ['Nothing', 'Goes straight on.'],
  ['End of this part', 'The conversation stops here and goes on from the next node the next time.'],
  ['Play an animation', 'The character plays the animation with this number.', 'number'],
  ['Turn switch A on', 'Turns on switch A of the character: doors, cutscenes and objects can wait for it.'],
  ['Turn switch B on', 'Turns on switch B of the character.'],
  ['Make the character disappear', 'Removes the character.', 'number'],
];
export const conditionName = (n) => CONDITIONS[n]?.[0] || `Condition ${n}`;
export const eventName = (n) => EVENTS[n]?.[0] || `Event ${n}`;

export const isMSBF = (d) => d?.length > 0x20 && magic(d, 0, 8) === 'MsgFlwBn';
const labelHash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 0x492) + s.charCodeAt(i)) >>> 0; return h; };

export function parseMSBF(d) {
  if (!isMSBF(d)) throw new Error('Not an MSBF conversation file');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), flow = { kind: 'msbf', header: d.slice(0, 0x20), nodes: [], entries: [], groups: 59, extra: [] };
  for (let i = 0, o = 0x20; i < v.getUint16(0xe); i++) {
    const m = magic(d, o, 4), size = v.getUint32(o + 4), b = o + 16;
    if (m === 'FLW2') {
      const n = v.getUint16(b), at = b + 8, table = at + n * 12, way = (k) => link(v.getUint16(table + k * 2));
      for (let k = 0; k < n; k++) {
        const e = at + k * 12, type = v.getUint16(e), A = v.getUint16(e + 4), B = v.getUint16(e + 6), C = v.getUint16(e + 8), D = v.getUint16(e + 10);
        if (type === 4) flow.nodes.push({ type: 'entry', next: link(A) });
        else if (type === 1) flow.nodes.push({ type: 'message', group: A, message: B, next: link(C) });
        else if (type === 2) flow.nodes.push({ type: 'branch', condition: B, arg: C, yes: way(D), no: way(D + 1), ways: A, more: Array.from({ length: Math.max(0, A - 2) }, (_, x) => way(D + 2 + x)) });
        else if (type === 3) flow.nodes.push({ type: 'event', event: A, next: link(B), arg: v.getUint32(e + 8) });
        else throw new Error(`Unknown kind of node ${type}`);
      }
    } else if (m === 'FEN1') {
      flow.groups = v.getUint32(b);
      for (let g = 0; g < flow.groups; g++) { let p = b + v.getUint32(b + 8 + g * 8); for (let k = 0; k < v.getUint32(b + 4 + g * 8); k++) { const len = d[p]; flow.entries.push({ name: magic(d, p + 1, len), node: v.getUint32(p + 1 + len) }); p += 5 + len; } }
    }
    o = align(b + size, 16);
  }
  return flow;
}
export function buildMSBF(flow) {
  const pad = (w) => { while (w.pos % 16) w.u8(0xab); }, w = new BinaryWriter(4096), ways = [];
  w.bytes(flow.header); w.patchU16?.(0xe, 2);
  const section = (name, fill) => { w.str(name); const at = w.pos; w.u32(0); w.u32(0); w.u32(0); const s = w.pos; fill(s); w.patchU32(at, w.pos - s); pad(w); };
  section('FLW2', () => {
    const list = flow.nodes.map((n) => { if (n.type !== 'branch') return 0; const at = ways.length; ways.push(out(n.yes), out(n.no), ...(n.more || []).map(out)); return at; });
    w.u16(flow.nodes.length); w.u16(ways.length); w.u32(0);
    flow.nodes.forEach((n, i) => {
      if (n.type === 'entry') { w.u32(0x40000); w.u16(out(n.next)); w.u16(0); w.u32(0); }
      else if (n.type === 'message') { w.u32(0x10000); w.u16(n.group); w.u16(n.message); w.u16(out(n.next)); w.u16(0); }
      else if (n.type === 'branch') { w.u32(0x20000); w.u16(2 + (n.more?.length || 0)); w.u16(n.condition); w.u16(n.arg); w.u16(list[i]); }
      else { w.u32(0x30000); w.u16(n.event); w.u16(out(n.next)); w.u32(n.arg >>> 0); }
    });
    for (const x of ways) w.u16(x);
  });
  section('FEN1', (s) => {
    const G = Array.from({ length: flow.groups }, () => []);
    for (const e of flow.entries) G[labelHash(e.name) % flow.groups].push(e);
    w.u32(flow.groups); for (const _ of G) { w.u32(0); w.u32(0); }
    G.forEach((g, i) => { w.patchU32(s + 4 + i * 8, g.length); w.patchU32(s + 8 + i * 8, w.pos - s); for (const e of g) { w.u8(e.name.length); w.str(e.name); w.u32(e.node); } });
  });
  w.patchU32(0x12, w.size);
  return w.toUint8Array();
}

// FLW1 and FLI1: the sections of a parsed BMG are read and replaced in place.
export function flowOfBMG(bmg) {
  const s = bmg.sections.find((x) => x.magic === 'FLW1');
  if (!s) return null;
  const d = s.bytes, v = new DataView(d.buffer, d.byteOffset, d.byteLength), n = v.getUint16(8), at = 16, table = at + n * 8, way = (k) => link(v.getUint16(table + k * 2));
  const flow = { kind: 'flw1', nodes: [], entries: [], head: v.getUint32(12) };
  for (let k = 0; k < n; k++) {
    const e = at + k * 8, type = d[e], sub = d[e + 1], A = v.getUint16(e + 2), B = v.getUint16(e + 4), C = v.getUint16(e + 6);
    if (type === 1) flow.nodes.push({ type: 'message', group: sub, message: A, next: link(B), nextGroup: C });
    else if (type === 2) flow.nodes.push({ type: 'branch', ways: sub, condition: A, arg: B, yes: way(C), no: way(C + 1), more: Array.from({ length: Math.max(0, sub - 2) }, (_, x) => way(C + 2 + x)) });
    else if (type === 3) flow.nodes.push({ type: 'event', event: sub, next: way(A), arg: v.getUint32(e + 4) });
    else throw new Error(`Unknown kind of node ${type}`);
  }
  return flow;
}
export function putFlowInBMG(bmg, flow) {
  const ways = [], w = new BinaryWriter(16384), s = bmg.sections.find((x) => x.magic === 'FLW1');
  w.str('FLW1'); w.u32(0); w.u16(flow.nodes.length); w.u16(0); w.u32(flow.head || 0);
  for (const n of flow.nodes) {
    const at = ways.length;
    if (n.type === 'message') { w.u8(1); w.u8(n.group); w.u16(n.message); w.u16(out(n.next)); w.u16(n.nextGroup || 0); }
    else if (n.type === 'branch') { ways.push(out(n.yes), out(n.no), ...(n.more || []).map(out)); w.u8(2); w.u8(2 + (n.more?.length || 0)); w.u16(n.condition); w.u16(n.arg); w.u16(at); }
    else if (n.type === 'event') { ways.push(out(n.next)); w.u8(3); w.u8(n.event); w.u16(at); w.u32(n.arg >>> 0); }
    else throw new Error('Start nodes only exist in Super Mario Galaxy 2');
  }
  for (const x of ways) w.u16(x);
  for (const x of ways) w.u8(x === NONE ? 0xff : 0);
  while (w.pos % 32) w.u8(0);
  w.patchU32(4, w.pos);
  const d = w.toUint8Array(); new DataView(d.buffer, d.byteOffset).setUint16(10, ways.length);
  s.bytes = d;
}
export const cloneFlow = (f) => ({ ...f, nodes: f.nodes.map((n) => ({ ...n, more: n.more?.slice() })), entries: f.entries.map((e) => ({ ...e })) });
/** Removes a node; whatever led to it now goes where it went. */
export function removeNode(flow, index) {
  const gone = flow.nodes[index], to = gone.type === 'branch' ? gone.yes : gone.next, fix = (x) => { if (x === index) x = to === index ? -1 : to; return x > index ? x - 1 : x; };
  flow.nodes.splice(index, 1);
  for (const n of flow.nodes) { if (n.type === 'branch') { n.yes = fix(n.yes); n.no = fix(n.no); n.more = n.more?.map(fix); } else n.next = fix(n.next); }
  flow.entries = flow.entries.filter((e) => e.node !== index).map((e) => ({ ...e, node: e.node > index ? e.node - 1 : e.node }));
}
