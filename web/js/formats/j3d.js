// J3D models (.bdl / .bmd) of Super Mario Galaxy: joints, skinning, meshes, materials (TEV) and textures.
// parseJ3D reads everything the 3D view needs. Vertices are kept with the matrix they follow, so the
// rest pose and any animation are computed from the same data (see poseMatrices / poseVertices).

import { decodeGX, decodePalette, isIndexed, TEXTURE_FORMATS, encodeGX, encodeIndexed, texturesSize } from './gx.js';

const dec = new TextDecoder('shift_jis');
export const isJ3D = (d) => d?.length > 0x20 && d[0] === 0x4a && d[1] === 0x33 && d[2] === 0x44 && d[3] === 0x32 && d[4] === 0x62 && (d[5] === 0x6d || d[5] === 0x64);

function nameTable(d, v, at) {
  const out = [], count = v.getUint16(at);
  for (let i = 0; i < count; i++) { const o = at + v.getUint16(at + 4 + i * 4 + 2); let e = o; while (d[e]) e++; out.push(dec.decode(d.subarray(o, e))); }
  return out;
}

export function j3dSections(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), out = [];
  for (let at = 0x20, i = 0; i < v.getUint32(0xc) && at + 8 <= d.length; i++) { const size = v.getUint32(at + 4); out.push({ magic: String.fromCharCode(...d.subarray(at, at + 4)), at, size }); if (!size) break; at += size; }
  return out;
}

export function parseJ3D(d) {
  if (!isJ3D(d)) throw new Error('Not a J3D model (BMD / BDL)');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), S = {};
  for (const s of j3dSections(d)) S[s.magic] ??= s.at;
  const u8 = (o) => d[o], u16 = (o) => v.getUint16(o), s16 = (o) => v.getInt16(o), u32 = (o) => v.getUint32(o), f32 = (o) => v.getFloat32(o);

  const joints = [];
  if (S.JNT1 !== undefined) {
    const b = S.JNT1, n = u16(b + 8), names = nameTable(d, v, b + u32(b + 0x14));
    for (let i = 0; i < n; i++) {
      const o = b + u32(b + 0xc) + u16(b + u32(b + 0x10) + i * 2) * 0x40, k = Math.PI / 0x8000;
      joints.push({ name: names[i] ?? `joint${i}`, parent: -1, ignoreParentScale: u8(o + 2) === 1, scale: [f32(o + 4), f32(o + 8), f32(o + 12)],
        rotation: [s16(o + 16) * k, s16(o + 18) * k, s16(o + 20) * k], translation: [f32(o + 24), f32(o + 28), f32(o + 32)] });
    }
  }
  // Scene graph: which joint each joint hangs from, and which material draws each shape.
  const draws = [];
  {
    const b = S.INF1, stack = [];
    let o = b + u32(b + 0x14), joint = -1, material = -1;
    for (;; o += 4) {
      const type = u16(o), index = u16(o + 2);
      if (type === 0) break;
      if (type === 1) stack.push([joint, material]);
      else if (type === 2) [joint, material] = stack.pop() ?? [-1, -1];
      else if (type === 0x10) { if (joints[index]) joints[index].parent = stack.length ? stack.at(-1)[0] : -1; joint = index; }
      else if (type === 0x11) material = index;
      else if (type === 0x12) draws.push({ shape: index, material, joint });
    }
  }

  const envelopes = [], inverseBind = [];
  if (S.EVP1 !== undefined) {
    const b = S.EVP1, n = u16(b + 8);
    if (n) {
      const counts = b + u32(b + 12), index = b + u32(b + 16), weight = b + u32(b + 20), inv = b + u32(b + 24);
      let k = 0;
      for (let i = 0; i < n; i++) { const e = []; for (let j = 0; j < u8(counts + i); j++, k++) e.push([u16(index + k * 2), f32(weight + k * 4)]); envelopes.push(e); }
      for (let i = 0; i < joints.length && inv + i * 48 + 48 <= d.length; i++) inverseBind.push(Array.from({ length: 12 }, (_, m) => f32(inv + i * 48 + m * 4)));
    }
  }
  const drawMatrices = [];
  if (S.DRW1 !== undefined) { const b = S.DRW1, n = u16(b + 8); for (let i = 0; i < n; i++) drawMatrices.push({ weighted: u8(b + u32(b + 12) + i) === 1, index: u16(b + u32(b + 16) + i * 2) }); }

  // Vertex arrays.
  const arrays = {}, vb = S.VTX1, vtxEnd = vb + u32(vb + 4);
  const arrayOffset = { 9: 0xc, 10: 0x10, 11: 0x18, 12: 0x1c, 13: 0x20, 14: 0x24, 15: 0x28, 16: 0x2c, 17: 0x30, 18: 0x34, 19: 0x38, 20: 0x3c };
  for (let o = vb + u32(vb + 8); u32(o) !== 0xff; o += 16) {
    const attr = u32(o), cnt = u32(o + 4), type = u32(o + 8), frac = u8(o + 12), off = arrayOffset[attr] && u32(vb + arrayOffset[attr]);
    if (!off) continue;
    if (attr === 11 || attr === 12) arrays[attr] = { at: vb + off, color: type, size: [2, 3, 4, 2, 3, 4][type] };
    else {
      const n = attr === 9 ? 2 + cnt : attr === 10 ? 3 : 1 + cnt, bytes = [1, 1, 2, 2, 4][type];
      arrays[attr] = { at: vb + off, n, type, scale: 1 / (1 << frac), size: n * bytes, bytes };
    }
  }
  const readVec = (a, i, out, at, n) => {
    const o = a.at + i * a.size;
    for (let k = 0; k < n; k++) {
      if (k >= a.n) { out[at + k] = 0; continue; }
      const p = o + k * a.bytes;
      if (p + a.bytes > vtxEnd) { out[at + k] = 0; continue; }
      out[at + k] = a.type === 4 ? f32(p) : (a.type === 3 ? s16(p) : a.type === 2 ? u16(p) : a.type === 1 ? v.getInt8(p) : u8(p)) * a.scale;
    }
  };
  const readColor = (a, i, out, at) => {
    const o = a.at + i * a.size;
    if (o + a.size > d.length) { out.set([1, 1, 1, 1], at); return; }
    let c;
    switch (a.color) {
      case 0: { const x = u16(o); c = [(x >> 11) / 31, ((x >> 5) & 63) / 63, (x & 31) / 31, 1]; break; }
      case 1: case 2: c = [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, 1]; break;
      case 3: { const x = u16(o); c = [(x >> 12) / 15, ((x >> 8) & 15) / 15, ((x >> 4) & 15) / 15, (x & 15) / 15]; break; }
      case 4: { const x = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2]; c = [(x >> 18) / 63, ((x >> 12) & 63) / 63, ((x >> 6) & 63) / 63, (x & 63) / 63]; break; }
      default: c = [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, d[o + 3] / 255];
    }
    out.set(c, at);
  };

  // Shapes: display lists expanded to triangles.
  const shapes = [];
  {
    const b = S.SHP1, n = u16(b + 8), init = b + u32(b + 12), remap = b + u32(b + 16), attrs = b + u32(b + 0x18), mtxTable = b + u32(b + 0x1c), prim = b + u32(b + 0x20), mtxData = b + u32(b + 0x24), packets = b + u32(b + 0x28);
    for (let i = 0; i < n; i++) {
      const o = init + u16(remap + i * 2) * 0x28, groups = u16(o + 2), layout = [];
      for (let a = attrs + u16(o + 4); u32(a) !== 0xff; a += 8) layout.push([u32(a), u32(a + 4)]);
      const posIdx = [], nrmIdx = [], clrIdx = [[], []], uvIdx = [[], [], [], [], [], [], [], []], mtx = [];
      const current = new Array(10).fill(0);
      for (let g = 0; g < groups; g++) {
        const m = mtxData + (u16(o + 6) + g) * 8, useMtx = u16(m), count = u16(m + 2), first = u32(m + 4);
        if (count) for (let k = 0; k < count; k++) { const x = u16(mtxTable + (first + k) * 2); if (x !== 0xffff) current[k] = x; }
        const loc = packets + (u16(o + 8) + g) * 8, size = u32(loc), start = prim + u32(loc + 4);
        let p = start;
        while (p < start + size) {
          const op = d[p++], kind = op & 0xf8;
          if (op === 0) continue;
          if (kind < 0x80) break;
          const count2 = u16(p); p += 2;
          const verts = [];
          for (let k = 0; k < count2; k++) {
            const vert = { m: count ? current[0] : useMtx, p: 0, n: -1, c: [-1, -1], t: [-1, -1, -1, -1, -1, -1, -1, -1] };
            for (const [attr, type] of layout) {
              const val = type === 3 ? u16(p) : d[p];
              p += type === 3 ? 2 : 1;
              if (attr === 0) vert.m = current[(val / 3) | 0];
              else if (attr === 9) vert.p = val; else if (attr === 10) vert.n = val;
              else if (attr === 11 || attr === 12) vert.c[attr - 11] = val;
              else if (attr >= 13 && attr <= 20) vert.t[attr - 13] = val;
            }
            verts.push(vert);
          }
          const tri = (a, b2, c) => { for (const x of [verts[a], verts[b2], verts[c]]) { posIdx.push(x.p); nrmIdx.push(x.n); mtx.push(x.m); clrIdx[0].push(x.c[0]); clrIdx[1].push(x.c[1]); for (let t = 0; t < 8; t++) uvIdx[t].push(x.t[t]); } };
          if (kind === 0x98) for (let k = 2; k < verts.length; k++) { if (k & 1) tri(k - 1, k - 2, k); else tri(k - 2, k - 1, k); }
          else if (kind === 0xa0) for (let k = 2; k < verts.length; k++) tri(0, k - 1, k);
          else if (kind === 0x90) for (let k = 2; k < verts.length; k += 3) tri(k - 2, k - 1, k);
          else if (kind === 0x80) for (let k = 3; k < verts.length; k += 4) { tri(k - 3, k - 2, k - 1); tri(k - 3, k - 1, k); }
        }
      }
      const has = (a) => arrays[a] && layout.some((l) => l[0] === a), count = posIdx.length;
      const s = { index: i, matrixType: u8(o), count, mtx: Uint16Array.from(mtx), position: new Float32Array(count * 3), normal: has(10) ? new Float32Array(count * 3) : null, colors: [], uvs: [], posIdx: Uint32Array.from(posIdx) };
      for (let k = 0; k < count; k++) readVec(arrays[9], posIdx[k], s.position, k * 3, 3);
      if (s.normal) for (let k = 0; k < count; k++) readVec(arrays[10], nrmIdx[k], s.normal, k * 3, 3);
      for (let c = 0; c < 2; c++) { if (!has(11 + c)) { s.colors.push(null); continue; } const a = new Float32Array(count * 4); for (let k = 0; k < count; k++) readColor(arrays[11 + c], clrIdx[c][k], a, k * 4); s.colors.push(a); }
      for (let t = 0; t < 8; t++) { if (!has(13 + t)) { s.uvs.push(null); continue; } const a = new Float32Array(count * 2); for (let k = 0; k < count; k++) readVec(arrays[13 + t], uvIdx[t][k], a, k * 2, 2); s.uvs.push(a); }
      shapes.push(s);
    }
  }

  const textures = parseTEX1(d, S.TEX1);
  const materials = S.MAT3 !== undefined ? parseMAT3(d, v, S.MAT3) : [];
  return { data: d, joints, draws, envelopes, inverseBind, drawMatrices, shapes, materials, textures };
}

export function parseTEX1(d, b = j3dSections(d).find((s) => s.magic === 'TEX1')?.at) {
  if (b === undefined) return [];
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), n = v.getUint16(b + 8);
  if (!n) return [];
  const names = nameTable(d, v, b + v.getUint32(b + 0x10)), base = b + v.getUint32(b + 0xc);
  return Array.from({ length: n }, (_, i) => ({ name: names[i] ?? `texture${i}`, ...readBTI(d, base + i * 0x20) }));
}

// A BTI header, inside a model or at the start of a .bti file.
export function readBTI(d, o = 0) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const t = { headerAt: o, format: d[o], alpha: d[o + 1], width: v.getUint16(o + 2), height: v.getUint16(o + 4), wrapS: d[o + 6], wrapT: d[o + 7], paletteFormat: d[o + 9], paletteCount: v.getUint16(o + 10), paletteAt: o + v.getUint32(o + 12),
    minFilter: d[o + 20], magFilter: d[o + 21], minLod: v.getInt8(o + 22), maxLod: v.getInt8(o + 23), levels: Math.max(1, d[o + 24]), dataAt: o + v.getUint32(o + 28), data: d };
  if (!(t.format in TEXTURE_FORMATS) || !t.width || !t.height || t.width > 4096 || t.height > 4096) throw new Error('Not a BTI texture');
  return t;
}
export function textureRGBA(t) {
  return (t._rgba ??= decodeGX(t.data, t.dataAt, t.width, t.height, t.format, isIndexed(t.format) ? decodePalette(t.data, t.paletteAt, t.paletteCount, t.paletteFormat) : null));
}

function parseMAT3(d, v, b) {
  const u8 = (o) => d[o], u16 = (o) => v.getUint16(o), s16 = (o) => v.getInt16(o), u32 = (o) => v.getUint32(o), f32 = (o) => v.getFloat32(o);
  const n = u16(b + 8), P = (i) => b + u32(b + 12 + i * 4), names = nameTable(d, v, P(2));
  const rgba8 = (o) => [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, d[o + 3] / 255];
  const at = (table, idx, size, read) => (idx === 0xffff ? null : read(P(table) + idx * size));
  const list = (o, count, table, size, read) => Array.from({ length: count }, (_, i) => at(table, u16(o + i * 2), size, read));
  const out = [];
  for (let i = 0; i < n; i++) {
    const o = P(0) + u16(P(1) + i * 2) * 0x14c;
    const nStages = u8(P(19) + u8(o + 4)), nGens = u8(P(10) + u8(o + 3)), nChans = u8(P(6) + u8(o + 2));
    const z = P(26) + u8(o + 6) * 4;
    out.push({
      name: names[i] ?? `material${i}`, at: o, mode: u8(o), cull: u32(P(4) + u8(o + 1) * 4), nChans, nStages, nGens,
      z: { test: !!u8(z), func: u8(z + 1), write: !!u8(z + 2) },
      matColor: list(o + 8, 2, 5, 4, rgba8), ambColor: list(o + 0x14, 2, 8, 4, rgba8),
      chans: list(o + 0xc, 4, 7, 8, (p) => ({ lit: !!u8(p), matVertex: u8(p + 1) === 1, lights: u8(p + 2), diffuse: u8(p + 3), attn: u8(p + 4), ambVertex: u8(p + 5) === 1 })),
      texGens: list(o + 0x28, 8, 11, 4, (p) => ({ type: u8(p), src: u8(p + 1), mtx: u8(p + 2) })).slice(0, nGens),
      texMtx: list(o + 0x48, 10, 13, 0x64, (p) => ({ projection: u8(p), mode: u8(p + 1) & 0x3f, maya: u8(p + 1) >> 7, center: [f32(p + 4), f32(p + 8), f32(p + 12)], scale: [f32(p + 16), f32(p + 20)], rotation: s16(p + 24) * Math.PI / 0x8000, translation: [f32(p + 28), f32(p + 32)], effect: Array.from({ length: 16 }, (_, k) => f32(p + 36 + k * 4)) })),
      texNo: list(o + 0x84, 8, 15, 2, u16),
      konst: list(o + 0x94, 4, 18, 4, rgba8).map((c) => c || [1, 1, 1, 1]),
      kColorSel: Array.from({ length: 16 }, (_, k) => u8(o + 0x9c + k)), kAlphaSel: Array.from({ length: 16 }, (_, k) => u8(o + 0xac + k)),
      orders: list(o + 0xbc, 16, 16, 4, (p) => ({ coord: u8(p), map: u8(p + 1), chan: u8(p + 2) })).slice(0, nStages),
      regs: list(o + 0xdc, 4, 17, 8, (p) => [s16(p) / 255, s16(p + 2) / 255, s16(p + 4) / 255, s16(p + 6) / 255]).map((c) => c || [0, 0, 0, 0]),
      stages: list(o + 0xe4, 16, 20, 20, (p) => ({ ci: [u8(p + 1), u8(p + 2), u8(p + 3), u8(p + 4)], cop: u8(p + 5), cbias: u8(p + 6), cscale: u8(p + 7), cclamp: u8(p + 8), creg: u8(p + 9), ai: [u8(p + 10), u8(p + 11), u8(p + 12), u8(p + 13)], aop: u8(p + 14), abias: u8(p + 15), ascale: u8(p + 16), aclamp: u8(p + 17), areg: u8(p + 18) })).slice(0, nStages),
      swaps: list(o + 0x104, 16, 21, 4, (p) => ({ ras: u8(p), tex: u8(p + 1) })).slice(0, nStages),
      swapTables: list(o + 0x124, 4, 22, 4, (p) => [u8(p), u8(p + 1), u8(p + 2), u8(p + 3)]),
      alphaTest: at(24, u16(o + 0x146), 8, (p) => ({ comp0: u8(p), ref0: u8(p + 1) / 255, op: u8(p + 2), comp1: u8(p + 3), ref1: u8(p + 4) / 255 })),
      blend: at(25, u16(o + 0x148), 4, (p) => ({ type: u8(p), src: u8(p + 1), dst: u8(p + 2) })),
      colorAt: { mat: P(5) + u16(o + 8) * 4, regs: Array.from({ length: 4 }, (_, k) => (u16(o + 0xdc + k * 2) === 0xffff ? null : P(17) + u16(o + 0xdc + k * 2) * 8)), konst: Array.from({ length: 4 }, (_, k) => (u16(o + 0x94 + k * 2) === 0xffff ? null : P(18) + u16(o + 0x94 + k * 2) * 4)) },
    });
  }
  return out;
}

// ---- Pose ------------------------------------------------------------------------------------
// Matrices are 12 numbers, row by row (3x4).
export const mul34 = (a, b) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
};
export function srt34([sx, sy, sz], [rx, ry, rz], [tx, ty, tz]) {
  const cx = Math.cos(rx), sX = Math.sin(rx), cy = Math.cos(ry), sY = Math.sin(ry), cz = Math.cos(rz), sZ = Math.sin(rz);
  return [cy * cz * sx, (sX * sY * cz - cx * sZ) * sy, (cx * sY * cz + sX * sZ) * sz, tx, cy * sZ * sx, (sX * sY * sZ + cx * cz) * sy, (cx * sY * sZ - sX * cz) * sz, ty, -sY * sx, sX * cy * sy, cx * cy * sz, tz];
}
// World matrix of every joint. `local(i, joint)` may give another { scale, rotation, translation }.
export function jointMatrices(model, local = null) {
  const world = [], scales = [];
  const get = (i) => {
    if (world[i]) return world[i];
    const j = model.joints[i], l = local?.(i, j) || j;
    scales[i] = l.scale;
    if (j.parent >= 0 && j.parent !== i) {
      const p = get(j.parent);
      if (j.ignoreParentScale) {
        // Maya segment scale compensate: translation stays scaled by parent, orientation/scale undo parent's local scale.
        const ps = scales[j.parent] || [1, 1, 1], ix = ps[0] ? 1 / ps[0] : 1, iy = ps[1] ? 1 / ps[1] : 1, iz = ps[2] ? 1 / ps[2] : 1, [tx, ty, tz] = l.translation;
        const base = [
          p[0] * ix, p[1] * iy, p[2] * iz, p[0] * tx + p[1] * ty + p[2] * tz + p[3],
          p[4] * ix, p[5] * iy, p[6] * iz, p[4] * tx + p[5] * ty + p[6] * tz + p[7],
          p[8] * ix, p[9] * iy, p[10] * iz, p[8] * tx + p[9] * ty + p[10] * tz + p[11],
        ];
        return (world[i] = mul34(base, srt34(l.scale, l.rotation, [0, 0, 0])));
      }
      return (world[i] = mul34(p, srt34(l.scale, l.rotation, l.translation)));
    }
    return (world[i] = srt34(l.scale, l.rotation, l.translation));
  };
  model.joints.forEach((_, i) => get(i));
  return world;
}
// One matrix per draw matrix: rigid ones follow a joint, weighted ones mix joints with their inverse bind.
export function poseMatrices(model, world) {
  return model.drawMatrices.map((m) => {
    if (!m.weighted) return world[m.index] || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const o = new Array(12).fill(0);
    for (const [joint, w] of model.envelopes[m.index] || []) { const x = mul34(world[joint], model.inverseBind[joint]); for (let k = 0; k < 12; k++) o[k] += x[k] * w; }
    return o;
  });
}
export function poseVertices(shape, matrices, outP, outN) {
  const P = shape.position, N = shape.normal;
  for (let i = 0; i < shape.count; i++) {
    const m = matrices[shape.mtx[i]] || matrices[0], a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2];
    if (!m) { outP[a] = x; outP[a + 1] = y; outP[a + 2] = z; if (N) { outN[a] = N[a]; outN[a + 1] = N[a + 1]; outN[a + 2] = N[a + 2]; } continue; }
    outP[a] = m[0] * x + m[1] * y + m[2] * z + m[3]; outP[a + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; outP[a + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    if (N) {
      const nx = N[a], ny = N[a + 1], nz = N[a + 2], X = m[0] * nx + m[1] * ny + m[2] * nz, Y = m[4] * nx + m[5] * ny + m[6] * nz, Z = m[8] * nx + m[9] * ny + m[10] * nz, l = Math.hypot(X, Y, Z) || 1;
      outN[a] = X / l; outN[a + 1] = Y / l; outN[a + 2] = Z / l;
    }
  }
}

// ---- Editing in place ------------------------------------------------------------------------
// New pixels for a texture of the same size: the file keeps its layout.
export function replaceTexture(data, index, rgba) {
  const section = j3dSections(data).find((s) => s.magic === 'TEX1');
  const t = parseTEX1(data, section?.at)[index];
  if (!t) throw new Error('Texture not found');
  const out = data.slice();
  writeTexture(out, t, rgba);
  return out;
}
export function writeTexture(out, t, rgba) {
  if (rgba.length !== t.width * t.height * 4) throw new Error(`The picture must be ${t.width} × ${t.height} pixels`);
  let levels = t.levels;
  while (levels > 1 && t.dataAt + texturesSize(t.width, t.height, t.format, levels) > out.length) levels--;
  if (isIndexed(t.format)) {
    const { data, palette } = encodeIndexed(rgba, t.width, t.height, t.format, t.paletteCount, t.paletteFormat, levels);
    out.set(data, t.dataAt); out.set(palette, t.paletteAt);
  } else out.set(encodeGX(rgba, t.width, t.height, t.format, levels), t.dataAt);
}
