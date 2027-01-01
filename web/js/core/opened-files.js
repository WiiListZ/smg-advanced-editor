// Files and folders opened from anywhere on the disk: by a double click, by dropping them on the window or from
// the File menu. Each gets the place it would have on the disc, so that every editor can open it, and is saved
// where it is. Files that the game keeps inside an archive (a model, a table…) are shown as an archive of their own,
// with the files that belong to them: each of these is still written to its own file.
import { parseRARC, buildRARC } from '../formats/rarc.js';
import { gameArchives } from '../data/archives.js';

const slashes = (p) => String(p).replace(/\\/g, '/'), low = (p) => p.toLowerCase(), base = (p) => p.split('/').pop(), parent = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/'))), stemOf = (p) => base(p).replace(/\.[^.]*$/, '');
/** What the game keeps inside archives. */
const PACKED = ['bdl', 'bmd', 'bmt', 'bck', 'btk', 'btp', 'brk', 'bpk', 'bva', 'bas', 'kcl', 'pa', 'bcsv', 'bcam', 'banmt', 'tbl', 'canm', 'msbt', 'msbf', 'bmg', 'bti', 'tpl', 'brlyt', 'brlan', 'brfnt', 'jpc', 'gst'];
const LOOSE = ['ast', 'thp', 'aw'];
/** The kinds of files the editor opens on their own. */
export const OPENED = ['arc', ...PACKED, ...LOOSE];
const inner = new RegExp(`\\.(${PACKED.join('|')})$`, 'i'), opens = new RegExp(`\\.(${OPENED.join('|')})$`, 'i');
export const canOpen = (path) => opens.test(path);
const isPacked = (path) => inner.test(path) || /(^|\/)jmp\//i.test(path), MODEL = /\.(bdl|bmd)$/i, MOVES = /\.(bck|btk|btp|brk|bpk|bva|bas)$/i, WORDS = /\.(msbt|msbf|bmg)$/i, SCREEN = /\.(brlyt|brlan)$/i;
const LANG = /^(Us|Eu|Jp|Kr|As|Tw|Cn)[A-Z][a-z]+$/, TOP = /^(StageData|ObjectData|LayoutData|LocalizeData|AudioRes|MovieData|ParticleData|SystemData|HomeButton2|ModuleData|DemoData|MapPartsData|LightData|EffectData|CustomCode|CustomData|ScenarioData|WarpAreaData)$/i;

/** Every file of a disc by its name alone: name → places. */
export function namesOf(list) { const out = new Map(); for (const f of list) if (!f.dir) { const k = low(base(f.path)); if (out.has(k)) out.get(k).push(f.path); else out.set(k, [f.path]); } return out; }
const ofLanguage = (all, lang) => all.find((p) => lang && low(p).split('/').includes(low(lang))) || all.find((p) => /English\//i.test(p)) || all[0];
/** Where a file of the disc goes. A folder in its path that is called like one of the disc says it; otherwise its name does. */
export function placeOf(path, { id, names = new Map(), lang = null }) {
  const parts = slashes(path).split('/'), name = parts.at(-1), at = parts.findIndex((p, i) => i < parts.length - 1 && (TOP.test(p) || (id === 'smg1' && LANG.test(p)))); if (at >= 0) return parts.slice(at).join('/');
  const known = names.get(low(name)); if (known) return ofLanguage(known, lang); const n = stemOf(name);
  if (/\.ast$/i.test(name)) return `AudioRes/Stream/${name}`; if (/\.aw$/i.test(name)) return `AudioRes/Waves/${name}`; if (/\.thp$/i.test(name)) return `MovieData/${name}`; if (!/\.arc$/i.test(name)) return `Opened/${name}`;
  const stage = id === 'smg1' ? n.match(/^(\w+(?:Zone|Galaxy))$/) : n.match(/^(\w+?(?:Zone|Galaxy))(Map|Design|Light|Sound|Scenario|ZoneInfo|Ghost|Demo\w*)$/); if (stage) return id === 'smg1' ? `StageData/${name}` : `StageData/${stage[1]}/${name}`;
  const scene = id === 'smg1' && n.match(/^(\w+Galaxy)Scenario$/); return scene ? `StageData/${scene[1]}/${name}` : `ObjectData/${name}`;
}
/** Which game some files are of: their names say it, or their kinds. */
export function gameOf(paths, fallback = 'smg2') {
  const one = gameArchives('smg1'), two = gameArchives('smg2'); let a = 0, b = 0;
  for (const p of paths) { const n = low(stemOf(p)), x = one.has(n), y = two.has(n); if (x && !y) a++; if (y && !x) b++; if (/\.(msbt|msbf)$/i.test(p) || /(Zone|Galaxy)(Map|Design|Light|Sound|ZoneInfo)\.arc$/i.test(p)) b += 2; if (/\.bmg$/i.test(p) || /(Zone|Galaxy)\.arc$/i.test(p)) a += 2; }
  return a === b ? fallback : a > b ? 'smg1' : 'smg2';
}
/** Folders inside an archive of a level: what holds them was the archive. */
const INSIDE = /^(stage|jmp|csv|camera|light|placement|objinfo|mapparts|start|childobj|generalpos|debug|list|common|layer[a-p]|blyt|anim|timg|font)$/i, MANY = 400;
function rootOf(path) { const parts = path.split('/').slice(0, -1); const at = parts.findIndex((p, i) => i > 0 && /^(stage|jmp)$/i.test(p)); if (at > 0) return parts.slice(0, at).join('/'); while (parts.length > 1 && INSIDE.test(parts.at(-1))) parts.pop(); return parts.join('/'); }

/** Gives every opened thing its place. items: [{ path, dir, files: [{ path, size, time }] }]; files are those in the
 *  folder, or those beside the file. One without a place on the disk has its data: { name, data }.
 *  Returns { files: disc path → entry, tree: what is shown [{ path, size, to, inner }], title }. */
export function arrange(items, { id, names = new Map(), lang = null }) {
  const files = new Map(), tree = [], words = id === 'smg1' ? `${lang || 'EuEnglish'}/MessageData` : `LocalizeData/${lang || 'UsEnglish'}/MessageData`;
  const free = (path) => { if (!files.has(low(path))) return path; const dot = path.lastIndexOf('.'); for (let n = 2; ; n++) { const p = `${path.slice(0, dot)} (${n})${path.slice(dot)}`; if (!files.has(low(p))) return p; } };
  const put = (shown, f) => { const same = f.abs && [...files.values()].find((x) => x.abs && low(x.abs) === low(f.abs)), to = same ? same.path : free(placeOf(f.abs || f.name, { id, names, lang })); if (!same) files.set(low(to), { path: to, abs: f.abs || null, data: f.data || null, name: base(shown), size: f.size || 0, time: f.time || 0 }); tree.push({ path: shown, size: f.size || 0, to, inner: null }); };
  // list: [{ shown, inner, abs, data, size }]; the first is the one that was asked for.
  const group = (name, list, label) => {
    if (list[0].abs && [...files.values()].some((e) => [...(e.parts?.values() || [])].some((p) => p.abs && low(p.abs) === low(list[0].abs)))) return;
    const to = free(`${list.some((f) => WORDS.test(f.inner)) ? words : 'ObjectData'}/${name}.arc`), parts = new Map(); for (const f of list) { if (parts.has(low(f.inner))) continue; parts.set(low(f.inner), { inner: f.inner, abs: f.abs || null, data: f.data || null }); tree.push({ path: f.shown, size: f.size || 0, to, inner: f.inner }); }
    files.set(low(to), { path: to, abs: null, name: label, parts, home: list[0].abs ? list[0].abs.slice(0, -list[0].inner.length - 1) : null, size: list.reduce((n, f) => n + (f.size || 0), 0), time: 0 });
  };
  for (const it of items) {
    const path = slashes(it.path || it.name).replace(/\/+$/, ''), name = base(path), near = (it.files || []).map((f) => ({ ...f, path: slashes(f.path) }));
    if (!it.dir) {
      const f = { abs: it.path ? path : null, name, data: it.data || null, size: it.size ?? near.find((x) => low(x.path) === low(name))?.size ?? it.data?.length ?? 0 };
      if (!isPacked(name)) { put(name, f); continue; }
      // What belongs to it lies beside it under the same name; the movements of a model that is alone can be called anything,
      // and so can the pictures and movements of a screen.
      const screens = SCREEN.test(name) ? near.filter((x) => /\.brlyt$/i.test(x.path)) : [], screen = screens.length === 1, models = near.filter((x) => MODEL.test(x.path)), alone = (MODEL.test(name) || MOVES.test(name)) && models.length === 1, model = alone ? models[0].path : screen ? screens[0].path : name, stem = low(stemOf(model)), more = near.filter((x) => low(x.path) !== low(name) && isPacked(x.path) && (low(stemOf(x.path)) === stem || (alone && (MODEL.test(x.path) || MOVES.test(x.path))) || (screen && /\.(brlyt|brlan|tpl)$/i.test(x.path))));
      group(stemOf(model), [{ shown: name, inner: name, ...f }, ...more.map((x) => ({ shown: x.path, inner: x.path, abs: `${parent(path)}/${x.path}`, size: x.size }))], name); continue;
    }
    const folders = new Map(); for (const f of near) {
      const shown = `${name}/${f.path}`; if (!isPacked(f.path)) { put(shown, { abs: `${path}/${f.path}`, size: f.size, time: f.time }); continue; }
      const root = rootOf(shown); if (!folders.has(root)) folders.set(root, []); folders.get(root).push({ shown, inner: shown.slice(root.length + 1), abs: `${path}/${f.path}`, size: f.size });
    }
    for (const [root, list] of folders) {
      if (list.length <= MANY && list.filter((f) => MODEL.test(f.inner)).length < 2) { group(base(root), list, base(root)); continue; }
      const stems = new Map(); for (const f of list) { const k = `${parent(f.inner)}/${low(stemOf(f.inner))}`; stems.set(k, [...(stems.get(k) || []), f]); } for (const l of stems.values()) group(stemOf(l[0].inner), l, base(l[0].inner));
    }
  }
  tree.sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true })); const first = items[0], title = items.length === 1 ? base(slashes(first.path || first.name).replace(/\/+$/, '')) : `${items.length} files`;
  return { files, tree, title };
}

/** What was opened, in the place of a mod: read from where it is, and saved there. */
export class FilesOverlay {
  /** ask(name): where a file goes that has no place on the disk yet, or null. */
  constructor(disk, key, { files, tree, title }, ask = async () => null) { this.disk = disk; this.key = key; this.files = files; this.tree = tree; this.title = title; this.ask = ask; }
  /** Opened files have no scripts and no folder of their own. */
  get home() { return null; }
  async refresh() {} async finish() {}
  async drop(path) { if (this.files.has(low(path))) throw new Error('This file was opened from its own folder: the editor does not take it away'); }
  /** Stops a save that would also change files of the game that were not opened. */
  allows(paths) { const other = paths.filter((p) => !this.files.has(low(p))); if (other.length) throw new Error(`Only the opened files can be saved here, and ${other.slice(0, 3).map(base).join(', ')} ${other.length === 1 ? 'is not one of them' : 'are not among them'}. Undo that change, or open the game or a mod to make it.`); }
  target(path) { this.allows([path]); return this.files.get(low(path)).abs; }
  /** How the files of an archive put together here are called: after the file that was opened, or their folder. */
  nameOf(path) { const f = this.files.get(low(path)); return f ? f.name : null; }
  /** Is it an archive that is not on the disk, only the files in it? */
  apart(path) { return !!this.files.get(low(path))?.parts; }
  async read(f) {
    if (!f.parts) return f.data || this.disk.read(f.abs); const files = [];
    for (const p of f.parts.values()) { const data = p.data || await this.disk.read(p.abs); if (!data) continue; p.was = data; files.push({ path: p.inner, data, flags: 0x11, id: files.length }); }
    return files.length ? buildRARC({ root: stemOf(f.path), compressed: false, keepSync: true, files, folders: [] }) : null;
  }
  async #keep(one, name, data) { if (!one.abs) { const to = await this.ask(name); if (!to) throw new Error(`${name} was not saved: no place was chosen for it`); one.abs = slashes(to); } await this.disk.write(one.abs, data); one.data = null; }
  async write(path, data) {
    let f = this.files.get(low(path)); if (!f) this.target(path); if (!f.parts) { await this.#keep(f, f.name, data); f.size = data.length; return; }
    const now = parseRARC(data).files, seen = new Set(), same = (a, b) => a && a.length === b.length && a.every((x, i) => x === b[i]);
    for (const x of now) { const k = low(x.path); seen.add(k); let p = f.parts.get(k); if (!p) f.parts.set(k, (p = { inner: x.path, abs: f.home ? `${f.home}/${x.path}` : null, data: null })); if (!same(p.was, x.data)) { await this.#keep(p, base(x.path), x.data); p.was = x.data; } }
    for (const [k, p] of [...f.parts]) if (!seen.has(k)) { if (p.abs) await this.disk.remove(p.abs); f.parts.delete(k); }
    // The tree shows what is there now.
    const top = this.tree.find((t) => t.to === f.path && t.inner), lead = top ? top.path.slice(0, top.path.length - top.inner.length) : ''; this.tree = [...this.tree.filter((t) => t.to !== f.path), ...now.map((x) => ({ path: lead + x.path, size: x.data.length, to: f.path, inner: x.path }))].sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }));
  }
}
