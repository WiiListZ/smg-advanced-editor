// From the scripts and the copied objects of a mod to the code the game loads. The editor puts it together
// by itself (web/js/lua/link.js). Only when C++ modules are on it writes everything as one more Syati
// module and lets the tools of Syati compile all of it.
import { toast } from "sonner";
import { sizeText } from "@/app/common";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { api, disk, withBackup } from "../../../js/api.js";
import { REGIONS } from "../../../js/core/game.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { OWN } from "../../../js/data/own-objects.js";
import { sharedPlaces } from "../../../js/core/gle.js";
import { readCodeFile } from "../../../js/lua/code-file.js";
import { clashes, symbolsOf } from "../../../js/lua/kamek.js";
import { compile } from "../../../js/lua/compile.js";
import { knownPlaces, link, loaderPatches, openMachine, unknownNames } from "../../../js/lua/link.js";
import { moduleFiles, stampOf } from "../../../js/lua/project.js";
import { updateSyati } from "./syati-news";

export interface Syati { folder: string; modules: string; tool: string }
export const syati = (): Syati => ({ folder: "", modules: "", tool: "", ...ed.settings.syati });
export const setSyati = (patch: Partial<Syati>) => ed.saveSettings({ syati: { ...syati(), ...patch } });
/** Counted up when the files of Syati are other ones: what was read from them is read again. */
export const syatiFiles = { stamp: 0 };
/** The folder of the generated module, written again on every build. */
export const OWN_MODULE = "EditorMod";
export const isOwnModule = (m: { folder: string; description: string }) => m.folder === OWN_MODULE && m.description.startsWith("Made by the editor");
export const region = () => `SB4${/^[EPJKW]$/.test(ed.game?.region) ? ed.game.region : ed.mod?.info.region || "E"}`;
export const binPath = () => `CustomCode/CustomCode_${region()}.bin`;
const bytes = (s: string) => new TextEncoder().encode(s);

/** The objects that keep their behaviour under another name (Models, "a copy that still works"). */
export const copies = () => Object.entries(ed.mod?.info.unique || {}).map(([name, object]) => ({ name, object, model: modelNameOf(object) || object }));
export const brokenScripts = (): any[] => ed.game?.scripts?.broken || [];
/** The names of all the objects a script gives to the levels. */
export const makes = (f: any): string[] => (f.kind === "object" ? [f.name, ...f.objects] : f.objects);
/** Scripts that go into the game and cannot live together: see clashes() in kamek.js. */
interface Clash { a: string; b: string; places: string[]; objects: string[] }
let compared: { key: any[]; list: Clash[] } = { key: [], list: [] };
export const clashText = (c: Clash) => `${c.a} and ${c.b} ${[c.objects.length ? `both make the object ${c.objects.join(", ")}` : "", c.places.length ? `change the same place of the game's code (${c.places[0]}${c.places.length > 1 ? " and others" : ""})` : ""].filter(Boolean).join(" and ")}: only one of the two works.`;
export function clashesNow() { const l: any[] = (ed.game?.scripts?.active || []).filter((f: any) => f.result.program), key = l.map((f) => f.result); if (key.length !== compared.key.length || key.some((x, i) => x !== compared.key[i])) compared = { key, list: clashes(l.map((f) => ({ name: f.name, kamek: f.result.kamek, objects: makes(f) }))) as any }; return compared.list; }
const working = () => (ed.game?.scripts?.active || []).filter((f: any) => f.result.program).map((f: any) => { const r = f.result; return { name: f.name, text: f.text, program: r.program, uses: r.uses, requires: r.requires, kamek: r.kamek, module: r.info.module, mod: !!r.info.mod }; });
type Files = Record<string, string>; let kept: { key: any[]; files: Files | null; stamp: string } = { key: [], files: null, stamp: "" };
/** The module as text files, or null when the mod has no code of its own. addresses: see moduleFiles. */
export function ownModule(addresses?: Record<string, Record<string, number>>): Files | null {
  const scripts = working(), c = copies(); if (!scripts.length && !c.length) return null; const { name, author = "" } = ed.mod?.info || { name: "the changes" }, make = () => moduleFiles({ title: `Scripts of ${name}`, author, scripts, copies: c, addresses } as any) as Files; if (addresses) return make();
  // Asked again on every change of the editor: done again only when something in it is not the same.
  const key = [name, author, JSON.stringify(c), ...scripts.flatMap((s: any) => [s.name, s.program])]; if (key.length !== kept.key.length || key.some((x, i) => x !== kept.key[i])) { const files = make(); kept = { key, files, stamp: stampOf(files) }; } return kept.files;
}
/** What one script becomes, its own file first. */
export function oneScript(name: string, text: string, r: any): Files { const all = moduleFiles({ scripts: [{ name, text, program: r.program, uses: r.uses, kamek: r.kamek, module: r.info.module, mod: !!r.info.mod }] } as any) as Files, first = [`source/${name}.cpp`, "source/LuaNatives.cpp", "source/LuaPlaces.cpp", "source/ModObjects.cpp"].filter((p) => all[p]); return Object.fromEntries([...first, ...Object.keys(all).filter((p) => !first.includes(p) && p !== "ModuleInfo.json")].map((p) => [p, all[p]])); }
const ownStamp = () => (ownModule() ? kept.stamp : "");
let opened: Promise<any> | null = null;
/** The machine of the scripts, compiled in advance: read the first time something is built. */
const machine = () => (opened ||= fetch("/lua-machine.bin").then(async (r) => { if (!r.ok) throw new Error("The prepared code of the scripts is missing"); return openMachine(new Uint8Array(await r.arrayBuffer())); }).catch((e) => { opened = null; throw e; }));
/** The names of the code of the game, for the scripts that reach into it: from the Syati folder, or downloaded once. */
export async function getNames() {
  if (!(await dialogs.confirm({ title: "Download the names of the game's code?", description: "The scripts name places inside the code of the game. The lists that say where they are belong to Syati: 5 text files, 11 MB in all, downloaded once from its GitHub page.", confirmLabel: "Download" }))) return false;
  const id = toast.loading("Downloading the names"); try { await api.syati.getNames(); ed.notify(); return true; } finally { toast.dismiss(id); }
}
/** The places of the game the scripts name, in each region. Says which script names one this region does not have. */
async function placesOf(m: any): Promise<any> {
  const scripts = working(), { names } = symbolsOf(scripts.map((s: any) => s.kamek)), all = knownPlaces(m, names) as Record<string, Record<string, number>>, more: string[] = unknownNames(m, scripts); if (!more.length) return all;
  const folder = syati().folder; let found = await api.syati.addresses(folder, more); if (!found[region()] && (await getNames())) found = await api.syati.addresses(folder, more); if (!found[region()]) throw new Error(`The scripts name places of the game's code (${more.slice(0, 3).join(", ")}${more.length > 3 ? "…" : ""}), and the list that says where they are is not here.`);
  for (const [r, l] of Object.entries(found)) Object.assign((all[r] ||= {}), l); const here = all[region()];
  const lost = scripts.flatMap((s: any) => s.kamek.symbols.filter((n: string) => !(n in here)).map((n: string) => { const line = s.text.split("\n").findIndex((l: string) => l.includes(n)) + 1; return `${s.name}.lua${line ? `:${line}` : ""}: the game has nothing named "${n}" in ${region()}`; })); if (!lost.length) return all;
  if (await updateSyati(`${lost[0]}. The list on this computer is older than the one of Syati's page, which may have it.`, true).catch(() => false)) return placesOf(m); throw new Error(lost.join("\n"));
}
/** Hooks and writes of the scripts on code that Galaxy Level Engine changes too: the last one to write wins, and the engine loses a part. */
function engineClashes(places: Record<string, Record<string, number>>): string[] {
  const m = ed.mod!; if (!ed.gle) return []; const lines = m.xml ? ed.game.overlay.mod.patches.flatMap((p: any) => p.items).filter((x: any) => x.tag === "memory" && Number(x.attrs.offset) !== 0x80001800).map((x: any) => `offset="${x.attrs.offset}" value="${x.attrs.value || ""}"`).join("\n") : m.info.gle?.patches || "", here = places[region()] || {};
  const mine = working().flatMap((s: any) => s.kamek.patches.map((p: any) => ({ at: (p.place.name ? here[p.place.name] ?? NaN : 0) + p.place.offset, size: p.how === "write16" ? 2 : p.how === "write8" ? 1 : 4, text: `${s.name}.lua:${p.line}` })));
  return sharedPlaces(lines, mine).map((p: any) => `Careful, ${p.text}: Galaxy Level Engine changes the code at 0x${p.at.toString(16).toUpperCase()} too. The script writes over it, and that part of the engine stops working.`);
}
/** "none": the mod has no code · "old": something changed since it was built · "missing" · "ready". */
export function codeState(): "none" | "missing" | "old" | "ready" {
  const own = ownModule(), built = ed.game?.modFiles.has(binPath().toLowerCase()); if (!own && !built) return "none";
  if (!built) return "missing"; const last = ed.mod?.info.syati?.built; return (own || last !== undefined) && last !== ownStamp() ? "old" : "ready";
}
/** For the Check tab: things of the galaxy whose script cannot be built. */
export function codeProblems(stage: any): any[] {
  if (ed.game?.id !== "smg2") return []; const broken = new Set(brokenScripts().map((f: any) => f.name)), items: any[] = stage.items(), bad = items.filter((i: any) => broken.has(i.row.name)), away = new Map<string, any[]>(), s = ed.game.scripts, open = (run: () => void) => ({ label: "Open the scripts", open: true, run: () => { run(); ed.codeTab = "scripts"; ed.setWorkspace("syati"); } });
  for (const i of items) { const pack = (OWN.get(i.row.name) as any)?.off; if (typeof pack === "string") away.set(pack, [...(away.get(pack) || []), i]); }
  const off = [...away].map(([pack, l]) => ({ level: "error", title: "A pack of scripts is off", text: `${[...new Set(l.map((i: any) => i.row.name))].join(", ")}: made by scripts of the pack ${pack}, which does not go into the game while it is off.`, items: l, fix: { label: "Turn the pack on", run: () => s.turn(pack, true) } }));
  return [...off, ...(!bad.length ? [] : [{ level: "error", title: "A script has mistakes", text: `${[...new Set(bad.map((i: any) => i.row.name))].join(", ")}: a script with mistakes stays out of the game's code, and what uses it will not be in the game.`, items: bad, fix: open(() => {}) }])];
}
// The code that loads the file begins here, the one of the editor and those of Syati and Galaxy Level Engine:
// they all read the same kind of file. An XML can have other patches too.
const LOADER = /offset=["']0x80001800["']/i;
const hasLoader = () => (ed.mod?.xml ? ed.game.overlay.mod.patches.some((p: any) => p.items.some((x: any) => x.tag === "memory" && Number(x.attrs.offset) === 0x80001800)) : LOADER.test(`${ed.mod?.info.patches || ""}\n${ed.mod?.info.gle?.patches || ""}`));
// Other patches of the mod stay, except those the loader writes over.
const withLoader = (own: string, loader: string[]) => { const at = (l: string) => Number(/offset=["'](0x[\da-f]+)["']/i.exec(l)?.[1]), taken = new Set(loader.map(at)); return [...own.split("\n").filter((l) => l.trim() && !taken.has(at(l))), ...loader].join("\n"); };

/** The code and the patch that loads it are of one region: on the disc of another one the game would not start. False: the person keeps the XML as it is. */
async function mayBeOneRegion(): Promise<boolean> {
  if (!ed.mod!.xml || hasLoader()) return true; const own = region().slice(3), title = (r: string) => (REGIONS as any)[r] || r, others = (ed.game.overlay.mod.regions as string[]).filter((r) => r !== own); if (!others.length) return true;
  return !!(await dialogs.confirm({ title: `Only for discs of ${title(own)}?`, description: `This mod is also offered with discs of ${others.map(title).join(", ")}. The code of the scripts is different in each region: afterwards the mod is only shown with the one of the game set here.`, confirmLabel: "Go on" }));
}
async function writeOwn(root: string, files: Record<string, string> | null) {
  const list = await api.syati.modules(root), old = list.find((m: any) => m.folder.toLowerCase() === OWN_MODULE.toLowerCase());
  if (old && !isOwnModule(old)) throw new Error(`The Modules folder has a module named ${OWN_MODULE} that was not made by the editor. Give it another name first.`);
  if (old) await disk.remove(`${root}/${OWN_MODULE}`); if (!files) return;
  for (const [path, text] of Object.entries(files)) await disk.write(`${root}/${OWN_MODULE}/${path}`, bytes(text)); if (old && !old.on) await api.syati.toggle({ modules: root, folder: OWN_MODULE, on: true });
}
/** The C++ modules that are turned on, besides the one the editor writes. */
export const otherModules = async (): Promise<any[]> => { const root = syati().modules; return root ? (await api.syati.modules(root).catch(() => [])).filter((m: any) => m.on && !isOwnModule(m)) : []; };
/** Whether everything the C++ modules need is there. */
export const canCompile = (have: any) => !!(have.headers && have.linker && have.tool && have.compiler && have.assembler && have.modules);
/** The code file this mod came with, when it is not one the editor made from the scripts that are here. path: a file in CustomCode. → what readCodeFile() gives, or null */
export async function theirCode(path = binPath()): Promise<any> { if (ed.mod?.info.syati?.built !== undefined && path.toLowerCase() === binPath().toLowerCase()) return null; const d = await ed.game.read(path).catch(() => null); return d ? readCodeFile(d) || { size: d.length, memory: 0, names: [], changes: [], ours: false } : null; }
/** Mods whose own code stays, as the person said when a build was going to take its place. */
const keepers = new Set<string>();
async function mayReplace(): Promise<boolean> {
  const c = await theirCode(); if (!c) return true; const n: string[] = c.names;
  const yes = !!(await dialogs.confirm({ title: "Replace the code of this mod?", description: `This mod came with code of its own, already compiled: ${binPath().split("/").pop()}, ${sizeText(c.size)}${n.length ? `, with the ${n.length === 1 ? "object" : "objects"} ${n.slice(0, 6).join(", ")}${n.length > 6 ? ` and ${n.length - 6} more` : ""}` : ""}. The game loads one file only: the code of your scripts takes its place, and what that one did is not in the game any more.\n\nThe old file is kept in the backups.`, confirmLabel: "Replace it", cancelLabel: "Keep the mod's code" }));
  if (yes) keepers.delete(ed.mod!.path); else keepers.add(ed.mod!.path); return yes;
}
export interface Built { ok: boolean; log: string; size?: number }
const listed = (n: number, one: string, many: string, names: string[]) => (n ? [`${n} ${n === 1 ? one : many}: ${names.join(", ")}`] : []), kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
/** sure: the person has already agreed that it takes the place of the code the mod came with. */
export async function buildCode(step: (text: string) => void = () => {}, sure = false): Promise<Built> {
  if (!(await ed.needMod("Scripts and Syati modules are loaded into the game by Riivolution or Dolphin, and that needs a mod."))) return { ok: false, log: "" }; if (!sure && !(await mayReplace())) return { ok: false, log: "Not built: the mod keeps the code it came with, and your scripts are not in the game." }; if (!(await mayBeOneRegion())) return { ok: false, log: "Not built: the mod stays for discs of more than one region." };
  const s = syati(), stamp = ownStamp(), m = await machine(), others = await otherModules(), compiled = others.length > 0 && canCompile(await api.syati.status(s)); let log: string[] = [], data: Uint8Array;
  step("Looking up the names of the game"); const places = await placesOf(m); log.push(...engineClashes(places), ...clashesNow().map((c) => `Careful, ${clashText(c)}`));
  return withBackup(`Build code (${region()})`, async () => {
    if (compiled) {
      step("Writing the scripts as a module"); await writeOwn(s.modules, ownModule(places)); step("Compiling"); const r = await api.syati.build({ region: region(), folder: s.folder, modules: s.modules, tool: s.tool, output: `${ed.game.overlay.home}/build` }); log.push(r.log); if (!r.ok) return { ok: false, log: log.join("\n") };
      const d = await disk.read(r.file); if (!d) throw new Error("The built file could not be read"); data = d;
    } else {
      const scripts = working(), own = copies(), names = (f: (x: any) => boolean) => scripts.filter(f).map((x: any) => x.name), objects = names((x) => !x.module && !x.mod), mods = names((x) => x.mod), tools = names((x) => x.module);
      const r = link(m, { region: region(), scripts, copies: own, addresses: places } as any); data = r.data;
      log.push(...listed(objects.length, "object", "objects", objects), ...listed(mods.length, "script of the whole game", "scripts of the whole game", mods), ...listed(tools.length, "script for the others", "scripts for the others", tools), ...listed(own.length, "copied object", "copied objects", own.map((x) => x.name)), `${kb(r.data.length)} on the disc, ${kb(r.code + r.empty)} in the memory of the game`);
      if (others.length) log.push(`Left out, because their C++ needs the parts listed under "C++ modules": ${others.map((x) => x.name).join(", ")}`);
    }
    step("Putting it into the mod"); await ed.game.put(binPath(), data);
    const lines = loaderPatches(m, region()), ours = ed.mod!.info.syati?.loader; if (!hasLoader() || (ours && !ed.mod!.xml && lines.some((l) => !(ed.mod!.info.patches || "").includes(l)))) { if (ed.mod!.xml) { const wide = ed.game.overlay.mod.regions.length !== 1; await ed.game.overlay.patch(lines); await ed.game.overlay.onlyRegion(region().slice(3)); if (wide) log.push(`The mod is only shown with discs of ${(REGIONS as any)[region().slice(3)] || region()} now: the code is different in each region`); } else await ed.updateMod({ patches: withLoader(ed.mod!.info.patches || "", lines) }); log.push("The patch that makes the game load it is in the mod"); }
    await ed.updateMod({ syati: { on: true, built: stamp, loader: ours || !compiled, modules: compiled ? others.map((x) => x.folder) : [] } }); return { ok: true, log: log.join("\n"), size: data.length };
  });
}
const BOOT = "EditorStart";
/** The code of the mod with one more script that runs only this time, and what loads it. why: when it cannot be put together, the reason. */
export async function codeWith(text: string): Promise<{ file: string; data: Uint8Array; patches: string } | { why: string }> {
  const plain = ed.inGame || !ed.mod, info = ed.mod?.info; if (!plain && (ed.gle || info?.gle)) return { why: "Galaxy Level Engine starts its games in its own way." };
  if (!plain && (info?.syati?.modules?.length || (hasLoader() && info?.syati?.built === undefined))) return { why: "This mod has code in C++, which the editor cannot put together with its own." };
  const c = compile(BOOT, text, { modules: [] } as any) as any; if (c.errors.length) throw new Error(c.errors[0].message || String(c.errors[0]));
  const m = await machine(), mine = plain ? [] : working(), boot = { name: BOOT, text, program: c.program, uses: c.uses, kamek: c.kamek, module: false, mod: true }, places = mine.length ? await placesOf(m) : knownPlaces(m, symbolsOf([c.kamek]).names);
  return { file: binPath(), data: link(m, { region: region(), scripts: [...mine, boot], copies: plain ? [] : copies(), addresses: places } as any).data, patches: loaderPatches(m, region()).join("\n") };
}
/** Before the game is started or the mod is exported: puts the code together again when something changed. False: it did not work, and the person knows why. */
export async function freshCode(): Promise<boolean> {
  if (ed.game?.id !== "smg2" || ed.inGame) return true; const state = codeState(); if (state !== "missing" && state !== "old") return true; const had: string[] = ed.mod?.info.syati?.modules || [];
  if (had.length && !canCompile(await api.syati.status(syati()))) { toast.warning("The code is the one of the last build", { description: "It also has C++ modules, and what compiles them is not here." }); return true; }
  // Asked once: after that the mod starts with its own code, and the button of the build asks again.
  const own = await theirCode(), stays = () => { toast.warning("Your scripts are not in the game", { description: "The mod keeps the code it came with. To use yours instead, build it under Code.", action: { label: "Open the build", onClick: () => { ed.codeTab = "build"; ed.setWorkspace("syati"); } } }); return true; }; if (own && (keepers.has(ed.mod!.path) || !(await mayReplace()))) return stays();
  const id = toast.loading("Building the code of the scripts"); let r: Built; try { r = await buildCode(undefined, true); } catch (e) { r = { ok: false, log: String((e as Error)?.message || e) }; } toast.dismiss(id); if (r.ok) return true;
  toast.error("The code of the scripts was not built", { description: r.log.split("\n").slice(-3).join("\n"), action: { label: "Open the build", onClick: () => { ed.codeTab = "build"; ed.setWorkspace("syati"); } } }); return false;
}
