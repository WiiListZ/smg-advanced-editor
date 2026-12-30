// The world map of Galaxy 2: points, ways and what stands on them, with undo. The tables are made up here.
import { expect, test } from "bun:test";
import { createTable, newRow, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { History } from "../web/js/core/history.js";
import { checkWorldMap, WorldMap } from "../web/js/core/world-map.js";
import { placeGalaxy, placesOf, startWorldOver, takeOffMaps } from "../web/js/core/make-galaxy.js";

const S = T_STRING, I = T_INT, F = T_FLOAT;
const table = (fields: [string, number][], rows: any[] = []) => {
  const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r));
  return Object.assign(t, { inner: "", revision: 0, has: (n: string) => t.fields.some((f: any) => f.name === n), field: (n: string) => t.fields.find((f: any) => f.name === n), snapshot: () => t.rows.map((r: any) => [r, { ...r }]), restore: (s: any[]) => { t.rows = s.map(([r, v]) => Object.assign(r, v)); }, touch: () => t.revision++ });
};
const map = () => {
  const lists: Record<string, any> = {
    PointPos: table([["Index", I], ["Valid", S], ["SubPoint", S], ["ColorChange", S], ["LayerP1", I], ["PointPosX", F], ["PointPosY", F], ["PointPosZ", F]], [{ Index: 0, Valid: "o" }, { Index: 1, Valid: "o", PointPosX: 10000 }, { Index: 2, Valid: "o", PointPosX: 20000 }]),
    PointLink: table([["PointIndexA", I], ["PointIndexB", I], ["CloseStageName", S], ["CloseStageScenarioNo", I], ["CloseGameFlag", S], ["IsSubRoute", S], ["IsColorChange", S]], [{ PointIndexA: 0, PointIndexB: 1 }, { PointIndexA: 1, PointIndexB: 2 }]),
    Galaxy: table([["StageName", S], ["MiniatureName", S], ["PointPosIndex", I], ["StageType", S], ["ScaleMin", F], ["ScaleMax", F], ["PosOffsetY", F], ["NamePlatePosY", F]], [{ StageName: "OneGalaxy", MiniatureName: "MiniOne", PointPosIndex: 2, StageType: "Galaxy" }]),
    PointParts: table([["PartsTypeName", S], ["PointIndex", I], ["PartsIndex", I], ["Param00", I], ["Param01", I], ["Param02", I]]),
  };
  const history = new History(() => {}), game: any = { history, edit: history.edit.bind(history), exists: async () => true };
  const doc = { files: Object.keys(lists).map((n) => ({ path: `ActorInfo/${n}.bcsv` })), table: (p: string) => lists[p.split("/").pop()!.replace(".bcsv", "")] };
  return { m: new WorldMap(game, 1, doc) as any, history: history as any };
};

test("points come with their way and go with everything on them", () => {
  const { m, history } = map(), p = m.addPoint(5000.4, 3000, m.point(1)); expect([p.Index, p.PointPosX]).toEqual([3, 5000]); expect(m.linkBetween(p, m.point(1)) || m.linkBetween(3, 1)).toBeTruthy(); expect(m.reached().has(3)).toBe(true);
  m.removePoints([m.point(2)]); expect([m.points.length, m.links.length, m.galaxies.length]).toEqual([3, 2, 0]);
  history.undo(); expect([m.points.length, m.links.length, m.galaxies.length]).toEqual([4, 3, 1]); history.undo(); expect([m.points.length, m.links.length]).toEqual([3, 2]);
});
test("a point in the middle splits the way in two", () => {
  const { m } = map(), p = m.insertPoint(m.linkBetween(0, 1)); expect(p.PointPosX).toBe(5000); expect(m.linkBetween(0, 1)).toBeNull(); expect(!!m.linkBetween(0, p.Index) && !!m.linkBetween(p.Index, 1)).toBe(true); expect(m.reached().size).toBe(4);
});
test("a new number goes everywhere the old one was", () => {
  const { m } = map(), pipe = m.addPart(m.point(2), "EarthenPipe"), end = m.point(pipe.Param00); expect(m.partsAt(end.Index)[0].Param00).toBe(2);
  expect(m.renumber(m.point(2), 1)).toBe(false); expect(m.renumber(m.point(2), 40)).toBe(true);
  expect([m.galaxies[0].PointPosIndex, m.partsAt(end.Index)[0].Param00, pipe.PointIndex]).toEqual([40, 40, 40]); expect(!!m.linkBetween(1, 40)).toBe(true); expect(m.reached().has(end.Index)).toBe(true);
});
test("every kind of thing can be put on a point, and what is cut off is said", async () => {
  const { m } = map(); for (const type of ["StarCheckPoint", "TicoRouteCreator", "WorldWarpPoint"]) expect(m.addPart(m.point(1), type).PartsTypeName).toBe(type);
  const quiet = (await checkWorldMap(m, { galaxies: ["OneGalaxy"] } as any)).length; m.addPoint(90000, 90000); m.addGalaxy(m.points.at(-1), "NoGalaxy", "MiniNo"); expect((await checkWorldMap(m, { galaxies: ["OneGalaxy"] } as any)).length).toBeGreaterThan(quiet);
});
test("a new galaxy gets a point beside another, and can be taken off again", () => {
  const { m, history } = map(), maps = new Map([[1, m]]), at = placeGalaxy(m, "NewGalaxy", "MiniNew", { beside: 2, after: 1 }); expect(m.galaxyAt(at).StageName).toBe("NewGalaxy"); expect(m.linkBetween(2, at)).toMatchObject({ CloseStageName: "OneGalaxy", CloseStageScenarioNo: 1 });
  expect(m.reached().has(at)).toBe(true); expect(placesOf(maps, "newgalaxy").map((p: any) => p.no)).toEqual([1]); expect(takeOffMaps(maps, "NewGalaxy")).toBe(1); expect([m.galaxies.length, !!m.point(at)]).toEqual([1, true]);
  takeOffMaps(maps, "OneGalaxy"); expect(m.links.filter((l: any) => l.CloseStageName).length).toBe(0); while (history.undoStack.length) history.undo(); expect([m.points.length, m.galaxies.length]).toEqual([3, 1]);
});
test("a world started over has the first point, the portals and the new galaxy", () => {
  const { m, history } = map(); m.no = 3; m.addPart(m.point(1), "WorldWarpPoint"); m.addPart(m.point(2), "StarCheckPoint"); const before = [m.points.length, m.links.length, m.parts.length];
  expect(startWorldOver(m, "NewGalaxy", "MiniNew")).toEqual(["OneGalaxy"]); expect(m.galaxies.map((g: any) => g.StageName)).toEqual(["NewGalaxy"]); expect(m.parts.map((p: any) => p.PartsTypeName)).toEqual(["WorldWarpPoint"]); expect(m.point(0)).toBeTruthy(); expect(m.reached().size).toBe(m.points.length);
  history.undo(); expect([m.points.length, m.links.length, m.parts.length]).toEqual(before); expect(m.galaxies[0].StageName).toBe("OneGalaxy");
});
