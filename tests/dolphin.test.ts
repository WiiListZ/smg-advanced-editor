// Starting the game: which Dolphin can do it, and what it is given.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gameModDescriptor, playMod, startsMods } from "../src/dolphin.ts";

test("a Dolphin that cannot start mods is told apart from the newer ones", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dolphin-")), exe = (name: string, text: string) => { const p = join(dir, name); writeFileSync(p, text); return p; };
  try {
    expect(await startsMods(exe("old.exe", "MZ..Dolphin Emulator 5.0.."))).toBe(false); expect(await startsMods(exe("new.exe", "MZ..Dolphin Emulator 2412..dolphin-game-mod-descriptor.."))).toBe(true);
    expect(await startsMods(exe("packed.exe", "MZ....."))).toBe(true); expect(await startsMods(join(dir, "missing.exe"))).toBe(true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("an added language comes after the mod, and only memory lines go in", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dolphin-")), exe = join(dir, "Dolphin.exe"), line = '<memory offset="0x8064CEEA" value="05" original="10" />'; writeFileSync(exe, "nothing that starts"); mkdirSync(join(dir, "game", "sys"), { recursive: true }); writeFileSync(join(dir, "game", "sys", "main.dol"), "");
  try {
    // The pretend Dolphin cannot start: what it would have been given is there before.
    const given = async (more: any) => { await playMod({ game: join(dir, "game"), name: "Mine", language: { patches: `${line}\n<folder external="C:/" disc="/"/>` }, ...more }, exe, dir, true).catch(() => {}); return JSON.parse(readFileSync(join(dir, "play", "play.json"), "utf8")).riivolution.patches.map((p: any) => p.xml.split("/").pop()); };
    expect(await given({ plain: true })).toEqual(["language.xml"]); expect(await given({ mod: dir, xml: "<wiidisc/>", options: [] })).toEqual(["mod.xml", "language.xml"]);
    const xml = readFileSync(join(dir, "play", "language.xml"), "utf8"); expect(xml).toContain(line); expect(xml).not.toContain("folder");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("the options of the mod are named in the file for Dolphin", () => {
  const d = gameModDescriptor({ base: "C:/game/sys/main.dol", name: "My mod", xml: "C:/m/mod.xml", root: "C:/m", options: [{ section: "A", option: "B", id: "c", choice: 2 }, { section: "A", option: "D" }] });
  expect(d.riivolution.patches[0].options).toEqual([{ "option-id": "c", "section-name": "A", "option-name": "B", choice: 2 }, { "section-name": "A", "option-name": "D", choice: 1 }] as any); expect(d["base-file"]).toBe("C:/game/sys/main.dol");
});
test("what a recording adds stands around the mod: the progress before it, the script after it", () => {
  const part = (id: string) => ({ xml: `C:/r/${id}.xml`, root: "C:/r", options: [{ section: "Editor", option: id, id }] }), names = (d: any) => d.riivolution.patches.map((p: any) => p.xml), own = { base: "C:/game/sys/main.dol", name: "My mod" };
  expect(names(gameModDescriptor({ ...own, xml: "C:/m/mod.xml", root: "C:/m", options: [], before: [part("progress")], after: [part("code")] }))).toEqual(["C:/r/progress.xml", "C:/m/mod.xml", "C:/r/code.xml"]);
  // The game as its files are has no mod in between.
  expect(names(gameModDescriptor({ ...own, before: [part("progress")], after: [part("code")] }))).toEqual(["C:/r/progress.xml", "C:/r/code.xml"]); expect(names(gameModDescriptor(own))).toEqual([]);
});
