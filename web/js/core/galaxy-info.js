// What the game's own menus show of a galaxy: its picture and its names.
import { readBTI, textureRGBA } from '../formats/j3d.js';
import { encodeGX } from '../formats/gx.js';
import { encodeOver } from '../editor/texture-paint.js';
import { messageFolder, messagesOf } from './names.js';

export const PICTURES = 'ObjectData/GalaxyInfoTexture.arc', PICTURE_SIZE = [256, 72];
const fileOf = (doc, galaxy) => doc?.files.find((f) => f.path.split('/').pop().toLowerCase() === `${galaxy.toLowerCase()}.bti`) || null;
/** The picture as the game keeps it, or null. It is another object after each change. */
export const pictureFile = (doc, galaxy) => fileOf(doc, galaxy);
/** { width, height, rgba } or null: scenes that are never chosen in a menu have no picture. */
export function readPicture(doc, galaxy) { const f = fileOf(doc, galaxy); if (!f) return null; const t = readBTI(f.data); return { width: t.width, height: t.height, rgba: textureRGBA(t) }; }
export const hasPicture = (doc, galaxy) => !!fileOf(doc, galaxy);
/** A .bti file: CMPR like the game's own pictures. */
export function buildPicture(rgba, [w, h] = PICTURE_SIZE, format = 14) {
  const pixels = encodeGX(rgba, w, h, format, 1), out = new Uint8Array(0x20 + pixels.length), v = new DataView(out.buffer);
  out[0] = format; v.setUint16(2, w); v.setUint16(4, h); v.setUint32(12, 0); out[20] = out[21] = 1; out[24] = 1; v.setUint32(28, 0x20); out.set(pixels, 0x20); return out;
}
/** format: 14 (small, as the game's own) or 4 (exact lines, four times as big); without it the kind stays as it is. */
export function setPicture(game, doc, galaxy, rgba, { format = 0, label = `Picture of ${galaxy}` } = {}) {
  const f = fileOf(doc, galaxy), like = f || doc.files.find((x) => /\.bti$/i.test(x.path)), data = buildPicture(rgba, PICTURE_SIZE, format || (f && [4, 14].includes(f.data[0]) ? f.data[0] : 14));
  // Wrapping, filters and the rest stay as in the game's own picture.
  if (like) data.set(like.data.subarray(1, 2), 1); if (like) data.set(like.data.subarray(6, 12), 6); if (like) data.set(like.data.subarray(16, 28), 16);
  data[24] = 1;
  const folder = like ? like.path.split('/').slice(0, -1).join('/') : '', path = f?.path || `${folder ? `${folder}/` : ''}${game.id === 'smg1' ? galaxy.toLowerCase() : galaxy}.bti`;
  game.edit(label, [doc], () => doc.setFile(path, data)); return data;
}
/** Keeps what was painted. layer: a PaintLayer over the picture; only the pieces it changed are written again. */
export function paintPicture(game, doc, galaxy, layer, label) {
  const f = fileOf(doc, galaxy), t = f && readBTI(f.data); if (!t || t.width !== layer.w || t.height !== layer.h) return setPicture(game, doc, galaxy, layer.pixels, { label });
  const data = f.data.slice(); encodeOver(t, layer.pixels, layer.base, data, layer.view); game.edit(label, [doc], () => doc.setFile(f.path, data)); return data;
}
/** The picture of the disc as { width, height, rgba }, or null. */
export async function originalPicture(game, galaxy) { const { parseRARC } = await import('../formats/rarc.js'), raw = await game.readOriginal(PICTURES); return raw ? readPicture({ files: parseRARC(raw).files }, galaxy) : null; }
export async function restorePicture(game, doc, galaxy) {
  const { parseRARC } = await import('../formats/rarc.js'), raw = await game.readOriginal(PICTURES), old = raw && parseRARC(raw).files.find((f) => f.path.split('/').pop().toLowerCase() === `${galaxy.toLowerCase()}.bti`), now = fileOf(doc, galaxy);
  if (!now && !old) return; game.edit(`Original picture of ${galaxy}`, [doc], () => (old ? doc.setFile(now?.path || old.path, old.data) : doc.removeFile(now.path)));
}
export async function pictureChanged(game, doc, galaxy) {
  const { parseRARC } = await import('../formats/rarc.js'); game.originalPictures ??= game.readOriginal(PICTURES).then((d) => (d ? new Map(parseRARC(d).files.map((f) => [f.path.split('/').pop().toLowerCase(), f.data])) : new Map()));
  const old = (await game.originalPictures).get(`${galaxy.toLowerCase()}.bti`), now = fileOf(doc, galaxy)?.data; if (!old || !now) return !!old !== !!now;
  return old.length !== now.length || old.some((x, i) => x !== now[i]);
}
/** Messages with the names of a galaxy and its stars in one language: { galaxy, stars: Map(no → message) }. */
export async function nameMessages(game, lang, galaxy) {
  const doc = await game.archive(`${messageFolder(game, lang)}/${game.id === 'smg2' ? 'SystemMessage' : 'Message'}.arc`); if (!doc) return null;
  const all = messagesOf(doc), stars = new Map(); for (const m of all) { const n = m.name.match(/^ScenarioName_(.+?)(\d+)$/); if (n && n[1] === galaxy) stars.set(Number(n[2]), m); }
  return { doc, galaxy: all.find((m) => m.name === `GalaxyName_${galaxy}`) || null, stars };
}
/** items: [{ found: message from nameMessages, text }] */
export function setTexts(game, label, items) { game.edit(label, items.map((i) => i.found.text), () => { for (const { found, text } of items) found.text.messages[found.index].text = text; }); }
