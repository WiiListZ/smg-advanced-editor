// Files and folders opened by themselves: what is in them, where a dropped one is on the disk, and what the
// editor may write there. Windows does not tell a page where something dropped on it comes from: it is looked
// for where it can have been dragged from, and only counts when its content is the same.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";

export interface FoundFile { path: string; size: number; time: number }
export interface Opened { path: string; dir: boolean; files: FoundFile[]; /** There was more than what is listed. */ more?: boolean }
export interface Dropped { name: string; dir?: boolean; size?: number; hash?: string; /** Names in a folder. */ children?: string[] }

/** Files of the game: the only ones written beside something that was opened. */
const GAME_FILE = /\.(arc|bdl|bmd|bmt|bck|btk|btp|brk|bpk|bva|bas|kcl|pa|bcsv|bcam|banmt|tbl|canm|msbt|msbf|bmg|bti|tpl|brlyt|brlan|brfnt|jpc|gst|ast|thp|aw)$/i, TABLE = /[\\/]jmp[\\/]/i;
const SKIP = /^(node_modules|\.git|\$recycle\.bin|system volume information|windows)$/i, MOST = 20000, DEEP = 9;
const key = (p: string) => resolve(p).toLowerCase();

async function walk(root: string, deep: boolean) {
  const files: FoundFile[] = []; let more = false;
  const look = async (dir: string, lead: string, depth: number) => {
    const list = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const e of list) { if (files.length >= MOST) { more = true; return; } if (e.isFile()) { const s = await stat(join(dir, e.name)).catch(() => null); files.push({ path: lead + e.name, size: s?.size || 0, time: s?.mtimeMs || 0 }); } }
    if (deep) for (const e of list) if (e.isDirectory() && !SKIP.test(e.name)) { if (depth >= DEEP || more) { more = true; return; } await look(join(dir, e.name), `${lead}${e.name}/`, depth + 1); }
  };
  await look(root, "", 0); return { files, more };
}
export class OpenedPaths {
  #files = new Set<string>(); #folders = new Set<string>();
  /** What was asked for with a double click, given once to the window. */
  waiting: string[] = [];
  /** Lists what was opened: all that is in a folder, or what lies beside a file. From now on it can be written. */
  async open(paths: string[]): Promise<Opened[]> {
    const out: Opened[] = [];
    for (const p of paths) {
      const path = resolve(p), s = await stat(path).catch(() => null); if (!s) throw new Error(`${basename(p)} is not there any more`);
      if (s.isDirectory()) { out.push({ path, dir: true, ...(await walk(path, true)) }); this.#folders.add(key(path)); } else { out.push({ path, dir: false, files: (await walk(dirname(path), false)).files }); this.#files.add(key(path)); }
    }
    return out;
  }
  /** Files of the game that were opened, those beside them and those in the opened folders. */
  mayWrite(path: string) {
    if (!GAME_FILE.test(path) && !TABLE.test(path)) return false; const p = key(path); if (this.#files.has(p)) return true;
    for (const f of this.#files) if (dirname(f) === dirname(p)) return true; for (const f of this.#folders) if (p.startsWith(f.endsWith(sep) ? f : f + sep)) return true; return false;
  }
}

async function hashOf(path: string) { const h = createHash("sha256"); for await (const part of createReadStream(path)) h.update(part as Buffer); return h.digest("hex"); }
/** The things selected in the open Explorer windows, and the folders these show (after a >). */
async function explorer(): Promise<string[]> {
  if (process.platform !== "win32") return [];
  const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8;$s=New-Object -ComObject Shell.Application;foreach($w in $s.Windows()){try{foreach($i in $w.Document.SelectedItems()){$i.Path};'>'+$w.Document.Folder.Self.Path}catch{}};'>'+[Environment]::GetFolderPath('Desktop')";
  const p = Bun.spawn(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], { stdout: "pipe", stderr: "ignore", windowsHide: true }), t = setTimeout(() => p.kill(), 8000);
  const text = await new Response(p.stdout).text().catch(() => ""); clearTimeout(t); return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}
/** Where dropped things are on the disk; null for the ones that were not found. */
export async function findDropped(list: Dropped[], look: () => Promise<string[]> = explorer, home = process.env.USERPROFILE || ""): Promise<(string | null)[]> {
  const seen = await look().catch(() => []), chosen = seen.filter((l) => !l.startsWith(">")), folders = [...seen.filter((l) => l.startsWith(">")).map((l) => l.slice(1)), ...(home ? ["Desktop", "Downloads", "Documents"].map((d) => join(home, d)) : [])];
  return Promise.all(list.map(async (d) => {
    if (basename(d.name) !== d.name || d.name === ".." ) return null; const same = (p: string) => basename(p).toLowerCase() === d.name.toLowerCase(), tried = new Set<string>();
    for (const p of [...chosen.filter(same), ...folders.map((f) => join(f, d.name))]) {
      if (!/^([a-z]:\\|\\\\|\/)/i.test(p) || tried.has(key(p))) continue; tried.add(key(p)); const s = await stat(p).catch(() => null); if (!s || s.isDirectory() !== !!d.dir) continue;
      if (d.dir) { const names = (await readdir(p).catch(() => [])).sort(), want = [...(d.children || [])].sort(); if (names.length === want.length && names.every((n, i) => n === want[i])) return p; } else if (s.size === d.size && (await hashOf(p).catch(() => "")) === d.hash) return p;
    }
    return null;
  }));
}
/** What the program was started with: the files and folders that are there. */
export const pathsIn = (args: string[], exists: (p: string) => boolean) => { const at = args.indexOf("--window-url"); return args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1)).map((a) => resolve(a.replace(/"$/, ""))).filter(exists); };
