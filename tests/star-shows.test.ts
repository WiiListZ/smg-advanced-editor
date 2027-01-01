import { expect, test } from "bun:test";
import { contentsOf, freeLayer, shownIn, starShows } from "../web/js/core/star-shows.js";

const item = (kind: string, name: string, layer = "Common") => ({ kind, layer, row: { name } });
/** A galaxy with two stars: layer A is of the first, layer B places a zone in the second. */
function stage() {
  const rows = [{ ScenarioNo: 1, Main: 1, Cave: 0, Hut: 4 }, { ScenarioNo: 2, Main: 3, Cave: 1, Hut: 4 }], main: any = { name: "Main", items: () => [item("object", "Coin", "LayerA"), item("object", "Coin", "LayerA"), item("zone", "Cave", "LayerB"), item("object", "Planet")], instances: [{ layers: [] }] };
  const cave: any = { name: "Cave", items: () => [item("object", "Goomba", "LayerA")], instances: [{ layers: [["Main", "LayerB"]] }] }, hut: any = { name: "Hut", items: () => [item("object", "House")], instances: [{ layers: [] }] }, zones = new Map([main, cave, hut].map((z) => [z.name, z]));
  const on = (z: string, l: string, no: number) => l === "Common" || !!(((rows as any)[no - 1][z] >> (l.charCodeAt(5) - 65)) & 1);
  return { zones, scenarios: { rows, has: () => true }, playedIn: (no: number) => no, layerOn: on, zoneIn: (z: string, no: number) => zones.get(z)!.instances.some((i: any) => i.layers.every(([a, l]: any) => on(a, l, no))) };
}
test("what a star shows, by what is in it", () => {
  const s = stage(), one = starShows(s as any, 1) as any, two = starShows(s as any, 2) as any;
  expect(one.zones[0].layers.map((l: any) => [l.layer, l.on, l.others])).toEqual([["LayerA", true, [2]], ["LayerB", false, [2]]]); expect(one.zones[0].always).toBe(1);
  expect(one.away.map((a: any) => [a.zone.name, a.by])).toEqual([["Cave", [{ zone: "Main", layer: "LayerB" }]]]); expect(one.zones[1].empty).toEqual(["LayerC"]);
  expect(two.away).toEqual([]); expect(two.zones.find((z: any) => z.zone.name === "Cave").layers[0].others).toEqual([]);
});
test("the first layer nobody uses", () => { const s = stage(); expect(freeLayer(s as any, "Main")).toBe("LayerC"); expect(freeLayer(s as any, "Cave")).toBe("LayerB"); expect(freeLayer(s as any, "Hut")).toBe("LayerA"); });
test("said in words", () => {
  expect([shownIn(true, [], [1, 2]), shownIn(true, [2], [1, 2]), shownIn(true, [2, 3], [1, 2, 3, 4]), shownIn(false, [2], [1, 2]), shownIn(false, [], [1, 2]), shownIn(true, [], [1])]).toEqual(["Only in this star", "In every star", "Also in stars 2 and 3", "In star 2", "In no star", "In this star"]);
  const c = contentsOf([item("area", "x"), item("area", "y"), item("object", "Coin"), item("object", "Coin"), item("object", "Boss"), item("zone", "Cave"), item("gravity", "g")] as any, (i: any) => i.row.name, (n: string) => n === "Boss") as any;
  expect(c.names).toEqual(["The zone Cave", "Boss", "Coin ×2", "2 areas", "gravity field"]); expect(c.more).toBe(0); expect(c.face.row.name).toBe("Cave");
});
