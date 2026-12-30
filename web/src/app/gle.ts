// What the window of Galaxy Level Engine does: putting the engine into the mod, making galaxies for it.
import { toast } from "sonner";
import { api, disk, withBackup } from "../../js/api.js";
import * as core from "../../js/core/gle.js";
import { roomLines } from "../../js/core/limits.js";
import { PIPE, PIPE_UP, homePlanet, pipeItems, pipeSpot, removeEntry, setExit, usersOf, wayTo } from "../../js/core/gle-map.js";
import { REGIONS } from "../../js/core/game.js";
import { defaultRow, nextFree, openStage } from "../../js/core/stage.js";
import { ed, type Entry } from "./editor";
import { dialogs } from "./dialogs-store";
import { openGalaxy } from "./windows";
import { openLanguages } from "../../js/core/messages.js";
import { prepareStage } from "../../js/core/engine-objects.js";
import { shareMemory } from "../../js/core/memory.js";
import { fillNames } from "../../js/core/repairs.js";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const gleRegion = () => ed.base?.region || ed.mod?.info.region || "E";
/** After files were written straight into the mod: lists and names are read again. */
export const refreshGle = (names = false) => ed.reread(names);

/** Downloads the release when it is not here yet (or reads the copy the person has) and puts it into the open mod. quiet: what follows says that it is done. */
export async function installEngine(file: string | null = null, quiet = false) {
  if (!(await ed.needMod("Galaxy Level Engine turns the game into another one, with its own code: it goes into a mod, and the game itself stays as it is.")) || (ed.game.dirty && !(await ed.save()))) return false;
  const game = ed.game, mod = ed.mod!, region = gleRegion(), title = (REGIONS as any)[region] || region, regions: string[] = mod.xml ? game.overlay.mod.regions : [];
  if (mod.xml && regions.some((r) => r !== region) && !(await dialogs.confirm({ title: `Only for discs of ${title}?`, description: `This mod is offered with discs of ${regions.map((r) => (REGIONS as any)[r] || r).join(", ")}. The code of the engine is different in each region: afterwards the mod only works with the one of the game set here.`, confirmLabel: "Go on" }))) return false;
  const done = await ed.during("Galaxy Level Engine", async (step) => withBackup("Install Galaxy Level Engine", async () => {
    let { folder, version } = await api.gle.status(); if (!folder) { step(file ? "Unpacking the release" : "Downloading the official release"); ({ folder, version } = await api.gle.fetch(file)); } folder = folder.replaceAll("\\", "/");
    const code = await disk.read(`${folder}/patches/${region}.txt`); if (!code) throw new Error(`The engine has no version for ${title}.`); const own = new TextDecoder().decode(code).trim(), patches = [own, ...roomLines(region), ...core.mendLines(core.codePlaces(null, { patches: own }))].join("\n");
    const files = ((await disk.list(`${folder}/files`, true)) as any[]).filter((f) => !f.dir).map((f) => f.path.replaceAll("\\", "/")), home = `${game.overlay.home}/before-gle`;
    const r = await core.installGle(game, { files, read: (p: string) => disk.read(`${folder}/files/${p}`), keep: mod.xml ? null : async (p: string, d: Uint8Array) => { if (!(await api.exists(`${home}/${p}`))) await disk.write(`${home}/${p}`, d); } } as any, (p: string, v: number) => step(p, v));
    if (mod.xml) { const lines = patches.split("\n"), here = new Map(game.overlay.mod.patches.flatMap((p: any) => p.items).filter((x: any) => x.tag === "memory").map((x: any) => [String(x.attrs.offset).toLowerCase(), String(x.attrs.value || "").toLowerCase()])), at = (l: string, k: string) => (new RegExp(`${k}="([^"]*)"`, "i").exec(l)?.[1] || "").toLowerCase(), other = lines.filter((l) => here.has(at(l, "offset")) && here.get(at(l, "offset")) !== at(l, "value")).length; if (other) r.lost.push(`${plural(other, "memory patch", "memory patches")} of the XML that ${other === 1 ? "changes" : "change"} the same code: those of the XML were kept`); await game.overlay.patch([...lines, `<savegame external="${savesOf(game.overlay)}" clone="false"/>`]); await game.overlay.onlyRegion(region); }
    else await ed.updateMod({ gle: { version, region, patches } }); (await import("./media")).dropMedia(); game.history.clear(); game.history.markSaved(); await refreshGle(true); return r;
  }));
  if (!done) return false;
  if (done.lost.length) await dialogs.confirm({ title: "The engine is in the mod", description: `Some things of the mod could not be kept beside those of the engine:\n\n${done.lost.slice(0, 12).join("\n")}${done.lost.length > 12 ? `\nand ${done.lost.length - 12} more` : ""}\n\nThe files as they were are in ${mod.xml ? "the editor's backups" : "the folder “before-gle” of the mod"}.`, confirmLabel: "OK" });
  else if (!quiet) toast.success(`${ed.modName} is a new game now`, { description: "Make its first galaxy, or take one of the original game." }); return true;
}
/** The lists of the game are made for 64 galaxies and 100 tracks: the lines of memory that make them longer, and those that put mistakes of the engine right, for a mod that does not have them yet. */
export async function giveRoom() {
  const info = ed.mod?.info; if (!info || !core.hasEngineCode(ed.game, info)) return; const places = core.codePlaces(ed.game, info), room = roomLines(gleRegion(), places), mend = core.mendLines(places), lines = [...room, ...mend]; if (!lines.length) return;
  if (ed.mod!.xml) { await ed.game.overlay.patch(room); await ed.game.overlay.patch(mend, true); } else if (info.gle) await ed.updateMod({ gle: { ...info.gle, patches: `${info.gle.patches}\n${lines.join("\n")}` } }); else await ed.updateMod({ patches: `${info.patches || ""}\n${lines.join("\n")}`.trim() }); await refreshGle();
}
/** What the checks of the whole game need to know about the mod. */
export const wholeGame = () => ({ galaxies: ed.stages.galaxies.map((s: any) => s.name), titleOf: (n: string) => ed.galaxyTitle(n), info: ed.mod?.info, region: gleRegion(), makeRoom: giveRoom });
// The saves of a mod in an XML go beside its files.
const savesOf = (o: any) => { const p = o.mod.patches[0], root = String(p?.attrs?.root ?? p?.root ?? ""); return root && root !== "/" ? "saves" : `/${o.slug}/saves`; };

// ---- Galaxies ---------------------------------------------------------------------------------------
const pageOf = (n: number) => ({ PageNumber: Math.floor(n / 7) + 1, slot: (n % 7) + 1 });
/** The panes of a line of the star list. */
export const panes = (slot: number, medal = false) => ({ GalaxyPane: `Galaxy${slot}`, StarPane: `Star${slot}`, CompletePane: `Comp${slot}`, MedalPane: medal ? `Medal${slot}` : "" });
/** Puts a galaxy on the first free line of the star list. */
export function listGalaxy(name: string, medal = false) {
  const t = ed.gle!.system.GalaxyOrderList, used = new Set(t.rows.map((r: any) => `${r.PageNumber}|${r.GalaxyPane}`)); if (t.rows.some((r: any) => r.GalaxyName === name)) return;
  let n = 0; while (used.has(`${pageOf(n).PageNumber}|Galaxy${pageOf(n).slot}`)) n++; const { PageNumber, slot } = pageOf(n), pages = ed.gle!.system.GameSettings, most = pages?.rows.find((r: any) => r.Type === "MaxPages");
  ed.game.history.join(() => { if (most && most.Param00Int < PageNumber) core.setRow(ed.game, pages, most, { Param00Int: PageNumber }, "Pages of the star list"); core.addRow(ed.game, t, { PageNumber, GalaxyName: name, ...panes(slot, medal), PowerStarNum: 0 }, "Put into the star list"); });
}
/** The place a new file starts at. */
export function startHere(name: string, start = { zone: "", no: 0 }, star = 1) {
  const t = ed.gle!.system.SavePointList, row = t.rows.find((r: any) => r.id === 0), v = { GalaxyName: name, ScenarioNo: star, ZoneName: start.zone, MarioNo: start.no }; if (row) core.setRow(ed.game, t, row, v, "Start of the game"); else core.addRow(ed.game, t, { id: 0, ...v, Player: -1, ResultPathId: -1, EntryPathId: -1, EntireLevelFlag: 0 }, "Start of the game", 0);
}
/** The saved values that the rules of a galaxy need (scores, times), as far as the game does not have them. */
export function keepValues(stage: any) { const t = ed.gle?.system.GameEventValueTable, lost = t ? core.missingValues(stage, t) : []; if (lost.length) core.addValues(ed.game, t, lost); }
/** Makes a galaxy of the game ready for the engine and lets the game know it. */
export async function useGalaxy(name: string) {
  if (!(await ed.ensureMod())) return false;
  return !!(await ed.during(`Preparing ${ed.galaxyTitle(name)}`, async () => {
    const stage = ed.stage?.name === name ? ed.stage : await openStage(ed.game, name); if (!core.isGleGalaxy(stage)) await prepareStage(ed.game, stage, { version: ed.engine }); await core.register(ed.game, name); keepValues(stage); await shareMemory(ed.game, [[name, null]], { engine: true }); await fillNames(ed.game, name, { titleOf: (n: string) => ed.galaxyTitle(n), engine: true }); await refreshGle(true); return true;
  }));
}
/** Asks which galaxy of the original game the new one takes over, and makes it ready. */
export async function takeGalaxy() {
  const { registered, system } = ed.gle!, known = new Set(registered.map((n) => n.toLowerCase())), start = system.SavePointList?.rows.find((r: any) => r.id === 0)?.GalaxyName, named = (n: string) => ed.names.galaxies.has(n), all = ed.stages.galaxies.map((s: any) => s.name as string), rest = all.filter((n) => !known.has(n.toLowerCase()) && !/^WorldMap0\d/.test(n)).sort((a, b) => Number(named(b)) - Number(named(a)) || ed.galaxyTitle(a).localeCompare(ed.galaxyTitle(b))); if (!rest.length) { toast("Every galaxy of the game is in it already"); return; }
  const v = await dialogs.form({ title: "Take over a galaxy of the game", description: "It becomes one of your galaxies, with everything that is placed in it.", confirmLabel: "Take it over", fields: [{ key: "name", label: "Galaxy", type: "select", value: rest[0], options: rest.map((n) => [n, `${ed.galaxyTitle(n)}${named(n) ? "" : " (no name in the game)"}`]) }, { key: "list", label: "Put it into the star list", type: "switch", value: true }, ...(start ? [] : [{ key: "start", label: "New games begin here", type: "switch" as const, value: true }])] });
  if (!v || !(await useGalaxy(v.name))) return; if (v.list) listGalaxy(v.name, true); if (v.start) startHere(v.name);
}
export async function removeGalaxy(name: string) {
  const own = !(await ed.game.readOriginal(`StageData/${name}/${name}Map.arc`)), title = ed.galaxyTitle(name);
  if (!(await dialogs.confirm({ title: own ? `Delete ${title}?` : `Take ${title} out of the game?`, description: own ? "Its files are deleted from the mod. This cannot be undone." : "The game no longer knows it. Its files stay in the mod.", confirmLabel: own ? "Delete" : "Take it out", destructive: own }))) return;
  const clean = !ed.game.dirty; if (ed.stage?.name === name && own) ed.closeStage(); await ed.during(own ? "Deleting the galaxy" : "Taking the galaxy out", async () => { await core.unlist(ed.game, [name]); if (own) { await shareMemory(ed.game, [[name, null]]); await core.deleteGleGalaxy(ed.game, name); await (await import("./new-galaxy")).forgetGalaxy(name); } else await core.register(ed.game, name, false); if (clean && ed.game.dirty) await ed.save(); await refreshGle(true); });
}

// ---- Ways between galaxies ----------------------------------------------------------------------------
/** An entry of the warps of a galaxy or of one of its zones. areas, exits, talks: what uses it. */
export interface Way { from: string; zone: string; index: number; to: string; star: number; startZone: string; start: number; areas: number; exits: string[]; talks: number; used: boolean }
/** after: the star of the galaxy it counts for, when the way is taken after a star or when leaving. bare: only the area is placed, without a pipe to see. */
export interface NewWay { from: string; to: string; how: "walk" | "star" | "leave"; star: number; startZone: string; start: number; after: number; bare?: boolean }
const stageOf = async (name: string) => (ed.stage?.name === name ? ed.stage : openStage(ed.game, name));
/** Shows a galaxy to place something in it. false: it opens in its own window, and the work goes on there. */
const shown = async (name: string, job: "makeWay" | "placeWay" | "showWay", what: NewWay | Way) => { if (ed.stage?.name !== name && ed.settings.newWindows !== false) { await openGalaxy(name, `way:${JSON.stringify([job, what])}`); return false; } if (ed.stage?.name !== name) await ed.openStage(name); else ed.setWorkspace("level"); return ed.stage?.name === name; };
/** The area Mario walks into: 5 metres wide, standing on the ground. */
const DOOR_SIZE = { scale_x: 0.5, scale_y: 0.5, scale_z: 0.5 }, DOOR = { Obj_arg1: -1, ...DOOR_SIZE };
const titleOf = (to: string) => (to === "FileSelect" ? "the title screen" : ed.galaxyTitle(to));
export async function placeDoor(zone: string, index: number, to: string, bare = false) {
  ed.zone = zone; if (bare) { await ed.startPlacing("area", "SceneChangeArea", { Obj_arg0: index, ...DOOR }, false, { hint: `Click where Mario leaves for ${titleOf(to)}` }); return; }
  await ed.startPlacing("object", PIPE, {}, false, { hint: `Click where the pipe to ${titleOf(to)} stands`, put: (spot) => ed.placeTogether(spot, pipeItems(index), PIPE_UP, `Pipe to ${titleOf(to)}`) });
}
/** May the editor put a pipe there by itself? Only on the round planet that a galaxy made here begins with. */
export async function canPipe(from: string) { const stage = await stageOf(from), planet = homePlanet(stage); return !!planet && !!pipeSpot(stage, await (await import("./new-galaxy")).radiusOf(planet)); }
/** Puts a pipe near the start of a galaxy that leads to another one, and saves. */
export async function pipeTo(from: string, to: string) {
  const stage = await stageOf(from), zone = stage.main, planet = homePlanet(stage), spot = planet && pipeSpot(stage, await (await import("./new-galaxy")).radiusOf(planet)), lists: Record<string, any> = { object: zone.list("object", "Common"), area: zone.list("area", "Common") }; if (!spot || !lists.object || !lists.area) return false;
  const items = pipeItems(await wayTo(ed.game, stage, zone, { galaxy: to, star: -1 })); ed.game.edit(`Pipe to ${titleOf(to)}`, items.map((i) => lists[i.kind].table), () => { for (const i of items) lists[i.kind].table.rows.push(defaultRow(lists[i.kind].table, i.kind, { l_id: nextFree(zone.items(i.kind).map((x: any) => x.row.l_id)), ...spot, ...i.values })); });
  if (!(await ed.save())) return false; await ed.reread(true); return true;
}
export async function makeWay(v: NewWay) {
  if (!(await ed.ensureMod())) return; const at = { galaxy: v.to, star: v.star, startZone: v.startZone, start: v.start };
  if (v.how === "walk") { if (!(await shown(v.from, "makeWay", v))) return; const zone = ed.stage.zones.get(ed.zone) || ed.stage.main, index = await wayTo(ed.game, ed.stage, zone, at); await placeDoor(zone.name, index, v.to, v.bare); return; }
  const stage = await stageOf(v.from), index = await wayTo(ed.game, stage, stage.main, at); await setExit(ed.game, stage, v.how === "star" ? "OnStarGet" : "OnExit", index, v.after); toast.success(`${ed.galaxyTitle(v.from)} leads to ${v.to === "FileSelect" ? "the title screen" : ed.galaxyTitle(v.to)}`, { description: v.how === "star" ? "After a star." : "When leaving." });
}
// ---- Placing what the engine adds, with the lists it needs written on the way ------------------------
const CHECK = { PowerStarNum: 1, TicoCoinNum: 0, FlagName1: "", RequireScenarioName1: "", EventValueName1: "", EventValue1: 0, Invert: 0 }, SAVED = { FlagName: "", EventValueName: "" };
const entryOf = async (list: string, label: string) => { const t = await core.needZoneTable(ed.game, ed.stage, ed.stage.main, list); core.addRow(ed.game, t, list === "ScenarioSwitch" ? { ...CHECK } : { ...SAVED }, label); return t.rows.length - 1; };
const setNumber = (e: Entry, Obj_arg0: number, label: string) => ed.setValues([{ entry: e, values: { Obj_arg0 } }], label);
export async function chooseDoor(e: Entry) { const v = (await dialogs.open("newWay", { from: ed.stage.name, pick: true, there: true })) as NewWay | null; if (v) setNumber(e, await wayTo(ed.game, ed.stage, e.zone, { galaxy: v.to, star: v.star, startZone: v.startZone, start: v.start }), `Lead to ${ed.galaxyTitle(v.to)}`); }
export async function newEntryFor(e: Entry, list: string) { setNumber(e, await entryOf(list, "New entry"), list === "ScenarioSwitch" ? "Say what it waits for" : "Say what it writes"); }
/** An entry several things share: this one gets a copy. */
export function ownEntryFor(e: Entry, list: string, zone: any, row: any) { const t = core.zoneTable(zone, list); core.addRow(ed.game, t, { ...row }, "An entry of its own"); setNumber(e, t.rows.length - 1, "An entry of its own"); }
export const quickPos = (zone: any, n: number) => (n >= 0 ? zone.items("pos").find((i: any) => i.row.PosName === `QuickWarpPos${n}`) : null);
const freeQuick = (zone: any) => { const used = new Set<number>([...zone.items("pos").map((i: any) => Number(/^QuickWarpPos(\d+)$/.exec(i.row.PosName)?.[1] ?? -1)), ...zone.items("area").filter((i: any) => i.row.name === "QuickWarpArea").map((i: any) => i.row.Obj_arg0)]); let n = 0; while (used.has(n)) n++; return n; };
/** The other end of an area: the position a warp inside the galaxy leads to, or the start point of a checkpoint. */
export async function placeArrival(e: Entry) {
  ed.zone = e.zone.name; if (e.row.name === "RestartArea") { await ed.startPlacing("start", "Mario", {}, false, { hint: "Click where Mario comes back", then: (rows) => setNumber(e, rows[0].MarioNo, "Change the checkpoint") }); return; }
  const n = e.row.Obj_arg0 >= 0 ? e.row.Obj_arg0 : freeQuick(e.zone); if (n !== e.row.Obj_arg0) setNumber(e, n, "Number of the warp"); await ed.startPlacing("pos", "GeneralPos", { PosName: `QuickWarpPos${n}` }, false, { hint: "Click where Mario appears" });
}
/** From the Add menu: asks what has to be known, then lets it be placed. */
export async function addEngine(name: string) {
  if (!ed.stage || !ed.gle) return; ed.setWorkspace("level"); const zone = ed.stage.zones.get(ed.zone) || ed.stage.main, entry = (rows: any[]) => zone.items().find((i: any) => i.row === rows[0]);
  if (name === "SceneChangeArea") { const v = (await dialogs.open("newWay", { from: ed.stage.name, pick: true })) as NewWay | null; if (v) await placeDoor(zone.name, await wayTo(ed.game, ed.stage, zone, { galaxy: v.to, star: v.star, startZone: v.startZone, start: v.start }), v.to, v.bare); return; }
  if (name === "ScenarioSwitch" || name === "SetFlagSwitch") { await ed.startPlacing("object", name, name === "ScenarioSwitch" ? {} : { Obj_arg1: 1, Obj_arg2: 1 }, false, { hint: "Click anywhere: it cannot be seen in the game", then: async (rows) => { const e = entry(rows); if (e) await newEntryFor(e, name); } }); return; }
  if (name === "QuickWarpArea") { const n = freeQuick(zone); await ed.startPlacing("area", name, { Obj_arg0: n, Obj_arg1: 30, Obj_arg3: 30, Obj_arg5: 30, ...DOOR_SIZE }, false, { hint: "Click where Mario walks in", then: () => ed.startPlacing("pos", "GeneralPos", { PosName: `QuickWarpPos${n}` }, false, { hint: "Now click where Mario appears" }) }); return; }
  if (name === "RestartArea") { await ed.startPlacing("area", name, DOOR_SIZE, false, { hint: "Click where the checkpoint is reached", then: async (rows) => { const e = entry(rows); if (e) await placeArrival(e); } }); return; }
  await ed.startPlacing("area", name, name === "GalaxyInfoArea" ? { Obj_arg0: 0 } : {}, false);
}
export async function placeWay(w: Way) { if (await shown(w.from, "placeWay", w)) await placeDoor(w.zone, w.index, w.to); }
export async function showWay(w: Way) {
  if (!(await shown(w.from, "showWay", w))) return; const find = () => ed.stage.zones.get(w.zone)?.items("area").filter((i: any) => /^SceneChangeArea/.test(i.row.name) && i.row.Obj_arg0 === w.index) || [];
  for (let i = 0; i < 100 && !(ed.viewport?.stage && !ed.viewport.pending); i++) await new Promise((r) => setTimeout(r, 100)); const list = find(); if (list.length) ed.select(list, { focus: true });
}
/** Conversations name a warp or a check by its number: when they use one after this, the numbers must stay. */
export async function removeNumbered(stage: any, zone: any, list: string, row: any, label: string, talks: number[] = []) {
  const at = core.zoneTable(zone, list).rows.indexOf(row), users = usersOf(stage, zone, list).filter((u: any) => u.row[u.field] === at && u.item);
  if (talks.some((n) => n >= at)) { toast("It cannot be taken out", { description: talks.includes(at) ? "A conversation uses it. Change the conversation first." : "A conversation uses an entry after this one by its number, which would change. Give this one another use instead." }); return false; }
  if (users.length && !(await dialogs.confirm({ title: `${label}?`, description: `${plural(users.length, "thing")} in the galaxy ${users.length === 1 ? "uses" : "use"} it: ${users.length === 1 ? "it stays, and does" : "they stay, and do"} nothing until another is chosen.`, confirmLabel: "Delete" }))) return false;
  removeEntry(ed.game, stage, zone, list, row, label); return true;
}
/** Takes a way out, with the areas that lead to it. */
export async function removeWay(w: Way) {
  const stage = await stageOf(w.from), zone = stage.zones.get(w.zone), row = zone && core.zoneTable(zone, "ChangeSceneListInfo")?.rows[w.index]; if (!row) return; const talks = zone === stage.main ? await talkNumbers(stage, 5) : [];
  const areas = zone.items("area").filter((i: any) => /^SceneChangeArea/.test(i.row.name) && i.row.Obj_arg0 === w.index); if (talks.some((n) => n >= w.index)) { await removeNumbered(stage, zone, "ChangeSceneListInfo", row, "Delete the way", talks); return; }
  if (areas.length && !(await dialogs.confirm({ title: "Delete this way?", description: `${areas.length === 1 ? "The area Mario walks into goes" : `The ${areas.length} areas Mario walks into go`} with it.`, confirmLabel: "Delete", destructive: true }))) return;
  removeEntry(ed.game, stage, zone, "ChangeSceneListInfo", row, "Delete a way", areas); if (stage === ed.stage) ed.viewport?.sync();
}
/** The numbers conversations of a galaxy use: 5 its warps (actions), 7 its checks (questions). */
export async function talkNumbers(stage: any, kind: number, type = "event"): Promise<number[]> {
  if (!ed.language) return []; const [{ messageFolder }, { parseMSBF }] = await Promise.all([import("../../js/core/names.js"), import("../../js/formats/flow.js")]), out: number[] = [];
  for (const z of stage.zones.keys()) { const doc = await ed.game.peek(`${messageFolder(ed.game, ed.language)}/${z}.arc`).catch(() => null); for (const f of doc?.files || []) if (/\.msbf$/i.test(f.path)) for (const n of (parseMSBF(f.data) as any).nodes) if (n.type === type && (type === "event" ? n.event < 2 : n.condition === 1) && n.arg >> 12 === kind) out.push(n.arg & 0xfff); } return out;
}

// ---- Titles of the pages of the star list --------------------------------------------------------------
/** Deleting an entry of the open galaxy that things use by its number. talks: how conversations ask for it. */
export const takeOut = (zone: any, list: string, label: string, talks?: [number | null, string]) => async (row: any) => removeNumbered(ed.stage, zone, list, row, label, talks && zone === ed.stage.main ? await talkNumbers(ed.stage, talks[0] as number, talks[1]) : []);
const LIST_TEXTS = "Layout_AllStarList";
export async function pageTitles(): Promise<Record<number, string>> {
  const doc = await listTexts(), out: Record<number, string> = {}, inner = doc?.files.find((f: any) => f.path.toLowerCase().endsWith(`${LIST_TEXTS.toLowerCase()}.msbt`))?.path; if (inner) for (const m of doc.text(inner).messages) { const n = /^AllStarList_Title(\d+)$/.exec(m.name); if (n) out[Number(n[1])] = m.text; } return out;
}
async function listTexts() { const { messageFolder } = await import("../../js/core/names.js"); return ed.game.archive(`${messageFolder(ed.game, ed.language!)}/LayoutMessage.arc`).catch(() => null); }
export async function setPageTitle(page: number, text: string) {
  const { change } = await import("../../js/core/messages.js"), doc = await listTexts(); if (!doc) return; await openLanguages(ed.game, ed.language!, doc); const inner = doc.files.find((f: any) => f.path.toLowerCase().endsWith(`${LIST_TEXTS.toLowerCase()}.msbt`))?.path, name = `AllStarList_Title${page}`; if (!inner) return;
  change(ed.game, doc, inner, `Title of page ${page}`, (w: any) => { const i = w.find(name); if (i < 0) w.add(name, text, w.messages[0]); else w.messages[i].text = text; });
}
