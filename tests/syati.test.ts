// The files of Syati on this computer against those of its page, and the modules taken from the list of SyatiManager. No network: fetch answers from here.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { getLibraries, install, newer, placeOf, update } from "../src/syati.ts";
import { folderIn, librariesFor, pageOf } from "../web/js/lua/convert/libraries.js";

const real = globalThis.fetch, made: string[] = [], sum = (t: string) => new Bun.CryptoHasher("sha1").update(`blob ${Buffer.byteLength(t)}\0${t}`).digest("hex"), SHA = "a".repeat(40);
const folder = (files: Record<string, string> = {}) => { const d = mkdtempSync(join(tmpdir(), "syati-test-")); made.push(d); for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); } return d; };
function page(files: Record<string, string>, zipped = files) {
  const asked: string[] = []; globalThis.fetch = (async (u: any) => { const url = String(u); asked.push(url); if (url.endsWith("/commits/HEAD")) return Response.json({ sha: SHA, commit: { committer: { date: "2026-12-30T23:12:48Z" } } }); if (url.includes("/git/trees/")) return Response.json({ tree: [...Object.entries(files).map(([path, t]) => ({ type: "blob", path, sha: sum(t) })), { type: "tree", path: "include", sha: "x" }] });
    if (url.includes("/zipball")) return new Response(zipSync(Object.fromEntries(Object.entries(zipped).map(([p, t]) => [`Repo-abc/${p}`, strToU8(t)])))); if (url.endsWith("Modules.json")) return Response.json([{ Name: "Utilities", FolderName: "PTUtils", Author: "A", Install: "lginc:PTUtils" }, { Name: "Bad", FolderName: "Bad", Install: "git:https://github.com/a/bad" }]); return new Response("", { status: 404 }); }) as any; return asked;
}
afterEach(() => { globalThis.fetch = real; for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true }); });

const PAGE = { "include/syati.h": "one\ntwo\n", "include/Game/Demo.h": "new\n", "symbols/SB4E.txt": "OSReport=0x80000000\n", "README.md": "read me", "loader/x.cpp": "x" };
test("only what is different from the page of Syati is said, whatever the ends of the lines", async () => {
  const d = folder({ "include/syati.h": "one\r\ntwo\r\n", "symbols/SB4E.txt": "old\n", "include/Mine.h": "mine" }), cache = join(folder(), "c.json"), asked = page(PAGE), n = await newer(d, cache);
  expect(n.files).toEqual([{ path: "include/Game/Demo.h", there: false }, { path: "symbols/SB4E.txt", there: true }]); expect(n.date).toStartWith("2026-12-30"); expect(n.clone).toBe(false);
  await newer(d, cache); expect(asked.length).toBe(2); await newer(d, cache, true); expect(asked.length).toBe(3); // asked once a day, and the list of the files only when Syati is another one
});
test("an update writes only those files, after keeping the old ones", async () => {
  const d = folder({ "include/syati.h": "one\ntwo\n", "symbols/SB4E.txt": "old\n", "include/Mine.h": "mine" }), cache = join(folder(), "c.json"), kept: string[] = []; page(PAGE);
  const r = await update(d, cache, async (l) => { kept.push(...l); expect(readFileSync(join(d, "symbols/SB4E.txt"), "utf8")).toBe("old\n"); });
  expect(r.files.sort()).toEqual(["include/Game/Demo.h", "symbols/SB4E.txt"]); expect(kept.length).toBe(2); expect(readFileSync(join(d, "include/Mine.h"), "utf8")).toBe("mine"); expect(existsSync(join(d, "README.md"))).toBe(false); expect(existsSync(join(d, "loader"))).toBe(false); expect((await newer(d, cache)).files).toEqual([]);
});
test("a download that is not what the page lists changes nothing, and a folder kept with git is left alone", async () => {
  const d = folder({ "include/syati.h": "old\n" }), cache = join(folder(), "c.json"); page(PAGE, { ...PAGE, "include/syati.h": "somebody else's\n" }); await expect(update(d, cache, async () => {})).rejects.toThrow("not whole"); expect(readFileSync(join(d, "include/syati.h"), "utf8")).toBe("old\n");
  mkdirSync(join(d, ".git")); expect((await newer(d, cache)).clone).toBe(true); await expect(update(d, cache, async () => {})).rejects.toThrow("git pull");
});
test("the folder that counts is the one of the person, then the editor's own", () => { const a = folder({ "symbols/SB4E.txt": "x" }), b = folder({ "include/syati.h": "x" }), none = folder(); expect(placeOf(a, b)).toBe(a); expect(placeOf(none, b)).toBe(b); expect(placeOf("", none)).toBe(""); });

const PTD = { "PTD/PTUtils/ModuleInfo.json": '{"Name":"PTUtils"}', "PTD/PTUtils/include/A.h": "a", "PTD/Other/ModuleInfo.json": "{}" }; // its download is kept for a while: the same for all
test("a module of the list that is a folder of a bigger repository", async () => {
  const to = join(folder(), "PTUtils"), asked = page({}, PTD); await install("lginc:PTUtils", to);
  expect(asked[0]).toBe("https://api.github.com/repos/Lord-G-INC/Modular-PTD/zipball/main"); expect(readFileSync(join(to, "include/A.h"), "utf8")).toBe("a"); expect(existsSync(join(to, "PTD"))).toBe(false); expect(existsSync(join(to, "../Other"))).toBe(false);
});
test("the libraries go into a folder of the editor, and only those of the list", async () => {
  const own = folder(), cache = join(own, "list.json"); page({}, PTD); const l: any[] = await getLibraries(["PTUtils"], own, cache); expect(l.map((m) => [m.folder, Object.keys(m.files).sort()])).toEqual([["PTUtils", ["ModuleInfo.json", "include/A.h"]]]);
  await expect(getLibraries(["../x"], own, cache)).rejects.toThrow("not in the list"); await expect(getLibraries(["Bad"], own, cache)).rejects.toThrow(); expect((await getLibraries([], own, cache)).length).toBe(1);
});
test("what a module asks for is found in the list by interface, by kind of data or by folder", () => {
  const list = ["Syati_ObjectFactories", "SMG2_PinchBgm", "PTUtils", "ThrowingRockBase"].map((FolderName) => ({ Name: FolderName, FolderName })), of = (needs: string) => librariesFor([{ needs }], list).found.map(folderIn).join();
  expect(["AreaObjMgr", "PinchBGM_API", "PTUtils", "ThrowableProjectile_API", "BranchFlow", "Nobody_API"].map(of)).toEqual(["Syati_ObjectFactories", "SMG2_PinchBgm", "PTUtils", "ThrowingRockBase", "MessageSystemExtensions", ""]); expect(librariesFor([{ needs: "Nobody_API" }], list).lost).toEqual(["Nobody_API"]);
  expect(pageOf("git_recursive:https://github.com/a/b")).toBe("https://github.com/a/b"); expect(pageOf("lginc:X")).toBe("https://github.com/Lord-G-INC/Modular-PTD/tree/main/PTD/X");
});
