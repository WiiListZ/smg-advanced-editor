// BRFNT bitmap fonts: glyph sheets, widths and character map, to draw text the way the game does.
import { decodeGX, encodeGX } from './gx.js';

export function parseBRFNT(d) {
  if (String.fromCharCode(...d.subarray(0, 4)) !== 'RFNT') throw new Error('Not a BRFNT font');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), u8 = (o) => d[o], s8 = (o) => v.getInt8(o), u16 = (o) => v.getUint16(o), u32 = (o) => v.getUint32(o);
  // Sections start after the 0x10 byte header; the pointers in FINF point 8 bytes into a section.
  const f = 0x10, tglp = u32(f + 16), widths = new Map(), chars = new Map();
  const font = { lineFeed: s8(f + 9), alterChar: u16(f + 10), defaultWidth: { left: s8(f + 12), glyph: u8(f + 13), advance: s8(f + 14) }, height: u8(f + 28), width: u8(f + 29), ascent: u8(f + 30), cellW: u8(tglp), cellH: u8(tglp + 1), baseline: s8(tglp + 2), format: u16(tglp + 10), cols: u16(tglp + 12), rows: u16(tglp + 14), sheetW: u16(tglp + 16), sheetH: u16(tglp + 18), sheets: u16(tglp + 8), widths, chars, data: d, at: u32(tglp + 20), sheetSize: u32(tglp + 4), cache: [] };
  for (let p = u32(f + 20); p; p = u32(p + 4)) for (let i = u16(p); i <= u16(p + 2); i++) { const e = p + 8 + (i - u16(p)) * 3; widths.set(i, { left: s8(e), glyph: u8(e + 1), advance: s8(e + 2) }); }
  for (let p = u32(f + 24); p; p = u32(p + 8)) {
    const first = u16(p), last = u16(p + 2), method = u16(p + 4);
    if (method === 0) { const base = u16(p + 12); for (let c = first; c <= last; c++) chars.set(c, base + c - first); }
    else if (method === 1) { for (let c = first; c <= last; c++) { const i = u16(p + 12 + (c - first) * 2); if (i !== 0xffff) chars.set(c, i); } }
    else for (let k = 0; k < u16(p + 12); k++) chars.set(u16(p + 14 + k * 4), u16(p + 16 + k * 4));
  }
  return font;
}
/** Its letters as pictures: Map(code → { code, left, advance, w, h, up, rgba }), up being the rows above the line they stand on. */
export function lettersOf(font) {
  const out = new Map(), per = font.cols * font.rows, sheets = [];
  for (const [code, i] of font.chars) {
    const page = Math.floor(i / per), cell = i % per, m = font.widths.get(i) || font.defaultWidth; if (page >= font.sheets) continue;
    const from = (sheets[page] ??= decodeGX(font.data, font.at + page * font.sheetSize, font.sheetW, font.sheetH, font.format)), rgba = new Uint8Array(font.cellW * font.cellH * 4), sx = (cell % font.cols) * (font.cellW + 1) + 1, sy = Math.floor(cell / font.cols) * (font.cellH + 1) + 1;
    for (let y = 0; y < font.cellH; y++) for (let x = 0; x < Math.min(m.glyph, font.cellW); x++) { const k = ((sy + y) * font.sheetW + sx + x) * 4; rgba.set(from.subarray(k, k + 4), (y * font.cellW + x) * 4); }
    out.set(code, { code, left: m.left, advance: m.advance, glyph: m.glyph, w: font.cellW, h: font.cellH, up: font.baseline, rgba });
  }
  return out;
}
/** The same font with these letters: its cells grow until each letter fits. */
export function buildBRFNT(font, letters) {
  const list = [...letters.values()].sort((a, b) => a.code - b.code), d = font.data, f = 0x10;
  // Rows that a letter really uses, over and under its line.
  for (const l of list) { l.top = l.h; l.bottom = 0; for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.rgba[(y * l.w + x) * 4 + (font.format < 2 ? 0 : 3)]) { l.top = Math.min(l.top, y); l.bottom = Math.max(l.bottom, y + 1); break; } }
  const up = Math.max(font.baseline, ...list.map((l) => l.up - l.top)), under = Math.max(font.cellH - font.baseline, ...list.map((l) => l.bottom - l.up)), cellW = Math.max(font.cellW, ...list.map((l) => l.glyph)), cellH = up + under;
  const W = Math.max(font.sheetW, 512), H = Math.max(font.sheetH, 256), cols = Math.floor((W - 1) / (cellW + 1)), rows = Math.floor((H - 1) / (cellH + 1)), sheets = Math.max(1, Math.ceil(list.length / (cols * rows)));
  if (cellW > 255 || cellH > 255) throw new Error('These letters are too large for the font');
  const pages = Array.from({ length: sheets }, () => { const p = new Uint8Array(W * H * 4); return p; });
  list.forEach((l, i) => { const page = pages[Math.floor(i / (cols * rows))], c = i % (cols * rows), x0 = (c % cols) * (cellW + 1) + 1, y0 = Math.floor(c / cols) * (cellH + 1) + 1 + up - l.up; for (let y = l.top; y < l.bottom; y++) for (let x = 0; x < Math.min(l.w, l.glyph); x++) { const k = (y * l.w + x) * 4; page.set(l.rgba.subarray(k, k + 4), ((y0 + y) * W + x0 + x) * 4); } });
  const images = pages.map((p) => encodeGX(p, W, H, font.format)), size = images[0].length, at = 0x60, cwdh = at + size * sheets, cwdhSize = (16 + list.length * 3 + 3) & ~3, cmap = cwdh + cwdhSize, cmapSize = (22 + list.length * 4 + 3) & ~3, out = new Uint8Array(cmap + cmapSize), v = new DataView(out.buffer);
  out.set(d.subarray(0, at)); v.setUint32(8, out.length); v.setUint16(14, 4); // FINF, TGLP, CWDH, CMAP
  const index = (code) => list.findIndex((l) => l.code === code), tag = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); }, tglp = 0x38, alter = [...font.chars].find(([, i]) => i === font.alterChar)?.[0];
  v.setUint32(f + 16, tglp); v.setUint32(f + 20, cwdh + 8); v.setUint32(f + 24, cmap + 8); v.setUint16(f + 10, Math.max(0, index(alter)));
  tag(0x30, 'TGLP'); v.setUint32(0x34, cwdh - 0x30); out[tglp] = cellW; out[tglp + 1] = cellH; out[tglp + 2] = up; out[tglp + 3] = Math.max(...list.map((l) => l.glyph)); v.setUint32(tglp + 4, size); v.setUint16(tglp + 8, sheets); v.setUint16(tglp + 10, font.format); v.setUint16(tglp + 12, cols); v.setUint16(tglp + 14, rows); v.setUint16(tglp + 16, W); v.setUint16(tglp + 18, H); v.setUint32(tglp + 20, at);
  images.forEach((b, i) => out.set(b, at + i * size));
  tag(cwdh, 'CWDH'); v.setUint32(cwdh + 4, cwdhSize); v.setUint16(cwdh + 8, 0); v.setUint16(cwdh + 10, list.length - 1); list.forEach((l, i) => { v.setInt8(cwdh + 16 + i * 3, l.left); out[cwdh + 17 + i * 3] = l.glyph; v.setInt8(cwdh + 18 + i * 3, l.advance); });
  tag(cmap, 'CMAP'); v.setUint32(cmap + 4, cmapSize); v.setUint16(cmap + 8, 0); v.setUint16(cmap + 10, 0xffff); v.setUint16(cmap + 12, 2); v.setUint16(cmap + 20, list.length); list.forEach((l, i) => { v.setUint16(cmap + 22 + i * 4, l.code); v.setUint16(cmap + 24 + i * 4, i); });
  return out;
}
export const glyphOf = (font, code) => { const index = font.chars.get(code) ?? font.chars.get(font.alterChar) ?? 0; return { index, ...(font.widths.get(index) || font.defaultWidth) }; };
export const textWidth = (font, s) => { let w = 0; for (const c of s) w += glyphOf(font, c.codePointAt(0)).advance; return w; };
function sheet(font, i) {
  if (font.cache[i]) return font.cache[i];
  const rgba = decodeGX(font.data, font.at + i * font.sheetSize, font.sheetW, font.sheetH, font.format), img = new ImageData(font.sheetW, font.sheetH);
  // Intensity only: how much of the letter is there. The others carry their own shades or colours.
  if (font.format < 2) for (let k = 0; k < rgba.length; k += 4) { img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = rgba[k]; } else img.data.set(rgba);
  const c = document.createElement('canvas'); c.width = font.sheetW; c.height = font.sheetH; c.getContext('2d').putImageData(img, 0, 0); return (font.cache[i] = c);
}
let scratch = null;
/** Draws one letter with its top left cell corner at x, y; returns how far the pen moves. flat: only its shape, in the colour. */
export function drawGlyph(ctx, font, code, x, y, scale = 1, color = null, flat = false) {
  const g = glyphOf(font, code), per = font.cols * font.rows, page = Math.floor(g.index / per), cell = g.index % per;
  if (g.glyph > 0 && page < font.sheets) {
    const src = sheet(font, page), sx = (cell % font.cols) * (font.cellW + 1) + 1, sy = Math.floor(cell / font.cols) * (font.cellH + 1) + 1; let from = src, fx = sx, fy = sy;
    if (color && (flat || color !== '#ffffff')) {
      scratch ??= document.createElement('canvas'); if (scratch.width < g.glyph || scratch.height < font.cellH) { scratch.width = Math.max(scratch.width, g.glyph); scratch.height = Math.max(scratch.height, font.cellH); }
      const t = scratch.getContext('2d'); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, scratch.width, scratch.height); t.drawImage(src, sx, sy, g.glyph, font.cellH, 0, 0, g.glyph, font.cellH);
      t.globalCompositeOperation = flat ? 'source-in' : 'multiply'; t.fillStyle = color; t.fillRect(0, 0, g.glyph, font.cellH); t.globalCompositeOperation = 'destination-in'; t.drawImage(src, sx, sy, g.glyph, font.cellH, 0, 0, g.glyph, font.cellH); from = scratch; fx = fy = 0;
    }
    ctx.drawImage(from, fx, fy, g.glyph, font.cellH, x + g.left * scale, y, g.glyph * scale, font.cellH * scale);
  }
  return g.advance * scale;
}
