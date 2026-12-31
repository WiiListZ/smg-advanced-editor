// Scripts as files for other people: what a .lua or a .zip brings, what to do when a name is taken, and
// what has to go along with a script that uses others. A .zip can also have packs, and modules in C++.
import { unzipSync, zipSync } from 'fflate';
import { goodName } from '../lua/compile.js';
import { discPath, packInfo, packNameOf, packText, PACK_FILE } from './packs.js';

const ASKS = /(\brequire\s*\(?\s*)(["'])([^"'\n]+)\2/g, LUA = /\.lua$/i, ZIP = /\.zip$/i, HIDDEN = /(^|\/)(__MACOSX|\.[^./])/, last = (p) => p.replaceAll('\\', '/').split('/').pop(), low = (s) => s.toLowerCase(), alike = (a, b) => a.trimEnd() === b.trimEnd();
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
/** The names and the sizes of what is in a .zip, without reading any of it. */
export function namesInZip(data) { const out = []; unzipSync(data, { filter: (f) => { if (!f.name.endsWith('/')) out.push({ name: f.name.replaceAll('\\', '/'), size: f.originalSize }); return false; } }); return out; }
/** Folders with a file of this name in a list of paths, "" for the top, without those inside another one. */
const foldersWith = (names, file) => { const re = new RegExp(`(^|/)${file.replace('.', '\\.')}$`, 'i'), all = names.filter((n) => re.test(n)).map((n) => n.slice(0, -file.length)); return all.filter((d) => !all.some((o) => o !== d && d.startsWith(o))).sort(); };
/** The packs in a .zip: [{ name, info, scripts, files: [{ path, data }], left }]. files: what goes on the disc. */
function packsIn(zip, names, called) {
  return foldersWith(names, PACK_FILE).map((dir) => {
    const own = names.filter((n) => n.startsWith(dir)), inside = unzipSync(zip, { filter: (x) => { const n = x.name.replaceAll('\\', '/'); return own.includes(n) && ((LUA.test(n) && x.originalSize < 4e6) || low(n) === low(dir + PACK_FILE) || (!!discPath(n.slice(dir.length).replace(/^files\//i, '')) && /^files\//i.test(n.slice(dir.length)) && x.originalSize < 2e8)); } });
    const all = Object.entries(inside).map(([n, data]) => [n.replaceAll('\\', '/').slice(dir.length), data]), json = all.find(([n]) => low(n) === PACK_FILE)?.[1], text = json ? scriptText(json) || '' : '', { raw, ...info } = packInfo(text), r = gather(all.filter(([n]) => LUA.test(n) && !/^files\//i.test(n)));
    return { name: packNameOf(raw.name || dir.split('/').at(-2) || called), info, scripts: r.scripts, left: r.left, files: all.flatMap(([n, data]) => (/^files\//i.test(n) ? [{ path: discPath(n.slice(6)), data }] : [])) };
  });
}
const CODE = /\.(cpp|cxx|c|h|hpp|inc|inl|json|s|txt)$/i, NOT_REST = /^(\..*|source|include|codegen|codebuild|codebuildexport|symbols|build|docs?|images?|screenshots?)$/i;
/** Bytes as text without losing any: what the server gives of the files of a module. */
const latin = (data) => { let s = ''; for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192)); return s; };
/** The modules of Syati in a .zip, as the server lists those of a folder. extra: [{ path, data }] what goes on the disc. */
function modulesIn(zip, names, called) {
  return foldersWith(names, 'ModuleInfo.json').map((dir) => {
    const own = names.filter((n) => n.startsWith(dir)), disc = (n) => discPath(n.slice(dir.length).replace(/^disc\//i, '')), inside = Object.entries(unzipSync(zip, { filter: (x) => { const n = x.name.replaceAll('\\', '/'); return own.includes(n) && x.originalSize < 2e8 && (CODE.test(n) || !!disc(n)); } })).map(([n, data]) => [n.replaceAll('\\', '/'), data]);
    const folder = dir.split('/').at(-2) || called; return { folder, path: folder, files: Object.fromEntries(inside.filter(([n]) => CODE.test(n)).map(([n, data]) => [n.slice(dir.length), latin(data)])), rest: [...new Set(own.map((n) => n.slice(dir.length).split('/')).filter((p) => p.length > 1 && !NOT_REST.test(p[0])).map((p) => p[0]))], extra: inside.flatMap(([n, data]) => { const path = disc(n); return path ? [{ path, data }] : []; }) };
  });
}
/** Scripts from paths and their bytes, each with a name of its own: { scripts, left }. */
function gather(files) {
  const scripts = [], left = []; for (const [path, data] of files) {
    const text = scriptText(data), from = last(path); if (text === null) { left.push({ from, why: 'It is compiled Lua. Only the source, the text somebody wrote, can be opened.' }); continue; }
    if (/^\s*---@meta\b/.test(text)) continue; // written by the editor for other programs
    let name = nameFromFile(path); for (let n = 2, was = name; scripts.some((s) => s.name.toLowerCase() === name.toLowerCase()); n++) name = `${was.slice(0, 37)}_${n}`; scripts.push({ name, text, from, was: last(path).replace(/\.[^.]*$/, '') });
  }
  const to = renamed(scripts.map((s) => ({ name: s.was, as: s.name, text: s.text }))); return { scripts: scripts.map(({ name, from }, i) => ({ name, text: to[i].text, from })), left };
}
/** What is in files, { name, data }: .lua as they are, .zip with all that is in them.
 *  → { scripts: [{ name, text, from }], packs, modules, left: [{ from, why }] }. modules: C++, for the converter. */
export function readScripts(files) {
  const loose = [], packs = [], modules = [], left = []; for (const f of files) {
    if (LUA.test(f.name)) { loose.push([f.name, f.data]); continue; } if (!ZIP.test(f.name)) { left.push({ from: last(f.name), why: 'It is not a .lua or .zip file.' }); continue; }
    try {
      const called = last(f.name).replace(ZIP, ''), names = namesInZip(f.data).map((x) => x.name).filter((n) => !HIDDEN.test(n)), dirs = foldersWith(names, PACK_FILE), cpp = foldersWith(names, 'ModuleInfo.json'); packs.push(...packsIn(f.data, names, called)); modules.push(...modulesIn(f.data, names, called));
      const inside = unzipSync(f.data, { filter: (x) => { const n = x.name.replaceAll('\\', '/'); return LUA.test(n) && !HIDDEN.test(n) && x.originalSize < 4e6 && ![...dirs, ...cpp].some((d) => n.startsWith(d)); } }), list = Object.keys(inside).sort();
      if (!list.length && !dirs.length && !cpp.length) left.push({ from: last(f.name), why: 'There is no .lua file in it.' }); for (const n of list) loose.push([n, inside[n]]);
    } catch { left.push({ from: last(f.name), why: 'This .zip cannot be read.' }); }
  }
  const r = gather(loose); return { scripts: r.scripts, packs, modules, left: [...r.left, ...left, ...packs.flatMap((p) => p.left)] };
}
/** The scripts a text uses with require. */
export const usesOf = (text) => [...new Set([...String(text).matchAll(ASKS)].map((m) => m[3]))];
/** The names together with those of all scripts they use, however far. all: Map(name → text). */
export function withNeeded(names, all) { const out = new Set(), todo = [...names]; while (todo.length) { const n = todo.pop(); if (out.has(n) || !all.has(n)) continue; out.add(n); todo.push(...usesOf(all.get(n))); } return [...out]; }
const bytes = (t) => new TextEncoder().encode(t.endsWith('\n') ? t : `${t}\n`);
/** A pack as one .zip: its pack.json, its scripts and what goes on the disc with them. */
export function zipOfPack({ name, info = {}, scripts, files = [] }) {
  const { version, author, description } = info, out = { [`${name}/${PACK_FILE}`]: bytes(packText('', { name, version, author, description, files: files.map((f) => f.path) })) }; for (const s of scripts) out[`${name}/${s.name}.lua`] = bytes(s.text);
  for (const f of files) out[`${name}/files/${f.path}`] = [f.data, { level: 1 }]; return { name: `${name}.zip`, data: zipSync(out, { level: 6 }) };
}
/** One file for scripts, { name, text }: the text itself for one, a .zip for several. */
export function packScripts(list) { return list.length === 1 ? { name: `${list[0].name}.lua`, data: bytes(list[0].text) } : { name: 'scripts.zip', data: zipSync(Object.fromEntries(list.map((s) => [`${s.name}.lua`, bytes(s.text)])), { level: 6 }) }; }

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
/**
 * How the scripts of a pack meet what is here. pack: the name it gets, which can be one that is here: then that one is brought up to date.
 * Each gets state "new", "same", "changed" (its own, with another text), "free" (the same script is here in no pack, and goes into it),
 * "there" (another pack has the very same one) or "taken" (somebody else has the name: it gets another one), and "as", its name here.
 * gone: scripts of the pack that is here which the new one does not have any more.
 */
export function meetPack(scripts, there, pack, taken = () => false) {
  const mine = there.list.filter((f) => f.pack === pack), others = there.list.filter((f) => f.pack !== pack), coming = new Set(scripts.map((s) => low(s.name))), used = new Set([...there.list.map((f) => low(f.name)), ...coming]), kept = new Set();
  const free = (name) => { for (let n = 2; ; n++) { const x = `${name.slice(0, 37)}${/\d$/.test(name) ? '_' : ''}${n}`; if (!used.has(low(x)) && !taken(x)) { used.add(low(x)); return x; } } };
  const rows = scripts.map((s) => {
    const own = mine.find((f) => low(f.name) === low(s.name)); if (own) { kept.add(own); return { ...s, as: own.name, state: 'changed', own }; }
    const other = others.find((f) => low(f.name) === low(s.name)); if (!other && !taken(s.name)) return { ...s, as: s.name, state: 'new' }; if (other && alike(other.text, s.text)) return { ...s, as: other.name, state: other.pack ? 'there' : 'free', other };
    // The last time it came in it already got another name.
    const before = mine.find((f) => !coming.has(low(f.name)) && !kept.has(f) && low(f.name).startsWith(low(s.name)) && /^_?\d+$/.test(f.name.slice(s.name.length))); if (before) { kept.add(before); return { ...s, as: before.name, state: 'changed', own: before }; } return { ...s, as: free(s.name), state: 'taken', other: other || null };
  });
  const texts = renamed(rows.map((r) => ({ name: r.name, as: r.as, text: r.text }))); rows.forEach((r, i) => { r.text = texts[i].text; if (r.own && alike(r.own.text, r.text)) r.state = 'same'; }); return { rows, gone: mine.filter((f) => !kept.has(f)) };
}
