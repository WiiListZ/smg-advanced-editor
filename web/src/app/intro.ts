// The intro of the star shown: its shots and keyframes, the playhead, and what the 3D view shows of it.
import * as React from "react";
import * as THREE from "three";
import { toast } from "sonner";
import { ed } from "./editor";
import { parseCANM } from "../../js/formats/canm.js";
import * as S from "../../js/core/shots.js";
import { localToWorldView, poseOf, rolledUp, viewOf, worldToLocalPose } from "../../js/core/cameras.js";
export { localToWorldView, poseOf, viewOf, worldToLocalPose };

export const SHOT_COLORS = ["#e879f9", "#60a5fa", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#2dd4bf", "#fb923c"];
export const seconds = (frames: number, digits = 2) => `${(frames / 60).toFixed(digits)} s`;
export const STYLES: [string, string, string][] = [["smooth", "Smooth", "Passes through without stopping, in a soft curve."], ["stop", "Stops", "Slows down and stands still a moment, then starts again."], ["even", "Even speed", "Straight to the next keyframe, always at the same speed."]];
/** What the game puts over the picture of an intro, in frames: it comes out of white, black bars stay above and below, and they start to close before the end. Measured in the game; the closing is `getStartAnimCameraFrame() - 60` in both. */
export const WHITE = { smg1: 180, smg2: 90 }, BAR = 0.094, CLOSING = 62, SHUTS = 26;
export type Pose = number[];
export type View = { eye: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3; fov: number };
export interface CustomFlight {
  title: string;
  subtitle?: string;
  doc: any;
  path: string;
  matrix: THREE.Matrix4 | null;
  invMatrix: THREE.Matrix4 | null;
  initialFrame?: number;
  restoreTab?: { levelTab: string; cameraTab: "intro" | "play" | "files" };
  /** Where its button goes back to: "Cutscenes" when it says nothing. */
  back?: string;
  /** The model that plays the animation of the same name while the camera flies. */
  actor?: any;
  /** What the flight is shown around, and what else it could be. null: Mario's start point. */
  around?: { now: any; list: any[]; title: (e: any, i: number) => string; set: (e: any) => void };
  onChange?: () => void;
  onDone?: () => void;
}
const READ = new WeakMap<Uint8Array, any>(), OURS = [0x3dcccccd, 0x45444954];
/** What a file of keyframes (.canm) says, or null. Those made here are kept as they are; the game's own ones without the keys that change nothing. */
export function readKeys(data: Uint8Array): any { let read = READ.get(data); if (read === undefined) { try { const anim = parseCANM(data) as any; read = S.readFlight(anim, { simplify: anim.end?.[1] !== OURS[1] }); } catch (e) { console.error("Camera flight", e); read = null; } READ.set(data, read); } return read; }
export function keysFile(f: any): Uint8Array { f.end = OURS; const data = S.flightFile(f) as Uint8Array; READ.set(data, f); return data; }

class Intro {
  version = 0; #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  bump() { this.#act(); this.version++; for (const fn of [...this.#listeners]) fn(); }

  head = 0; playing = false; copied: Pose | null = null;
  /** The panel "Intro" is open: the 3D view belongs to it. */
  open = false;
  /** Optional cutscene .canm flight being edited in 3D instead of the star's intro. */
  custom: CustomFlight | null = null;
  #temp: any = null; #seen = ""; #raf = 0;
  get on() { return this.open && ed.workspace === "level" && !!ed.stage; }
  get follow() { return ed.settings.introFollow !== false; }
  get star(): number { return ed.scenario || ed.stage?.scenarios?.rows[0]?.ScenarioNo || 1; }
  get doc() { return this.custom ? this.custom.doc : (ed.stage?.zones.get(ed.stage.name)?.archives.Map || null); }
  file(star = this.star) {
    if (this.custom) return this.custom.doc?.files.find((f: any) => f.path.toLowerCase() === this.custom!.path.toLowerCase()) || null;
    return this.doc?.files.find((f: any) => new RegExp(`(^|/)camera/startscenario${star}\\.canm$`, "i").test(f.path)) || null;
  }
  /** The flight of a star (or the active cutscene .canm), or null when it has none. */
  flightOf(star = this.star): any {
    const f = this.file(star); return f ? readKeys(f.data) : null;
  }
  get flight() { return this.#temp || this.flightOf(); }
  get keys(): any[] { return this.flight ? S.keyList(this.flight) : []; }
  /** The keyframe under the playhead. */
  get at(): any { const f = this.flight; if (!f || this.head > f.frames - 1) return null; const k = S.keyNear(f, this.head, 1) as any; return k ? { ...k, n: this.keys.findIndex((x) => x.key === k.key) } : null; }
  /** Converts a stored .canm pose into the 3D world-space view. */
  viewOfPose(p: Pose): View { return localToWorldView(p, this.custom?.matrix || null); }
  /** Converts a 3D world-space view into the .canm's coordinate space. */
  poseFromWorld(v: View): Pose { return worldToLocalPose(v, this.custom?.invMatrix || null); }
  /** Converts a 3D world-space point into the .canm's coordinate space. */
  worldToLocalPoint(pt: THREE.Vector3): THREE.Vector3 { return this.custom?.invMatrix ? pt.clone().applyMatrix4(this.custom.invMatrix) : pt.clone(); }
  /** Opens a cutscene .canm camera flight in the 3D keyframe editor. */
  openCutsceneFlight(spec: CustomFlight) {
    this.stop();
    const restoreTab = spec.restoreTab || this.custom?.restoreTab || { levelTab: ed.levelTab, cameraTab: ed.cameraTab };
    this.custom = { ...spec, restoreTab };
    this.#seen = "";
    this.#temp = null;
    ed.levelTab = "cameras";
    ed.cameraTab = "intro";
    ed.inspecting = null;
    ed.viewport?.select([]);
    ed.setWorkspace("level");
    if (this.open) this.refresh();
    this.bump();
  }
  // The model the flight is about moves with it: a boss that arrives, a star that is taken.
  #acting: any = null;
  #act() {
    const v = ed.viewport, a = (this.on && this.custom?.actor) || null; if (this.#acting && this.#acting !== a) { v?.act(this.#acting, null); this.#acting = null; }
    if (a && v?.act(a, this.custom!.path.split("/").pop()!.replace(/\.\w+$/, "").toLowerCase(), this.head)) this.#acting = a;
  }
  /** Another camera file takes the place of this one. */
  put(data: Uint8Array) {
    const doc = this.doc, was = this.file(), star = this.star; if (!doc) return; this.stop(); this.#temp = null; const path = was?.path || this.custom?.path || (ed.game.id === "smg2" ? `camera/StartScenario${star}.canm` : `camera/startscenario${star}.canm`);
    ed.edit("Another camera file", [doc], () => doc.setFile(path, data)); this.#data = data; this.head = 0; this.custom?.onChange?.(); this.show(true); this.draw(); this.bump();
  }
  /** Leaves cutscene .canm flight mode and optionally returns to Cutscenes. */
  finishCustom(goBack = true) {
    const c = this.custom; if (!c) return;
    this.stop();
    this.custom = null;
    this.#seen = "";
    this.#temp = null;
    c.onChange?.();
    if (goBack) {
      if (c.restoreTab) { ed.levelTab = c.restoreTab.levelTab; ed.cameraTab = c.restoreTab.cameraTab; }
      c.onDone?.();
    }
    this.bump();
  }
  /** How much of the picture the game covers at a frame: white from 0 to 1, and the height of each black bar. */
  cover(t = this.head): { white: number; bar: number } {
    if (this.custom) return { white: 0, bar: BAR };
    const x = Math.min(1, Math.max(0, (t - ((this.flight?.frames || 0) - CLOSING)) / SHUTS)), white = WHITE[ed.game?.id as "smg1" | "smg2"] || 90; return { white: Math.max(0, 1 - t / white), bar: BAR + (0.5 - BAR) * (x + x * x * (3 - 2 * x)) / 2 };
  }
  /** Playing shows the white and the bars of the game too. */
  get asGame() { return !this.custom && ed.settings.introAsGame !== false; }
  get last() { return Math.max(0, (this.flight?.frames || 1) - 1); }

  // ---- Changes ----------------------------------------------------------------------------------------
  change(label: string, fn: (f: any) => any, key?: string) {
    const now = this.flightOf(); if (!now || !this.doc) return; const f = S.copyFlight(now) as any, wait = !this.custom && S.waiting(f), pose = wait && [...wait.pose]; fn(f); if (wait) S.keepWaiting(f, wait, pose); this.write(label, f, key);
  }
  write(label: string, f: any, key?: string, star = this.star) {
    const doc = this.doc, was = this.file(star), stay = !this.there; if (!doc) return; const data = keysFile(f); this.#temp = null;
    const path = this.custom ? (was?.path || this.custom.path) : (was?.path || (ed.game.id === "smg2" ? `camera/StartScenario${star}.canm` : `camera/startscenario${star}.canm`));
    const editLabel = this.custom ? label.replace(/\ban intro\b/gi, "a camera flight").replace(/\bthe intro\b/gi, "the camera flight") : label;
    ed.edit(editLabel, [doc], () => doc.setFile(path, data), key); this.#data = data; this.custom?.onChange?.(); if (!stay && this.follow) this.show(); this.draw(); this.bump();
  }
  /** The 3D view as a keyframe (in the .canm's own coordinate space): what is in the middle of it is what the camera looks at. */
  viewPose(): Pose {
    const v = ed.viewport, p = v.pose() as View, look = p.target.clone().sub(p.eye).normalize(), hit = v.castRay(p.eye, look.clone()), now = this.flight && S.poseAt(this.flight, Math.min(this.head, this.last)), nowW = now ? this.viewOfPose(now) : null;
    const d = hit ? hit.point.distanceTo(p.eye) : nowW ? nowW.eye.distanceTo(nowW.target) : 3000;
    const same = nowW && p.eye.distanceTo(nowW.eye) < 1 && p.target.distanceTo(nowW.target) < 1;
    p.target = same ? nowW!.target.clone() : p.eye.clone().addScaledVector(look, Math.min(60000, Math.max(200, d)));
    return this.poseFromWorld(p);
  }
  setFromView() {
    if (this.playing) return; const pose = this.viewPose(); if (!this.flight) { this.create("view"); return; } const at = this.at;
    this.change(at ? "Set an intro keyframe" : "Add an intro keyframe", (f) => {
      if (at) S.setKey(f, at.t, pose, 1);
      else if (this.custom) { if (this.head > f.frames - 1) f.frames = this.head + 1; S.setKey(f, this.head, pose, 1); }
      else S.addView(f, this.head, pose, CLOSING);
    }); if (at) this.head = Math.round(at.t); this.draw(); this.bump();
  }
  setPose(key: any, pose: Pose, merge?: string) { this.change("Change an intro keyframe", (f) => { S.setKey(f, key.t, pose, 0); }, merge); }
  setWorldPose(key: any, worldPose: Pose, merge?: string) { this.setPose(key, this.poseFromWorld(viewOf(worldPose)), merge); }
  moveKey(key: any, t: number) { let to = key.t; const n = this.keys.findIndex((k) => k.key === key.key); this.change("Move an intro keyframe", (f) => { const k = (S.keyList(f) as any[])[n]; to = S.moveKey(f, k.shot, k.key, t); }); this.seek(to); }
  removeKey(at = this.at) { if (!at) return; let ok = true; this.change("Delete an intro keyframe", (f) => { const k = (S.keyList(f) as any[])[at.n]; ok = S.removeKey(f, k.shot, k.key); }); if (!ok) toast(this.custom ? "A camera flight needs at least one keyframe" : "An intro needs one keyframe", { description: this.custom ? undefined : "Delete the whole intro instead, in the panel on the left." }); this.seek(Math.min(this.head, this.last)); }
  setStyle(at: any, style: string) { this.change("How the camera passes a keyframe", (f) => { const k = (S.keyList(f) as any[])[at.n]; S.setStyle(f, k.shot, k.key, style); }); }
  cut() { let ok = false; this.change("Cut to a new shot", (f) => { ok = S.addCut(f, this.head); }); if (ok) this.seek(this.head); else toast("There is a cut here already"); }
  moveCut(shot: number, t: number) { let to = t; this.change("Move a cut", (f) => { to = S.moveCut(f, shot, t); }); this.seek(to); }
  join(shot: number) { this.change("Join two shots", (f) => { S.removeCut(f, shot); }); }
  removeShot(shot: number) { this.change("Delete a shot", (f) => { S.removeShot(f, shot); }); this.seek(Math.min(this.head, this.last)); }
  setLength(frames: number, stretch: boolean, key?: string) { this.change("Length of the intro", (f) => { S.setLength(f, frames, stretch); }, key); this.seek(Math.min(this.head, this.last)); }
  /** The camera stands still at its last view while the game closes the picture. */
  waitAtEnd() { if (this.custom) return; this.change("Wait at the end of the intro", (f) => { S.wait(f, CLOSING); }); }
  get coversMoving() { return !this.custom && !!this.flight && S.movesAtEnd(this.flight, CLOSING - 8); }
  remove() { if (this.custom) return; const doc = this.doc, f = this.file(); if (!doc || !f) return; this.stop(); ed.edit("Delete the intro", [doc], () => doc.removeFile(f.path)); this.head = 0; this.draw(); this.bump(); }
  /** Makes an intro for the star shown. */
  create(how: "view" | "start" | "copy", from?: number) {
    if (!this.doc) return; let f: any = null; const label = this.custom ? "Make a camera flight" : "Make an intro";
    if (how === "copy" && !this.custom) f = S.copyFlight(this.flightOf(from));
    else if (how === "start" && !this.custom) { const poses = this.#landing(); if (!poses) { toast.error("This star has no start point"); return; } f = S.newFlight(poses, 480); S.wait(f, CLOSING); }
    else { const p = this.viewPose(); f = S.newFlight([p], this.custom ? 180 : 480); }
    this.head = 0; this.write(label, f); if (how !== "view") this.play(); else toast(this.custom ? "The camera flight starts here" : "The intro starts here", { description: "Move the playhead, fly somewhere else and press K." });
  }
  // Down from the sky to behind Mario, without going through a planet on the way.
  #landing(): Pose[] | null {
    const v = ed.viewport, list = [...v.entries.values()].filter((e: any) => e.kind === "start") as any[], s = list.find((e) => e.on && !e.inst.chain.length && !e.row.MarioNo) || list.find((e) => e.on) || list[0]; if (!s) return null;
    const p = new THREE.Vector3().setFromMatrixPosition(s.world), up = new THREE.Vector3(0, 1, 0).transformDirection(s.pose), back = new THREE.Vector3(0, 0, -1).transformDirection(s.pose), side = new THREE.Vector3().crossVectors(up, back), aim = p.clone().addScaledVector(up, 200);
    const at = (u: number, b: number, r: number) => p.clone().addScaledVector(up, u).addScaledVector(back, b).addScaledVector(side, r), end = at(700, 1500, 0), free = (from: THREE.Vector3, to: THREE.Vector3) => { const h = v.castRay(from, to.clone().sub(from).normalize()); return !h || h.point.distanceTo(from) > from.distanceTo(to) - 50; };
    let mid = at(3200, 3600, 1500), far = at(9000, 8000, 6000); for (const r of [6000, -6000, 0, 12000]) { const m = at(3200, 3600, r / 4), f = at(9000, 8000, r); if (free(m, end) && free(f, m)) { mid = m; far = f; break; } }
    return ([[far, aim], [mid, aim], [end, aim]] as const).map(([eye, target]) => { const look = target.clone().sub(eye).normalize(); return poseOf({ eye: eye.clone(), target: target.clone(), up: rolledUp(look, up, 0) as THREE.Vector3, fov: 45 }); });
  }

  // ---- Playhead -------------------------------------------------------------------------------------------
  seek(t: number, move = true) { this.head = Math.max(0, Math.round(t)); if (this.playing) this.#from = null; if (move) this.show(); this.draw(); this.bump(); }
  step(dir: 1 | -1) { const k = this.keys, to = dir < 0 ? k.filter((x) => x.t < this.head - 1).at(-1) : k.find((x) => x.t > this.head + 1); if (to) { this.stop(); this.seek(to.t); } }
  #from: { t: number; clock: number } | null = null;
  play() {
    if (!this.flight || !this.on) return; if (this.head >= this.last) this.head = 0; this.playing = true; this.#from = null; ed.viewport.select([]); ed.viewport.setClean(true);
    const tick = (now: number) => { if (!this.playing) return; this.#from ??= { t: this.head, clock: now }; const t = this.#from.t + (now - this.#from.clock) * 0.06; if (t >= this.last) { this.head = this.last; this.stop(); return; } this.head = Math.floor(t); this.show(true); this.bump(); this.#raf = requestAnimationFrame(tick); };
    this.#raf = requestAnimationFrame(tick); this.bump();
  }
  stop() { if (!this.playing) return; cancelAnimationFrame(this.#raf); this.playing = false; ed.viewport?.setClean(false); this.draw(); this.bump(); }
  toggle() { if (this.playing) this.stop(); else this.play(); }

  // ---- The 3D view -----------------------------------------------------------------------------------------------
  poseHere(): Pose | null { return this.flight ? S.poseAt(this.flight, Math.min(this.head, this.last)) : null; }
  /** World-space pose at the playhead, for Inspector fields. */
  worldPoseHere(): Pose | null { const p = this.poseHere(); return p ? (this.custom?.matrix ? poseOf(this.viewOfPose(p)) : p) : null; }
  /** Puts the 3D view on the intro's camera at the playhead. */
  show(always = false) { const v = ed.viewport, p = this.poseHere(); if (!v || !p || !this.on) return; const c = this.viewOfPose(p); v.setPictureFov(c.fov); if (always || this.follow) v.fly.put(c.eye, c.target, c.up); }
  /** Is the 3D view where the intro's camera is? */
  get there() { const v = ed.viewport, p = this.poseHere(); if (!v || !p) return false; const c = this.viewOfPose(p), q = new THREE.Vector3(0, 0, -1).applyQuaternion(v.camera.quaternion); return v.camera.position.distanceTo(c.eye) < 2 && q.angleTo(c.target.clone().sub(c.eye)) < 0.004; }
  draw() {
    const v = ed.viewport, f = this.flight; if (!v || !this.on) return; if (!f || this.playing) { if (!f) v.rig.clear(); return; }
    const at = this.at, keys = S.keyList(f) as any[], handles: any[] = keys.map((k) => { const c = this.viewOfPose(k.key.pose); return { id: `k${k.n}`, at: c.eye, look: c.target, up: c.up, color: new THREE.Color(SHOT_COLORS[k.shot % SHOT_COLORS.length]).getHex(), size: 0.02, turns: true }; });
    const lines: any[] = f.shots.map((_: any, i: number) => ({ points: (S.trail(f, i, 3) as Pose[]).map((p) => this.viewOfPose(p).eye), color: SHOT_COLORS[i % SHOT_COLORS.length] }));
    if (at) { const c = this.viewOfPose(at.key.pose); handles.push({ id: `a${at.n}`, at: c.target, color: 0xffffff, size: 0.016 }); lines.push({ points: [c.eye, c.target], color: "#ffffff" }); }
    v.rig.set({ handles, lines, active: v.rig.active, on: { select: (id: string) => this.#picked(id), drag: (id: string, p: THREE.Vector3, turn: THREE.Quaternion | null) => this.#pull(id, p, turn), drop: () => { const t = this.#temp; if (t) this.write("Move an intro camera", t); } } });
  }
  // Choosing a camera moves the playhead there, and leaves the view where it is.
  #picked(id: string) { const k = this.keys[Number(id.slice(1))]; if (!k) return; if (ed.selection.length || ed.inspecting) { ed.inspecting = null; ed.viewport.selection.clear(); ed.selection = []; ed.notify(); } if (id[0] === "k" && this.head !== k.t) { this.head = Math.round(k.t); this.draw(); } this.bump(); }
  #pull(id: string, p: THREE.Vector3, turn: THREE.Quaternion | null) {
    const base = this.flightOf(), k = (S.keyList(base) as any[])[Number(id.slice(1))]; if (!k) return; const f = S.copyFlight(base) as any, c = this.viewOfPose(k.key.pose);
    if (id[0] === "a") c.target = p; else if (turn && ed.mode === "rotate") { c.target = c.eye.clone().add(c.target.clone().sub(c.eye).applyQuaternion(turn)); c.up.applyQuaternion(turn); } else c.eye = p;
    const pose = this.poseFromWorld(c); if (id[0] === "a" || !(turn && ed.mode === "rotate")) pose[6] = k.key.pose[6]; S.setKey(f, k.t, pose, 0); this.#temp = f; this.draw(); this.bump();
  }
  /** Called when the panel opens or closes, and after every change of the mod, of the star or of the galaxy. */
  refresh() {
    if (!this.on || !ed.viewport) return; const f = this.file(), seen = this.custom ? `custom|${this.custom.doc?.path}|${this.custom.path}` : `${ed.stage.name}|${this.star}`; if (this.playing && seen !== this.#seen) this.stop();
    if (seen !== this.#seen) {
      this.#seen = seen;
      const fl = this.flightOf();
      this.head = this.custom?.initialFrame ? Math.max(0, Math.min(this.custom.initialFrame, Math.max(0, (fl?.frames || 1) - 1))) : 0;
      this.#temp = null;
      this.show(!!this.custom);
    }
    else if (this.#data !== f?.data && !this.playing) { this.#temp = null; this.custom?.onChange?.(); if (this.near) this.show(); } // undone or redone
    this.#data = f?.data; this.draw(); this.bump();
  }
  #data: any = null;
  /** Was the 3D view at the intro's camera in the last picture drawn? */
  near = false;
  enter() { this.open = true; this.#seen = ""; ed.viewport?.setQuiet(true); this.refresh(); }
  leave() {
    this.stop(); this.open = false;
    const c = this.custom;
    if (c) { this.custom = null; c.onChange?.(); }
    const v = ed.viewport; if (v) { v.setQuiet(false); v.setPictureFov(null, ed.settings.fov || 50); v.rig.clear(); } this.bump();
  }
}
export const intro = new Intro();
Object.assign(globalThis, { intro });
export function useIntro() { React.useSyncExternalStore(intro.subscribe, () => intro.version); React.useSyncExternalStore(ed.subscribe, () => ed.version); return intro; }
/** Only whether the intro is open and there is one: the big views need not be drawn again for every frame of it. */
export function useIntroOpen() { React.useSyncExternalStore(ed.subscribe, () => ed.version); return React.useSyncExternalStore(intro.subscribe, () => (intro.on ? (intro.flight ? 2 : 1) : 0)); }
