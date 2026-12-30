// The control codes of the game's text as words: colours, pictures, pauses, new pages, the player's
// name. A message is written as "Grab the [star] [yellow]Power Star[normal]!" and turned back into
// the codes of its format. What is not known stays as [code …], byte for byte.
export const TEXT_COLORS = [ // the exact colours of the game's text
  ['white', '#ffffff'], ['red', '#dc8282'], ['green', '#50aa50'], ['blue', '#508cd2'], ['yellow', '#ebc800'], ['purple', '#b46ec8'], ['pink', '#ffbebe'], ['lightgreen', '#6ef346'], ['cyan', '#78ffff'], ['lightyellow', '#ffff50'], ['lightpink', '#fbbcfa'], ['grey', '#bebec8'],
];
/** Pictures of the game's picture font: number to name. A few differ in Galaxy 1 (13 is a bell, 31 a green star, 35 a red star, 52 a dark Luma). */
export const ICONS = { 0: 'a-button', 1: 'b-button', 2: 'c-button', 3: 'wii-remote', 4: 'nunchuk', 5: '1-button', 6: '2-button', 7: 'star', 8: 'launch-star', 9: 'sling-star', 10: 'pull-star', 11: 'star-bit', 12: 'coconut', 13: 'arrow', 14: 'star-bunny', 15: 'stick', 16: 'times', 17: 'coin', 18: 'mario', 19: 'd-pad', 20: 'blue-chip', 21: 'yellow-chip', 22: 'home', 23: 'minus', 24: 'plus', 25: 'z-button', 26: 'silver-star', 27: 'grand-star', 28: 'luigi', 29: 'pointer', 30: 'purple-coin', 31: 'green-comet', 32: 'crown', 33: 'aim', 35: 'bowser', 36: 'grab-hand', 37: 'pointing-hand', 38: 'open-hand', 39: 'rainbow-bit', 40: 'peach', 41: 'letter', 42: 'question', 49: 'one-up', 50: 'life-mushroom', 51: 'hungry-luma', 52: 'luma', 53: 'comet', 54: 'green-question', 55: 'clock', 56: 'baby-luma', 57: 'yoshi', 58: 'comet-medal', 59: 'silver-crown', 60: 'cloud-flower', 61: 'checkpoint', 62: 'star-shadow', 63: 'empty-ring', 64: 'comet-shadow', 65: 'hidden-star', 66: 'bronze-star', 67: 'blimp-fruit', 68: 'white-crown', 69: 'bronze-grand-star', 70: 'spring-top', 71: 'goomba', 72: 'coins', 73: 'd-pad-up', 74: 'd-pad-down', 75: 'co-star-luma', 76: 'toad', 77: 'bronze-comet' };
const ICON_NO = Object.fromEntries(Object.entries(ICONS).map(([n, w]) => [w, Number(n)])), COLOR_NO = Object.fromEntries(TEXT_COLORS.map(([w], i) => [w, i]));
const h2 = (n) => n.toString(16).padStart(2, '0'), h4 = (n) => n.toString(16).padStart(4, '0'), num = (h) => parseInt(h, 16);
const utf16 = (h) => { let s = ''; for (let i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(num(h.slice(i, i + 4))); return s; }, toUtf16 = (s) => [...s].map((c) => h4(c.charCodeAt(0))).join('');
const SIZES = ['small', 'medium', 'big'];

/** One code (the hex between braces) as { type, … } — type: color, icon, pause, page, centre, size, player, number, name, sound, code. */
export function readTag(hex, kind) {
  const h = hex.toLowerCase();
  if (h[0] === '/') return { type: 'code', hex: h };
  const two = kind === 'msbt', group = two ? num(h.slice(0, 4)) : num(h.slice(0, 2)), tag = two ? num(h.slice(4, 8)) : num(h.slice(2, 6)), data = two ? h.slice(12) : h.slice(6);
  const out = (t) => (writeTag(t, kind) === h ? t : { type: 'code', hex: h });
  if ((two && group === 0 && tag === 3) || (!two && group === 0xff && tag === 0)) { const v = two ? num(data) : num(data.slice(0, 2)); return out({ type: 'color', value: v === 0xffff ? -1 : v }); }
  if (group === 1) return out(tag === 0 ? { type: 'pause', frames: num(data) } : tag === 1 ? { type: 'page' } : tag === 3 ? { type: 'centre' } : { type: 'code', hex: h });
  if (group === 2) return out({ type: 'sound', name: utf16(two ? data.slice(4) : data) });
  if (group === 3) return out({ type: 'icon', value: two ? num(data) : tag });
  if (group === 4 && tag < 3) return out({ type: 'size', value: tag });
  if (group === 5 && tag === 0) return out({ type: 'player', variant: two ? 0 : num(data.slice(0, 2)) });
  if (group === 6) return out({ type: 'number', digits: tag, value: num(data.slice(8)) }); if (group === 7) return out({ type: 'name', variant: tag, value: num(data.slice(8)) });
  return { type: 'code', hex: h };
}
/** The hex of a code, without braces. */
export function writeTag(t, kind) {
  const two = kind === 'msbt', make = (group, tag, data = '') => (two ? h4(group) + h4(tag) + h4(data.length / 2) + data : h2(group) + h4(tag) + data);
  switch (t.type) {
    case 'color': return two ? make(0, 3, t.value < 0 ? 'ffff' : h4(t.value)) : make(0xff, 0, `${h2(Math.max(0, t.value))}00`);
    case 'pause': return make(1, 0, h4(t.frames)); case 'page': return make(1, 1); case 'centre': return make(1, 3);
    case 'sound': return make(2, 0, two ? h4(t.name.length * 2) + toUtf16(t.name) : toUtf16(t.name));
    // Galaxy 2 numbers the codes and the pictures apart: a few codes are missing between them.
    case 'icon': return two ? make(3, t.value >= 0x31 ? t.value - 5 : t.value, h4(t.value)) : make(3, t.value);
    case 'size': return make(4, t.value); case 'player': return two ? make(5, 0, '00cd') : make(5, 0, `${h2(t.variant || 0)}00`);
    case 'number': return make(6, t.digits, `00000000${(t.value >>> 0).toString(16).padStart(8, '0')}`); case 'name': return make(7, t.variant, `00000000${(t.value >>> 0).toString(16).padStart(8, '0')}`);
    default: return t.hex;
  }
}
/** A message as pieces: { text } or a code of readTag. */
export function pieces(text, kind) {
  const out = []; let at = 0;
  for (const m of text.matchAll(/\{(\/?[0-9a-f]+)\}/gi)) { if (m.index > at) out.push({ type: 'text', text: text.slice(at, m.index) }); out.push(readTag(m[1], kind)); at = m.index + m[0].length; }
  if (at < text.length) out.push({ type: 'text', text: text.slice(at) }); return out;
}
export function wordOf(t, kind) {
  switch (t.type) {
    case 'text': return t.text.replace(/\[/g, '[['); case 'color': return `[${t.value < 0 ? 'normal' : kind === 'bmg' && !t.value ? 'normal' : TEXT_COLORS[t.value]?.[0] || `color ${t.value}`}]`;
    case 'pause': return `[pause ${t.frames}]`; case 'page': return '[page]'; case 'centre': return '[centre]'; case 'sound': return `[sound ${t.name}]`; case 'icon': return `[${ICONS[t.value] || `icon ${t.value}`}]`;
    case 'size': return `[${SIZES[t.value]}]`; case 'player': return t.variant ? `[player ${t.variant}]` : '[player]'; case 'number': return `[number ${t.value}${t.digits ? ` ${t.digits}` : ''}]`; case 'name': return `[name ${t.value}${t.variant ? ` ${t.variant}` : ''}]`;
    default: return `[code ${t.hex}]`;
  }
}
function fromWord(word, kind) {
  const [w, a, b] = word.trim().split(/\s+/), k = w.toLowerCase(), n = Number(a), int = a !== undefined && Number.isInteger(n) && n >= 0;
  if (k === 'normal' || k === 'default') return { type: 'color', value: kind === 'msbt' ? -1 : 0 }; if (k in COLOR_NO && a === undefined) return { type: 'color', value: COLOR_NO[k] }; if (k === 'color' && int) return { type: 'color', value: n };
  if (k in ICON_NO && a === undefined) return { type: 'icon', value: ICON_NO[k] }; if (k === 'icon' && int) return { type: 'icon', value: n };
  if (k === 'pause' && int) return { type: 'pause', frames: Math.min(n, 65535) }; if (k === 'page' && a === undefined) return { type: 'page' }; if ((k === 'centre' || k === 'center') && a === undefined) return { type: 'centre' };
  if (SIZES.includes(k) && a === undefined) return { type: 'size', value: SIZES.indexOf(k) }; if (k === 'player') return { type: 'player', variant: int ? n : 0 }; if (k === 'sound' && a) return { type: 'sound', name: a };
  if (k === 'number' && int) return { type: 'number', value: n, digits: Number(b) || 0 }; if (k === 'name' && int) return { type: 'name', value: n, variant: Number(b) || 0 };
  if (k === 'code' && /^\/?([0-9a-f]{2})+$/i.test(a || '')) return { type: 'code', hex: a.toLowerCase() };
  return null;
}
/** Codes to words, for editing. */
export const toWords = (text, kind) => pieces(text, kind).map((p) => wordOf(p, kind)).join('');
/** Words back to codes. Brackets that are no known word stay as text. */
export const fromWords = (text, kind) => text.replace(/\[\[|\[([^\][\n]*)\]/g, (m, w) => { if (w === undefined) return '['; const t = fromWord(w, kind); return t ? `{${writeTag(t, kind)}}` : m; });
/** Text without codes; what the game fills in is written as a word. */
export const readable = (text, kind) => pieces(text, kind).map((p) => (p.type === 'text' ? p.text : p.type === 'icon' ? (ICONS[p.value] ? `(${ICONS[p.value].replace(/-/g, ' ')})` : '•') : p.type === 'player' ? 'Mario' : p.type === 'number' ? '0' : p.type === 'name' ? '…' : p.type === 'page' ? ' ' : '')).join('').replace(/\s+/g, ' ').trim();
/** The pages of a message, each a list of pieces; the line break after a new page belongs to it. */
export function pagesOf(text, kind) {
  const pages = [[]]; let fresh = false;
  for (const p of pieces(text, kind)) { if (p.type === 'page') { pages.push([]); fresh = true; continue; } if (fresh && p.type === 'text') { p.text = p.text.replace(/^\n/, ''); fresh = false; } pages.at(-1).push(p); }
  return pages;
}
