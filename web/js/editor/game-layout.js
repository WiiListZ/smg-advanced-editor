// Draws the game's own 2D layouts (LayoutData/*.arc: a BRLYT layout, TPL textures and BRLAN
// animations) on a canvas the way the Wii's layout library does: panes inside panes, inherited
// alpha, textures with their wrap modes and transforms, colours between the material's two, a second
// texture used as a mask, and windows with frames. Text is left to the caller, which knows the
// fonts and the codes of the game's messages.
import { keyValue, parseBRLAN, parseBRLYT, parseTPL } from '../formats/brlyt.js';
import { decodeGX } from '../formats/gx.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), base = (p) => p.split('/').pop().toLowerCase();
const read = new WeakMap(), once = (data, job) => { let v = read.get(data); if (!v) read.set(data, (v = job(data))); return v; };
/** The first picture of a .tpl; asked again for the same file it is the same object. */
export const pictureOf = (data) => once(data, () => { const { image: i, palette } = parseTPL(data)[0]; return { width: i.width, height: i.height, format: i.format, rgba: decodeGX(data, i.dataOffset, i.width, i.height, i.format, palette?.colors || null) }; });
export const animOf = (data) => once(data, parseBRLAN);
/** Everything of one layout archive: { layout, textures, anims }, names in lower case. path: which layout of it.
 *  before: the same archive as it was read earlier, whose drawn pieces can be used again. Without a layout only its animations are there. */
export function openLayout(archive, { path = null, before = null, lonely = false } = {}) {
  const find = archive.files.find((f) => (path ? f.path.toLowerCase() === path.toLowerCase() : /\.brlyt$/i.test(f.path))); if (!find && !lonely) return null;
  const textures = new Map(), anims = new Map();
  for (const f of archive.files) try { if (/\.brlan$/i.test(f.path)) anims.set(base(f.path).replace('.brlan', ''), animOf(f.data)); if (/\.tpl$/i.test(f.path)) textures.set(base(f.path), pictureOf(f.data)); } catch (e) { if (!before && !lonely) throw e; }
  const out = new GameLayout(find ? parseBRLYT(find.data) : EMPTY(), textures, anims); if (before && before.textures.size === textures.size && [...textures].every(([k, t]) => before.textures.get(k) === t)) out.rasters = before.rasters; return out;
}
const EMPTY = () => ({ width: 608, height: 456, textures: [], fonts: [], materials: [], groups: [], root: { kind: 'pan', name: '', children: [], visible: true, influencedAlpha: false, origin: 4, alpha: 255, trans: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1], size: [608, 456] } });

// Texture sampled with the console's wrap modes (0 clamp, 1 repeat, 2 mirror) and smoothing.
function sampler({ width: w, height: h, rgba }) {
  const wrap = (c, n, mode) => { if (mode === 1) return ((c % n) + n) % n; if (mode === 2) { const p = ((c % (2 * n)) + 2 * n) % (2 * n); return p < n ? p : 2 * n - 1 - p; } return c < 0 ? 0 : c >= n ? n - 1 : c; };
  return (u, v, ws, wt, out) => {
    const x = u * w - 0.5, y = v * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const xa = wrap(x0, w, ws), xb = wrap(x0 + 1, w, ws), ya = wrap(y0, h, wt), yb = wrap(y0 + 1, h, wt), a = (ya * w + xa) * 4, b = (ya * w + xb) * 4, c = (yb * w + xa) * 4, d = (yb * w + xb) * 4;
    for (let k = 0; k < 4; k++) { const top = rgba[a + k] + (rgba[b + k] - rgba[a + k]) * fx, bottom = rgba[c + k] + (rgba[d + k] - rgba[c + k]) * fx; out[k] = top + (bottom - top) * fy; }
    return out;
  };
}
function transform(srt) {
  if (!srt) return (u, v) => [u, v];
  const r = (srt.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return (u, v) => { const x = (u - 0.5) * srt.sx, y = (v - 0.5) * srt.sy; return [c * x - s * y + 0.5 + srt.tx, s * x + c * y + 0.5 + srt.ty]; };
}
/** Left and top edge of a pane measured from its position, y up. */
export const corner = (origin, w, h) => { const hx = origin % 3, vy = Math.floor(origin / 3); return [hx === 0 ? 0 : hx === 1 ? -w / 2 : -w, vy === 0 ? 0 : vy === 1 ? h / 2 : h]; };
/** The colours at the corners of what a pane draws. */
export const cornersOf = (pane) => (pane.kind === 'pic' ? pane.colors : pane.kind === 'wnd' ? pane.content.colors : null);
const UNIT = [[0, 0], [1, 0], [0, 1], [1, 1]], WHITE = [0, 1, 2, 3].map(() => [255, 255, 255, 255]);

export class GameLayout {
  constructor(layout, textures, anims) { this.layout = layout; this.textures = textures; this.anims = anims; this.rasters = new Map(); }
  texture(name) { return name ? this.textures.get(base(name)) || null : null; }
  pane(name) { const walk = (p) => { if (p.name === name) return p; for (const c of p.children) { const f = walk(c); if (f) return f; } return null; }; return walk(this.layout.root); }
  /** Values of panes and materials at the given frames: [['oneline', 200], …]. */
  pose(list) {
    const panes = new Map(), materials = new Map();
    const paneOf = (name) => { let p = panes.get(name); if (!p) { const s = this.pane(name); if (!s) return null; p = { trans: [...s.trans], rot: [...s.rot], scale: [...s.scale], size: [...s.size], alpha: s.alpha, visible: s.visible, colors: cornersOf(s)?.map((c) => [...c]) }; panes.set(name, p); } return p; };
    const matOf = (name) => { let p = materials.get(name); if (!p) { const s = this.layout.materials.find((x) => x.name === name); if (!s) return null; p = { black: [...s.black], white: [...s.white], matColor: [...s.matColor], srts: s.srts.map((x) => ({ ...x })), swaps: [] }; materials.set(name, p); } return p; };
    for (const [name, frame] of list) { const anim = this.anims.get(name); for (const e of anim?.panes || []) for (const t of e.tags) {
      if (!t.keys.length) continue;
      const value = keyValue(t.keys, frame), at = t.target;
      if (t.type === 'RLPA' || t.type === 'RLVC' || t.type === 'RLVI') {
        const p = paneOf(e.name); if (!p) continue;
        if (t.type === 'RLVI') p.visible = !!value; else if (t.type === 'RLVC') { if (at === 16) p.alpha = Math.max(0, Math.min(255, value)); else if (p.colors) p.colors[at >> 2][at & 3] = Math.max(0, Math.min(255, value)); }
        else if (at < 3) p.trans[at] = value; else if (at < 6) p.rot[at - 3] = value; else if (at < 8) p.scale[at - 6] = value; else if (at < 10) p.size[at - 8] = value;
      } else {
        const p = matOf(e.name); if (!p) continue;
        if (t.type === 'RLMC') { if (at < 4) p.matColor[at] = value; else if (at < 8) p.black[at - 4] = value; else if (at < 12) p.white[at - 8] = value; } else if (t.type === 'RLTS' && p.srts[t.index]) p.srts[t.index][['tx', 'ty', 'rot', 'sx', 'sy'][at]] = value; else if (t.type === 'RLTP') p.swaps[t.index] = anim.textures[value];
      }
    } }
    return { panes, materials };
  }
  material(index, pose) { const m = this.layout.materials[index], p = m && pose?.materials.get(m.name); return p ? { ...m, ...p } : m || null; }
  /** Calls visit(pane, values, matrix, alpha) for each pane that shows, in drawing order. all: also for the others. */
  walk(pose, hidden, visit, start = new DOMMatrix(), all = false) {
    // A part that fades its parts does so for everything below it, also through those that do not.
    const go = (pane, parent, fade) => {
      const v = { trans: pane.trans, rot: pane.rot, scale: pane.scale, size: pane.size, alpha: pane.alpha, visible: pane.visible, ...pose?.panes.get(pane.name) };
      if (!all && (!v.visible || hidden?.has(pane.name))) return;
      const m = DOMMatrix.fromMatrix(parent).translate(v.trans[0], v.trans[1]).rotate(v.rot[2]).scale(v.scale[0], v.scale[1]), alpha = (v.alpha / 255) * fade;
      visit(pane, v, m, alpha); for (const c of pane.children) go(c, m, pane.influencedAlpha ? alpha : fade);
    };
    go(this.layout.root, start, 1);
  }
  /** The box around everything drawn, y up: { left, right, top, bottom }. */
  bounds(pose, hidden, words = false) {
    const box = { left: 1e9, right: -1e9, top: -1e9, bottom: 1e9 };
    this.walk(pose, hidden, (pane, v, m) => { if (pane.kind !== 'pic' && pane.kind !== 'wnd' && !(words && pane.kind === 'txt')) return; const [w, h] = v.size, [x, y] = corner(pane.origin, w, h); for (const [px, py] of [[x, y], [x + w, y], [x, y - h], [x + w, y - h]]) { const p = m.transformPoint({ x: px, y: py }); box.left = Math.min(box.left, p.x); box.right = Math.max(box.right, p.x); box.top = Math.max(box.top, p.y); box.bottom = Math.min(box.bottom, p.y); } });
    return box;
  }
  /** Where a pane is, in the layout's own units. */
  place(name, pose) { let at = null; this.walk(pose, null, (p, _v, m) => { if (p.name === name) at = [m.e, m.f]; }); return at; }
  /** start: matrix from layout units (y up) to canvas pixels. text(pane, values, matrix, alpha, material) draws a text pane. */
  draw(ctx, start, { pose = null, hidden = null, text = null, alpha = 1 } = {}) {
    this.zoom = Math.hypot(start.a, start.b); // pictures are made once at this size, also while a pane grows
    this.walk(pose, hidden, (pane, v, m, a) => {
      a *= alpha; if (a < 0.002) return; const [w, h] = v.size, [x, y] = corner(pane.origin, w, h);
      if (pane.kind === 'pic') this.quad(ctx, m, { x, y, w, h }, pane.material, v.colors || pane.colors, pane.uvs, a, pose); else if (pane.kind === 'wnd') this.window(ctx, m, pane, { x, y, w, h }, a, pose, v.colors); else if (pane.kind === 'txt') text?.(pane, v, m, a, this.material(pane.material, pose));
    }, start);
  }
  quad(ctx, m, rect, index, colors, uvs, alpha, pose) {
    if (rect.w <= 0 || rect.h <= 0) return;
    const mat = this.material(index, pose), pw = Math.min(2048, Math.max(1, Math.ceil(rect.w * this.zoom))), ph = Math.min(2048, Math.max(1, Math.ceil(rect.h * this.zoom))), stages = (mat?.textures || []).slice(0, 2).map((t, i) => ({ t, name: mat.swaps?.[i] || this.layout.textures[t.index], uv: uvs?.[i] || uvs?.[0] || UNIT, srt: mat.srts?.[i] }));
    const black = mat?.black || [0, 0, 0, 0], white = mat?.white || [255, 255, 255, 255], mc = mat?.matColor || [255, 255, 255, 255], key = JSON.stringify([pw, ph, colors, black, white, mc, stages]);
    let c = this.rasters.get(key);
    if (!c) {
      const img = new ImageData(pw, ph), out = img.data, looks = stages.map((s) => { const t = this.texture(s.name); return t ? { get: sampler(t), move: transform(s.srt), uv: s.uv, ws: s.t.wrapS, wt: s.t.wrapT, px: [0, 0, 0, 0] } : null; }).filter(Boolean);
      for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
        const s = (i + 0.5) / pw, t = (j + 0.5) / ph, at = (j * pw + i) * 4;
        for (const l of looks) { const q = l.uv, [u, v] = l.move(q[0][0] + (q[1][0] - q[0][0]) * s + (q[2][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * s + (q[2][1] - q[0][1]) * t); l.get(u, v, l.ws, l.wt, l.px); }
        for (let k = 0; k < 4; k++) {
          const top = colors[0][k] + (colors[1][k] - colors[0][k]) * s, vertex = (top + (colors[2][k] + (colors[3][k] - colors[2][k]) * s - top) * t) / 255;
          // One texture blends the material's two colours; a second one cuts the shape out.
          let v = looks.length ? looks[0].px[k] / 255 : 1; if (k === 3 && looks[1]) v *= looks[1].px[3] / 255;
          out[at + k] = clamp01(((black[k] + (white[k] - black[k]) * v) / 255) * vertex * (mc[k] / 255)) * 255;
        }
      }
      c = document.createElement('canvas'); c.width = pw; c.height = ph; c.getContext('2d').putImageData(img, 0, 0); if (this.rasters.size > 400) this.rasters.clear(); this.rasters.set(key, c);
    }
    ctx.save(); ctx.globalAlpha = alpha; if (mat?.blend?.type === 1 && mat.blend.dst === 1) ctx.globalCompositeOperation = 'lighter';
    ctx.setTransform(DOMMatrix.fromMatrix(m).translate(rect.x, rect.y).scale(rect.w / pw, -rect.h / ph)); ctx.drawImage(c, 0, 0); ctx.restore();
  }
  // The frame textures keep their size in the corners; their edges stretch over the rest.
  window(ctx, m, pane, r, alpha, pose, colors = pane.content.colors) {
    const frames = pane.frames, size = (f) => { const mat = this.material(f.material, pose), t = this.texture(mat?.swaps?.[0] || this.layout.textures[mat?.textures?.[0]?.index]); return t ? [t.width, t.height] : [0, 0]; };
    const [l, t] = frames.length ? size(frames[0]) : [0, 0], [rw, b] = frames.length ? size(frames[frames.length === 1 ? 0 : 3]) : [0, 0], inf = pane.inflation;
    // Pieces are put together before the alpha of the pane, so where two meet nothing shows twice.
    const k = this.zoom, cw = Math.ceil(r.w * k), ch = Math.ceil(r.h * k); if (cw < 1 || ch < 1 || cw > 4096 || ch > 4096) return;
    const look = (i) => { const x = this.material(i, pose); return x && [x.black, x.white, x.matColor, x.srts, x.swaps, x.textures.map((t) => [this.layout.textures[t.index], t.wrapS, t.wrapT])]; }, key = `w${cw}x${ch}|${JSON.stringify([inf, colors, pane.content.uvs, look(pane.content.material), frames.map((f) => [f.flip, look(f.material)])])}`; let c = this.rasters.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'), own = new DOMMatrix().scale(cw / r.w, -ch / r.h).translate(-r.x, -r.y);
      this.quad(g, own, { x: r.x + l - inf.l, y: r.y - t + inf.t, w: r.w - l - rw + inf.l + inf.r, h: r.h - t - b + inf.t + inf.b }, pane.content.material, colors, pane.content.uvs, 1, pose);
      const piece = (f, x, y, w, h, right, bottom) => {
        const [tw, th] = size(f); if (!tw || w <= 0 || h <= 0) return; let u0 = right ? 1 - w / tw : 0, u1 = right ? 1 : w / tw, v0 = bottom ? 1 - h / th : 0, v1 = bottom ? 1 : h / th;
        const flipH = frames.length === 1 ? right : f.flip === 1 || f.flip === 4, flipV = frames.length === 1 ? bottom : f.flip === 2 || f.flip === 4; if (flipH) { u0 = 1 - u0; u1 = 1 - u1; } if (flipV) { v0 = 1 - v0; v1 = 1 - v1; }
        this.quad(g, own, { x, y, w, h }, f.material, WHITE, [[[u0, v0], [u1, v0], [u0, v1], [u1, v1]]], 1, pose);
      };
      if (frames.length) {
        const [lt, rt, lb, rb] = frames.length === 1 ? [frames[0], frames[0], frames[0], frames[0]] : frames, [ltw, lth] = size(lt), [rtw] = size(rt), [lbw, lbh] = size(lb), [, rbh] = size(rb);
        piece(lt, r.x, r.y, r.w - rtw, lth, false, false); piece(rt, r.x + r.w - rtw, r.y, rtw, r.h - rbh, true, false); piece(rb, r.x + lbw, r.y - r.h + rbh, r.w - lbw, rbh, true, true); piece(lb, r.x, r.y - lth, ltw, r.h - lbh, false, true);
      }
      if (this.rasters.size > 400) this.rasters.clear(); this.rasters.set(key, c);
    }
    ctx.save(); ctx.globalAlpha = alpha; ctx.setTransform(DOMMatrix.fromMatrix(m).translate(r.x, r.y).scale(r.w / cw, -r.h / ch)); ctx.drawImage(c, 0, 0); ctx.restore();
  }
}
