// Movies of Galaxy 1: the change of the program that plays new ones, its subtitles, and the files.
import { expect, test } from "bun:test";
import { SHAPES, knownMessages, movieChange, movieFile, movieLines, movieNumber, subtitleLines, subtitlesOf } from "../web/js/core/movie-program.js";
import { ROOM, openProgram, writeLines } from "../web/js/core/program.js";
import { writeMP4 } from "../web/js/formats/mp4.js";
import { parseTHP, soundFrames, thpSound, thpSoundData, thpTitle, thpVideoData, writeTHP } from "../web/js/formats/thp.js";

const NOP = 0x60000000, BLR = 0x4e800020, NAMES = ["PrologueA", "PrologueB", "FinalBattle", "EpilogueA", "EpilogueB", "EndingA", "EndingB"];
/** A program with only what the change looks for: functions in one part, two tables and their texts in another. */
function program({ asks = 2 } = {}) {
  const at = new Map<string, number>(), code: number[] = [], base = 0x80004000, data = 0x80100000, later: [number, string][] = [], bytes: number[] = [];
  const put = (name: string, words: number[], calls: Record<number, string> = {}) => { const here = code.length; at.set(name, base + here * 4); code.push(...words.map((w) => (w === -1 ? NOP : w)), 0); for (const [i, to] of Object.entries(calls)) later.push([here + +i, to]); };
  for (const n of ["names", "same", "seen", "plays"]) put(n, [BLR]); put("gives", SHAPES.GIVES); put("maker", SHAPES.MAKER, { 4: "names" }); put("skip", SHAPES.SKIP, { 14: "same", 21: "seen" }); put("ends", SHAPES.ENDS, { 5: "plays" }); put("music", SHAPES.MUSIC);
  for (let i = 0; i < asks; i++) put(`ask${i}`, [0x9421fff0, 0x90010014, NOP, BLR], { 2: "gives" }); put("counts", [NOP, NOP, BLR], { 1: "gives" }); put("room", [...ROOM, ...Array(170).fill(NOP)]);
  for (const [i, to] of later) code[i] = (0x48000001 | ((at.get(to)! - (base + i * 4)) & 0x3fffffc)) >>> 0;
  const text = (t: string) => { const a = data + bytes.length; bytes.push(...[...t].map((c) => c.charCodeAt(0)), 0); while (bytes.length % 4) bytes.push(0); return a; }, word = (n: number) => bytes.push(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  text("before"); const infoNames = NAMES.map((n) => text(`/MovieData/${n}.thp`)), subNames = NAMES.map((n) => text(`/MovieData/${n}.thp`)), one = text("Demo_001"), two = text("Demo_002");
  at.set("info", data + bytes.length); NAMES.forEach((_, i) => { word(infoNames[i]); word(i === 4 ? 0 : one); for (let k = 2; k < 12; k++) word(0); });
  at.set("subs", data + bytes.length); NAMES.forEach((_, i) => { word(subNames[i]); for (let k = 0; k < 5; k++) { const has = i === 1 && k < 2; word(has ? [one, two][k] : 0); word(has ? 100 + k * 50 : 0xffffffff); word(has ? 30 : 0xffffffff); } });
  const out = new Uint8Array(0x100 + code.length * 4 + bytes.length), v = new DataView(out.buffer); v.setUint32(0, 0x100); v.setUint32(0x48, base); v.setUint32(0x90, code.length * 4); v.setUint32(28, 0x100 + code.length * 4); v.setUint32(0x48 + 28, data); v.setUint32(0x90 + 28, bytes.length); code.forEach((w, i) => v.setUint32(0x100 + i * 4, w >>> 0)); out.set(bytes, 0x100 + code.length * 4); return { dol: out, at };
}
test("the change for movies of one's own goes in, is recognised, and comes out again", () => {
  const { dol, at } = program(), lines = movieLines(dol); expect(movieChange(dol)!.on).toBe(false); const made = writeLines(dol, lines)!, p = openProgram(made)!; expect(movieChange(made)!.on).toBe(true); expect(movieLines(made)).toBe("");
  // Number 4 has the new file in both tables, and its name again as the music that tells it apart.
  const row = at.get("info")! + 4 * 48; expect(p.text(p.word(row))).toBe("/MovieData/Movie0101.thp"); expect(p.word(row + 12)).toBe(p.word(row)); expect(p.text(p.word(at.get("subs")! + 4 * 64))).toBe("/MovieData/Movie0101.thp");
  for (const n of ["ask0", "ask1"]) { const to = p.called(at.get(n)! + 8); expect(to).toBeGreaterThan(at.get("room")!); expect(to).toBeLessThan(at.get("room")! + 420); } expect(p.called(at.get("counts")! + 4)).toBe(at.get("gives")!); expect(writeLines(made, lines, true)).toEqual(dol);
});
test("a program that is not as expected gets no new movies", () => { expect(movieChange(program({ asks: 3 }).dol)).toBeNull(); expect(movieLines(program({ asks: 1 }).dol)).toBe(""); expect(movieChange(new Uint8Array(0x200))).toBeNull(); });
test("the subtitles of a movie are read, moved and put back", () => {
  const { dol } = program(), old = [{ message: "Demo_001", from: 100, length: 30 }, { message: "Demo_002", from: 150, length: 30 }]; expect((subtitlesOf(dol) as any).PrologueB).toEqual(old); expect((subtitlesOf(dol) as any).PrologueA).toEqual([]);
  const lines = subtitleLines(dol, "PrologueB", [{ message: "Demo_002", from: 12, length: 80 }])!, made = writeLines(dol, lines)!; expect((subtitlesOf(made) as any).PrologueB).toEqual([{ message: "Demo_002", from: 12, length: 80 }]); expect(subtitleLines(dol, "PrologueB", old)).toBe(""); expect(knownMessages(dol, ["Demo_002", "Nobody_knows"])).toEqual(["Demo_002"]); expect(subtitleLines(dol, "PrologueB", [{ message: "Nobody_knows", from: 0, length: 1 }])).toBeNull();
});
test("files and numbers of movies", () => { expect([movieFile(101), movieFile(10101), movieNumber("MovieData/Movie0123.thp"), movieNumber("MovieData/PrologueA.thp"), movieNumber("Movie0007.thp")]).toEqual(["MovieData/Movie0101.thp", "MovieData/Movie0101.thp", 123, 0, 0]); });

const wave = (n: number) => [0, 1].map((c) => Int16Array.from({ length: n }, (_, i) => Math.round(Math.sin(i / (20 + c * 15)) * 12000)));
test("a movie file is written, read again, and keeps its name", () => {
  const fps = 59.94, count = 90, pcm = wave(Math.round((count * 32000) / fps)), sound: any[] = []; for (const [, list] of soundFrames(pcm, 32000, count, fps) as any) sound.push(...list); expect(sound.length).toBe(count);
  const video = Array.from({ length: count }, (_, i) => new Uint8Array(500 + i * 7).fill(i + 1)), data = writeTHP({ width: 640, height: 448, fps, rate: 32000, title: "Città di stelle" }, video.map((v, i) => ({ video: v, sound: sound[i] }))), m = parseTHP(data);
  expect([m.frames.length, m.video.width, m.video.height, m.audio!.frequency, thpTitle(m)]).toEqual([count, 640, 448, 32000, "Città di stelle"]); for (const i of [0, 1, 44, 89]) expect([...thpVideoData(m, i).subarray(0, 500 + i * 7)]).toEqual([...video[i]]);
  const back = thpSound(m) as Int16Array[]; expect(Math.abs(back[0].length - pcm[0].length)).toBeLessThan(40); let noise = 0, power = 0; for (let i = 400; i < pcm[0].length - 400; i++) { noise += (back[1][i] - pcm[1][i]) ** 2; power += pcm[1][i] ** 2; } expect(10 * Math.log10(power / noise)).toBeGreaterThan(25);
  // Untouched frames are copied: their sound is the very same.
  const again: any[] = []; for (const [, list] of soundFrames(pcm, 32000, count, fps, (i: number) => (i < 60 ? thpSoundData(m, i) : null) as any) as any) again.push(...list); expect([...again[10].data]).toEqual([...thpSoundData(m, 10).data]);
  expect(thpTitle(parseTHP(writeTHP({ width: 640, height: 368, fps, rate: 32000 } as any, [{ video: video[0], sound: sound[0] }])))).toBe("");
});
test("the video for other players has its boxes in order", () => {
  const d = writeMP4({ width: 1280, height: 690, scale: 60000, config: new Uint8Array([1, 2, 3]), samples: [{ data: new Uint8Array(10).fill(7), length: 1001, key: true }, { data: new Uint8Array(5).fill(8), length: 1001, key: false }] } as any, { kind: "aac", rate: 48000, config: new Uint8Array([17, 144]), samples: [{ data: new Uint8Array(4).fill(9), length: 1024 }] } as any) as Uint8Array, v = new DataView(d.buffer, d.byteOffset), boxes: [string, number][] = [];
  for (let o = 0; o < d.length;) { const n = v.getUint32(o); expect(n).toBeGreaterThan(7); boxes.push([String.fromCharCode(...d.subarray(o + 4, o + 8)), n]); o += n; } expect(boxes[0][0]).toBe("ftyp"); expect(boxes.map((b) => b[0])).toContain("moov"); expect(boxes.find((b) => b[0] === "mdat")![1]).toBeGreaterThanOrEqual(8 + 19);
});
