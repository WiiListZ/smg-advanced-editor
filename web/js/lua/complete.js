// What can be written where the caret is, for the code editor: names of the script language, words a
// function takes, animations of the model, functions and places of the game, and the script's own names.
import { EVENTS, EVENT_GIVES, GLOBALS, LIBS, MOD_EVENTS, OPTIONS, SELF, gameFunction, gameFunctionNames, signature, takes, VECTOR } from './api.js';
import { REGIONS, TYPES } from './kamek.js';

const KEYWORDS = ['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while'];
const LIB_DOC = {
  self: 'This object.', player: 'Mario, Luigi or Yoshi with them.', game: 'The level: coins, stars, lives.', switches: 'The switches of the level, by their number.', objects: 'The other objects: finding them, making new ones, sending messages.', world: 'The ground, the gravity, the areas.',
  camera: 'The camera.', cutscene: 'Cutscenes: everything stands still while the object does something.', screen: 'Fades, texts and counters.', music: 'The music.', sound: 'Sounds heard everywhere.', remote: 'Buttons, stick and shaking.',
  math: 'Numbers.', string: 'Texts.', table: 'Lists and tables.', coroutine: 'Functions that stop halfway and go on later.', utf8: 'Texts with accents and other letters.', os: 'The time.',
  args: 'The options of the object.', shared: 'A table all the scripts of the mod can read and change. It is emptied when a level begins.', kept: 'It lasts from one level to the next, until the game is turned off. It holds numbers, texts, true or false and vecs: up to 64 names.',
  MR: 'The functions of the game itself, by their own name.', kamek: 'Changes the code of the game, as Kamek does for C++.', cpp: 'The classes and the functions of the game, as C++ sees them.',
};
const entry = (lib, name, x) => ({ name, sign: signature(lib, name, x), doc: x.doc || '', method: !x.t, call: !x.t, takes: !x.t && takes(x.a).length > 0 });
const typed = (x) => ({ ...x, insert: x.name + (x.call ? '()' : ''), back: x.takes ? 1 : 0 });
/** The values an event receives, as they are written: "how, by". */
export const eventTakes = (name) => takes(EVENT_GIVES[name] || '').map((p) => p.name).join(', ');
const event = (name) => `${name}(${eventTakes(name)})`;
/** The functions of the game for MR., as the other lists have them. */
let ofGame = null; export const gameEntries = () => (ofGame ??= gameFunctionNames().filter((n) => !KEYWORDS.includes(n)).map((n) => { const f = gameFunction(n); return { ...entry('MR', n, f.x), forms: f.forms?.length || 1 }; }));
/** Functions a text has with ":". Its first value is the text itself. */
const TEXT = Object.entries(LIBS.string).filter(([, x]) => x.a?.startsWith('text:') || x.a?.startsWith('pattern:')).map(([n, x]) => { const rest = { ...x, a: x.a.split(', ').slice(1).join(', ') }; return { ...entry('', n, rest), sign: `text:${signature('', n, rest)}` }; });
const VEC = Object.entries(VECTOR).map(([n, x]) => entry('vector', n, x)), OBJECT = Object.entries(SELF).map(([n, x]) => ({ ...entry('self', n, x), sign: signature('self', n, x).replace(/^self/, 'object') }));
/** Whether a name holds an object as far as the text says: a value of an event, or something objects. gave. */
const isObject = (text, name) => /^\w+$/.test(name) && (new RegExp(`\\b${name}\\s*=\\s*objects\\.(?:find|make)\\b|\\bfor\\s+\\w+\\s*,\\s*${name}\\s+in\\s+ipairs\\(\\s*objects\\.(?:all|near)\\b`).test(text) || Object.entries(EVENT_GIVES).some(([n, spec]) => { const m = new RegExp(`function\\s+${n}\\s*\\(([^)]*)\\)`).exec(text), i = m ? m[1].split(',').map((s) => s.trim()).indexOf(name) : -1; return i >= 0 && takes(spec)[i]?.type === 'obj'; }));

/** → { from, list: [{ name, insert, back, sign, doc }] } or null. from: where the part already typed starts. back: characters left of the caret after inserting.
 *  modules: scripts for require · objects: names for objects.find and the others · symbols: names of Syati's list, in order. */
export function suggest(text, at, { args = [], animations = [], models = [], names = [], modules = [], objects = [], symbols = [] } = {}) {
  const line = text.slice(text.lastIndexOf('\n', at - 1) + 1, at), before = text.slice(0, at), ofMod = /(^|\n)[ \t]*mod[ \t]*\(?[ \t]*\{/.test(text), events = ofMod ? MOD_EVENTS : EVENTS;
  if (/^[^"']*--/.test(line)) return null;
  const pick = (part, list) => { const p = part.toLowerCase(), found = list.filter((x) => x.name.toLowerCase().startsWith(p) && x.name !== part).concat(p.length > 1 ? list.filter((x) => !x.name.toLowerCase().startsWith(p) && x.name.toLowerCase().includes(p)) : []); return found.length ? { from: at - part.length, list: found.slice(0, 120) } : null; };
  // ---- Inside a text
  const quotes = line.match(/"/g)?.length || 0;
  if (quotes % 2) {
    const start = line.lastIndexOf('"'), part = line.slice(start + 1), head = line.slice(0, start), call = /(?:(\w+)[.:])?(\w+)\(([^()]*)$/.exec(head), word = (name, doc = '') => ({ name, insert: name, back: 0, sign: name, doc });
    if (/\bmodel\s*=\s*$/.test(head)) return pick(part, models.map((m) => word(m))); if (/\banimation\s*=\s*$/.test(head)) return pick(part, animations.map((a) => word(a, 'Animation of the model.')));
    if (/\brequire\s*\(?\s*$/.test(head)) return pick(part, modules.map((m) => word(m, 'A script that gives something back.')));
    const inClass = /\bcpp\.class\b/.test(before) && /=\s*$/.test(head), lib = call?.[1], count = call ? (call[3].match(/,/g) || []).length : 0, p = call && (lib ? takes(LIBS[LIBS[lib] ? lib : 'self']?.[call[2]]?.a)[count] : takes(GLOBALS[call[2]]?.a)[count]);
    // A place of the game, or what a function takes: the types come after a bracket, a comma or an arrow.
    const place = p?.type === 'code' || inClass || (lib === 'cpp' && call[2] === 'class');
    if (place && !/[(,>]/.test(part)) { const last = /[\w<>,@$]*$/.exec(part)[0]; return last.length > 1 ? near(symbols, last, at) : null; }
    if (p?.name === 'takes' || place) { const last = /\w*$/.exec(part)[0]; return pick(last, [...TYPES, 'LiveActor*', 'JMapInfoIter*'].map((t) => word(t, 'A type of a value.'))); }
    if (!p) return null; if (p.words) return pick(part, p.words.map((w) => word(w))); if (p.name === 'animation') return pick(part, animations.map((a) => word(a, 'Animation of the model.')));
    if (lib === 'objects' && p.name === 'name') return pick(part, objects.map((o) => word(o, 'An object of this mod.'))); return null;
  }
  // ---- After self. player. …
  const m = /(?:([A-Za-z_][\w.]*|["')\]])([.:]))?([A-Za-z_]\w*)?$/.exec(line), part = m[3] || '', lib = m[1];
  if (lib === 'args') return pick(part, args.map((a) => ({ name: a.name, insert: a.name, back: 0, sign: `args.${a.name}`, doc: `An option of the object. Usual value: ${a.value}.` })));
  if (lib === 'MR' && m[2] === '.') { const p = part.toLowerCase(), all = gameEntries(); return pick(part, p ? all : all.slice(0, 60)); }
  // What the script itself gives to a table or an object: read from the rest of it.
  const own = lib ? [...new Set([...text.matchAll(new RegExp(`(?<![\\w.])${lib.replace(/[^\w.]/g, '\\$&').replace(/\./g, '\\.')}([.:])([A-Za-z_]\\w*)(\\s*\\()?`, 'g'))].filter((x) => x.index + x[0].length < at - part.length || x.index >= at).map((x) => x[2]))].map((n) => ({ name: n, insert: n, back: 0, sign: `${lib}.${n}`, doc: 'From this script.' })) : [];
  const plus = (list) => { const has = new Set(list.map((x) => x.name)); return pick(part, [...own.filter((x) => !has.has(x.name)), ...list]); };
  if (lib && LIBS[lib] && !(ofMod && lib === 'self')) {
    const all = Object.entries(LIBS[lib]).map(([n, x]) => entry(lib, n, x)).filter((x) => lib !== 'self' || m[2] === '.' || x.method).map((x) => ({ ...typed(x), colon: lib === 'self' && x.method && m[2] === '.' }));
    return ['self', 'shared', 'kept'].includes(lib) ? plus(all) : pick(part, all);
  }
  if (lib && isObject(text, lib)) return plus(OBJECT.filter((x) => m[2] === '.' || x.method).map((x) => ({ ...typed(x), colon: x.method && m[2] === '.' })));
  if (lib && m[2] === ':') return plus([...VEC, ...TEXT, ...(/["']/.test(lib) ? [] : OBJECT.filter((x) => x.method))].map(typed));
  if (lib) return /["']/.test(lib) ? null : plus([]);
  if (part.length < 2) return null;
  // ---- A new word
  const inOptions = /(^|\n)\s*object\s*\{[^}]*$/.test(before) && !/\bargs\s*=\s*\{[^}]*$/.test(before);
  if (inOptions) return pick(part, Object.entries(OPTIONS).map(([n, [, def, doc]]) => ({ name: n, insert: n === 'args' ? 'args = {  }' : typeof def === 'string' ? `${n} = ""` : `${n} = `, back: n === 'args' ? 2 : typeof def === 'string' ? 1 : 0, sign: n, doc })));
  if (/^\s*function\s+\w*$/.test(line) || /^on[A-Z]?\w*$/.test(part)) { const list = Object.entries(events).filter(([n]) => !new RegExp(`function\\s+${n}\\b`).test(text)), bare = !/function\s+\w*$/.test(line); return pick(part, list.map(([n, doc]) => ({ name: n, insert: bare ? `function ${event(n)}\n  \nend` : `${event(n)}\n  \nend`, back: 4, sign: `function ${event(n)}`, doc }))); }
  const mine = [...new Set([...before.matchAll(/\b(?:local\s+(?:function\s+)?|function\s+|for\s+)([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)/g)].flatMap((x) => x[1].split(/\s*,\s*/)).concat([...before.matchAll(/\bfunction\b[^(\n]*\(([^)]*)\)/g)].flatMap((x) => x[1].split(',').map((s) => s.trim()).filter((s) => /^[A-Za-z_]\w*$/.test(s)))))].filter((n) => !events[n]);
  return pick(part, [...mine.map((n) => ({ name: n, insert: n, back: 0, sign: n, doc: 'From this script.' })), ...Object.entries(GLOBALS).map(([n, x]) => ({ ...entry('', n, x), insert: `${n}()`, back: x.a ? 1 : 0 })), ...Object.keys(LIB_DOC).filter((n) => (n !== 'args' || args.length) && !(ofMod && n === 'self')).map((n) => ({ name: n, insert: n, back: 0, sign: n, doc: LIB_DOC[n] })), ...KEYWORDS.map((n) => ({ name: n, insert: n, back: 0, sign: n, doc: '' })), ...names.map((n) => ({ name: n, insert: n, back: 0, sign: n, doc: '' }))]);
}
/** Names of the game's code that begin with, or have in them, what is written. There are tens of thousands: it stops at the first ones. */
function near(symbols, part, at) {
  const p = part.toLowerCase(), first = [], then = []; for (const s of symbols) { const i = s.toLowerCase().indexOf(p); if (i < 0 || s === part) continue; if (i === 0) first.push(s); else if (then.length < 60) then.push(s); if (first.length >= 60) break; }
  const list = [...first, ...then].slice(0, 60); return list.length ? { from: at - part.length, list: list.map((s) => ({ name: s, insert: s, back: 0, sign: s, doc: '' })) } : null;
}
/** The names in one of Syati's lists of symbols. */
export const symbolNames = (text) => text.split('\n').map((l) => l.slice(0, l.lastIndexOf('=')).trim()).filter(Boolean);
export { LIB_DOC, REGIONS };
