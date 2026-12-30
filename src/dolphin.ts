// Finding the Dolphin emulator and starting the game, with a mod over it or as it is, without building a disc.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

function foldersInSettings(data: string) {
  const ini = join(data, "Config", "Dolphin.ini");
  if (!existsSync(ini)) return [];
  return readFileSync(ini, "utf8").split(/\r?\n/).map((l) => /^\s*(?:ISOPath\d+|DefaultISO)\s*=\s*(.+?)\s*$/.exec(l)?.[1]).filter((v): v is string => !!v).map((v) => (/\.[a-z0-9]{2,5}$/i.test(v) ? dirname(v) : v));
}
export function findDolphin(chosen = "", env: NodeJS.ProcessEnv = process.env) {
  if (chosen && existsSync(chosen)) return resolve(chosen);
  const home = env.USERPROFILE || env.HOME || "", data = [env.APPDATA && join(env.APPDATA, "Dolphin Emulator"), home && join(home, "Documents", "Dolphin Emulator")].filter(Boolean) as string[];
  const programs = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean) as string[];
  const found = [...data.flatMap(foldersInSettings).map((f) => join(f, "Dolphin.exe")), ...programs.flatMap((f) => [join(f, "Dolphin-x64", "Dolphin.exe"), join(f, "Dolphin", "Dolphin.exe")])].find((p) => existsSync(p));
  return found ? resolve(found) : "";
}

const KIND = "dolphin-game-mod-descriptor"; let seen = { exe: "", time: 0, ok: true };
/** Whether this Dolphin knows the files that start a game with a mod (those from the end of 2021 on). One that cannot be read counts as good. */
export async function startsMods(exe: string) {
  const time = (await stat(exe).catch(() => null))?.mtimeMs || 0; if (seen.exe === exe && seen.time === time) return seen.ok;
  const data = await readFile(exe).catch(() => null), ok = !data || data.includes(KIND) || !data.includes("Dolphin Emulator"); seen = { exe, time, ok }; return ok;
}

export interface Patch { xml: string; root: string; options: { section: string; option: string; id?: string; choice?: number }[] }
// Dolphin's own description of "this game with these Riivolution options" (a small JSON file).
export function gameModDescriptor({ base, name, before = [], after = [], ...own }: { base: string; name: string; before?: Patch[]; after?: Patch[] } & Partial<Patch>) {
  const patches = [...before, ...(own.xml ? [own as Patch] : []), ...after];
  return { type: KIND, version: 1, "base-file": base, "display-name": name, riivolution: { patches: patches.map(({ xml, root, options }) => ({ xml, root, options: options.map((o) => ({ ...(o.id ? { "option-id": o.id } : {}), "section-name": o.section, "option-name": o.option, choice: o.choice || 1 })) })) } };
}
const slash = (p: string) => resolve(p).replaceAll("\\", "/");
/** An XML with one patch that is always on. */
async function always(dir: string, name: string, lines: string) { const path = join(dir, `${name}.xml`); await writeFile(path, `<wiidisc version="1">\n<id game="SB4"/>\n<options><section name="Editor"><option name="${name}" id="${name}" default="1"><choice name="On"><patch id="${name}"/></choice></option></section></options>\n<patch id="${name}">\n${lines}\n</patch>\n</wiidisc>\n`); return { xml: slash(path), root: slash(dir), options: [{ section: "Editor", option: name, id: name }] }; }
/** What a start for a recording adds: the progress of the player is only read, from a copy made each time, and nothing is
 *  written into it; code: the scripts with the way to the place, in place of the ones of the mod. */
async function forRecording(dir: string, code: { file: string; data: string; patches: string } | null) {
  const xml = (name: string, lines: string) => always(dir, name, lines);
  await rm(join(dir, "progress"), { recursive: true, force: true }).catch(() => { throw new Error("Dolphin is still running with the last recording: close it first"); }); await mkdir(dir, { recursive: true }); const before = [await xml("progress", '<savegame external="/progress" clone="true"/>')]; if (!code) return { before, after: [] };
  if (!/^[\w/]+\.bin$/.test(code.file)) throw new Error(`"${code.file}" is not a file of code`); await writeFile(join(dir, "code.bin"), Buffer.from(code.data, "base64")); return { before, after: [await xml("code", `<file disc="/${code.file}" external="/code.bin" create="true"/>\n${code.patches}`)] };
}
/** language: { number } as in the settings of the console, for this time only, or { patches }, memory lines that turn on one the game was not made with. plain: the game alone, as its files are. record: started to play something the editor records. quiet: without telling Discord, for those who turned that off in the editor. */
export async function playMod(body: { game: string; plain?: boolean; language?: { number?: number; patches?: string } | null; mod?: string; name: string; xml?: string; xmlPath?: string; options?: Patch["options"]; record?: { code: { file: string; data: string; patches: string } | null } }, chosen: string, settingsDir: string, quiet = false) {
  const exe = findDolphin(chosen);
  if (!exe) throw new Error("Dolphin was not found: choose Dolphin.exe in the settings");
  const tongue = (body.language?.patches || "").split("\n").filter((l) => /^<memory [^<>]*\/>$/.test(l)).join("\n"), number = body.language?.number;
  if ((!body.plain || body.record || tongue) && !(await startsMods(exe))) throw new Error(`This Dolphin is too old: only those from the end of 2021 on can start a game with a mod. Choose a newer Dolphin.exe in the settings. (${exe})`);
  const base = join(body.game, "sys", "main.dol");
  if (!existsSync(base)) throw new Error("The game's folder has no sys/main.dol, which Dolphin needs to start it");
  // Dolphin speaks English with an American disc unless it is told that the region does not matter. What is given here is not kept in its settings.
  const speak = Number.isInteger(number) && number! >= 0 && number! <= 9 ? ["-C", "Dolphin.Core.OverrideRegionSettings=True", "-C", `SYSCONF.IPL.LNG=${number}`] : [];
  const start = (what: string) => { Bun.spawn([exe, ...(quiet ? ["-C", "Dolphin.General.UseDiscordPresence=False"] : []), ...speak, "-b", "-e", what], { cwd: dirname(exe), stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref(); return { ok: true, dolphin: exe }; };
  if (body.plain && !body.record && !tongue) return start(resolve(base));
  const dir = join(settingsDir, "play"); await mkdir(dir, { recursive: true }); const more: { before?: Patch[]; after?: Patch[] } = body.record ? await forRecording(join(dir, "record"), body.record.code) : {}; if (tongue) more.after = [...(more.after || []), await always(dir, "language", tongue)];
  // A mod with its own XML is played with that one; for a folder of this editor one is written.
  const xml = body.xmlPath || join(dir, "mod.xml"), preset = join(dir, "play.json");
  if (!body.plain && !body.xmlPath) await writeFile(xml, body.xml || "");
  await writeFile(preset, JSON.stringify(gameModDescriptor({ base: slash(base), name: body.name, ...(body.plain ? {} : { xml: slash(xml), root: slash(body.mod!), options: body.options! }), ...more }), null, 2));
  return start(preset);
}
