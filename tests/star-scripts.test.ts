// Scripts that give a Power Star: which ones they are, when they do it, and what the code of each object gets.
import { expect, test } from "bun:test";
import { giving, starOfScript, whenGiven } from "../web/js/core/star-scripts.js";
import { compile } from "../web/js/lua/compile.js";
import { usesOf } from "../web/js/lua/project.js";

const script = (name: string, text: string, modules: string[] = []) => { const r = compile(name, text, { modules }) as any; expect(r.errors).toEqual([]); return { name, text, program: r.program, uses: r.uses, requires: r.requires, kamek: r.kamek }; };
const GIFT = "object { touch = 200 }\n-- self:dropStar() is below\nfunction onStart() wait(1) end\nfunction onTouch() self:dropStar() end\n", PLAIN = "object {}\nfunction onSpin() self:dropCoins(3) end\n";

test("the scripts that give a star are found, with the moment", () => {
  const all = [script("Gift", GIFT), script("Plain", PLAIN), script("Real", "object {}\nfunction onSwitchOn() MR.requestAppearPowerStar(self) end\n")];
  expect([...giving(all)].sort()).toEqual(["Gift", "Real"]); expect(whenGiven(GIFT)).toBe("when Mario touches it"); expect(whenGiven(all[2].text)).toBe("when its switch A goes on"); expect(whenGiven("local function win() self:dropStar() end")).toBe("when its script gives it");
});
test("one that requires a script with a star gives it too", () => {
  const tools = script("Prize", "return { win = function(o) o:dropStar() end }"), user = script("Box", 'object {}\nlocal p = require("Prize")\nfunction onSpin() p.win(self) end\n', ["Prize"]);
  expect([...giving([tools, user, script("Plain", PLAIN)])].sort()).toEqual(["Box", "Prize"]);
});
test("an object without a star does not hide the one of the mission", () => {
  const all = [script("Gift", GIFT), script("Plain", PLAIN)]; expect(usesOf(all, all[0])).toContain("star"); const plain = usesOf(all, all[1]); expect(plain).not.toContain("star"); for (const u of all[0].uses) if (u !== "star") expect(plain).toContain(u);
});
test("the star is the one that waits for the name, or that of the mission", () => {
  const rows = [{ ScenarioNo: 1, PowerStarId: 1 }, { ScenarioNo: 2, PowerStarId: 2 | 4 }, { ScenarioNo: 3, PowerStarId: 0, AppearPowerStarObj: "Gift" }], stage = { scenarios: { rows }, scenarioRow: (n: number) => rows.find((r) => r.ScenarioNo === n) };
  expect(starOfScript(stage, "Gift", 1)).toBe(1); expect(starOfScript(stage, "Gift", 2)).toBe(3); expect(starOfScript(stage, "Plain", 2)).toBe(2); expect(starOfScript(stage, "Plain", 3)).toBe(0);
});
