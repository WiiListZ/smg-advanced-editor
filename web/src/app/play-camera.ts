// The cameras used while playing: which one is worked on, what it shows, and every way to move it. The bar under
// the 3D view, the Inspector and the list on the left all show this one.
import * as React from "react";
import * as THREE from "three";
import { toast } from "sonner";
import { CAMERA_TYPES, cameraTitle } from "../../js/data/fields.js";
import { cameraWords } from "../../js/data/camera-words.js";
import { MOVES_ALONE, POINTS, TURN, aimCamera, cameraPose, canMove, fitCamera, retype, spiralTime } from "../../js/core/cameras.js";
import { closer, glideStep, orbit, slide } from "../../js/core/cutscene-shots.js";
import { objectInfo } from "../../js/core/names.js";
import { insideArea } from "../../js/editor/shapes.js";
import { addColumn, newRow } from "../../js/formats/bcsv.js";
import { cameraAreaName } from "./commands";
import { dialogs } from "./dialogs-store";
import { ed, type Entry } from "./editor";
import { newEditKey } from "./fields";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DEG = 180 / Math.PI, RED = 0xff3434;
export const typeName = (t: string) => (CAMERA_TYPES as any)[t]?.[0] || String(t).replace("CAM_TYPE_", "").toLowerCase().replaceAll("_", " ");
export const hexId = (n: number) => n.toString(16).padStart(4, "0");
/** What a camera is for, in words. */
export function titleOf(row: any): string { const id = String(row.id); return /^[eog]:/.test(id) ? cameraWords(id.startsWith("g:") ? id : id.slice(2), (jp: string) => (ed.japanese.has(jp) ? objectInfo(ed.japanese.get(jp)!, ed.game.id).title : null)) : cameraTitle(id); }
/** Things of the zone that use a camera. */
export function usersOf(zone: any, row: any): any[] {
  const id = String(row.id), n = parseInt(id.slice(2), 16), out: any[] = [];
  if (id.startsWith("c:")) out.push(...zone.items("camarea").filter((i: any) => i.row.Obj_arg0 === n)); else if (id.startsWith("s:")) out.push(...zone.items("start").filter((i: any) => i.row.Camera_id === n));
  else if (id.startsWith("e:")) out.push(...[...ed.viewport.entries.values()].filter((e: any) => e.zone === zone && e.row.CameraSetId >= 0 && ed.cameraIdOf(e) === id));
  return out;
}
/** Mario where a camera is on. face: which way he looks, when that is not what the camera goes by. */
export type Stand = { mario: THREE.Vector3; up: THREE.Vector3; front: THREE.Vector3; zone: THREE.Matrix4; from: string; moved?: boolean; face?: THREE.Vector3 };
type Tried = { at: THREE.Vector3; up: THREE.Vector3; front?: THREE.Vector3; face?: THREE.Vector3 };
/** Something of the galaxy standing where it is, as what a camera follows. */
export function standAt(entry: any): Stand { return { mario: V().setFromMatrixPosition(entry.world), up: V(0, 1, 0).transformDirection(entry.pose), front: V(0, 0, 1).transformDirection(entry.pose), zone: entry.zm, from: ed.titleOf(entry) }; }
/** A direction laid flat on the ground. */
const flat = (d: THREE.Vector3, up: THREE.Vector3) => { const f = d.clone().addScaledVector(up, -d.dot(up)); if (f.lengthSq() < 1e-6) f.set(up.y, up.z, up.x).cross(up); return f.normalize(); };
/** Where Mario would be while this camera is on. used: the thing that uses it, when several do. */
export function standOf(zone: any, row: any, used: any = null, tried: Tried | null = null): Stand | null {
  const v = ed.viewport, users = usersOf(zone, row), user = users.find((u: any) => u.row === ed.selection[0]?.row) || users[0], entry = (used && v.entries.get(used.key)) || (user && v.entries.get(v.keyOfRow(user.row))), inst = entry?.inst || zone.instances[0], m = v.instanceMatrix(inst) as THREE.Matrix4;
  const start = entry || [...v.entries.values()].find((e: any) => e.kind === "start" && e.zone === zone) || [...v.entries.values()].find((e: any) => e.kind === "start"); if (!start) return null;
  const up = V(0, 1, 0).transformDirection(start.pose), front = V(0, 0, 1).transformDirection(start.pose), at = V().setFromMatrixPosition(start.world);
  if (tried) return { mario: tried.at.clone(), up: tried.up.clone(), front: flat(tried.front || front, tried.up), face: tried.face?.clone(), zone: m, from: "where you put it", moved: true };
  if (start.kind === "camarea") { at.addScaledVector(up, (start.row.scale_y || 1) * 500); const hit = v.castRay(at, up.clone().negate()); if (hit) at.copy(hit.point); }
  return { mario: at, up, front, zone: m, from: entry ? ed.titleOf(entry) : "the start point" };
}
/** The areas that call a camera where somebody stands; the one with the highest order counts, as in the game. */
export function cameraOn(at: THREE.Vector3): { zone: any; row: any; entry: any } | null {
  let best: any = null; const p = V();
  for (const e of ed.viewport.entries.values() as Iterable<any>) { if (e.kind !== "camarea" || e.on === false || !(e.row.Obj_arg0 >= 0) || !insideArea(e.row, p.copy(at).applyMatrix4(e.pose.clone().invert()))) continue; const row = e.zone.cameras?.rows.find((r: any) => String(r.id) === `c:${hexId(e.row.Obj_arg0)}`), order = e.row.Obj_arg2 ?? -1; if (row && (!best || order > best.order)) best = { zone: e.zone, row, entry: e, order }; }
  return best;
}

const BLANK = { version: 196631, camtype: "CAM_TYPE_XZ_PARA", angleA: Math.PI / 2, angleB: 0.3, dist: 1200, fovy: 45, camint: 120, uplay: 300, lplay: 800, gndint: 160, upper: 0.3, lower: 0.1, vpanuse: 1, pushdelay: 120, pushdelaylow: 120, udown: 120, "woffset.Y": 100, "vpanaxis.Y": 1, string: "" };
/** The first number that no camera of the zone has and that nothing in it asks for. */
export const freeCamera = (zone: any, kind: "c" | "s" = "c") => { const used = new Set((zone.cameras?.rows || []).map((r: any) => String(r.id))), asked = new Set(kind === "c" ? zone.items("camarea").map((i: any) => i.row.Obj_arg0) : zone.items("start").map((i: any) => i.row.Camera_id)); let n = 0; while (used.has(`${kind}:${hexId(n)}`) || asked.has(n)) n++; return n; };
const WALK = 780, FLY_KEYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const CHASES = new Set(["CAM_TYPE_FOLLOW", "CAM_TYPE_WONDER_PLANET"]);

class PlayCamera {
  version = 0; #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  bump() { this.version++; for (const fn of [...this.#listeners]) fn(); }

  /** The tab with these cameras is open: the 3D view belongs to them. */
  open = false;
  zone: any = null; row: any = null;
  /** Values that are only shown, while something is pulled. */
  temp: any = null;
  /** Frames since a camera that moves by itself was switched on. */
  time = Infinity; travelling = false;
  /** Where Mario was put by hand; he goes back when another camera is opened. */
  tried: Tried | null = null;
  walking = false;
  #used: any = null;
  get on() { return this.open && ed.workspace === "level" && !!ed.stage && ed.viewport?.stage === ed.stage; }
  get live() { return !!this.row && !!this.zone && ed.stage?.zones.get(this.zone.name) === this.zone && !!this.zone.cameras?.rows.includes(this.row); }
  /** The camera with what is being tried. */
  get now(): any { return this.temp ? { ...this.row, ...this.temp } : this.row; }
  get type() { return String(this.now?.camtype || ""); }
  get alone() { return MOVES_ALONE.has(this.type); }
  #stand: { at: any[]; is: Stand | null } = { at: [], is: null };
  get stand(): Stand | null {
    if (!this.live || !ed.viewport?.stage) return null; const at = [this.row, this.tried, this.#used, ed.selection[0]?.row, ed.game.history.version, ed.viewport.entries.size, ed.scenario, ed.loadingModels === 0]; if (at.every((x, i) => x === this.#stand.at[i])) return this.#stand.is;
    const is = standOf(this.zone, this.row, this.#used, this.tried); this.#stand = { at, is }; return is;
  }
  get pose(): any { const s = this.stand; return s ? cameraPose(this.now, { ...s, time: this.time }) : null; }
  get movable() { return this.live && canMove(this.type) && !!this.pose; }
  /** The 3D view shows what this camera shows. */
  get through() { return this.on && ed.settings.cameraThrough !== false && !!this.pose; }
  /** Another camera the game would use where Mario stands now. */
  get other(): { zone: any; row: any; entry: any } | null { const s = this.stand; if (!s?.moved) return null; const o = cameraOn(s.mario.clone().addScaledVector(s.up, 60)); return o && o.row !== this.row ? o : null; }
  /** Every camera, in the order of the list. */
  get all(): { z: any; row: any }[] { return ed.stage ? ([...ed.stage.zones.values()] as any[]).filter((z) => z.cameras).flatMap((z) => z.cameras.rows.map((row: any) => ({ z, row }))) : []; }

  // ---- Which one
  choose(zone: any, row: any, { used = null, keep = false, inspect = true, go = true }: { used?: any; keep?: boolean; inspect?: boolean; go?: boolean } = {}) {
    if (row !== this.row) { this.commit(); if (!keep) { this.tried = null; if (this.walking) this.walk(false); } this.stopTravel(); this.time = Infinity; this.temp = null; } this.#soft = go || ed.settings.cameraThrough !== false; this.#used = used; this.zone = zone; this.row = row;
    if (inspect) { if (keep) { ed.inspecting = { type: "camera", zone: zone.name, row }; ed.notify(); } else ed.inspect({ type: "camera", zone: zone.name, row }); } this.refresh(); this.bump();
  }
  step(dir: 1 | -1) { const all = this.all, i = all.findIndex((x) => x.row === this.row), to = all[i < 0 ? 0 : (i + dir + all.length) % all.length]; if (to) this.choose(to.z, to.row); }
  /** The one to begin with: of what is selected, where Mario starts, or the first that shows something. */
  #first() {
    const v = ed.viewport, of = (e: any) => { const id = e && ed.cameraIdOf(e), row = id && e.zone.cameras?.rows.find((r: any) => String(r.id) === id); return row ? { zone: e.zone, row, entry: e } : null; }, starts = ([...v.entries.values()] as any[]).filter((e) => e.kind === "start" && e.on !== false), start = starts.find((e) => !e.inst.chain.length && !(e.row.MarioNo > 0)) || starts[0], all = this.all;
    const at = start && V().setFromMatrixPosition(start.world).addScaledVector(V(0, 1, 0).transformDirection(start.pose), 60), known = all.find((x) => String(x.row.id).startsWith("c:") && canMove(x.row.camtype) && usersOf(x.z, x.row).length) || all.find((x) => canMove(x.row.camtype)) || all[0];
    return of(ed.selection[0]) || (at && cameraOn(at)) || of(start) || (known && { zone: known.z, row: known.row, entry: null }) || null;
  }

  // ---- Changes
  /** Writes values into the camera. The game only looks at the field of view of a camera when a flag says so, which most zones do not even have a column for. */
  set(values: any, label = "Change the camera", key?: string) {
    const t = this.zone?.cameras, row = this.row; if (!this.live) return; this.temp = null; const { "flag.nofovy": flag, ...rest } = values;
    ed.edit(label, [t], () => { if ("fovy" in rest) { if (!t.field("flag.nofovy") && rest.fovy !== 45) addColumn(t, "flag.nofovy", 0); if (t.field("flag.nofovy")) rest["flag.nofovy"] = 1; } else if (flag !== undefined) rest["flag.nofovy"] = flag; Object.assign(row, rest); }, key); this.refresh(); this.bump();
  }
  /** Shows values without writing them; done: writes them. */
  tryValues(values: any, done = false, label = "Move a camera") { const next = { ...this.temp, ...values }; if (done) this.set(next, label); else { this.temp = next; this.refresh(); this.bump(); } }
  /** Writes what was pulled, when it is something else than before. */
  commit(key?: string) { const t = this.temp; if (!t) return; this.temp = null; if (this.live && Object.entries(t).some(([k, v]) => (typeof v === "number" ? Math.abs((this.row[k] || 0) - v) > 0.0005 : this.row[k] !== v))) this.set(t, "Move a camera", key); else { this.refresh(); this.bump(); } }
  /** Lets go of what is being pulled, without writing it. */
  cancel() { if (!this.#pull && !this.temp) return false; this.#pull = null; this.temp = null; this.#moved = 0; this.refresh(); this.bump(); return true; }
  /** The camera shows a view as nearly as it can. base: its values when the pull began. */
  aim(view: any, base = this.now) { const s = this.stand, got = s && aimCamera(base, s, view); if (got) this.tryValues(got); return !!got; }
  /** Brings the camera to where the 3D view is, looking the same way when it can. */
  fromView() {
    const v = ed.viewport, s = this.stand, p = this.pose; if (!s || !p || !this.movable || this.through) return; const at = v.pose(), look = at.target.clone().sub(at.eye).normalize(), hit = v.castRay(at.eye.clone(), look.clone());
    const got = this.type === "CAM_TYPE_POINT_FIX" ? aimCamera(this.now, s, { eye: at.eye, target: hit ? hit.point : at.eye.clone().addScaledVector(look, p.eye.distanceTo(p.target)) }) : fitCamera(this.now, s, at.eye); if (got) this.set({ ...this.temp, ...got }, "Camera from the view");
  }
  async changeType() {
    const type = this.type, o = await dialogs.open("cameraType", { type }), s = this.stand; if (!o || !this.live) return; const row = this.now, centre = type in POINTS && o in POINTS && s ? V(row["wpoint.X"], row["wpoint.Y"], row["wpoint.Z"]).applyMatrix4(s.zone) : null;
    this.#soft = true; const next = retype(row, o, s, this.pose?.eye || null, centre); this.set(Object.fromEntries(Object.entries(next).filter(([k, v]) => this.row[k] !== v)), "Change the camera's type");
  }
  /** A new camera for a zone, ready for a camera area. Returns its number. */
  add(zone: any, id?: string, like?: any) {
    const t = zone.cameras, n = freeCamera(zone), row: any = like ? { ...like } : { ...newRow(t), ...BLANK, version: t.rows[0]?.version ?? BLANK.version }; row.id = id || `c:${hexId(n)}`;
    ed.edit("New camera", [t], () => { t.rows.push(row); }); ed.levelTab = "cameras"; ed.cameraTab = "play"; this.choose(zone, row); return n;
  }
  /** Asks how it should follow Mario, and makes one that shows what the 3D view shows now. */
  async make(zone: any = ed.stage.zones.get(ed.zone)) {
    if (!zone?.cameras) zone = this.zone?.cameras ? this.zone : this.all[0]?.z; if (!zone?.cameras) { toast.error("This zone has no table of cameras"); return; } const o = await dialogs.open("newCamera", { zone: zone.name }); if (!o) return; const { type, area } = o;
    const v = ed.viewport, view = v.pose(), look = view.target.clone().sub(view.eye).normalize(), hit = v.castRay(view.eye.clone(), look.clone()), under = hit || v.castRay(view.target.clone(), v.fly.up.clone().negate()), up = under ? under.normal.clone() : v.fly.up.clone(), at = under ? under.point.clone() : view.target.clone(), t = zone.cameras, zm = v.instanceMatrix(zone.instances[0]) as THREE.Matrix4, where = v.standOn(at, up, zm);
    const front = V(0, 0, 1).applyEuler(new THREE.Euler(...([where.dir_x, where.dir_y, where.dir_z].map((d: number) => d / DEG) as [number, number, number]), "ZYX")).transformDirection(zm), stand: any = { mario: at, up, front, zone: zm };
    const n = freeCamera(zone), row = { ...retype({ ...newRow(t), ...BLANK, version: t.rows[0]?.version ?? BLANK.version }, type, stand, view.eye, type === "CAM_TYPE_TOWER" ? at.clone().addScaledVector(front, -600) : null), id: `c:${hexId(n)}` } as any;
    if (area) { try { ed.addItems([{ kind: "camarea", zone: zone.name, layer: "Common", values: { name: cameraAreaName(), ...where, scale_x: 2, scale_y: 2, scale_z: 2, Obj_arg0: n } }], "New camera and its area", { targets: [t], fn: () => t.rows.push(row) }); } catch (e) { ed.fail("The camera could not be added", e); return; } }
    else ed.edit("New camera", [t], () => { t.rows.push(row); });
    ed.levelTab = "cameras"; ed.cameraTab = "play"; v.sync(); this.choose(zone, row); this.tried = { at, up }; this.refresh(); this.bump();
  }
  /** A box around Mario: while he is inside, this camera is on. */
  addArea() { const s = this.stand; if (!s) return; const where = ed.viewport.standOn(s.mario, s.up, s.zone, s.front), row = this.row, zone = this.zone, tried = this.tried || { at: s.mario, up: s.up, front: s.front }; ed.addItems([{ kind: "camarea", zone: zone.name, layer: "Common", values: { name: cameraAreaName(), ...where, scale_x: 2, scale_y: 2, scale_z: 2, Obj_arg0: parseInt(String(row.id).slice(2), 16) } }], "New camera area"); this.choose(zone, row); this.tried = tried; this.refresh(); this.bump(); }
  async remove() {
    const t = this.zone.cameras, row = this.row, users = usersOf(this.zone, row); if (users.length && !(await dialogs.confirm({ title: "Delete this camera?", description: `${users.length} ${users.length === 1 ? "thing uses" : "things use"} it. They will use the normal camera instead.`, confirmLabel: "Delete", destructive: true }))) return;
    const all = this.all, i = all.findIndex((x) => x.row === row), next = all[i + 1] || all[i - 1]; this.temp = null; ed.inspecting = null; ed.edit("Delete a camera", [t], () => { t.rows.splice(t.rows.indexOf(row), 1); }); if (next) this.choose(next.z, next.row); else { this.row = null; this.refresh(); this.bump(); }
  }

  // ---- Mario
  /** He stands somewhere else, to see what the camera does there. Nothing is changed in the galaxy. */
  put(at: THREE.Vector3, up: THREE.Vector3, soft = true) { const s = this.stand; this.tried = { at, up, front: s?.front }; this.#soft = soft; this.refresh(); this.bump(); }
  back() { this.walk(false); this.tried = null; this.#soft = true; this.refresh(); this.bump(); }
  putByClick() { ed.viewport.startPlacing({ kind: "start", name: "Mario", assets: [], keep: false, onPlace: (spot: any) => this.#stands(spot.point.clone(), spot.normal.clone()) }); }
  /** Nobody stands on a wall: then he goes to its foot. */
  #stands(at: THREE.Vector3, up: THREE.Vector3) {
    const now = this.stand?.up; if (now && up.dot(now) < 0.5) { const foot = ed.viewport.castRay(at.clone().addScaledVector(up, 70), now.clone().negate()); if (foot && foot.d < 3000 && foot.normal.dot(now) > 0.5) { at = foot.point.clone(); up = foot.normal.clone(); } } this.put(at, up);
  }
  #keys = new Set<string>(); #last = 0; #raf = 0; #seen: any = null;
  /** Mario walks with the keys, and the cameras take turns as in the game. */
  walk(on = !this.walking) {
    if (on === this.walking) return; if (on) { const s = this.stand; if (!s) return; this.commit(); this.tried ||= { at: s.mario, up: s.up, front: s.front }; window.addEventListener("keydown", this.#key, true); window.addEventListener("keyup", this.#key, true); window.addEventListener("blur", this.#rest); this.#last = performance.now(); this.#seen = this.through ? this.pose : null; }
    else { cancelAnimationFrame(this.#raf); window.removeEventListener("keydown", this.#key, true); window.removeEventListener("keyup", this.#key, true); window.removeEventListener("blur", this.#rest); this.#keys.clear(); this.#seen = null; }
    this.walking = on; if (on) this.#raf = requestAnimationFrame(this.#walk); this.refresh(); this.bump();
  }
  #rest = () => this.#keys.clear();
  #key = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement)?.closest?.("input:not([type=range]), textarea, [role=dialog], [role=menu]"); if (e.type === "keyup") { this.#keys.delete(e.code); this.#fast = e.shiftKey; return; } if (typing || e.ctrlKey || e.metaKey || e.altKey || !this.on) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.walk(false); return; } if (!(e.code in FLY_KEYS)) return; e.preventDefault(); e.stopPropagation(); this.#keys.add(e.code); this.#fast = e.shiftKey;
  };
  #fast = false;
  #walk = (time: number) => {
    if (!this.walking) return; this.#raf = requestAnimationFrame(this.#walk); const dt = Math.min(0.05, (time - this.#last) / 1000); this.#last = time; if (!this.on || !this.live || dt <= 0) return;
    const v = ed.viewport, s = this.stand; if (!s) return; let x = 0, y = 0; for (const k of this.#keys) { x += FLY_KEYS[k][0]; y += FLY_KEYS[k][1]; } const seen = this.through ? this.#seen || this.pose : v.pose(), walks = !!(x || y) && !this.#pull;
    if (walks) {
      const ahead = flat(seen.target.clone().sub(seen.eye), s.up), side = ahead.clone().cross(s.up), dir = ahead.multiplyScalar(y).addScaledVector(side, x).normalize(), far = WALK * (this.#fast ? 2.5 : 1) * dt;
      // Along a wall, not through it; and never over an edge.
      const wall = v.castRay(s.mario.clone().addScaledVector(s.up, 70), dir.clone()); if (wall && wall.d < far + 60) { dir.addScaledVector(wall.normal, -dir.dot(wall.normal)); if (dir.lengthSq() < 0.02) dir.set(0, 0, 0); else dir.normalize(); }
      const to = s.mario.clone().addScaledVector(dir, far), ground = dir.lengthSq() ? v.castRay(to.clone().addScaledVector(s.up, 160), s.up.clone().negate()) : null;
      if (ground && ground.d < 520) { const n = ground.normal.clone(); if (n.dot(s.up) < 0) n.negate(); const up = s.up.clone().lerp(n, n.dot(s.up) > 0.5 ? Math.min(1, dt * 9) : 0).normalize(), front = CHASES.has(this.type) ? flat(ground.point.clone().sub(seen.eye), up) : flat(s.front, up); this.tried = { at: ground.point.clone(), up, front, face: flat(dir, up) }; }
      // Between the planets there is nothing to stand on: there he floats along.
      else if (dir.lengthSq()) { const below = v.castRay(s.mario.clone().addScaledVector(s.up, 160), s.up.clone().negate()); if (!below || below.d >= 520) this.tried = { at: to, up: s.up, front: flat(s.front, s.up), face: flat(dir, s.up) }; }
      const on = cameraOn(this.tried!.at.clone().addScaledVector(this.tried!.up, 60)); if (on && on.row !== this.row) this.choose(on.zone, on.row, { used: on.entry, keep: true });
      this.refresh(); this.bump();
    }
    // The picture goes after the camera softly, also from one camera to the next.
    if (this.through) { const p = this.pose; if (!p || (this.#seen && this.#same(p) && this.#seen === this.#goal)) return; const k = 1 - Math.exp(-dt * 7), next = this.#seen && this.#seen.eye.distanceTo(p.eye) + this.#seen.target.distanceTo(p.target) > 2 ? glideStep(this.#seen, p, Math.sqrt(k), 1) : p; this.#seen = next; if (next === p) this.#goal = p; v.setPictureFov(next.fov); v.fly.put(next.eye, next.target, next.up); this.#here(); }
  };

  // ---- A camera that moves by itself
  #travel = 0;
  stopTravel() { cancelAnimationFrame(this.#travel); this.travelling = false; }
  setTime(t: number) { this.stopTravel(); this.time = t; this.refresh(); this.bump(); }
  playTravel() {
    if (this.travelling) { this.stopTravel(); this.bump(); return; } const { end } = spiralTime(this.now), t0 = performance.now(); this.travelling = true;
    const step = () => { const f = (performance.now() - t0) * 0.06; this.time = Math.min(end, f); if (f >= end) this.travelling = false; this.refresh(); this.bump(); if (this.travelling) this.#travel = requestAnimationFrame(step); }; step();
  }

  // ---- The 3D view
  setThrough(on: boolean) { this.commit(); void ed.saveSettings({ cameraThrough: on }); this.#soft = true; this.refresh(); this.bump(); }
  #looking = false; #soft = false; #moved = 0; #at = V(); #q = new THREE.Quaternion(); #timer: any = 0; #off: (() => void) | null = null; #mario: THREE.Object3D[] | null = null; #lib: any = null; #drawn = "";
  #here() { const c = ed.viewport.camera; this.#at.copy(c.position); this.#q.copy(c.quaternion); }
  enter() {
    const v = ed.viewport; if (!v || this.open) return; this.open = true; this.#off = v.on("frame", this.#frame); this.#timer = setInterval(this.#settle, 80); this.#drawn = ""; this.#soft = true;
    const lib = ed.library; if (this.#lib !== lib) { this.#lib = lib; this.#mario = null; void lib.get("Mario").then((list: any[]) => { if (this.#lib === lib) { this.#mario = list.map((a) => a.toGroup()); this.#drawn = ""; this.refresh(); } }).catch(() => {}); }
    this.refresh(); this.bump();
  }
  leave() {
    if (!this.open) return; this.walk(false); this.stopTravel(); this.commit(); this.open = false; this.#off?.(); this.#off = null; clearInterval(this.#timer); this.#pull = null; const v = ed.viewport;
    if (v && !v.disposed) { if (v.tool === this.#tool) v.setTool(null); v.hideStarts(false); v.rig.clear(); v.mark(null); v.setPictureFov(null, ed.settings.fov || 50); } this.#looking = false; if (ed.inspecting?.type === "camera") { ed.inspecting = null; ed.notify(); } this.bump();
  }
  /** Called after every change: of the galaxy, of what is inspected, of the camera itself. */
  refresh() {
    if (!this.on) return; const what = ed.inspecting; if (what?.type === "camera" && what.row !== this.row) { const zone = ed.stage.zones.get(what.zone); if (zone?.cameras?.rows.includes(what.row)) { this.choose(zone, what.row, { inspect: false, go: false }); return; } }
    if (!this.live) { const f = this.#first(), dead = what?.type === "camera"; this.temp = null; this.tried = null; if (f && ed.stage.zones.get(f.zone.name) === f.zone) { if (!ed.selection.length || dead) this.choose(f.zone, f.row, { used: f.entry }); else this.choose(f.zone, f.row, { used: f.entry, inspect: false }); return; } this.row = null; if (dead) { ed.inspecting = null; ed.notify(); } }
    this.#draw(); this.#show();
  }
  // The camera, what it looks at and Mario, to be pulled about in the 3D view.
  #draw() {
    const v = ed.viewport, s = this.stand; if (!s) { v.rig.clear(); v.mark(this.row ? ["-"] : null); this.#drawn = ""; return; } const p = this.pose, through = this.through, row = this.now, type = this.type;
    const state = [JSON.stringify(row), this.time, through, ed.mode, ...s.mario.toArray().map(Math.round), ...[...s.up.toArray(), ...(s.face || s.front).toArray()].map((n) => Math.round(n * 200)), !!this.#mario, ed.game.history.version].join("|"); if (state === this.#drawn) return; this.#drawn = state;
    v.mark([...usersOf(this.zone, this.row).map((u: any) => u.key || v.keyOfRow(u.row)).filter(Boolean), "-"]); // of all the lines in the view, only those of its own areas stay bright
    const inv = s.zone.clone().invert(), handles: any[] = [], lines: any[] = [], face = s.face || s.front, side = V().crossVectors(s.up, face).normalize(); handles.push({ id: "mario", at: s.mario, color: 0xff8a3c, size: 0.018, ground: true, quiet: through, model: this.#mario, pose: new THREE.Matrix4().makeBasis(side, s.up, face).setPosition(s.mario) });
    if (p && !through) { handles.push({ id: "eye", at: p.eye, look: p.target, up: p.up, color: RED, size: 0.026 }); lines.push({ points: [p.eye, p.target], color: "#ff3434" }); }
    if (type in POINTS && !through) { const w = V(row["wpoint.X"], row["wpoint.Y"], row["wpoint.Z"]).applyMatrix4(s.zone); handles.push({ id: "point", at: w, color: 0xffffff, size: 0.018 }); if (type === "CAM_TYPE_TOWER" || type === "CAM_TYPE_TRUNDLE" || type === "CAM_TYPE_2D_SLIDE") { const a = V(row["axis.X"], row["axis.Y"], row["axis.Z"]); if (a.lengthSq() < 0.01) a.set(0, 1, 0); a.normalize().transformDirection(s.zone); lines.push({ points: [w.clone().addScaledVector(a, -4000), w.clone().addScaledVector(a, 4000)], color: "#ffffff" }); } }
    v.rig.set({ handles, lines, active: !through && v.rig.active && handles.some((h) => h.id === v.rig.active) ? v.rig.active : null, on: {
      drag: (id: string, at: THREE.Vector3, _turn: any, up: THREE.Vector3 | null) => {
        const now = this.stand; if (!now) return; if (id === "mario") { this.put(at, up ? up.clone() : now.up, false); return; } if (id === "eye") { const got = fitCamera(this.now, now, at); if (got) this.tryValues(got); return; }
        const w = at.clone().applyMatrix4(inv), next = { "wpoint.X": Math.round(w.x), "wpoint.Y": Math.round(w.y), "wpoint.Z": Math.round(w.z) }, eye = this.pose?.eye; this.tryValues({ ...next, ...(type === "CAM_TYPE_POINT_FIX" && eye ? fitCamera({ ...this.now, ...next }, now, eye) : null) });
      },
      drop: (id: string) => { if (id !== "mario") this.commit(); },
    } });
  }
  /** Puts the 3D view on the camera, or takes it off again. */
  #show() {
    const v = ed.viewport, through = this.through, was = this.#looking; this.#looking = through; if (!through) { if (was) { if (v.tool === this.#tool) v.setTool(null); v.hideStarts(false); v.setPictureFov(null, ed.settings.fov || 50); this.#beside(); } else if (this.#soft && !this.walking) this.#beside(); this.#soft = false; return; }
    if (!v.tool) v.setTool(this.#tool); if (!v.noStarts) v.hideStarts(true); if (this.walking || this.#flying) return; const p = this.pose; if (v.pictureFov !== p.fov) v.setPictureFov(p.fov); const soft = this.#soft && was; this.#soft = false; if (!soft && was && this.#same(p)) return; this.#goal = p; if (soft) v.fly.lookFrom(p.eye, p.target, p.up); else v.fly.put(p.eye, p.target, p.up); this.#here();
  }
  #goal: any = null; #same(p: any) { const g = this.#goal; return !!g && g.eye.distanceTo(p.eye) < 0.01 && g.target.distanceTo(p.target) < 0.01 && g.up.distanceTo(p.up) < 1e-4; }
  /** Moves the 3D view back until the camera and what it films are both in it. */
  #beside() {
    const v = ed.viewport, s = this.stand, p = this.pose; if (!s) return; const { mario, up, front } = s;
    if (!p) { v.fly.lookFrom(mario.clone().addScaledVector(front, -1100).addScaledVector(up, 700), mario.clone().addScaledVector(up, 80), up); return; }
    const back = p.eye.clone().sub(p.target), d = Math.max(500, Math.min(6000, back.length())); if (back.lengthSq() < 1) back.copy(front).negate(); back.normalize();
    const side = V().crossVectors(p.up, back); if (side.lengthSq() < 0.01) side.copy(front); side.normalize();
    v.fly.lookFrom(p.eye.clone().addScaledVector(back, d * 0.45).addScaledVector(side, d * 0.55).addScaledVector(p.up, d * 0.3), p.eye.clone().lerp(p.target, Math.min(0.5, 3000 / Math.max(1, p.eye.distanceTo(p.target)))), p.up);
  }
  /** Which ways it can be pulled about: all, only higher and lower, or only aside. */
  get turns(): "all" | "rise" | "aside" { const T = (TURN as any)[this.type]; return this.type === "CAM_TYPE_2D_SLIDE" ? "aside" : T && !T.side ? "rise" : "all"; }
  // Pulled with the left button while looking through it: round what it looks at, or aside with Shift. A click puts Mario there.
  #pull: { view: any; row: any; x: number; y: number; aside: boolean } | null = null; #wheel = "";
  #tool: any = {
    type: "camera", cursor: "grab", quiet: true,
    down: (e: PointerEvent) => { this.#pull = this.movable ? { view: this.pose, row: this.now, x: e.clientX, y: e.clientY, aside: e.shiftKey || this.turns === "aside" } : null; },
    move: (e: PointerEvent, d: any) => { const g = this.#pull; if (!g || !d.moved) return; const c = ed.viewport.canvas, w = Math.min(c.clientWidth, c.clientHeight * 16 / 9), x = (e.clientX - g.x) / w, y = (e.clientY - g.y) / w; this.aim(g.aside ? slide(g.view, x, y) : orbit(g.view, this.turns === "rise" ? 0 : x, y), g.row); },
    up: (e: PointerEvent, d: any) => { this.#pull = null; if (d.moved) { this.commit(); return; } const v = ed.viewport, hit = v.pick(e, { solid: true }); if (!hit) return; const n = hit.normal.clone(); if (n.dot(v.camera.position.clone().sub(hit.point)) < 0) n.negate(); this.#stands(hit.point.clone(), n); },
    cancel: () => { this.#pull = null; this.commit(); },
    wheel: (e: WheelEvent) => { if (!this.movable || this.#pull) return true; if (!this.#moved) this.#wheel = newEditKey(); this.#moved = performance.now(); this.aim(closer(this.pose, Math.exp(Math.max(-300, Math.min(300, e.deltaY)) * 0.0012))); return true; },
  };
  // Flown through the 3D view with the right button or the keys: the camera goes along as far as its kind can.
  #flying = false;
  #frame = () => {
    if (!this.#looking || this.walking || !this.through) return; const v = ed.viewport, c = v.camera, g = this.#goal; if (v.fly.anim || (g && c.position.distanceTo(g.eye) < 1 && V(0, 0, -1).applyQuaternion(c.quaternion).angleTo(g.target.clone().sub(g.eye)) < 0.002)) { this.#here(); return; } const turned = c.position.distanceTo(this.#at) < 1; if (turned && c.quaternion.angleTo(this.#q) < 0.002) return;
    const p = this.pose, s = this.stand; this.#here(); if (!p || !s) return; this.#moved = performance.now(); this.#flying = true; if (!this.movable) return; const far = p.eye.distanceTo(p.target), look = V(0, 0, -1).applyQuaternion(c.quaternion), eye = c.position.clone(); let got: any = null;
    if (this.type === "CAM_TYPE_POINT_FIX") got = aimCamera(this.now, s, { eye, target: eye.clone().addScaledVector(look, far) }); else if (turned) { got = this.type === "CAM_TYPE_EYEPOS_FIX" ? null : fitCamera(this.now, s, p.target.clone().addScaledVector(look, -far)); if (got && this.turns === "rise") for (const f of ["dist", "axis.X", "axis.Y"]) delete got[f]; } else if (v.fly.drag?.kind === "pan") got = aimCamera(this.now, s, { eye, target: p.target.clone().add(eye.clone().sub(p.eye)) }); else got = fitCamera(this.now, s, eye);
    if (got) { this.temp = { ...this.temp, ...got }; this.#draw(); this.bump(); }
  };
  // Written once nothing moves any more: then the view goes exactly where the camera could follow it.
  #settle = () => { const v = ed.viewport; if (!this.#moved || performance.now() - this.#moved < 350 || this.#pull || v?.rig.drag || v?.fly.active || v?.fly.keys.size || !this.on) return; const flew = this.#flying; this.#moved = 0; this.#flying = false; if (flew) this.#soft = true; if (this.temp) this.commit(this.#wheel || undefined); else this.refresh(); };

  // ---- Small pictures of the cameras, drawn one at a time while nothing else is going on
  #small = new WeakMap<any, { key: string; canvas: HTMLCanvasElement | null }>(); #wanted = new Map<any, any>(); #drawing = 0;
  /** The picture of a camera, or null while there is none. Asking for it has it drawn. */
  smallOf(zone: any, row: any): HTMLCanvasElement | null { const key = `${JSON.stringify(row)}|${ed.loadingModels > 0}|${ed.scenario}`, have = this.#small.get(row); if (have?.key !== key) { this.#wanted.set(row, { zone, key }); if (!this.#drawing) this.#drawing = window.setTimeout(this.#next, 60); } return have?.canvas || null; }
  #next = () => {
    this.#drawing = 0; const v = ed.viewport, first = this.#wanted.entries().next().value as [any, any] | undefined; if (!first || !this.on) { this.#wanted.clear(); return; } if (this.#pull || this.walking || this.travelling || v.fly.active || v.fly.anim || v.fly.keys.size || ed.loadingModels > 0) { this.#drawing = window.setTimeout(this.#next, 250); return; }
    const [row, { zone, key }] = first; this.#wanted.delete(row); if (zone.cameras?.rows.includes(row)) { const s = row === this.row ? this.stand : standOf(zone, row), p = s && cameraPose(row, s); let canvas: HTMLCanvasElement | null = null; if (p) { canvas = this.#small.get(row)?.canvas || document.createElement("canvas"); canvas.width = 144; canvas.height = 81; v.lookInto(canvas, p); } this.#small.set(row, { key, canvas }); this.bump(); }
    if (this.#wanted.size) this.#drawing = window.setTimeout(this.#next, 20);
  };
}
export const playCamera = new PlayCamera();
Object.assign(globalThis, { playCamera });
export function usePlayCamera() { React.useSyncExternalStore(playCamera.subscribe, () => playCamera.version); React.useSyncExternalStore(ed.subscribe, () => ed.version); return playCamera; }
/** Only whether it is open and whether the view looks through it: the big views need not be drawn again while it moves. */
export function usePlayOpen() { React.useSyncExternalStore(ed.subscribe, () => ed.version); return React.useSyncExternalStore(playCamera.subscribe, () => (playCamera.on ? (playCamera.through ? 2 : 1) : 0)); }
export type { Entry };
