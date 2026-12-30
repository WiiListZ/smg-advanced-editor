// Which colour a star has and in which star a green one is looked for.
import { expect, test } from "bun:test";
import { hostFor, playedIn, starColor } from "../web/js/core/star-look.js";

const row = (ScenarioNo: number, PowerStarType: string, PowerStarId: number, more = {}) => ({ ScenarioNo, PowerStarType, PowerStarId, Comet: "", ...more });
// Spin-Dig Galaxy: star 1 gives green stars 4 and 5, star 2 gives 6; star 3 is a comet.
const DIG = [row(1, "Normal", 25), row(3, "Normal", 4, { Comet: "Dark" }), row(2, "Normal", 34), row(4, "Green", 8), row(5, "Green", 16), row(6, "Green", 32)];

test("a star has the colour of its row, not of its object", () => {
  expect([1, 2, 3, 4, 5, 6].map((n) => starColor("smg2", "DigMineGalaxy", DIG, n))).toEqual([0, 0, 0, 2, 2, 2]);
  expect(starColor("smg2", "DigMineGalaxy", DIG, 9)).toBe(0);
  // With the engine the kind of star says nothing about its colour.
  const own = [row(1, "Normal", 1, { PowerStarColor: 3 }), row(2, "Seeker", 2, { PowerStarColor: 2 }), row(3, "Seeker", 4), row(4, "Green", 8)]; expect([1, 2, 3, 4].map((n) => starColor("smg2", "X", own, n, true))).toEqual([3, 2, 0, 0]);
  expect([starColor("smg1", "BattleShipGalaxy", [], 7), starColor("smg1", "HeavensDoorGalaxy", [], 2), starColor("smg1", "HeavensDoorGalaxy", [], 1)]).toEqual([2, 3, 0]);
});
test("a green star is played in the first normal star that gives it", () => {
  expect([1, 2, 3, 4, 5, 6].map((n) => playedIn(DIG, n))).toEqual([1, 2, 3, 1, 1, 2]);
  expect(playedIn([row(1, "Normal", 1), row(2, "Green", 2)], 2)).toBe(1); // nobody gives it: star 1
  expect(playedIn([row(1, "Normal", 1), row(2, "Normal", 6), row(3, "Hidden", 4)], 3)).toBe(2);
  expect(playedIn([row(1, "Normal", 1), row(2, "Normal", 6), row(3, "Seeker", 4)], 3, true)).toBe(2);
});
test("a green star that nobody gives is put where it was asked for", () => {
  const two = [row(1, "Normal", 1), row(2, "Normal", 2), row(3, "Green", 4)];
  expect([hostFor(two, 3), hostFor(two, 3, false, 2), hostFor(DIG, 4)]).toEqual([1, 2, 0]);
});
