// What the program of Galaxy 1 knows about movies: a table of seven, each with its file, and another one with the
// moments at which the game shows its subtitles. A MovieStarter in a level plays one of them by its number.
// Movies of one's own: number 4 of the table has no file on the disc, and the settings anybody would choose. With the
// change here, any number from 101 up plays number 4 with the file of that number (MovieData/Movie0101.thp and so on);
// 10000 more, and A skips it.
import { ROOMS, address, bl, hex, jump, linesOf, openProgram, placesOf, roomOf, words } from './program.js';
import { sceneChange } from './scene-program.js';

export const FIRST_MOVIE = 101, LAST_MOVIE = 9999, SKIPS = 10000;
export const movieFile = (n) => `MovieData/Movie${String(n % SKIPS).padStart(4, '0')}.thp`;
/** The number of a movie file of one's own; 0 for others. */
export const movieNumber = (path) => { const n = Number(/^(?:MovieData\/)?Movie(\d{4})\.thp$/i.exec(path || '')?.[1] || 0); return n >= FIRST_MOVIE ? n : 0; };
/** The movies of the game, by their number in its table. */
export const GAME_MOVIES = ['PrologueA', 'PrologueB', 'FinalBattle', 'EpilogueA', null, 'EndingA', 'EndingB'];
export const LUIGI = { FinalBattle: 'FinalBattleLuigi', EpilogueA: 'EpilogueALuigi', EndingA: 'EndingALuigi' };

const SPARE = 4, INFO = 48, SUBS = 64, OLD_NAME = '/MovieData/EpilogueB.thp', NEW_NAME = '/MovieData/Movie0101.thp', LENGTH = 24;
// The maker of the seven movies: asks for the name of each one, and leaves out those without.
const MAKER = words('7c03e850 7c001670 7fc00194 7fc3f378 * 2c030000 7c7c1b78 4082000c 93fd0000'), ASKS = 4;
// The one that gives the movie of a number.
const GIVES = words('9421fff0 7c0802a6 90010014 93e1000c 7c7f1b78 * 38800078 * 8063000c 57e0103a 83e1000c 7c63002e 80010014 7c0803a6 38210010 4e800020');
// MoviePlayingSequence::trySkip: is it the last battle, was its galaxy seen before, is A pressed?
const SKIP = words('9421fff0 7c0802a6 90010014 93e1000c 7c7f1b78 * 2c030000 4082000c 38600000 48000074 807f0020 * * 80630000 * 2c030000 4082000c 38600000 48000050 * * * 2c030000 4082000c'), IS_LAST = 14, WAS_SEEN = 21;
// The end of a movie: starts the music its row names.
const ENDS = words('807d0020 8063000c 2c030000 4182000c 38800000 * 807d0020'), PLAYS = 5;
// MR::startCurrentStageBGM().
const MUSIC = words('9421fff0 7c0802a6 90010014 93e1000c * 7c7f1b78 * * 7c641b78 7fe5fb78 * * 80010014 83e1000c 7c0803a6 38210010 4e800020');
/** For the tests, which make a program of these shapes. */
export const SHAPES = { MAKER, GIVES, SKIP, ENDS, MUSIC };

const letters = (t) => Array.from({ length: t.length / 4 }, (_, i) => [...t.slice(i * 4, i * 4 + 4)].reduce((n, c) => (n << 8 | c.charCodeAt(0)) >>> 0, 0));
/** The two tables: { info, subtitles }, the addresses of their first rows. */
function tables(p) {
  const rows = p.texts('/MovieData/PrologueA.thp').flatMap((a) => p.holds(a)), is = (at, size) => p.text(p.word(at + size)) === '/MovieData/PrologueB.thp' && p.text(p.word(at + size * 2)) === '/MovieData/FinalBattle.thp', info = rows.filter((a) => is(a, INFO)), subtitles = rows.filter((a) => is(a, SUBS)); return info.length === 1 && subtitles.length === 1 ? { info: info[0], subtitles: subtitles[0] } : null;
}
/** Where the change for movies of one's own goes: { on, writes }, on: it is there already; null when the program is not as expected. */
export function movieChange(dol) {
  const p = openProgram(dol), t = p && tables(p); if (!t) return null; const row = t.info + SPARE * INFO, name = p.word(row), sub = p.word(t.subtitles + SPARE * SUBS); if (p.text(name) === NEW_NAME && p.word(row + 12) === name) return { on: true, writes: [] };
  if (p.text(name) !== OLD_NAME || p.text(sub) !== OLD_NAME || p.word(row + 4) || p.word(row + 8) || p.word(row + 12)) return null;
  const one = (shape) => { const l = p.find(shape); return l.length === 1 ? l[0] : 0; }, [maker, gives, skip, ends, music] = [MAKER, GIVES, SKIP, ENDS, MUSIC].map(one), room = roomOf(p) || sceneChange(dol)?.room || 0; if (!maker || !gives || !skip || !ends || !music || !room) return null;
  const asks = p.calls(gives).filter((a) => p.word(a - 4) === 0x90010014), names = p.called(maker + ASKS * 4), same = p.called(skip + IS_LAST * 4), seen = p.called(skip + WAS_SEEN * 4), plays = p.called(ends + PLAYS * 4); if (asks.length !== 2 || !names || !same || !seen || !plays) return null;
  // asks: MR::startMovie(number) and MR::isEndMovie(number), which go straight there; the third one counts through all seven.
  const from = room + ROOMS.movie[0], flag = from, code = [0], here = () => from + code.length * 4, put = (...l) => code.push(...l), writes = [], hook = (at) => writes.push({ at, words: [bl(at, here())] });
  // Number 4 has a name too, so it is made like the others. The function asked only uses r3 and r4.
  hook(maker + ASKS * 4); put(0x7ca802a6); put(bl(here(), names)); put(0x7ca803a6, 0x2c1e0000 | SPARE, 0x4c820020, ...address(3, name), 0x4e800020);
  // From 101 up: the last four digits go into the name of the file, the rest says whether A skips it.
  for (const at of asks) writes.push({ at, words: [bl(at, here())] });
  put(0x2c030000 | FIRST_MOVIE, 0x40800008); put(jump(here(), gives)); put(0x38000000, 0x2c030000 | SKIPS, 0x41800008, 0x38000001, ...address(6, flag), 0x90060000, ...address(6, name + 20), 0x38a0000a, 0x38000004, 0x7c0903a6);
  put(0x7c832bd6, 0x7ce429d6, 0x7ce71850, 0x38e70030, 0x9ce6ffff, 0x7c832378, 0x4200ffe8, 0x38600000 | SPARE); put(jump(here(), gives));
  // Is it one that A skips? For the others it is asked as before.
  hook(skip + IS_LAST * 4); put(...address(5, name), 0x7c032800, 0x41820008); put(jump(here(), same)); put(...address(3, flag), 0x80630000, 0x4e800020);
  hook(skip + WAS_SEEN * 4); put(0x80df0020, 0x80c60000, ...address(5, name), 0x7c062800, 0x41820008); put(jump(here(), seen)); put(0x38600001, 0x4e800020);
  // Afterwards the galaxy has its own music again.
  hook(ends + PLAYS * 4); put(...address(5, name), 0x7c032800, 0x41820008); put(jump(here(), plays)); put(jump(here(), music));
  if (code.length * 4 > ROOMS.movie[1]) return null; writes.unshift({ at: from, words: code }, ...[...new Set([name, sub])].map((at) => ({ at, words: letters(NEW_NAME) })), { at: row + 12, words: [name] }); return { on: false, writes };
}
export function movieLines(dol) { const c = movieChange(dol), p = c && !c.on && openProgram(dol); return p ? linesOf(p, c.writes) : ''; }

/** The subtitles the game itself shows: by the name of the movie, [{ message, from, length }] in frames of the movie. Null: not found. */
export function subtitlesOf(dol) {
  const p = openProgram(dol), t = p && tables(p); if (!t) return null; const out = {};
  GAME_MOVIES.forEach((n, i) => { if (n) out[n] = Array.from({ length: 5 }, (_, k) => { const at = t.subtitles + i * SUBS + 4 + k * 12; return { message: p.text(p.word(at)), from: p.word(at + 4) | 0, length: p.word(at + 8) | 0 }; }).filter((s) => s.message && s.from >= 0); }); return out;
}
/** Which of these messages the program can name: only those can be subtitles. */
export const knownMessages = (dol, names) => { const p = openProgram(dol); return p ? names.filter((n) => p.texts(n).length) : []; };
/** Where the subtitles of a movie stand in memory. */
export function subtitlePlaces(dol, movie) { const p = openProgram(dol), t = p && tables(p), i = GAME_MOVIES.indexOf(movie); return t && i >= 0 ? [{ at: t.subtitles + i * SUBS + 4, size: 60 }] : []; }
/** The lines that give a movie these subtitles; '' when they are the ones of the program. The messages have to be some it has. */
export function subtitleLines(dol, movie, list) {
  const p = openProgram(dol), [place] = subtitlePlaces(dol, movie); if (!place) return null; const rows = [];
  for (let k = 0; k < 5; k++) { const s = list[k]; if (!s) { rows.push(0, 0xffffffff, 0xffffffff); continue; } const text = p.texts(s.message)[0]; if (!text) return null; rows.push(text, Math.max(0, Math.round(s.from)) >>> 0, Math.max(1, Math.round(s.length)) >>> 0); }
  const w = { at: place.at, words: rows }; return rows.every((x, i) => x >>> 0 === p.word(place.at + i * 4)) ? '' : linesOf(p, [w]);
}
/** All places the editor may write into for movies. */
export const moviePlaces = (dol) => { const lines = movieLines(dol); return [...placesOf(lines), ...GAME_MOVIES.flatMap((n) => (n ? subtitlePlaces(dol, n) : []))]; };
export const hexOf = hex;
