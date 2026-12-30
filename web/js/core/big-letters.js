// The big letters that Galaxy 2 writes the names of its worlds and its largest words with ("You got a Star!").
// Their two fonts only have the letters of the game's own texts, so "Sky World" comes out as "S   World": the
// missing ones are taken from the same letters of another language or in a larger size, and the last ones are
// drawn from the letters of the balloons.
import { parseBRFNT, lettersOf, buildBRFNT } from '../formats/brfnt.js';
import { plainText } from '../formats/text.js';
import { listLanguages, messageFolder } from './names.js';
import { readMessages } from './messages.js';

const FONT = (lang) => `LocalizeData/${lang}/LayoutData/Font.arc`, BIG = /menufont64\.brfnt$/i, LARGER = /menufont96\.brfnt$/i, PLAIN = /messagefont26\.brfnt$/i;
// How each is drawn: the channel that says where a letter is, the width of its edge and how much bolder it is than the plain one.
const STYLES = [{ font: BIG, k: 3, edge: 4, bold: 2, paint: painted }, { font: LARGER, k: 0, edge: 6, bold: 3, paint: shaded }];
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1], codes = (text) => [...new Set([...text])].filter((c) => c.trim()).map((c) => c.codePointAt(0));
const fontIn = (doc, re) => { const f = doc?.files.find((x) => re.test(x.path)); return f ? { path: f.path, font: parseBRFNT(f.data) } : null; };
/** The letters of this text that the titles cannot show. */
export async function missingLetters(game, lang, text) { if (game.id !== 'smg2') return []; const big = fontIn(await game.peek(FONT(lang)).catch(() => null), BIG); return big ? codes(text).filter((c) => !big.font.chars.has(c)).map((c) => String.fromCodePoint(c)) : []; }

// The rows that are not empty: how many, and how far the last one is under the line.
const rows = (l, k) => { let top = -1, end = 0; for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.rgba[(y * l.w + x) * 4 + k] > 60) { if (top < 0) top = y; end = y + 1; break; } return { tall: end - top, under: end - l.up }; };
/** How letters of another font become as large as the big ones, from those that both have. extra: what an edge adds. */
function fit(big, other, extra, k = 3) {
  const same = [...other.values()].filter((x) => big.has(x.code) && x.code > 0x40).map((x) => ({ a: rows(big.get(x.code), k), b: rows(x, 0), wide: big.get(x.code).advance / x.advance })), s = middle(same.map(({ a, b }) => (a.tall - extra * 2) / b.tall));
  return { s, wide: middle(same.map((x) => x.wide)), drop: Math.round(middle(same.map(({ a, b }) => a.under - extra - b.under * s))) };
}
/** A letter in another size: at(x, y, inside, edge) says how a value of the old picture counts. */
function scaled(l, s, wide, room, value) {
  const w = Math.min(255, Math.ceil(l.glyph * s) + room * 2), up = Math.ceil(l.up * s) + room, h = up + Math.ceil((l.h - l.up) * s) + room, out = new Float32Array(w * h), N = 4;
  const at = (x, y) => (x < 0 || y < 0 || x >= Math.min(l.w, l.glyph) || y >= l.h ? 0 : value(l.rgba[(y * l.w + x) * 4]));
  const smooth = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let sum = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) sum += smooth((x - room + (i + 0.5) / N) / s - 0.5, (y - up + (j + 0.5) / N) / s + l.up - 0.5); out[y * w + x] = sum / N / N; }
  return { code: l.code, left: Math.round(l.left * wide) - room, advance: Math.round(l.advance * wide), glyph: w, w, h, up, shape: out };
}
/** White where `inside` is, black where only `edge` is. */
function painted(l, inside, edge) { l.rgba = new Uint8Array(l.w * l.h * 4); for (let i = 0; i < inside.length; i++) { const a = Math.max(inside[i], edge[i]), c = a ? Math.round(255 * Math.min(1, inside[i] / a)) : 0; l.rgba.set([c, c, c, Math.round(255 * Math.min(1, a))], i * 4); } delete l.shape; return l; }
/** The same for the larger letters, which only have shades: white inside, 136 at the edge. */
function shaded(l, inside, edge) { l.rgba = new Uint8Array(l.w * l.h * 4); for (let i = 0; i < inside.length; i++) l.rgba.fill(Math.round(Math.max(edge[i] * 136, Math.min(1, inside[i]) * 255)), i * 4, i * 4 + 4); delete l.shape; return l; }
/** The shape grown by r on every side. */
function grown(shape, w, h, r) { const out = new Float32Array(shape.length), R = Math.ceil(r); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = Math.min(1, r + 0.5 - Math.hypot(i, j)); if (a <= 0 || x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue; m = Math.max(m, a * shape[(y + j) * w + x + i]); } out[y * w + x] = m; } return out; }
/** From the larger letters (their edge is grey, 136). */
function fromLarger(l, big, larger) {
  const { s, wide, drop } = fit(big, larger, 0), edge = scaled(l, s, wide, 0, (v) => Math.min(1, v / 136)), inside = scaled(l, s, wide, 0, (v) => Math.max(0, (v - 136) / 119)); edge.up -= drop; return painted(edge, inside.shape, edge.shape);
}
/** From the letters of the balloons: larger, bolder and with an edge. */
function fromPlain(l, big, plain, { k, edge: EDGE, bold: BOLD, paint }) {
  const { s, wide, drop } = fit(big, plain, EDGE + BOLD, k), room = EDGE + BOLD + 1, out = scaled(l, s, wide, room, (v) => v / 255), crisp = out.shape.map((v) => Math.min(1, Math.max(0, (v - 0.35) * 3.3))), inside = grown(crisp, out.w, out.h, BOLD), edge = grown(inside, out.w, out.h, EDGE);
  out.up -= drop; out.left = Math.round((out.advance - out.w) / 2); return paint(out, inside, edge);
}
/** Gives the titles the letters of this text, in every language or only in one. larger: the font of the largest words.
 *  Returns those that were added. */
export async function addLetters(game, text, { only = null, larger: huge = false } = {}) {
  if (game.id !== 'smg2') return []; const wanted = codes(text), added = new Set(), fonts = [], style = STYLES[huge ? 1 : 0];
  for (const lang of await listLanguages(game)) { const doc = await game.archive(FONT(lang)).catch(() => null), big = fontIn(doc, style.font); if (big) fonts.push({ lang, doc, big, letters: lettersOf(big.font), larger: () => { const f = fontIn(doc, LARGER); return f && lettersOf(f.font); }, plain: () => { const f = fontIn(doc, PLAIN); return f && lettersOf(f.font); } }); }
  const mine = fonts.filter((f) => !only || f.lang === only); if (mine.every((f) => wanted.every((c) => f.letters.has(c)))) return [];
  const larger = huge ? [] : fonts.map((f) => f.larger()).filter(Boolean), jobs = [];
  for (const f of mine) {
    const own = new Map(f.letters), need = wanted.filter((c) => !own.has(c)); if (!need.length) continue; let plain;
    for (const c of need) {
      const other = fonts.find((o) => o.letters.has(c)), from = larger.find((o) => o.has(c)); let l = other ? { ...other.letters.get(c) } : from ? fromLarger(from.get(c), own, from) : null;
      if (!l) { plain ??= f.plain(); if (plain?.has(c)) l = fromPlain(plain.get(c), own, plain, style); } if (l) { f.letters.set(c, l); added.add(c); }
    }
    jobs.push([f.doc, f.big.path, buildBRFNT(f.big.font, f.letters)]);
  }
  if (added.size) game.edit('Letters for the titles', jobs.map(([doc]) => doc), () => { for (const [doc, path, data] of jobs) doc.setFile(path, data); });
  return [...added].map((c) => String.fromCodePoint(c));
}
// The texts written with each of the two fonts.
const TITLES = [/^(AirMeter_Air|AllStarList_World|ButtonGuidance_(Dreamer|Esper)|FlyMeter_Fly|HitPointMeter_Life|MapGalaxyState_New|OneUp_OneUp|ScenarioSelect_New|StaffRollTitle_End|SuddenDeathMeter_Life)$|^GalaxyName_WorldMap0\d/, /^((GameSet|GetStar|StartCountdown|TimeUp|TooBad|Welcome)_|Race_(?!(Be)?Time$))/];
/** Gives the titles of a language the letters of what they say now. Returns those that were added. */
export async function lettersForTitles(game, lang) {
  if (game.id !== 'smg2') return []; const said = ['', '']; for (const file of ['LayoutMessage', 'SystemMessage']) { const doc = await game.archive(`${messageFolder(game, lang)}/${file}.arc`).catch(() => null); if (doc) for (const m of readMessages(doc)) TITLES.forEach((re, i) => { if (re.test(m.name)) said[i] += plainText(m.message.text); }); }
  return [...(await addLetters(game, said[0], { only: lang })), ...(await addLetters(game, said[1], { only: lang, larger: true }))];
}
