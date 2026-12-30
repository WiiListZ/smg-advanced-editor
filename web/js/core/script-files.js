// Scripts as files for other people: what a .lua or a .zip brings, what to do when a name is taken, and
// what has to go along with a script that uses others.
import { unzipSync, zipSync } from 'fflate';
import { goodName } from '../lua/compile.js';

const ASKS = /(\brequire\s*\(?\s*)(["'])([^"'\n]+)\2/g, LUA = /\.lua$/i, ZIP = /\.zip$/i, last = (p) => p.replaceAll('\\', '/').split('/').pop();
export const isScriptFile = (name) => LUA.test(name) || ZIP.test(name);
/** The name a script gets from the name of its file: "my lift (2).lua" → my_lift_2. */
export function nameFromFile(path) {
  let n = last(path).replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40); if (!/^[A-Za-z]/.test(n)) n = `Script${n && `_${n}`}`.slice(0, 40); return goodName(n) ? n : `${n}Script`;
}
/** The text of a script file, or null when it is no source: a compiled one, or something else altogether. */
export function scriptText(data) {
  if (data[0] === 0x1b || data.subarray(0, 4096).includes(0)) return null; let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { text = new TextDecoder('windows-1252').decode(data); }
  return text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
}
/** The scripts in files, { name, data }: .lua as they are, .zip with all that is in them. → { scripts: [{ name, text, from }], left: [{ from, why }] } */
export function readScripts(files) {
  const scripts = [], left = [], take = (path, data) => {
    const text = scriptText(data), from = last(path); if (text === null) { left.push({ from, why: 'It is compiled Lua. Only the source, the text somebody wrote, can be opened.' }); return; }
    if (/^\s*---@meta\b/.test(text)) return; // written by the editor for other programs
    let name = nameFromFile(path); for (let n = 2, was = name; scripts.some((s) => s.name.toLowerCase() === name.toLowerCase()); n++) name = `${was.slice(0, 37)}_${n}`; scripts.push({ name, text, from, was: last(path).replace(/\.[^.]*$/, '') });
  };
  for (const f of files) {
    if (LUA.test(f.name)) { take(f.name, f.data); continue; } if (!ZIP.test(f.name)) { left.push({ from: last(f.name), why: 'It is not a .lua or .zip file.' }); continue; }
    let inside; try { inside = unzipSync(f.data, { filter: (x) => LUA.test(x.name) && !/(^|\/)(__MACOSX|\.[^./])/.test(x.name) && x.originalSize < 4e6 }); } catch { left.push({ from: last(f.name), why: 'This .zip cannot be read.' }); continue; }
    const names = Object.keys(inside).sort(); if (!names.length) left.push({ from: last(f.name), why: 'There is no .lua file in it.' }); for (const n of names) take(n, inside[n]);
  }
  const to = renamed(scripts.map((s) => ({ name: s.was, as: s.name, text: s.text }))); return { scripts: scripts.map(({ name, from }, i) => ({ name, text: to[i].text, from })), left };
}
/** The scripts a text uses with require. */
export const usesOf = (text) => [...new Set([...String(text).matchAll(ASKS)].map((m) => m[3]))];
/** The names together with those of all scripts they use, however far. all: Map(name → text). */
export function withNeeded(names, all) { const out = new Set(), todo = [...names]; while (todo.length) { const n = todo.pop(); if (out.has(n) || !all.has(n)) continue; out.add(n); todo.push(...usesOf(all.get(n))); } return [...out]; }
/** One file for scripts, { name, text }: the text itself for one, a .zip for several. */
export function packScripts(list) { const bytes = (t) => new TextEncoder().encode(t.endsWith('\n') ? t : `${t}\n`); return list.length === 1 ? { name: `${list[0].name}.lua`, data: bytes(list[0].text) } : { name: 'scripts.zip', data: zipSync(Object.fromEntries(list.map((s) => [`${s.name}.lua`, bytes(s.text)])), { level: 6 }) }; }

/**
 * How scripts that come in meet those that are there: each gets state "new", "same" (nothing to do),
 * "other" (one with this name says something else) or "taken" (an object of the game has the name).
 * free is a name nobody has.
 */
export function meet(scripts, there, taken = () => false) {
  const used = new Set([...there.list.map((f) => f.name.toLowerCase()), ...scripts.map((s) => s.name.toLowerCase())]), free = (name) => { for (let n = 2; ; n++) { const x = `${name.slice(0, 37)}${/\d$/.test(name) ? '_' : ''}${n}`; if (!used.has(x.toLowerCase()) && !taken(x)) { used.add(x.toLowerCase()); return x; } } };
  return scripts.map((s) => { const f = there.list.find((x) => x.name.toLowerCase() === s.name.toLowerCase()), state = !f ? (taken(s.name) ? 'taken' : 'new') : f.text.trimEnd() === s.text.trimEnd() ? 'same' : 'other'; return { ...s, state, there: f?.name || null, free: state === 'other' || state === 'taken' ? free(s.name) : null }; });
}
/** The texts to keep, when some of the scripts that came in together get another name: list is [{ name, as, text }]. */
export function renamed(list) { const to = new Map(list.filter((s) => s.as !== s.name).map((s) => [s.name, s.as])); return list.map((s) => ({ name: s.as, text: to.size ? s.text.replace(ASKS, (all, a, q, n) => (to.has(n) ? a + q + to.get(n) + q : all)) : s.text })); }
