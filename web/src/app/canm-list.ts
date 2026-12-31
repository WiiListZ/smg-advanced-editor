// The camera files (.canm) of the open galaxy: its intros, and the flights the game plays there, which are kept with
// objects and shown around them. Any of them opens in the 3D view with its keyframes, also from Files.
import * as React from "react";
import { toast } from "sonner";
import { CAMERA_FILES, filesPlayed } from "../../js/data/camera-files.js";
import { PLACES1, PLACES2 } from "../../js/data/cutscene-places.js";
import { sceneCast } from "../../js/data/scene-casts.js";
import { modelNameOf } from "../../js/data/object-models.js";
import { objectInfo } from "../../js/core/names.js";
import { useJob } from "./common";
import { scene } from "./cutscene";
import { dialogs } from "./dialogs-store";
import { ed, type Entry } from "./editor";
import { intro } from "./intro";
import { openGalaxy } from "./windows";

export interface CameraArchive { name: string; title: string; files: string[] }
const low = (s: string) => s.toLowerCase(), last = (p: string) => p.split("/").pop()!, bare = (p: string) => last(p).replace(/\.\w+$/, ""), isObject = (p: string) => /^ObjectData\/[^/]+\.arc$/i.test(p), camerasOf = (doc: any): string[] => doc.files.filter((f: any) => /\.canm$/i.test(f.path)).map((f: any) => bare(f.path));
const stock = (): Record<string, [string, string]> => (CAMERA_FILES as any)[ed.game?.id] || {}, ownerOf = (archive: string) => archive.replace(/(BattleDemo|Demo|Anim)$/i, "");
export const archiveTitle = (archive: string) => { const o = objectInfo(ownerOf(archive), ed.game.id); return o.title; };
/** The things of the open galaxy that have their camera files in this archive. */
export function around(archive: string): Entry[] {
  const all = [low(archive), low(ownerOf(archive))], out: Entry[] = []; for (const e of ed.viewport?.entries.values() || []) if (e.row?.name && e.kind !== "start" && [e.row.name, modelNameOf(e.row.name)].some((n: any) => n && all.includes(low(n)))) out.push(e); return out;
}
const start = () => { const l = [...(ed.viewport?.entries.values() || [])].filter((e: any) => e.kind === "start") as any[]; return l.find((e) => e.on && !e.row.MarioNo) || l.find((e) => e.on) || l[0] || null; };

/** Those of an archive that the open galaxy plays. */
function playedHere(archive: string, files: string[]): string[] {
  const names = new Set([low(ed.stage?.name || "")]); for (const e of ed.viewport?.entries.values() || []) if (e.row?.name && e.kind !== "start") names.add(low(e.row.name)); return filesPlayed(ed.game.id, archive, files, (w: string) => names.has(low(w)), around(archive).length > 0);
}
// Told from the middle of the galaxy and not from something in it.
const MIDDLE: any = { middle: true, row: {} };
/** Where a scene of this galaxy plays that shows the flight: a place or an object. */
function sceneOf(file: string): any {
  const game = ed.game.id, f = low(file), all = [...(ed.viewport?.entries.values() || [])] as any[]; for (const [sheet, zone, , galaxy] of (game === "smg2" ? PLACES2 : PLACES1) as string[][]) { if (galaxy !== ed.stage?.name) continue; const c: any = sceneCast(game, { sheet, zone }); if (!c || (c.anim !== f && low(c.film?.name || "") !== f)) continue;
    if (!c.at) return MIDDLE; const e = all.find((x) => (c.at[0] === "@" ? x.row?.name === c.at.slice(1) : x.kind === "pos" && x.row.PosName === c.at)); if (e) return e; } return null;
}

/** The files of the objects that the open galaxy plays, those of the open mod too. */
export function useCameraFiles(): CameraArchive[] {
  const game = ed.game, mine = useJob(async () => { // archives of the mod: they can have other files than those of the game
    const out = new Map<string, string[]>(); for (const p of [...(game?.modFiles || [])].filter((x: string) => isObject(x)).slice(0, 600)) if (!game.docs.has(p)) { const d = await game.peek(p).catch(() => null); if (d) out.set(low(bare(p)), camerasOf(d)); } return out;
  }, [game, game?.modFiles]).value;
  return React.useMemo(() => {
    const all = new Map<string, { name: string; files: string[] }>(); for (const [name, [, files]] of Object.entries(stock())) all.set(low(name), { name, files: files.split(" ") });
    const put = (name: string, files: string[]) => all.set(low(name), { name: all.get(low(name))?.name || name, files });
    for (const [k, files] of mine || []) put(k, files); for (const d of game?.docs.values() || []) if (d?.files && isObject(d.path)) put(bare(d.path), camerasOf(d)); // what is open now
    return [...all.values()].map((a) => ({ name: a.name, title: archiveTitle(a.name), files: playedHere(a.name, a.files) })).filter((a) => a.files.length).sort((a, b) => a.title.localeCompare(b.title) || a.name.localeCompare(b.name));
  }, [game, mine, ed.stage, ed.version]);
}

/** Opens a camera file of an object in the 3D view, seen around a thing of the open galaxy. at: another thing than the one it finds; null: Mario's start point. */
export async function openCanm(archive: string, file: string, at?: Entry | null, frame = 0) {
  const doc = await ed.game.archive(`ObjectData/${archive}.arc`).catch(() => null), want = low(`${file.replace(/\.canm$/i, "")}.canm`), f = doc?.files.find((x: any) => low(last(x.path)) === want); if (!f) { toast.error("This camera file is not there any more"); return; }
  const home = sceneOf(bare(f.path)), list = around(archive), others = home && !list.includes(home) ? [home, ...list] : list, entry = at === undefined ? list.find((e) => ed.selection.includes(e)) || home || list[0] || null : at; if (entry && !others.includes(entry)) others.push(entry);
  intro.openCutsceneFlight({ title: last(f.path), subtitle: `${archiveTitle(archive)}, ObjectData/${archive}.arc`, doc, path: f.path, ...scene.anchorOf(entry || start()), initialFrame: frame, back: "the list", restoreTab: { levelTab: "cameras", cameraTab: "files" }, onDone: () => ed.notify(),
    actor: entry?.assets?.[0] || null, around: { now: entry, list: others, title: (e, i) => (e === home ? (e.middle ? "Middle of the galaxy" : "Where its scene plays") : `${ed.objectTitle(e.row.name)}${others.length > 1 ? ` ${i + 1}` : ""}`), set: (e) => void openCanm(archive, file, e, intro.head) } });
}
/** The intro of a star, in the 3D view of its galaxy. */
export function openIntro(star: number) { if (intro.custom) intro.finishCustom(false); ed.setWorkspace("level"); if (ed.scenario !== star) ed.setScenario(star); ed.cameraTab = "intro"; ed.setLevelTab("cameras"); ed.notify(); }

/** Opens a camera file wherever it is kept: an intro in its galaxy, that of an object in a galaxy that has the object. */
export async function openCameraFile(path: string, inner: string) {
  const star = /startscenario(\d+)\.canm$/i.exec(inner), stage = /^StageData\/(?:([^/]+)\/)?([^/]+)\.arc$/i.exec(path);
  if (star && stage) { const g = stage[1] || stage[2]; if (ed.stage && low(ed.stage.name) === low(g)) openIntro(Number(star[1])); else await openGalaxy(g, `canm:${JSON.stringify([path, inner])}`); return; }
  const archive = bare(path), known = Object.entries(stock()).find(([k]) => low(k) === low(archive)), galaxy = known?.[1][0] || "", file = bare(inner), there = () => openGalaxy(galaxy, `canm:${JSON.stringify([path, inner])}`);
  if (ed.stage && (!galaxy || playedHere(archive, [file]).length || around(archive).length)) return openCanm(archive, file); if (!ed.stage && galaxy) return there();
  if (!ed.stage) { if (await dialogs.confirm({ title: "Open a galaxy first", description: "This flight is told around an object: in the 3D view of a galaxy it can be seen and changed.", confirmLabel: "Galaxies" })) ed.setWorkspace("galaxies"); return; }
  const a = await dialogs.choose({ title: `${archiveTitle(archive)} is in ${ed.galaxyTitle(galaxy)}`, description: "There the flight can be seen around it, as in the game. Here it is shown around Mario's start point.", confirmLabel: `Open ${ed.galaxyTitle(galaxy)}`, otherLabel: "Show it here" }); if (a === "confirm") return there(); if (a) return openCanm(archive, file, null);
}
