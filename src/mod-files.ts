// Mods as one file: a .zip to share or to keep, and what others packed (.zip, .7z) unpacked into a folder.
import { existsSync, statSync } from "node:fs";
import { mkdir, open, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { Zip, ZipDeflate, ZipPassThrough, unzipSync } from "fflate";
import { is7z, un7z } from "./sevenzip.ts";

/** What goes into the archive: a file on the disk, some text, or (neither) an empty folder. */
export type Packed = { path: string; abs?: string; text?: string };

/** Writes a .zip, file by file. It takes the place of an older one only when it is whole. */
export async function writeZip(to: string, list: Packed[]) {
  await mkdir(dirname(to), { recursive: true }); const partial = `${to}.${crypto.randomUUID().slice(0, 8)}.tmp`, out = await open(partial, "w"); let size = 0, bad: Error | null = null;
  try {
    const parts: Uint8Array[] = [], zip = new Zip((e, d) => { if (e) bad = e; else parts.push(d); }), flush = async () => { while (parts.length) { const d = parts.shift()!; size += d.length; await out.write(d); } if (bad) throw bad; if (size > 0xfff00000) throw new Error("The mod is too large for a .zip file (4 GB)"); };
    for (const f of list) {
      const data = f.abs ? new Uint8Array(await readFile(f.abs)) : new TextEncoder().encode(f.text || ""), name = f.abs || f.text !== undefined ? f.path : `${f.path.replace(/\/+$/, "")}/`;
      // Music and films do not get smaller, and most archives of the game are packed already.
      const e = /\.(ast|thp|webp|png|zip)$/i.test(name) || !data.length ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 4 }); e.mtime = f.abs ? new Date(Math.max(statSync(f.abs).mtimeMs, 315619200000)) : new Date(); zip.add(e); e.push(data, true); await flush();
    }
    zip.end(); await flush(); await out.close(); await rename(partial, to); return size;
  } finally { await out.close().catch(() => {}); await rm(partial, { force: true }).catch(() => {}); }
}

/** Every file of a mod of this editor, under one folder with its name: what it needs to be worked on elsewhere. */
export async function projectFiles(root: string, name: string): Promise<Packed[]> {
  const top = safeName(name), out: Packed[] = [];
  for (const e of await readdir(root, { recursive: true, withFileTypes: true })) if (e.isFile()) { const abs = join(e.parentPath, e.name), path = relative(root, abs).replaceAll("\\", "/"); if (!/^(saves|before-gle)\//i.test(path) && !/\.tmp$/i.test(path)) out.push({ path: `${top}/${path}`, abs }); }
  return out;
}
/** A name that Windows takes for a folder. */
export const safeName = (s: string) => s.replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80) || "Mod";

const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i, DISC = /^(riivolution|files|sys|disc|StageData|ObjectData|LocalizeData|LayoutData|AudioRes|ParticleData|MovieData|SystemData|MapPartsData|ScenarioData|DemoData|LightData|CustomCode)$/i;
/** Unpacks an archive into a new folder inside `into`, which gets the name of the archive. Returns the folder. */
export async function unpackMod(data: Uint8Array, fileName: string, into: string) {
  const seven = is7z(data); if (!seven && !(data[0] === 0x50 && data[1] === 0x4b)) throw new Error(/^Rar!/.test(String.fromCharCode(...data.subarray(0, 4))) ? "This is a .rar archive, which the editor cannot read. Unpack it with the program you use for it, then import the folder." : "This is not a .zip or .7z archive.");
  let files: Record<string, Uint8Array>; try { files = seven ? un7z(data) : unzipSync(data, { filter: (f) => !JUNK.test(f.name) }); } catch (e) { throw new Error(`The archive could not be read (${String((e as Error).message || e)}). Unpack it with another program, then import the folder.`); }
  let list = Object.entries(files).map(([n, d]) => [n.replaceAll("\\", "/").replace(/^(\.?\/)+/, ""), d] as [string, Uint8Array]).filter(([n]) => n && !n.endsWith("/") && !JUNK.test(n)); if (!list.length) throw new Error("The archive is empty.");
  // One folder around everything is not needed: the new folder takes its place.
  let title = basename(fileName).replace(/\.(zip|7z)$/i, ""); const tops = new Set(list.map(([n]) => n.split("/")[0])), top = [...tops][0]; if (tops.size === 1 && !DISC.test(top) && list.every(([n]) => n.includes("/"))) { list = list.map(([n, d]) => [n.slice(top.length + 1), d]); title = top; }
  title = safeName(title); let dir = join(into, title); for (let n = 2; existsSync(dir); n++) dir = join(into, `${title} ${n}`);
  const base = resolve(dir); for (const [n] of list) if (!resolve(base, n).startsWith(base + sep) || /(^|\/)\.\.(\/|$)|^[a-z]:/i.test(n)) throw new Error("The archive has unsafe paths: it was not unpacked.");
  try { for (const [n, d] of list) { const p = join(base, n); await mkdir(dirname(p), { recursive: true }); await writeFile(p, d); } } catch (e) { await rm(base, { recursive: true, force: true }).catch(() => {}); throw e; }
  return { path: base, files: list.length };
}

/** Moves a folder to the Recycle Bin. */
export async function toRecycleBin(path: string) {
  if (process.platform !== "win32") throw new Error("The Recycle Bin is only there on Windows. Delete the folder by hand.");
  const p = Bun.spawn(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "$ErrorActionPreference='Stop'; Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($env:SMG_TRASH,'OnlyErrorDialogs','SendToRecycleBin')"], { env: { ...process.env, SMG_TRASH: path }, stdout: "ignore", stderr: "pipe", windowsHide: true });
  const [text, code] = await Promise.all([new Response(p.stderr).text(), p.exited]); if (code || existsSync(path)) throw new Error(`The folder could not be moved to the Recycle Bin${text ? `: ${text.trim().split(/\r?\n/)[0].slice(0, 200)}` : ". Is a file of it open in another program?"}`);
}
