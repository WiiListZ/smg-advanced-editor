// Switches of one zone and of the whole galaxy: changed from one to the other with everything that uses them.
import { expect, test } from "bun:test";
import { freeSwitch, isSwitch, moveSwitch } from "../web/js/core/checks.js";

/** A galaxy with two zones; each item is [zone, SW_APPEAR, SW_A]. */
const stage = (list: [string, number, number][]) => {
  const zones = new Map(["Main", "Side"].map((name) => [name, { name }])), items = list.map(([z, SW_APPEAR, SW_A]) => ({ zone: zones.get(z), kind: "object", layer: "Common", table: {}, row: { name: "Coin", SW_APPEAR, SW_A } }));
  return { zones, items: (k?: string) => items.filter((i) => !k || i.kind === k) } as any;
};
test("which numbers are switches", () => { expect([0, 127, 128, 999, 1000, 1127, 1128, 2000, -1].map(isSwitch)).toEqual([true, true, false, false, true, true, false, false, false]); });
test("a switch of a zone becomes one of the galaxy with all that uses it", () => {
  const s = stage([["Main", 5, -1], ["Main", -1, 5], ["Side", 5, -1]]), to = moveSwitch(s, [s.zones.get("Main")], 5, true);
  expect([to.id, to.uses.length, to.left.length]).toEqual([1005, 2, 0]);
});
test("a number that is taken gives the first free one", () => {
  const s = stage([["Main", 5, -1], ["Side", 1005, 1000]]); expect(moveSwitch(s, [s.zones.get("Main")], 5, true).id).toBe(1001);
  expect(freeSwitch(s, s.zones.get("Main"), true)).toBe(1001);
});
test("one of the galaxy goes back to its zone, and says who keeps it elsewhere", () => {
  const s = stage([["Main", 1003, -1], ["Side", -1, 1003], ["Main", 3, -1]]), to = moveSwitch(s, [s.zones.get("Main")], 1003, false);
  expect([to.id, to.uses.length, to.left.length]).toEqual([0, 1, 1]);
});
test("with all 128 in use there is none", () => { const s = stage([...Array.from({ length: 128 }, (_, i) => ["Main", 1000 + i, -1] as [string, number, number]), ["Main", 4, -1]]); expect(moveSwitch(s, [s.zones.get("Main")], 4, true).id).toBe(null); });
