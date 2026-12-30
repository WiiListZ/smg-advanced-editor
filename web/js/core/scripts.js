// The Lua scripts of a mod, for Galaxy 2 (web/js/lua). Most of them are map objects; one with mod { } is
// there in the whole game, and one that ends with "return" is only used by the others with require.
// They are kept as <mod>/scripts/<name>.lua and are undone and saved like everything else.
import { compile, goodName, isModule } from '../lua/compile.js';
import { OWN } from '../data/own-objects.js';
import { spaced } from './names.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class ScriptFile {
  constructor(scripts, name, text) { this.scripts = scripts; this.game = scripts.game; this.name = name; this.path = `scripts/${name}.lua`; this.text = text; this.dirty = false; }
  /** Not a file of the disc: Game.save() writes it here. */
  get outside() { return `${this.game.overlay.home}/${this.path}`; }
  get gone() { return this.text === null; }
  snapshot() { return this.text; }
  restore(s) { this.text = s; }
  touch() { this.dirty = true; this.game.touched.add(this); this.scripts.changed(); }
  build() { return new TextEncoder().encode(this.text); }
  /** It ends with "return": the others can use it with require. */
  get gives() { if (this.given?.text !== this.text) this.given = { text: this.text, yes: isModule(this.text || '') }; return this.given.yes; }
  /** The checked script and its bytecode; done again only when the text changed, or the scripts it can require. */
  get result() { const modules = this.scripts.modules, key = modules.join(), c = this.compiled; if (c?.name !== this.name || c.text !== this.text || (c.key !== key && /\brequire\b/.test(this.text))) this.compiled = { name: this.name, text: this.text, key, out: compile(this.name, this.text, { modules: modules.filter((m) => m !== this.name) }) }; const out = this.compiled.out; if (out.tree) this.was = { kind: out.info.mod ? 'mod' : out.info.module ? 'module' : 'object', objects: out.kamek.objects }; return out; }
  /** "object" is placed in levels, "mod" is there in the whole game, "module" is used by other scripts. While the text cannot be read it stays what it was. */
  get kind() { this.result; return this.was?.kind || (/^[ \t]*mod[ \t]*[{(]/m.test(this.text) ? 'mod' : 'object'); }
  /** Names of the objects it makes with cpp.object. */
  get objects() { this.result; return this.was?.objects || []; }
  get notes() { const m = /^\s*((?:--(?!\[\[)[^\n]*\n)+)/.exec(this.text || ''); return m ? m[1].split('\n').map((l) => l.replace(/^\s*--+\s?/, '')).join(' ').trim() : ''; }
}

export class Scripts {
  constructor(game) { this.game = game; this.map = new Map(); this.version = 0; this.pending = null; }
  static async open(game) {
    const s = new Scripts(game), home = game.overlay?.home; OWN.clear(); if (!home || game.id !== 'smg2') return s;
    for (const f of await game.disk.list(`${home}/scripts`).catch(() => [])) { const m = /^([^/]+)\.lua$/i.exec(f.path); if (f.dir || !m) continue; const d = await game.disk.read(`${home}/scripts/${f.path}`); if (d) s.map.set(m[1], new ScriptFile(s, m[1], new TextDecoder().decode(d).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'))); }
    s.changed(); await s.seen(); return s;
  }
  get list() { return [...this.map.values()].filter((f) => !f.gone).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })); }
  get modules() { return this.list.filter((f) => f.gives).map((f) => f.name); }
  /** Names in the levels that belong to scripts with mistakes, which stay out of the build. */
  get broken() { return this.list.filter((f) => !f.result.program); }
  /** The script an object of the levels comes from. */
  of(name) { return this.get(name) || this.list.find((f) => f.objects.includes(name)) || null; }
  get(name) { const f = this.map.get(name); return f && !f.gone ? f : null; }
  /** Writes the scripts now, without the rest of the mod: another program is about to open them. */
  async writeOut() { this.flush(); for (const f of this.map.values()) if (f.dirty) { if (f.gone) await this.game.disk.remove(f.outside); else await this.game.disk.write(f.outside, f.build()); f.dirty = false; this.game.touched.delete(f); } await this.seen(); }
  /** Remembers how the files on the disk look, to notice when another program changes them. */
  async seen() { const home = this.game.overlay?.home; this.times = new Map((await this.game.disk.list(`${home}/scripts`).catch(() => [])).filter((x) => !x.dir && /\.lua$/i.test(x.path)).map((x) => [x.path.slice(0, -4), x.time])); return this.times; }
  /** Takes over what another program changed. Scripts with changes of their own that are not saved are left alone and given back as `both`. */
  async catchUp() {
    const before = this.times, home = this.game.overlay?.home; if (!before || !home) return { changed: [], both: [] }; const now = await this.seen(), changed = [], both = [];
    for (const [name, time] of now) {
      if (before.get(name) === time) continue; const d = await this.game.disk.read(`${home}/scripts/${name}.lua`); if (!d) continue; const text = new TextDecoder().decode(d).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), f = this.#file(name); if (f.text === text) continue;
      if (f.dirty && !f.gone) { both.push({ name, text }); continue; } this.take(name, text); changed.push(name);
    }
    for (const name of before.keys()) { const f = this.get(name); if (!now.has(name) && f && !f.dirty) { this.game.edit(`Delete script ${name}`, [f], () => { f.text = null; }); f.dirty = false; this.game.touched.delete(f); changed.push(name); } }
    return { changed, both };
  }
  take(name, text) { const f = this.#file(name); this.game.edit(`Script ${name} from outside`, [f], () => { f.text = text; }); f.dirty = false; this.game.touched.delete(f); }
  /** Text typed a moment ago that is not in the script yet. */
  flush() { const f = this.pending; this.pending = null; f?.(); }
  // A script that is wrong for the moment keeps showing the model it had.
  changed() {
    const now = new Map(); for (const f of this.list) { for (const n of f.objects) if (!now.has(n)) now.set(n, { model: null, title: spaced(n), notes: f.notes || `Made by the script ${f.name}.`, args: [], script: f.name }); if (f.kind !== 'object') continue; const { info, errors } = f.result, was = OWN.get(f.name); now.set(f.name, { model: errors.length && was && !info?.options.model ? was.model : info?.options.model || null, title: spaced(f.name), notes: f.notes, args: errors.length && was ? was.args : info?.args || [] }); }
    if (same([...now], [...OWN])) return; OWN.clear(); for (const [k, v] of now) OWN.set(k, v); this.version++;
  }
  /** Why a name cannot be used, or "". taken: names of the objects of the game. */
  problem(name, taken = null, but = '') { if (!name) return 'It needs a name.'; if (!goodName(name)) return 'Use letters, digits and _, starting with a letter: at least 2, at most 40.'; if (name !== but && [...this.map.values()].some((f) => !f.gone && f.name.toLowerCase() === name.toLowerCase() && f.name !== but)) return 'There is already a script with this name.'; if (taken?.(name)) return 'The game already has an object with this name.'; return ''; }
  /** The file of a script, made here or not yet. */
  file(name) { return this.#file(name); }
  #file(name) { let f = this.map.get(name); if (!f) { f = new ScriptFile(this, name, null); this.map.set(name, f); } return f; }
  create(name, text) { const f = this.#file(name); this.game.edit(`New script ${name}`, [f], () => { f.text = text; }); return f; }
  /** Several at once, [{ name, text }], as one step to undo: those that are there get the new text. */
  bring(list) { const files = list.map((s) => this.#file(s.name)); if (files.length) this.game.edit(files.length === 1 ? `Import script ${list[0].name}` : `Import ${files.length} scripts`, files, () => files.forEach((f, i) => { f.text = list[i].text; })); return files; }
  write(name, text, merge) { const f = this.get(name); if (f && f.text !== text) this.game.edit(`Script ${name}`, [f], () => { f.text = text; }, merge); }
  remove(name) { const f = this.get(name); if (f) this.game.edit(`Delete script ${name}`, [f], () => { f.text = null; }); }
  /** also: tables whose rows use the old name. */
  rename(from, to, tables = []) { const f = this.get(from), n = this.#file(to); if (!f) return null; const asks = new RegExp(`(\\brequire\\s*\\(?\\s*)(["'])${from}\\2`, 'g'), others = this.list.filter((x) => x !== f && x.text.search(asks) >= 0); this.game.edit(`Rename script ${from}`, [f, n, ...others, ...tables], () => { n.text = f.text; f.text = null; for (const x of others) x.text = x.text.replace(asks, (all, a, q) => a + q + to + q); for (const t of tables) for (const r of t.rows) if (r.name === from) r.name = to; }); return n; }
}

/** Changes one entry of object { … } in the text of a script: value is a number, true, false or a text. */
export function setOption(text, key, value) {
  const v = typeof value === 'string' ? `"${value}"` : String(value), at = /(^|\n)[ \t]*object[ \t]*\{/.exec(text); if (!at) return `object {\n  ${key} = ${v},\n}\n${text}`;
  const from = at.index + at[0].length; let depth = 1, i = from; for (; i < text.length && depth; i++) { const c = text[i]; if (c === '"' || c === "'") { const e = text.indexOf(c, i + 1); if (e < 0) break; i = e; } else if (c === '-' && text[i + 1] === '-') { const e = text.indexOf('\n', i); if (e < 0) break; i = e; } else if (c === '{') depth++; else if (c === '}') depth--; }
  const body = text.slice(from, i - 1), m = new RegExp(`(^|[\\n,{ \\t])(${key}[ \\t]*=[ \\t]*)("[^"\\n]*"|'[^'\\n]*'|[^,\\n}]+)`).exec(body);
  if (m) { const s = from + m.index + m[1].length + m[2].length; return text.slice(0, s) + v + text.slice(s + m[3].length); }
  return /^\s*\n/.test(body) ? `${text.slice(0, from)}\n  ${key} = ${v},${text.slice(from)}` : `${text.slice(0, from)} ${key} = ${v},${body.trim() ? '' : ' '}${text.slice(from)}`;
}
