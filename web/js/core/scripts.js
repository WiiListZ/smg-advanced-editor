// The Lua scripts of a mod, for Galaxy 2 (web/js/lua). Most of them are map objects; one with mod { } is
// there in the whole game, and one that ends with "return" is only used by the others with require.
// They are kept as <mod>/scripts/<name>.lua, or in the folder of a pack (packs.js), and are undone and saved
// like everything else. A name is there once, whatever the pack: it is the name of the object in the levels.
import { compile, goodName, isModule } from '../lua/compile.js';
import { OWN } from '../data/own-objects.js';
import { goodPack, PACK_FILE, PackFile, packInfo, packText } from './packs.js';
import { spaced } from './names.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), byName = (a, b) => a.localeCompare(b, 'en', { numeric: true }), low = (s) => s.toLowerCase(), textOf = (d) => new TextDecoder().decode(d).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
/** "Lift.lua" → { name }, "My pack/Lift.lua" → { pack, name }, "My pack/pack.json" → { pack, info }, or null for anything else in the folder. */
function placeOf(path) { const m = /^(?:([^/.][^/]*)\/)?(?:([^/]+)\.lua|(pack\.json))$/i.exec(path); return !m || (m[3] && !m[1]) ? null : { pack: m[1] || '', name: m[2] || '', info: !!m[3] }; }
class ScriptFile {
  constructor(scripts, name, pack = '') { this.scripts = scripts; this.game = scripts.game; this.name = name; this.pack = pack; this.path = `scripts/${pack ? `${pack}/` : ''}${name}.lua`; this.text = null; this.dirty = false; }
  /** Not a file of the disc: Game.save() writes it here. */
  get outside() { return `${this.game.overlay.home}/${this.path}`; }
  get gone() { return this.text === null; }
  get label() { return this.name; }
  /** Its pack goes into the game, or it is in none. */
  get on() { return this.scripts.isOn(this.pack); }
  snapshot() { return this.text; }
  restore(s) { this.text = s; }
  touch() { this.dirty = true; this.game.touched.add(this); this.scripts.changed(); }
  build() { return new TextEncoder().encode(this.text); }
  /** It ends with "return": the others can use it with require. */
  get gives() { if (this.given?.text !== this.text) this.given = { text: this.text, yes: isModule(this.text || '') }; return this.given.yes; }
  /** The checked script and its bytecode; done again only when the text changed, or the scripts it can require. */
  get result() { const modules = this.scripts.modulesFor(this), key = modules.join(), c = this.compiled; if (c?.name !== this.name || c.text !== this.text || (c.key !== key && /\brequire\b/.test(this.text))) this.compiled = { name: this.name, text: this.text, key, out: compile(this.name, this.text, { modules: modules.filter((m) => m !== this.name) }) }; const out = this.compiled.out; if (out.tree) this.was = { kind: out.info.mod ? 'mod' : out.info.module ? 'module' : 'object', objects: out.kamek.objects }; return out; }
  /** "object" is placed in levels, "mod" is there in the whole game, "module" is used by other scripts. While the text cannot be read it stays what it was. */
  get kind() { this.result; return this.was?.kind || (/^[ \t]*mod[ \t]*[{(]/m.test(this.text) ? 'mod' : 'object'); }
  /** Names of the objects it makes with cpp.object. */
  get objects() { this.result; return this.was?.objects || []; }
  get notes() { const m = /^\s*((?:--(?!\[\[)[^\n]*\n)+)/.exec(this.text || ''); return m ? m[1].split('\n').map((l) => l.replace(/^\s*--+\s?/, '')).join(' ').trim() : ''; }
}

export class Scripts {
  constructor(game) { this.game = game; this.map = new Map(); this.folders = new Map(); this.version = 0; this.pending = null; }
  static async open(game) {
    const s = new Scripts(game), home = game.overlay?.home; OWN.clear(); if (!home || game.id !== 'smg2') return s;
    for (const f of await game.disk.list(`${home}/scripts`, true).catch(() => [])) { if (f.dir || !placeOf(f.path)) continue; const d = await game.disk.read(`${home}/scripts/${f.path}`); if (d) s.#at(f.path).text = textOf(d); }
    s.changed(); await s.seen(); return s;
  }
  get list() { return [...this.map.values()].filter((f) => !f.gone).sort((a, b) => byName(a.name, b.name) || byName(a.pack, b.pack)); }
  /** Those that go into the game: not the ones of packs that are off, and of two with the same name only the first. */
  get active() { const seen = new Set(); return this.list.filter((f) => f.on && !seen.has(low(f.name)) && seen.add(low(f.name))); }
  /** The other script with the name of this one, when that one goes into the game and this one cannot. */
  doubleOf(f) { return f.on ? this.active.find((x) => x !== f && low(x.name) === low(f.name)) || null : null; }
  get modules() { return this.active.filter((f) => f.gives).map((f) => f.name); }
  /** What a script can require: the others of the game, and of its own pack also when that is off. */
  modulesFor(file) { const all = this.modules; return file.on || !file.pack ? all : [...new Set([...all, ...this.list.filter((f) => f.pack === file.pack && f.gives).map((f) => f.name)])]; }

  // ---- Packs
  isOn(pack) { const d = pack && this.folders.get(pack); return !d || d.gone || d.info.on; }
  /** { name, info, on, scripts } of each pack. */
  get packs() { const names = new Set(); for (const d of this.folders.values()) if (!d.gone) names.add(d.name); for (const f of this.map.values()) if (!f.gone && f.pack) names.add(f.pack); return [...names].sort(byName).map((n) => this.#pack(n)); }
  pack(name) { return this.packs.find((p) => p.name === name) || null; }
  #pack(name) { const d = this.folders.get(name), info = d && !d.gone ? d.info : packInfo(''); return { name, info, on: info.on, scripts: this.list.filter((f) => f.pack === name) }; }
  #folder(name) { let d = this.folders.get(name); if (!d) this.folders.set(name, d = new PackFile(this, name)); return d; }
  /** Why a pack cannot have this name, or "". */
  packProblem(name, but = '') { return !name ? 'It needs a name.' : !goodPack(name) ? 'Use letters, digits, spaces, _ and -, starting with a letter or a digit: at most 40.' : this.packs.some((p) => p.name !== but && low(p.name) === low(name)) ? 'There is already a pack with this name.' : ''; }
  /** A new pack, with scripts that are here already if some are given. */
  makePack(name, info = {}, files = []) { const d = this.#folder(name), to = files.map((f) => this.#slot(f.name, name)); this.game.edit(`New pack ${name}`, [d, ...files, ...to], () => { d.text = packText('', info); this.#carry(files, to); }); }
  setPack(name, patch, label = `Pack ${name}`, merge) { const d = this.#folder(name); this.game.edit(label, [d], () => { d.text = packText(d.text, patch); }, merge); }
  turn(name, on) { if (this.isOn(name) !== on) this.setPack(name, { on }, `Turn the pack ${name} ${on ? 'on' : 'off'}`); }
  /** pack: "" for none. */
  move(files, pack) { files = files.filter((f) => !f.gone && f.pack !== pack); if (!files.length) return []; const to = files.map((f) => this.#slot(f.name, pack)); this.game.edit(`Move ${files.length === 1 ? files[0].name : `${files.length} scripts`} ${pack ? `to the pack ${pack}` : 'out of the pack'}`, [...files, ...to], () => this.#carry(files, to)); return to; }
  #carry(files, to) { files.forEach((f, i) => { if (to[i] === f) return; to[i].text = f.text; f.text = null; }); }
  renamePack(from, to) { const files = this.list.filter((f) => f.pack === from), slots = files.map((f) => this.#slot(f.name, to)), a = this.#folder(from), b = this.#folder(to); this.game.edit(`Rename the pack ${from}`, [a, b, ...files, ...slots], () => { b.text = packText(a.text, {}); a.text = null; this.#carry(files, slots); }); }
  /** keep: its scripts stay, in no pack. */
  removePack(name, keep) { const d = this.#folder(name), files = this.list.filter((f) => f.pack === name), to = keep ? files.map((f) => this.#slot(f.name, '')) : []; this.game.edit(`Delete the pack ${name}`, [d, ...files, ...to], () => { if (keep) this.#carry(files, to); else for (const f of files) f.text = null; d.text = null; }); }
  /** A pack that comes from outside, as one step to undo. rows: [{ as, text }], and what it had besides them goes. also: { targets, fn } for the files that come with it. */
  bringPack(name, info, rows, { gone = [], also = null } = {}) { return this.bringPacks([{ name, info, rows, gone }], { label: `Import the pack ${name}`, also })[0]; }
  /** Several at once. name: "" for scripts in no pack. info: what changes in the pack.json, or null. A row with a `file` gives that script a new text, wherever it is. */
  bringPacks(list, { label, also = null }) {
    const jobs = list.map(({ name, info, rows, gone = [] }) => { const files = rows.map((r) => r.file || this.#slot(r.as, name)); return { d: name && info ? this.#folder(name) : null, info, rows, files, left: gone.filter((f) => !files.includes(f)) }; });
    this.game.edit(label, [...new Set([...jobs.flatMap((j) => [j.d, ...j.files, ...j.left]).filter(Boolean), ...(also?.targets || [])])], () => {
      for (const { d, info, rows, files, left } of jobs) { if (d) { const { on, ...rest } = info; d.text = packText(d.text, rest); } files.forEach((f, i) => { f.text = rows[i].text; }); for (const f of left) f.text = null; } also?.fn();
    }); return jobs.map((j) => j.files);
  }
  /** Names in the levels that belong to scripts with mistakes, which stay out of the build. */
  get broken() { return this.active.filter((f) => !f.result.program); }
  /** The script an object of the levels comes from. */
  of(name) { const makes = (f) => f.objects.includes(name); return this.get(name) || this.active.find(makes) || this.list.find(makes) || null; }
  /** By its name, those that go into the game first. A script itself is given back as long as it is there. */
  get(name) { if (name instanceof ScriptFile) return name.gone ? null : name; const f = this.map.get(name); if (f && !f.gone && f.on) return f; const all = this.list.filter((x) => x.name === name); return all.find((x) => x.on) || all[0] || null; }
  /** Writes the scripts now, without the rest of the mod: another program is about to open them. */
  async writeOut() { this.flush(); for (const f of [...this.map.values(), ...this.folders.values()].sort((a, b) => b.gone - a.gone)) if (f.dirty) { if (f.gone) await this.game.disk.remove(f.outside); else await this.game.disk.write(f.outside, f.build()); f.dirty = false; this.game.touched.delete(f); } await this.seen(); }
  /** Remembers how the files on the disk look, to notice when another program changes them. */
  async seen() { const home = this.game.overlay?.home; this.times = new Map((await this.game.disk.list(`${home}/scripts`, true).catch(() => [])).filter((x) => !x.dir && placeOf(x.path)).map((x) => [x.path, x.time])); return this.times; }
  /** The script or the pack.json a path inside the folder stands for. */
  #at(path) { const p = placeOf(path), there = p.pack && !this.folders.has(p.pack) && [...this.folders.keys(), ...[...this.map.values()].map((f) => f.pack)].find((n) => low(n) === low(p.pack)), pack = there || p.pack; return p.info ? this.#folder(pack) : this.#slot(p.name, pack); }
  /** Takes over what another program changed. Scripts with changes of their own that are not saved are left alone and given back as `both`. */
  async catchUp() {
    const before = this.times, home = this.game.overlay?.home; if (!before || !home) return { changed: [], both: [] }; const now = await this.seen(), changed = [], both = [];
    for (const [path, time] of now) {
      if (before.get(path) === time) continue; const d = await this.game.disk.read(`${home}/scripts/${path}`); if (!d) continue; const text = textOf(d), f = this.#at(path); if (f.text === text) continue;
      if (f.dirty && !f.gone) { both.push({ name: f.label, file: f, text }); continue; } this.take(f, text); changed.push(f.label);
    }
    for (const path of before.keys()) { const f = this.#at(path); if (!now.has(path) && !f.gone && !f.dirty) { this.game.edit(`Delete script ${f.label}`, [f], () => { f.text = null; }); f.dirty = false; this.game.touched.delete(f); changed.push(f.label); } }
    return { changed, both };
  }
  /** What another program wrote, in the place of what is here. */
  take(f, text) { this.game.edit(`Script ${f.label} from outside`, [f], () => { f.text = text; }); f.dirty = false; this.game.touched.delete(f); }
  /** Text typed a moment ago that is not in the script yet. */
  flush() { const f = this.pending; this.pending = null; f?.(); }
  // A script that is wrong for the moment keeps showing the model it had.
  changed() {
    // Objects of a pack that is off keep how they look: a galaxy can have them all the same.
    const now = new Map(), live = new Set(this.active); for (const f of [...live, ...this.list.filter((x) => !live.has(x))]) { const off = live.has(f) ? {} : { off: f.pack || true }; for (const n of f.objects) if (!now.has(n)) now.set(n, { model: null, title: spaced(n), notes: f.notes || `Made by the script ${f.name}.`, args: [], script: f.name, ...off }); if (f.kind !== 'object' || (off.off && now.has(f.name))) continue; const { info, errors } = f.result, was = OWN.get(f.name); now.set(f.name, { model: errors.length && was && !info?.options.model ? was.model : info?.options.model || null, title: spaced(f.name), notes: f.notes, args: errors.length && was ? was.args : info?.args || [], ...off }); }
    if (same([...now], [...OWN])) return; OWN.clear(); for (const [k, v] of now) OWN.set(k, v); this.version++;
  }
  /** Why a name cannot be used, or "". taken: names of the objects of the game. */
  problem(name, taken = null, but = '') { if (!name) return 'It needs a name.'; if (!goodName(name)) return 'Use letters, digits and _, starting with a letter: at least 2, at most 40.'; if (name !== but && [...this.map.values()].some((f) => !f.gone && f.name.toLowerCase() === name.toLowerCase() && f.name !== but)) return 'There is already a script with this name.'; if (taken?.(name)) return 'The game already has an object with this name.'; return ''; }
  /** The file of a script, made here or not yet: a new one goes into the pack. */
  file(name, pack = '') { return this.get(name) || this.#slot(name, pack); }
  #slot(name, pack) { const key = pack ? `${pack}/${name}` : name; let f = this.map.get(key); if (!f) { f = new ScriptFile(this, name, pack); this.map.set(key, f); } return f; }
  create(name, text, pack = '') { const f = this.file(name, pack); this.game.edit(`New script ${name}`, [f], () => { f.text = text; }); return f; }
  /** Several at once, [{ name, text }], as one step to undo: those that are there get the new text. */
  bring(list, pack = '') { const files = list.map((s) => this.file(s.name, pack)); if (files.length) this.game.edit(files.length === 1 ? `Import script ${list[0].name}` : `Import ${files.length} scripts`, files, () => files.forEach((f, i) => { f.text = list[i].text; })); return files; }
  write(name, text, merge) { const f = this.get(name); if (f && f.text !== text) this.game.edit(`Script ${f.name}`, [f], () => { f.text = text; }, merge); }
  remove(name) { const f = this.get(name); if (f) this.game.edit(`Delete script ${f.name}`, [f], () => { f.text = null; }); }
  /** also: tables whose rows use the old name. */
  rename(script, to, tables = []) { const f = this.get(script); if (!f) return null; const from = f.name, n = this.#slot(to, f.pack), asks = new RegExp(`(\\brequire\\s*\\(?\\s*)(["'])${from}\\2`, 'g'), others = this.list.filter((x) => x !== f && x.text.search(asks) >= 0); this.game.edit(`Rename script ${from}`, [f, n, ...others, ...tables], () => { n.text = f.text; f.text = null; for (const x of others) x.text = x.text.replace(asks, (all, a, q) => a + q + to + q); for (const t of tables) for (const r of t.rows) if (r.name === from) r.name = to; }); return n; }
}

/** Changes one entry of object { … } in the text of a script: value is a number, true, false or a text. */
export function setOption(text, key, value) {
  const v = typeof value === 'string' ? `"${value}"` : String(value), at = /(^|\n)[ \t]*object[ \t]*\{/.exec(text); if (!at) return `object {\n  ${key} = ${v},\n}\n${text}`;
  const from = at.index + at[0].length; let depth = 1, i = from; for (; i < text.length && depth; i++) { const c = text[i]; if (c === '"' || c === "'") { const e = text.indexOf(c, i + 1); if (e < 0) break; i = e; } else if (c === '-' && text[i + 1] === '-') { const e = text.indexOf('\n', i); if (e < 0) break; i = e; } else if (c === '{') depth++; else if (c === '}') depth--; }
  const body = text.slice(from, i - 1), m = new RegExp(`(^|[\\n,{ \\t])(${key}[ \\t]*=[ \\t]*)("[^"\\n]*"|'[^'\\n]*'|[^,\\n}]+)`).exec(body);
  if (m) { const s = from + m.index + m[1].length + m[2].length; return text.slice(0, s) + v + text.slice(s + m[3].length); }
  return /^\s*\n/.test(body) ? `${text.slice(0, from)}\n  ${key} = ${v},${text.slice(from)}` : `${text.slice(0, from)} ${key} = ${v},${body.trim() ? '' : ' '}${text.slice(from)}`;
}
