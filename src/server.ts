// Local HTTP server (runs in a worker): serves the interface and gives it access to files on disk.
// It listens on 127.0.0.1 only and every call must carry the token made at startup. Files can be
// written only inside folders the person picked for that (mods, Syati, save dialogs) and in the files
// of the game that is edited, one at a time, unless the settings say to keep changes apart from it.
import { chmod, cp, mkdir, open, readFile, readdir, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { assets } from "./embedded.gen.ts";
import { Backups, DEFAULT_POLICY, type BackupOp, type BackupPolicy } from "./backups.ts";
import { folderDialog, openDialog, saveDialog, revealInExplorer, openInBrowser, type FileFilter } from "./dialogs.ts";
import { DiscordPresence, type EditorActivity } from "./discord-presence.ts";
import { findDolphin, playMod } from "./dolphin.ts";
import * as syati from "./syati.ts";
import * as gle from "./gle.ts";
import { findIdes, openInIde } from "./ide.ts";
import { projectFiles, toRecycleBin, unpackMod, writeZip, type Packed } from "./mod-files.ts";
import { EditorWindows } from "./editor-windows.ts";
import { FileTypes } from "./file-assoc.ts";
import { findDropped, OpenedPaths } from "./opened-paths.ts";
import { askRecorder } from "./recorder-client.ts";
import { ReleaseUpdater } from "./updater.ts";
import packageJson from "../package.json" with { type: "json" };

declare var self: Worker;

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", map: "application/json", json: "application/json",
  png: "image/png", svg: "image/svg+xml", ico: "image/x-icon", woff2: "font/woff2", txt: "text/plain; charset=utf-8", wasm: "application/wasm",
};
const OBJECT_DB = "https://raw.githubusercontent.com/SMGCommunity/galaxydatabase/main/objectdb.json";

let settingsDir = join(process.env.APPDATA || process.env.HOME || ".", "SMGAdvancedEditor");
const settingsFile = () => join(settingsDir, "settings.json");
const discord = new DiscordPresence();
let backups = new Backups(settingsDir);
let settingsWrite: Promise<unknown> = Promise.resolve(), docsWrite: Promise<unknown> = Promise.resolve();
const readSettings = async (): Promise<Record<string, any>> => { try { return JSON.parse(await readFile(settingsFile(), "utf8")); } catch { return {}; } };
function backupPolicy(s: Record<string, any>): BackupPolicy {
  const kept = Math.max(1, Math.min(1000, Math.round(Number(s.backupsKept) || DEFAULT_POLICY.kept)));
  const mb = Math.max(100, Math.min(100_000, Math.round(Number(s.backupsMaxMb) || Math.round(DEFAULT_POLICY.space / (1024 ** 2)))));
  return { enabled: s.keepBackups !== false, kept, space: mb * 1024 ** 2 };
}
function opOf(req: Request, fallback?: string): BackupOp {
  const id = req.headers.get("x-backup-id") || undefined, raw = req.headers.get("x-backup-label");
  let label = fallback;
  if (raw) try { label = decodeURIComponent(raw); } catch { label = raw; }
  return { id, label };
}
const inXmlBackups = (path: string) => inside(path, new Set([key(join(settingsDir, "backups"))]));
async function copyTargets(from: string, to: string) {
  const list = [to], s = await stat(from).catch(() => null);
  if (s?.isDirectory()) {
    const base = resolve(from), dest = resolve(to);
    for (const e of await readdir(base, { recursive: true, withFileTypes: true })) if (e.isFile()) list.push(join(dest, relative(base, join(e.parentPath, e.name))));
  }
  return list;
}

// ---- What may be written -----------------------------------------------------------------------
const writable = new Set<string>(), games = new Set<string>(), unpacked = new Set<string>(); let intoGames = true;
const openedPaths = new OpenedPaths(); let fileTypes = new FileTypes(null);
const key = (p: string) => resolve(p).toLowerCase();
const inside = (path: string, roots: Set<string>) => { const p = key(path); for (const r of roots) if (p === r || p.startsWith(r.endsWith(sep) ? r : r + sep)) return true; return false; };
/** Is it a place for a file of a disc, inside the folder "files" of a game, or its program? */
const onDisc = (path: string) => [...games].some((g) => key(path).startsWith(join(g, "files").toLowerCase() + sep) || key(path) === key(join(g, "sys", "main.dol")));
/** file: one file is written or deleted, which can be one of the game's own. */
function checkWrite(path: string, file = false) {
  if (!path) throw new Error("No file name");
  if (inside(path, games)) { if (file && intoGames && onDisc(path)) return; throw new Error(intoGames ? "This is not a file of the game's disc: the editor leaves it as it is" : "This file belongs to the game. The settings say to keep your changes apart from it"); }
  if (!inside(path, writable) && !(file && openedPaths.mayWrite(path))) throw new Error(`The editor may not write here: ${path}`);
}
/** May an archive be written here? Beside the last ones, or where the person said; never inside what goes into it. */
async function checkArchive(to: string, from: string[]) {
  const last = (await readSettings()).exportFolder; if (!/\.zip$/i.test(to || "")) throw new Error("The file has to be a .zip"); if (from.some((p) => inside(to, new Set([key(p)])))) throw new Error("Choose another folder: this one is part of the mod itself");
  if (!last || key(last) !== key(dirname(to)) || inside(to, games)) checkWrite(to);
}
async function allowKnownFolders() {
  const s = await readSettings(); intoGames = s.keepApart !== true; backups.policy = backupPolicy(s);
  for (const g of Object.values(s.games || {}) as any[]) if (g?.root) games.add(key(g.root));
  for (const m of s.mods || []) if (m?.path && existsSync(join(m.path, "mod.json"))) writable.add(key(m.path));
  if (s.syati?.folder) writable.add(key(s.syati.folder));
  if (s.syati?.modules) writable.add(key(s.syati.modules));
}

// ---- The windows: one for each galaxy, and the main one. They tell each other what was saved -----
type Page = { id: string; home: boolean; stage: string; project: string };
type Socket = import("bun").ServerWebSocket<Page>;
let editorWindows = new EditorWindows(), updater: ReleaseUpdater;
const pages = new Set<Socket>();
const pageOf = (test: (p: Page) => boolean) => [...pages].find((w) => test(w.data));

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const bytes = (data: Uint8Array) => new Response(data as unknown as BodyInit, { headers: { "content-type": "application/octet-stream" } });

/** Writes beside the file first and then takes its place, so that a file is never left half written. */
async function writeSafely(path: string, data: Uint8Array | string | { from: string }) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  if (typeof data === "object" && "from" in data) await cp(data.from, temporary); else await writeFile(temporary, data);
  try {
    // A file that Dolphin, a scanner or another program is reading cannot be replaced for a moment; one can be marked as read-only.
    for (let n = 0; ; n++) try { await rename(temporary, path); return; } catch (e: any) {
      if (!["EPERM", "EACCES", "EBUSY"].includes(e?.code) || n >= 8) throw ["EPERM", "EACCES", "EBUSY"].includes(e?.code) ? new Error(`${path.split(/[\\/]/).pop()} could not be written: another program is using it (is the game running in Dolphin?) or the folder is protected`) : e;
      if (!n) await chmod(path, 0o666).catch(() => {}); await Bun.sleep(60 * (n + 1));
    }
  } finally { await rm(temporary, { force: true }).catch(() => {}); }
}
/** Folders of a game that hold nothing after a file was deleted are taken away too. */
async function withoutEmpty(path: string) { for (let dir = dirname(resolve(path)); onDisc(dir); dir = dirname(dir)) try { await rmdir(dir); } catch { return; } }

async function sameBytes(a: string, b: string) {
  const [x, y] = await Promise.all([open(a), open(b)].map((p) => p.catch(() => null))); try {
    if (!x || !y || (await x.stat()).size !== (await y.stat()).size) return false; const p = Buffer.allocUnsafe(1 << 20), q = Buffer.allocUnsafe(1 << 20);
    for (let at = 0; ;) { const [m, n] = await Promise.all([x.read(p, 0, p.length, at), y.read(q, 0, q.length, at)]); if (m.bytesRead !== n.bytesRead || !p.subarray(0, m.bytesRead).equals(q.subarray(0, n.bytesRead))) return false; if (!m.bytesRead) return true; at += m.bytesRead; }
  } finally { await x?.close(); await y?.close(); }
}
// Ports no browser opens, because other services use them: a window would stay empty.
const BLOCKED = new Set([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
function start(token: string, tries = 0) {
  const server = Bun.serve<Page>({
    hostname: "127.0.0.1", port: 0, maxRequestBodySize: 1024 * 1024 * 1024, idleTimeout: 255,
    // What one page says is heard by the others, or only by the one it names.
    websocket: {
      open(w) { pages.add(w); }, close(w) { pages.delete(w); },
      message(w, text) {
        const m = JSON.parse(String(text)); if (m.type === "here") { Object.assign(w.data, { home: !!m.home, stage: String(m.stage || ""), project: String(m.project || "") }); return; }
        for (const o of pages) if (o !== w && (!m.to || o.data.id === m.to)) o.send(String(text));
      },
    },
    async fetch(req, server) {
      const url = new URL(req.url), path = url.pathname;
      if (path === "/news") {
        if (url.searchParams.get("t") !== token) return json({ error: "Invalid token" }, 403);
        return server.upgrade(req, { data: { id: url.searchParams.get("id") || crypto.randomUUID(), home: false, stage: "", project: "" } }) ? undefined as any : json({ error: "Not a socket" }, 400);
      }
      if (path.startsWith("/api/")) {
        if (req.headers.get("x-token") !== token) return json({ error: "Invalid token" }, 403);
        try { return await api(req, url); } catch (err) { return json({ error: String((err as Error)?.message || err) }, 500); }
      }
      const name = path === "/" ? "index.html" : decodeURIComponent(path.slice(1)), file = assets[name];
      if (!file) return new Response("Not found", { status: 404 });
      return new Response(Bun.file(file), { headers: { "content-type": MIME[name.split(".").pop() || ""] || "application/octet-stream", "cache-control": "no-cache" } });
    },
  });
  if (BLOCKED.has(server.port!) && tries < 20) { start(token, tries + 1); void server.stop(true); return; }
  self.postMessage({ type: "ready", port: server.port });
}

async function api(req: Request, url: URL): Promise<Response> {
  const route = url.pathname.slice(5), path = url.searchParams.get("path") || "";
  const post = () => { if (req.method !== "POST") throw new Error("POST required"); };
  switch (route) {
    case "info": return json({ version: packageJson.version, settingsDir, modsFolder: join(process.env.USERPROFILE || process.env.HOME || ".", "Documents", "Galaxy mods"), dolphin: findDolphin((await readSettings()).dolphin), open: openedPaths.waiting.splice(0) });
    case "settings": {
      if (req.method === "GET") return json(await readSettings());
      const patch = await req.json();
      settingsWrite = settingsWrite.catch(() => {}).then(async () => writeSafely(settingsFile(), JSON.stringify({ ...(await readSettings()), ...patch }, null, 2)));
      await settingsWrite; await allowKnownFolders(); if ("discordActivity" in patch) discord.setEnabled(patch.discordActivity !== false);
      if ("backupsKept" in patch || "backupsMaxMb" in patch) await backups.prune();
      return json({ ok: true });
    }
    // ---- New versions of the editor, from its releases on GitHub (only the built program can take the place of itself)
    case "updates": return json(req.method === "POST" ? updater.startDownload() : await updater.check()); // the download goes on by itself: update-progress follows it
    case "update-progress": return json(updater.progress());
    case "update-apply": { post(); if (editorWindows.count) return json({ error: "Close the windows of the galaxies first, then install the update from here." }, 409); return json(await updater.apply()); }
    case "release-notes": return json(req.method === "POST" ? await updater.markNotesShown() : await updater.installedNotes());
    case "version-notes": return json(await updater.versionNotes());
    // ---- Windows: the one that already shows this galaxy comes to the front, otherwise a new one opens
    case "window": {
      post(); const { stage = "", project = "", game = "", go = "", id } = await req.json(), there = pageOf((p) => p.id !== id && (stage ? p.stage === stage && key(p.project || ".") === key(project || ".") : p.home));
      if (there) { there.send(JSON.stringify({ type: "front", go })); return json({ there: true }); }
      const target = new URL("/", url.origin), launch = crypto.randomUUID(); target.searchParams.set("t", req.headers.get("x-token")!);
      for (const [k, v] of Object.entries({ stage, project, game, go, launch })) if (v) target.searchParams.set(k, String(v));
      return json({ ...editorWindows.open(target.href, () => { for (const o of pages) if (o.data.id === id) o.send(JSON.stringify({ type: "gone", launch })); }), launch });
    }
    // ---- Files
    case "read": {
      const s = await stat(path).catch(() => null);
      if (!s?.isFile()) return new Response(null, { status: 204 });
      const first = Number(url.searchParams.get("first")); if (first > 0) return bytes(new Uint8Array(await Bun.file(path).slice(0, first).arrayBuffer()));
      return bytes(new Uint8Array(await readFile(path)));
    }
    case "write": { post(); checkWrite(path, true); const data = new Uint8Array(await req.arrayBuffer()); if (!inXmlBackups(path)) await backups.keep([path], opOf(req)); await writeSafely(path, data); return json({ ok: true }); }
    case "list": {
      const deep = url.searchParams.get("deep") === "1", dir = resolve(path);
      const list = await readdir(dir, { withFileTypes: true, recursive: deep }).catch(() => []);
      return json(await Promise.all(list.map(async (e) => { const full = join(e.parentPath, e.name), s = e.isFile() ? await stat(full).catch(() => null) : null; return { path: relative(dir, full).replaceAll("\\", "/"), dir: e.isDirectory(), size: s?.size || 0, time: s?.mtimeMs || 0 }; })));
    }
    case "exists": return json({ exists: existsSync(path) });
    case "delete": {
      post(); checkWrite(path, true); if (writable.has(key(path))) throw new Error("This folder cannot be removed from here"); const ofGame = inside(path, games); if (ofGame && (await stat(path).catch(() => null))?.isDirectory()) throw new Error("A folder of the game is never removed"); if (!inside(path, writable) && !ofGame && !(await stat(path).catch(() => null))?.isFile()) throw new Error("Only a file can be removed here");
      if (!inXmlBackups(path)) await backups.keep([path], opOf(req));
      await rm(path, { recursive: !ofGame, force: true }); if (ofGame) await withoutEmpty(path); else if (/[\\/]scripts[\\/][^\\/]+[\\/][^\\/]+$/i.test(path)) await rmdir(dirname(path)).catch(() => {}); // the folder of a pack goes with its last file
      return json({ ok: true });
    }
    case "make-folder": { post(); const { path } = await req.json(); checkWrite(path); await mkdir(path, { recursive: true }); return json({ ok: true }); }
    case "copy": { post(); const { from, to } = await req.json(), one = (await stat(from)).isFile(); checkWrite(to, one); if (!inXmlBackups(to)) await backups.keep(one ? [to] : await copyTargets(from, to), opOf(req)); if (one) await writeSafely(to, { from }); else { await mkdir(dirname(to), { recursive: true }); await cp(from, to, { recursive: true, force: true }); } return json({ ok: true }); }
    // ---- Backups of everything the editor writes over or deletes
    case "backups": return json({ backups: await backups.list(), folder: backups.folder, policy: backups.policy });
    case "backup-restore": {
      post(); const { id, files } = await req.json() as { id: string; files?: string[] | null };
      const checkRestore = (p: string) => {
        if (!p) throw new Error("No file name");
        if (inside(p, new Set([key(backups.folder)]))) throw new Error("Cannot restore into the backups folder");
        if (inside(p, games) && !onDisc(p)) throw new Error("This is not a file of the game's disc: the editor leaves it as it is");
      };
      return json(await backups.restore(id, files || null, {
        check: checkRestore,
        write: async (p, from) => { await writeSafely(p, { from }); if (basename(p).toLowerCase() === "mod.json" && !inside(dirname(p), games)) writable.add(key(dirname(p))); },
        remove: async (p) => { await rm(p, { force: true }); if (onDisc(p)) await withoutEmpty(p); },
      }));
    }
    case "backup-delete": { post(); const { id } = await req.json(); return json(await backups.remove(String(id || ""))); }
    case "backups-clear": { post(); return json(await backups.clear()); }
    // Which pairs of files have the same bytes: a disc is compared without sending it to the interface.
    case "same": { post(); const { pairs } = await req.json() as { pairs: [string, string][] }, out: boolean[] = []; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < pairs.length) { const n = i++; out[n] = await sameBytes(...pairs[n]); } })); return json({ same: out }); }
    // ---- Windows dialogs; what is picked to save into becomes writable
    case "open-dialog": { const { filters, title, many } = await req.json() as { filters: FileFilter[]; title?: string; many?: boolean }, p = await openDialog(filters, title, many); return json(many ? { paths: p ? p.split("\n").map((x) => x.trim()).filter(Boolean) : [] } : { path: p }); }
    case "save-dialog": { const { filters, name, title } = await req.json() as any; const p = await saveDialog(filters, name, title); if (p) writable.add(key(p)); return json({ path: p }); }
    case "folder-dialog": { const { title, initial, write } = await req.json() as any; const p = await folderDialog(title, initial); if (p && write) writable.add(key(p)); return json({ path: p }); }
    // ---- Files opened by themselves, wherever they are
    case "open-paths": { post(); return json(await openedPaths.open(((await req.json()).paths as unknown[]).map(String).slice(0, 500))); }
    case "find-dropped": { post(); return json({ paths: await findDropped((await req.json()).list) }); }
    case "file-types": { if (req.method === "POST") { const { on, all } = await req.json(); return json(await fileTypes.set(!!on, !!all)); } return json(await fileTypes.status()); }
    case "reveal": { post(); revealInExplorer((await req.json()).path); return json({ ok: true }); }
    case "open-url": { post(); return json({ ok: openInBrowser((await req.json()).url) }); }
    // ---- Pictures the interface drew of galaxies and objects, kept between runs
    case "preview": {
      const name = url.searchParams.get("name") || ""; if (!/^[\w-]+\/[\w-]+$/.test(name)) throw new Error("Bad picture name");
      const file = join(settingsDir, "previews", `${name}.webp`);
      if (req.method === "POST") { await writeSafely(file, new Uint8Array(await req.arrayBuffer())); return json({ ok: true }); }
      return existsSync(file) ? new Response(Bun.file(file), { headers: { "content-type": "image/webp" } }) : new Response(null, { status: 204 });
    }
    case "clear-previews": { post(); await rm(join(settingsDir, "previews"), { recursive: true, force: true }); return json({ ok: true }); }
    // ---- Mods
    case "create-mod": {
      post(); const { path: folder, info } = await req.json(), root = resolve(folder);
      if (inside(root, games)) throw new Error("Choose a folder outside the game's own");
      if (existsSync(join(root, "mod.json"))) throw new Error("There is already a mod in this folder");
      await backups.keep([join(root, "mod.json")], opOf(req, `Create mod ${info?.name || basename(root)}`));
      await mkdir(join(root, "files"), { recursive: true }); await writeSafely(join(root, "mod.json"), JSON.stringify(info, null, 2));
      writable.add(key(root)); return json({ path: root });
    }
    case "open-mod": {
      post(); const root = resolve((await req.json()).path), file = join(root, "mod.json");
      if (!existsSync(file)) return json({ error: "There is no mod in this folder (mod.json is missing)" }, 404);
      if (!inside(root, games)) writable.add(key(root));
      return json({ path: root, info: JSON.parse(await readFile(file, "utf8")) });
    }
    // A mod described by a Riivolution XML: only the XML and the folders it names may be written.
    case "open-xml": {
      post(); const { path: file, places } = await req.json(), xml = resolve(file), root = /^riivolution$/i.test(dirname(xml).split(/[\\/]/).pop() || "") ? dirname(dirname(xml)) : dirname(xml);
      if (!/\.xml$/i.test(xml) || !existsSync(xml)) return json({ error: "The XML file was not found" }, 404);
      const backup = join(settingsDir, "backups", xml.split(/[\\/]/).pop()!.replace(/\.xml$/i, "").replace(/[^\w-]+/g, "_") + "_" + Bun.hash(key(xml)).toString(36));
      for (const p of (places || []) as string[]) if (inside(p, new Set([key(root)])) && key(p) !== key(root)) writable.add(key(p));
      writable.add(key(backup)); return json({ path: xml, text: await readFile(xml, "utf8"), backup });
    }
    case "export-mod": {
      // The folder of the mod, laid out for an SD card: riivolution/<id>.xml and <id>/files.
      post(); const { mod, to, id, xml, files, places = [], replace, saves, zip, readme } = await req.json();
      if (!/^[\w-]+$/.test(id) || /^(riivolution|con|nul|aux|prn)$/i.test(id)) throw new Error("The mod's folder name can only have letters, digits, - and _");
      // The same in one file, to share.
      if (zip) {
        await checkArchive(to, files ? places : [mod]); if (existsSync(to) && !replace) return json({ exists: resolve(to) });
        await backups.keep([resolve(to)], opOf(req, `Export ${id}.zip`));
        const list: Packed[] = files ? (files as { path: string; abs: string }[]).filter((f) => !f.path.split("/").includes("..")).map((f) => ({ path: `${id}/${f.path}`, abs: f.abs })) : (await projectFiles(join(mod, "files"), id));
        return json({ ok: true, path: resolve(to), size: await writeZip(resolve(to), [{ path: `riivolution/${id}.xml`, text: xml }, ...(readme ? [{ path: "How to play.txt", text: readme }] : []), ...list, ...(saves ? [{ path: `${id}/saves` }] : [])]) });
      }
      const out = resolve(to), dest = join(out, id), last = (await readSettings()).exportFolder;
      if (!last || key(last) !== key(out) || inside(out, games)) checkWrite(out); // the folder of the last export stays allowed after a restart
      // The folder is written from scratch: never where the mod itself or a game is.
      const near = (a: string, b: string) => inside(a, new Set([key(b)])) || inside(b, new Set([key(a)])), xmlFile = join(out, "riivolution", `${id}.xml`), own = files ? [...(places as string[]), ...files.map((f: any) => f.abs)] : [join(mod, "files"), join(mod, "mod.json")];
      if ([...own, ...games].some((p) => near(dest, p)) || own.some((p) => key(p) === key(xmlFile))) throw new Error("Choose another folder: here the copy would overwrite the mod itself or the game");
      if (existsSync(dest) && !replace) return json({ exists: dest });
      const targets = files ? [dest, ...(files as { path: string; abs: string }[]).filter((f) => !f.path.split("/").includes("..")).map((f) => join(dest, f.path)), xmlFile] : [...(await copyTargets(join(mod, "files"), dest)), xmlFile];
      await backups.keep(targets, opOf(req, `Export mod ${id}`));
      const partial = `${dest}.${crypto.randomUUID().slice(0, 8)}.tmp`;
      try {
        if (files) for (const f of files as { path: string; abs: string }[]) { if (f.path.split("/").includes("..")) continue; const at = join(partial, f.path); await mkdir(dirname(at), { recursive: true }); await cp(f.abs, at); }
        else await cp(join(mod, "files"), partial, { recursive: true });
        if (saves) await mkdir(join(partial, "saves"), { recursive: true }); // Riivolution writes the save files of the mod here
        await rm(dest, { recursive: true, force: true }); await rename(partial, dest);
      } finally { await rm(partial, { recursive: true, force: true }); }
      await writeSafely(xmlFile, xml);
      return json({ ok: true, path: out });
    }
    // A whole mod in one file: everything needed to go on with it on another computer.
    case "pack-mod": {
      post(); const { path: from, to, replace } = await req.json(), root = resolve(from), info = JSON.parse(await readFile(join(root, "mod.json"), "utf8")); await checkArchive(to, [root]);
      if (existsSync(to) && !replace) return json({ exists: resolve(to) }); await backups.keep([resolve(to)], opOf(req, `Pack mod ${info.name || basename(root)}`)); return json({ ok: true, path: resolve(to), size: await writeZip(resolve(to), await projectFiles(root, info.name || root.split(/[\\/]/).pop()!)) });
    }
    // An archive that was chosen (its path) or dropped on the window (its bytes) becomes a folder of mods.
    case "unpack-mod": {
      post(); const file = url.searchParams.get("file"), into = resolve(url.searchParams.get("into") || ""), name = file || url.searchParams.get("name") || "Mod.zip"; if (inside(into, games)) throw new Error("Choose a folder outside the game's own");
      const made = await unpackMod(new Uint8Array(file ? await readFile(file) : await req.arrayBuffer()), name, join(into, ".import")); unpacked.add(key(made.path)); return json(made);
    }
    // It stays apart until it is known what it is: then it goes among the mods, or away again.
    case "unpacked": {
      post(); const { path: from, keep } = await req.json(); if (!unpacked.delete(key(from))) throw new Error("This folder was not unpacked by the editor"); const stage = dirname(resolve(from)); let to: string | null = null;
      if (keep) { const into = dirname(stage), title = resolve(from).slice(stage.length + 1); to = join(into, title); for (let n = 2; existsSync(to); n++) to = join(into, `${title} ${n}`); await rename(from, to); writable.add(key(to)); } else await rm(from, { recursive: true, force: true });
      await rmdir(stage).catch(() => {}); return json({ path: to });
    }
    // Only the folder of a mod made here, and never for good.
    case "trash-mod": {
      post(); const root = resolve((await req.json()).path); if (inside(root, games) || !existsSync(join(root, "mod.json"))) throw new Error("This is not the folder of a mod");
      const info = JSON.parse(await readFile(join(root, "mod.json"), "utf8")); if (info.own) throw new Error("This is not the folder of a mod");
      checkWrite(root); await backups.keep([root], opOf(req, `Delete mod ${info.name || basename(root)}`)); await toRecycleBin(root); writable.delete(key(root)); return json({ ok: true });
    }
    case "play": { post(); const body = await req.json(); const s = await readSettings(); return json(await playMod(body, s.dolphin, settingsDir, s.discordActivity === false)); }
    // ---- What the player does in Dolphin, for ghosts
    case "recorder": return json(process.platform === "win32" ? await askRecorder({ type: url.searchParams.has("keep") ? "keep" : "status" }) : { state: "failed", game: "What is played in Dolphin can only be recorded on Windows.", now: null, takes: [] });
    case "recorder-take": {
      const { about, anims, seen, anim, pad } = await askRecorder({ type: "take", take: Number(url.searchParams.get("id")) }), head = new TextEncoder().encode(JSON.stringify({ about, anims, seen: seen.length, anim: anim.length, pad: pad?.length || 0 })), at = (head.length + 7) & ~3;
      const out = new Uint8Array(at + seen.byteLength + anim.byteLength + (pad?.length || 0)); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); out.set(new Uint8Array(seen.buffer), at); out.set(new Uint8Array(anim.buffer), at + seen.byteLength); if (pad) out.set(pad, at + seen.byteLength + anim.byteLength); return bytes(out);
    }
    // ---- What the person wrote about the objects of the games
    case "object-docs": {
      const file = join(settingsDir, "object-descriptions.json");
      if (req.method === "POST") { const docs = await req.json(); if (!docs || typeof docs !== "object" || Array.isArray(docs)) throw new Error("Bad descriptions"); docsWrite = docsWrite.catch(() => {}).then(async () => { await backups.keep([file], opOf(req, "Save object descriptions")); await writeSafely(file, JSON.stringify(docs, null, 2)); }); await docsWrite; return json({ ok: true }); }
      return existsSync(file) ? new Response(Bun.file(file), { headers: { "content-type": "application/json" } }) : json({});
    }
    // ---- Object database of the community, downloaded only when asked for
    case "object-db": {
      const cache = join(settingsDir, "objectdb.json");
      if (url.searchParams.get("sync") === "1") {
        const res = await fetch(OBJECT_DB, { headers: { "user-agent": "level-editor" } });
        if (!res.ok) throw new Error(`The object database could not be downloaded (HTTP ${res.status})`);
        const text = await res.text(), db = JSON.parse(text);
        if (!Array.isArray(db.Objects) || !Array.isArray(db.Classes)) throw new Error("The downloaded object database is not valid");
        await writeSafely(cache, text);
      }
      return existsSync(cache) ? new Response(Bun.file(cache), { headers: { "content-type": "application/json" } }) : json(null);
    }
    // ---- Syati
    case "discord-activity": {
      if (req.method === "GET") return json(discord.status);
      const body = await req.json() as EditorActivity; if (typeof body.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(body.id)) throw new Error("Invalid activity window");
      if (req.method === "DELETE") discord.remove(body.id); else discord.update({ id: body.id, mode: body.mode === "editing" ? "editing" : "home", file: String(body.file || ""), detail: String(body.detail || ""), focused: body.focused === true });
      return json(discord.status);
    }
    // ---- Code: Syati and the code editor of the person
    case "ides": return json(findIdes((await readSettings()).ide?.path));
    case "open-ide": { post(); const b = await req.json(); return json(openInIde(b.id, (await readSettings()).ide?.path || "", b)); }
    case "syati-status": return json(await syati.status(await req.json()));
    case "syati-modules": return json(await syati.modules((await req.json()).modules));
    case "syati-within": return json(await syati.within((await req.json()).places));
    case "syati-toggle": { post(); const b = await req.json(); checkWrite(b.modules); await backups.keep([join(b.modules, ".moduleignore")], opOf(req, `${b.on ? "Enable" : "Disable"} module ${b.folder}`)); await syati.toggle(b.modules, b.folder, b.on); return json({ ok: true }); }
    case "syati-create": {
      post(); const b = await req.json(); checkWrite(b.modules);
      const id = String(b.name || "").replace(/[^A-Za-z0-9_]/g, ""), dir = id ? join(b.modules, id) : "";
      if (/^[A-Za-z_]/.test(id) && !existsSync(dir)) await backups.keep([join(dir, "ModuleInfo.json"), ...(b.sample === "object" ? [join(dir, "include", `${id}.h`), join(dir, "source", `${id}.cpp`)] : [join(dir, "source", "Main.cpp")])], opOf(req, `Create module ${b.name}`));
      return json(await syati.create(b.modules, b));
    }
    case "syati-install": { post(); const b = await req.json(); checkWrite(b.to); return json(await syati.install(b.source, b.to)); }
    case "syati-setup": { post(); const b = await req.json(); checkWrite(b.folder); return json(await syati.setup(b.folder)); }
    case "syati-library": return json(await syati.library(join(settingsDir, "syati-modules.json"), url.searchParams.get("sync") === "1"));
    case "syati-libraries": { const folders = req.method === "GET" ? [] : ((await req.json()).folders as string[]); return json(await syati.getLibraries(folders, settingsDir, join(settingsDir, "syati-modules.json"))); }
    case "syati-addresses": { const b = await req.json(); return json(await syati.addresses({ folder: syati.withNames(b.folder, settingsDir), names: b.names })); }
    case "syati-names": if (req.method === "POST") return json(await syati.getNames(settingsDir)); return new Response(await syati.listOf(syati.withNames(url.searchParams.get("folder") || "", settingsDir), url.searchParams.get("region") || ""), { headers: { "content-type": "text/plain; charset=utf-8" } });
    case "syati-headers": if (req.method === "POST") return json(await syati.getHeaders(settingsDir)); return json(await syati.headerFiles(url.searchParams.get("folder") || "", settingsDir));
    case "syati-newer": { // is what was downloaded still what Syati's page has?
      const cache = join(settingsDir, "syati-latest.json"); if (req.method === "GET") { const at = syati.placeOf(url.searchParams.get("folder") || "", settingsDir); return json(at ? { ...(await syati.newer(at, cache, url.searchParams.get("again") === "1")), own: at === settingsDir } : null); }
      post(); const at = syati.placeOf((await req.json()).folder || "", settingsDir); if (!at) throw new Error("There is no Syati here yet"); const own = at === settingsDir; if (!own) checkWrite(at); return json(await syati.update(at, cache, async (l) => { if (!own) await backups.keep(l, opOf(req, "Update Syati")); }));
    }
    case "syati-sources": return json(await syati.sources((await req.json()).path));
    case "syati-build": { post(); const b = await req.json(); checkWrite(b.output); await backups.keep([join(b.output, `CustomCode_${b.region}.bin`)], opOf(req, `Build Syati code (${b.region})`)); return json(await syati.build(b)); }
    // ---- Galaxy Level Engine
    case "gle": { if (req.method === "GET") return json(gle.status(settingsDir)); const b = await req.json(); return json(await gle.fetchRelease(settingsDir, b.file)); }
  }
  return json({ error: `Unknown call: ${route}` }, 404);
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m?.type === "stop") { discord.dispose(); return; }
  // The first window was closed: the others still need the server.
  if (m?.type === "owner-closed") { await editorWindows.whenIdle(); discord.dispose(); self.postMessage({ type: "windows-closed" }); return; }
  if (m?.type !== "start") return;
  try { editorWindows = new EditorWindows(m.windowCommand || null); if (m.settingsDir) settingsDir = m.settingsDir; backups = new Backups(settingsDir); for (const w of m.writable || []) writable.add(key(w)); await mkdir(settingsDir, { recursive: true }); await allowKnownFolders(); updater = new ReleaseUpdater(packageJson.version, m.updateExecutable || null, settingsDir); void updater.cleanup(); openedPaths.waiting = m.open || []; fileTypes = new FileTypes(process.platform === "win32" ? m.updateExecutable || null : null); void fileTypes.renew().catch(() => {}); start(m.token); discord.setEnabled((await readSettings()).discordActivity !== false); }
  catch (err) { self.postMessage({ type: "error", message: String((err as Error)?.message || err) }); }
};
