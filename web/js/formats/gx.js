// GX textures: the Wii's block-based pixel formats, decoded to and encoded from RGBA8.
// Used by the textures inside models (BMD / BDL) and by standalone BTI files.

function decode16(v, fmt) {
  if (fmt === 0) { const i = v & 0xFF; return [i, i, i, v >> 8]; }
  if (fmt === 1) return [((v >> 11) & 31) * 255 / 31 | 0, ((v >> 5) & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0, 255];
  if (v & 0x8000) return [((v >> 10) & 31) * 255 / 31 | 0, ((v >> 5) & 31) * 255 / 31 | 0, (v & 31) * 255 / 31 | 0, 255];
  return [((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, ((v >> 12) & 7) * 255 / 7 | 0];
}


const BLOCK = { 0: [8, 8, 4], 1: [8, 4, 8], 2: [8, 4, 8], 3: [4, 4, 16], 4: [4, 4, 16], 5: [4, 4, 16], 6: [4, 4, 32], 8: [8, 8, 4], 9: [8, 4, 8], 10: [4, 4, 16], 14: [8, 8, 4] };
export const TEXTURE_FORMATS = { 0: 'I4', 1: 'I8', 2: 'IA4', 3: 'IA8', 4: 'RGB565', 5: 'RGB5A3', 6: 'RGBA32', 8: 'C4', 9: 'C8', 10: 'C14X2', 14: 'CMPR' };
export const isIndexed = (format) => format >= 8 && format <= 10;

const clampByte = (x) => Math.max(0, Math.min(255, Math.round(x)));
const rgb565 = (r, g, b) => ((Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255));
const luminance = (r, g, b) => clampByte(r * 0.299 + g * 0.587 + b * 0.114);


export function levelSize(width, height, format) {
  const [bw, bh, bits] = BLOCK[format];
  return Math.ceil(width / bw) * Math.ceil(height / bh) * bw * bh * bits / 8;
}
export function texturesSize(width, height, format, levels = 1) {
  let n = 0;
  for (let i = 0, w = width, h = height; i < levels; i++, w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) n += levelSize(w, h, format);
  return n;
}
export function halfSize(pixels, w, h) {
  const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), next = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
    let sum = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) sum += pixels[((Math.min(h - 1, y * 2 + dy) * w + Math.min(w - 1, x * 2 + dx)) * 4) + c];
    next[(y * nw + x) * 4 + c] = Math.round(sum / 4);
  }
  return next;
}
// RGBA pixels as GX data with `levels` sizes, each half the one before.
export function encodeGX(rgba, width, height, format, levels = 1) {
  if (isIndexed(format)) throw new Error('Use encodeIndexed for textures with a palette');
  const out = new Uint8Array(texturesSize(width, height, format, levels)), view = new DataView(out.buffer);
  let at = 0, pixels = rgba, w = width, h = height;
  for (let i = 0; i < levels; i++) {
    encodeTextureLevel(out, view, at, pixels, w, h, format);
    at += levelSize(w, h, format);
    if (i + 1 < levels) { pixels = halfSize(pixels, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
  }
  return out;
}

export function decodePalette(d, offset, count, format) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), out = new Uint8Array(count * 4);
  for (let i = 0; i < count && offset + i * 2 + 2 <= d.length; i++) out.set(decode16(v.getUint16(offset + i * 2), format), i * 4);
  return out;
}

// Median cut: at most `count` colours for these pixels. Fully transparent pixels share one entry.
function quantizeColors(rgba, count) {
  const unique = new Map();
  for (let i = 0; i < rgba.length; i += 4) {
    const key = rgba[i + 3] < 8 ? 0 : ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | rgba[i + 3]) >>> 0;
    unique.set(key, (unique.get(key) || 0) + 1);
  }
  const color = (key) => [key >>> 24, (key >>> 16) & 255, (key >>> 8) & 255, key & 255];
  let boxes = [[...unique.keys()]];
  while (boxes.length < count) {
    let target = -1, widest = 0, channel = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let c = 0; c < 4; c++) {
        let low = 255, high = 0;
        for (const key of box) { const v = color(key)[c]; low = Math.min(low, v); high = Math.max(high, v); }
        if (high - low > widest) { widest = high - low; target = i; channel = c; }
      }
    });
    if (target < 0) break;
    const box = boxes[target].sort((a, b) => color(a)[channel] - color(b)[channel]);
    const middle = box.length >> 1;
    boxes.splice(target, 1, box.slice(0, middle), box.slice(middle));
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0, 0];
    let weight = 0;
    for (const key of box) { const n = unique.get(key), c = color(key); for (let k = 0; k < 4; k++) sum[k] += c[k] * n; weight += n; }
    return sum.map((v) => Math.round(v / weight));
  });
}

function encode16(c, fmt) {
  if (fmt === 0) return (c[3] << 8) | luminance(c[0], c[1], c[2]);
  if (fmt === 1) return rgb565(c[0], c[1], c[2]);
  if (c[3] >= 224) return 0x8000 | (Math.round(c[0] * 31 / 255) << 10) | (Math.round(c[1] * 31 / 255) << 5) | Math.round(c[2] * 31 / 255);
  return (Math.round(c[3] * 7 / 255) << 12) | (Math.round(c[0] * 15 / 255) << 8) | (Math.round(c[1] * 15 / 255) << 4) | Math.round(c[2] * 15 / 255);
}


// Pixels as palette indices: { data, palette } with a palette of `count` colours made for them.
export function encodeIndexed(rgba, width, height, format, count, paletteFormat, levels = 1) {
  const colors = quantizeColors(rgba, Math.min(count, format === 8 ? 16 : format === 9 ? 256 : 16384));
  const palette = new Uint8Array(count * 2), pv = new DataView(palette.buffer);
  colors.forEach((c, i) => pv.setUint16(i * 2, encode16(c, paletteFormat)));
  const nearest = new Map();
  const indexOf = (r, g, b, a) => {
    const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
    if (nearest.has(key)) return nearest.get(key);
    let best = 0, bestDistance = Infinity;
    colors.forEach((c, i) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2 + 2 * (c[3] - a) ** 2; if (d < bestDistance) { bestDistance = d; best = i; } });
    nearest.set(key, best);
    return best;
  };
  const data = new Uint8Array(texturesSize(width, height, format, levels)), view = new DataView(data.buffer), [bw, bh, bits] = BLOCK[format];
  let at = 0, pixels = rgba, w = width, h = height;
  for (let level = 0; level < levels; level++) {
    let nibble = false;
    for (let by = 0; by < Math.ceil(h / bh); by++) for (let bx = 0; bx < Math.ceil(w / bw); bx++) for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const p = (Math.min(h - 1, by * bh + y) * w + Math.min(w - 1, bx * bw + x)) * 4, index = indexOf(pixels[p], pixels[p + 1], pixels[p + 2], pixels[p + 3]);
      if (bits === 4) { if (!nibble) data[at] = index << 4; else data[at++] |= index; nibble = !nibble; }
      else if (bits === 8) data[at++] = index;
      else { view.setUint16(at, index); at += 2; }
    }
    if (level + 1 < levels) { pixels = halfSize(pixels, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
  }
  return { data, palette };
}

function encodeTextureLevel(out, view, start, pixels, w, h, fmt) {
  const [bw, bh, bits] = BLOCK[fmt];
  const sample = (x, y) => {
    const p = (Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4;
    return [pixels[p], pixels[p + 1], pixels[p + 2], pixels[p + 3]];
  };
  let at = start;
  for (let yb = 0; yb < Math.ceil(h / bh); yb++) for (let xb = 0; xb < Math.ceil(w / bw); xb++) {
    if (fmt === 14) {
      for (let sb = 0; sb < 4; sb++) {
        const block = Array.from({ length: 16 }, (_, i) => sample(xb * 8 + (sb & 1) * 4 + (i & 3), yb * 8 + (sb >> 1) * 4 + (i >> 2)));
        const opaque = block.filter((c) => c[3] >= 128), alpha = opaque.length < 16;
        let c0 = 0, c1 = 0;
        if (opaque.length) {
          let best = -1, a = opaque[0], b = opaque[0];
          for (const x of opaque) for (const y of opaque) {
            const d = (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2;
            if (d > best) { best = d; a = x; b = y; }
          }
          c0 = rgb565(...a); c1 = rgb565(...b);
          if (alpha ? c0 > c1 : c0 <= c1) [c0, c1] = [c1, c0];
          if (!alpha && c0 === c1) c0 = Math.min(0xffff, c0 + 1);
        }
        const a = decode16(c0, 1), b = decode16(c1, 1);
        const palette = c0 > c1
          ? [a, b, a.map((v, i) => i === 3 ? 255 : (2 * v + b[i]) / 3), a.map((v, i) => i === 3 ? 255 : (v + 2 * b[i]) / 3)]
          : [a, b, a.map((v, i) => i === 3 ? 255 : (v + b[i]) / 2), [0, 0, 0, 0]];
        let packed = 0;
        for (const color of block) {
          let index = alpha && color[3] < 128 ? 3 : 0, distance = Infinity;
          if (!(alpha && color[3] < 128)) for (let i = 0; i < (alpha ? 3 : 4); i++) {
            const d = (color[0] - palette[i][0]) ** 2 + (color[1] - palette[i][1]) ** 2 + (color[2] - palette[i][2]) ** 2;
            if (d < distance) { distance = d; index = i; }
          }
          packed = (packed << 2) | index;
        }
        view.setUint16(at, c0); view.setUint16(at + 2, c1); view.setUint32(at + 4, packed >>> 0); at += 8;
      }
    } else if (fmt === 6) {
      for (let i = 0; i < 16; i++) {
        const [r, g, b, a] = sample(xb * 4 + (i & 3), yb * 4 + (i >> 2));
        out[at + i * 2] = a; out[at + i * 2 + 1] = r;
        out[at + 32 + i * 2] = g; out[at + 32 + i * 2 + 1] = b;
      }
      at += 64;
    } else {
      const size = bw * bh * bits / 8;
      for (let i = 0; i < bw * bh; i++) {
        const [r, g, b, a] = sample(xb * bw + i % bw, yb * bh + Math.floor(i / bw));
        const v = luminance(r, g, b);
        if (fmt === 0) out[at + (i >> 1)] = (out[at + (i >> 1)] & (i & 1 ? 0xf0 : 0x0f)) | ((Math.round(v / 17) & 15) << (i & 1 ? 0 : 4));
        else if (fmt === 1) out[at + i] = v;
        else if (fmt === 2) out[at + i] = (Math.round(a / 17) << 4) | Math.round(v / 17);
        else if (fmt === 3) { out[at + i * 2] = a; out[at + i * 2 + 1] = v; }
        else if (fmt === 4) view.setUint16(at + i * 2, rgb565(r, g, b));
        else if (fmt === 5) {
          const packed = a >= 224 ? 0x8000 | (Math.round(r * 31 / 255) << 10) | (Math.round(g * 31 / 255) << 5) | Math.round(b * 31 / 255)
            : (Math.round(a * 7 / 255) << 12) | (Math.round(r / 17) << 8) | (Math.round(g / 17) << 4) | Math.round(b / 17);
          view.setUint16(at + i * 2, packed);
        }
      }
      at += size;
    }
  }
}

// Decodes the base level of a texture into RGBA8 (rows top to bottom).
export function decodeGX(d, dataOffset, w, h, fmt, palette = null) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const r = { u16: (o) => (o + 2 <= d.length ? v.getUint16(o) : 0), u32: (o) => (o + 4 <= d.length ? v.getUint32(o) : 0) };
  const out = new Uint8Array(w * h * 4);
  const [bw, bh] = BLOCK[fmt] || [4, 4];
  const bx = Math.ceil(w / bw), by = Math.ceil(h / bh);
  let p = dataOffset;
  const put = (x, y, rgba) => { if (x < w && y < h) out.set(rgba, (y * w + x) * 4); };
  const pal = (i) => (palette ? palette.subarray(i * 4, i * 4 + 4) : [i, i, i, 255]);

  if (fmt === 14) { // CMPR: 8x8 blocks of four DXT1 4x4 sub-blocks
    for (let yb = 0; yb < by; yb++) for (let xb = 0; xb < bx; xb++) {
      for (let sb = 0; sb < 4; sb++) {
        const c0 = r.u16(p), c1 = r.u16(p + 2), bits = r.u32(p + 4);
        p += 8;
        const a = decode16(c0, 1), b = decode16(c1, 1);
        const pal4 = c0 > c1
          ? [a, b, a.map((v, i) => (2 * v + b[i]) / 3 | 0), a.map((v, i) => (v + 2 * b[i]) / 3 | 0)]
          : [a, b, a.map((v, i) => (v + b[i]) / 2 | 0), [0, 0, 0, 0]];
        pal4[0][3] = pal4[1][3] = 255;
        if (c0 > c1) pal4[2][3] = pal4[3][3] = 255; else pal4[2][3] = 255;
        const ox = xb * 8 + (sb & 1) * 4, oy = yb * 8 + (sb >> 1) * 4;
        for (let i = 0; i < 16; i++) put(ox + (i & 3), oy + (i >> 2), pal4[(bits >>> (30 - i * 2)) & 3]);
      }
    }
  } else if (fmt === 6) { // RGBA32: AR then GB halves per 4x4 block
    for (let yb = 0; yb < by; yb++) for (let xb = 0; xb < bx; xb++) {
      for (let i = 0; i < 16; i++) {
        put(xb * 4 + (i & 3), yb * 4 + (i >> 2), [d[p + i * 2 + 1], d[p + 32 + i * 2], d[p + 32 + i * 2 + 1], d[p + i * 2]]);
      }
      p += 64;
    }
  } else {
    for (let yb = 0; yb < by; yb++) for (let xb = 0; xb < bx; xb++) {
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const X = xb * bw + x, Y = yb * bh + y;
        let c;
        switch (fmt) {
          case 0: { const v = (d[p + (y * bw + x >> 1)] >> ((x & 1) ? 0 : 4)) & 15; const i = v * 17; c = [i, i, i, i]; break; }
          case 1: { const i = d[p + y * bw + x]; c = [i, i, i, i]; break; }
          case 2: { const v = d[p + y * bw + x]; const i = (v & 15) * 17; c = [i, i, i, (v >> 4) * 17]; break; }
          case 3: { const o = p + (y * bw + x) * 2; c = [d[o + 1], d[o + 1], d[o + 1], d[o]]; break; }
          case 4: c = decode16(r.u16(p + (y * bw + x) * 2), 1); break;
          case 5: c = decode16(r.u16(p + (y * bw + x) * 2), 2); break;
          case 8: c = pal((d[p + (y * bw + x >> 1)] >> ((x & 1) ? 0 : 4)) & 15); break;
          case 9: c = pal(d[p + y * bw + x]); break;
          case 10: c = pal(r.u16(p + (y * bw + x) * 2) & 0x3FFF); break;
          default: c = [255, 0, 255, 255];
        }
        put(X, Y, c);
      }
      p += BLOCK[fmt] ? (bw * bh * BLOCK[fmt][2]) / 8 : 32;
    }
  }
  return out;
}
