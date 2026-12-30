// The code of the console that scripts become: on a copy of its processor it has to do what the bytecode does, and what the try-out of the editor does.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { machineSource } from "../scripts/lua-machine-source.ts";
import { compile } from "../web/js/lua/compile.js";
import { play } from "../web/js/lua/lessons.js";
import { machine, start } from "./lua/machine.ts";
import { randomScript } from "./lua/random.ts";

const plain = (l: string[]) => l.map((x) => x.replace(/81[0-9A-F]{6}/g, "P")), said = (l: string[]) => plain(l).map((x) => x.replace(/^false Test:(\d+):.*/, "false $1"));
const run = (text: string, o = {}) => start(text, { frames: 400, prepare: (c) => { c.limit = 3e8; }, ...o });

test("the prepared code of the scripts is made from what is in the project", () => { expect((machine as any).source).toBe(machineSource()); });
test("the language does what Lua does in the code of the console", () => {
  for (const quick of [undefined, null]) { const out = run(readFileSync(join(import.meta.dir, "lua/language.lua"), "utf8"), { quick }).log; // the game says "nothing (nil)" without the name of what is nothing
    expect(out.filter((l) => /WRONG|STOPPED/.test(l) && !/^WRONG (nil field|call nil):/.test(l))).toEqual([]); expect(out.at(-1)).toMatch(/^\d{3} passed, 2 failed$/); }
}, 60000);
test("every function of a script nobody wrote becomes quick code, and it does the same", () => {
  let lines = 0, unfit: string[] = []; for (let n = 1; n <= 60; n++) {
    const text = randomScript(n), r: any = compile("Test", text, {} as any); if (r.errors.length) continue;
    const slow = run(text, { quick: null }).log, quick = run(text, { quick: (_: string, q: any) => { for (const p of q.protos) if (p.why && p.why !== "it runs once") unfit.push(p.why); } }).log; expect([n, plain(quick)]).toEqual([n, plain(slow)]); lines += quick.length;
    const tried = (play(r, 7) as any).log.map((l: any) => l.text); if (!/^Stopped/.test(tried[0] || "")) expect([n, said(quick.slice(-tried.length))]).toEqual([n, said(tried)]);
  } expect(lines).toBeGreaterThan(3000); expect(unfit).toEqual([]);
}, 120000);
test("numbers, lists and names take a few instructions", () => {
  const cost = (body: string) => { const c = run(`function onStart()\n  local list = {} for i = 1, 1000 do list[i] = i end\n  print("a") local s = 0 ${body} print("b", s)\nend\n`, { frames: 2 }), a = c.log.indexOf("a"); expect(c.log[a + 1]).toBe("b\t500500"); return (c.times[a + 1] - c.times[a]) / 1000; };
  expect(cost("for i = 1, 1000 do s = s + i end")).toBeLessThan(15); expect(cost("for i = 1, #list do s = s + list[i] end")).toBeLessThan(50); expect(cost("for _, v in ipairs(list) do s = s + v end")).toBeLessThan(90); expect(cost("local t = { n = 0 } for i = 1, 1000 do t.n = t.n + i end s = t.n")).toBeLessThan(180);
});
