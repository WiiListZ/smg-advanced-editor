// The camera of one shot of a cutscene: whether it stands still, turns after somebody, goes along with them or
// moves by itself, and the keyframes of one that moves. Everything ends in the tables and files the game reads.
import * as THREE from "three";
import { toast } from "sonner";
import { aimCamera, canMove, retype, viewOf, worldToLocalPose } from "../../js/core/cameras.js";
import { MOVES, glideIn, glideOut, newShot, setGlideIn, stillCamera } from "../../js/core/cutscene-shots.js";
import * as S from "../../js/core/shots.js";
import { takesPart } from "../../js/core/scene-repairs.js";
import { modelNameOf } from "../../js/data/object-models.js";
import { KEEPER } from "../../js/data/scene-members.js";
import { NOBODY, keeperOf, people, reach, setShot, shotsOf, zoneMatrix } from "./cutscene-direct";
import { nameTitle, objectOf, placePrefix, scene as s, type Flight } from "./cutscene";
import { typeName } from "./play-camera";
import { ed } from "./editor";
import { keysFile } from "./intro";
import { sceneHelp } from "./scene-help";

/** still: stays where it is. turns: stays and looks after somebody. along: goes with them. moves: along keyframes. other: a type of the game that is none of these. */
export type Way = "still" | "turns" | "along" | "moves" | "other";
const WAYS: Record<string, Way> = { CAM_TYPE_POINT_FIX: "still", CAM_TYPE_EYEPOS_FIX: "turns", CAM_TYPE_XZ_PARA: "along", CAM_TYPE_OBJ_PARALLEL: "along" };
export interface Shot { event: any; row: any; cam: any; zone: any; film: any; flight: Flight | null | undefined; way: Way; name: string; who: string; n: number; of: number; start: number; end: number }
/** Whom a shot showed before its camera was made to move: from then on the row names who keeps the way. */
const showed = new WeakMap<any, { name: string; castId: number }>();
/** Whom a shot goes by: { name, castId } as the tables call them; an empty name is Mario. */
const goesBy = (row: any) => (row.AnimCameraName && row.CameraTargetName === keeperOf() ? showed.get(row) || { name: "", castId: -1 } : { name: row.CameraTargetName || "", castId: row.CameraTargetCastID ?? -1 });
/** The shot at a frame, or null where the game uses its own camera. */
export function shotNow(frame = s.head): Shot | null {
  if (!s.cut || !s.entry) return null; const c = s.shotAt(frame), all = shotsOf(), e = c.event, row = e?.row || null; if (!c.film && !row) return null; const own = row && s.cameraOf(row.PartName), cam = own?.row || null, flight = s.flightAt(frame), flies = !!c.film || !!row?.AnimCameraName, type = String(cam?.camtype || "");
  const start = c.film ? c.film.start : e.start, last = s.cut.layout().parts.at(-1), end = c.film ? c.film.end : Math.max(e.start + 1, Math.min(e.start + e.length, last ? last.start + last.length : Infinity)); if (!c.film && frame >= end) return null;
  return { event: c.film ? null : e, row: c.film ? null : row, cam, zone: own?.zone || s.entry.zone, film: c.film || null, flight, way: flies ? "moves" : WAYS[type] || (cam ? "other" : "still"), name: cam ? typeName(type) : "", who: (row && nameTitle(goesBy(row).name)) || "Mario", n: c.film ? -1 : all.findIndex((x: any) => x.row === row), of: all.length, start, end };
}
const flagsOf = (fov: number) => ({ fovy: Math.round(fov * 100) / 100, "flag.nofovy": Math.abs(fov - 45) > 0.05 ? 1 : 0 });
/** The values of a camera that goes by somebody and shows a view now. */
function following(way: "turns" | "along", base: any, stand: any, view: any) {
  const zoneUp = new THREE.Vector3(0, 1, 0).transformDirection(stand.zone), leans = stand.up.angleTo(zoneUp) > 0.3, type = way === "turns" ? "CAM_TYPE_EYEPOS_FIX" : leans ? "CAM_TYPE_OBJ_PARALLEL" : "CAM_TYPE_XZ_PARA";
  const first = { ...retype(base, type, stand, view.eye), ...flagsOf(view.fov), roll: 0, loffsetv: 0, "flag.collisionoff": 1, ...(way === "turns" ? { num1: leans ? 2 : 0 } : {}) }; return { ...first, ...aimCamera(first, stand, view) };
}
/** The new values of a camera that is moved in the picture: one that goes by somebody goes on doing so. null: this type can only be made to stand still. */
export function moved(row: any, cam: any, zone: any, view: any, frame: number, start: number): any { const stand = cam && cam.camtype !== "CAM_TYPE_POINT_FIX" && canMove(cam.camtype) ? s.standFor(row, zone, frame, start) : null, got = stand && aimCamera(cam, stand, view); return got ? { ...got, ...flagsOf(view.fov) } : null; }

/** The keyframe that was clicked last: the one the Delete key takes away. */
export const picked: { key: any } = { key: null };
/** The archive a file of keyframes is in, once it is open for changes. */
const docOf = (f: { path: string }): any => { const d = ed.game.docs.get(f.path.toLowerCase()) as any; return d?.files ? d : null; };
/** Opens it ahead, so that the first pull is written at once. */
export function ready(f: Flight | null | undefined) { if (f && !docOf(f)) void ed.game.archive(f.path).then(() => s.bump()).catch(() => {}); }
function write(f: Flight, keys: any, label: string, key?: string, then?: () => void) {
  const doc = docOf(f), put = (d: any) => { const data = keysFile(keys); s.edit(label, () => d.setFile(f.file, data), key, [d]); then?.(); s.bump(); }; if (doc) put(doc); else void ed.game.archive(f.path).then((d: any) => d && put(d)).catch((e: any) => ed.fail("The camera could not be changed", e));
}
/** The keyframe under the playhead: { n, t, key, shot }, or null. */
export function keyHere(f: Flight | null | undefined, frame = s.head): any { if (!f) return null; const k = S.keyNear(f.keys, frame - f.start, 1) as any; return k ? (S.keyList(f.keys) as any[]).find((x) => x.key === k.key) : null; }
/** The camera shows a view at a frame: the keyframe there takes it, or a new one is made. */
export function setFlightKey(view: any, frame = s.head, key?: string): boolean {
  const f = s.flightAt(frame); if (!f) return false; const k = S.copyFlight(f.keys) as any, t = Math.max(0, Math.round(frame) - f.start), at = keyHere(f, frame); if (t > k.frames - 1) k.frames = t + 1;
  S.setKey(k, at ? at.t : t, worldToLocalPose(view, f.inv), 1); write(f, k, at ? "Change a keyframe" : "Add a keyframe", key); return true;
}
const change = (label: string, fn: (k: any, at: any) => number | void, n = -1, key?: string) => { const f = s.flightAt(s.head); if (!f) return; const k = S.copyFlight(f.keys) as any, at = n >= 0 ? (S.keyList(k) as any[])[n] : null, to = fn(k, at); if (at && picked.key) picked.key = at.key; write(f, k, label, key, () => { if (typeof to === "number") s.seek(f.start + to); }); };
/** A keyframe at the playhead that changes nothing yet. */
export function addKey() { const f = s.flightAt(s.head); if (!f || keyHere(f)) return; s.stop(); const t = Math.round(s.head) - f.start; change("Add a keyframe", (k) => { if (t > k.frames - 1) { k.frames = t + 1; S.setKey(k, t, S.poseAt(k, t), 0); } else S.splitKey(k, t); }); }
export const moveKeyTo = (n: number, t: number) => change("Move a keyframe", (k, at) => S.moveKey(k, at.shot, at.key, t), n);
/** The numbers of a keyframe, as the level sees them: [camera x y z, looks at x y z, roll, zoom]. */
export const setKeyPose = (n: number, pose: number[], key?: string) => { const inv = s.flightAt(s.head)?.inv || null; change("Change a keyframe", (k, at) => { S.setKey(k, at.t, worldToLocalPose(viewOf(pose), inv), 0); }, n, key); };
/** Another file takes the place of the one a camera follows. */
export function useFile(f: Flight, data: Uint8Array) { void ed.game.archive(f.path).then((d: any) => { s.stop(); s.edit("Another camera file", () => d.setFile(f.file, data), undefined, [d]); s.bump(); }).catch((e: any) => ed.fail("The camera could not be changed", e)); }
export const setKeyStyle = (n: number, style: string) => change("How the camera passes a keyframe", (k, at) => { S.setStyle(k, at.shot, at.key, style); }, n);
export function deleteKey(n: number) { const f = s.flightAt(s.head); if (!f) return; if ((S.keyList(f.keys) as any[]).length < 2) { toast("One keyframe has to stay", { description: "Choose \"Stands still\" for a camera that does not move." }); return; } change("Delete a keyframe", (k, at) => { S.removeKey(k, at.shot, at.key); }, n); }
/** The whole flight in the time of the shot. */
export const fitFlight = (long: number) => change("Length of a camera flight", (k) => { S.setLength(k, long, true); });
/** From one keyframe to the next. */
export function stepKey(dir: 1 | -1) { const f = s.flightAt(s.head); if (!f) return; const t = s.head - f.start, all = S.keyList(f.keys) as any[], to = dir < 0 ? all.filter((k) => k.t < t - 1).at(-1) : all.find((k) => k.t > t + 1); s.stop(); if (to) s.seek(f.start + Math.round(to.t)); }

/** From one shot to the next. */
export function stepShot(dir: 1 | -1) { const all = shotsOf(), i = all.findLastIndex((e: any) => e.start <= s.head), at = all[i], to = dir < 0 && at && s.head > at.start + (s.playing ? 30 : 5) ? at : all[i + dir]; if (!to) return; s.select("camera", to.row); s.seek(to.start); }
/** How many frames the shot takes to come in; 0: a cut. */
export function comeIn(c: Shot, frames: number, key?: string) { const { row, cam } = c, to = setGlideIn(row, frames, cam) as any; s.edit("Way of the camera", () => { Object.assign(row, to.row); if (cam) Object.assign(cam, to.cam); }, key, cam ? [c.zone.cameras] : []); s.seek(c.start); }

// ---- From one way to another
/** Is a file of keyframes one that was made here for this scene, and used by no other shot? */
const mine = (f: Flight, row: any) => f.file.split("/").pop()!.toLowerCase().startsWith(`${placePrefix(s.item.sheet)}cam`.toLowerCase()) && !s.cut.rows("camera").some((r: any) => r !== row && String(r.AnimCameraName).toLowerCase() === String(row.AnimCameraName).toLowerCase());
/** Makes the camera of the shot at the playhead behave in another way. What it shows now stays. */
export async function setWay(way: "still" | "turns" | "along" | "moves") {
  if (way === "moves") { await makeMove(); return; } if (!s.inOpenGalaxy) return; s.stop(); let c = shotNow(); if (!c?.row || c.way === way) return; if (c.way !== "moves") { s.arrive(); c = shotNow()!; }
  const { row, cam, zone, flight } = c, at = Math.round(s.head), view = s.framing || s.shotAt(at).view || s.seen(at).view, table = zone.cameras, by = goesBy(row), stand = way === "still" ? null : s.standFor({ ...row, CameraTargetName: by.name, CameraTargetCastID: by.castId }, zone, at, c.start), flew = !!row.AnimCameraName, into = glideIn(row, cam), out = glideOut(row, cam); if (!view) return;
  if (!table) { toast.error("This zone has no table of cameras"); return; } if (way !== "still" && !stand) { toast(`${c.who} is not in this galaxy`, { description: "The camera has nobody to go by. Choose whom it shows first." }); return; }
  const doc = flew && flight && mine(flight, row) ? await ed.game.archive(flight.path).catch(() => null) : null;
  s.edit("Way of the camera", () => {
    if (doc) doc.removeFile(flight!.file); if (flew) Object.assign(row, { AnimCameraName: "", CameraTargetName: by.name, CameraTargetCastID: by.castId }); const id = s.cameraId(row.PartName), base = cam || newShot(table), next: any = { ...(way === "still" ? stillCamera(base, view, zoneMatrix(zone)) : following(way, base, stand, view)), id };
    if (flew) Object.assign(next, (setGlideIn(row, into, next) as any).cam, { camendint: out }); if (cam) Object.assign(cam, next); else table.rows.push(next);
  }, undefined, [table, ...(doc ? [doc] : [])]); s.select("camera", row); if (flew) s.arrive();
}
/** The first name for a file of keyframes of this scene that is free in an archive. */
function freeFile(doc: any) { const base = `${placePrefix(s.item.sheet)}Cam`, has = (n: string) => doc.files.some((f: any) => f.path.split("/").pop().toLowerCase() === n.toLowerCase()); let n = 1; while (has(`${base}${n}.canm`)) n++; const name = `${base}${n}.canm`; return s.game.id === "smg1" ? name.toLowerCase() : name; }
/** After a scene made here was copied or got another name: its moving cameras get files of their own, so that no other scene changes with them. move: nobody else needs the old ones. */
export async function ownFiles(move = false) {
  const own = `${placePrefix(s.item.sheet)}cam`.toLowerCase(), jobs = new Map<string, { doc: any; file: any; rows: any[] }>();
  for (const r of s.cut.rows("camera")) {
    const name = String(r.AnimCameraName || "").toLowerCase(); if (!/cam\d+\.canm$/.test(name) || name.startsWith(own)) continue; const o = objectOf(r.CameraTargetName); if (o === KEEPER) keeperOf(true);
    for (const n of new Set([o, o && modelNameOf(o)])) { const doc: any = n && (await ed.game.archive(`ObjectData/${n}.arc`).catch(() => null)), file = doc?.files?.find((f: any) => f.path.split("/").pop().toLowerCase() === name); if (!file) continue; const key = `${n}|${name}`, job = jobs.get(key); if (job) job.rows.push(r); else jobs.set(key, { doc, file, rows: [r] }); break; }
  }
  if (jobs.size) s.edit("Files of the cameras", () => { for (const { doc, file, rows } of jobs.values()) { const name = freeFile(doc); doc.setFile(name, file.data); if (move) doc.removeFile(file.path); for (const r of rows) r.AnimCameraName = name; } }, undefined, [...new Set([...jobs.values()].map((j) => j.doc))]);
}
/** Another name for the scene, with all that is called after it. One step to undo. */
export async function renameScene(title: string) { const h = ed.game.history, from = h.top, ok = await s.renameScene(title); if (ok) { await ownFiles(true); h.fold(from, "Rename the cutscene"); } return ok; }
/** With whom the file of a moving camera is kept. The game takes it from somebody who takes part, never from Mario: a small object nobody sees is there for it, and stays where it is. Where the game's files have none, somebody of the scene does it. */
async function keeper(row: any): Promise<{ jp: string; castId: number; doc: any } | null> {
  const open = async (object: string | null) => { for (const n of new Set([object, object && modelNameOf(object)])) { const d = n && (await ed.game.archive(`ObjectData/${n}.arc`).catch(() => null)); if (d?.files) return d; } return null; }, doc = await open(KEEPER), jp = doc && keeperOf(true); if (jp) return { jp, castId: -1, doc };
  await sceneHelp.read(); const sure = (p: any) => takesPart(ed.game, [p.entry], sceneHelp.state === "on") === "yes", all = people().filter((p) => !p.mario && p.id !== NOBODY && p.object && p.entry && sure(p)), first = all.filter((p) => p.jp === row.CameraTargetName);
  for (const p of [...first, ...all]) { const d = await open(p.object); if (d) return { jp: p.jp, castId: p.castId, doc: d }; }
  toast("The files of the game are not all there", { description: "The way of a moving camera is kept in the file of an object, and none was found." }); return null;
}
/** Not farther than the level lets one see. */
const clear = (v: any) => { const way = v.eye.clone().sub(v.target), far = way.length(), least = Math.min(far, reach(v.target, way.normalize(), far)); return least < far ? { ...v, eye: v.target.clone().addScaledVector(way, least) } : v; };
/** The camera moves during the shot. how: one of the ready ways, or null to do it by hand: then it has a keyframe at both ends and the playhead waits at the last one. One step to undo. */
export async function makeMove(how: string | null = null) {
  if (!s.inOpenGalaxy && !s.flightAt(s.head)) return; s.stop(); const views = (v: any): any[] => (how ? ((MOVES as any)[how][1](v) as any[]).map((x, i) => (i ? clear(x) : x)) : [v, v]), history = ed.game.history, from = history.top; let c = shotNow();
  if (c?.flight) { const f = c.flight, first = s.shotAt(f.start).view; if (!how || !first) return; write(f, S.newFlight(views(first).map((v) => worldToLocalPose(v, f.inv)), f.keys.frames), "A ready move", undefined, () => { s.seek(f.start); s.playTo(c!.end); }); return; } if (c?.film || c?.way === "moves") return;
  if (!c?.row) { const v = s.framing || s.seen(s.head).view; if (!v || !setShot(v, { fresh: true })) return; c = shotNow(); if (!c?.row) return; }
  const row = c.row, start = c.start, long = Math.max(2, c.end - c.start), arrived = Math.min(c.end - 1, start + glideIn(row, c.cam)), view = s.shotAt(Math.max(s.head, arrived)).view || s.seen(s.head).view, kept = view && (await keeper(row)); if (!kept || !view) { if (history.top !== from) history.fold(from, "New shot"); return; }
  const { doc } = kept, name = freeFile(doc), into = glideIn(row, c.cam), out = glideOut(row, c.cam), at = s.anchorOf(s.followed({ CameraTargetName: kept.jp, CameraTargetCastID: kept.castId }, start)), data = keysFile(S.newFlight(views(view).map((v) => worldToLocalPose(v, at.invMatrix)), long)), table = c.zone.cameras;
  showed.set(row, goesBy(row)); s.edit("The camera moves", () => {
    // It is over with the part it belongs to, so that one lasts as long as the shot.
    s.cut.resizeEvent("camera", row, long, table, s.demo); doc.setFile(name, data); Object.assign(row, { AnimCameraName: name, CameraTargetName: kept.jp, CameraTargetCastID: kept.castId, AnimCameraStartFrame: into, AnimCameraEndFrame: out });
  }, undefined, [doc, ...(table ? [table] : [])]); history.fold(from, "The camera moves"); s.select("camera", row); if (how) { s.seek(start); s.playTo(start + long); } else s.seek(start + long - 1);
}
