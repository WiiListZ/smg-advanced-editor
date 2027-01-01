// The tutorials name buttons, keys, places and other tutorials: all of them have to exist.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { TUTORIALS, findTutorials, isKey, markup, stepsOf, tutorial, tutorialsFor } from "../web/js/data/tutorials.js";
import { compile } from "../web/js/lua/compile.js";
import { SHORTCUT_GROUPS, filterShortcuts } from "../web/js/data/shortcuts.js";

const sources = [...new Bun.Glob("web/{src,js}/**/*.{ts,tsx,js}").scanSync(".")].filter((f) => !f.replaceAll("\\", "/").includes("data/tutorials")).map((f) => readFileSync(f, "utf8")).join("\n").replace(/&amp;/g, "&").replace(/\\'/g, "'").replace(/\s+/g, " ");
const texts = (t: any): string[] => [t.title, t.summary, ...t.parts.flatMap((p: any) => [p.title || "", p.text || "", ...p.steps.flatMap((s: any) => (typeof s === "string" ? [s] : Array.isArray(s) ? s : []))]), ...(t.tips || []), ...(t.problems || []).flat()];
const EACH = ["smg1", "smg2"], told = EACH.flatMap((g) => tutorialsFor(g) as any[]);
const marks = (kind: string) => told.flatMap((t: any) => texts(t).flatMap((x) => markup(x).filter((m: any) => m.kind === kind).map((m: any) => [t.id, m.text] as [string, string])));

test("every tutorial is complete and leads to others that exist", () => {
  const ids = TUTORIALS.map((t: any) => t.id); expect(new Set(ids).size).toBe(ids.length);
  for (const t of TUTORIALS as any[]) { expect([t.id, !!t.group, !!t.title, !!t.summary, t.go.length, stepsOf(t).length > 1]).toEqual([t.id, true, true, true, 2, true]); expect([t.id, (t.next || []).filter((n: string) => !tutorial(n))]).toEqual([t.id, []]); }
});
test("each game has tutorials of its own: nothing that only the other one has, and no marks left in the texts", () => {
  const all = (g: string) => (tutorialsFor(g) as any[]).flatMap((t) => [...texts(t), t.go[0]].map((x) => [t.id, x] as [string, string]));
  for (const g of EACH) expect(all(g).filter(([, x]) => /@[12] |\{[12]\|/.test(x) || !x.trim() && x !== "" || /  /.test(x))).toEqual([]);
  expect(all("smg1").filter(([, x]) => /Galaxy [12]\b|\bworlds?\b|Yoshi|scripts?\b|Syati|\bLua\b|C\+\+|Level Engine|the engine|Starship|\byour code\b/i.test(x) && !/^One game is enough/.test(x))).toEqual([]);
  expect(all("smg2").filter(([, x]) => /Galaxy [12]\b|\bdomes?\b|observatory/i.test(x) && !/^One game is enough/.test(x))).toEqual([]);
  for (const g of EACH) for (const t of tutorialsFor(g) as any[]) { expect([t.id, stepsOf(t).length > 1, t.parts.every((p: any) => p.steps.length || p.text)]).toEqual([t.id, true, true]); expect([t.id, t.next.filter((n: string) => !(tutorialsFor(g) as any[]).some((x) => x.id === n))]).toEqual([t.id, []]); }
  expect(filterShortcuts("", "smg1").map((x: any) => x.title)).not.toContain("Scripts and code"); expect(filterShortcuts("", "smg2").length).toBe(SHORTCUT_GROUPS.length);
});
test("the groups are in one piece", () => { const seen: string[] = []; for (const t of TUTORIALS as any[]) if (seen.at(-1) !== t.group) { expect(seen).not.toContain(t.group); seen.push(t.group); } });
test("what is in bold is written somewhere in the editor", () => {
  expect(marks("label").filter(([, l]) => !sources.includes(l) && !(/^.+…$/.test(l) && sources.includes(l.slice(0, -1) + "...")))).toEqual([]);
});
test("the shortcuts exist", () => {
  const known = JSON.stringify(SHORTCUT_GROUPS); const lost = marks("key").filter(([, k]) => isKey(k) && k.length > 1 && !/^(Shift|Ctrl|Alt|Enter|Tab|Delete|Esc|Space|Home)$/.test(k) && !known.includes(k));
  expect(lost).toEqual([]);
});
test("the pieces of code compile", () => {
  for (const t of TUTORIALS as any[]) {
    const codes = t.parts.flatMap((p: any) => p.steps).filter((s: any) => s.code), modules = codes.filter((c: any) => /\nreturn \w+\s*$/.test(c.code)).map((c: any) => c.name);
    for (const c of codes) { const r = compile(c.name, c.code, { modules } as any); expect([t.id, c.name, r.errors, r.warnings]).toEqual([t.id, c.name, [], []]); }
  }
});
test("search finds words in the title first", () => { expect((findTutorials(TUTORIALS, "gravity")[0] as any).id).toBe("gravity"); expect(findTutorials(TUTORIALS, "zzzz").length).toBe(0); });
test("the button of each tutorial leads somewhere", () => {
  const views = ["home", "galaxies", "worldmap", "gle", "models", "screens", "cutscenes", "text", "audio", "tables", "files", "syati", "mod", "import", "lessons", "movies"], level = readFileSync("web/src/views/LevelView.tsx", "utf8"), host = readFileSync("web/src/app/DialogHost.tsx", "utf8");
  // A tab beside the 3D view, or a window over it.
  const windows = readFileSync("web/src/app/editor.ts", "utf8").match(/if \(\[([^\]]+)\]\.includes\(id\)\) return this\.openLevelWindow/)![1].match(/\w+/g)!; expect(windows.filter((w) => !host.includes(`\n  ${w}: {`))).toEqual([]);
  expect((TUTORIALS as any[]).map((t) => t.go[1] as string).filter((p) => (p.startsWith("level:") ? !level.includes(`["${p.slice(6)}", `) && !windows.includes(p.slice(6)) : !views.includes(p)))).toEqual([]);
});
