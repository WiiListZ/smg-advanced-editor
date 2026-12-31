// Directing a cutscene without its tables: who takes part, what they do and where they stand, how the
// camera shows them, what is still missing. Everything here ends in the same rows the details show.
import * as THREE from "three";
import { toast } from "sonner";
import { SIDES, SIZES, clearest, closer, frameBoth, frameOf, inPicture, newShot, rayOf, stillCamera } from "../../js/core/cutscene-shots.js";
import { problemsOf } from "../../js/core/cutscenes.js";
import { freeSwitch, switchGroups } from "../../js/core/checks.js";
import { spaced } from "../../js/core/names.js";
import { insideArea } from "../../js/editor/shapes.js";
import { TALKS, actionKind, actionNumber } from "../../js/data/cutscene-words.js";
import { KEEPER, unseen } from "../../js/data/scene-members.js";
import { helperValues, keeperValues, takesPart } from "../../js/core/scene-repairs.js";
import { ed, type Entry } from "./editor";
import { dialogs } from "./dialogs-store";
import { sceneHelp } from "./scene-help";
import { moved, ownFiles, setFlightKey } from "./shot-camera";
import { isMario, nameTitle, objectOf, placePrefix, scene as s, seconds, sheetName, type Kind } from "./cutscene";

/** Somebody of the scene. id: 'mario', 'nobody' for what has nobody yet, or the name and role in the tables. */
export interface Person { id: string; jp: string; castId: number; title: string; object: string | null; many: number; mario: boolean; kind: Kind; rows: any[]; entry: Entry | null }
export type Does = "talk" | "anim" | "move" | "appear" | "leave" | "hide" | "show";
export const NOBODY = "nobody", MARIO = "mario";

let names: { of: any; map: Map<string, string> } = { of: null, map: new Map() };
/** The name the tables use for an object, or null when the game gave it none. */
export function japaneseOf(object: string): string | null { if (names.of !== ed.japanese) { const map = new Map<string, string>(); for (const [jp, en] of ed.japanese) if (!map.has(en)) map.set(en, jp); names = { of: ed.japanese, map }; } return names.map.get(object) || null; }
const acts = (i: any) => ["object", "mappart", "child"].includes(i.kind);

let kept: { at: any[]; are: Person[] } = { at: [], are: [] };
/** Everybody in the scene: Mario, who does something, and who is only there. */
export function people(): Person[] {
  if (!s.cut) return []; const at = [s.cut, ed.game.history.version, s.view, s.view?.entries.size, s.view?.scenario, ed.japanese, ed.databaseReady]; if (at.every((x, i) => x === kept.at[i])) return kept.are;
  const out = new Map<string, Person>(), add = (jp: string, castId: number, mario = false): Person => { const id = mario ? MARIO : jp ? `${jp}|${castId}` : NOBODY; let p = out.get(id); if (!p) { const object = jp ? objectOf(jp) : null; out.set(id, (p = { id, jp, castId, mario, object: mario ? "Mario" : object, title: mario ? "Mario" : jp ? nameTitle(jp) : "Nobody yet", many: 0, kind: mario ? "player" : "action", rows: [], entry: null })); } return p; };
  add("", -1, true).rows.push(...s.cut.rows("player")); for (const r of s.cut.rows("action")) add(r.CastName || "", r.CastName ? r.CastID ?? -1 : -1).rows.push(r);
  for (const i of s.cast.filter(acts)) { if (unseen(i.row)) continue; const jp = japaneseOf(i.row.name); if (!jp) continue; const role = i.row.CastId ?? -1, known = [...out.values()].find((p) => p.object === i.row.name && !p.mario && (p.castId < 0 || p.castId === role)); (known || add(jp, role)).many++; }
  for (const p of out.values()) if (!p.mario && p.jp) p.entry = s.actor(p.jp, p.castId); const all = [...out.values()]; for (const p of all) if (p.castId >= 0 && all.some((q) => q !== p && q.jp === p.jp)) p.title += ` ${p.castId}`;
  kept = { at, are: all }; return all;
}
export const personOf = (kind: Kind, row: any): Person | null => (kind === "player" ? people().find((p) => p.mario) : kind === "action" ? people().find((p) => p.rows.includes(row)) : null) || null;
export const personBy = (id: string | null): Person | null => (id && people().find((p) => p.id === id)) || null;
/** The one on the stage who plays a person, and the other way round. */
const memberOf = (p: Person): string | null => { if (p.mario) return MARIO; const m = (s.show?.members || []).find((x: any) => x.named?.(p.jp) && (p.castId < 0 || x.castId === p.castId)); return m ? s.troupe?.whoIs(m) : null; };
const personPlaying = (m: any): Person | null => (m.who === MARIO ? personBy(MARIO) : people().find((p) => !p.mario && p.jp && m.named?.(p.jp) && (p.castId < 0 || m.castId === p.castId)) || null);

// ---- Where they are
export type Body = { feet: THREE.Vector3; height: number; width: number; depth: number; up: THREE.Vector3; front: THREE.Vector3; matrix: THREE.Matrix4 };
function bodyFrom(matrix: THREE.Matrix4, box: THREE.Box3): Body { const size = box.getSize(new THREE.Vector3()), k = new THREE.Vector3().setFromMatrixScale(matrix), mid = box.getCenter(new THREE.Vector3()); return { matrix, feet: new THREE.Vector3(mid.x, box.min.y, mid.z).applyMatrix4(matrix), height: Math.max(40, size.y * k.y), width: size.x * k.x, depth: size.z * k.z, up: new THREE.Vector3(0, 1, 0).transformDirection(matrix), front: new THREE.Vector3(0, 0, 1).transformDirection(matrix) }; }
/** An object as it stands in the level. */
export function bodyOfEntry(e: any): Body { const box = new THREE.Box3(); for (const a of e.assets || []) if (a.bounds && !a.flat) box.union(a.bounds); return bodyFrom(e.world, box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-60, 0, -60), new THREE.Vector3(60, 160, 60)) : box); }
export function bodyOf(p: Person, frame = s.head): Body | null { const who = memberOf(p), at = who && s.troupe?.whereIs(who, frame); if (at) return bodyFrom(at.matrix, at.box); const e = p.mario ? s.cut && s.view && s.marioAt(frame) : p.entry; return e ? p.mario ? bodyFrom(e.pose, new THREE.Box3(new THREE.Vector3(-45, 0, -45), new THREE.Vector3(45, 165, 45))) : bodyOfEntry(e) : null; }
const actors = () => new Set<string>([...(s.show?.members || []).map((m: any) => m.entry?.key), ...(s.item?.own && s.view ? [...s.view.entries.values()].filter((e: any) => e.kind === "start" || (e.row.SW_APPEAR >= 0 && /SpinDriver/.test(e.row.name))).map((e: any) => e.key) : [])].filter(Boolean));
export const zoneMatrix = (zone: any): THREE.Matrix4 => s.shown(s.groups.find((g) => g.zone === zone))?.zm || new THREE.Matrix4();
/** How far a camera can go from somebody before the level hides them. */
export const reach = (target: THREE.Vector3, way: THREE.Vector3, want: number, skip = actors()) => { const h = s.view.castRay(target.clone(), way.clone(), skip); return h && h.d < want ? Math.max(60, h.d * 0.88) : Infinity; };

/** Who is under a point of the picture (0 to 1). */
export function personAt(view: any, x: number, y: number, frame = s.head): { person: Person; big: boolean } | null {
  const t = s.troupe; if (!t || !s.view) return null; const { origin, direction } = rayOf(view, x, y), hit = t.pick(new THREE.Ray(origin, direction), frame); if (!hit) return null;
  const wall = s.view.castRay(origin.clone(), direction.clone(), actors()); if (wall && wall.d < hit.d * 0.97 - 20) return null; const person = personPlaying(hit.member); return person ? { person, big: hit.size > 1500 } : null;
}
/** The matrix that stands somebody on the ground under a point of the picture; null when there is none. */
export function groundAt(view: any, x: number, y: number, body: Body): THREE.Matrix4 | null {
  const { origin, direction } = rayOf(view, x, y), hit = s.view.castRay(origin, direction, actors()); if (!hit) return null;
  // Small steps and slopes do not tilt anybody; the far side of a planet does. A wall is not a floor.
  const n = hit.normal.clone(); if (n.dot(direction) > 0) n.negate(); const turn = n.angleTo(body.up), up = turn < 0.35 || turn > 1.4 ? body.up.clone() : n; return standing(hit.point, up, body.front, body.matrix);
}
/** Somebody at a point, with this side up, looking as much as possible the way they did. */
export function standing(point: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3, like?: THREE.Matrix4) { const f = front.clone().addScaledVector(up, -front.dot(up)); if (f.lengthSq() < 1e-6) f.set(up.y, up.z, up.x).addScaledVector(up, -(up.y * up.x + up.z * up.y + up.x * up.z)); f.normalize(); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, f), up, f); if (like) m.scale(new THREE.Vector3().setFromMatrixScale(like)); return m.setPosition(point); }
export const turned = (b: Body, angle: number) => standing(new THREE.Vector3().setFromMatrixPosition(b.matrix), b.up, b.front.clone().applyAxisAngle(b.up, angle), b.matrix);

/** Holds somebody at a place while the pointer moves them. */
export function hold(p: Person, m: THREE.Matrix4 | null) { const who = memberOf(p); if (!who || !s.troupe) return; if (m) s.troupe.moved.set(who, m); else s.troupe.moved.delete(who); s.redraw(); }

const starts = (p: Person) => { const l = s.cut.layout(); return p.rows.map((row) => ({ row, start: l.at(row.PartName)?.start ?? -1 })).filter((x) => x.start >= 0).sort((a, b) => a.start - b.start); };
const posItem = (name: string) => [...new Set(s.groups.map((g) => g.zone))].flatMap((z: any) => z.items("pos")).find((i: any) => i.row.PosName === name) as any;
const prefix = () => placePrefix(s.item.sheet);
const freePlace = (p: Person) => { const base = `${prefix()}${(p.mario ? "Mario" : p.object || "Actor").replace(/[^A-Za-z0-9]/g, "")}`; let n = 1; while (posItem(`${base}${n}`)) n++; return `${base}${n}`; };
/** The row that says where somebody stands at a frame, or null: they are where the level has them. */
export const placeRow = (p: Person, frame = s.head) => starts(p).filter((x) => x.row.PosName && x.start <= Math.round(frame)).at(-1) || null;

/** What it takes to stand somebody somewhere, as part of an edit: { targets, fn(row) }. A place of the original game is never moved: others may use it. */
function placing(p: Person, m: THREE.Matrix4) {
  const zone = s.entry.zone, b = bodyFrom(m, new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1))), values = ed.viewport.standOn(new THREE.Vector3().setFromMatrixPosition(m), b.up, zoneMatrix(zone), b.front), name = freePlace(p), job = ed.prepareItems([{ kind: "pos", zone: zone.name, layer: "Common", values: { name: "GeneralPos", PosName: name, ...values } }]);
  return { values, targets: job.targets, fn: (row: any) => { job.fn(); row.PosName = name; } };
}
/** Stands somebody somewhere, from the moment that says where they are now, or from the start of the scene. */
export function putPerson(p: Person, m: THREE.Matrix4, key?: string) {
  if (!s.inOpenGalaxy) return; const now = placeRow(p)?.row, item = now && posItem(now.PosName), others = now && [...s.cut.rows("player"), ...s.cut.rows("action")].some((r: any) => r.PosName === now.PosName && !p.rows.includes(r)), place = placing(p, m);
  if (item && !others && now.PosName.startsWith(prefix())) s.edit(`Move ${p.title}`, () => Object.assign(item.row, place.values), key, [item.table]);
  else s.edit(`Move ${p.title}`, () => { const first = now || starts(p).find((x) => x.start === 0)?.row || addRow(p, 0, p.mario ? {} : { ActionType: actionNumber(s.game.id, "only") }); place.fn(first); }, key, place.targets);
  ed.viewport.sync(); s.bump();
}
// Inside an edit: a new row of somebody at a frame.
const addRow = (p: Person, frame: number, values: any) => s.cut.add(p.kind, { PartName: s.cut.partForFrame(frame), ...(p.mario ? {} : { CastName: p.jp, CastID: p.castId }), ...values });
/** Those who are in the level but not linked to the scene are linked with the first thing they do. */
const linking = (p: Person) => { const e: any = p.entry; return e && s.inOpenGalaxy && s.entry && e.zone === s.entry.zone && e.table.has("DemoGroupId") && !s.cast.some((i) => i.row === e.row) ? { targets: [e.table], fn: () => { e.row.DemoGroupId = s.entry.row.l_id; } } : null; };

/** The animations somebody has: lower case name → { name, frames, loop }. */
export const animationsFor = (p: Person): Map<string, any> => (s.show?.members || []).find((m: any) => s.troupe?.whoIs(m) === memberOf(p) && !m.only)?.anims || new Map();
const FIRST = ["talk", "wave", "happy", "joy", "glad", "surprise", "nod", "wait"];
const LABEL: Record<Does, string> = { talk: "talks", anim: "plays an animation", move: "goes somewhere", appear: "appears", leave: "disappears", hide: "is hidden", show: "is seen again" };
/** Somebody does something from a frame on. */
export function act(p: Person, does: Does, frame = s.head) {
  if (!s.cut) return; const at = Math.round(frame), anims = animationsFor(p), link = linking(p), game = s.game.id; let values: any = {}, place: ReturnType<typeof placing> | null = null;
  if (does === "anim") { const n = FIRST.find((x) => anims.has(x)) || [...anims.keys()][0]; values = { [p.mario ? "BckName" : "AnimName"]: n ? anims.get(n).name : "" }; }
  if (does === "move" && s.inOpenGalaxy) { const b = bodyOf(p, at); if (b) { const spot = b.feet.clone().addScaledVector(b.front, 200).addScaledVector(b.up, 150), h = s.view.castRay(spot, b.up.clone().negate(), actors()); place = placing(p, standing(h && h.d < 500 ? h.point : b.feet, b.up, b.front)); } }
  if (p.mario) { if (does === "hide" || does === "show") values.Visible = does === "show" ? 1 : 0; } else values.ActionType = actionNumber(game, does === "anim" || does === "move" ? "only" : does);
  const row = s.edit(`${p.title} ${LABEL[does]}`, () => { link?.fn(); const r = addRow(p, at, values); place?.fn(r); return r; }, undefined, [...(link?.targets || []), ...(place?.targets || [])]); if (!row) return;
  if (link || place) ed.viewport?.sync(); s.select(p.kind, row); return row;
}
/** Another one takes over what a row says. */
export function giveTo(row: any, jp: string, castId = -1) {
  const item = s.inOpenGalaxy && !s.cast.some((i) => i.row.name === objectOf(jp)) ? (s.entry.zone.items() as any[]).find((i) => acts(i) && i.row.name === objectOf(jp) && i.table.has("DemoGroupId")) : null;
  s.edit("Choose who it is", () => { row.CastName = jp; row.CastID = castId; if (item) item.row.DemoGroupId = s.entry.row.l_id; }, undefined, item ? [item.table] : []); if (item) ed.viewport?.sync(); s.bump();
}
/** Why somebody does not do as told in a scene of the game as it is, or null. fix: a change to the program lets it; never: nothing does. */
export function cannot(object: string | null, talk = false): { fix: boolean; never: boolean; talk: boolean } | null {
  if (!sceneHelp.ready || !object || object === "Mario") return null; const r = sceneHelp.role(object); if (!r.known || (r.acts && (!talk || r.talks))) return null; const fix = r.helped && sceneHelp.state === "off"; return { fix, never: !fix, talk: r.acts };
}
/** Somebody has to take part, or the game has no camera for the shots: a small object nobody sees. */
export function addHelper(values: any = helperValues) { const e = s.inOpenGalaxy ? s.entry : null; if (!e) return; const rows = ed.addItems([{ kind: "object", zone: e.zone.name, layer: e.layer || "Common", values: values(e) }], "Add a helper to the cutscene"); ed.viewport?.sync(); s.bump(); return rows[0]; }
/** The small object of the open scene that keeps the ways of its moving cameras, by the name the tables call it. add: puts it there when it is not yet. */
export function keeperOf(add = false): string | null { const jp = japaneseOf(KEEPER); if (!jp || !s.entry) return null; if (!s.cast.some((i) => i.row.name === KEEPER && unseen(i.row))) { if (!add) return null; addHelper(keeperValues); } return jp; }
/** Does nobody of the open scene take part for sure? */
const alone = () => s.inOpenGalaxy && takesPart(ed.game, s.cast.filter(acts), sceneHelp.state === "on") !== "yes";
/** Characters and things of the zone that can still be brought in, those who talk first. */
export function candidates(): { jp: string; title: string; item: any; count: number }[] {
  if (!s.inOpenGalaxy || !s.entry) return []; const here = new Set(s.cast.map((i) => i.row)), out = new Map<string, any>(); for (const i of s.entry.zone.items() as any[]) { if (!acts(i) || here.has(i.row) || unseen(i.row)) continue; const jp = japaneseOf(i.row.name); if (!jp) continue; const c = out.get(i.row.name); if (c) c.count++; else out.set(i.row.name, { jp, title: nameTitle(jp), item: i, count: 1 }); }
  const talks = (c: any) => Number(c.item.row.MessageId >= 0) - 2 * Number(!!cannot(c.item.row.name)?.never); return [...out.values()].sort((a, b) => talks(b) - talks(a) || a.title.localeCompare(b.title));
}
/** Makes somebody of the level take part. */
export function bringIn(item: any): Person | null { s.addActor(item); const jp = japaneseOf(item.row.name); const p = people().find((x) => x.object === item.row.name) || null; if (p) s.selectWho(p.id); else if (!jp) toast("The game has no name for this object", { description: "Its cutscenes cannot call it. Choose one the game knows." }); return p; }
/** Chooses a new character from the catalogue, puts it in the level and comes back. */
export async function placeSomebody() {
  if (!s.inOpenGalaxy) return; const o = await dialogs.open("addObject", { group: "people" }); if (!o) return; if (o.kind !== "object" || !japaneseOf(o.name)) { toast("Choose a character", { description: "Only objects the game has a name for can act in a cutscene." }); return; }
  const id = s.entry.row.l_id; ed.zone = s.entry.zone.name; ed.setWorkspace("level"); void ed.startPlacing(o.kind, o.name, { ...o.values, DemoGroupId: id }, false, { hint: `Click where it stands in "${s.item.sheet}"`, then: () => { ed.setWorkspace("cutscenes", { again: true }); s.bump(); const p = people().find((x) => x.object === o.name); if (p) s.selectWho(p.id); } });
}
/** Shows somebody trying an animation in the picture, or stops. */
export function tryOn(p: Person | null, name = "") { const t = s.troupe; if (!t) return; const who = p && memberOf(p); t.trial = who && name ? { who, name: name.toLowerCase(), from: performance.now() } : null; s.watchTrial(); }

// ---- Shots
const marks = (b: Body, face = false) => (face ? [[0, 0.8]] : [[0, 0.85], [0, 0.5], [0.3, 0.6], [-0.3, 0.6]]).map(([x, y]) => b.feet.clone().addScaledVector(b.up, b.height * y).addScaledVector(new THREE.Vector3().crossVectors(b.up, b.front), Math.min(b.width, b.height) * x));
/** How many of these points something else hides: the level, or others of the scene, who also must not have the camera inside them. */
const hides = (points: THREE.Vector3[], shown: Person[], frame: number) => {
  const skip = actors(), others = people().filter((p) => !shown.includes(p) && p.id !== NOBODY).map((p) => bodyOf(p, frame)).filter((b) => b && b.height < 1500).map((b: any) => ({ foot: b.feet as THREE.Vector3, axis: b.up.clone().multiplyScalar(b.height) as THREE.Vector3, wide: Math.max(35, Math.min(b.width, b.height * 1.2) * 0.4) }));
  const meets = (from: THREE.Vector3, to: THREE.Vector3, more = 1) => others.some((o) => { for (let i = 0; i <= 12; i++) { const at = from.clone().lerp(to, i / 12), t = Math.max(0, Math.min(1, at.clone().sub(o.foot).dot(o.axis) / Math.max(1, o.axis.lengthSq()))); if (at.distanceTo(o.foot.clone().addScaledVector(o.axis, t)) < o.wide * more) return true; } return false; });
  return (v: any) => (meets(v.eye, v.eye, 2) ? points.length : 0) + points.filter((p) => { if (meets(v.eye, p)) return true; const way = p.clone().sub(v.eye), far = way.length(), h = s.view.castRay(v.eye.clone(), way.normalize(), skip); return h && h.d < far - 40; }).length;
};
/** The view that shows somebody; both: together with Mario. The camera goes a little round when something stands before them. */
export function framing(p: Person, size: string, side: string, both: Person | null = null, frame = s.head) { const a = bodyOf(p, frame), b = both && bodyOf(both, frame); if (!a) return null; const near = { reach: s.view ? reach : null }; if (!s.view) return b ? frameBoth(a, b) : frameOf(a, size, side); return b ? clearest((turn: number) => frameBoth(a, b, { ...near, turn }), hides([...marks(a), ...marks(b)], [p, both!], frame), [0, 25, -25, 180, 155, 205, 45, -45]) : clearest((turn: number) => frameOf(a, size, side, { ...near, turn }), hides(marks(a, size === "close"), [p], frame), [0, 18, -18, 36, -36, 54, -54]); }
/** Which of the ready views a shot has: { who, size, side, two }, with nothing for what was set by hand. */
export function shotLike(row: any): { who?: string; size?: string; side?: string; two?: boolean } {
  const start = shotsOf().find((e: any) => e.row === row)?.start, who = people().find((p) => (row.CameraTargetName ? p.jp === row.CameraTargetName : p.mario)), v = start !== undefined && s.shotAt(start).view; if (!v || !who) return { who: who?.id }; const near = (w: any) => w && w.eye.distanceTo(v.eye) + w.target.distanceTo(v.target) < w.eye.distanceTo(w.target) * 0.15;
  const mario = personBy(MARIO)!; for (const p of who.mario ? people().filter((x) => !x.mario && x.entry) : [who]) if (near(framing(mario, "", "", p, start)) || near(framing(p, "", "", mario, start))) return { who: p.id, two: true };
  for (const size of Object.keys(SIZES)) for (const side of Object.keys(SIDES)) if (near(framing(who, size, side, null, start))) return { who: who.id, size, side };
  return { who: who.id };
}
export const shotsOf = () => s.cut.events("camera").filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start);
/** Whether the camera seen at a frame can be moved in the picture: 'yes', 'flight' (it follows keyframes: they change), 'closed' (its galaxy is not open, or its keyframes cannot be read). */
// The keyframes of a moving camera are in the archive of an object, so they can be changed without opening the galaxy.
export function canFrame(frame = s.head): "yes" | "flight" | "closed" { if (!s.view) return "closed"; const c = s.shotAt(frame), e = c.event; return c.film || (e?.row.AnimCameraName && frame < e.start + e.length) ? (s.flightAt(frame) ? "flight" : "closed") : s.inOpenGalaxy ? "yes" : "closed"; }
/** Gives a view to the shot at a frame, or makes a new shot there (fresh). One that moves gets a keyframe, and one that follows somebody goes on following. */
export function setShot(view: any, { fresh = false, frame = s.head, key, of }: { fresh?: boolean; frame?: number; key?: string; of?: Person } = {}) {
  const at = Math.round(frame); if (!s.inOpenGalaxy && (fresh || canFrame(at) !== "flight")) return null; let ev = shotsOf().filter((e: any) => e.start <= at).at(-1) || null; if (!fresh && canFrame(at) === "flight") return setFlightKey(view, at, key) ? ev?.row || true : null;
  if (ev && ((fresh && ev.start !== at) || ev.row.AnimCameraName)) ev = null;
  const own = ev && s.cameraOf(ev.row.PartName), zone = own?.zone || s.entry.zone, table = zone.cameras; if (!table) { toast.error("This zone has no table of cameras", { description: "Cameras can be added in the zones of the game that have one." }); return null; } const was = own?.row.camtype, zm = zoneMatrix(zone); let still = true;
  const row = s.edit(ev ? "Move the camera" : "New shot", () => {
    const r = ev?.row || s.cut.add("camera", { PartName: s.cut.partForFrame(fresh ? at : s.partAt(at)?.start ?? 0) }), id = s.cameraId(r.PartName), cam = table.rows.find((c: any) => c.id === id); if (of) { r.CameraTargetName = of.mario ? "" : of.jp; r.CameraTargetCastID = of.mario ? -1 : of.castId; }
    const goes = ev && !fresh ? moved(r, cam, zone, view, at, ev.start) : null, next = goes ? { ...cam, ...goes } : { ...stillCamera(cam || newShot(table), view, zm), id }; still = !goes;
    if (cam) Object.assign(cam, next); else table.rows.push(next); return r;
  }, key, [table]);
  if (row && still && was && was !== "CAM_TYPE_POINT_FIX") toast("This camera stands still now", { description: "Before, it followed what it looks at.", action: { label: "Undo", onClick: () => ed.undo() } });
  if (row && !ev) s.select("camera", row); else if (row) s.arrive(); return row;
}
/** A shot of somebody at the playhead. */
export function shoot(p: Person, size = "half", side = "front", { fresh = true, both = null, frame = s.head }: { fresh?: boolean; both?: Person | null; frame?: number } = {}) { const v = framing(p, size, side, both, frame); if (!v) { toast("Nobody to show here", { description: `${p.title} is not in this galaxy.` }); return null; } return setShot(v, { fresh, frame, of: p }); }
export const nearer = (view: any, wheel: number) => closer(view, Math.exp(Math.max(-300, Math.min(300, wheel)) * 0.0012));

// ---- A new scene
/** Waits until everybody stands in the picture, as they will be seen; not for long. */
async function onStage() { for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 100)); if (s.show?.ready && s.show.key.includes(`|${ed.game.history.version}|`)) return; } }
/** What a step is about: somebody talks, the camera shows somebody or a view, somebody does something, or only the picture or the time goes on. */
export interface Telling { does: "talk" | "show" | "act" | "wait" | "dark" | "light"; who?: Person | null; how?: Does; view?: any; size?: string; side?: string; two?: boolean; frames?: number }
const LASTS = { talk: 120, show: 150, act: 120, wait: 60, dark: 60, light: 60 }, FADE = { WipeName: "フェードワイプ", WipeFrame: 45 };
/** Asks where the game would not let somebody: a small change to its program lets everybody. False: this one never can. */
export async function allowed(object: string | null, title: string, talk: boolean) {
  await sceneHelp.read(); const no = cannot(object, talk); if (!no) return true;
  if (no.never) { toast(`${title} cannot ${talk ? "talk" : "act"} in a scene of this game`, { description: "The game only lets a few characters. Choose another one; this one can still be in the picture." }); return false; }
  if (await dialogs.confirm({ title: `Let every character ${talk ? "talk" : "act"} in scenes?`, description: `The game only lets a few, and ${title} is not one of them. A small change to its program lets everybody who has something to say. The original is kept.`, confirmLabel: "Let everybody", cancelLabel: "Not now" })) await sceneHelp.turnOn();
  return true;
}
/** Is somebody seen well enough at a frame, so that no new shot is needed? least: how much of the height of the picture they take. */
function inSight(p: Person, frame: number, least: number) {
  const ev = shotsOf().filter((e: any) => e.start <= frame).at(-1), v = ev && !ev.row.AnimCameraName ? s.shotAt(frame).view : null, b = v && bodyOf(p, frame); if (!b) return false;
  const low = inPicture(v, b.feet), high = inPicture(v, b.feet.clone().addScaledVector(b.up, b.height)); return !!low && !!high && high.x > 0.1 && high.x < 0.9 && high.y > -0.2 && high.y < 0.8 && Math.abs(low.y - high.y) > least;
}
/** Mario stands before somebody, when he is not near them already. False: there is no ground for him, and he stays where he is. */
async function meet(p: Person, frame: number): Promise<boolean> {
  const mario = personBy(MARIO), b = bodyOf(p, frame), m = mario && bodyOf(mario, frame), close = (x: any) => x && x.feet.distanceTo(b!.feet) < b!.width / 2 + 900; if (!mario || !b || !s.view) return false; if (close(m) && placeRow(mario, frame)) return true;
  // Right before them, else nearer, further or at their side: many stand at the edge of a small platform.
  const far = Math.max(230, b.width / 2 + 170); let h: any = null, way = b.front;
  for (const turn of [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]) { way = b.front.clone().applyAxisAngle(b.up, turn * Math.PI / 180); for (const l of [far, far * 0.75, far * 1.5]) if (!h) { const x = s.view.castRay(b.feet.clone().addScaledVector(way, l).addScaledVector(b.up, 200), b.up.clone().negate(), actors()); if (x && x.d < 500) h = x; } if (h) break; }
  if (!h) return !!close(m);
  const place = placing(mario, standing(h.point, b.up, way.clone().negate())); s.edit("Mario comes", () => { const row = addRow(mario, frame, {}); place.fn(row); return row; }, undefined, place.targets); ed.viewport?.sync(); s.bump(); await onStage(); return true;
}
/** A new step: time, what happens in it, and a shot of it where one is needed. at: before which step, without it at the end. One step to undo. */
export async function tell(t: Telling, at = s.cut?.layout().parts.length ?? 0): Promise<any> {
  if (!s.cut) return null; const h = ed.game.history, from = h.top, who = t.who || null; if (who && (t.does === "talk" || t.does === "act") && !who.mario && !(await allowed(who.object, who.title, t.does === "talk"))) return null;
  s.stop(); const part = s.edit("New step", () => s.cut.addPart(at, t.frames || LASTS[t.does])); if (!part) return null; const start = s.cut.layout().parts[at].start; s.seek(start); let kind: Kind = "time", row = part;
  if (t.does === "talk" && who) { const r = act(who, "talk", start); if (r) { kind = "action"; row = r; } const p = personBy(who.id) || who; if (!inSight(p, start, 0.55)) shoot(p, "half", "front", { frame: start }); s.writing = row; }
  else if (t.does === "act" && who) { const r = act(who, t.how || "anim", start), p = personBy(who.id) || who; if (r) { kind = who.mario ? "player" : "action"; row = r; } if (!inSight(p, start, 0.2)) shoot(p, "whole", "left", { frame: start }); }
  else if (t.does === "show") {
    if (who && !who.mario && who.entry && !who.rows.length && s.cast.every((i) => i.row !== (who.entry as any).row)) s.addActor({ row: (who.entry as any).row, table: (who.entry as any).table });
    const p = who && (personBy(who.id) || who); const two = !!p && !!t.two && (await meet(p, start)); const r = p ? shoot(p, t.size || "whole", t.side || "left", { frame: start, both: two ? personBy(MARIO) : null }) : setShot(t.view || s.seen(start).view || ed.viewport?.pose(), { fresh: true, frame: start }); if (r) { kind = "camera"; row = r; }
  } else if (t.does === "dark" || t.does === "light") { const r = s.edit("Fade", () => s.cut.add("wipe", { PartName: part.PartName, ...FADE, WipeType: t.does === "dark" ? 1 : 0 })); if (r) { kind = "wipe"; row = r; } }
  h.fold(from, "New step"); s.select(kind, row); s.seek(start); return row;
}
/** A new cutscene from the first thing that happens in it. entry: who it is about, as they stand in the level; mario: it is about him; like: a scene to copy. One step to undo. */
export async function begin(o: { does: "talk" | "show" | "act"; entry?: any; mario?: boolean; how?: Does; view?: any; like?: any }): Promise<boolean> {
  const e = o.entry, name = e ? ed.titleOf(e) : o.mario ? "Mario" : ""; if (e && o.does !== "show" && !(await allowed(e.row.name, name, o.does === "talk"))) return false;
  const history = ed.game.history, from = history.top, zones = [...ed.stage.zones.values()].filter((z: any) => !z.missing) as any[], zone = e ? e.zone.name : zones.some((z) => z.name === ed.zone) ? ed.zone : zones[0].name, view = o.view || ed.viewport?.pose(), row = e?.row;
  const base = (o.like ? `${spaced(o.like.sheet)} again` : name ? `${name} ${o.does === "talk" ? "talks" : "scene"}` : "A look around").replace(/[^\p{L}\p{N} ]/gu, "").trim(); let title = base; for (let n = 2; s.taken(sheetName(title), zone); n++) title = `${base} ${n}`;
  await s.create({ name: sheetName(title), title, zone, like: o.like, template: "blank", trigger: e ? "near" : "manual", around: e }); if (!s.cut || !s.inOpenGalaxy) return false;
  if (!o.like) {
    if (row) s.addActor({ row, table: e.table }); const who = () => (row ? people().find((p) => p.object === row.name) : o.mario ? personBy(MARIO) : null) || null;
    // Who talks is first seen together with Mario, as in the game.
    if (o.does === "talk") { await tell({ does: "show", who: who(), two: true, frames: 75 }); await tell({ does: "talk", who: who() }); } else await tell({ does: o.does, who: who(), how: o.how, view });
  } else if (o.like.own) await ownFiles();
  await sceneHelp.read(); if (alone()) addHelper(); history.fold(from, "New cutscene"); return true;
}
/** Everybody of the galaxy a scene can begin with, those who are selected and those who talk first. all: every one of the same kind. */
export function everybody(): { key: string; title: string; entry: any; all: any[]; talks: boolean; chosen: boolean }[] {
  const v = ed.viewport, sel = new Set(ed.selection.map((e: any) => e.row)), out = new Map<string, any>(); if (!v) return [];
  for (const e of v.entries.values() as Iterable<any>) { if (!acts(e) || !e.on || e.zone.missing || unseen(e.row) || !japaneseOf(e.row.name)) continue; const key = `${e.zone.name}|${e.row.name}`, c = out.get(key), chosen = sel.has(e.row), talks = e.table.has("MessageId") && e.row.MessageId >= 0; if (!c) out.set(key, { key, title: ed.titleOf(e), entry: e, all: [e], talks, chosen }); else { c.all.push(e); if ((chosen && !c.chosen) || (talks && !c.talks)) Object.assign(c, { entry: e, talks, chosen: chosen || c.chosen }); } }
  return [...out.values()].sort((a, b) => Number(b.chosen) - Number(a.chosen) || Number(b.talks) - Number(a.talks) || a.title.localeCompare(b.title));
}
/** How somebody of the level would be shown, before there is a scene. */
export function lookAt(e: any, size = "whole", side = "left") {
  const v = ed.viewport, b = bodyOfEntry(e), skip = new Set([e.key]), near = (target: THREE.Vector3, way: THREE.Vector3, want: number) => { const h = v.castRay(target.clone(), way.clone(), skip); return h && h.d < want ? Math.max(60, h.d * 0.88) : Infinity; };
  const hidden = (x: any) => marks(b, size === "close").filter((p) => { const way = p.clone().sub(x.eye), far = way.length(), h = v.castRay(x.eye.clone(), way.normalize(), skip); return h && h.d < far - 40; }).length; return clearest((turn: number) => frameOf(b, size, side, { reach: near, turn } as any), hidden, [0, 18, -18, 36, -36, 54, -54]);
}
/** The scene plays when Mario comes near somebody: the area that starts it goes there. */
export function startNear(p: Person) {
  const e = s.entry, x: any = p.entry, r = x?.row; if (!s.inOpenGalaxy || !e || !r) return; if (x.zone !== e.zone) { toast(`${p.title} is in another zone`, { description: "The area has to be in the zone of the scene. Place it with \"When Mario walks somewhere\"." }); return; }
  const now = starting(), at = { pos_x: r.pos_x, pos_y: r.pos_y, pos_z: r.pos_z, dir_x: r.dir_x, dir_y: r.dir_y, dir_z: r.dir_z };
  if (now.areas.length === 1) { const a = now.areas[0].item; s.edit("Start near somebody", () => Object.assign(a.row, at), undefined, [a.table]); }
  else { const sw = e.row.SW_APPEAR >= 0 ? e.row.SW_APPEAR : freeSwitch(ed.stage, e.zone); ed.addItems([{ kind: "area", zone: e.zone.name, layer: "Common", values: { name: s.game.id === "smg2" ? "SwitchArea" : "SwitchCube", ...at, scale_x: 1, scale_y: 0.6, scale_z: 1, SW_A: sw } }], "Start near somebody", { targets: [e.table], fn: () => { e.row.SW_APPEAR = sw; } }); }
  ed.viewport?.sync(); s.bump();
}

// ---- How it starts, and what is missing
/** What makes the scene play: an area Mario walks into, a switch, or something else (a talk, a script, the game). */
export function starting(): { how: "near" | "area" | "switch" | "other"; sw: number; by: any[]; areas: any[]; near: Person | null } {
  const e = s.inOpenGalaxy ? s.entry : null, sw = s.entry?.row.SW_APPEAR ?? -1; if (!e || sw < 0) return { how: sw >= 0 ? "switch" : "other", sw, by: [], areas: [], near: null };
  const g = switchGroups(ed.stage).find((x: any) => x.id === sw && (x.scope === "*" || x.scope === e.zone.name)) as any, by = (g?.uses || []).filter((u: any) => u.item.row !== e.row && (u.role === "sets" || u.role === "both")), areas = by.filter((u: any) => u.item.kind === "area"), at = areas.length === 1 ? areas[0].item : null, near = (at && people().find((p) => { const r = (p.entry as any)?.row; return !p.mario && r && (p.entry as any).zone === at.zone && ["x", "y", "z"].every((k) => Math.abs(r[`pos_${k}`] - at.row[`pos_${k}`]) < 60); })) || null; return { how: near ? "near" : areas.length ? "area" : "switch", sw, by, areas, near };
}
/** The area that turns the scene on while Mario still arrives in the galaxy: he begins inside it. */
function tooSoon(areas: any[]) {
  const all = [...(s.view?.entries.values() || [])] as any[], starts = all.filter((e) => e.kind === "start" && !(e.row.MarioNo > 0)), p = new THREE.Vector3();
  return areas.find((u) => { const a = all.find((e) => e.row === u.item.row); if (!a) return false; const back = a.pose.clone().invert(); return starts.some((e) => [10, 120].some((up) => insideArea(a.row, p.set(0, up, 0).applyMatrix4(e.pose).applyMatrix4(back)))); });
}
export interface Todo { text: string; fix?: string; run?: () => void; kind?: Kind; row?: any; must?: boolean }
let list: { at: any[]; are: Todo[] } = { at: [], are: [] };
/** What will not work, and in a scene made here also what is still to be done; each with a way to do it. */
export function todo(): Todo[] {
  if (!s.cut) return []; const at = [s.cut, ed.game.history.version, s.show?.ready, s.inOpenGalaxy, s.entry, ed.game, sceneHelp.version]; if (at.every((x, i) => x === list.at[i])) return list.are;
  const out: Todo[] = [], open = s.inOpenGalaxy, l = s.cut.layout(), go = (kind: Kind, row: any) => { s.stop(); s.select(kind, row); const p = kind === "time" ? l.parts.find((x: any) => x.row === row) : l.at(row.PartName); if (p) s.seek(p.start); }, all = people(), star = all.find((p) => !p.mario && p.id !== NOBODY && p.entry) || all[0];
  if (s.item.own && open && !shotsOf().length && !s.builtInFilms().length) out.push({ text: "The scene has no shot: the camera of the game goes on.", fix: "Make the first shot", run: () => { shoot(star, "whole", "left", { frame: 0 }); s.seek(0); } });
  for (const r of s.cut.rows("action")) if (!r.CastName) out.push({ text: TALKS.has(actionKind(s.game.id, r.ActionType) || "") ? "Somebody talks, but who?" : "Somebody does something, but who?", fix: "Choose", run: () => go("action", r), kind: "action", row: r, must: true });
  for (const p of problemsOf(s.cut, { cameras: s.cameras && { rows: s.groups.flatMap((g) => g.zone.cameras?.rows || []) }, demo: s.demo } as any) as any[]) if (p.kind === "camera" && p.row.PartName && l.at(p.row.PartName) && open) { const start = l.at(p.row.PartName).start; out.push({ text: `The shot at ${seconds(start)} has no camera.`, fix: "Frame it", run: () => { s.seek(start); shoot(personBy(isMario(p.row.CameraTargetName) ? MARIO : `${p.row.CameraTargetName}|${p.row.CameraTargetCastID ?? -1}`) || star, "whole", "left", { fresh: false, frame: start }); }, kind: "camera", row: p.row, must: true }); } else out.push({ text: p.text, fix: "Show", run: () => go(p.kind, p.row), kind: p.kind, row: p.row, must: true });
  if (s.item.own && open) {
    if (sceneHelp.ready && shotsOf().length && takesPart(ed.game, s.cast.filter(acts), sceneHelp.state === "on") === "no") out.push({ text: "Nobody takes part: the game would find no camera for the shots, and stop.", fix: "Add a helper nobody sees", run: () => addHelper(), must: true });
    for (const e of shotsOf()) { const n = e.row.CameraTargetName, p = e.row.AnimCameraName && n && all.find((x) => x.jp === n), no = p && cannot(p.object); if (e.row.AnimCameraName && n === japaneseOf(KEEPER) && !s.cast.some((i) => i.row.name === KEEPER)) out.push({ text: `The camera at ${seconds(e.start)} would not move: the small object that keeps its way is gone.`, fix: "Put it back", run: () => keeperOf(true), kind: "camera", row: e.row, must: true }); if (no && !no.talk) out.push({ text: `The camera at ${seconds(e.start)} would not move: ${p.title} takes no part in a scene of this game.`, fix: no.fix ? "Let every character" : "Show", run: no.fix ? () => void sceneHelp.turnOn() : () => go("camera", e.row), kind: "camera", row: e.row, must: true }); }
    let told = false; for (const p of all) { const talk = p.rows.find((r) => TALKS.has(actionKind(s.game.id, r.ActionType) || "")), no = p.rows.length ? cannot(p.object, !!talk) : null; if (!no || (no.fix && told)) continue; told ||= no.fix;
      out.push({ text: `${p.title} ${no.talk ? "may not talk" : "does nothing it is told"} in a scene of this game.`, fix: no.fix ? "Let every character" : "Show", run: no.fix ? () => void sceneHelp.turnOn() : () => go("action", talk || p.rows[0]), kind: "action", row: talk || p.rows[0], must: true }); }
    for (const p of all) { const talk = p.rows.find((r) => !p.mario && TALKS.has(actionKind(s.game.id, r.ActionType) || "")); if (talk && p.entry && !(p.entry.row.MessageId >= 0)) out.push({ text: `${p.title} talks, but has no words.`, fix: "Write them", run: () => go("action", talk), kind: "action", row: talk, must: true }); }
    for (const p of all) for (const r of p.rows) { if (r.PosName && !posItem(r.PosName)) out.push({ text: `The place "${r.PosName}" is not in the galaxy.`, fix: "Show", run: () => go(p.kind, r), kind: p.kind, row: r, must: true }); }
    const last = s.cut.events("wipe", l).filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start).at(-1); if (last && last.row.WipeType % 2) out.push({ text: "The picture stays dark at the end.", fix: "Open it again", run: () => { const row = s.edit("Open the picture again", () => { const i = s.cut.layout().parts.length; const part = s.cut.addPart(i, 45); return s.cut.add("wipe", { PartName: part.PartName, WipeName: last.row.WipeName, WipeType: 0, WipeFrame: 30 }); }); if (row) s.select("wipe", row); }, kind: "wipe", row: last.row });
    if (!l.parts.length) out.push({ text: "Nothing happens in it yet." });
    const how = starting(); if (how.how === "other") out.push({ text: "Nothing starts it yet, unless a talk or a script does.", fix: "Place a start area", run: () => s.placeTriggerArea() }); else if (!how.by.length) out.push({ text: `Nothing turns on its switch ${how.sw} yet.`, fix: "Place a start area", run: () => s.placeTriggerArea() });
    const soon = how.areas.length ? tooSoon(how.areas) : null; if (soon) out.push({ text: "Mario begins inside the start area: the scene plays while the galaxy still opens, and can stay in the dark.", fix: "Show the area", run: () => { ed.setWorkspace("level"); ed.select([soon.item], { focus: true }); }, must: true });
  }
  for (const r of s.cut.rows("action")) { const x = s.show?.ready ? s.shownFor(r) : null; if (x?.missing && r.CastName) out.push({ text: `${nameTitle(r.CastName)} has no animation called ${x.missing}.`, fix: "Show", run: () => go("action", r), kind: "action", row: r, must: true }); }
  list = { at, are: out }; return out;
}
if (typeof window !== "undefined") (globalThis as any).direct = { people, act, shoot, todo, bringIn, candidates, putPerson, bodyOf, personAt, setShot, starting, tryOn, framing, standing, tell, begin, everybody, startNear, addHelper, cannot };
