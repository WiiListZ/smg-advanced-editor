// The texts of a screen, drawn with the fonts of the game.
import { drawGlyph, glyphOf } from '../formats/brfnt.js';
import { corner } from './game-layout.js';

/** What can be written with a font: the text itself, or the name of the part when the font lacks its letters. */
export function shownText(font, pane) {
  const has = (c) => c === '\n' || c === ' ' || font.chars.has(c.codePointAt(0)), some = [...pane.text].filter((c) => c !== ' ' && c !== '\n'); if (some.length && some.every(has)) return pane.text;
  const own = pane.name.replace(/^(Txt|Text|Sha)_?/i, '') || pane.name; for (const s of [own, own.toUpperCase(), own.toLowerCase(), '0'.repeat(Math.min(4, some.length || 1))]) if ([...s].every(has)) return s; return [...pane.text].filter(has).join('');
}
/** Draws it in the box of its part, as the game places it. size: the width and height of the part now. icons: the font with the
 *  pictures, whose letters stand from U+E000 on in a text of the game. */
export function drawText(ctx, font, pane, { size }, matrix, alpha, mat, text = shownText(font, pane), icons = null) {
  const of = (c) => { const n = c.codePointAt(0); return icons && n >= 0xe000 && n < 0xe100 ? [icons, 0x30 + n - 0xe000] : [font, n]; }, wide = (c) => glyphOf(...of(c)).advance;
  const sx = pane.fontSize[0] / font.width, sy = pane.fontSize[1] / font.height, lines = text.split('\n'), feed = font.lineFeed * sy + pane.lineSpace, [bw, bh] = size, [x, y] = corner(pane.origin, bw, bh);
  const widths = lines.map((l) => [...l].reduce((w, c) => w + wide(c) * sx + pane.charSpace, l ? -pane.charSpace : 0)), all = Math.max(0, ...widths), high = lines.length * feed - pane.lineSpace, across = pane.textOrigin % 3, down = Math.floor(pane.textOrigin / 3), side = pane.textAlign ? pane.textAlign - 1 : across;
  const white = mat?.white || [255, 255, 255, 255], black = mat?.black || [0, 0, 0, 0], ink = [0, 1, 2].map((k) => { const v = (pane.topColor[k] + pane.bottomColor[k]) / 510; return Math.round(Math.max(0, Math.min(255, font.format < 2 ? white[k] * v : black[k] + (white[k] - black[k]) * v))); }), a = alpha * ((pane.topColor[3] + pane.bottomColor[3]) / 510) * Math.max(0, Math.min(1, white[3] / 255));
  ctx.save(); ctx.setTransform(DOMMatrix.fromMatrix(matrix).scale(1, -1)); ctx.globalAlpha = a; const color = `#${ink.map((v) => v.toString(16).padStart(2, '0')).join('')}`, left = x + ((bw - all) * across) / 2, top = -y + ((bh - high) * down) / 2;
  lines.forEach((l, i) => { let pen = left + ((all - widths[i]) * side) / 2; for (const c of l) { ctx.save(); ctx.translate(pen, top + i * feed + font.ascent * sy); ctx.scale(sx, sy); const [f, n] = of(c); drawGlyph(ctx, f, n, 0, -f.baseline, 1, f === font ? color : null); ctx.restore(); pen += wide(c) * sx + pane.charSpace; } }); ctx.restore();
}
