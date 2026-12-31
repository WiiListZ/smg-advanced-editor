// Packs of scripts: a folder inside scripts/ with a pack.json, which says who made it, which version it is
// and whether it goes into the game. A folder with scripts and no pack.json is a pack too: nothing is known
// of it, and it is on.
export const PACK_FILE = 'pack.json';
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i, clip = (v, n) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(', ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '').trim().slice(0, n);
/** A name that can be a folder: letters, digits, spaces, _ and -. */
export const goodPack = (name) => /^[A-Za-z0-9][\w -]{0,38}[\w-]$|^[A-Za-z0-9]$/.test(name) && !RESERVED.test(name);
/** The nearest good name for a text: "Città d'oro.zip" → "Citta d oro". */
export function packNameOf(text) { const n = String(text || '').replaceAll('\\', '/').split('/').pop().replace(/\.(zip|lua)$/i, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, ' ').replace(/^[^A-Za-z0-9]+/, '').slice(0, 40).trim(); return goodPack(n) ? n : 'Pack'; }

/** What a pack.json says, whatever is in it: { version, author, description, on, files, raw }. files: paths on the disc that came with it. */
export function packInfo(text) {
  let raw = {}; try { const v = JSON.parse(text || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) raw = v; } catch { /* written by hand and wrong: it is as if it said nothing */ }
  return { version: clip(raw.version, 24), author: clip(raw.author, 400), description: clip(raw.description, 2000), on: raw.on !== false, files: Array.isArray(raw.files) ? [...new Set(raw.files.map(discPath).filter(Boolean))] : [], raw };
}
/** The text of a pack.json with some things changed. What the editor does not know stays as it is. */
export function packText(text, patch) { const out = { ...packInfo(text).raw, ...patch }; if (out.on !== false) delete out.on; for (const k of ['version', 'author', 'description']) if (!out[k]) delete out[k]; if (!out.files?.length) delete out.files; return `${JSON.stringify(out, null, 2)}\n`; }

const FOLDERS = ['ObjectData', 'LayoutData', 'ParticleData', 'StageData', 'LightData', 'SystemData', 'MapPartsData', 'AudioRes', 'LocalizeData'];
/** The path on the disc of a file that comes with a pack or a module, or null when it is not one: it stays inside the folders of the game. */
export function discPath(path) { const p = String(path || '').replaceAll('\\', '/').split('/'), first = FOLDERS.find((f) => f.toLowerCase() === p[0]?.toLowerCase()); return first && p.length > 1 && p.length < 7 && p.slice(1).every((x) => /^[\w][\w .-]*$/.test(x) && !/\.$/.test(x)) ? [first, ...p.slice(1)].join('/') : null; }

/** The pack.json of a pack: undone and saved like the scripts. */
export class PackFile {
  constructor(scripts, name) { this.scripts = scripts; this.game = scripts.game; this.name = name; this.path = `scripts/${name}/${PACK_FILE}`; this.text = null; this.dirty = false; }
  get outside() { return `${this.game.overlay.home}/${this.path}`; }
  get gone() { return this.text === null; }
  get label() { return `Pack ${this.name}`; }
  snapshot() { return this.text; }
  restore(s) { this.text = s; }
  touch() { this.dirty = true; this.game.touched.add(this); this.scripts.changed(); }
  build() { return new TextEncoder().encode(this.text); }
  get info() { if (this.read?.text !== this.text) this.read = { text: this.text, info: packInfo(this.text) }; return this.read.info; }
}
