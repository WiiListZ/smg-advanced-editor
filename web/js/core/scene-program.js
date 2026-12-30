// A small change to the game's program for cutscenes. As they are, both games only let some characters into one: those
// whose code says "I am in cutscene number so-and-so" (a Luma, a Toad…) and, of these, only a few may talk there. With
// this change everybody who has something to say takes part like them. The places are looked for by the shape of the
// code around them, so it does not matter which region the game is from; when anything looks different, nothing is offered.
import { ROOM, ROOMS, bl, linesOf, openProgram, placesOf, roomOf, withoutPlaces, words } from './program.js';
export { writeLines } from './program.js';

// MR::createTalkCtrl(actor, row, name, offset, matrix), and the one after it that is given the name of the message. The actor stays in r26, its row in
// the level in r27, what was made in r31; the call before the end reads the message: that is where the change goes in.
const TALK = words('9421ffe0 7c0802a6 90010024 39610020 * 7c7a1b78 7c9b2378 7cbc2b78 7cdd3378 7cfe3b78 * * 2c030000 7c7f1b78 41820018 7f44d378 7fa5eb78 7fc6f378 * 7c7f1b78 7fe3fb78 7f64db78 7f85e378 * 39610020 7fe3fb78 * 80010024 7c0803a6 38210020 4e800020'), READS = 23;
// Two functions of this shape: "find something, then give it what I got". One takes an actor into its cutscene, the other keeps what an actor says there.
const PASS = words('9421fff0 7c0802a6 90010014 93e1000c 7c9f2378 93c10008 7c7e1b78 * 7fc4f378 7fe5fb78 * 80010014 83e1000c 83c10008 7c0803a6 38210010 4e800020'), FIRST = 7, SECOND = 10;
// DemoDirector::registerDemoCast(actor, row): the beginning.
const JOIN = words('9421ffd0 7c0802a6 90010034 39610030 * 7cbf2b78 7c7d1b78 7c9e2378 7fe3fb78 * 2c030000 4082000c 38600000 48000078 3800ffff');
/** For the tests, which make a program of these shapes. */
export const SHAPES = { TALK, PASS, JOIN, ROOM };

// Keeps one more talk of a cutscene: a row of two addresses after a count, which has room for 8.
const keepsTalk = (p, at) => { const w = Array.from({ length: 8 }, (_, i) => p.word(at + i * 4)), count = w[0] & 0xffff; return w[0] >>> 26 === 32 && w[7] === 0x4e800020 && w.some((x) => x === (0x90830000 | (count - 0x40)) >>> 0) && w.some((x) => x === (0x90a30000 | (count - 0x3c)) >>> 0); };
const SAYS = 18; // instructions for one of the two

/** Where the change goes: { on, room, writes: [{ at, words }] }, on: it is there already; null when the program is not as expected. */
export function sceneChange(dol) {
  const p = openProgram(dol); if (!p) return null; const talks = p.find(TALK), join = p.find(JOIN); if (talks.length !== 2 || join.length !== 1) return null;
  const reads = talks.map((a) => p.called(a + READS * 4)), pass = p.find(PASS), keep = pass.find((a) => keepsTalk(p, p.called(a + SECOND * 4))); if (!keep || !reads[0] || !reads[1]) return null;
  if (reads[1] - reads[0] === SAYS * 4 && p.word(reads[0] + 16) === 0x7f43d378 && p.word(reads[0] + 20) === 0x7f64db78) return { on: true, room: reads[0], writes: [] };
  const finds = p.called(keep + FIRST * 4), add = p.called(keep + SECOND * 4), takes = pass.filter((a) => p.called(a + SECOND * 4) === join[0]), room = roomOf(p); if (!room || takes.length !== 1 || !finds) return null;
  const code = [], here = () => room + code.length * 4, call = (to) => code.push(bl(here(), to)), put = (...list) => code.push(...list), writes = [];
  // Reads the message, as before. Then the actor goes into the cutscene it is linked to; if that one is there, what it says is kept in it.
  for (const [i, read] of reads.entries()) {
    writes.push({ at: talks[i] + READS * 4, words: [bl(talks[i] + READS * 4, here())] });
    put(0x9421fff0, 0x7c0802a6, 0x90010014); call(read); put(0x7f43d378, 0x7f64db78); call(takes[0]); put(0x7f43d378); call(finds); put(0x2c030000, 0x41820010, 0x7f44d378, 0x7fe5fb78); call(add); put(0x80010014, 0x7c0803a6, 0x38210010, 0x4e800020);
  }
  // Those who go in by themselves do it after this: they are not taken in a second time.
  writes.push({ at: takes[0] + SECOND * 4, words: [bl(takes[0] + SECOND * 4, here())] });
  put(0x9421ffe0, 0x7c0802a6, 0x90010024, 0x90610008, 0x9081000c, 0x90a10010, 0x7c832378); call(finds); put(0x2c030000, 0x4182000c, 0x38600001, 0x48000014, 0x80610008, 0x8081000c, 0x80a10010); call(join[0]); put(0x80010024, 0x7c0803a6, 0x38210020, 0x4e800020);
  if (code.length * 4 > ROOMS.scene[1]) return null; writes.unshift({ at: room, words: code }); return { on: false, room, writes };
}
/** The change as memory patches (lines) of a Riivolution file. */
export function sceneLines(dol) { const c = sceneChange(dol), p = c && !c.on && openProgram(dol); return p ? linesOf(p, c.writes) : ''; }
/** Is the change among these memory patches? */
export const hasSceneLines = (patches, lines) => { const all = new Set(placesOf(patches).map((p) => p.at)), mine = placesOf(lines); return mine.length > 0 && mine.every((p) => all.has(p.at)); };
/** Memory patches without the change. */
export const withoutSceneLines = (patches, lines) => withoutPlaces(patches, placesOf(lines));
/** Where the change writes: [{ at, size }]. */
export const scenePlaces = placesOf;
