// Looking inside one file of an archive, whatever it is: its pictures, a few facts, its bytes.
import { readBTI, textureRGBA, parseTEX1, parseJ3D, writeTexture } from '../formats/j3d.js';
import { decodeGX, encodeGX, isIndexed, TEXTURE_FORMATS } from '../formats/gx.js';
import { parseTPL } from '../formats/brlyt.js';
import { LOOP, parseAnim } from '../formats/j3danim.js';
import { parseKCL } from '../formats/kcl.js';
import { parseBCSV } from '../formats/bcsv.js';
import { parseText, plainText } from '../formats/text.js';
import { parseCANM } from '../formats/canm.js';
import { isYaz0, yaz0Decompress } from '../formats/yaz0.js';
import { isRARC, parseRARC } from '../formats/rarc.js';
import { kindOfFile } from '../data/file-kinds.js';

const isTPL = (d) => d.length > 12 && d[0] === 0 && d[1] === 0x20 && d[2] === 0xaf && d[3] === 0x30;
const ext = (p) => p.split('/').pop().toLowerCase().match(/\.([^.]+)$/)?.[1] || '';
/** [{ name, width, height, format, rgba, indexed }] */
export function picturesOf(path, data) {
  const e = ext(path);
  if (e === 'bti') { const t = readBTI(data); return [{ name: path.split('/').pop(), width: t.width, height: t.height, format: TEXTURE_FORMATS[t.format], rgba: textureRGBA(t), canReplace: true }]; }
  if (isTPL(data)) return parseTPL(data).map(({ image: t, palette }, i) => ({ name: `Picture ${i + 1}`, width: t.width, height: t.height, format: TEXTURE_FORMATS[t.format] || '?', rgba: decodeGX(data, t.dataOffset, t.width, t.height, t.format, palette?.colors || null), canReplace: !isIndexed(t.format) }));
  if (e === 'bdl' || e === 'bmd') return parseTEX1(data).map((t) => ({ name: t.name, width: t.width, height: t.height, format: TEXTURE_FORMATS[t.format], rgba: textureRGBA(t), canReplace: false }));
  return [];
}
/** The same file with other pixels in one of its pictures; size and format stay. */
export function withPicture(path, data, index, rgba) {
  const out = data.slice();
  if (ext(path) === 'bti') { writeTexture(out, readBTI(data), rgba); return out; }
  const t = parseTPL(data)[index]?.image; if (!t || isIndexed(t.format)) throw new Error('This picture cannot be replaced'); out.set(encodeGX(rgba, t.width, t.height, t.format, 1), t.dataOffset); return out;
}
const list = (names) => names.length > 6 ? `${names.slice(0, 6).join(', ')} and ${names.length - 6} more` : names.join(', ');
/** A few lines on what the file holds: [[label, value]]. Files that cannot be read give one line that says so. */
export function factsOf(path, data) {
  const kind = kindOfFile(path).id, out = [], add = (a, b) => out.push([a, String(b)]);
  try {
    if (kind === 'model') { const m = parseJ3D(data); add('Triangles', m.shapes.reduce((n, s) => n + s.count / 3, 0).toLocaleString('en')); add('Materials', list(m.materials.map((x) => x.name))); add('Textures', m.textures.length); add('Bones', m.joints.length); }
    else if (['bones', 'look', 'swap', 'colour', 'shown'].includes(kind)) { const a = parseAnim(data); if (a) { add('Length', `${a.duration} frames (${(a.duration / 60).toFixed(1)} seconds)`); add('Plays', LOOP[a.loop] || a.loop); } }
    else if (kind === 'collision') { const k = parseKCL(data); add('Triangles', k.count.toLocaleString('en')); }
    else if (kind === 'table' || kind === 'surfaces') { const t = parseBCSV(data); add('Rows', t.rows.length); add('Columns', list(t.fields.map((f) => f.name))); }
    else if (kind === 'text') { const t = parseText(data); add('Messages', t.messages.length); for (const m of t.messages.slice(0, 5)) add(m.name || 'Message', plainText(m.text).replace(/\s+/g, ' ').slice(0, 160) || '(empty)'); }
    else if (kind === 'camera') { const c = parseCANM(data); add('Length', `${c.frames} frames (${(c.frames / 60).toFixed(1)} seconds)`); }
    else if (kind === 'music') { const v = new DataView(data.buffer, data.byteOffset); const rate = v.getUint32(0x10), n = v.getUint32(0x14); add('Length', `${Math.floor(n / rate / 60)}:${String(Math.floor(n / rate) % 60).padStart(2, '0')}`); add('Channels', v.getUint16(0xc)); add('Samples per second', rate); }
    else if (kind === 'archive') { const d = isYaz0(data) ? yaz0Decompress(data) : data; if (isRARC(d)) { const n = parseRARC(d).files.length; add('Inside', `${n} ${n === 1 ? 'file' : 'files'}`); add('Unpacked', `${Math.round(d.length / 1024).toLocaleString('en')} KB`); } else add('Contents', 'This archive is of another type: the editor cannot look inside, but it can be replaced whole.'); }
  } catch (e) { add('Contents', `Cannot be read: ${e.message}`); }
  return out;
}
/** Readable text, or null when the file is not text. */
export function plainOf(data) {
  const some = data.subarray(0, 4000); let odd = 0; for (const c of some) if (c === 0 || (c < 32 && c !== 9 && c !== 10 && c !== 13)) odd++; if (!some.length || odd > some.length * 0.01) return null;
  return new TextDecoder('shift_jis').decode(data.subarray(0, 200000));
}
/** Lines of a hex view: "00000010  48 65 …  He…" */
export function hexLines(data, most = 4096) {
  const out = []; for (let i = 0; i < Math.min(data.length, most); i += 16) { const row = [...data.subarray(i, i + 16)]; out.push(`${i.toString(16).padStart(8, '0')}  ${row.map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${row.map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`); } return out;
}
/** True when two files look like the same kind, so that one can stand in for the other. */
export function sameKind(a, b) {
  const head = (d) => (isYaz0(d) ? 'Yaz0' : String.fromCharCode(...d.subarray(0, 4))), text = /^[\x20-\x7e]{4}$/, x = head(a), y = head(b); if (text.test(x) || text.test(y)) return x === y || (isRARC(a) && y === 'Yaz0') || (isRARC(b) && x === 'Yaz0'); return true;
}
