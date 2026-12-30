// Writes a new J3D model (.bmd) from triangles, simple materials and pictures: what "import a 3D
// model" makes. Indexed vertices, one shape per material, and materials the game lights like its own planets. One
// joint, or as many as the model has: then every vertex follows one of them, or several with a weight each.
import { BinaryWriter } from './binary.js';
import { encodeGX } from './gx.js';

const PAD = 'SMG Advanced Editor '; // the filler of the empty space, like the original tool's own text
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 3 + s.charCodeAt(i)) & 0xffff; return h; };
function nameTable(names) {
  const w = new BinaryWriter(256); w.u16(names.length); w.u16(0xffff);
  let at = 4 + names.length * 4;
  for (const n of names) { w.u16(hash(n)); w.u16(at); at += n.length + 1; }
  for (const n of names) w.cstr(n);
  return w.toUint8Array();
}
class Section {
  constructor(magic) { this.w = new BinaryWriter(4096); this.w.str(magic); this.w.u32(0); }
  offsets(n) { this.table = this.w.pos; for (let i = 0; i < n; i++) this.w.u32(0); }
  // Starts the block of offset number i.
  mark(i, align = 4) { this.pad(align); this.w.patchU32(this.table + i * 4, this.w.pos); }
  pad(a) { for (let i = 0; this.w.pos % a; i++) this.w.u8(PAD.charCodeAt(i % PAD.length)); }
  done() { this.pad(32); this.w.patchU32(4, this.w.size); return this.w.toUint8Array(); }
}
/** The game draws exactly one shape for each material: more would stay invisible, and a material without one crashes it. */
function onePerMaterial(m) {
  const used = [], byMaterial = new Map();
  for (const x of m.meshes) if (x.positions.length >= 9) { if (!byMaterial.has(x.material)) byMaterial.set(x.material, []); byMaterial.get(x.material).push(x); }
  const join = (list, part, size, empty) => {
    if (!list.some((x) => x[part]?.length)) return undefined;
    const out = []; for (const x of list) { const n = x.positions.length / 3 * size, v = x[part]?.length ? x[part] : null; for (let i = 0; i < n; i++) out.push(v ? v[i] : empty); }
    return out;
  };
  const meshes = [...byMaterial.keys()].sort((a, b) => a - b).map((k) => {
    const list = byMaterial.get(k); used.push(k);
    return list.length === 1 ? { ...list[0], material: used.length - 1 } : { material: used.length - 1, positions: join(list, 'positions', 3, 0), normals: join(list, 'normals', 3, 0), uvs: join(list, 'uvs', 2, 0), colors: join(list, 'colors', 4, 1), follow: join(list, 'follow', 1, 0) };
  });
  return { ...m, meshes, materials: used.map((i) => m.materials[i] || { name: `material_${i}` }) };
}
const finite = (v) => (Number.isFinite(v) ? v : 0);
/** How many different matrices the console holds while it draws one group of triangles. */
const SLOTS = 10;
/** Triangles in groups that need at most ten matrices each: [{ tris, matrices }]. of(vertex): the matrix it follows. */
export function matrixGroups(count, of) {
  const out = [], need = Int32Array.from({ length: count }, (_, i) => of(i)); let left = Array.from({ length: count / 3 }, (_, t) => t);
  while (left.length) {
    // A group is filled with everything that fits: first what needs nothing new, then what needs one matrix more, then the rest.
    const have = new Set(need.subarray(left[0] * 3, left[0] * 3 + 3)), tris = [];
    for (const free of [0, 1, 3]) { const rest = []; for (const t of left) { const a = need[t * 3], b = need[t * 3 + 1], c = need[t * 3 + 2], more = (have.has(a) ? 0 : 1) + (have.has(b) || b === a ? 0 : 1) + (have.has(c) || c === a || c === b ? 0 : 1); if (more > free || have.size + more > SLOTS) { rest.push(t); continue; } if (more) have.add(a).add(b).add(c); tris.push(t); } left = rest; }
    out.push({ tris, matrices: [...have] });
  }
  return out;
}
/**
 * The same model with more joints, which hold nothing and stay where they are: { name, scale, rotation, translation }[], as seen from
 * its first joint. The code of the game asks an object for some joints by name, and does not look whether there is one.
 */
export function addJoints(data, extra) {
  if (!extra.length) return data; const v = new DataView(data.buffer, data.byteOffset, data.byteLength), parts = []; let had = 0;
  for (let at = 0x20, n = v.getUint32(12); n > 0 && at + 8 <= data.length; n--) { const size = v.getUint32(at + 4); parts.push([String.fromCharCode(...data.subarray(at, at + 4)), data.subarray(at, at + size), new DataView(data.buffer, data.byteOffset + at, size)]); at += size; }
  const jnt = parts.find((p) => p[0] === 'JNT1'), inf = parts.find((p) => p[0] === 'INF1'); if (!jnt || !inf) throw new Error('This model has no joints'); had = jnt[2].getUint16(8);
  { // JNT1: the old entries as they are, the new ones after them
    const [, d, o] = jnt, s = new Section('JNT1'), w = s.w, rows = o.getUint32(12), order = o.getUint32(16), text = o.getUint32(20), names = Array.from({ length: had }, (_, i) => { let p = text + o.getUint16(text + 4 + i * 4 + 2), n = ''; while (d[p]) n += String.fromCharCode(d[p++]); return n; }), last = Math.max(-1, ...Array.from({ length: had }, (_, i) => o.getUint16(order + i * 2)));
    w.u16(had + extra.length); w.u16(0xffff); s.offsets(3); s.mark(0); w.bytes(d.subarray(rows, rows + (last + 1) * 0x40)); for (const j of extra) jointRow(w, j); s.mark(1); for (let i = 0; i < had; i++) w.u16(o.getUint16(order + i * 2)); extra.forEach((_, i) => w.u16(last + 1 + i)); s.mark(2); w.bytes(nameTable([...names, ...extra.map((j) => j.name)])); jnt[1] = s.done();
  }
  { // INF1: they hang from the first joint, whose branch is the last that ends
    const [, d, o] = inf, tree = o.getUint32(20), nodes = []; for (let p = tree; p + 4 <= d.length && o.getUint16(p); p += 4) nodes.push([o.getUint16(p), o.getUint16(p + 2)]);
    const more = extra.map((_, i) => [0x10, had + i]); if (nodes.at(-1)?.[0] === 2) nodes.splice(-1, 0, ...more); else nodes.push([1, 0], ...more, [2, 0]);
    const s = new Section('INF1'); s.w.bytes(d.subarray(8, tree)); for (const [t, i] of [...nodes, [0, 0]]) { s.w.u16(t); s.w.u16(i); } inf[1] = s.done();
  }
  const out = new Uint8Array(0x20 + parts.reduce((n, p) => n + p[1].length, 0)); out.set(data.subarray(0, 0x20)); new DataView(out.buffer).setUint32(8, out.length); let at = 0x20; for (const p of parts) { out.set(p[1], at); at += p[1].length; } return out;
}
/** One joint of JNT1. box: how far it reaches, for the first one. */
function jointRow(w, j, box = null) { const turn = (a) => { const t = a / Math.PI * 0x8000; w.s16(((Math.round(t) + 0x8000) % 0x10000 + 0x10000) % 0x10000 - 0x8000); }, none = [0, 0, 0]; w.u16(0); w.u8(j.ignoreParentScale ? 1 : 0); w.u8(255); w.vec3(j.scale); j.rotation.forEach(turn); w.u16(0xffff); w.vec3(j.translation); w.f32(box ? box[0] : 0); w.vec3(box ? box[1] : none); w.vec3(box ? box[2] : none); }
/** Joints, and what the vertices follow, as the file wants it: matrices of one joint first, mixed ones after them. */
function rigOf({ joints, matrices, inverse }, meshes, name) {
  if (!joints?.length) return { joints: [{ name: name || 'Root', parent: -1, scale: [1, 1, 1], rotation: [0, 0, 0], translation: [0, 0, 0] }], rigid: [0], mixes: [], inverse: [], place: null };
  const used = new Set(); for (const m of meshes) for (const f of m.follow || [0]) used.add(f); const list = [...used].sort((a, b) => a - b), rigid = list.filter((i) => !matrices[i].mix), mixed = list.filter((i) => matrices[i].mix), place = new Map([...rigid, ...mixed].map((i, k) => [i, k]));
  return { joints, rigid: rigid.map((i) => matrices[i].joint), mixes: mixed.map((i) => matrices[i].mix), inverse, place };
}

/**
 * @param {{ name?: string, meshes: { material: number, positions: number[], normals: number[], uvs?: number[], colors?: number[] }[],
 *   materials: { name: string, texture?: number, color?: number[], alpha?: 'opaque'|'cutout'|'blend', doubleSided?: boolean, unlit?: boolean }[],
 *   textures: { name: string, width: number, height: number, rgba: Uint8Array, format?: number, wrapS?: number, wrapT?: number }[] }} m
 * meshes hold 3 vertices per triangle, counter-clockwise seen from outside.
 * With joints: m.joints: { name, parent, scale, rotation, translation }[], parents before their children, the first one
 * holds all others; m.matrices: ({ joint } | { mix: [joint, weight][] })[]; every mesh has follow, for each vertex the
 * matrix it goes with. Vertices of one joint are given as seen from that joint, mixed ones where they are in the model;
 * m.inverse: for each joint 12 numbers that turn the second into the first. m.box: { min, max }, how far it ever reaches.
 */
export function writeBMD(input) {
  const m = onePerMaterial(input), meshes = m.meshes;
  if (!meshes.length) throw new Error('The model has no triangles');
  const rig = rigOf(m, meshes, m.name), bones = !!rig.place;
  // Shared vertex arrays.
  const pools = { p: new Map(), n: new Map(), c: new Map(), t: new Map() }, data = { p: [], n: [], c: [], t: [] };
  const index = (k, values) => {
    const key = values.join(','); let i = pools[k].get(key);
    if (i === undefined) { i = pools[k].size; if (i > 0xfffe) throw new Error('The model is too detailed: at most 65,535 different points, normals and texture positions'); pools[k].set(key, i); data[k].push(...values); }
    return i;
  };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const shapes = meshes.map((mesh) => {
    // The lit colour comes from the vertices, so the colour of the material goes into them.
    const hasColor = !!mesh.colors?.length, tint = m.materials[mesh.material]?.color || [1, 1, 1, 1], see = m.materials[mesh.material]?.alpha === 'blend', verts = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.positions.length / 3; i++) {
      const P = [0, 1, 2].map((k) => Math.fround(finite(mesh.positions[i * 3 + k])));
      P.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); });
      let N = [0, 1, 2].map((k) => finite(mesh.normals[i * 3 + k])); const l = Math.hypot(...N) || 1; N = N.map((x) => Math.round(x / l * 16384));
      const T = mesh.uvs?.length ? [0, 1].map((k) => Math.round(finite(mesh.uvs[i * 2 + k]) * 4096) / 4096) : [0, 0];
      const C = [0, 1, 2, 3].map((k) => Math.max(0, Math.min(255, Math.round((hasColor ? finite(mesh.colors[i * 4 + k]) : 1) * (k < 3 || see ? tint[k] ?? 1 : 1) * 255))));
      verts.push([index('p', P), index('n', N), index('c', C), index('t', T)]); if (bones) verts.at(-1).follow = rig.place.get(mesh.follow?.[i] ?? 0) ?? 0;
    }
    lo.forEach((x, k) => { min[k] = Math.min(min[k], x); max[k] = Math.max(max[k], hi[k]); });
    const groups = bones ? matrixGroups(verts.length, (i) => verts[i].follow) : null;
    return { material: mesh.material, verts, groups, lo: m.box?.min || lo, hi: m.box?.max || hi };
  }), packets = shapes.reduce((n, s) => n + (s.groups?.length || 1), 0); if (m.box) { min.splice(0, 3, ...m.box.min); max.splice(0, 3, ...m.box.max); }
  const radius = (lo, hi) => Math.hypot(...lo.map((x, k) => Math.max(Math.abs(x), Math.abs(hi[k]))));
  const sections = [];

  { // INF1: joint 0 › material › shape, then the other joints
    const s = new Section('INF1'), w = s.w;
    w.u16(!bones ? 1 : rig.joints.some((j) => j.ignoreParentScale) ? 2 : 0); w.u16(0xffff); w.u32(packets); w.u32(data.p.length / 3); w.u32(0x18);
    const node = (t, i) => { w.u16(t); w.u16(i); };
    node(0x10, 0); node(1, 0);
    // One branch per shape, each with its own material.
    shapes.forEach((sh, i) => { node(0x11, sh.material); node(1, 0); node(0x12, i); node(2, 0); });
    const under = (p) => rig.joints.forEach((j, i) => { if (!i || j.parent !== p) return; node(0x10, i); if (rig.joints.some((x, k) => k && x.parent === i)) { node(1, 0); under(i); node(2, 0); } }); under(0);
    node(2, 0); node(0, 0);
    sections.push(s.done());
  }
  { // VTX1
    const s = new Section('VTX1'), w = s.w;
    s.offsets(14);
    s.mark(0, 32);
    const fmt = (attr, cnt, type, frac) => { w.u32(attr); w.u32(cnt); w.u32(type); w.u8(frac); w.u8(255); w.u16(0xffff); };
    fmt(9, 1, 4, 0); fmt(10, 0, 3, 14); fmt(11, 1, 5, 0); fmt(13, 1, 4, 0); fmt(255, 1, 0, 0);
    s.mark(1, 32); for (const x of data.p) w.f32(x);
    s.mark(2, 32); for (const x of data.n) w.s16(x);
    s.mark(4, 32); for (const x of data.c) w.u8(x);
    s.mark(6, 32); for (const x of data.t) w.f32(x);
    sections.push(s.done());
  }
  { // EVP1: how joints are mixed
    const s = new Section('EVP1'), w = s.w, mixes = rig.mixes; w.u16(mixes.length); w.u16(0xffff); s.offsets(4);
    if (mixes.length) { s.mark(0); for (const x of mixes) w.u8(x.length); s.mark(1); for (const x of mixes) for (const [j] of x) w.u16(j); s.mark(2); for (const x of mixes) for (const [, v] of x) w.f32(v); s.mark(3); for (const x of rig.inverse) for (const v of x) w.f32(v); }
    sections.push(s.done());
  }
  { // DRW1: the matrices vertices follow. The game takes the number of mixed ones off the whole, so those are there twice, as in its own files
    const s = new Section('DRW1'), w = s.w, all = [...rig.rigid.map((j) => [0, j]), ...[0, 1].flatMap(() => rig.mixes.map((_, i) => [1, i]))];
    w.u16(all.length); w.u16(0xffff); s.offsets(2); s.mark(0); for (const [mixed] of all) w.u8(mixed); s.mark(1, 2); for (const [, i] of all) w.u16(i); sections.push(s.done());
  }
  { // JNT1
    // The first joint says how big everything is: the game decides with it when the object is out of sight.
    const s = new Section('JNT1'), w = s.w;
    w.u16(rig.joints.length); w.u16(0xffff); s.offsets(3);
    s.mark(0); rig.joints.forEach((j, i) => jointRow(w, j, i ? null : [radius(min, max), min, max]));
    s.mark(1); rig.joints.forEach((_, i) => w.u16(i)); s.mark(2); w.bytes(nameTable(rig.joints.map((j) => j.name)));
    sections.push(s.done());
  }
  { // SHP1: every shape is lists of triangles, 16-bit indices
    const s = new Section('SHP1'), w = s.w;
    w.u16(shapes.length); w.u16(0xffff); s.offsets(8);
    s.mark(0); let first = 0;
    shapes.forEach((sh) => { const n = sh.groups?.length || 1; w.u8(bones ? 3 : 0); w.u8(255); w.u16(n); w.u16(0); w.u16(first); w.u16(first); first += n; w.u16(0xffff); w.f32(radius(sh.lo, sh.hi)); w.vec3(sh.lo); w.vec3(sh.hi); });
    s.mark(1); shapes.forEach((_, i) => w.u16(i));
    s.mark(3, 32); for (const [a, t] of [...(bones ? [[0, 1]] : []), [9, 3], [10, 3], [11, 3], [13, 3], [255, 0]]) { w.u32(a); w.u32(t); }
    const groups = shapes.flatMap((sh) => sh.groups || [{ tris: null, matrices: [0] }]), of = shapes.flatMap((sh) => (sh.groups || [0]).map(() => sh));
    s.mark(4); for (const g of groups) for (const x of g.matrices) w.u16(x);
    s.mark(5, 32);
    const base = w.pos, lists = groups.map((g, n) => {
      const at = w.pos - base, all = of[n].verts, verts = g.tris ? g.tris.flatMap((t) => [all[t * 3], all[t * 3 + 1], all[t * 3 + 2]]) : all, slot = bones && new Map(g.matrices.map((x, i) => [x, i * 3]));
      for (let i = 0; i < verts.length; i += 65532) {
        const part = verts.slice(i, i + 65532);
        w.u8(0x90); w.u16(part.length);
        // The hardware takes clockwise triangles as front faces.
        for (let k = 0; k < part.length; k += 3) for (const j of [k, k + 2, k + 1]) { if (slot) w.u8(slot.get(part[j].follow)); for (const x of part[j]) w.u16(x); }
      }
      while ((w.pos - base) % 32) w.u8(0);
      return [w.pos - base - at, at];
    });
    let row = 0; s.mark(6); for (const g of groups) { w.u16(g.matrices[0]); w.u16(g.matrices.length); w.u32(row); row += g.matrices.length; }
    s.mark(7); for (const [size, at] of lists) { w.u32(size); w.u32(at); }
    sections.push(s.done());
  }
  { // MAT3
    const s = new Section('MAT3'), w = s.w, M = m.materials;
    w.u16(M.length); w.u16(0xffff); s.offsets(30);
    const none = (n) => { for (let i = 0; i < n; i++) w.u16(0xffff); };
    s.mark(0);
    M.forEach((x, i) => {
      const tex = x.texture ?? -1, blend = x.alpha === 'blend', cut = x.alpha === 'cutout';
      w.u8(blend ? 4 : cut ? 2 : 1); w.u8(x.doubleSided ? 1 : 0); w.u8(0); w.u8(tex >= 0 ? 0 : 1); w.u8(0); w.u8(cut ? 1 : 0); w.u8(blend ? 1 : 0); w.u8(0);
      w.u16(i); w.u16(i);
      w.u16(x.unlit ? 2 : 0); w.u16(1); w.u16(3); w.u16(3); // colour and alpha channels
      w.u16(0); w.u16(0); none(8);
      w.u16(tex >= 0 ? 0 : 0xffff); none(7); none(8); none(10); none(20);
      w.u16(tex >= 0 ? tex : 0xffff); none(7);
      for (let k = 0; k < 4; k++) w.u16(0);
      for (let k = 0; k < 16; k++) w.u8(0x0c); for (let k = 0; k < 16; k++) w.u8(0x1c);
      w.u16(tex >= 0 ? 0 : 1); none(15);
      for (let k = 0; k < 4; k++) w.u16(k);
      w.u16(tex >= 0 ? 0 : 1); none(15);
      w.u16(0); none(15);
      w.u16(0); none(3); none(12);
      w.u16(0); w.u16(cut ? 1 : 0); w.u16(blend ? 1 : 0); w.u16(0);
    });
    s.mark(1); M.forEach((_, i) => w.u16(i));
    s.mark(2); w.bytes(nameTable(M.map((x) => x.name)));
    s.mark(4); w.u32(2); w.u32(0); // cull back, none
    s.mark(5); for (const x of M) (x.color || [1, 1, 1, 1]).forEach((c) => w.u8(Math.round(Math.max(0, Math.min(1, c)) * 255)));
    s.mark(6); w.u8(1);
    s.mark(7);
    const chan = (lit, vtx, mask, diff, attn) => { w.u8(lit); w.u8(vtx); w.u8(mask); w.u8(diff); w.u8(attn); w.u8(0); w.u16(0xffff); };
    chan(1, 1, 3, 2, 2); chan(0, 1, 0, 2, 2); chan(0, 1, 0, 2, 2); chan(0, 0, 0, 0, 2);
    s.mark(8); w.u32(0x323232ff);
    s.mark(10); w.u8(1); w.u8(0);
    s.mark(11); w.u8(1); w.u8(4); w.u8(60); w.u8(255);
    if (m.textures.length) { s.mark(15); m.textures.forEach((_, i) => w.u16(i)); }
    s.mark(16); w.u8(0); w.u8(0); w.u8(4); w.u8(255); w.u8(255); w.u8(255); w.u8(4); w.u8(255);
    s.mark(17); for (let k = 0; k < 4; k++) for (const c of k === 0 ? [255, 255, 255, 255] : [0, 0, 0, 255]) w.s16(c);
    s.mark(18); w.u32(0xffffffff);
    s.mark(19); w.u8(1);
    s.mark(20);
    // texture × lit colour; without a texture, the lit colour alone
    const stage = (ci, ai) => { w.u8(255); for (const x of ci) w.u8(x); w.u8(0); w.u8(0); w.u8(0); w.u8(1); w.u8(0); for (const x of ai) w.u8(x); w.u8(0); w.u8(0); w.u8(0); w.u8(1); w.u8(0); w.u8(255); };
    stage([15, 8, 10, 15], [7, 4, 5, 7]); stage([15, 15, 15, 10], [7, 7, 7, 5]);
    s.mark(21); w.u8(0); w.u8(0); w.u16(0xffff);
    s.mark(22); w.u8(0); w.u8(1); w.u8(2); w.u8(3);
    s.mark(23); w.u8(0); w.u8(0); w.u16(320); for (let k = 0; k < 4; k++) w.f32([0, 0, 0.1, 10000][k]); w.u32(0xffffffff); for (let k = 0; k < 10; k++) w.u16(0);
    s.mark(24); for (const [c0, r0, op, c1, r1] of [[7, 0, 0, 7, 0], [6, 128, 0, 3, 255]]) { w.u8(c0); w.u8(r0); w.u8(op); w.u8(c1); w.u8(r1); w.u8(255); w.u16(0xffff); }
    s.mark(25); for (const [t, a, b] of [[0, 1, 0], [1, 4, 5]]) { w.u8(t); w.u8(a); w.u8(b); w.u8(3); }
    s.mark(26); for (const z of [[1, 3, 1], [1, 3, 0]]) { for (const x of z) w.u8(x); w.u8(255); }
    s.mark(27); w.u8(1); w.u8(0);
    s.mark(28); w.u8(1);
    s.mark(29); w.u8(0); w.u8(255); w.u8(255); w.u8(255); w.vec3([1, 1, 1]); // the game reads it for every material: without it a console crashes
    sections.push(s.done());
  }
  { // TEX1
    const s = new Section('TEX1'), w = s.w, T = m.textures;
    w.u16(T.length); w.u16(0xffff); s.offsets(2);
    s.mark(0, 32);
    const heads = w.pos, enc = T.map((t) => { const levels = Math.max(1, Math.min(5, Math.floor(Math.log2(Math.min(t.width, t.height))) - 2)); return { ...t, levels, format: t.format ?? 14, data: encodeGX(t.rgba, t.width, t.height, t.format ?? 14, levels) }; });
    for (const t of enc) {
      w.u8(t.format); w.u8(t.format === 5 || t.format === 6 ? 2 : 0); w.u16(t.width); w.u16(t.height); w.u8(t.wrapS ?? 1); w.u8(t.wrapT ?? 1); w.u8(0); w.u8(0); w.u16(0); w.u32(0);
      w.u8(t.levels > 1 ? 1 : 0); w.u8(0); w.u8(0); w.u8(0); w.u8(t.levels > 1 ? 5 : 1); w.u8(1); w.s8(0); w.s8((t.levels - 1) * 8); w.u8(t.levels); w.u8(0); w.s16(0); w.u32(0);
    }
    enc.forEach((t, i) => { s.pad(32); w.patchU32(heads + i * 32 + 28, w.pos - (heads + i * 32)); w.bytes(t.data); });
    s.mark(1); w.bytes(nameTable(T.map((t) => t.name)));
    sections.push(s.done());
  }
  const total = 0x20 + sections.reduce((n, s) => n + s.length, 0), out = new Uint8Array(total), v = new DataView(out.buffer);
  out.set([...'J3D2bmd3'].map((c) => c.charCodeAt(0))); v.setUint32(8, total); v.setUint32(12, sections.length); out.set([...'SVR3'].map((c) => c.charCodeAt(0)), 16); out.fill(255, 20, 32);
  let at = 0x20; for (const s of sections) { out.set(s, at); at += s.length; }
  return out;
}
