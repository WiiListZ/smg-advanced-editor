// Syati: custom code for Super Mario Galaxy 2. The headers, the modules and the build tool come
// from their own repositories and the compiler from the person using it; nothing is bundled here.
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { unzipSync } from "fflate";
import { discPath } from "../web/js/core/packs.js";
import { folderIn, pageOf, withMore } from "../web/js/lua/convert/libraries.js";

const REGIONS = ["SB4E", "SB4P", "SB4J", "SB4K", "SB4W"];
const exists = (...p: string[]) => existsSync(join(...p));

export async function status({ folder = "", modules = "", tool = "" }: { folder?: string; modules?: string; tool?: string }) {
  return {
    headers: !!folder && exists(folder, "include") && exists(folder, "symbols"),
    compiler: !!folder && exists(folder, "deps", "CodeWarrior", "mwcceppc.exe"), assembler: !!folder && exists(folder, "deps", "CodeWarrior", "mwasmeppc.exe"),
    linker: !!folder && exists(folder, "deps", "Kamek", "Kamek.exe"),
    modules: !!modules && existsSync(modules), tool: !!tool && existsSync(tool),
  };
}

const ignored = async (root: string) => (await readFile(join(root, ".moduleignore"), "utf8").catch(() => "")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
/** What the ModuleInfo.json of a module says, and its files with text. */
async function about(dir: string) {
  let info: any = {}, error = ""; const folder = basename(dir);
  try { info = JSON.parse((await readFile(join(dir, "ModuleInfo.json"), "utf8")).replace(/^\ufeff/, "")) || {}; } catch { error = "ModuleInfo.json cannot be read"; }
  const files = (await readdir(dir, { withFileTypes: true, recursive: true })).filter((f) => f.isFile() && /\.(cpp|c|cxx|h|hpp|s|json|md|txt)$/i.test(f.name) && !/[\\/]\.git([\\/]|$)/.test(f.parentPath)).map((f) => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll("\\", "/")).sort();
  return { folder, path: dir, name: info.Name || folder, author: info.Author || "", description: info.Description || "", games: info.SupportedGames || [], error, files };
}
export async function modules(root: string) {
  if (!root || !existsSync(root)) return [];
  const off = new Set(await ignored(root)), out = [];
  for (const e of await readdir(root, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith(".") && exists(root, e.name, "ModuleInfo.json")) out.push({ ...(await about(join(root, e.name))), on: !off.has(e.name) });
  return out;
}
// Folders of a mod that have no code in them: those of the disc, and what the editor keeps there.
const NO_CODE = /^(\..*|\$.*|node_modules|files|sys|disc|scripts|saves|originals|before-gle|riivolution|audiores|homebutton2|layoutdata|lightdata|localizedata|mappartsdata|moviedata|objectdata|particledata|scenariodata|stagedata|systemdata|customcode)$/i, CODE = /^(syati|modules?|source|src|code|c\+\+|cpp)/i;
/** The modules that came with a mod. places: { path, all }, to look in all of the folder, or only in the folders in it that are called like code: beside an XML there can be anything. */
export async function within(places: { path: string; all: boolean }[]) {
  const found = new Map<string, any>(), seen = new Set<string>(); let left = 3000;
  const look = async (dir: string, depth: number, all: boolean) => {
    const id = `${resolve(dir).toLowerCase()}|${all}`; if (seen.has(id) || left-- <= 0) return; seen.add(id); const list = await readdir(dir, { withFileTypes: true }).catch(() => []);
    if (all && list.some((f) => f.isFile() && f.name === "ModuleInfo.json")) { const at = resolve(dir); found.set(at.toLowerCase(), await about(at)); return; }
    if (depth < 5) for (const e of list) if (e.isDirectory() && !NO_CODE.test(e.name) && (all || CODE.test(e.name))) await look(join(dir, e.name), depth + 1, true);
  };
  for (const p of places) if (p.path) await look(p.path, 0, p.all); return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}
export async function toggle(root: string, folder: string, on: boolean) {
  const list = (await ignored(root)).filter((x) => x !== folder);
  if (!on) list.push(folder);
  await writeFile(join(root, ".moduleignore"), list.join("\r\n") + (list.length ? "\r\n" : ""));
}

const SAMPLES: Record<string, (id: string) => Record<string, string>> = {
  empty: () => ({ "source/Main.cpp": "#include \"syati.h\"\n\n// Your code goes here.\n" }),
  hook: () => ({ "source/Main.cpp": "#include \"syati.h\"\n\nnamespace {\n\t// Runs in place of the call at this address. Change the address to the one you want to hook\n\t// (it must be a \"bl\" instruction) and call the original function when you still need it.\n\tvoid onHook() {\n\t\tOSReport(\"Hello from my module\\n\");\n\t}\n\n\t// kmCall(0x80000000, onHook);\n}\n" }),
  object: (id) => ({
    [`include/${id}.h`]: `#pragma once\n\n#include "syati.h"\n\n// A map object: put its class name in the Class column of ProductMapObjDataTable to use it with a model.\nclass ${id} : public LiveActor {\npublic:\n\t${id}(const char* pName);\n\tvirtual void init(const JMapInfoIter& rIter);\n\tvirtual void control();\n\n\tTVec3f mSpin;\n};\n`,
    [`source/${id}.cpp`]: `#include "${id}.h"\n\n${id}::${id}(const char* pName) : LiveActor(pName), mSpin(0.0f, 1.0f, 0.0f) {\n}\n\nvoid ${id}::init(const JMapInfoIter& rIter) {\n\tMR::processInitFunction(this, rIter, false);\n\tMR::connectToSceneMapObj(this);\n\tmakeActorAppeared();\n}\n\nvoid ${id}::control() {\n\tmRotation.y = MR::repeatDegree(mRotation.y + mSpin.y);\n}\n`,
  }),
};
export async function create(root: string, { name, author = "", description = "", sample = "empty" }: { name: string; author?: string; description?: string; sample?: string }) {
  const id = name.replace(/[^A-Za-z0-9_]/g, "");
  if (!/^[A-Za-z_]/.test(id)) throw new Error("The name must start with a letter");
  const dir = join(root, id);
  if (existsSync(dir)) throw new Error(`There is already a module folder named ${id}`);
  const files = { "ModuleInfo.json": JSON.stringify({ Name: name, Author: author, Description: description, SupportedGames: ["SB4"] }, null, 2), ...(SAMPLES[sample] || SAMPLES.empty)(id) };
  for (const [f, text] of Object.entries(files)) { const p = join(dir, f); await mkdir(dirname(p), { recursive: true }); await writeFile(p, text); }
  await mkdir(join(dir, "include"), { recursive: true });
  return { folder: id, path: dir };
}

const AGENT = { headers: { "user-agent": "level-editor" } };
async function unzipTo(zip: Uint8Array, to: string, keep: (name: string) => string | null) {
  const stage = await mkdtemp(join(tmpdir(), "syati-")), base = resolve(stage); let count = 0;
  try {
    for (const [name, data] of Object.entries(unzipSync(zip))) {
      const inner = keep(name); if (!inner || name.endsWith("/")) continue;
      const p = resolve(base, inner); if (!p.startsWith(base + sep)) throw new Error("The archive has unsafe paths");
      await mkdir(dirname(p), { recursive: true }); await writeFile(p, data); count++;
    }
    if (!count) throw new Error("The download has no files");
    await mkdir(to, { recursive: true }); await cp(base, to, { recursive: true, force: true });
  } finally { await rm(stage, { recursive: true, force: true }); }
}
async function download(url: string) {
  const res = await fetch(url, AGENT);
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}): ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}
/** Several modules are folders of the same repository: its download is kept for a few minutes. */
let zipped: { url: string; data: Uint8Array; at: number } | null = null;
async function repository(url: string) { if (zipped?.url === url && Date.now() - zipped.at < 5 * 60_000) return zipped.data; const data = await download(url); zipped = { url, data, at: Date.now() }; setTimeout(() => { if (zipped?.data === data) zipped = null; }, 5 * 60_000 + 1000).unref?.(); return data; }
/** source: "git:https://github.com/a/b", "git_folder:https://github.com/a/b/tree/branch/folder" or "lginc:Folder" (as in SyatiManager's library). */
export async function install(source: string, to: string) {
  const m = pageOf(source).match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?(?:\/tree\/([^/]+)\/(.+?))?\/?$/);
  if (!m) throw new Error("Not a GitHub address");
  if (existsSync(to) && (await readdir(to)).length) throw new Error(`${basename(to)} is already there`);
  const zip = await repository(`https://api.github.com/repos/${m[1]}/${m[2]}/zipball${m[3] ? `/${m[3]}` : ""}`), folder = m[4] ? `${decodeURIComponent(m[4])}/` : "";
  await unzipTo(zip, to, (name) => { const inner = name.split("/").slice(1).join("/"); return inner.startsWith(folder) ? inner.slice(folder.length) : null; });
  return { ok: true };
}

// The parts that may be downloaded for the person: Syati's headers, the Kamek linker (MIT) and the
// module build tool, from the addresses SyatiManager uses. The CodeWarrior compiler is commercial
// software, so it is never downloaded here.
const KAMEK = "https://github.com/Treeki/Kamek/releases/download/2024-04-10_prerelease/kamek_2024-04-10_win-x64.zip";
const TOOL = "https://github.com/SMGCommunity/SyatiModuleBuildTool/releases/download/auto/SyatiModuleBuildTool.exe";
export async function setup(folder: string) {
  const root = resolve(folder), done: string[] = [];
  if (!exists(root, "include") || !exists(root, "symbols")) { const zip = await download("https://api.github.com/repos/SMGCommunity/Syati/zipball"); await unzipTo(zip, root, (n) => n.split("/").slice(1).join("/") || null); done.push("Syati"); }
  if (!exists(root, "deps", "Kamek", "Kamek.exe")) { await unzipTo(await download(KAMEK), join(root, "deps", "Kamek"), (n) => n); done.push("Kamek"); }
  const tool = join(root, "SyatiModuleBuildTool.exe");
  if (!existsSync(tool)) { const data = await download(TOOL); if (data[0] !== 0x4d || data[1] !== 0x5a) throw new Error("The build tool could not be downloaded"); await writeFile(tool, data); done.push("SyatiModuleBuildTool"); }
  const modules = join(root, "Modules"); await mkdir(modules, { recursive: true });
  return { folder: root, tool, modules, done };
}
/** Modules that others need, taken from that list into the editor's own folder. folders: their names in the list. → what is in that folder, as sources() gives it */
export async function getLibraries(folders: string[], own: string, cache: string) {
  const root = join(own, "syati-modules"), list: any[] = folders.length ? withMore(await library(cache, false)) : [];
  for (const f of folders) {
    const x = list.find((y) => folderIn(y) === f); if (!x || !/^[\w.-]+$/.test(f) || /^\.+$/.test(f)) throw new Error(`${f} is not in the list of modules`); const to = join(root, f), stage = `${to}.new`; await rm(stage, { recursive: true, force: true });
    await install(String(x.Install || x.InstallUrl || ""), stage); if (!exists(stage, "ModuleInfo.json")) { await rm(stage, { recursive: true, force: true }); throw new Error(`${f} has no ModuleInfo.json`); } await rm(to, { recursive: true, force: true }); await rename(stage, to);
  }
  return existsSync(root) ? sources(root) : [];
}
/** SyatiManager's list of modules (BSD 3-Clause), kept for when there is no connection. */
export async function library(cache: string, sync: boolean) {
  if (sync || !existsSync(cache)) {
    const text = new TextDecoder().decode(await download("https://raw.githubusercontent.com/SMGCommunity/SyatiManager/main/SyatiManager/Components/Modules.json"));
    const list = JSON.parse(text.replace(/^\ufeff/, "")); if (!Array.isArray(list)) throw new Error("The module list is not valid");
    await mkdir(dirname(cache), { recursive: true }); await writeFile(cache, JSON.stringify(list));
  }
  return JSON.parse(await readFile(cache, "utf8"));
}

/** The five lists of names alone, for the scripts that reach into the code of the game. */
export async function getNames(folder: string) {
  const lists = await Promise.all(REGIONS.map(async (r) => { const data = await download(`https://raw.githubusercontent.com/SMGCommunity/Syati/HEAD/symbols/${r}.txt`); if (!/^OSReport\s*=\s*0x8/m.test(new TextDecoder().decode(data))) throw new Error("The download is not a list of names"); return [r, data] as const; }));
  await mkdir(join(folder, "symbols"), { recursive: true }); for (const [r, data] of lists) await writeFile(join(folder, "symbols", `${r}.txt`), data); return { ok: true };
}
// ---- For turning C++ into Lua: the text of modules and of the headers they include
const TEXTS = /\.(cpp|cxx|c|h|hpp|inc|inl|json|s|txt)$/i, READ_MOST = 60 * 1024 * 1024;
async function textsIn(dir: string, left = { bytes: READ_MOST }) {
  const out: Record<string, string> = {}; for (const f of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!f.isFile() || !TEXTS.test(f.name) || /[\\/](\.git|node_modules)([\\/]|$)/.test(f.parentPath)) continue; const p = join(f.parentPath, f.name), data = await readFile(p); if ((left.bytes -= data.length) < 0) throw new Error("This folder has too much in it: choose the one of the module"); out[p.slice(resolve(dir).length + 1).replaceAll("\\", "/")] = data.toString("latin1");
  }
  return out;
}
/** The modules in a folder: itself, those directly inside it, or one level further down. rest: what a module has beside its code. */
export async function sources(path: string) {
  const root = resolve(path), left = { bytes: READ_MOST }, onDisc = async (dir: string) => (await Promise.all((await readdir(dir, { withFileTypes: true, recursive: true })).filter((e) => e.isFile()).map(async (e) => { const abs = join(e.parentPath, e.name), to = discPath(relative(dir, abs).replaceAll("\\", "/").replace(/^disc\//i, "")); return to ? [{ path: to, abs: abs.replaceAll("\\", "/"), size: (await stat(abs)).size }] : []; }))).flat(), one = async (dir: string) => ({ folder: basename(dir), path: dir.replaceAll("\\", "/"), files: await textsIn(dir, left), rest: (await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory() && !/^(\..*|source|include|codegen|codebuild|codebuildexport|symbols|build|docs?|images?|screenshots?)$/i.test(e.name)).map((e) => e.name), extra: await onDisc(dir) }); if (exists(root, "ModuleInfo.json")) return [await one(root)];
  const inside = async (dir: string) => (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => join(dir, e.name)); const dirs = await inside(root); let found = dirs.filter((d) => exists(d, "ModuleInfo.json"));
  if (!found.length) found = (await Promise.all(dirs.map(inside))).flat().filter((d) => exists(d, "ModuleInfo.json")); const out = []; for (const d of found) out.push(await one(d)); return out;
}
/** The headers of Syati and the lists of names, for who has no Syati folder. */
export async function getHeaders(folder: string) { await unzipTo(await download("https://api.github.com/repos/SMGCommunity/Syati/zipball"), folder, (n) => { const inner = n.split("/").slice(1).join("/"); return /^(include|symbols)\//.test(inner) ? inner : null; }); return { ok: true }; }
export const headerFiles = async (folder: string, own: string) => { const dir = [folder, own].find((f) => f && exists(f, "include", "syati.h")); return dir ? textsIn(resolve(dir, "include")) : null; };

// ---- Whether Syati's page has something newer than a folder. Every file is compared with the one there, by the
// sum git gives it: it does not matter where the folder comes from, and nothing has to be noted in it.
const SYATI = "https://api.github.com/repos/SMGCommunity/Syati", PARTS = ["include", "symbols", "loader"], FRESH = 20 * 3600_000;
interface Latest { sha: string; date: string; at: number; files: Record<string, string> }
const sumOf = (data: Uint8Array) => new Bun.CryptoHasher("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
/** Git may have changed the ends of the lines as it wrote the file. */
const isSame = (data: Uint8Array, sum: string) => { if (sumOf(data) === sum) return true; const t = Buffer.from(data).toString("latin1"), unix = t.replaceAll("\r\n", "\n"); return sumOf(Buffer.from(unix, "latin1")) === sum || sumOf(Buffer.from(unix.replaceAll("\n", "\r\n"), "latin1")) === sum; };
async function latest(cache: string, again: boolean): Promise<Latest> {
  const old: Latest | null = await readFile(cache, "utf8").then(JSON.parse).catch(() => null); if (old?.files && !again && Math.abs(Date.now() - old.at) < FRESH) return old;
  const ask = async (path: string) => JSON.parse(new TextDecoder().decode(await download(`${SYATI}/${path}`))), c = await ask("commits/HEAD"), sha = String(c.sha); if (!/^[\da-f]{40}$/.test(sha)) throw new Error("The page of Syati did not answer as expected"); let files = old?.sha === sha ? old!.files : null;
  if (!files) { const t = await ask(`git/trees/${sha}?recursive=1`); if (t.truncated || !Array.isArray(t.tree)) throw new Error("The list of the files of Syati is not whole"); files = Object.fromEntries(t.tree.filter((f: any) => f.type === "blob" && PARTS.includes(f.path.split("/")[0])).map((f: any) => [f.path, f.sha])); }
  const l = { sha, date: String(c.commit?.committer?.date || ""), at: Date.now(), files: files! }; await mkdir(dirname(cache), { recursive: true }); await writeFile(cache, JSON.stringify(l)); return l;
}
async function behind(folder: string, l: Latest) {
  const parts = PARTS.filter((p) => exists(folder, p)), out: { path: string; there: boolean }[] = [];
  for (const [path, sum] of Object.entries(l.files)) { if (!parts.includes(path.split("/")[0])) continue; const data = await readFile(join(folder, path)).catch(() => null); if (!data || !isSame(data, sum)) out.push({ path, there: !!data }); } return out;
}
/** The folder the headers and the names are read from, or "" when there is none yet. */
export const placeOf = (folder: string, own: string) => [folder, own].find((f) => f && (exists(f, "symbols") || exists(f, "include", "syati.h"))) || "";
/** { date, files: what is not as on the page, clone: the person keeps it with git } */
export async function newer(folder: string, cache: string, again = false) { const l = await latest(cache, again); return { sha: l.sha, date: l.date, files: await behind(folder, l), clone: exists(folder, ".git") }; }
/** Writes over only what is different; what is only in the folder stays. keep: called with the files before. */
export async function update(folder: string, cache: string, keep: (paths: string[]) => Promise<unknown>) {
  if (exists(folder, ".git")) throw new Error("This folder is kept with git: update it with git pull"); const l = await latest(cache, true), want = new Set((await behind(folder, l)).map((f) => f.path)), got: [string, Uint8Array][] = [];
  if (want.size) { for (const [name, data] of Object.entries(unzipSync(await download(`${SYATI}/zipball/${l.sha}`)))) { const inner = name.split("/").slice(1).join("/"); if (want.has(inner) && isSame(data, l.files[inner])) got.push([inner, data]); } if (got.length !== want.size) throw new Error("The download is not whole: nothing was changed"); }
  const base = resolve(folder), at = (p: string) => { const f = resolve(base, p); if (!f.startsWith(base + sep)) throw new Error("The archive has unsafe paths"); return f; }; await keep(got.map(([p]) => at(p)));
  for (const [p, data] of got) { await mkdir(dirname(at(p)), { recursive: true }); await writeFile(at(p), data); } return { date: l.date, files: got.map(([p]) => p) };
}

/** The folder with the lists: the one of Syati, or the editor's own. */
export const withNames = (folder: string, own: string) => (folder && exists(folder, "symbols") ? folder : own);
export const listOf = (folder: string, region: string) => (REGIONS.includes(region) ? readFile(join(folder, "symbols", `${region}.txt`), "utf8").catch(() => "") : "");
/** Where the named things of the game are, in every region there is a list for: { SB4E: { name: address } }. */
export async function addresses({ folder, names }: { folder: string; names: string[] }) {
  const want = new Set(names), out: Record<string, Record<string, number>> = {};
  for (const r of REGIONS) {
    const text = await readFile(join(folder, "symbols", `${r}.txt`), "utf8").catch(() => null); if (text === null) continue; const found: Record<string, number> = out[r] = {};
    for (const line of text.split("\n")) { const i = line.lastIndexOf("="); if (i > 0 && want.has(line.slice(0, i).trim())) found[line.slice(0, i).trim()] = Number(line.slice(i + 1)) >>> 0; }
  }
  return out;
}

async function run(cmd: string[], cwd: string) {
  const p = Bun.spawn(cmd, { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true }), kill = setTimeout(() => p.kill(), 10 * 60000);
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]); clearTimeout(kill);
  return { code, log: (out + (err ? `\n${err}` : "")).replace(/\r\n/g, "\n") };
}
/** Compiles every enabled module into <output>/CustomCode_<region>.bin */
export async function build({ region, folder, modules: root, tool, output, unibuild = false }: { region: string; folder: string; modules: string; tool: string; output: string; unibuild?: boolean }) {
  if (!REGIONS.includes(region)) throw new Error("Unknown region");
  if (!existsSync(tool)) throw new Error("Choose SyatiModuleBuildTool.exe first");
  const s = await status({ folder, modules: root, tool });
  if (!s.compiler || !s.assembler || !s.linker) throw new Error("The compiler or the linker is missing from the deps folder of Syati");
  await mkdir(output, { recursive: true });
  const file = join(output, `CustomCode_${region}.bin`), before = (await stat(file).catch(() => null))?.mtimeMs || 0;
  const r = await run([tool, region, resolve(folder), resolve(root), resolve(output), ...(unibuild ? ["-u"] : [])], dirname(tool)), after = await stat(file).catch(() => null);
  return { ok: r.code === 0 && !!after && after.mtimeMs > before, log: r.log, file, size: after?.size || 0 };
}
