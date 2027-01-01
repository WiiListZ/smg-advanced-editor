// Double click in Windows: the files of the game that the editor can open belong to it. Everything is written
// under HKCU\Software\Classes, for this person only, and can be taken back. The
// editor is in their "Open with" list; files that another program opens become its own only when asked (all).
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLASSES = "HKEY_CURRENT_USER\\Software\\Classes", APP = `${CLASSES}\\Applications\\SMGAdvancedEditor.exe`, NAME = "SMG Advanced Editor";
/** One kind for each extension, so that the "Type" column of Explorer says what the file is. */
export const TYPES: Record<string, string> = {
  ".arc": "Super Mario Galaxy archive", ".bcsv": "Super Mario Galaxy table", ".bcam": "Super Mario Galaxy cameras", ".banmt": "Super Mario Galaxy table of animations", ".canm": "Super Mario Galaxy camera movement",
  ".bdl": "Super Mario Galaxy model (BDL)", ".bmd": "Super Mario Galaxy model (BMD)", ".bmt": "Super Mario Galaxy materials (BMT)", ".tbl": "Super Mario Galaxy list of names (TBL)", ".bti": "Super Mario Galaxy texture", ".tpl": "Wii textures (TPL)", ".kcl": "Super Mario Galaxy collision", ".pa": "Super Mario Galaxy surfaces",
  ".bck": "Super Mario Galaxy animation (BCK)", ".btk": "Super Mario Galaxy animation (BTK)", ".brk": "Super Mario Galaxy animation (BRK)", ".btp": "Super Mario Galaxy animation (BTP)", ".bpk": "Super Mario Galaxy animation (BPK)", ".bva": "Super Mario Galaxy animation (BVA)", ".bas": "Super Mario Galaxy sounds of an animation",
  ".msbt": "Super Mario Galaxy 2 text", ".msbf": "Super Mario Galaxy 2 conversations", ".bmg": "Super Mario Galaxy text", ".ast": "Super Mario Galaxy music", ".aw": "Super Mario Galaxy sounds", ".thp": "Super Mario Galaxy movie",
  ".brlyt": "Wii screen layout", ".brlan": "Wii screen animation", ".brfnt": "Wii font", ".jpc": "Super Mario Galaxy effects", ".gst": "Super Mario Galaxy ghost",
};
export const kindId = (ext: string) => `SMGAdvancedEditor${ext}`;
/** The registry as this file needs it: a real one, or one made for a test. */
export interface Registry { value(key: string, name?: string): Promise<string | null>; merge(text: string): Promise<void> }
export const windowsRegistry: Registry = {
  async value(key, name) {
    const p = Bun.spawn(["reg", "query", key, ...(name ? ["/v", name] : ["/ve"])], { stdout: "pipe", stderr: "ignore", windowsHide: true }), out = await new Response(p.stdout).text(); if (await p.exited) return null;
    const v = out.match(/REG_(?:EXPAND_)?SZ[ \t]+([^\r\n]+)/)?.[1]?.trim(); return v && !/^\(.+\)$/.test(v) ? v : null; // "(value not set)", in the language of Windows
  },
  async merge(text) {
    const dir = await mkdtemp(join(tmpdir(), "smg-types-")), file = join(dir, "types.reg");
    try { await writeFile(file, Buffer.from("\ufeff" + text.replace(/\r?\n/g, "\r\n"), "utf16le")); const p = Bun.spawn(["reg", "import", file], { stdout: "ignore", stderr: "ignore", windowsHide: true }); if (await p.exited) throw new Error("Windows did not accept the change"); } finally { await rm(dir, { recursive: true, force: true }); }
    try { const { dlopen, FFIType } = await import("bun:ffi"), shell = dlopen("shell32.dll", { SHChangeNotify: { args: [FFIType.i32, FFIType.u32, FFIType.ptr, FFIType.ptr], returns: FFIType.void } }); shell.symbols.SHChangeNotify(0x08000000, 0, null, null); shell.close(); } catch { /* Explorer sees it later */ }
  },
};
const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`, HEAD = "Windows Registry Editor Version 5.00\n", exts = Object.keys(TYPES);

export class FileTypes {
  /** exe: the built program, or null while the editor runs from its source: then nothing can be set. */
  constructor(private exe: string | null, private reg: Registry = windowsRegistry) {}
  /** on: double click opens the editor. taken: the extensions another program opens. */
  async status() {
    if (!this.exe) return { available: false, on: false, taken: [] as string[], all: exts }; const exe = this.exe.toLowerCase(), now = await this.#defaults();
    const mine = await this.reg.value(`${CLASSES}\\${kindId(".arc")}\\shell\\open\\command`); return { available: true, on: !!mine?.toLowerCase().includes(exe), taken: exts.filter((e) => now.get(e) && now.get(e) !== kindId(e)), all: exts };
  }
  async #defaults() {
    const out = new Map<string, string | null>(); await Promise.all(exts.map(async (e) => { const chosen = await this.reg.value(`HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${e}\\UserChoice`, "ProgId"); out.set(e, chosen || await this.reg.value(`HKEY_CLASSES_ROOT\\${e}`)); })); return out;
  }
  /** all: also the extensions another program opens now; what opened them is remembered. */
  async set(on: boolean, all = false) {
    if (!this.exe) throw new Error("This works in the built SMGAdvancedEditor.exe only"); const lines = [HEAD], open = `"${this.exe}" "%1"`, now = new Map(await Promise.all(exts.map(async (e) => [e, await this.reg.value(`${CLASSES}\\${e}`)] as const))), others = on ? await this.#defaults() : now;
    const part = (key: string, ...values: string[]) => lines.push(`[${key}]`, ...values, "");
    if (on) {
      part(APP, `"FriendlyAppName"=${q(NAME)}`); part(`${APP}\\shell\\open\\command`, `@=${q(open)}`); part(`${APP}\\SupportedTypes`, ...exts.map((e) => `"${e}"=""`));
      for (const e of exts) {
        const id = kindId(e), key = `${CLASSES}\\${id}`, was = now.get(e), other = others.get(e), take = !other || other === id || all;
        part(key, `@=${q(TYPES[e])}`, ...(take && was && was !== id ? [`"PreviousDefault"=${q(was)}`] : [])); part(`${key}\\DefaultIcon`, `@=${q(`"${this.exe}",0`)}`); part(`${key}\\shell\\open`, `"FriendlyAppName"=${q(NAME)}`); part(`${key}\\shell\\open\\command`, `@=${q(open)}`);
        part(`${CLASSES}\\${e}`, ...(take ? [`@=${q(id)}`] : [])); part(`${CLASSES}\\${e}\\OpenWithProgids`, `"${id}"=""`);
      }
    } else {
      lines.push(`[-${APP}]`, "");
      for (const e of exts) { const id = kindId(e), before = await this.reg.value(`${CLASSES}\\${id}`, "PreviousDefault"); lines.push(`[-${CLASSES}\\${id}]`, ""); if (now.get(e) === id) part(`${CLASSES}\\${e}`, before ? `@=${q(before)}` : "@=-"); part(`${CLASSES}\\${e}\\OpenWithProgids`, `"${id}"=-`); }
    }
    await this.reg.merge(lines.join("\n")); return this.status();
  }
  /** The program was moved, or knows more kinds than when this was turned on. */
  async renew() { if (!this.exe) return; const cmd = await this.reg.value(`${CLASSES}\\${kindId(".arc")}\\shell\\open\\command`); if (!cmd) return; const old = cmd.match(/^"([^"]+)"/)?.[1]; if (old?.toLowerCase() === this.exe.toLowerCase() && (await Promise.all(exts.map((e) => this.reg.value(`${CLASSES}\\${kindId(e)}\\shell\\open\\command`)))).every(Boolean)) return; if (old && old.toLowerCase() !== this.exe.toLowerCase() && await Bun.file(old).exists()) return; await this.set(true); }
}
