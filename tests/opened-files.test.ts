// Files opened by themselves: where each goes on the disc, what is shown together, and that every one is saved in its own place.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { arrange, canOpen, OPENED, FilesOverlay, gameOf, namesOf, placeOf } from "../web/js/core/opened-files.js";
import { Game } from "../web/js/core/game.js";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { FileTypes, kindId, TYPES, type Registry } from "../src/file-assoc.ts";
import { findDropped, OpenedPaths, pathsIn } from "../src/opened-paths.ts";

const names = namesOf([{ path: "ObjectData/Kuribo.arc" }, { path: "LocalizeData/UsEnglish/MessageData/SystemMessage.arc" }, { path: "LocalizeData/EuItalian/MessageData/SystemMessage.arc" }, { path: "AudioRes/Stream/SMG2_x.ast" }].map((f) => ({ ...f, dir: false })));
const two = { id: "smg2", names, lang: "EuItalian" };
test("a file gets the place the disc has for it", () => {
  const at = (p: string, o: any = two) => placeOf(p, o);
  expect(at("C:/x/Kuribo.arc")).toBe("ObjectData/Kuribo.arc"); expect(at("C:/x/SystemMessage.arc")).toBe("LocalizeData/EuItalian/MessageData/SystemMessage.arc"); expect(at("D:/my mod/files/StageData/AZone/AZoneMap.arc")).toBe("StageData/AZone/AZoneMap.arc");
  expect(at("C:/x/HillZoneMap.arc")).toBe("StageData/HillZone/HillZoneMap.arc"); expect(at("C:/x/Mine.arc")).toBe("ObjectData/Mine.arc"); expect(at("C:/x/song.ast")).toBe("AudioRes/Stream/song.ast"); expect(at("C:/x/readme.txt")).toBe("Opened/readme.txt");
  const one = { id: "smg1", names: new Map() }; expect(at("C:/x/HillZone.arc", one)).toBe("StageData/HillZone.arc"); expect(at("C:/x/HillGalaxyScenario.arc", one)).toBe("StageData/HillGalaxy/HillGalaxyScenario.arc"); expect(at("C:/d/EuItalian/MessageData/Message.arc", one)).toBe("EuItalian/MessageData/Message.arc");
  expect(gameOf(["a/Talk.msbt"], "smg1")).toBe("smg2"); expect(gameOf(["a/Message.bmg"], "smg2")).toBe("smg1"); expect(canOpen("x.ARC")).toBe(true); expect(canOpen("x.exe")).toBe(false);
});
const real = (dir: string) => ({ read: async (p: string) => { try { return new Uint8Array(readFileSync(p)); } catch { return null; } }, write: async (p: string, d: Uint8Array) => { writeFileSync(p, d); }, list: async () => [], remove: async () => { throw new Error(`nothing is removed in ${dir}`); } });
const bytes = (s: string) => new TextEncoder().encode(s);
test("a model opens with what belongs to it, and each file is saved by itself", async () => {
  const dir = mkdtempSync(join(tmpdir(), "opened-")).replaceAll("\\", "/"); for (const n of ["Box.bdl", "Box.kcl", "Box.pa", "Turn.bck", "notes.txt"]) writeFileSync(`${dir}/${n}`, n);
  const files = (await new OpenedPaths().open([`${dir}/Box.kcl`]))[0].files, a = arrange([{ path: `${dir}/Box.kcl`, dir: false, files }], two); expect(a.tree.map((t: any) => t.path).sort()).toEqual(["Box.kcl", "Box.pa", "Box.bdl"].sort()); expect(a.title).toBe("Box.kcl");
  const b = arrange([{ path: `${dir}/Turn.bck`, dir: false, files }], two), to = b.tree[0].to; expect(to).toBe("ObjectData/Box.arc"); expect(b.tree.map((t: any) => t.inner).sort()).toEqual(["Box.bdl", "Box.kcl", "Box.pa", "Turn.bck"].sort());
  const o = new FilesOverlay(real(dir), "opened:x", b as any), g = new Game({ id: "smg2", region: "E", overlay: o, disk: real(dir) } as any); await g.refreshMod(); const doc = await g.archive(to); expect(doc.files.length).toBe(4);
  g.edit("Change", [doc], () => doc.setFile("Box.pa", bytes("new"))); await g.save(); expect(readFileSync(`${dir}/Box.pa`, "utf8")).toBe("new"); expect(readFileSync(`${dir}/Box.bdl`, "utf8")).toBe("Box.bdl"); expect(g.dirty).toBe(false);
  await expect((async () => { const d = g.newArchive("ObjectData/Other.arc"); g.edit("Add", [d], () => d.setFile("x.bdl", bytes("x"))); await g.save(); })()).rejects.toThrow("Only the opened files");
});
test("a screen opens with its pictures and movements", () => {
  const flat = ["Menu.brlyt", "MenuAppear.brlan", "Star.tpl", "Box.bdl"].map((path) => ({ path, size: 1 })), a = arrange([{ path: "C:/x/Menu.brlyt", dir: false, files: flat }], two); expect(a.tree.map((t: any) => t.inner).sort()).toEqual(["Menu.brlyt", "MenuAppear.brlan", "Star.tpl"]); expect(new Set(a.tree.map((t: any) => t.to)).size).toBe(1);
  const b = arrange([{ path: "C:/x/Menu", dir: true, files: ["blyt/Menu.brlyt", "anim/MenuAppear.brlan", "timg/Star.tpl"].map((path) => ({ path, size: 1 })) }], two); expect(new Set(b.tree.map((t: any) => t.to)).size).toBe(1); expect(b.tree.map((t: any) => t.inner).sort()).toEqual(["anim/MenuAppear.brlan", "blyt/Menu.brlyt", "timg/Star.tpl"]);
});
test("a folder is shown with everything in it; an unpacked archive is one again", async () => {
  const dir = mkdtempSync(join(tmpdir(), "opened-")).replaceAll("\\", "/"); mkdirSync(`${dir}/Hill/jmp/placement/common`, { recursive: true }); mkdirSync(`${dir}/old`); writeFileSync(`${dir}/Hill/jmp/placement/common/ObjInfo`, "table"); writeFileSync(`${dir}/read me.txt`, "hi");
  for (const d of ["", "old/"]) writeFileSync(`${dir}/${d}Kuribo.arc`, buildRARC({ root: "Kuribo", compressed: false, keepSync: true, folders: [], files: [{ path: "a.bcsv", data: bytes(d || "new"), flags: 0x11, id: 0 }] } as any));
  const open = new OpenedPaths(), [item] = await open.open([dir]), a = arrange([item], two); expect(a.tree.map((t: any) => t.path.split("/").slice(1).join("/")).sort()).toEqual(["Hill/jmp/placement/common/ObjInfo", "Kuribo.arc", "old/Kuribo.arc", "read me.txt"].sort());
  const at = (p: string) => a.tree.find((t: any) => t.path.endsWith(p)); expect(at("ObjInfo").inner).toBe("jmp/placement/common/ObjInfo"); expect(at("ObjInfo").to).toBe("ObjectData/Hill.arc"); expect(new Set(a.tree.map((t: any) => t.to)).size).toBe(4);
  const o = new FilesOverlay(real(dir), "opened:x", a as any), g = new Game({ id: "smg2", region: "E", overlay: o, disk: real(dir) } as any), old = await g.archive(at("old/Kuribo.arc").to); expect(new TextDecoder().decode(old.files[0].data)).toBe("old/"); g.edit("Change", [old], () => old.setFile("a.bcsv", bytes("changed"))); await g.save();
  expect(new TextDecoder().decode(parseRARC(new Uint8Array(readFileSync(`${dir}/old/Kuribo.arc`))).files[0].data)).toBe("changed"); expect(new TextDecoder().decode(parseRARC(new Uint8Array(readFileSync(`${dir}/Kuribo.arc`))).files[0].data)).toBe("new");
  expect(open.mayWrite(`${dir}/Hill/jmp/placement/common/ObjInfo`)).toBe(true); expect(open.mayWrite(`${dir}/old/New.arc`)).toBe(true); expect(open.mayWrite(`${dir}/run.exe`)).toBe(false); expect(open.mayWrite(`${dir}/../x.arc`)).toBe(false);
});
test("a dropped file asks for its place when nobody knows it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "opened-")).replaceAll("\\", "/"), a = arrange([{ name: "Box.bcsv", data: bytes("abc") }], two); let asked = ""; const o = new FilesOverlay(real(dir), "opened:x", a as any, (async (n: string) => { asked = n; return `${dir}/Mine.bcsv`; }) as any), g = new Game({ id: "smg2", region: "E", overlay: o, disk: real(dir) } as any), d = await g.archive(a.tree[0].to);
  g.edit("Change", [d], () => d.setFile("Box.bcsv", bytes("def"))); await g.save(); expect(asked).toBe("Box.bcsv"); expect(readFileSync(`${dir}/Mine.bcsv`, "utf8")).toBe("def");
});
test("what was dropped is found where it came from, by its content", async () => {
  const dir = mkdtempSync(join(tmpdir(), "opened-")), other = mkdtempSync(join(tmpdir(), "opened-")); writeFileSync(join(dir, "A.arc"), "one"); writeFileSync(join(other, "A.arc"), "two"); mkdirSync(join(dir, "F")); writeFileSync(join(dir, "F", "x.arc"), "x");
  const hash = (s: string) => createHash("sha256").update(s).digest("hex"), look = async () => [join(other, "A.arc"), `>${dir}`];
  expect(await findDropped([{ name: "A.arc", size: 3, hash: hash("one") }, { name: "A.arc", size: 3, hash: hash("three") }, { name: "F", dir: true, children: ["x.arc"] }, { name: "F", dir: true, children: ["y.arc"] }, { name: "..\\A.arc", size: 3, hash: hash("one") }], look, "")).toEqual([join(dir, "A.arc"), null, join(dir, "F"), null, null]);
  expect(pathsIn(["--window-url", "http://127.0.0.1", "C:\\a b.arc", "--browser"], () => true)).toEqual(["C:\\a b.arc"]);
});
// A registry in memory that reads the same .reg text Windows does.
class Fake implements Registry { all = new Map<string, Map<string, string>>(); async value(key: string, name = "") { return this.all.get(key.toLowerCase())?.get(name.toLowerCase()) ?? null; }
  async merge(text: string) { let at: Map<string, string> | null = null; for (const l of text.split("\n")) { let m; if ((m = l.match(/^\[-(.+)\]$/))) { for (const k of [...this.all.keys()]) if (k === m[1].toLowerCase() || k.startsWith(`${m[1].toLowerCase()}\\`)) this.all.delete(k); } else if ((m = l.match(/^\[(.+)\]$/))) { const k = m[1].toLowerCase(); if (!this.all.has(k)) this.all.set(k, new Map()); at = this.all.get(k)!; } else if ((m = l.match(/^(@|"(?:[^"\\]|\\.)*")=(.*)$/))) { const n = m[1] === "@" ? "" : m[1].slice(1, -1).toLowerCase(); if (m[2] === "-") at!.delete(n); else at!.set(n, m[2].slice(1, -1).replace(/\\(.)/g, "$1")); } } this.#classes(); }
  #classes() { for (const e of Object.keys(TYPES)) { const v = this.all.get(`hkey_current_user\\software\\classes\\${e}`)?.get(""); this.all.set(`hkey_classes_root\\${e}`, new Map(v ? [["", v]] : [])); } } }
test("double click: free kinds are taken, those of others only when asked, and all is given back", async () => {
  const reg = new Fake(), exe = "C:\\My programs\\SMGAdvancedEditor.exe", t = new FileTypes(exe, reg); await reg.merge('[HKEY_CURRENT_USER\\Software\\Classes\\.kcl]\n@="OtherEditor.kcl"\n'); expect(await t.status()).toMatchObject({ available: true, on: false, taken: [".kcl"] });
  const s = await t.set(true); expect(s.on).toBe(true); expect(s.taken).toEqual([".kcl"]); const C = "HKEY_CURRENT_USER\\Software\\Classes\\"; expect(await reg.value(`${C}.arc`)).toBe(kindId(".arc")); expect(await reg.value(`${C}${kindId(".arc")}\\shell\\open\\command`)).toBe(`"${exe}" "%1"`); expect(await reg.value(`${C}.kcl\\OpenWithProgids`, kindId(".kcl"))).toBe("");
  expect((await t.set(true, true)).taken).toEqual([]); expect(await reg.value(`${C}.kcl`)).toBe(kindId(".kcl")); await t.set(false); expect(await reg.value(`${C}.kcl`)).toBe("OtherEditor.kcl"); expect(await reg.value(`${C}.arc`)).toBe(null); expect([...reg.all.keys()].some((k) => k.includes("smgadvancededitor"))).toBe(false);
  expect(await new FileTypes(null, reg).status()).toMatchObject({ available: false, on: false, taken: [] });
  expect(OPENED.filter((e) => !TYPES[`.${e}`])).toEqual([]); // every kind that opens here can be given to it
});
