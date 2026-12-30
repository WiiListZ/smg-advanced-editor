// Galaxy Level Engine and mods made elsewhere: the lists of the engine, the map of the game, finding and
// importing mods. Everything here is made up on the spot: nothing comes from the games.
import { expect, test } from "bun:test";
import { createTable, newRow, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { History } from "../web/js/core/history.js";
import { PIPE_UP, arrange, homePlanet, linesOf, pipeSpot, reached, removeEntry, setExit, usersOf, wayTo } from "../web/js/core/gle-map.js";
import { addRow, engineCode, engineObjects, readChecks, writeChecks, zoneTable } from "../web/js/core/gle.js";
import { discOf, findMods } from "../web/js/core/find-mods.js";
import { changedFiles, dolPatches, iniPatches, memoryLines } from "../web/js/core/import-mod.js";

const bytes = (s: string) => new TextEncoder().encode(s);
/** A disk in memory: { "C:/a/b.txt": bytes }. */
const disk = (files: Record<string, Uint8Array>) => ({
  read: async (p: string) => { const k = Object.keys(files).find((f) => f.toLowerCase() === p.toLowerCase()); if (!k) throw new Error(`No ${p}`); return files[k]; },
  list: async (dir: string, deep = false) => {
    const out = new Map<string, any>(); for (const [f, d] of Object.entries(files)) {
      if (!f.toLowerCase().startsWith(`${dir.toLowerCase()}/`)) continue; const rest = f.slice(dir.length + 1), parts = rest.split("/");
      if (deep) out.set(rest, { path: rest, dir: false, size: d.length }); else out.set(parts[0], { path: parts[0], dir: parts.length > 1, size: parts.length > 1 ? 0 : d.length });
    }
    return [...out.values()];
  },
});
/** A table that can be edited with undo, as the ones of an open archive. */
const table = (fields: [string, number][], rows: any[] = []) => {
  const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r));
  return Object.assign(t, { inner: "", revision: 0, has: (n: string) => t.fields.some((f: any) => f.name === n), snapshot: () => t.rows.map((r: any) => [r, { ...r }]), restore: (s: any[]) => { t.rows = s.map(([r, v]) => Object.assign(r, v)); }, touch: () => t.revision++ });
};
const stage = () => {
  const lists: Record<string, any> = { ChangeSceneListInfo: table([["GalaxyName", T_STRING], ["ScenarioNo", T_INT], ["ZoneName", T_STRING], ["MarioNo", T_INT], ["Player", T_INT], ["ResultPathId", T_INT], ["EntryPathId", T_INT]]), StageInfo: table([["Type", T_STRING], ["ScenarioNo", T_INT], ["Param00Int", T_INT]]), ScenarioSwitch: table([["PowerStarNum", T_INT], ["TicoCoinNum", T_INT], ["Invert", T_INT], ["FlagName1", T_STRING], ["FlagName2", T_STRING], ["RequireScenarioName1", T_STRING], ["EventValueName1", T_STRING], ["EventValue1", T_INT]]) };
  const areas = table([["name", T_STRING], ["Obj_arg0", T_INT]]), objects = table([["name", T_STRING], ["Obj_arg0", T_INT]]);
  const doc: any = { files: Object.keys(lists).map((n) => ({ path: `jmp/List/${n}` })), table: (p: string) => lists[p.split("/").pop()!] };
  const items = (kind?: string) => [["area", areas], ["object", objects]].filter(([k]) => !kind || k === kind).flatMap(([k, t]: any) => t.rows.map((row: any) => ({ kind: k, table: t, row })));
  const main: any = { name: "HubGalaxy", archives: { Map: doc, ZoneInfo: doc }, items }; return { main, zones: new Map([["HubGalaxy", main]]), items, lists, areas, objects } as any;
};
const game = () => { const history = new History(() => {}); return { history, edit: history.edit.bind(history) } as any; };

test("a way to a galaxy is written once, and leaves in one piece", async () => {
  const s = stage(), g = game(), to = (galaxy: string, start = 0) => wayTo(g, s, s.main, { galaxy, start });
  expect([await to("AGalaxy"), await to("BGalaxy"), await to("agalaxy"), await to("AGalaxy", 2)]).toEqual([0, 1, 0, 2]);
  for (const n of [0, 1, 2, 1]) addRow(g, s.areas, { name: "SceneChangeArea", Obj_arg0: n }); addRow(g, s.areas, { name: "SwitchArea", Obj_arg0: 2 });
  await setExit(g, s, "OnExit", 2); await setExit(g, s, "OnExit", 1, 3); await setExit(g, s, "OnExit", 2, 3); expect(s.lists.StageInfo.rows.map((r: any) => [r.ScenarioNo, r.Param00Int])).toEqual([[-1, 2], [3, 2]]);
  expect(usersOf(s, s.main, "ChangeSceneListInfo").length).toBe(6);
  // The second is taken out: those after it move up, and so do the numbers of what uses them.
  const t = zoneTable(s.main, "ChangeSceneListInfo"); removeEntry(g, s, s.main, "ChangeSceneListInfo", t.rows[1]);
  expect(t.rows.map((r: any) => [r.GalaxyName, r.MarioNo])).toEqual([["AGalaxy", 0], ["AGalaxy", 2]]); expect(s.areas.rows.map((r: any) => r.Obj_arg0)).toEqual([0, -1, 1, -1, 2]); expect(s.lists.StageInfo.rows.map((r: any) => r.Param00Int)).toEqual([1, 1]);
  g.history.undo(); expect(t.rows.length).toBe(3); expect(s.areas.rows.map((r: any) => r.Obj_arg0)).toEqual([0, 1, 2, 1, 2]);
});

test("the map joins pairs of galaxies and gives each a place", () => {
  const way = (from: string, to: string, more = {}) => ({ from, zone: from, index: 0, to, star: -1, startZone: "", start: 0, areas: 1, exits: [], talks: 0, used: true, ...more });
  const map: any = { galaxies: ["A", "B", "C", "D"].map((name) => ({ name, mode: 0, ready: true, stars: [1] })), ways: [way("A", "B"), way("B", "A", { areas: 0, exits: ["OnExit"] }), way("A", "C"), way("C", "A", { areas: 0, exits: ["OnGameOver"] }), way("B", "FileSelect"), way("B", "B")] };
  expect(linesOf(map).map((l: any) => [l.a, l.b, l.there, l.back])).toEqual([["A", "B", true, true], ["A", "C", true, false]]);
  expect([...reached(map, "A")].sort()).toEqual(["A", "B", "C"]); const at = arrange(map, "A"); expect(at.size).toBe(4); expect(at.get("A")!.col).toBe(0); expect(at.get("B")!.col).toBe(1); expect(at.get("C")!.col).toBe(1); expect(at.get("D")!.row).toBeGreaterThan(at.get("C")!.row);
  expect(new Set([...at.values()].map((p: any) => `${p.col},${p.row}`)).size).toBe(4); expect(arrange({ galaxies: [], ways: [] } as any, "").size).toBe(0);
});

test("conditions are read as they were written", () => {
  const s = stage(), t = s.lists.ScenarioSwitch, r = newRow(t, { PowerStarNum: 5, FlagName1: "SpecialStarFindingBee", Invert: 1 }); t.rows.push(r); const c = readChecks(r), back = newRow(t, {}); Object.assign(back, writeChecks(back, c)); expect(readChecks(back)).toEqual(c);
});

test("the version of the engine is told by its code", () => {
  const patch = (at: string) => engineCode(null, { gle: { patches: [`<memory offset="${at}" value="60000000"/>`] } }); expect([patch("0x8001B9E0"), patch("0x804C8DD4"), patch("0x80023974"), patch("0x80001800")]).toEqual([3, 2, 1, 0]);
  expect(Object.keys(engineObjects(3))).toContain("QuickWarpArea"); expect(Object.keys(engineObjects(2))).not.toContain("QuickWarpArea");
});

const boot = (code: string, title: string) => { const d = new Uint8Array(0x60); d.set(bytes(code)); d.set(bytes(title), 0x20); return d; };
test("a mod is found whatever its folders look like", async () => {
  const xml = bytes(`<wiidisc version="1"><id game="SB4"><region type="E"/></id><options><section name="My hack"><option name="On"><choice name="Yes"><patch id="p"/></choice></option></section></options><patch id="p"><folder external="/hack" disc="/" recursive="true" create="true"/></patch></wiidisc>`);
  const d = disk({ "C:/m/riivolution/hack.xml": xml, "C:/m/hack/StageData/AGalaxy/AGalaxyMap.arc": bytes("x"), "C:/m/hack/ScenarioData/AGalaxy.reg": bytes(""), "C:/disc/DATA/sys/boot.bin": boot("SB3E01", "Other hack"), "C:/disc/DATA/files/StageData/B/BMap.arc": bytes("x"), "C:/disc/SB3E01.ini": bytes("[OnFrame]"), "C:/own/mod.json": bytes(JSON.stringify({ name: "Mine", game: "smg2", region: "E" })), "C:/none/readme.txt": bytes("x") }) as any;
  const a: any[] = await findMods(d, "C:/m"); expect(a.map((m) => [m.kind, m.title, m.game, m.files])).toEqual([["xml", "My hack", "smg2", 2]]);
  expect((await findMods(d, "C:\\m\\hack") as any[])[0].path).toBe("C:/m/riivolution/hack.xml");
  const b: any = (await findMods(d, "C:/disc"))[0]; expect([b.kind, b.title, b.game, b.regions, b.path]).toEqual(["files", "Other hack", "smg2", ["E"], "C:/disc/DATA/files"]); expect(b.ini.E).toBe("C:/disc/SB3E01.ini");
  expect((await findMods(d, "C:/own") as any[])[0]).toMatchObject({ kind: "project", title: "Mine" }); expect(await findMods(d, "C:/none")).toEqual([]);
  expect(discOf(boot("RMGP01", "One"))).toMatchObject({ id: "smg1", region: "P", title: "One", renamed: false }); expect(discOf(boot("GZLE01", "Else"))).toBeNull();
});

test("code patches are read from a Dolphin game file and from a changed program", () => {
  const ini = iniPatches("[OnFrame]\n$Engine\n0x80001000:dword:0x01020304\n0x80001004:word:0x0506\n0x80002000:byte:0xFF\n$Extra\n0x80003000:dword:0x00000001\n[OnFrame_Enabled]\n$Engine\n[Gecko]\n$Moon jump\n04000000 00000000");
  expect(ini).toEqual({ lines: ['<memory offset="0x80001000" value="010203040506"/>', '<memory offset="0x80002000" value="FF"/>'], names: ["Engine"], codes: true } as any);
  expect(memoryLines([{ at: 0x80000010, bytes: [1] }, { at: 0x80000010, bytes: [2, 3] }])).toEqual(['<memory offset="0x80000010" value="0203"/>']);
  const dol = (parts: [number, number[]][]) => { const d = new Uint8Array(0x100 + parts.length * 0x40), v = new DataView(d.buffer); parts.forEach(([at, data], i) => { v.setUint32(i * 4, 0x100 + i * 0x40); v.setUint32(0x48 + i * 4, at); v.setUint32(0x90 + i * 4, 0x40); d.set(data, 0x100 + i * 0x40); }); return d; };
  expect(dolPatches(dol([[0x80004000, [1, 2, 3, 4, 5, 6, 7, 8]]]), dol([[0x80004000, [1, 2, 3, 4, 5, 9, 7, 8]], [0x80001800, [7]]]))).toEqual(['<memory offset="0x80001800" value="07000000"/>', '<memory offset="0x80004004" value="05090708"/>']);
});

test("only what differs from the game is imported, with the names of the disc", async () => {
  const d = disk({ "C:/game/StageData/A/AMap.arc": bytes("aaaa"), "C:/game/StageData/B.arc": bytes("bbbb"), "C:/mod/stagedata/a/amap.arc": bytes("aaaa"), "C:/mod/stagedata/b.arc": bytes("bbbX"), "C:/mod/stagedata/C.arc": bytes("c"), "C:/mod/Thumbs.db": bytes("no") }) as any;
  const same = async (pairs: [string, string][]) => Promise.all(pairs.map(async ([a, b]) => Buffer.from(await d.read(a)).equals(Buffer.from(await d.read(b))))); expect((await changedFiles(d, "C:/mod", "C:/game", same) as any[]).map((f) => f.path)).toEqual(["StageData/B.arc", "StageData/C.arc"]);
});
test("pipes in a hub stand on its planet, apart from each other, the first one behind Mario", () => {
  const item = (kind: string, row: any) => ({ kind, row: { pos_x: 0, pos_y: 0, pos_z: 0, ...row } }), hub = (planet: string, extra: any[] = []) => { const all = [item("object", { name: planet }), item("start", { MarioNo: 0, pos_y: 1020 }), ...extra]; return { main: { items: (k?: string) => all.filter((i) => !k || i.kind === k) } } as any; };
  expect([homePlanet(hub("FlowerBlossomRellayPlanet")), homePlanet(hub("Kuribo"))]).toEqual(["FlowerBlossomRellayPlanet", null]);
  const made: any[] = []; for (let n = 0; n < 12; n++) { const at = pipeSpot(hub("FlowerBlossomRellayPlanet", made), 1000); if (!at) break; made.push(item("object", { name: "EarthenPipePictureBook", ...at })); }
  expect(made.length).toBeGreaterThan(5); expect([Math.round(made[0].row.pos_x), made[0].row.pos_z < 0, made[0].row.dir_y]).toEqual([0, true, 180]); const far = (a: any, b: any) => Math.hypot(a.pos_x - b.pos_x, a.pos_y - b.pos_y, a.pos_z - b.pos_z);
  for (const [i, a] of made.entries()) { expect(Math.round(far(a.row, { pos_x: 0, pos_y: 0, pos_z: 0 }))).toBe(1000 + PIPE_UP); for (const b of made.slice(i + 1)) expect(far(a.row, b.row)).toBeGreaterThan(330); }
});
