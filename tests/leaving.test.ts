import { expect, test } from "bun:test";
import { History } from "../web/js/core/history.js";
import { CAMERA_FILES, cameraTitle, filesPlayed } from "../web/js/data/camera-files.js";

const work = () => { const t = { n: 0, snapshot() { return this.n; }, restore(n: number) { this.n = n; }, touch() {} }, h = new History(() => {}) as any; return { t, h, add: (by = 1) => h.edit(`add ${by}`, [t], () => { t.n += by; }), mark: () => ({ steps: new Set(h.undoStack), top: h.top }) }; };

test("what was done since an editor was opened is taken back, and what was there before stays", () => {
  const { t, h, add, mark } = work(); add(); const m = mark(); add(10); add(100); expect(h.backTo(m)).toBe(2); expect(t.n).toBe(1); expect(h.dirty).toBe(true); // the step from before is still not saved
  h.redo(); h.redo(); expect(t.n).toBe(111);
});
test("what was saved in between is not taken back", () => {
  const { t, h, add, mark } = work(); const m = mark(); add(1); h.markSaved(); add(10); expect(h.backTo(m)).toBe(1); expect(t.n).toBe(1); expect(h.dirty).toBe(false);
  h.undo(); expect(t.n).toBe(0); expect(h.dirty).toBe(true); expect(h.backTo(m)).toBe(0); expect(t.n).toBe(1); expect(h.dirty).toBe(false); // a saved step that was undone comes back
});
test("a step from before that was taken back since then is done again", () => {
  const { t, h, add, mark } = work(); h.markSaved(); add(1); add(2); const m = mark(); h.undo(); expect(t.n).toBe(1); h.backTo(m); expect(t.n).toBe(3);
});
test("a galaxy has only the camera files it plays", () => {
  const of = (game: "smg1" | "smg2", archive: string, here: string, placed = true) => { const names = here.split(" "); return filesPlayed(game, archive, ((CAMERA_FILES as any)[game][archive]?.[1] || "Opening").split(" "), (w: string) => names.includes(w), placed).join(" "); };
  expect(of("smg2", "BattanKing", "LongForCastleGalaxy BattanKing")).toBe("DemoOpening DemoBattanKingOpening DemoBattanKingDown"); expect(of("smg2", "BattanKing", "IslandFleetGalaxy", false)).toBe("");
  expect(of("smg2", "Tico", "IslandFleetGalaxy Tico")).toBe(""); expect(of("smg2", "Tico", "PeachCastleGalaxy Tico")).toContain("DemoRideSpinDriver"); // Lumas are everywhere, their flights are not
  expect(of("smg2", "GrandStar", "VsKoopaLv3Galaxy KoopaLv3")).toBe("GrandStarGetKoopaVS3"); expect(of("smg2", "GrandStar", "VsKoopaLv1Galaxy Koopa")).toBe("GrandStarGet"); expect(of("smg2", "GrandStar", "DigMineGalaxy YoshiEgg", false)).toBe("");
  expect(of("smg2", "PowerStar", "DigMineGalaxy")).toBe("PowerStarGet"); expect(of("smg2", "PowerStar", "YosshiHomeGalaxy YoshiEgg")).toBe("YoshiPowerStarGet PowerStarGet"); expect(of("smg2", "KoopaJr", "VsKoopaJrLv1Galaxy BellyDragon", false)).toBe("DemoOpeningKoopaJrBellyDragon");
  expect(of("smg1", "Koopa", "KoopaBattleVs2Galaxy KoopaVs2")).toBe("demokoopavs1down demokoopavs2start"); expect(of("smg1", "OtaKing", "EggStarGalaxy OtaKing")).toBe("appear down"); expect(of("smg1", "OtaKing", "FloaterOtaKingGalaxy OtaKing")).toBe("");
  expect(of("smg2", "MyOwnBoss", "MyGalaxy MyOwnBoss")).toBe("Opening"); expect(of("smg2", "MyOwnBoss", "MyGalaxy", false)).toBe(""); // one of a mod
});
test("camera files have a name to read in both games", () => {
  expect(["DemoKoopaVs1Opening", "demobosskameckpowerup2", "DemoEnding1st", "openingdemo", "2nddemo"].map(cameraTitle)).toEqual(["Demo Koopa Vs 1 Opening", "Demo Boss Kameck Power Up 2", "Demo Ending 1st", "Opening Demo", "2nd Demo"]);
  for (const game of Object.values(CAMERA_FILES)) for (const [name, [galaxy, files]] of Object.entries(game)) { expect(name).toMatch(/^\w+$/); expect(galaxy === "" || /^\w+$/.test(galaxy)).toBe(true); expect(files.split(" ").every((f) => /^\w+$/.test(f))).toBe(true); }
});
