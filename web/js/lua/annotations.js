// The same names the editor knows, written for the Lua extension of VS Code and the other editors that
// use lua-language-server: they then suggest and explain them too.
import { EVENTS, EVENT_GIVES, GLOBALS, LIBS, MOD_EVENTS, OPTIONS, VECTOR, takes } from './api.js';
import { gameEntries, LIB_DOC } from './complete.js';
import { gameFunction } from './gamecalls.js';
const TYPE = { num: 'number', str: 'string', bool: 'boolean', vec: 'vector', any: 'any', tab: 'table', func: 'function', obj: 'script.object', thread: 'thread', code: 'string|number', spot: 'vector|script.object' }, note = (s) => (s ? `---${s}` : null);
/** What Lua's own files already explain. */
const LUA = new Set(['math', 'string', 'table', 'coroutine', 'utf8', 'os']), OWN = new Set(['wait', 'waitUntil', 'every', 'start', 'stop', 'vec', 'clamp', 'lerp']);
const typeOf = (p) => (p.words ? p.words.map((w) => `"${w}"`).join('|') : TYPE[p.type] || 'any'), name = (n) => (/^(end|repeat|function|local|in|for|do|if|not|and|or|then|goto)$/.test(n) ? `${n}_` : n);
const gives = (r) => (!r ? null : r === '...' ? '---@return any ...' : `---@return ${r.split(',').map((x) => `${TYPE[x.replace('?', '')] || 'any'}${x.endsWith('?') ? '?' : ''}`).join(', ')}`);
function fn(head, x) { const p = takes(x.a); return [note(x.doc), ...p.map((q) => (q.rest ? '---@param ... any' : `---@param ${name(q.name)}${q.def !== undefined ? '?' : ''} ${typeOf(q)}`)), gives(x.r), `function ${head}(${p.map((q) => (q.rest ? '...' : name(q.name))).join(', ')}) end`, ''].filter((l) => l !== null); }
const KIND = { str: 'string', num: 'number', bool: 'boolean', args: 'table<string, number|boolean>' };
export function annotations() {
  const out = ['---@meta', '-- Written by the editor so that other code editors know what scripts can use. Changes made here are lost.', '', '---@class vector', '---@field x number', '---@field y number', '---@field z number', '---@operator add(vector): vector', '---@operator sub(vector): vector', '---@operator mul(number): vector', '---@operator div(number): vector', '---@operator unm: vector', 'local vector = {}', ''];
  for (const [n, x] of Object.entries(VECTOR)) out.push(...fn(`vector:${n}`, x));
  out.push('---What the object is. It goes at the top of the script.', `---@param options { ${Object.entries(OPTIONS).map(([n, [t]]) => `${n}?: ${KIND[t]}`).join(', ')} }`, 'function object(options) end', '', '---Makes a script that is in no object and is there in the whole game: mod {}. It goes at the top of the script.', '---@param options table', 'function mod(options) end', '');
  for (const n of ['args', 'shared', 'kept']) out.push(`---${LIB_DOC[n]}`, '---@type table<string, any>', `${n} = {}`, '');
  for (const [lib, list] of Object.entries(LIBS)) {
    if (LUA.has(lib) || !Object.keys(list).length) continue; const self = lib === 'self';
    out.push(`---@class script.${self ? 'object' : lib}`); for (const [n, x] of Object.entries(list)) if (x.t) out.push(`---@field ${n} ${TYPE[x.t]} ${x.doc || ''}`); if (self) out.push('---@field [string] any'); out.push(`${lib} = {}`, '');
    for (const [n, x] of Object.entries(list)) if (!x.t) out.push(...fn(`${lib}${self ? ':' : '.'}${n}`, x));
  }
  for (const [n, x] of Object.entries(GLOBALS)) if (OWN.has(n)) out.push(...fn(n, x));
  for (const [n, doc] of [...Object.entries(EVENTS), ...Object.entries(MOD_EVENTS).filter(([n]) => !EVENTS[n])]) { const p = takes(EVENT_GIVES[n] || ''); out.push(note(doc), ...p.map((q) => `---@param ${q.name} ${typeOf(q)}`), `function ${n}(${p.map((q) => q.name).join(', ')}) end`, ''); }
  return `${out.join('\n')}\n`;
}
/** The functions of the game under MR., in a file of their own: there are many. */
export function gameAnnotations() { const out = ['---@meta', '-- The functions of the game, for MR.name(…). Written by the editor.', '', 'MR = {}', '']; for (const { name: n } of gameEntries()) out.push(...fn(`MR.${n}`, gameFunction(n).x).filter((l) => l !== note(gameFunction(n).x.doc) && l !== '')); return `${out.join('\n')}\n`; }
/** The files that go beside the scripts for other editors: { path: text }. */
export const forOtherEditors = () => ({
  '.editor/api.lua': annotations(), '.editor/game.lua': gameAnnotations(),
  '.luarc.json': `${JSON.stringify({ runtime: { version: 'Lua 5.4', path: ['?.lua'] }, workspace: { library: ['.editor'], checkThirdParty: false }, diagnostics: { globals: ['self', 'args', 'object', 'mod', 'shared', 'kept', 'MR', ...new Set([...Object.keys(EVENTS), ...Object.keys(MOD_EVENTS)])], disable: ['lowercase-global', 'duplicate-set-field'] } }, null, 2)}\n`,
  '.vscode/extensions.json': `${JSON.stringify({ recommendations: ['sumneko.lua'] }, null, 2)}\n`,
});
