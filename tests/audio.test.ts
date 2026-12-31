// Sounds of objects, sounds beside animations, the speaker of the Wii Remote, tracks of one's own, and how much
// the game can hold. Everything is made up here.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, registerNames, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { buildBAS, GOES_ON, newBasSound, parseBAS } from "../web/js/formats/bas.js";
import { buildSpeakerWaves, forSpeaker, parseSpeakerWaves } from "../web/js/formats/speaker.js";
import { addedTracks, parseSoundTable, withTracks } from "../web/js/formats/sound-table.js";
import { MOST_NAMES, ObjectSounds, placeOf } from "../web/js/core/object-sounds.js";
import { Speaker } from "../web/js/core/speaker.js";
import { decodeWave, replaceWave, restoreWave, setWaveLoop } from "../web/js/formats/sounds.js";
import { extraNumber, startedBy, startsOf } from "../web/js/core/music-starts.js";
import { Music, trackTitle } from "../web/js/core/music.js";
import { beginAt, doubled, forAudio, halved, moved, readSong, songFiles, splitAt, timeAt, withChord, withoutChord, withTempo } from "../web/js/core/songs.js";
import { Arpeggios } from "../web/js/core/arpeggios.js";
import { chordName, makeChord, parseChords, parseRhythm } from "../web/js/formats/chords.js";
import { hasRoom, limitsOf, mostStars, plainLimits, roomLines } from "../web/js/core/limits.js";
import { copyObject } from "../web/js/core/new-model.js";
import { disk, open } from "./disk.ts";

const S = T_STRING, I = T_INT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); registerNames(fields.map(([n]) => n)); return t; };
const arc = (root: string, files: Record<string, any>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, t]) => ({ path, data: t instanceof Uint8Array ? t : buildBCSV(t), flags: 0x11, id: 0 })) } as any);

// ---- Sounds of the objects
const ACTION: [string, number][] = [["ObjName", S], ["TriggerName", S], ["SoundLabel", S], ["JointName", S], ["StartFrame", I], ["EndFrame", I], ["TriggerType", I], ["SoundType", I], ["PitchChangeType", I], ["VolumeChangeType", I]];
const EFFECTS: any = { SE_STEP: { name: "SE_STEP", id: 0x20001 }, SE_WIND: { name: "SE_WIND", id: 0x20002 } }, sounds = { effect: (n: string) => EFFECTS[n] || null, effectOf: (id: number) => Object.values(EFFECTS).find((e: any) => e.id === id) || null };
const objects = (effects = ["Goal"]) => ({
  "AudioRes/Info/ActionSound.arc": arc("ActionSound", { "ActionSound.bcsv": table(ACTION, [{ ObjName: "Walker", TriggerName: "Walk", SoundLabel: "SE_STEP", StartFrame: 3, EndFrame: -1 }, { ObjName: "Walker", TriggerName: "Hit", SoundLabel: "SE_WIND", TriggerType: 1, SoundType: 3, EndFrame: -1 }, { ObjName: "Other", TriggerName: "Wait", SoundLabel: "SE_WIND", EndFrame: -1 }]) }),
  "ParticleData/Effect.arc": arc("Effect", { "AutoEffectList.bcsv": table([["GroupName", S]], effects.map((GroupName) => ({ GroupName }))) }),
  "ObjectData/Walker.arc": arc("Walker", { "Walker.bdl": Uint8Array.of(1, 2, 3), "Walk.bck": Uint8Array.of(4), "Run.bck": Uint8Array.of(5), "Walk.bas": buildBAS([newBasSound(0x20002, 10, true, 20)]) }),
  "ObjectData/ProductMapObjDataTable.arc": arc("ProductMapObjDataTable", { "ProductMapObjDataTable.bcsv": table([["ModelName", S], ["ClassName", S]], [{ ModelName: "Walker", ClassName: "SimpleMapObj" }]) }),
});
const names = (os: any) => os.table.rows.map((r: any) => `${r.ObjName}.${r.TriggerName}`).join(" ");
test("the sounds of an object, from its table and from its animations", async () => {
  const g = await open(disk(objects())), os = await new ObjectSounds(g, sounds as any).load(), doc = await os.archive("Walker");
  expect(os.of("Walker", doc).map((s: any) => [s.when, s.trigger.toLowerCase(), s.effect, s.goesOn, s.start, s.end])).toEqual([["animation", "walk", "SE_STEP", false, 3, null], ["action", "hit", "SE_WIND", true, 0, null], ["animation", "walk", "SE_WIND", true, 10, 20]]);
  // A new row stands with those of its object: the game stops reading at the first one of another object.
  expect(os.addRow("walker", { trigger: "Run", effect: "SE_STEP", start: 7.4 } as any)).toBe("row:2"); expect(names(os)).toBe("Walker.Walk Walker.Hit Walker.Run Other.Wait"); expect(os.rowsOf("Walker")[2]).toMatchObject({ ObjName: "Walker", StartFrame: 7, EndFrame: -1, PitchChangeType: -1 });
  os.changeRow(os.rowsOf("Walker")[0], { StartFrame: 9 }, "Move"); os.remove(os.of("Walker")[1], null); expect(names(os)).toBe("Walker.Walk Walker.Run Other.Wait"); await os.original("Walker", doc); expect(names(os)).toBe("Walker.Walk Walker.Hit Other.Wait"); expect(os.rowsOf("Walker")[0].StartFrame).toBe(3);
  g.history.undo(); g.history.undo(); g.history.undo(); g.history.undo(); expect(names(os)).toBe("Walker.Walk Walker.Hit Other.Wait"); expect([0, 1, 3, 7, 8, 10, 11].map(placeOf)).toEqual([0, 0, 2, 6, 8, 10, 10]);
});
test("sounds beside an animation move, change animation and go away with their file", async () => {
  const g = await open(disk(objects())), os = await new ObjectSounds(g, sounds as any).load(), doc = await os.archive("Walker"), bas = () => os.of("Walker", doc).filter((s: any) => s.bas).map((s: any) => `${s.trigger.toLowerCase()}:${s.effect}@${s.start}`).join(" ");
  expect(os.addBas("Walker", doc, { trigger: "Walk", effect: "SE_STEP", start: 2 } as any)).toBe("bas:walk.bas:0"); expect(bas()).toBe("walk:SE_STEP@2 walk:SE_WIND@10"); expect(os.changeBas(doc, { path: "Walk.bas", index: 0 }, { start: 15, end: 15 }, "Move")).toBe("bas:walk.bas:1"); expect(bas()).toBe("walk:SE_WIND@10 walk:SE_STEP@15");
  expect(os.moveBas(doc, { path: "Walk.bas", index: 1 }, "Run", "Other animation")).toBe("bas:run.bas:0"); expect(bas()).toBe("walk:SE_WIND@10 run:SE_STEP@15"); os.remove(os.of("Walker", doc).find((s: any) => s.trigger.toLowerCase() === "run"), doc); expect(doc.files.some((f: any) => /run\.bas/i.test(f.path))).toBe(false);
  expect(() => os.addBas("Walker", doc, { trigger: "Walk", effect: "SE_NOT_THERE" } as any)).toThrow(); await os.original("Walker", doc); expect(bas()).toBe("walk:SE_WIND@10");
});
test("a copy of an object keeps its sounds, as long as the game has room for its name", async () => {
  const d = disk(objects()), g = await open(d), os = await new ObjectSounds(g, sounds as any).load(); await copyObject(g, "Walker", "WalkerOwn"); expect(names(os)).toBe("Walker.Walk Walker.Hit Other.Wait WalkerOwn.Walk WalkerOwn.Hit"); expect(os.of("WalkerOwn", await os.archive("WalkerOwn")).length).toBe(3);
  await g.save(); const again = await new ObjectSounds(await open(d), sounds as any).load(); expect(again.rowsOf("WalkerOwn").length).toBe(2); g.history.undo(); expect(os.rowsOf("WalkerOwn")).toEqual([]);
  // Walker and Other are two names more than those of the effects.
  const full = await new ObjectSounds(await open(disk(objects(Array.from({ length: MOST_NAMES - 2 }, (_, i) => `Effect${i}`)))), sounds as any).load(); expect([full.room, full.fits("Newcomer"), full.fits("Walker"), full.fits("effect7")]).toEqual([0, false, true, true]); expect(full.copyFor("Walker", "Newcomer")!.full).toBe(true); expect(() => full.addRow("Newcomer", { trigger: "Wait", effect: "SE_STEP" } as any)).toThrow();
});
test("a sound is copied into another animation and into another object, with all it had", async () => {
  const g = await open(disk({ ...objects(), "ObjectData/Other.arc": arc("Other", { "Other.bdl": Uint8Array.of(1), "Jump.bck": Uint8Array.of(4) }) })), os = await new ObjectSounds(g, sounds as any).load(), doc = await os.archive("Walker"), other = await os.archive("Other"), [step, hit, wind] = os.of("Walker", doc);
  os.changeRow(step.row, { JointName: "Foot", SoundType: 2, VolumeChangeArg1: 5 }, "Change"); const c = os.copyOf("Walker", os.of("Walker", doc)[0]); os.changeRow(step.row, { SoundType: 0 }, "Change");
  // In the table: beside the others of the object, and without the part of a model that the other one does not have.
  expect(os.paste("Walker", doc, c, { when: "animation", trigger: "Run", start: 8.6 })).toBe("row:2"); expect(os.rowsOf("Walker")[2]).toMatchObject({ TriggerName: "Run", SoundLabel: "SE_STEP", StartFrame: 9, EndFrame: -1, SoundType: 2, JointName: "Foot" });
  expect(os.paste("Other", other, c, { trigger: "Jump" })).toBe("row:1"); expect(os.rowsOf("Other")[1]).toMatchObject({ ObjName: "Other", TriggerName: "Jump", StartFrame: 3, SoundType: 2, JointName: "" }); expect(names(os)).toBe("Walker.Walk Walker.Hit Walker.Run Other.Wait Other.Jump");
  // One that waits for an action goes with an animation when it is put on the line of time, and lasts until its end.
  os.paste("Walker", doc, os.copyOf("Walker", hit), { when: "animation", trigger: "Walk", start: 4 }); expect(os.of("Walker", doc)[3]).toMatchObject({ when: "animation", trigger: "Walk", effect: "SE_WIND", goesOn: true, start: 4, end: null });
  // Beside an animation: as long as before, in the order they are heard, and in one step.
  const steps = g.history.undoStack.length, w = os.copyOf("Walker", wind); expect(os.paste("Walker", doc, w, { start: 2 }, "Duplicate a sound")).toBe("bas:walk.bas:0"); expect(os.of("Walker", doc).filter((s: any) => s.bas).map((s: any) => [s.start, s.end])).toEqual([[2, 12], [10, 20]]); expect(g.history.undoStack.length).toBe(steps + 1);
  os.paste("Other", other, w, { trigger: "Jump", start: 1 }); expect(os.of("Other", other).filter((s: any) => s.bas).map((s: any) => [s.trigger, s.effect, s.start, s.end])).toEqual([["Jump", "SE_WIND", 1, 11]]); g.history.undo(); g.history.undo(); expect(doc.file("Walk.bas").data).toEqual(buildBAS([newBasSound(0x20002, 10, true, 20)]));
  // An object that is not in the game's own archives can only have those of the table; a sound of another game has to be here too.
  expect(os.paste("Program", null, w, { when: "asked", trigger: "Call" })).toBe("row:0"); expect(os.rowsOf("Program")[0]).toMatchObject({ TriggerType: -1, SoundType: 1, SoundLabel: "SE_WIND" }); expect(() => os.paste("Walker", doc, { ...w, game: "smg1", effect: "SE_GONE" })).toThrow();
});
test("a list of sounds of an animation is read as it was written", () => {
  const list = [{ ...newBasSound(0x20002, 12, true, 30), volume: 90, pitchBySpeed: -3, pan: 20, loops: 2 }, { ...newBasSound(0x20001, 4), pitch: 1.5 }], back = parseBAS(buildBAS(list as any)); expect(back.map((s) => [s.id, s.start, s.end, s.pitch])).toEqual([[0x20001, 4, 4, 1.5], [0x20002, 12, 30, 1]]); expect(back[1]).toMatchObject({ volume: 90, pitchBySpeed: -3, pan: 20, loops: 2 }); expect(back[1].flags & GOES_ON).toBe(GOES_ON); expect(() => parseBAS(Uint8Array.of(0, 9, 0, 0, 0, 0, 0, 0))).toThrow();
});

// ---- The speaker of the Wii Remote
test("sounds of the Wii Remote: another recording, another volume, and the first one again", async () => {
  const label = [..."SPK_ONE\0SPK_TWO\0"].map((c) => c.charCodeAt(0)), t = new Uint8Array(0x10 + 16 + 8 + label.length), v = new DataView(t.buffer); v.setUint32(0, 2); v.setUint32(4, 0x10); v.setUint32(8, 0x20); [0, 1].forEach((i) => { v.setUint16(0x10 + i * 8, i); t[0x12 + i * 8] = 100 + i; v.setUint32(0x20 + i * 4, 0x28 + i * 8); }); t.set(label, 0x28);
  const waves = [{ pcm: Int16Array.of(1, -2, 3), loop: null }, { pcm: Int16Array.of(500, 600), loop: [0, 2] }], raw = buildSpeakerWaves(waves as any); expect(parseSpeakerWaves(raw).map((w) => [[...w.pcm], w.loop])).toEqual([[[1, -2, 3], null], [[500, 600], [0, 2]]] as any);
  const g = await open(disk({ "AudioRes/SpkRes/SpkRes.arc": arc("SpkRes", { "spktable.bct": t, "spkwave.csw": raw }) })), s = await new Speaker(g).load(), [one, two] = s.waves; expect(s.table.map((r) => [r.name, r.volume, r.wave])).toEqual([["SPK_ONE", 100, 0], ["SPK_TWO", 101, 1]]);
  await s.replace("Replace", one, { pcm: [new Int16Array(12000).fill(1000)], rate: 12000, loop: null } as any); expect(s.waves[0].samples).toBe(6000); expect([await s.changed(one), await s.changed(two)]).toEqual([true, false]); s.setVolume(s.table[1], 30); expect(s.table.map((r) => r.volume)).toEqual([100, 30]);
  await s.replace("Original", one, await s.original(one) as any); expect([...(await s.sound(one)).pcm[0]]).toEqual([1, -2, 3]); expect([...forSpeaker([Int16Array.of(0, 100), Int16Array.of(200, 300)], 12000)]).toEqual([150]);
});

// ---- Tracks of one's own
/** A sound table with two tracks: a group of effects, then of sequences, of tracks and of files. */
function soundTable() {
  const words = (...n: number[]) => { const b = new Uint8Array(n.length * 4), v = new DataView(b.buffer); n.forEach((x, i) => v.setUint32(i * 4, x)); return b; }, chars = (s: string) => Uint8Array.from(`${s}\0`, (c) => c.charCodeAt(0));
  const pack = (parts: (Uint8Array | ((at: Record<string, number>) => Uint8Array))[], marks: string[]) => { const at: Record<string, number> = {}; const run = () => { let o = 0; return parts.map((p, i) => { at[marks[i]] = o; const b = typeof p === "function" ? p(at) : p; o += b.length; return b; }); }; run(); run(); const all = run(), out = new Uint8Array((all.reduce((n, b) => n + b.length, 0) + 31) & ~31); let o = 0; for (const b of all) { out.set(b, o); o += b.length; } return out; };
  const file = (path: string) => (a: any) => { const b = words(0x80500000, a[path]); return b; };
  const bst = pack([(a) => words(0, 0, 0, a.root), (a) => words(2, a.none, a.music), words(0), (a) => words(3, a.plain, a.multi, a.stream), (a) => words(2, 0, 0x60000000 + a.b1, 0x60000000 + a.m1), (a) => words(2, 0, 0x60000000 + a.m1, 0x60000000 + a.m1), (a) => words(2, 0, 0x70000000 + a.s1, 0x70000000 + a.s2), words(0x70780000, 0xffff0000), words(0x70550000, 1), file("p1"), file("p2"), chars("/AudioRes/Stream/One.ast"), chars("/AudioRes/Stream/Two.ast")], ["head", "root", "none", "music", "plain", "multi", "stream", "m1", "b1", "s1", "s2", "p1", "p2"]);
  const bstn = pack([(a) => words(0, 0, 0, a.root), (a) => words(2, a.none, a.music), words(0, 0), (a) => words(3, 0, a.plain, a.multi, a.stream), (a) => words(2, a.gb, a.b1, a.b2), (a) => words(2, a.gm, a.m1, a.m2), (a) => words(2, a.gs, a.s1, a.s2), chars("PLAIN"), chars("MULTI"), chars("STREAM"), chars("BGM_ONE"), chars("BGM_TWO"), chars("MBGM_ONE"), chars("MBGM_TWO"), chars("STM_ONE"), chars("STM_TWO")], ["head", "root", "none", "music", "plain", "multi", "stream", "gb", "gm", "gs", "b1", "b2", "m1", "m2", "s1", "s2"]);
  const head = 32, t = new Uint8Array(head + bst.length + bstn.length + 32); t.set(chars("AA_<").subarray(0, 4)); t.set(chars("bst ").subarray(0, 4), 4); t.set(words(head, head + bst.length), 8); t.set(chars("bstn").subarray(0, 4), 16); t.set(words(head + bst.length, head + bst.length + bstn.length), 20); t.set(chars(">_AA").subarray(0, 4), 28); t.set(bst, head); t.set(bstn, head + bst.length); return t;
}
test("tracks are added after those of the disc, and leave no trace when they go", () => {
  const was = soundTable(), t = parseSoundTable(was); expect(t.tracks).toEqual(["BGM_ONE", "BGM_TWO", "MBGM_ONE", "MBGM_TWO", "STM_ONE", "STM_TWO"]); expect(t.streams.get("STM_TWO")).toMatchObject({ file: "AudioRes/Stream/Two.ast", volume: 0x50 });
  const mine = [{ name: "Windy", file: "AudioRes/Stream/OwnWindy.ast", volume: 90 }, { name: "Rain", file: "AudioRes/Stream/OwnRain.ast", volume: 70 }], more = withTracks(was, mine), after = parseSoundTable(more); expect(after.tracks).toEqual(["BGM_ONE", "BGM_TWO", "MBGM_ONE", "MBGM_TWO", "MBGM_OWN_Windy", "MBGM_OWN_Rain", "STM_ONE", "STM_TWO", "STM_OWN_Windy", "STM_OWN_Rain"]); expect(addedTracks(more)).toEqual(mine);
  expect(after.streams.get("STM_ONE")!.file).toBe("AudioRes/Stream/One.ast"); expect(addedTracks(withTracks(more, [mine[1]]))).toEqual([mine[1]]); expect(withTracks(more, [])).toEqual(was);
});
const music = () => ({
  "AudioRes/SMR.szs": soundTable(), "AudioRes/Stream/One.ast": Uint8Array.of(1), "AudioRes/Stream/Two.ast": Uint8Array.of(2),
  "AudioRes/Info/StageBgmInfo.arc": arc("StageBgmInfo", { "ScenarioBgmInfo.bcsv": table([["StageName", S], ["ScenarioNo", I], ["BgmIdName", S], ["StartType", I]], [{ StageName: "OneGalaxy", BgmIdName: "MBGM_ONE" }]), "StageBgmInfo.bcsv": table([["StageName", S], ...[0, 1, 2, 3, 4].flatMap((i): [string, number][] => [[`ChangeBgmIdName${i}`, S], [`ChangeBgmState${i}`, I]])], [{ StageName: "OneGalaxy" }]) }),
  "AudioRes/Info/MultiBgmInfo.arc": arc("MultiBgmInfo", { "MultiBgmInfo.bcsv": table([["MultiBgmName", S], ["BgmName", S], ["StreamName", S], ["BeatRatio", I], ["IntoBeat", I], ["LoopBeat", I], ["LoopStartSample", I], ["LoopEndSample", I]], ["ONE", "TWO"].map((n) => ({ MultiBgmName: `MBGM_${n}`, BgmName: `BGM_${n}`, StreamName: `STM_${n}`, BeatRatio: 1, IntoBeat: 4 }))) }),
  "AudioRes/Info/BgmParam.arc": arc("BgmParam", { "BgmParam.bcsv": table([["SoundIdName", S], ["Volume", I]], [{ SoundIdName: "STM_ONE", Volume: 60 }]) }),
});
test("a track of one's own: added to a galaxy, heard as loud as asked, saved, and gone with its galaxy", async () => {
  const d = disk(music()), g = await open(d), m = await new Music(g).load(), rows = () => [m.multi.rows.length, m.params.rows.length, m.tracks.length, m.scenario.rows.length], was = rows(); expect([m.most, m.room]).toEqual([100, 98]); expect(new Music(g, true).most).toBe(256);
  const id = m.addTrack(m.freeName("windy garden"), Uint8Array.of(7, 7), { volume: 75, to: ["NewGalaxy", 0] } as any); expect([id, trackTitle(id), m.freeName("Windy garden")]).toEqual(["MBGM_OWN_WindyGarden", "Windy Garden", "WindyGarden2"]); expect([m.trackOf("NewGalaxy").id, m.volumeOf(id), m.usersOf(id), m.isOwn(id)]).toEqual([id, 75, ["NewGalaxy"], true] as any); expect((await m.file(id)).data).toEqual(Uint8Array.of(7, 7));
  m.setVolume(id, 40); m.setVolume("MBGM_TWO", 33); expect([m.volumeOf(id), m.volumeOf("MBGM_TWO"), m.volumeOf("MBGM_ONE")]).toEqual([40, 33, 60]);
  await g.save(); expect(d.has("AudioRes/Stream/OwnWindyGarden.ast")).toBe(true); const back = await new Music(await open(d)).load(); expect([back.trackOf("NewGalaxy").id, back.volumeOf(id), back.volumeOf("MBGM_TWO"), back.stage.rows.length]).toEqual([id, 40, 33, 2]);
  await back.forget("NewGalaxy"); expect([back.multi.rows.length, back.params.rows.length, back.tracks.length, back.scenario.rows.length]).toEqual(was); expect(back.stage.rows.length).toBe(1); await back.game.save(); expect(d.has("AudioRes/Stream/OwnWindyGarden.ast")).toBe(false);
  for (let i = 0; i < 3; i++) g.history.undo(); expect(rows()).toEqual(was); expect(m.streams.has("STM_OWN_WindyGarden")).toBe(false);
});

test("where a track plays: the whole galaxy, a star, an extra track, each one by itself", async () => {
  const files: any = music(), row = (StageName: string, ScenarioNo: number, BgmIdName: string) => ({ StageName, ScenarioNo, BgmIdName }), extras: [string, number][] = [["StageName", S], ...[0, 1, 2, 3, 4].flatMap((i): [string, number][] => [[`ChangeBgmIdName${i}`, S], [`ChangeBgmState${i}`, I]])];
  files["AudioRes/Info/StageBgmInfo.arc"] = arc("StageBgmInfo", { "ScenarioBgmInfo.bcsv": table([["StageName", S], ["ScenarioNo", I], ["BgmIdName", S], ["StartType", I]], [row("OneGalaxy", 0, "MBGM_ONE"), row("OneGalaxy", 2, "MBGM_TWO"), row("StarsGalaxy", 1, "MBGM_ONE"), row("StarsGalaxy", 2, "MBGM_ONE"), row("StarsGalaxy", 3, "MBGM_TWO")]), "StageBgmInfo.bcsv": table(extras, [{ StageName: "OneGalaxy", ChangeBgmIdName1: "MBGM_TWO" }, { StageName: "StarsGalaxy" }]) });
  const g = await open(disk(files)), m = await new Music(g).load();
  expect(m.placesOf("MBGM_ONE")).toEqual([{ stage: "OneGalaxy", star: 0, except: [2] }, { stage: "StarsGalaxy", star: 1, except: [] }, { stage: "StarsGalaxy", star: 2, except: [] }]);
  expect(m.placesOf("MBGM_TWO")).toEqual([{ stage: "OneGalaxy", star: 2, except: [] }, { stage: "StarsGalaxy", star: 3, except: [] }, { stage: "OneGalaxy", extra: 1 }]); expect(m.usersOf("MBGM_TWO")).toEqual(["OneGalaxy", "StarsGalaxy"]);
  // One place changes and the others stay. A galaxy with rows for its stars alone changes them: the game would not read a row for all of them.
  m.choose("OneGalaxy", 2, "MBGM_ONE"); expect(m.placesOf("MBGM_TWO").map((p: any) => p.stage)).toEqual(["StarsGalaxy", "OneGalaxy"]); expect(m.placesOf("MBGM_ONE")[0].except).toEqual([]);
  m.choose("StarsGalaxy", 0, "MBGM_TWO"); expect(m.scenario.rows.filter((r: any) => r.StageName === "StarsGalaxy").map((r: any) => [r.ScenarioNo, r.BgmIdName])).toEqual([[1, "MBGM_TWO"], [2, "MBGM_TWO"], [3, "MBGM_TWO"]]);
});
test("what starts an extra track is found by the number the game gives it", async () => {
  expect([extraNumber("smg1", 0), extraNumber("smg2", 0)]).toEqual([0, 1]);
  const by = (name: string, ...args: number[]) => startedBy(Object.fromEntries([["name", name], ...args.map((v, i) => [`Obj_arg${i}`, v])])); expect([by("ChangeBgmCube", 0, 3), by("ChangeBgmCube", 1, 3, 2), by("ChangeBgmCube", -1, 3), by("RestartCube", 5, 1), by("EarthenPipe", 0, 0, 0, 0, 2), by("Coin", 1, 1, 1, 1, 1)]).toEqual([3, 2, -1, 1, 2, -1]);
  const objs = table([["name", S], ...[0, 1, 2, 3, 4].map((i): [string, number] => [`Obj_arg${i}`, I])], [{ name: "EarthenPipe", Obj_arg4: 1 }]), areas = table([["name", S], ["Obj_arg0", I], ["Obj_arg1", I]], [{ name: "RestartCube", Obj_arg1: 1 }, { name: "RestartCube", Obj_arg1: 0 }]);
  const g = await open(disk({ "StageData/OneGalaxy/OneGalaxyScenario.arc": arc("OneGalaxyScenario", { "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: "OneGalaxy" }, { ZoneName: "PipeZone" }]) }), "StageData/OneGalaxy/OneGalaxyMap.arc": arc("Stage", { "jmp/Placement/Common/AreaObjInfo": areas }), "StageData/PipeZone/PipeZoneMap.arc": arc("Stage", { "jmp/Placement/Common/ObjInfo": objs }) }));
  expect((await startsOf(g, "OneGalaxy", 0)).sort()).toEqual(["pipe", "restart"]); expect(await startsOf(g, "OneGalaxy", 1)).toEqual([]);
});
test("a recording repeats from another place, and comes back as it was", () => {
  // Two recordings one after the other, with a line of 36 bytes each in the table.
  const line = (at: number, o = {}): any => ({ at, index: at / 36, offset: 0, size: 0, format: 0, rate: 32000, loop: false, loopStart: 0, loopEnd: 0, samples: 0, marks: [0, 0], ...o }), read = (t: Uint8Array): any[] => [0, 36].map((at) => { const v = new DataView(t.buffer, t.byteOffset); return line(at, { format: t[at + 1], rate: v.getFloat32(at + 4), offset: v.getUint32(at + 8), size: v.getUint32(at + 12), loop: v.getUint32(at + 16) !== 0, loopStart: v.getUint32(at + 20), loopEnd: v.getUint32(at + 24), samples: v.getUint32(at + 28), marks: [v.getInt16(at + 32), v.getInt16(at + 34)] }); });
  const wave = (n: number, k: number) => Int16Array.from({ length: n }, (_, i) => Math.round(9000 * Math.sin(i / k))), file = (t: Uint8Array) => ({ waves: read(t) }), put = (s: any, i: number, o: any) => { const f = file(s.table); return replaceWave(s.table, s.aw, f, f.waves[i], o); };
  const blank = new Uint8Array(72); new DataView(blank.buffer).setUint32(36 + 8, 32); let s: any = put({ table: blank, aw: new Uint8Array(64) }, 0, { pcm: wave(200, 9), rate: 32000, loop: [37, 180] }); s = put(s, 1, { pcm: wave(90, 5), rate: 16000, loop: null });
  const [a, b] = read(s.table), pcm = decodeWave(s.aw, a).pcm[0]; expect([a.loop, a.loopStart, a.loopEnd, a.samples]).toEqual([true, 37, 180, 200]); expect(a.marks).toEqual([pcm[31], pcm[30]]); expect([b.loop, b.loopEnd, b.samples, b.offset]).toEqual([false, 90, 90, 128]);
  // Only the line of this recording changes, and the same part again makes the same table.
  const other = setWaveLoop(s.table, file(s.table), a, [70, 150], pcm), [now, next] = read(other); expect([now.loopStart, now.loopEnd, ...now.marks]).toEqual([70, 150, pcm[63], pcm[62]]); expect(next).toEqual(b); expect(setWaveLoop(other, file(other), now, [37, 180], pcm)).toEqual(s.table);
  const none = read(setWaveLoop(s.table, file(s.table), a, null, pcm))[0]; expect([none.loop, none.loopEnd]).toEqual([false, 200]);
  const longer = put(s, 0, { pcm: wave(500, 4), rate: 22050, loop: null }), f = file(longer.table), first = restoreWave(longer.table, longer.aw, f, f.waves[0], a, s.aw); expect(first.table).toEqual(s.table); expect(first.aw).toEqual(s.aw);
});

// ---- The beats and the chords beside a track
const about = { length: 40, rate: 32000, loop: [4.25, 36.25] as [number, number] }, song = (o = {}): any => ({ bpm: 120, first: 0.25, steady: true, beats: null, down: 0, fast: 6, key: { root: 0, minor: false }, ...about, chords: [[0, 0, [0, 4, 7]], [8, 9, [9, 0, 4]], [12.5, 2, [2, 6, 9]]].map(([at, root, notes]: any) => ({ at, chord: makeChord(root, root, notes) })), ...o });
const harmonies = () => ({ ...music(), "AudioRes/Info/JaiChord.arc": buildRARC({ root: "chord", files: [{ path: "one_midi.cit", data: songFiles(song()).chords }], keepSync: true } as any), "AudioRes/Seqs/JaiSeq.arc": buildRARC({ root: "seq", compressed: false, files: [{ path: "a_jingle.szs", data: Uint8Array.of(0xff), id: 5, flags: 0x95 }, { path: "one_midi_cnv.szs", data: songFiles(song()).sequence, id: 0, flags: 0x95 }], keepSync: false } as any) });
test("a song says the same after it is written", () => {
  const f = songFiles(song()), back: any = readSong(f.sequence, f.chords), r = parseRhythm(f.sequence); expect(back).toEqual(song()); expect(r.marks[0].slice(0, 3).map((t) => +t.toFixed(2))).toEqual([0.25, 0.75, 1.25]); expect(r.end).toBeCloseTo(36.25, 2); expect(r.changes.map((c) => +c.time.toFixed(2))).toEqual([0, 4.25, 6.5]);
  // D major in C major: F sharp takes the place of F, and nothing else changes.
  const { scales } = parseChords(f.chords); expect(scales.map((s) => s.up.filter((n) => n < 12))).toEqual([[0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 6, 7, 9, 11]]); expect(scales[0].up).toEqual(scales[0].down);
  const uneven = song({ steady: false, beats: Array.from({ length: 70 }, (_, i) => 0.2 + i * 0.5 + (i % 3) * 0.02), first: 0.2 }), g = songFiles(uneven), again: any = readSong(g.sequence, g.chords); expect(again.steady).toBe(false); expect(again.chords.map((c: any) => c.at)).toEqual([0, 8, 12.5]); expect(Math.max(...uneven.beats.map((t: number) => Math.min(...again.beats.map((b: number) => Math.abs(b - t)))))).toBeLessThan(0.002);
});
test("in Galaxy 1 the marks are in the first track, and each beat puts the tempo back", () => {
  const f = songFiles(song(), {}, true), d = f.sequence, r = parseRhythm(d), at = (...b: number[]) => { let n = 0; for (let i = 0; i + b.length <= d.length; i++) if (b.every((x, k) => d[i + k] === x)) n++; return n; }; expect(readSong(d, f.chords)).toEqual(song());
  expect([...d.subarray(0, 3)]).toEqual([0xe1, 0, 0xef]); expect(at(0x18, 1, 110)).toBeGreaterThan(0); expect(at(0x18, 1, 110, 0xe0, 0, 120)).toBe(at(0x18, 1, 110)); expect(r.changes.length).toBe(3);
  // The console plays the audio a little slower than it says, and the sequence goes with it.
  expect(r.end / 36.25).toBeCloseTo(4096 * 32000 / 32028.5 / 4092, 5); expect(r.marks[0].length).toBe(72);
});
test("the beat of a song changes, and its chords go with it", () => {
  const s = song(), times = (x: any) => x.chords.slice(1).map((c: any) => +timeAt(x, c.at).toFixed(3)); expect(times(s)).toEqual([4.25, 6.5]); expect(times(doubled(s))).toEqual(times(s)); expect(doubled(s).bpm).toBe(240); expect(halved(doubled(s))).toMatchObject({ bpm: 120, chords: s.chords }); expect(times(moved(s, 0.1))).toEqual([4.35, 6.6]); expect(moved(s, 0.4)).toMatchObject({ down: 1 }); expect(moved(s, 0.4).first).toBeCloseTo(0.15); expect(times(moved(s, -0.3)).map((t: number) => +t.toFixed(2))).toEqual([3.95, 6.2]);
  expect(withTempo(s, 60).chords.map((c: any) => c.at)).toEqual([0, 8, 12.5]); const g = makeChord(7, 7, [7, 11, 2]), more = splitAt(s, 4, g); expect(more.chords.map((c: any) => [c.at, chordName(c.chord)])).toEqual([[0, "C"], [4, "G"], [8, "Am"], [12.5, "D"]]); expect(withoutChord(more, 1).chords).toEqual(s.chords); expect(chordName(withChord(s, 1, g).chords[1].chord)).toBe("G"); expect(splitAt(s, 10).chords.map((c: any) => c.at)).toEqual([0, 8, 10, 12.5]); expect(beginAt(s, 1, 30).chords[1].at).toBe(12); expect(forAudio(s, { length: 5, rate: 32000, loop: null }).chords.length).toBe(2);
});
test("a track of one's own has a song that the effects follow, and takes it away with it", async () => {
  const d = disk(harmonies()), g = await open(d), m = await new Music(g).load(), b = await m.beside.load(), files = () => [b.beats.files.length, b.lists.files.length]; expect([b.isOwn("MBGM_ONE"), !!b.read("MBGM_ONE")]).toEqual([false, true]);
  const one = m.addTrack("Windy", Uint8Array.of(7), { song: song() } as any), two = m.addTrack("Rain", Uint8Array.of(8), { song: song({ bpm: 90 }) } as any), row = (id: string) => m.multi.rows.find((r: any) => r.MultiBgmName === id); expect(files()).toEqual([4, 3]);
  expect(row(one)).toMatchObject({ BgmName: "BGM_OWN_Windy", IntoBeat: 8, LoopBeat: 64, LoopStartSample: 136000, LoopEndSample: 1160000 }); expect([m.songs.get("BGM_OWN_Windy"), m.songs.get("BGM_OWN_Rain")].map((x: any) => [x.sequence, x.chords, x.follow])).toEqual([[6, 1, 1], [7, 2, 1]]); expect(b.beats.file("own_rain_midi_cnv.szs").flags).toBe(0x95);
  await g.save(); const h = await open(d), n = await new Music(h).load(), c = await n.beside.load(), a: any = new Arpeggios(h, n); a.chordDoc = c.lists; a.beatDoc = c.beats; expect(c.read(one)).toEqual(song()); expect(a.harmonyOf(two).moments.map((x: any) => chordName(x.chord))).toEqual(["C", "Am", "D"]); expect([c.isOwn(one), c.isOwn("MBGM_ONE")]).toEqual([true, false]); expect(parseRARC((await h.read("AudioRes/Seqs/JaiSeq.arc"))!).files.map((f) => f.id)).toEqual([5, 0, 6, 7]);
  // When the first one goes, the numbers of the other move with its files.
  await n.removeTrack(one); expect(c.beats.files.length).toBe(3); expect([n.songs.has("BGM_OWN_Windy"), c.read(two).bpm]).toEqual([false, 90]); h.history.undo(); expect(c.read(one)).toEqual(song()); h.history.redo(); c.remove(two); expect([c.read(two), n.multi.rows.at(-1).BgmName, n.multi.rows.at(-1).LoopBeat]).toEqual([null, "BGM_SMG2_BOSS_07B", 0]); for (let i = 0; i < 2; i++) g.history.undo(); expect(files()).toEqual([2, 1]);
});
test("a track of the disc gets another song, and its own one back", async () => {
  for (const id of ["smg2", "smg1"]) { const all: any = harmonies(); if (id === "smg1") { delete all["AudioRes/Info/StageBgmInfo.arc"]; delete all["AudioRes/Info/MultiBgmInfo.arc"]; } const g: any = await open(disk(all), id), m = await new Music(g).load(), b = await m.beside.load(), was = { ...m.songs.get("BGM_TWO") }; expect([b.can("MBGM_TWO"), b.can("STM_TWO"), !!b.read("MBGM_TWO"), id]).toEqual([true, false, false, id]);
    b.write("MBGM_TWO", song({ bpm: 100 })); expect([b.read("MBGM_TWO").bpm, b.isOwn("MBGM_TWO"), b.isOwn("MBGM_ONE")]).toEqual([100, true, false]); b.write("MBGM_TWO", song({ bpm: 101 })); b.remove("MBGM_TWO"); expect(m.songs.get("BGM_TWO")).toMatchObject({ sequence: was.sequence, chords: was.chords, follow: was.follow }); expect(b.beats.files.length).toBe(2); if (id === "smg2") expect(m.multi.rows[1]).toMatchObject({ BgmName: "BGM_TWO", IntoBeat: 4, LoopBeat: 0 }); }
});

// ---- How much the game can hold
test("with the engine there is room for more", () => {
  expect([limitsOf("smg2").galaxies, limitsOf("smg2", true).galaxies, plainLimits(true).galaxies, limitsOf("smg1").galaxies]).toEqual([65, 95, 64, Infinity]); expect([limitsOf("smg2").stars, limitsOf("smg2", true).stars, (limitsOf("smg2", true) as any).music]).toEqual([6, 8, 160]);
  const at = (region: string) => roomLines(region).map((l) => +/offset="0x(\w+)"/.exec(l)![1].replace(/^/, "0x")), usa = at("E"), korea = at("K"); expect(usa.length).toBe(9); expect(korea.slice(0, 5).map((x, i) => x - usa[i])).toEqual([0x90, 0x90, 0x90, 0x90, 0x90]); expect(korea.slice(5)).toEqual(usa.slice(5));
  expect(roomLines("E", new Set(usa.slice(0, 4))).length).toBe(5); expect([hasRoom(new Set(usa), "E"), hasRoom(new Set(usa.slice(1)), "E"), hasRoom(new Set(usa), "K")]).toEqual([true, false, false]);
  expect(mostStars(64)).toBeGreaterThan(mostStars(95)); expect(mostStars(95, 100)).toBeLessThan(mostStars(95)); expect(mostStars(95, 5000)).toBe(0);
});
