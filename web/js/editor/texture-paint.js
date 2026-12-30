// Painting on the textures of a model, on the flat picture or straight on the model in 3D. A stroke
// covers the texels whose place on the model is inside the brush, so it goes over the edges between
// pieces of a texture without leaving gaps.
import * as THREE from 'three';
import { levelSize, encodeGX, decodeGX, isIndexed, halfSize } from '../formats/gx.js';
import { textureRGBA } from '../formats/j3d.js';
import { parseAnim } from '../formats/j3danim.js';

const wrapAt = (i, n, mode) => (mode === 0 ? Math.max(0, Math.min(n - 1, i)) : mode === 2 ? ((i = ((i % (n * 2)) + n * 2) % (n * 2)) < n ? i : n * 2 - 1 - i) : ((i % n) + n) % n);
const lum = (r, g, b) => r * 0.299 + g * 0.587 + b * 0.114;

/** A picture used as a stamp: { rgba, w, h } with smaller copies, so that it stays clean when it is put on few texels. */
export function makeStamp(rgba, w, h) { const levels = [{ rgba, w, h }]; while (Math.max(w, h) > 8) { rgba = halfSize(rgba, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); levels.push({ rgba, w, h }); } return { w: levels[0].w, h: levels[0].h, levels }; }
// The stamp at a place of its square (-1 to 1 both ways, the long side fills it), across `size` texels: writes [r, g, b, a] in out.
function stampAt(stamp, x, y, size, out) {
  const big = Math.max(stamp.w, stamp.h); let L = stamp.levels[0]; for (const l of stamp.levels) if (Math.max(l.w, l.h) >= size) L = l;
  const u = (x * big / stamp.w + 1) / 2 * L.w - 0.5, v = (y * big / stamp.h + 1) / 2 * L.h - 0.5; out[3] = 0; if (u < -0.5 || v < -0.5 || u > L.w - 0.5 || v > L.h - 0.5) return;
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0; let r = 0, g = 0, b = 0, a = 0;
  for (let k = 0; k < 4; k++) { const i = (Math.max(0, Math.min(L.h - 1, y0 + (k >> 1))) * L.w + Math.max(0, Math.min(L.w - 1, x0 + (k & 1)))) * 4, w = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy) * L.rgba[i + 3]; r += L.rgba[i] * w; g += L.rgba[i + 1] * w; b += L.rgba[i + 2] * w; a += w; }
  if (a > 0) { out[0] = r / a; out[1] = g / a; out[2] = b / a; out[3] = a / 255; }
}
const INK = [0, 0, 0, 0];

/** The picture of one texture while it is being painted. `pixels` keeps the exact colours painted;
 *  `view` is what the model shows, which after each stroke is what the format of the texture can hold. */
export class PaintLayer {
  constructor(texture, { original = null, pixels = null } = {}) {
    this.t = texture; this.w = texture.width; this.h = texture.height; this.view = textureRGBA(texture); this.pixels = new Uint8ClampedArray(pixels || this.view);
    this.original = original && original.width === this.w && original.height === this.h ? textureRGBA(original) : new Uint8ClampedArray(this.pixels); this.base = null; this.mask = null; this.touched = false; this.linked = null; this.solid = texture.format === 14;
  }
  begin() { this.base = new Uint8ClampedArray(this.pixels); this.before = this.view.slice(); this.mask = new Float32Array(this.w * this.h); this.touched = false; }
  /** Takes back what this stroke did so far. */
  reset() { this.pixels.set(this.base); this.view.set(this.before); this.mask.fill(0); this.touched = false; }
  end() { this.base = this.mask = this.before = null; this.touched = false; }
  #set(o, r, g, b, a) { const P = this.pixels, V = this.view; P[o] = r; P[o + 1] = g; P[o + 2] = b; P[o + 3] = a; V[o] = P[o]; V[o + 1] = P[o + 1]; V[o + 2] = P[o + 2]; V[o + 3] = P[o + 3]; }
  /** Raises the strength of a texel in this stroke; passing twice over it does not add up. The linked
   *  layers (the other pictures of an animation) get the same. */
  put(x, y, a, brush, ink = null) { this.#ink(x, y, a, brush, ink); if (this.linked) for (const l of this.linked) l.#ink(x, y, a, brush, ink); }
  #ink(x, y, a, brush, ink) {
    const i = y * this.w + x; if (a <= this.mask[i]) return; this.mask[i] = a; this.touched = true;
    const o = i * 4, B = this.base, r = B[o], g = B[o + 1], b = B[o + 2], A = B[o + 3]; let R, G, C, D = A;
    switch (brush.tool) {
      case 'erase': { const K = this.original; R = K[o]; G = K[o + 1]; C = K[o + 2]; D = A + (K[o + 3] - A) * a; break; }
      case 'tint': { const k = brush.color, f = lum(r, g, b) / 255 / Math.max(0.35, lum(k[0], k[1], k[2]) / 255); R = k[0] * f; G = k[1] * f; C = k[2] * f; break; }
      case 'lighten': R = r + (255 - r) * 0.45; G = g + (255 - g) * 0.45; C = b + (255 - b) * 0.45; break;
      case 'darken': R = r * 0.5; G = g * 0.5; C = b * 0.5; break;
      case 'smooth': { let n = 0; R = G = C = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = (wrapAt(y + dy, this.h, this.t.wrapT) * this.w + wrapAt(x + dx, this.w, this.t.wrapS)) * 4; R += B[q]; G += B[q + 1]; C += B[q + 2]; n++; } R /= n; G /= n; C /= n; break; }
      case 'hole': R = r; G = g; C = b; D = A * (1 - a); break;
      // Paint covers holes. Where the texture is half see-through on purpose it stays so.
      default: { const k = ink || brush.color; R = k[0]; G = k[1]; C = k[2]; if (this.solid || A < 16) D = Math.max(A, 255 * a); }
    }
    this.#set(o, r + (R - r) * a, g + (G - g) * a, b + (C - b) * a, D);
  }
  /** A round dab (or the stamp) on the flat picture; radius in texels. */
  dab(x, y, radius, brush) {
    const r = Math.max(0.5, radius), stamp = brush.tool === 'stamp' ? brush.stamp : null;
    for (let j = Math.max(0, Math.floor(y - r)), J = Math.min(this.h - 1, Math.ceil(y + r)); j <= J; j++) for (let i = Math.max(0, Math.floor(x - r)), I = Math.min(this.w - 1, Math.ceil(x + r)); i <= I; i++) {
      const dx = (i + 0.5 - x) / r, dy = (j + 0.5 - y) / r;
      if (stamp) { stampAt(stamp, dx, dy, r * 2, INK); if (INK[3] > 0.004) this.put(i, j, INK[3] * brush.opacity, brush, INK); continue; }
      const a = strength(Math.hypot(dx, dy), brush); if (a > 0) this.put(i, j, a, brush);
    }
  }
  /** Fills the area of one colour around a texel. */
  fill(x, y, brush, tolerance = 40) {
    const W = this.w, H = this.h; x = wrapAt(Math.floor(x), W, this.t.wrapS); y = wrapAt(Math.floor(y), H, this.t.wrapT); const B = this.base, at = (y * W + x) * 4, k = [B[at], B[at + 1], B[at + 2], B[at + 3]], seen = new Uint8Array(W * H), stack = [y * W + x];
    while (stack.length) { const i = stack.pop(); if (seen[i]) continue; seen[i] = 1; const o = i * 4; if (Math.abs(B[o] - k[0]) + Math.abs(B[o + 1] - k[1]) + Math.abs(B[o + 2] - k[2]) + Math.abs(B[o + 3] - k[3]) > tolerance * 3) continue; const px = i % W, py = (i / W) | 0; this.put(px, py, brush.opacity, brush); if (px > 0) stack.push(i - 1); if (px < W - 1) stack.push(i + 1); if (py > 0) stack.push(i - W); if (py < H - 1) stack.push(i + W); }
  }
  /** Changes the colours of the whole picture: hue in degrees, colour and light from -1 to 1. */
  adjust(how) { for (const l of [this, ...(this.linked || [])]) l.#adjust(how); }
  #adjust({ hue = 0, color = 0, light = 0 }) {
    const B = this.base, t = hue * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), k = color < 0 ? 1 + color : 1 + color * 2;
    // Turning around the grey axis keeps the brightness as it was.
    const m = [0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.33 * s, 0.114 - 0.114 * c - 0.497 * s, 0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s, 0.299 - 0.3 * c + 1.25 * s, 0.587 - 0.588 * c - 1.05 * s, 0.114 + 0.886 * c - 0.203 * s];
    const lit = (v) => (light < 0 ? v * (1 + light) : v + (255 - v) * light);
    for (let o = 0; o < B.length; o += 4) { const r = B[o], g = B[o + 1], b = B[o + 2], R = m[0] * r + m[1] * g + m[2] * b, G = m[3] * r + m[4] * g + m[5] * b, C = m[6] * r + m[7] * g + m[8] * b, l = lum(R, G, C); this.#set(o, lit(l + (R - l) * k), lit(l + (G - l) * k), lit(l + (C - l) * k), B[o + 3]); }
    this.touched = true;
  }
  color(x, y) { const o = (wrapAt(Math.floor(y), this.h, this.t.wrapT) * this.w + wrapAt(Math.floor(x), this.w, this.t.wrapS)) * 4; return [this.pixels[o], this.pixels[o + 1], this.pixels[o + 2]]; }
  /** The colours this picture uses most, the most common first. */
  palette(count = 8) {
    const n = new Map(), P = this.pixels, step = Math.max(1, Math.floor(P.length / 4 / 20000)) * 4; for (let o = 0; o < P.length; o += step) { if (P[o + 3] < 128) continue; const k = (P[o] >> 4) << 8 | (P[o + 1] >> 4) << 4 | P[o + 2] >> 4, e = n.get(k); if (e) { e[0]++; e[1] += P[o]; e[2] += P[o + 1]; e[3] += P[o + 2]; } else n.set(k, [1, P[o], P[o + 1], P[o + 2]]); }
    const out = []; for (const e of [...n.values()].sort((a, b) => b[0] - a[0])) { const c = [e[1] / e[0], e[2] / e[0], e[3] / e[0]].map(Math.round); if (out.every((x) => Math.abs(x[0] - c[0]) + Math.abs(x[1] - c[1]) + Math.abs(x[2] - c[2]) > 60)) out.push(c); if (out.length === count) break; } return out;
  }
}
const strength = (d, brush) => { if (d >= 1) return 0; const hard = brush.hardness; return brush.opacity * (d <= hard ? 1 : (1 - ((d - hard) / Math.max(1e-4, 1 - hard))) ** 2 * (3 - 2 * (1 - (d - hard) / Math.max(1e-4, 1 - hard)))); };

/** Number of the triangle of a hit in the order of the file: the search tree sorts them, the corners tell. */
export const triangleOf = (hit) => (Math.min(hit.face.a, hit.face.b, hit.face.c) / 3) | 0;

/** Which texture of a drawn part takes the paint, and how its coordinates are found: { index, uvs, matrix } or null. */
export function paintSlot(draw, wanted = -1, asset = null) {
  const { mat, texMtx } = draw.material.userData, list = [];
  for (const o of mat.orders) {
    if (!o || o.map > 7 || o.coord > 7) continue; const g = mat.texGens[o.coord], shown = asset ? asset.textures.indexOf(draw.material.uniforms[`uTex${o.map}`]?.value) : -1, index = shown >= 0 ? shown : mat.texNo[o.map]; if (!g || index == null || g.src < 4 || g.src > 11) continue; const uvs = draw.shape.uvs[g.src - 4]; if (!uvs) continue;
    const mi = g.mtx >= 30 && g.mtx < 60 ? ((g.mtx - 30) / 3) | 0 : -1, info = mi >= 0 ? mat.texMtx[mi] : null; if (info && info.mode) continue; // reflections do not stay on the surface
    list.push({ index, uvs, matrix: info ? texMtx[mi].elements : null });
  }
  // Without a choice: a texture with colours that really lies on the surface, before masks and lights.
  const spread = (x) => !x.matrix || Math.hypot(x.matrix[0], x.matrix[1]) > 0.1, colored = (x) => !asset || !(asset.model.textures[x.index]?.format <= 3);
  return list.find((x) => x.index === wanted) || list.find((x) => spread(x) && colored(x)) || list.find(spread) || list[0] || null;
}
export class ModelPainter {
  /** asset: the model shown, in its rest pose. layerOf(index): the PaintLayer of a texture. */
  constructor(asset, layerOf) { this.asset = asset; this.layerOf = layerOf; asset.bvh(); this.slots = new Map(); this.wanted = -1;
    this.groups = []; for (const f of asset.files) if (/\.btp$/i.test(f.path)) try { for (const e of parseAnim(f.data).entries) { const g = this.groups.find((x) => x.material === e.material && x.slot === e.slot), list = [...new Set(e.frames)]; if (g) g.list = [...new Set([...g.list, ...list])]; else this.groups.push({ material: e.material, slot: e.slot, list }); } } catch { /* an animation that cannot be read changes nothing here */ }
  }
  slot(draw) { if (!this.slots.has(draw)) this.slots.set(draw, paintSlot(draw, this.wanted, this.asset)); return this.slots.get(draw); }
  /** The texture chosen: it takes the paint where a part has several, and is shown where an animation swaps pictures. */
  want(index) {
    this.wanted = index; this.slots.clear();
    for (const d of this.asset.draws) for (const [slot] of d.material.userData.maps) if (this.groups.some((g) => g.material === d.mat.name && g.slot === slot && g.list.includes(index))) d.material.uniforms[`uTex${slot}`].value = this.asset.textures[index];
  }
  /** Textures that take turns on the same part (blinking eyes) and have the same size. */
  turnsWith(index) { const T = this.asset.model.textures, t = T[index], out = new Set(); for (const g of this.groups) if (g.list.includes(index)) for (const i of g.list) if (i !== index && T[i]?.width === t.width && T[i].height === t.height) out.add(i); return [...out]; }
  drawOf(tri) { let d = null, from = 0; for (const [at, x] of this.asset.pickDraw) if (at <= tri) { d = x; from = at; } return [d, from]; }
  // Corners of a triangle in the order of the file, with their texel coordinates.
  #uv(slot, tri, layer, out) { for (let k = 0; k < 3; k++) { const i = (tri * 3 + k) * 2; let u = slot.uvs[i], v = slot.uvs[i + 1]; const m = slot.matrix; if (m) { const x = m[0] * u + m[3] * v + m[6]; v = m[1] * u + m[4] * v + m[7]; u = x; } out[k * 2] = u * layer.w; out[k * 2 + 1] = v * layer.h; } return out; }
  /** Texture and texel under a hit: { index, x, y } or null. */
  at(hit) {
    const tri = triangleOf(hit), [draw, from] = this.drawOf(tri), slot = draw && this.slot(draw); if (!slot) return null; const layer = this.layerOf(slot.index), uv = this.#uv(slot, tri - from, layer, []), P = this.asset.rest.attributes.position.array, o = tri * 9, v = (k) => new THREE.Vector3(P[o + k * 3], P[o + k * 3 + 1], P[o + k * 3 + 2]), b = new THREE.Vector3(); THREE.Triangle.getBarycoord(hit.point, v(0), v(1), v(2), b); if (!b) return null;
    return { index: slot.index, x: uv[0] * b.x + uv[2] * b.y + uv[4] * b.z, y: uv[1] * b.x + uv[3] * b.y + uv[5] * b.z };
  }
  /** The texel right under the pointer: a brush can be smaller than one. Returns its texture, or -1. */
  touch(hit, brush) { const at = this.at(hit), layer = at && this.layerOf(at.index); if (!layer) return -1; if (!layer.mask) layer.begin(); layer.put(wrapAt(Math.floor(at.x), layer.w, layer.t.wrapS), wrapAt(Math.floor(at.y), layer.h, layer.t.wrapT), brush.opacity, brush); return at.index; }
  /** Paints everything within `radius` of a point of the surface. Returns the textures touched.
   *  axes: { right, up } on the surface as the person sees them, for a stamp. */
  dab(point, normal, radius, brush, axes = null) {
    const stamp = brush.tool === 'stamp' ? brush.stamp : null, full = radius; if (stamp) radius *= 1.42;
    const P = this.asset.rest.attributes.position.array, sphere = new THREE.Sphere(point, radius), used = new Set(), uv = [0, 0, 0, 0, 0, 0], tris = [], bvh = this.asset.rest.boundsTree;
    bvh.shapecast({ intersectsBounds: (box) => sphere.intersectsBox(box), intersectsTriangle: (tri, i) => { if (tri.closestPointToPoint(point, V).distanceTo(point) <= radius) tris.push(i); return false; } });
    const index = this.asset.rest.index.array;
    for (const t of tris) {
      // The search tree sorts the triangles: the first corner says which one it is.
      const tri = Math.min(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]) / 3, o = tri * 9, ax = P[o], ay = P[o + 1], az = P[o + 2], ux = P[o + 3] - ax, uy = P[o + 4] - ay, uz = P[o + 5] - az, vx = P[o + 6] - ax, vy = P[o + 7] - ay, vz = P[o + 8] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (-(nx * normal.x + ny * normal.y + nz * normal.z) < 0) continue; // clockwise: the other side of a thin part stays as it is
      const [draw, from] = this.drawOf(tri), slot = draw && !draw.hidden && this.slot(draw); if (!slot) continue; const layer = this.layerOf(slot.index); if (!layer) continue; if (!layer.mask) layer.begin(); this.#uv(slot, tri - from, layer, uv);
      const e1x = uv[2] - uv[0], e1y = uv[3] - uv[1], e2x = uv[4] - uv[0], e2y = uv[5] - uv[1], det = e1x * e2y - e1y * e2x;
      if (Math.abs(det) < 4) { // the whole triangle lies on a few texels, or on a line of them: walk over it instead
        const n = Math.min(64, Math.max(2, Math.ceil(Math.max(Math.hypot(e1x, e1y), Math.hypot(e2x, e2y), Math.hypot(e2x - e1x, e2y - e1y)) * 2))); let any = false;
        for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const p = i / n, q = j / n, X = ax + ux * p + vx * q - point.x, Y = ay + uy * p + vy * q - point.y, Z = az + uz * p + vz * q - point.z; let a; if (stamp) { stampAt(stamp, (X * axes.right.x + Y * axes.right.y + Z * axes.right.z) / full, -(X * axes.up.x + Y * axes.up.y + Z * axes.up.z) / full, 8, INK); a = INK[3] * brush.opacity; } else a = strength(Math.sqrt(X * X + Y * Y + Z * Z) / radius, brush); if (a < 0.004) continue; layer.put(wrapAt(Math.floor(uv[0] + e1x * p + e2x * q), layer.w, layer.t.wrapS), wrapAt(Math.floor(uv[1] + e1y * p + e2y * q), layer.h, layer.t.wrapT), a, brush, stamp ? INK : null); any = true; }
        if (any) used.add(slot.index); continue;
      }
      // Place on the model of a step of one texel to the right and one down.
      const sx = [(ux * e2y - vx * e1y) / det, (uy * e2y - vy * e1y) / det, (uz * e2y - vz * e1y) / det], sy = [(vx * e1x - ux * e2x) / det, (vy * e1x - uy * e2x) / det, (vz * e1x - uz * e2x) / det];
      // Texels the brush can reach: the triangle's own box, cut to the brush.
      const w00 = sx[0] ** 2 + sx[1] ** 2 + sx[2] ** 2, w11 = sy[0] ** 2 + sy[1] ** 2 + sy[2] ** 2, w01 = sx[0] * sy[0] + sx[1] * sy[1] + sx[2] * sy[2], D = w00 * w11 - w01 * w01, dx = point.x - ax, dy = point.y - ay, dz = point.z - az, p = dx * sx[0] + dy * sx[1] + dz * sx[2], q = dx * sy[0] + dy * sy[1] + dz * sy[2]; if (!(D > 1e-18)) continue;
      const cx = uv[0] + (p * w11 - q * w01) / D, cy = uv[1] + (q * w00 - p * w01) / D, rx = radius * Math.sqrt(w11 / D), ry = radius * Math.sqrt(w00 / D);
      const x0 = Math.floor(Math.max(Math.min(uv[0], uv[2], uv[4]) - 1, cx - rx)), x1 = Math.ceil(Math.min(Math.max(uv[0], uv[2], uv[4]) + 1, cx + rx)), y0 = Math.floor(Math.max(Math.min(uv[1], uv[3], uv[5]) - 1, cy - ry)), y1 = Math.ceil(Math.min(Math.max(uv[1], uv[3], uv[5]) + 1, cy + ry)); if ((x1 - x0) * (y1 - y0) > 4e6) continue;
      // Texels whose centre is just outside still show at the edges of the triangle.
      const slack = Math.max(Math.hypot(e1x, e1y), Math.hypot(e2x, e2y), Math.hypot(e2x - e1x, e2y - e1y)) / Math.abs(det) * 0.8; let any = false;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const tx = x + 0.5 - uv[0], ty = y + 0.5 - uv[1], b1 = (tx * e2y - ty * e2x) / det, b2 = (ty * e1x - tx * e1y) / det; if (b1 < -slack || b2 < -slack || b1 + b2 > 1 + slack) continue;
        const X = ax + sx[0] * tx + sy[0] * ty - point.x, Y = ay + sx[1] * tx + sy[1] * ty - point.y, Z = az + sx[2] * tx + sy[2] * ty - point.z; let a;
        if (stamp) { const R = axes.right, U = axes.up; stampAt(stamp, (X * R.x + Y * R.y + Z * R.z) / full, -(X * U.x + Y * U.y + Z * U.z) / full, rx * 1.42, INK); a = INK[3] * brush.opacity; if (a < 0.004) continue; } else { a = strength(Math.sqrt(X * X + Y * Y + Z * Z) / radius, brush); if (a <= 0) continue; }
        layer.put(wrapAt(x, layer.w, layer.t.wrapS), wrapAt(y, layer.h, layer.t.wrapT), a, brush, stamp ? INK : null); any = true;
      }
      if (any) used.add(slot.index);
    }
    return used;
  }
}
const V = new THREE.Vector3();

const SIDE = { 0: [8, 8], 1: [8, 4], 2: [8, 4], 3: [4, 4], 4: [4, 4], 5: [4, 4], 6: [4, 4], 14: [8, 8] };
/** Writes the pixels of a texture into `out`, the new bytes of its file. Only the pieces that changed are
 *  written, so painting again and again never wears out the rest. shown: gets the colours as the format
 *  of the texture holds them. */
export function encodeOver(t, rgba, before, out, shown = null) {
  if (isIndexed(t.format)) throw new Error('Textures with a palette cannot be painted');
  const [bw, bh] = SIDE[t.format], bytes = levelSize(bw, bh, t.format), W = t.width, H = t.height, now = new Uint32Array(rgba.buffer, rgba.byteOffset, W * H), old = new Uint32Array(before.buffer, before.byteOffset, W * H), cols = Math.ceil(W / bw), rows = Math.ceil(H / bh);
  let changed = new Set(), at = t.dataAt; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (now[y * W + x] !== old[y * W + x]) changed.add(((y / bh) | 0) * cols + ((x / bw) | 0));
  const count = changed.size, px = new Uint8Array(bw * bh * 4); let across = cols;
  for (let l = 0, w = W, h = H; l < t.levels; l++, w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    const k = 2 ** l, n = Math.ceil(w / bw);
    if (l) { const next = new Set(); for (const b of changed) next.add(Math.min(Math.ceil(h / bh) - 1, ((b / across) | 0) >> 1) * n + Math.min(n - 1, (b % across) >> 1)); changed = next; across = n; }
    for (const b of changed) {
      const X = (b % n) * bw, Y = ((b / n) | 0) * bh;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { // one texel of a smaller copy is the middle of k × k of the big one
        const cx = Math.min(w - 1, X + x) * k, cy = Math.min(h - 1, Y + y) * k; let r = 0, g = 0, B = 0, a = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = (Math.min(H - 1, cy + j) * W + Math.min(W - 1, cx + i)) * 4; r += rgba[o]; g += rgba[o + 1]; B += rgba[o + 2]; a += rgba[o + 3]; }
        const q = (y * bw + x) * 4, m = k * k; px[q] = Math.round(r / m); px[q + 1] = Math.round(g / m); px[q + 2] = Math.round(B / m); px[q + 3] = Math.round(a / m);
      }
      const data = encodeGX(px, bw, bh, t.format, 1); out.set(data, at + b * bytes);
      if (!l && shown) { const d = decodeGX(data, 0, bw, bh, t.format); for (let y = 0; y < bh && Y + y < H; y++) for (let x = 0; x < bw && X + x < W; x++) { const o = ((Y + y) * W + X + x) * 4, q = (y * bw + x) * 4; shown[o] = d[q]; shown[o + 1] = d[q + 1]; shown[o + 2] = d[q + 2]; shown[o + 3] = d[q + 3]; } }
    }
    at += levelSize(w, h, t.format);
  }
  return count;
}
