import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { addToGalaxy, changeIn, giveTo, inGalaxy, ownOf, readOwn, removeFromGalaxy, SCRIPT } from "../web/js/core/galaxy-arpeggios.js";
import { Scripts } from "../web/js/core/scripts.js";
import { Arpeggios, echoOf, fillPattern, insertStep, newNote, newRest, plainSong, reachOf, shiftNote, silence } from "../web/js/core/arpeggios.js";
import { nextMark, playEffect, renderEffect, voiceOf } from "../web/js/core/arpeggio-player.js";
import { bassFor, buildChords, chordName, Harmony, KINDS, makeChord, noteName, parseChords, PLAIN } from "../web/js/formats/chords.js";
import { buildMusicalEffects, instrumentOf, OP, parseMusicalEffects, partsOf, readNote, settingOf, stepsOf, withInstrument, withSetting, writeNote } from "../web/js/formats/musical-effect.js";
import { buildRARC } from "../web/js/formats/rarc.js";
import { disk, open } from "./disk.ts";

const SMG2 = process.env.SMG2_ROOT || "";
const first = { from: "chord", tones: [2], mix: false, key: 60, slot: 0, by: 0, unit: "chord", moves: false, random: false }, up = { ...first, from: "last", tones: [], by: 1, moves: true }, down = { ...up, by: -1 };
const part = (...steps: any[]) => [{ op: OP.instrument, args: [16] }, { op: OP.first, args: [60] }, ...steps, { op: OP.end, args: [] }];
const effect = (name: string, ...parts: any[][]) => ({ name, priority: 100, volume: 110, pan: 64, echo: 10, fade: 30, at: 0, code: [{ op: OP.start, args: [3] }, { op: OP.pace, args: [3] }, ...parts.map((p, i) => ({ op: OP.open, args: [i], part: p })), { op: OP.end, args: [] }] });
const plain = (e: any) => ({ ...e, at: 0 }), names = (e: any, options: any = plainSong()) => playEffect(e, options).notes.map((n) => noteName(n.key)).join(" ");

test("effects are read as they were written, and the same notes stand in the file once", () => {
  const list = [effect("ME_ONE", part(newNote(first, 115), newNote(up, 105), newRest(), newNote(down, 90))), effect("ME_TWO", part(newNote(first)), part(newRest(), newNote(first, 50)))], { bme, bmt } = buildMusicalEffects(list), back = parseMusicalEffects(bme, bmt);
  expect(back.map(plain)).toEqual(list.map(plain)); const again = buildMusicalEffects(back); expect(again.bme).toEqual(bme); expect(again.bmt).toEqual(bmt); expect(bme.length % 32).toBe(0);
});
test("every way to say a note is read back", () => {
  for (const n of [first, up, down, { ...up, by: 3, random: true }, { ...first, from: "fixed", tones: [], key: 71 }, { ...first, from: "remembered", tones: [], slot: 33, by: 1, moves: true }, { ...up, unit: "scale" }, { ...up, unit: "octave", by: -2 }]) expect(readNote(writeNote(n))).toEqual(n as any);
  expect(readNote([{ op: OP.fromAbove, args: [] }])).toBeNull();
});
test("the harmony: notes of the chord, steps and names", () => {
  const h = new Harmony(PLAIN.chord, PLAIN.scale), am7 = new Harmony([4, 9, 0, 4, 7, 0x7f, 0x7f, 0x7f], PLAIN.scale); expect([1, 2, 4, 8].map((m) => h.tone(m))).toEqual([0, 0, 4, 7]); expect(h.tone(0x20)).toBeNull(); expect(h.pick([0x20, 8])).toBe(7);
  expect(h.step(60, "chord", 1)).toBe(64); expect(h.step(60, "chord", -1)).toBe(55); expect(h.step(61, "chord", 1)).toBe(64); expect(h.step(60, "scale", 3)).toBe(65); expect(h.step(60, "octave", -1)).toBe(48);
  expect(chordName(PLAIN.chord)).toBe("C"); expect(chordName(am7.chord)).toBe("Am7/E"); expect(noteName(60)).toBe("C4");
});
test("an effect plays in time with the music and over its chord", () => {
  const e = effect("ME_ONE", part(newNote(first), newNote(up), newNote(up), newRest(), newNote(up), newNote(down))), s = plainSong(), r = playEffect(e, { ...s, at: 0.1 }); expect(names(e)).toBe("C4 E4 G4 C5 G4");
  const step = s.marks[3][1]; expect(r.notes[0].time).toBeCloseTo(step * 2); r.notes.slice(1, 3).forEach((n, i) => expect(n.time - r.notes[i].time).toBeCloseTo(step)); expect(r.notes[2].until).toBeCloseTo(r.rests[0].time); expect(r.notes[3].time - r.notes[2].time).toBeCloseTo(step * 2);
  // Another chord, other notes; and a note outside of its limits comes back in by octaves.
  const f = new Harmony([5, 5, 9, 0, 0x7f, 0x7f, 0x7f, 0x7f], PLAIN.scale); expect(names(e, { ...s, harmonyAt: () => f })).toBe("F4 A4 C5 F5 C5"); const low = { ...e, code: e.code.map((c: any) => (c.part ? { ...c, part: withSetting(c.part, OP.highest, [71]) } : c)) }; expect(names(low)).toBe("C4 E4 G4 C4 G3");
  expect(nextMark([[0, 1, 2]], 60, 0, 1, true)).toBe(1); expect(nextMark([[0, 1, 2]], 60, 0, 1, false)).toBe(2); expect(nextMark([[0, 1, 2]], 60, 0, 2.5, true)).toBeCloseTo(3);
});
test("an effect that remembers its note climbs each time it is heard", () => {
  const e = effect("ME_UP", [{ op: OP.instrument, args: [16] }, { op: OP.first, args: [72] }, { op: OP.remember, args: [33] }, newNote({ ...up, from: "remembered", slot: 33 }), { op: OP.end, args: [] }]), memory = new Map(); const heard = () => noteName(playEffect(e, { ...plainSong(), memory }).notes[0].key); expect([heard(), heard(), heard(), heard()]).toEqual(["E5", "G5", "C6", "E5"]);
});
test("a note moves or goes silent, and the others stay where they are", () => {
  const code = part(newNote(first), newNote(up), newNote(up), newNote(up)), at = stepsOf(code).map((s) => s.index), play = (c: any[]) => names(effect("ME_ONE", c)); expect(play(code)).toBe("C4 E4 G4 C5");
  expect(play(shiftNote(code, at[1], 2))).toBe("C4 C5 G4 C5"); expect(play(shiftNote(code, at[1], 1, true))).toBe("C4 G4 C5 E5"); expect(play(silence(code, at[1]))).toBe("C4 G4 C5"); expect(play(silence(code, at[0]))).toBe("E4 G4 C5"); expect(play(silence(shiftNote(code, at[0], 1), at[0]))).toBe("E4 G4 C5");
  const reach = reachOf(effect("ME_ONE", code), 0, at[2], false, { ...plainSong(), memory: new Map() }); expect(reach.find((r) => r.key === 72)?.by).toBe(1); expect(play(shiftNote(code, at[2], 1))).toBe("C4 E4 C5 C5");
  expect(play(insertStep(code, at[2], newNote(down)))).toBe("C4 E4 C4 E4 G4"); expect(play(fillPattern(code, "updown", 6))).toBe("C4 E4 G4 E4 C4 G3"); expect(stepsOf(echoOf(code, 2, 0.5)).map((s) => s.velocity)).toEqual([0, 0, 55, 55, 55, 55]);
});
test("settings and instruments of a part", () => {
  const code = part(newNote(first)); expect(instrumentOf(code)).toEqual({ bank: 0, program: 16 }); const other = withInstrument(code, 64, 10); expect(instrumentOf(other)).toEqual({ bank: 64, program: 10 }); expect(stepsOf(other).length).toBe(1);
  expect(settingOf(code, OP.first)).toEqual([60]); expect(settingOf(withSetting(code, OP.first, null), OP.first)).toBeNull(); expect(settingOf(withSetting(code, OP.release, [400]), OP.release)).toEqual([400]);
});
test("the sound of the notes: instrument, loudness and time", async () => {
  const wave = { key: 60 }, table = { banks: new Map([[0, { 16: Object.assign([{ low: 0, high: 127, waves: [[1, 1, 1, 1]] }], { release: 0.1 }) }]]), groups: new Map([[1, new Map([[1, wave]])]]) }, sounds = { table, sound: async () => ({ pcm: [new Int16Array(32000).fill(10000)], rate: 32000, loop: null }) };
  expect(voiceOf(table, 0, 16, 72)?.speed).toBeCloseTo(2); expect(voiceOf(table, 0, 17, 60)).toBeNull();
  const e = effect("ME_ONE", part(newRest(), newNote(first, 127))), r = playEffect(e, plainSong()), { pcm, rate } = await renderEffect(e, r, sounds as any); const at = (t: number) => pcm[0][Math.round(t * rate)]; expect(at(r.notes[0].time - 0.01)).toBe(0); expect(at(r.notes[0].time + 0.02)).toBeGreaterThan(4000); expect(at(r.notes[0].until + 0.05)).toBeLessThan(at(r.notes[0].until - 0.01)); expect(pcm[0].length).toBeCloseTo((r.end + 0.1) * rate, -1);
});
test("changes are steps that can be taken back, and the original comes from the disc", async () => {
  const list = [effect("ME_MAGIC_L", part(newNote(first), newNote(up))), effect("ME_MAGIC", part(newNote(first)))], b = buildMusicalEffects(list), game: any = await open(disk({ "AudioRes/Info/JaiMe.arc": buildRARC({ root: "me", files: [{ path: "defaultme.bme", data: b.bme }, { path: "metable.bmt", data: b.bmt }] } as any) }), "smg2"), a: any = await new Arpeggios(game, { songs: new Map() }).load();
  expect(a.effects.map((e: any) => e.name)).toEqual(["ME_MAGIC_L", "ME_MAGIC"]); expect((await a.changed()).size).toBe(0);
  a.setPart("ME_MAGIC_L", 0, (c: any[]) => [...c.slice(0, -1), newNote(up), ...c.slice(-1)], "New note"); expect(names(a.effect("ME_MAGIC_L"))).toBe("C4 E4 G4"); expect([...(await a.changed())]).toEqual(["ME_MAGIC_L"]); game.history.undo(); expect(names(a.effect("ME_MAGIC_L"))).toBe("C4 E4"); game.history.redo();
  const slot = a.addPart("ME_MAGIC_L", echoOf(partsOf(a.effect("ME_MAGIC_L"))[0].part, 1)); expect(slot).toBe(1); expect(partsOf(a.effect("ME_MAGIC_L")).length).toBe(2); a.removePart("ME_MAGIC_L", 0); expect(partsOf(a.effect("ME_MAGIC_L")).map((p: any) => p.args[0])).toEqual([1]);
  a.setPace("ME_MAGIC_L", 2); expect(a.paceOf(a.effect("ME_MAGIC_L"))).toBe(2); a.setPace("ME_MAGIC_L", 6); expect(a.paceOf(a.effect("ME_MAGIC_L"))).toBe(6); a.set("ME_MAGIC_L", { volume: 50 }, "Volume"); expect(a.effect("ME_MAGIC_L").volume).toBe(50);
  a.setPace("ME_MAGIC", 6); a.setNotes("ME_MAGIC", 0, (c: any[]) => c.map((x) => x), "Nothing"); expect(a.paceOf(a.effect("ME_MAGIC"))).toBe(6); a.setNotes("ME_MAGIC", 0, (c: any[]) => [...c.slice(0, -1), newNote(up), ...c.slice(-1)], "New note"); expect(a.paceOf(a.effect("ME_MAGIC"))).toBe(3);
  a.copy("ME_MAGIC", "ME_OWN_MINE"); expect(a.isOwn("ME_OWN_MINE")).toBe(true); a.remove("ME_OWN_MINE"); expect(a.effect("ME_OWN_MINE")).toBeNull(); await a.original("ME_MAGIC"); await a.original("ME_MAGIC_L"); expect(names(a.effect("ME_MAGIC_L"))).toBe("C4 E4"); expect((await a.changed()).size).toBe(0);
});
// A sequence with a beat, one chord and then another: tempo 120, 120 ticks a beat.
const sequence = () => { const wait = (n: number) => [0xf0, 0x80 | (n >> 7), n & 0x7f], beat = (chord: number[]) => [...chord, 0x18, 1, 100, 0x19, 1, 100, 0x81, 0x82, ...wait(60), 0x19, 1, 100, 0x82, ...wait(60)]; return Uint8Array.of(0xc1, 0, 0, 0, 9, ...wait(960), 0xff, 0xd8, 0x62, 0, 120, 0xe0, 0, 120, 0xe2, 0, ...beat([0xe3, 0]), ...beat([]), ...beat([0xe3, 1]), ...beat([]), ...beat([0xe3, 2]), 0xff); };
test("the chords of one music change without the others", async () => {
  const list = [effect("ME_MAGIC_L", part(newNote(first), newNote(up)))], b = buildMusicalEffects(list), cit = buildChords({ chords: [PLAIN.chord, makeChord(9, 9, [9, 0, 4])!, PLAIN.chord], scales: [PLAIN.scale] }), d = sequence();
  const game: any = await open(disk({ "AudioRes/Info/JaiMe.arc": buildRARC({ root: "me", files: [{ path: "defaultme.bme", data: b.bme }, { path: "metable.bmt", data: b.bmt }] } as any), "AudioRes/Info/JaiChord.arc": buildRARC({ root: "chord", files: [{ path: "one_midi.cit", data: cit }, { path: "two_midi.cit", data: cit }], keepSync: false } as any), "AudioRes/Seqs/JaiSeq.arc": buildRARC({ root: "seq", files: [{ path: "one_midi_cnv.szs", data: d }, { path: "two_midi_cnv.szs", data: d }] } as any) }), "smg2");
  const doc = await game.archive("AudioRes/Info/JaiChord.arc"), id = (p: string) => doc.files.find((f: any) => f.path === p).id, tracks = [{ id: "MBGM_ONE" }, { id: "MBGM_TWO" }, { id: "MBGM_NONE" }], a: any = await new Arpeggios(game, { songs: new Map([["BGM_ONE", { sequence: 0, chords: id("one_midi.cit") }], ["BGM_TWO", { sequence: 1, chords: id("two_midi.cit") }], ["BGM_NONE", { sequence: 0, chords: 0xffff }]]), list: () => tracks }).load();
  expect(a.hasChords("MBGM_ONE")).toBe(true); expect(a.hasChords("MBGM_NONE")).toBe(false); expect(a.harmonyOf("MBGM_NONE")).toBeNull(); const names = (t: string) => a.harmonyOf(t).moments.map((m: any) => chordName(m.chord)).join(" "), song = a.harmonyOf("MBGM_ONE"); expect(names("MBGM_ONE")).toBe("C Am C"); expect(song.tempo).toBe(120); expect(song.marks[0].length).toBe(5); expect(song.marks[3][1]).toBeCloseTo(0.25);
  // A note that falls together with a new chord still takes the old one.
  expect(song.harmonyAt(1).root).toBe(0); expect(song.harmonyAt(1.01).root).toBe(9); a.setChord("MBGM_ONE", 0, makeChord(7, 7, [7, 11, 2])); expect(names("MBGM_ONE")).toBe("G Am C"); expect(names("MBGM_TWO")).toBe("C Am C"); expect(await a.chordsChanged("MBGM_ONE")).toBe(true); expect(await a.chordsChanged("MBGM_TWO")).toBe(false);
  a.setChord("MBGM_TWO", 2, makeChord(5, 5, [5, 9, 0]), true); expect(names("MBGM_TWO")).toBe("F Am F"); game.history.undo(); expect(names("MBGM_TWO")).toBe("C Am C"); await a.originalChords("MBGM_ONE"); expect(names("MBGM_ONE")).toBe("C Am C"); expect(a.tracksLike("MBGM_ONE")).toEqual(["MBGM_ONE"]);
});
test("a chord is written from its notes", () => {
  for (const [name, notes] of KINDS) { const c = makeChord(2, 2, [2, ...notes.map((n) => n + 2)])!, h = new Harmony(c, PLAIN.scale); expect([name, h.tones]).toEqual([name, [...new Set([2, ...notes.map((n) => (n + 2) % 12)])].sort((x, y) => x - y)]); expect(h.root).toBe(2); }
  expect(chordName(makeChord(0, 9, [9, 0, 4, 7])!)).toBe("Am7/C"); expect(makeChord(0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8])).toBeNull(); expect(chordName(makeChord(10, 0, [0, 4, 7])!)).toBe("C/B♭"); expect(chordName(makeChord(7, 0, [0, 3, 6, 9])!)).toBe("Cdim7/G");
  // Another kind of chord: G in the bass of a C goes to F sharp, a bass that was not one of its notes stays.
  expect(bassFor(7, [0, 4, 7], [0, 3, 6, 9])).toBe(6); expect(bassFor(4, [0, 4, 7], [0, 3, 7])).toBe(3); expect(bassFor(10, [0, 4, 7], [0, 3, 7])).toBe(10); expect(bassFor(7, [0, 4, 7], [0, 3, 7])).toBe(7); expect(new Harmony(makeChord(0, 0, [0, 1, 2, 3, 6, 8, 9])!, PLAIN.scale).tones.length).toBe(7);
});
test("one galaxy has an arpeggio of its own, through a script", async () => {
  const list = [effect("ME_MAGIC_L", part(newNote(first))), effect("ME_MAGIC", part(newNote(first)))], b = buildMusicalEffects(list), game: any = await open(disk({ "AudioRes/Info/JaiMe.arc": buildRARC({ root: "me", files: [{ path: "defaultme.bme", data: b.bme }, { path: "metable.bmt", data: b.bmt }] } as any) }), "smg2"), a: any = await new Arpeggios(game, { songs: new Map() }).load(); game.scripts = await Scripts.open(game);
  const one = addToGalaxy(game, a, "SomeGalaxy", "ME_MAGIC_L"), two = addToGalaxy(game, a, "OtherGalaxy", "ME_MAGIC"); expect([one, two]).toEqual(["ME_OWN_SomeGalaxy_MAGIC_L", "ME_OWN_OtherGalaxy_MAGIC"]); expect(addToGalaxy(game, a, "SomeGalaxy", "ME_MAGIC_L")).toBe(one); expect(a.effects.length).toBe(4); expect(ownOf(one)).toEqual({ from: "ME_MAGIC_L", stage: "SomeGalaxy" }); expect(ownOf("ME_MAGIC")).toBeNull(); expect(inGalaxy(game, "OtherGalaxy", "ME_MAGIC")).toBe(two);
  // A change in one galaxy: its first one makes the copy, all in one step. Then the same notes for another galaxy, and for all.
  const steps = () => game.history.undoStack.length, was = steps(), more = (to: string) => a.setNotes(to, 0, (c: any[]) => [...c.slice(0, -1), newNote(up), ...c.slice(-1)], "New note", "drag"), has = (n: string) => partsOf(a.effect(n))[0].part.filter((c: any) => c.op === OP.note).length;
  changeIn(game, a, "ThirdGalaxy", "ME_MAGIC", more); const third = inGalaxy(game, "ThirdGalaxy", "ME_MAGIC")!; expect(steps()).toBe(was + 1); expect([has(third), has("ME_MAGIC")]).toEqual([2, 1]); changeIn(game, a, "ThirdGalaxy", "ME_MAGIC", more); expect(steps()).toBe(was + 1); expect(has(third)).toBe(3); game.history.undo(); expect(a.effect(third)).toBeNull(); expect(inGalaxy(game, "ThirdGalaxy", "ME_MAGIC")).toBeNull(); game.history.redo(); expect(has(third)).toBe(3);
  giveTo(game, a, third, "FourthGalaxy"); expect(has(inGalaxy(game, "FourthGalaxy", "ME_MAGIC")!)).toBe(3); giveTo(game, a, third, null); expect(has("ME_MAGIC")).toBe(3); expect(a.effect(third)).toBeNull(); expect(steps()).toBe(was + 3); expect(() => changeIn(game, a, "FifthGalaxy", "ME_MAGIC", () => { throw new Error("no"); })).toThrow(); expect(inGalaxy(game, "FifthGalaxy", "ME_MAGIC")).toBeNull(); expect(steps()).toBe(was + 3); for (let i = 0; i < 3; i++) game.history.undo(); expect(a.effects.length).toBe(4);
  const s = game.scripts.get(SCRIPT); expect(s.result.errors).toEqual([]); expect(s.kind).toBe("mod"); expect(readOwn(s.text).length).toBe(2); removeFromGalaxy(game, a, one); expect(readOwn(game.scripts.get(SCRIPT).text).map((x) => x.to)).toEqual([two]); removeFromGalaxy(game, a, two); expect(game.scripts.get(SCRIPT)).toBeNull(); expect(a.effects.length).toBe(2); game.history.undo(); expect(a.effect(two)).toBeTruthy(); expect(game.scripts.get(SCRIPT)).toBeTruthy();
});
test.if(!!SMG2 && existsSync(SMG2 + "/files/AudioRes"))("the effects of the disc are all readable, and stay as they are when written", async () => {
  const { parseRARC } = await import("../web/js/formats/rarc.js"), files = parseRARC(new Uint8Array(readFileSync(SMG2 + "/files/AudioRes/Info/JaiMe.arc"))).files, get = (x: string) => files.find((f: any) => f.path.endsWith(x))!.data, list = parseMusicalEffects(get(".bme"), get(".bmt")); expect(list.length).toBe(41); expect(list.every((e) => e.code)).toBe(true);
  const again = buildMusicalEffects(list); expect(parseMusicalEffects(again.bme, again.bmt).map(plain)).toEqual(list.map(plain)); for (const e of list) for (const p of partsOf(e)) for (const c of p.part) if (c.op === OP.note) expect(writeNote(readNote(c.note)!)).toEqual(c.note);
  for (const f of parseRARC(new Uint8Array(readFileSync(SMG2 + "/files/AudioRes/Info/JaiChord.arc"))).files) expect(buildChords(parseChords(f.data))).toEqual(f.data);
});
