// Making a galaxy: in the place of one of the game's, on a world map, in a world started over for it, or
// for Galaxy Level Engine. The files themselves are written in web/js/core/make-galaxy.js.
import { toast } from "sonner";
import * as core from "../../js/core/make-galaxy.js";
import { closeBook, fillNames } from "../../js/core/repairs.js";
import { createGleGalaxy } from "../../js/core/gle.js";
import * as info from "../../js/core/galaxy-info.js";
import { addLetters } from "../../js/core/big-letters.js";
import { makeMiniature, makeObject, replaceModel } from "../../js/core/new-model.js";
import { miniatureOf } from "../../js/data/worlds.js";
import { setWorldOf, worldTitle } from "../../js/core/world-map.js";
import { ed } from "./editor";
import { openStage } from "../../js/core/stage.js";
import { prepareStage } from "../../js/core/engine-objects.js";
import { shareMemory } from "../../js/core/memory.js";
import { dialogs } from "./dialogs-store";
import { openGalaxy } from "./windows";
import type { MadeModel } from "../views/ImportModelDialog";
import type { MadeTrack } from "./media";

/** replace: `name` is the galaxy whose place it takes. map, world: a point of a world. engine: Galaxy Level Engine. */
export type Place = "replace" | "map" | "world" | "engine";
export interface NewGalaxy {
  place: Place; name: string; title: string; like: string | null; stars: string[]; planet: string; sky: string;
  /** The galaxy whose music it has: "" for none, null to leave the music alone. */
  music: string | null;
  /** Files of one's own: an audio file for its music, its picture, a planet and a sky (`planet` and `sky` have their names), the model of its miniature. */
  track?: MadeTrack | null; picture?: HTMLCanvasElement | null; models?: MadeModel[]; ownMiniature?: Uint8Array | null;
  /** miniature: "" leaves the one there is. */
  world: number; beside: number; after: number; miniature: string; worldName: string;
  /** For Galaxy Level Engine: what it is, whether the star list has it, whether new games start there. */
  mode: number; list: boolean; start: boolean;
  /** A galaxy near whose start a pipe is put that leads here. */
  pipeFrom?: string;
}
/** How far the top of a planet is from its middle, as the 3D view draws it. */
export async function radiusOf(planet: string) { const tops = ((await ed.library.get(planet).catch(() => [])) as any[]).filter((a) => a.draws?.length).map((a) => a.bounds.max.y as number); return tops.length ? Math.max(100, ...tops) : 1000; }
// Small galaxies, whose tables a bare one starts from.
const BARE = ["RedBlueExGalaxy", "TemplateGalaxy", "OmoteuLandGalaxy", "IslandFleetGalaxy"];
const NO_WORLD = 10; // where the game keeps the galaxies that are on no map
export const isOwnGalaxy = async (name: string) => !(await ed.game.readOriginal(`StageData/${name}/${name}Scenario.arc`));
/** Files written straight to the disk: this window and the others read them again. */
async function written(paths: any[]) { ed.told(paths); await ed.reread(true); }

export async function newGalaxy(v: NewGalaxy) {
  if (!(await makeGalaxy(v))) return false;
  if (v.place === "map" || v.place === "world") toast.success(`${v.title} is in ${ed.worldName(v.world)}`, { description: "Its point, the way to it and its miniature can be changed on the world map.", action: { label: "World map", onClick: () => ed.setWorkspace("worldmap") }, duration: 10000 });
  await openGalaxy(v.name); return true;
}
/** Writes the galaxy and saves, without opening it. */
export async function makeGalaxy(v: NewGalaxy) {
  if (v.place === "engine" && !ed.gle) { const { installEngine } = await import("./gle"); if (!(await installEngine()) || !ed.gle) return false; }
  if (!(await ed.ensureMod()) || (ed.game.dirty && !(await ed.save()))) return false; const game = ed.game, engine = !!ed.gle, two = game.id === "smg2";
  const ok = await ed.during(`Making ${v.title}`, async (step) => {
    const taken = await game.exists(`StageData/${v.name}/${v.name}Scenario.arc`); let like = v.like; if (!like) for (const n of taken ? [v.name] : BARE) if (await game.exists(`StageData/${n}/${n}Scenario.arc`)) { like = n; break; } like ??= ed.stages.galaxies[0]?.name || null; if (!like) throw new Error("There is no galaxy to take the tables from: set the folder of the game first.");
    const maps = two && !engine ? await core.worldMaps(game) : new Map(), map = v.place === "map" || v.place === "world" ? maps.get(v.world) : null, world = map ? v.world : two && !engine && taken ? ed.worlds.get(v.name) ?? null : null; if ((v.place === "map" || v.place === "world") && !map) throw new Error(`${worldTitle(v.world)} has no map`);
    if (engine) { const { giveRoom } = await import("./gle"); await giveRoom(); }
    if (v.models?.length) { step("Writing your models"); for (const m of v.models) { await makeObject(game, { name: m.name, kind: m.kind, files: m.files as any }); await ed.describe({ [m.name]: { title: m.title || undefined, group: m.group } }, () => true); } ed.library.planets = null; }
    step("Writing its files"); const what = { like, empty: !v.like, stars: v.stars.length, mode: v.mode, world, ground: v.like ? null : { planet: v.planet || null, sky: v.sky || null, radius: v.planet ? await radiusOf(v.planet) : 1000 } };
    const files = await (engine ? createGleGalaxy(game, v.name, what) : core.createGalaxy(game, v.name, what as any));
    step("Writing its names"); const stars = v.like ? new Map((await core.starsOf(game, v.name)).flatMap((n: number) => { const s = ed.names.stars.get(`${v.like}${n}`); return s === undefined ? [] : [[n, s] as [number, string]]; })) : v.mode ? [""] /* a hub has a star too, that nobody sees */ : v.stars.map((s, i) => s.trim() || `Star ${i + 1}`); if (ed.language) await core.nameGalaxy(game, ed.language, v.name, v.title, stars as any); await fillNames(game, v.name, { titleOf: () => v.title, engine });
    const miniature = two && v.ownMiniature ? await makeMiniature(game, v.name, v.ownMiniature) : v.miniature;
    if (!map && v.place === "replace" && !engine) {
      // Galaxy 2 names the miniature on its map; Galaxy 1 has a fixed one for each galaxy, whose model changes.
      if (two && miniature) for (const { map: m, row } of core.placesOf(maps, v.name)) m.set(row, { MiniatureName: miniature }, "Change miniature");
      if (!two && v.ownMiniature) { const n = miniatureOf(v.name), doc = await game.archive(`ObjectData/${n}.arc`); if (doc) replaceModel(game, doc, n, v.ownMiniature); }
    }
    if (map) {
      step("Putting it on the map"); if (v.place === "map") { const from = map.point(v.beside) || map.points[0]; core.placeGalaxy(map, v.name, miniature, { beside: from.Index, after: v.after }); }
      else { for (const n of core.startWorldOver(map, v.name, miniature)) if (n !== v.name && ed.stages.galaxies.some((s: any) => s.name === n)) await setWorldOf(game, n, NO_WORLD).catch(() => {}); if (v.worldName.trim() && ed.language) { await core.nameGalaxy(game, ed.language, `WorldMap0${v.world}Galaxy`, v.worldName.trim()); await addLetters(game, v.worldName); } }
    }
    const { addTrack, readMedia } = await import("./media"), music = await readMedia();
    if (two && (v.music !== null || v.like)) { const id = v.music ? music?.trackOf(v.music).id : null; if (music?.canChoose && v.like && v.like !== v.name) music.copy(v.like, v.name, v.music !== v.like); if (music?.canChoose && id && v.music !== v.like) music.choose(v.name, 0, id); }
    if (v.track) { step("Writing its music"); if (two) await addTrack(v.track, [v.name, 0], music); else { const f = await music?.file(music.trackOf(v.name).id), data = v.track.data; if (f) game.edit(`Audio of ${v.title}`, [f], () => { f.data = data; }); const id = music?.trackOf(v.name).id; if (v.track.song && music?.beside.can(id)) music.beside.write(id, v.track.song, `Beat and chords of ${v.title}`); } }
    // A list of the game may show a picture of each galaxy: one that has none starts with that of the galaxy it was made like.
    const pictures = await game.archive(info.PICTURES).catch(() => null), own = v.picture, from = !own && pictures && !info.hasPicture(pictures, v.name) && [v.like, "IslandFleetGalaxy", like].find((n) => n && info.hasPicture(pictures, n)); if (from) info.setPicture(game, pictures, v.name, info.readPicture(pictures, from)!.rgba); if (pictures && own) info.setPicture(game, pictures, v.name, new Uint8Array(own.getContext("2d")!.getImageData(0, 0, own.width, own.height).data));
    await written(files); await shareMemory(game, [[v.name, v.like || ""]], { engine }); if (engine) { const { keepValues, listGalaxy, startHere } = await import("./gle"); if (v.like) { const stage = await openStage(game, v.name); await prepareStage(game, stage, { version: ed.engine }); keepValues(stage); } if (v.list && !v.mode) listGalaxy(v.name); if (v.start) startHere(v.name); } else if (two && v.like) await closeBook(game, await openStage(game, v.name)); return true;
  });
  if (!ok || !(await ed.save())) return false; await ed.reread(true);
  if (v.pipeFrom && ed.gle) await ed.during(`A pipe to ${v.title}`, async () => { if (!(await (await import("./gle")).pipeTo(v.pipeFrom!, v.name))) toast("There was no room for the pipe", { description: "Drag from one galaxy to the other on the map, and place it by hand." }); }); return true;
}

/** What a galaxy that is deleted leaves elsewhere: its points on the maps, its picture, its music, and the miniature and the track that only it had. */
export async function forgetGalaxy(name: string) {
  const game = ed.game, { readMedia } = await import("./media"), maps = ed.gle ? new Map() : await core.worldMaps(game), minis = core.placesOf(maps, name).map((p: any) => p.row.MiniatureName as string); core.takeOffMaps(maps, name);
  for (const m of new Set(minis)) { const path = `ObjectData/${m}.arc`; if (![...maps.values()].some((x: any) => x.galaxies.some((g: any) => g.MiniatureName === m)) && game.modFiles.has(path.toLowerCase()) && !(await game.readOriginal(path))) await game.removeOwn([path]); }
  const pictures = await game.archive(info.PICTURES).catch(() => null); if (pictures && info.hasPicture(pictures, name)) await info.restorePicture(game, pictures, name);
  await (await readMedia())?.forget(name);
}
/** Deletes a galaxy that is not one of the game's, or puts the original of one back. */
export async function takeBack(name: string) {
  const title = ed.galaxyTitle(name), own = await isOwnGalaxy(name), game = ed.game, from = name.toLowerCase();
  if (!(await dialogs.confirm({ title: own ? `Delete ${title}?` : `Put the original of ${title} back?`, description: own ? "Its files are deleted, and its miniature is taken off the world map. This cannot be undone." : "The galaxy, its names and its music become those of the disc again. What you changed in it is lost.", confirmLabel: own ? "Delete" : "Put it back", destructive: true }))) return false;
  if (ed.game.dirty && !(await ed.save())) return false; if (ed.stage?.name === name) ed.closeStage();
  const ok = await ed.during(own ? "Deleting the galaxy" : "Putting the original back", async () => {
    const files = [...game.modFiles].filter((p: string) => p.startsWith(`stagedata/${from}/`) || p === `stagedata/${from}.arc`) as string[]; await game.removeOwn(files);
    if (own) await forgetGalaxy(name); else { if (ed.language) await core.restoreNames(game, name); const { restoreGalaxy, whenMedia } = await import("./media"); await whenMedia(); await restoreGalaxy(name); } if (!ed.gle) await shareMemory(game, [[name, null]]);
    await written(files); return true;
  });
  if (!ok || (ed.game.dirty && !(await ed.save()))) return false; await ed.reread(true); toast.success(own ? `${title} is deleted` : `${ed.galaxyTitle(name)} is as it was`); return true;
}
