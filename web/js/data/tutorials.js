// The tutorials of the help center, one file for each kind of work.
//   { id, group, title, summary, game, go: [label, place], parts: [{ title, text, steps }], tips, problems: [[what, why]], next: [ids] }
// game: only for that game. go: where the work is done, opened by the button of the tutorial. A step is
// [what to do, why or what happens], a text alone, or { code } with lines to copy. In every text **…** is
// something written on the screen and `…` a key or a piece of code. What is only for one game: a step, a tip, a
// problem or the title of a part that begins with `@1 ` or `@2 `, and {1|…} or {2|…} inside a text.
import { START } from './tutorials/start.js';
import { LEVEL } from './tutorials/level.js';
import { LOOK } from './tutorials/look.js';
import { STORY } from './tutorials/story.js';
import { CODE } from './tutorials/code.js';
import { ENGINE } from './tutorials/engine.js';
import { SHARE } from './tutorials/share.js';

export const TUTORIALS = [...START, ...LEVEL, ...LOOK, ...STORY, ...CODE, ...ENGINE, ...SHARE];
const told = new Map(), first = (x) => (Array.isArray(x) ? x[0] : typeof x === 'string' ? x : x?.title) || '';
/** A tutorial as it is told for a game. */
function tell(t, game) {
  const n = game === 'smg1' ? '1' : '2', key = `${t.id}:${n}`; if (told.has(key)) return told.get(key);
  const walk = (x) => typeof x === 'string' ? x.replace(/^@[12] /, '').replace(/\{([12])\|([^{}]*)\}/g, (_, g, text) => (g === n ? text : '')) : Array.isArray(x) ? x.filter((y) => !/^@[12] /.test(first(y)) || first(y)[1] === n).map(walk) : x?.code ? x : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x;
  const out = walk(t); out.next = (t.next || []).filter((id) => { const o = TUTORIALS.find((y) => y.id === id); return !o?.game || o.game === (game || 'smg2'); }); told.set(key, out); return out;
}
/** Those of a game, or all of them without one. */
export const tutorialsFor = (game) => TUTORIALS.filter((t) => !t.game || !game || t.game === game).map((t) => tell(t, game));
export const tutorial = (id, game) => { const t = TUTORIALS.find((x) => x.id === id); return t ? tell(t, game) : null; };
/** The steps in a row, with the part they are in: for the panel that shows one at a time. Code goes with the step before it. */
export const stepsOf = (t) => t.parts.flatMap((p, part) => p.steps.reduce((l, s) => { if (s.code && l.length) l.at(-1).code = s; else l.push({ part, title: p.title || '', step: s }); return l; }, []));
const flat = (t) => (t.search ||= [t.title, t.summary, t.group, ...t.parts.flatMap((p) => [p.title || '', p.text || '', ...p.steps.flatMap((s) => (typeof s === 'string' ? [s] : Array.isArray(s) ? s : []))]), ...(t.tips || []), ...(t.problems || []).flat()].join('\n').replace(/\*\*|`/g, '').toLowerCase());
/** Those that have all the words, first the ones that have them in the title. */
export function findTutorials(list, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return list;
  const rank = (t) => words.reduce((n, w) => n + (t.title.toLowerCase().includes(w) ? 0 : t.summary.toLowerCase().includes(w) ? 1 : 2), 0);
  return list.filter((t) => words.every((w) => flat(t).includes(w))).map((t) => [rank(t), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
/** A text cut at its marks: [{ text, kind: '' | 'label' | 'key' }]. */
export function markup(text) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((s) => (s.startsWith('**') ? { text: s.slice(2, -2), kind: 'label' } : s.length > 1 && s[0] === '`' ? { text: s.slice(1, -1), kind: 'key' } : { text: s, kind: '' }));
}
/** Whether `…` is a key to press and not a piece of code. */
export const isKey = (s) => /^((Ctrl|Shift|Alt)\+)*([A-Z0-9]|F\d{1,2}|Esc|Enter|Tab|Space|Home|Delete|Del|Backspace|Ctrl|Shift|Alt|Arrow keys|Arrows|click|drag|double-click|wheel|[,./?+[\]-])$/.test(s);
