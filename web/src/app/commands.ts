// Actions shared by the menus, the toolbar and the keyboard, and the list of workspaces.
import { AppWindow, AudioLines, Boxes, Clapperboard, Code2, FolderArchive, Globe2, House, Library, Map, MessageSquareText, Orbit, PackageCheck, Table2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ed, type Workspace } from "./editor";
import { collision } from "./collision";
import { dialogs } from "./dialogs-store";
import { intro } from "./intro";
import { playCamera } from "./play-camera";
import { readCurrentShot, shotCapture } from "./shot-capture";
import { formatCameraSnippet } from "../../js/lua/cutscene-builder.js";
import { flight } from "./flight";
import { ghosts } from "./ghosts";
import { newMod } from "./mods";
import { api, disk } from "../../js/api.js";
import { REGIONS } from "../../js/core/game.js";
import { toSpeak } from "../../js/core/languages.js";
import { knownObjects } from "../../js/data/known-objects.js";
import { areaNote } from "../../js/data/object-notes.js";

const OF_MODS = ["gle", "syati"];
/** The tools of a game: the world maps only exist in Galaxy 2, and Galaxy Level Engine has none. */
export const toolsOf = (game?: string | null) => WORKSPACES.map((w) => workspaceOf(w.id)).filter((w) => !OF_MODS.includes(w.id) && (w.id !== "worldmap" || (game !== "smg1" && !ed.engine)));
/** What only a mod can have: code and Galaxy Level Engine, both only for Galaxy 2. */
export const modToolsOf = (game?: string | null) => (game === "smg1" ? [] : OF_MODS.map((id) => workspaceOf(id as Workspace)));
export const WORKSPACES: { id: Workspace; label: string; icon: LucideIcon; text: string }[] = [
  { id: "home", label: "Home", icon: House, text: "What is open, its galaxies and every tool." },
  { id: "galaxies", label: "Worlds and galaxies", icon: Library, text: "Every galaxy by world, with its picture." },
  { id: "level", label: "Galaxy editor", icon: Globe2, text: "Objects, gravity, areas, cameras, paths, stars, lights and the collision of each object, on the real models." },
  { id: "worldmap", label: "World map", icon: Map, text: "The maps the ship travels on: points, ways, galaxies, star gates, pipes and portals." },
  { id: "gle", label: "Galaxy Level Engine", icon: Orbit, text: "An engine for whole new games: your own galaxies, hubs, star list and rules, without the world maps." },
  { id: "models", label: "Models", icon: Boxes, text: "Every model of the game with its textures, animations and collision." },
  { id: "screens", label: "Screens and HUD", icon: AppWindow, text: "Counters, menus, balloons and title cards: their parts, pictures and movements." },
  { id: "cutscenes", label: "Cutscenes", icon: Clapperboard, text: "Tell a scene step by step, with its pictures and words, or on a time line." },
  { id: "text", label: "Dialogue", icon: MessageSquareText, text: "What characters say, and how a talk goes on." },
  { id: "audio", label: "Audio", icon: AudioLines, text: "Music and which galaxy plays it, sounds, musical effects, and the speaker of the Wii Remote." },
  { id: "tables", label: "Tables", icon: Table2, text: "Any BCSV table of the game." },
  { id: "files", label: "Files", icon: FolderArchive, text: "Every archive, file by file." },
  { id: "syati", label: "Code", icon: Code2, text: "New objects written in Lua, lessons to learn it, and Syati modules." },
  { id: "mod", label: "Your changes", icon: PackageCheck, text: "Every file you changed, the way back to its original, and checks before playing." },
];
/** A tool as the open game has it: the galaxies of the first game are in domes, not in worlds; with the engine, its window is the game that is being made. */
export const workspaceOf = (id: Workspace) => { const w = WORKSPACES.find((x) => x.id === id)!; return id === "galaxies" && ed.gameId === "smg1" ? { ...w, label: "Domes and galaxies", text: "Every galaxy by dome, with its picture." } : id === "gle" && ed.gle ? { ...w, label: "Your game", text: "The map of your own game: its galaxies, what leads where, the hub and the star list." } : w; };
/** Asks what a new galaxy begins with and where the player finds it. */
export async function createGalaxy(props: { like?: string; place?: "replace"; over?: string } = {}) { if (!ed.game) { if (ed.base) await ed.browseGame(); else if (!(await ed.chooseGameFolder())) return; } if (ed.game) await dialogs.open("newGalaxy", props); }
// Things the Add menu offers directly: [kind, internal name, label, values].
export const ADD_OBJECTS: [string, string, string, any?][] = [
  ["object", "Coin", "Coin"], ["object", "StarPieceGroup", "Ring of star bits", { Obj_arg0: 6, Obj_arg1: 200 }], ["object", "PowerStar", "Power Star", { Obj_arg0: 1 }], ["object", "SuperSpinDriver", "Launch Star"], ["object", "Kuribo", "Goomba"], ["object", "SignBoard", "Sign"],
];
/** Gravity and areas of the open game, the most used first: [kind, internal name, label, values]. */
export function addable(kind: "gravity" | "area"): [string, string, string, any?][] {
  const id = ed.game?.id || "smg2", list = knownObjects(id).filter((o: any) => o.kind === kind).slice(0, kind === "area" ? 16 : 14);
  const titles = list.map((o: any) => (kind === "area" ? areaNote(o.name)?.[0] : null) || ed.objectTitle(o.name)) as string[], shape = (n: string) => (/(Cube|Box)$/.test(n) ? "box" : /Sphere$/.test(n) ? "ball" : /Cylinder$/.test(n) ? "cylinder" : /Bowl$/.test(n) ? "bowl" : "");
  // The first game has an area for each shape: the shape tells them apart.
  return list.map((o: any, i: number) => [kind, o.name, titles.filter((t) => t === titles[i]).length > 1 && shape(o.name) ? `${titles[i]}, ${shape(o.name)}` : titles[i], { ...o.values, ...(kind === "gravity" && o.name === "GlobalPointGravity" ? { Range: 2000, Distant: 500 } : {}) }]);
}
export const cameraAreaName = () => (ed.game?.id === "smg1" ? "CubeCameraBox" : "CameraArea");
let closing = false;
/** Closes the window: what is being read or saved ends first, then unsaved work is asked about, once. outside: Windows asked for it (Alt+F4, the taskbar), perhaps while the window is minimized. */
export async function closeApp(outside = false) {
  if (outside) { ed.windowAction("asked"); ed.game?.scripts?.flush(); if (closing || ed.busy || ed.game?.dirty || dialogs.stack.some((d) => d.guard.current)) ed.windowAction("front"); }
  if (closing) return; closing = true;
  try {
    if (ed.busy) { ed.leaving = true; ed.notify(); while (ed.busy) await new Promise((r) => setTimeout(r, 80)); ed.leaving = false; ed.notify(); }
    if (await dialogs.mayClose() && await ed.mayLeave()) ed.windowAction("close");
  } finally { closing = false; }
}
export async function copyCameraCoords(mode: "vec" | "xyz" | "look" = "vec") {
  const shot = readCurrentShot();
  if (!shot) return;
  const [x, y, z] = shot.eye;
  const text = mode === "look"
    ? formatCameraSnippet(shot, "look", 1)
    : mode === "xyz"
      ? `${x}, ${y}, ${z}`
      : `vec(${x}, ${y}, ${z})`;
  try {
    await navigator.clipboard.writeText(text);
    toast.success(mode === "look" ? "Copied camera.look()" : "Copied camera coordinates", {
      description: text,
      duration: 2800,
      ...(mode !== "look" && ed.game?.id === "smg2"
        ? { action: { label: "Copy camera.look()", onClick: () => void copyCameraCoords("look") } }
        : {}),
    });
  } catch (e) {
    ed.fail("Could not copy to clipboard", e);
  }
}
export async function screenshot() {
  if (!ed.viewport) return;
  const c: HTMLCanvasElement = ed.viewport.screenshot(1920, 1080), path = await api.saveFile(`${ed.stage?.name || "view"}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save a picture of the view"); if (!path) return;
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png")); if (blob) { await disk.write(path, new Uint8Array(await blob.arrayBuffer())); toast.success("Picture saved"); }
}
/** A copy of the mod for a console or for other people. What was changed in the game itself becomes a mod first. */
export async function exportMod() { if (await ed.needMod("What you share is a mod: a folder with your changes only, that others load over their own game.") && await mended(true)) void dialogs.open("export"); }
/** The Riivolution file of the mod: one folder for each top folder it changes, and memory patches. */
export async function riivolutionXml(root: string) {
  const { buildModXml } = await import("../../js/core/riivolution-mod.js"), m = ed.mod!.info;
  const paths = [...ed.game.overlay.files.values()].map((f: any) => f.path as string), tops = [...new Set(paths.filter((p) => p.includes("/")).map((p) => p.split("/")[0]))];
  return buildModXml({ ...m, root, folders: tops, loose: paths.filter((p) => !p.includes("/")), regions: [m.region] });
}
/** Looks for what the game would stop at and the editor can mend. false: not now. */
async function mended(sharing = false) {
  const list = await ed.during("Looking for mistakes", async () => { const own = await ed.repairs(); if (!ed.gle) return own; const { checkGle } = await import("../../js/core/gle.js"), { wholeGame } = await import("./gle"); return [...(await checkGle(ed.game, wholeGame())).filter((p: any) => p.stops && p.fix), ...own]; }) as any[] | undefined; if (!list?.length) return true;
  const title = list.some((p) => p.stops) ? "The game would stop" : "Something would look wrong in the game", text = list.map((p) => `${p.title}. ${p.text}`).join("\n\n"), mendable = list.filter((p) => p.fix);
  if (!mendable.length) return dialogs.confirm({ title, description: text, confirmLabel: sharing ? "Go on all the same" : "Play as it is", cancelLabel: "Go back" });
  const how = await dialogs.choose({ title, description: `${text}\n\nThe editor can put ${list.length === 1 ? "this" : mendable.length === list.length ? "all of it" : `${mendable.length} of these ${list.length}`} right${mendable.length < list.length ? ", the rest is up to you" : ""}.`, confirmLabel: sharing ? "Mend and go on" : "Mend and play", otherLabel: sharing ? "Leave it as it is" : "Play as it is" }); if (how !== "confirm") return how === "other";
  await ed.mend(mendable); await ed.reloadNames(); if (ed.gle) await (await import("./gle")).refreshGle(); return true;
}
/** What Dolphin starts, with everything saved: the game as it is, or the mod over it. null: not now, and the person knows why. */
export async function toPlay(): Promise<any> {
  if (ed.inGame && ed.base) return !(await mended()) ? null : ed.game?.dirty && !(await ed.save()) ? null : { game: ed.base.root, plain: true, name: ed.game.info.name, language: toSpeak(ed.game, ed.language) };
  if (!(await ed.ensureMod()) || !ed.mod || !(await mended()) || !(await ed.save()) || !(await (await import("@/views/code/make-code")).freshCode())) return null;
  const m = ed.mod.info, base = ed.base; if (base?.id !== m.game) throw new Error(`Set the folder of ${ed.game.info.name} first: Dolphin starts that, with the mod on top.`);
  const engine = m.gle?.region; if (engine && base.region && engine !== base.region) throw new Error(`The mod has Galaxy Level Engine for discs of ${(REGIONS as any)[engine] || engine}, but the game set here is the one of ${(REGIONS as any)[base.region] || base.region}. Install the engine again in its window.`);
  const own = ed.mod.xml ? ed.game.overlay : null, language = toSpeak(ed.game, ed.language);
  return own ? { language, game: base.root, mod: own.root, name: m.name, xmlPath: own.xmlPath, options: own.mod.options.map((o: any) => ({ section: o.section, option: o.option, id: o.id, choice: o.chosen })) } : { language, game: base.root, mod: ed.mod.path, name: m.name, xml: await riivolutionXml("/"), options: [{ section: m.name, option: m.name }] };
}
export async function playInDolphin() {
  if (ed.filesOnly) { toast("Only the opened files are being edited", { description: "Close them from the File menu to play the game." }); return; }
  if (ed.inGame && ed.base) {
    try { const what = await toPlay(); if (!what) return; await api.play(what); const n = ed.game?.scripts?.active.length || 0; toast.success("Dolphin is starting", n ? { description: `${n === 1 ? "Your script is" : `Your ${n} scripts are`} not in the game: code only works in a mod.`, action: { label: "Make a mod…", onClick: () => void ed.needMod("Scripts are loaded into the game by Riivolution or Dolphin, and that needs a mod.") }, duration: 9000 } : undefined); } catch (e) { ed.fail("Dolphin could not start", e); }
    return;
  }
  try {
    const what = await toPlay(); if (!what) return; await api.play(what);
    toast.success("Dolphin is starting", { description: ed.modName ? `${ed.modName} is loaded over the game, whose files stay as they are.` : "Your changes are loaded over the game, whose files stay as they are." });
  } catch (e) { ed.fail("Dolphin could not start", e); }
}
const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el?.closest?.("input, textarea, [contenteditable=true], [role=menu], [role=listbox], [role=combobox]"); };
export function onKeyDown(e: KeyboardEvent) {
  if (dialogs.stack.some((d) => !d.closing)) return; if (e.key === "Escape" && e.defaultPrevented) return; // it closed a window or a menu
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
  // While Mario is flown, the keys are his.
  if (flight.job && ed.workspace === "level" && !typing(e.target)) {
    const button = (e.target as HTMLElement)?.closest?.("button");
    if (flight.job.kind === "replay" && !button && [" ", ",", "."].includes(e.key)) { done(); const f = ed.viewport.flights; if (e.key === " ") f.run(); else { f.run(false); f.seek(Math.round(f.replaying.frame) + (e.key === "," ? -1 : 1)); } return; }
    if (e.key === "Escape") { done(); if (flight.job.kind === "replay") ghosts.back(); else flight.stop(); return; } if (e.key === "Enter" && !button && flight.job.kind === "record") { done(); flight.finish(); return; }
    if (e.key === "Backspace" && flight.job.kind === "record") { done(); ed.viewport.flights.back(); return; } if (ed.viewport.fly.press(e)) { ed.viewport.canvas.focus(); return; }
    if (e.key !== "F1" && !(button && (e.key === " " || e.key === "Enter")) && e.key !== "Tab" && !(ctrl && k === "s")) { done(); return; }
  }
  if (ctrl && k === "s") { done(); void ed.save(); return; }
  if (e.key === "F5") { done(); void playInDolphin(); return; }
  if (e.key === "F1") { done(); void dialogs.open("help"); return; }
  if (ctrl && k === "/") { done(); void dialogs.open("help", { tab: "shortcuts" }); return; }
  if (ctrl && k === ",") { done(); void dialogs.open("settings"); return; }
  if (ctrl && e.shiftKey && k === "n") { done(); void createGalaxy(); return; }
  if (ctrl && k === "n") { done(); void newMod(); return; }
  if (ctrl && e.shiftKey && k === "o") { done(); void ed.pickFiles(); return; }
  if (ctrl && k === "o") { done(); void ed.openFolder(); return; }
  if (e.key === "Escape" && ed.inWindow) { const el = e.target as HTMLElement; done(); if (el.closest?.("input, textarea, [contenteditable=true]")) el.blur(); else ed.closeTool(); return; }
  if (typing(e.target)) return;
  if (ctrl && k === "z" && !e.shiftKey) { done(); ed.undo(); return; }
  if (ctrl && (k === "y" || (k === "z" && e.shiftKey))) { done(); ed.redo(); return; }
  if (e.key === " " && intro.on && intro.flight && !(e.target as HTMLElement)?.closest?.("button")) { done(); intro.toggle(); return; }
  if (e.key === " " && ["level", "cutscenes"].includes(ed.workspace) && !(e.target as HTMLElement)?.closest?.("button")) { done(); ed.setPlaying(!ed.playing); return; }
  if (ed.workspace !== "level" || !ed.stage || !ed.viewport) return;
  const v = ed.viewport;
  if (ctrl) { const map: Record<string, () => void> = { c: () => ed.copy(), v: () => ed.paste(), d: () => (collision.count ? collision.duplicate() : ed.duplicate()), a: () => ed.selectAll(), x: () => { ed.copy(); ed.removeSelected(); } }; if (map[k]) { done(); map[k](); } return; }
  if (e.shiftKey && k === "a" && !v.fly.active) { done(); void ed.openAdd(); return; }
  if (shotCapture.job && ed.workspace === "level" && !typing(e.target)) {
    if (e.key === "Escape") { done(); shotCapture.cancel(); return; }
    if ((e.key === "Enter" || (!ctrl && k === "k")) && !(e.target as HTMLElement)?.closest?.("button")) { done(); shotCapture.capture(); return; }
  }
  if (intro.on && !ctrl && !v.fly.active) {
    if (k === "k") { done(); intro.setFromView(); return; } if (k === "," || k === ".") { done(); intro.step(k === "," ? -1 : 1); return; }
    if (e.key === "Delete" && !ed.selection.length && intro.at) { done(); intro.removeKey(); return; }
    if (e.key === "Escape") { if (intro.playing) { done(); intro.stop(); return; } if (intro.custom && !v.placing && !ed.selection.length && !ed.inspecting) { done(); intro.finishCustom(true); return; } }
  }
  if (playCamera.on && !ctrl && !v.fly.active) {
    if (k === "k" && !playCamera.through) { done(); playCamera.fromView(); return; } if (k === "," || k === ".") { done(); playCamera.step(k === "," ? -1 : 1); return; }
    if (e.key === "Escape" && playCamera.cancel()) { done(); return; }
  }
  if (collision.tool && !v.fly.active) {
    if ((e.key === "Delete" || e.key === "Backspace") && collision.count) { done(); collision.remove(); return; }
    if (e.key === "Enter" && collision.tool === "draw" && collision.draft.length > 2) { done(); void collision.finish(); return; }
    if ((e.key === "[" || e.key === "]") && collision.tool === "paint") { done(); const r = collision.paint.radius; collision.setPaint({ brush: "radius", radius: Math.max(50, Math.min(8000, Math.round((e.key === "[" ? r / 1.25 : r * 1.25) / 10) * 10)) }); return; }
    if (k === "f" && collision.entry) { done(); if (collision.count) collision.focus(); else v.focus([collision.entry]); return; }
  }
  if (e.key === "Delete" || e.key === "Backspace") { done(); ed.removeSelected(); return; }
  if (e.key === "Escape") { done(); if (v.placing) v.stopPlacing(); else if (collision.escape()) return; else if (ed.inspecting) { ed.inspecting = null; ed.notify(); } else if (ed.selection.length) v.select([]); else if (v.isolated) ed.editZone(null); return; }
  if (e.key === "PageUp" || e.key === "PageDown") { done(); const all = ed.galaxyOrder(), n = all[all.indexOf(ed.stage.name) + (e.key === "PageUp" ? -1 : 1)]; if (n) void ed.openStage(n); return; }
  if (v.fly.active) return;
  // While the 3D view has the keyboard, W A S D Q E fly: its own handler takes them before this one.
  const plain: Record<string, () => void> = { q: () => ed.setMode("select"), w: () => ed.setMode("translate"), e: () => ed.setMode("rotate"), r: () => ed.setMode("scale"), g: () => ed.drop(), t: () => v.topView(), f: () => v.focus(), home: () => v.frameAll(), a: () => ed.addPoint(), c: () => ed.setView(ed.view === "models" ? "both" : ed.view === "both" ? "collision" : "models"), x: () => { v.setSpace(v.space === "local" ? "world" : "local"); ed.notify(); } };
  if (plain[k]) { done(); plain[k](); }
}
