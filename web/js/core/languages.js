// Languages that Galaxy 2 knows but that the disc of a region does not have. The program is the same in every
// region: it asks for the folder that belongs to the language of the console, and stops when it is not there.
// So a language is added by making its folder, with the words of another one until they are translated, or with
// those of another copy of the game.
import { parseRARC, buildRARC } from '../formats/rarc.js';
import { parseText, buildText, plainText } from '../formats/text.js';
import { toWords, fromWords } from '../formats/tags.js';
import { pickLanguage } from './names.js';
import { readMessages, textFiles } from './messages.js';

// The folder for each language of the console, in the console's own order.
const ANY = ['JpJapanese', 'UsEnglish', 'EuGerman', 'EuFrench', 'EuSpanish', 'EuItalian', 'EuDutch', 'CnSimpChinese', 'CnSimpChinese', 'KrKorean'];
const ROWS = { E: ANY.map((l) => l.replace(/^Eu(French|Spanish)/, 'Us$1')), P: ANY.map((l) => l.replace('UsEnglish', 'EuEnglish')) }, rowOf = (region) => ROWS[region] || ANY;
// What the disc of each region has.
const DISC = { E: ['UsEnglish', 'UsFrench', 'UsSpanish'], P: ['EuEnglish', 'EuFrench', 'EuGerman', 'EuItalian', 'EuSpanish', 'EuDutch'], J: ['JpJapanese'], K: ['KrKorean'], W: ['AsTradChinese'] };
/** The number of a language in the settings of the console, -1 when this version of the game never asks for it. */
export const consoleNumber = (region, lang) => rowOf(region).indexOf(lang);
/** Those written with the letters that the fonts of every disc have. */
const LATIN = /(English|German|French|Spanish|Italian|Dutch)$/;
/** The languages this game would ask for and does not have. all: also those whose letters only another copy has. */
export const missingLanguages = (game, have, all = false) => (game?.id === 'smg2' ? [...new Set(rowOf(game.region))].filter((l) => !have.some((h) => h.slice(2) === l.slice(2)) && (all || LATIN.test(l))) : []);

// Which number stands for each folder in the program of the American version, and where its row of them is.
const NUMBERS = { JpJapanese: 0x10, UsEnglish: 0x21, UsFrench: 0x23, UsSpanish: 0x24, EuGerman: 2, EuItalian: 5, EuDutch: 6, CnSimpChinese: 0x37, KrKorean: 0x49 }, hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');
// Two places read what the console shows when a disc cannot be read. It is inside the program, only in the languages of
// the disc: for any other the game would read from nowhere, and stop. There "the name of the language" becomes "UsEnglish".
const ERRORS = [['0x804B7EDC', '480053957C661B78'], ['0x804B935C', '48003F157C661B78']], IN_ENGLISH = '3CC0807038C6B67C';
/** The memory patches (lines) that make the game speak a language whatever the console is set to: American consoles do
 *  not have the others in their settings. '' when they are not known for this version. */
export function languagePatch(region, lang) { const n = region === 'E' && NUMBERS[lang]; return n ? [['0x8064CEEA', hex(n).repeat(10), ROWS.E.map((l) => hex(NUMBERS[l])).join('')], ...(DISC.E.includes(lang) ? [] : ERRORS.map(([at, old]) => [at, IN_ENGLISH, old]))].map(([at, value, old]) => `<memory offset="${at}" value="${value}" original="${old}" />`).join('\n') : ''; }

/** Whether a language was added: the disc of this region does not have it. */
export const isAdded = (game, lang) => game?.id === 'smg2' && !!lang && !!DISC[game.region] && !DISC[game.region].includes(lang);
/** The language that an added one is translated from: the English of the disc, or its first one. */
export const sourceLanguage = (game, have, lang) => pickLanguage(have.filter((l) => l !== lang && !isAdded(game, l)), '');
/** What Dolphin has to be started with to hear a language: { number } of the console's setting, or { patches }; null for
 *  nothing. It speaks English with an American disc whatever its settings say, and an added language needs its patches. */
export function toSpeak(game, lang) {
  if (!lang) return null; const patches = isAdded(game, lang) ? languagePatch(game.region, lang) : ''; if (patches) return { patches };
  const number = consoleNumber(game.region, lang); return number >= 0 && (isAdded(game, lang) || (game.region === 'E' && lang !== 'UsEnglish')) ? { number } : null;
}

/** Looks for languages in another copy of the game, or in a mod: Map(language → its folder). */
export async function languagesIn(disk, dir) {
  const out = new Map(), look = async (d, depth) => {
    const list = (await disk.list(d).catch(() => [])).filter((f) => f.dir);
    for (const f of list) if (/^(Us|Eu|Jp|Kr|As|Tw|Cn)[A-Z]\w+$/.test(f.path) && !out.has(f.path) && (await disk.list(`${d}/${f.path}/MessageData`).catch(() => [])).some((x) => /^SystemMessage\.arc$/i.test(x.path))) out.set(f.path, `${d}/${f.path}`);
    if (depth < 4 && !out.size) for (const f of list) if (!/^(sys|update|stagedata|objectdata|audiores|layoutdata|particledata)$/i.test(f.path)) await look(`${d}/${f.path}`, depth + 1);
  };
  await look(dir.replace(/\\/g, '/').replace(/\/+$/, ''), 0); return out;
}
/** Is there something to translate in it? */
export const hasWords = (text) => /\p{L}{2}/u.test(plainText(text));
const texts = (arc) => arc.files.filter((f) => /\.msbt$/i.test(f.path)), inside = (arc, path) => arc?.files.find((f) => f.path.toLowerCase() === path.toLowerCase());
/** Puts the words of `theirs` in place of those of `raw`, message by message. What was changed since `before` stays. */
function withWords(raw, theirs, before) {
  const arc = parseRARC(raw), other = parseRARC(theirs), old = before && parseRARC(before); let missing = 0;
  for (const f of texts(arc)) {
    const t = parseText(f.data), o = inside(other, f.path), words = new Map(o ? parseText(o.data).messages.map((m) => [m.name, m.text]) : []), b = inside(old, f.path), was = b && new Map(parseText(b.data).messages.map((m) => [m.name, m.text]));
    for (const m of t.messages) if (words.has(m.name) && (!was || was.get(m.name) === m.text)) m.text = words.get(m.name); else if (hasWords(m.text)) missing++;
    f.data = buildText(t);
  }
  return { data: buildRARC(arc), missing };
}
/** Makes the folder of a language from the one of `from`. other: its folder in another copy of the game, for its words,
 *  letters and pictures. Written straight to the disk. Returns { files, missing }: missing: texts left in `from`. */
export async function addLanguage(game, { lang, from, other = null, step = null }) {
  const base = `LocalizeData/${from}`, to = `LocalizeData/${lang}`, list = (await game.list(base, true)).filter((f) => !f.dir), files = []; let missing = 0;
  if (await game.exists(`${to}/MessageData/SystemMessage.arc`)) throw new Error('The game already has this language');
  if (!list.some((f) => /^MessageData\/SystemMessage\.arc$/i.test(f.path))) throw new Error('The texts to start from are not there');
  for (const [i, f] of list.entries()) {
    step?.(f.path, i / list.length); let data = await game.read(`${base}/${f.path}`); if (!data) continue;
    const theirs = other && (await game.disk.read(`${other}/${f.path}`));
    if (theirs) { if (/^MessageData\//i.test(f.path)) { const r = withWords(data, theirs, await game.readOriginal(`${base}/${f.path}`)); data = r.data; missing += r.missing; } else data = theirs; }
    else for (const t of /^MessageData\//i.test(f.path) ? texts(parseRARC(data)) : []) missing += parseText(t.data).messages.filter((m) => hasWords(m.text)).length;
    files.push([`${to}/${f.path}`, data]);
  }
  for (const [path, data] of files) await game.put(path, data); return { files: files.map(([path]) => path), missing };
}
/** Takes an added language away. Returns the files that are gone. */
export async function removeLanguage(game, lang) { const from = `localizedata/${lang.toLowerCase()}/`, files = [...game.modFiles].filter((p) => p.startsWith(from)); await game.removeOwn(files); return files; }

// ---- Texts in a spreadsheet -----------------------------------------------------------------------------
const cell = (s, by) => (/["\r\n]/.test(s) || s.includes(by) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** Every text of a language beside the one it is translated from: { File, Text, <from>, <to> }, with words in brackets
 *  for colours, pictures and pauses, as in the editor. */
export async function textsToCSV(game, lang, from, titles, by = ',') {
  const all = async (l) => { const out = new Map(); for (const f of await textFiles(game, l)) { const doc = await game.archive(f.path).catch(() => null), file = f.path.split('/').pop().replace(/\.arc$/i, ''); if (doc) for (const m of readMessages(doc)) out.set(`${file}\t${m.name}`, toWords(m.message.text, m.kind)); } return out; };
  const mine = await all(lang), theirs = from && from !== lang ? await all(from) : null, rows = [['File', 'Text', ...(theirs ? [titles[0]] : []), titles[1]]];
  for (const [key, text] of mine) rows.push([...key.split('\t'), ...(theirs ? [theirs.get(key) ?? ''] : []), text]);
  return `\ufeff${rows.map((r) => r.map((s) => cell(s, by)).join(by)).join('\r\n')}\r\n`;
}
/** Rows of a CSV, whether it is written with commas, semicolons or tabs. */
export function readCSV(text) {
  text = text.replace(/^\ufeff/, ''); const head = text.slice(0, text.search(/[\r\n]|$/)), by = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0], rows = [[]]; let s = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c !== '"') s += c; else if (text[i + 1] === '"') { s += '"'; i++; } else quoted = false; }
    else if (c === '"' && !s) quoted = true; else if (c === by) { rows.at(-1).push(s); s = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; rows.at(-1).push(s); s = ''; rows.push([]); } else s += c; }
  rows.at(-1).push(s); return rows.filter((r) => r.some((x) => x));
}
/** Words in brackets that the game does not know: they would be shown as they are. */
export const strangeWords = (text, kind) => [...text.matchAll(/\[\[|\[([^\][\n]*)\]/g)].filter((m) => m[1] !== undefined && fromWords(m[0], kind) === m[0]).map((m) => m[0]);
/** Puts the texts of a CSV in a language, in one undo step. title: name of its column. Returns { changed, unknown, strange }:
 *  names that the game does not have, and texts with words in brackets that mean nothing. */
export async function textsFromCSV(game, lang, csv, title) {
  const [head = [], ...rows] = readCSV(csv), names = head.map((h) => h.trim().toLowerCase()), file = names.indexOf('file'), text = names.indexOf('text'); if (file < 0 || text < 0 || names.length < 3) throw new Error('This is not a table of texts: the first line needs the columns File and Text, and one with the words');
  const column = names.indexOf(title.toLowerCase()) >= 0 ? names.indexOf(title.toLowerCase()) : -1; if (column < 0) throw new Error(`There is no column called ${title}: it says ${head.filter((_, i) => i !== file && i !== text).join(', ')}`);
  const by = new Map(), jobs = [], unknown = [], strange = []; for (const f of await textFiles(game, lang)) by.set(f.path.split('/').pop().replace(/\.arc$/i, '').toLowerCase(), f.path); const docs = new Map();
  for (const r of rows) {
    const path = by.get((r[file] || '').trim().toLowerCase()), name = (r[text] || '').trim(), words = (r[column] ?? '').replace(/\r\n?/g, '\n'); if (!name) continue;
    if (path && !docs.has(path)) { const doc = await game.archive(path).catch(() => null); docs.set(path, doc && { doc, at: new Map(readMessages(doc).map((m) => [m.name, m])) }); }
    const m = path && docs.get(path)?.at.get(name); if (!m) { unknown.push(name); continue; } const old = toWords(m.message.text, m.kind);
    if (words === old || (!words.trim() && old.trim())) continue; /* an empty cell: not translated yet */ if (strangeWords(words, m.kind).length > strangeWords(old, m.kind).length) strange.push(name);
    jobs.push({ table: docs.get(path).doc.text(m.inner), index: m.index, text: fromWords(words, m.kind) });
  }
  if (jobs.length) game.edit(`Texts in ${title}`, [...new Set(jobs.map((j) => j.table))], () => { for (const j of jobs) j.table.messages[j.index].text = j.text; });
  return { changed: jobs.length, unknown, strange };
}
