// The scripting language: what it does, what the game gets, and that every sample and lesson works.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "../web/js/lua/compile.js";
import { annotations, gameAnnotations } from "../web/js/lua/annotations.js";
import { suggest } from "../web/js/lua/complete.js";
import { LESSONS, play } from "../web/js/lua/lessons.js";
import { moduleFiles, stampOf } from "../web/js/lua/project.js";
import { SAMPLES } from "../web/js/lua/samples.js";
import { Scripts } from "../web/js/core/scripts.js";
import { OWN } from "../web/js/data/own-objects.js";
import { buildCutsceneLua, createStep, defaultCutsceneSpec, formatCameraSnippet, isCutsceneBuilderScript, parseCutsceneBuilder, TRIGGER_KINDS } from "../web/js/lua/cutscene-builder.js";
import { filterShortcuts, SHORTCUT_GROUPS } from "../web/js/data/shortcuts.js";

const good = (name: string, text: string, o = {}): any => { const r = compile(name, text, o); expect([name, r.errors]).toEqual([name, []]); return r; };
const part = (name: string, text: string, o = {}) => { const r = good(name, text, o); return { name, text, program: r.program, uses: r.uses, kamek: r.kamek, module: r.info.module, mod: !!r.info.mod }; };
const lines = (t: any) => t.log.map((l: any) => l.text);

test("the language does what Lua does", () => { const t: any = play(good("Test", readFileSync(join(import.meta.dir, "lua/language.lua"), "utf8")), 1); expect(t.error).toBe(""); const out = lines(t); expect(out.at(-1)).toMatch(/^\d{3} passed, 0 failed$/); expect(out.filter((l: string) => /WRONG|STOPPED/.test(l))).toEqual([]); });
test("giving a value to something of the game leaves the variables alone", () => {
  for (const give of ["player.position = vec(1, 2, 3)", "player.position.x = 9", "self.position = vec(1, 2, 3)", "self.position.y = 4", "player.position, self.scale = vec(1, 2, 3), vec(4, 4, 4)", "player.velocity = vec(0, 5, 0)"]) {
    const t: any = play(good("Give", `function onStart()\n  local n = 5\n  ${give}\n  local m = 6\n  wait(1 / 60)\n  n = n + 1\n  print(n, m)\nend\n`), 1); expect([give, t.error, lines(t).at(-1)]).toEqual([give, "", "6\t6"]);
  }
});
test("samples work and say what they are", () => { for (const s of SAMPLES as any[]) { const r = good("Sample", s.code), t: any = play(r, 8, [[1, (x: any) => { x.touching = true; x.hits.add("onSpin"); x.switchA = true; }], [2, (x: any) => { x.touching = false; x.hits.add("onGroundPound"); }]] as any); expect([s.id, t.error]).toEqual([s.id, ""]); expect([s.id, r.info.mod ? "mod" : r.info.module ? "module" : "object"]).toEqual([s.id, s.kind || "object"]); } });
test("system guide sandboxes and runnable examples compile and run cleanly", () => {
  for (const l of LESSONS as any[]) {
    if (l.start) {
      const r = good(l.id, l.start);
      const t: any = play(r, 4, [[0.5, (x: any) => { x.touching = true; x.hits.add("onSpin"); x.switchA = true; }], [1.5, (x: any) => { x.touching = false; x.hits.add("onGroundPound"); }]] as any);
      expect([l.id, t.error]).toEqual([l.id, ""]);
    }
    for (const p of l.text) {
      if (p?.try && p?.code) {
        const r = good(`Example_${l.id}`, p.code);
        const t: any = play(r, 4, [[0.5, (x: any) => { x.touching = true; x.hits.add("onSpin"); x.switchA = true; }]] as any);
        expect([l.id, p.caption, t.error]).toEqual([l.id, p.caption, ""]);
      }
    }
  }
});
test("mistakes are found, with their line", () => { const r = compile("Bad", 'object {\n  model = "X",\n}\nfunction onUpdate()\n  nothing.here = 3\nend\n'); expect(r.errors.length).toBeGreaterThan(0); expect(r.errors[0].line).toBe(5); expect(r.program).toBeNull(); });
test("a script of the mod follows the levels and keeps things", () => {
  const r = good("Counter", 'mod {}\nfunction onLevelStart(g) kept.n = (kept.n or 0) + 1 print("in", kept.n) end\nfunction onLevelEnd() print("out") end\n');
  const t: any = play(r, 3, [[1, (x: any) => { x.inLevel = false; }], [2, (x: any) => { x.inLevel = true; }]] as any); expect(lines(t)).toEqual(["in\t1", "out", "in\t2"]);
});
test("the module has every script and what each one is", () => {
  const files: any = moduleFiles({ scripts: [part("Tools", "return { twice = function(n) return n * 2 end }"), part("Lift", 'local tools = require("Tools")\nfunction onStart() print(tools.twice(2)) end', { modules: ["Tools"] }), part("Boot", 'mod {}\nkamek.write32("init__4CoinFRC12JMapInfoIter+4", 0x60000000)\ncpp.object("Thing", function(name) return nil end)')], copies: [{ name: "Kuribo2", object: "Kuribo", model: "Kuribo2" }] } as any);
  for (const p of ["ModuleInfo.json", "source/Tools.cpp", "source/Lift.cpp", "source/Boot.cpp", "source/LuaVm.cpp", "source/LuaNatives.cpp", "source/LuaPlaces.cpp", "source/ModObjects.cpp"]) expect(Object.keys(files)).toContain(p);
  const made = files["source/ModObjects.cpp"]; for (const n of ["Lift", "Thing", "Kuribo2"]) expect(made).toContain(`{ "${n}", create${n} }`); for (const n of ["Tools", "Boot"]) expect(made).not.toContain(`"${n}"`);
  expect(files["source/LuaPlaces.cpp"]).toContain("kmWrite32((u32)&init__4CoinFRC12JMapInfoIter + 0x4, 0x60000000)"); expect(stampOf(files)).not.toBe(stampOf({ ...files, "source/Lift.cpp": "" }));
});
test("names C++ cannot write get their address in each region", () => {
  const name = "execute__Q213NrvPlayerLeft17PlayerLeftNrvWaitCFP5Spine", odd = "getStr<Pc>__3FooFv", s = part("Odd", `kamek.write32("${odd}", 1)\nkamek.write32("${name}", 1)`), f: any = moduleFiles({ scripts: [s], addresses: { SB4E: { [odd]: 0x80001234, [name]: 0x80489200 } } } as any)["source/LuaPlaces.cpp"];
  expect(f).toContain("0x80001234"); expect(f).toContain(`extern kmSymbol ${name};`); expect(f).not.toContain(`kmSymbol ${odd}`);
});
test("suggestions know where the caret is", () => {
  const at = (s: string, o = {}): string[] => { const i = s.indexOf("|"); return ((suggest as any)(s.slice(0, i) + s.slice(i + 1), i, { modules: ["Tools"], objects: ["Lift"], symbols: ["kill__9LiveActorFv"], ...o })?.list || []).map((x: any) => x.name); };
  expect(at("MR.startSystemS|")).toContain("startSystemSE"); expect(at('require("|')).toEqual(["Tools"]); expect(at('objects.make("|')).toEqual(["Lift"]); expect(at('kamek.branch("kill|')).toEqual(["kill__9LiveActorFv"]); expect(at("mod {}\nonLev|")).toEqual(["onLevelStart", "onLevelEnd"]); expect(at("function onHit(how, by)\nby:sen|")).toEqual(["send"]); expect(at("-- pla|")).toEqual([]);
});
test("other editors get files they can read", () => { for (const text of [annotations(), gameAnnotations()]) expect(compile("Notes", text).errors.filter((e: any) => /expected|does not close/.test(e.message))).toEqual([]); });
test("only objects are put among the objects of the levels", async () => {
  const files: Record<string, string> = { "Lift.lua": 'object { model = "Coin", args = { speed = 3 } }\n', "Tools.lua": "return {}\n", "Boot.lua": 'mod {}\ncpp.object("Thing", function(name) return nil end)\n', "User.lua": 'local t = require("Tools")\nlocal u = require("Toolz")\n' }, touched = new Set();
  const game: any = { id: "smg2", overlay: { home: "m" }, touched, disk: { list: async () => Object.keys(files).map((path) => ({ path, time: 1 })), read: async (p: string) => new TextEncoder().encode(files[p.slice("m/scripts/".length)]) }, edit: (_: string, list: any[], fn: () => void) => { fn(); list.forEach((x) => x.touch()); } };
  const s: any = game.scripts = await Scripts.open(game); expect([...OWN.keys()].sort()).toEqual(["Lift", "Thing", "User"]); expect(s.modules).toEqual(["Tools"]); expect(s.of("Thing").name).toBe("Boot"); expect(s.get("User").result.errors).toHaveLength(1); expect(s.get("User").result.errors[0].line).toBe(2);
  s.rename("Tools", "Toolz"); expect(s.get("User").text).toContain('local t = require("Toolz")'); expect(s.get("User").result.errors).toEqual([]); s.write("Boot", "mod {}\nfunction onStart(", null); expect(s.get("Boot").kind).toBe("mod"); expect([...OWN.keys()]).not.toContain("Boot"); expect(s.broken.map((f: any) => f.name)).toEqual(["Boot"]); OWN.clear();
});
test("visual Lua cutscene builder compiles cleanly for every trigger and step type and round-trips", () => {
  const allSteps = [
    createStep("look", { label: "Wide view", eye: [100, 500, 1200], target: [0, 120, 0], seconds: 0.8, fov: 38, hold: 1 }),
    createStep("move", { label: "Glide closer", eye: [0, 350, 700], target: [0, 150, 0], seconds: 1.5, how: "smooth", fov: 45, hold: 0.25 }),
    createStep("shake", { how: "normal" }),
    createStep("sound", { mode: "se", name: "SE_SY_READ_RIDDLE_S" }),
    createStep("sound", { mode: "me", name: "ME_MAGIC_L" }),
    createStep("music", { mode: "play", name: "STM_SMG2_BOSS_01A" }),
    createStep("message", { text: "Watch out!", seconds: 1 }),
    createStep("fade", { action: "close", seconds: 0.5, how: "circle" }),
    createStep("wait", { seconds: 0.5 }),
    createStep("fade", { action: "open", seconds: 0.5, how: "fade" }),
    createStep("switch", { number: 10, on: true }),
    createStep("anim", { who: "player", name: "Wait" }),
    createStep("anim", { who: "self", name: "Open" }),
    createStep("music", { mode: "back" }),
    createStep("sheet", { name: "BossAppear" }),
  ];
  for (const t of TRIGGER_KINDS) {
    const spec = defaultCutsceneSpec({ triggerKind: t.id, galaxy: t.id === "level" ? "IslandFleetGalaxy" : "", steps: allSteps });
    const code = buildCutsceneLua(spec);
    expect(isCutsceneBuilderScript(code)).toBe(true);
    const r = good(`Cut_${t.id}`, code);
    expect([t.id, r.warnings]).toEqual([t.id, []]);
    const sim: any = play(r, 6, [[0.2, (x: any) => { x.touching = true; x.hits.add("onSpin"); x.switchA = true; }]] as any);
    expect([t.id, sim.error]).toEqual([t.id, ""]);
    const parsed = parseCutsceneBuilder(code);
    expect(parsed).not.toBeNull();
    expect(buildCutsceneLua(parsed)).toBe(code);
  }
  const withModel = buildCutsceneLua(defaultCutsceneSpec({ triggerKind: "switch", model: "Kinopio", steps: allSteps }));
  expect(withModel).toContain('self:play("Open")');
  expect(good("Cut_model", withModel).warnings).toEqual([]);
  expect(formatCameraSnippet({ eye: [10, 20, 30], target: [1, 2, 3], fov: 45 }, "look", 1)).toBe("camera.look(vec(10, 20, 30), vec(1, 2, 3), 1)");
  expect(formatCameraSnippet({ eye: [10, 20, 30], target: [1, 2, 3], fov: 30 }, "move", 2)).toBe('camera.zoom(30)\ncamera.move(vec(10, 20, 30), vec(1, 2, 3), 2, "smooth")');
});
test("the guides teach every event and every part of the script's own library", async () => {
  const api: any = await import("../web/js/lua/api.js"), all = JSON.stringify(LESSONS), taught = (lib: string, n: string) => new RegExp(`${lib === "self" ? "[.:]" : lib ? `\\b${lib}\\.` : "\\b"}${n}\\b`).test(all); expect(new Set((LESSONS as any[]).map((l) => l.id)).size).toBe(LESSONS.length);
  for (const [lib, names] of Object.entries({ "": [...Object.keys(api.EVENTS), ...Object.keys(api.OPTIONS)], ...Object.fromEntries(["self", "player", "game", "switches", "objects", "world", "camera", "cutscene", "screen", "music", "sound", "remote"].map((l) => [l, Object.keys(api.LIBS[l])])) }) as [string, string[]][]) expect([lib, names.filter((n) => !taught(lib, n))]).toEqual([lib, []]);
});
test("an event with a wrong capital is noticed", () => { const r: any = compile("Bad", "function onstart()\nend\n"); expect(r.warnings.map((w: any) => w.message)).toContain('"onstart" is not something that happens in the game. Did you mean "onStart"?'); });
