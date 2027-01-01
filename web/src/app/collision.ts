// The collision tools of the 3D view: choosing and moving triangles, painting what they do, and
// drawing new shapes. They touch one object at a time: in these games the collision belongs to the
// model, and is shared by every object with that model. Shapes can also become objects of their own.
// The same tools work in the window of the Models section, on a model by itself: that is the stage.
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import { toast } from "sonner";
import { changeTitle, surfaceInfo, surfaceKey, codesOf, codesOfType, setShownBy, shownBy, typesOf, SURFACE } from "../../js/editor/collision-colors.js";
import { COLLISION_SHAPES, buildCollisionShape, appendTriangles, deleteTriangles, flipTriangles, isNothing } from "../../js/editor/collision-shapes.js";
import { materialsUnder } from "../../js/editor/collision-materials.js";
import { editCollision } from "../../js/core/edit-collision.js";
import { dialogs } from "./dialogs-store";
import { ed, type Entry } from "./editor";
import { newEditKey } from "./fields";

export type Brush = "single" | "radius" | "fill" | "plane" | "material";
export type Shape = "triangle" | "rectangle" | "wall" | "box" | "cylinder" | "sphere" | "polygon";
export type Codes = Partial<Record<"Floor_code" | "Wall_code" | "Sound_code" | "Camera_through" | "camera_id", number>>;
/** Triangles of one model, as they are at one of its places in the galaxy. */
export interface Group { asset: any; entry: any; matrix: THREE.Matrix4; tris: number[]; verts?: Float32Array }
type Pick = { asset: any; entry: any; matrix: THREE.Matrix4; tri: number; point: THREE.Vector3; normal: THREE.Vector3; face: THREE.Vector3 };
const NONE = { mode: "none", floor: -1, wall: -1, sound: -1, camera: -1 };
const HURTS = new Set([1, 4, 10, 15, 18, 24, 25, 29, 31, 39, 41]), SLIPS = new Set([2, 5, 9, 19, 33]), BOUNCES = new Set([6, 7, 8, 11, 12, 34]);
const TESTS: Record<string, (row: any, hl: typeof NONE) => boolean> = {
  hurts: (r) => !r.Wall_code && HURTS.has(r.Floor_code), slips: (r) => !r.Wall_code && SLIPS.has(r.Floor_code), bounces: (r) => !r.Wall_code && BOUNCES.has(r.Floor_code), walls: (r) => r.Wall_code > 0, camera: (r) => r.Camera_through > 0,
  custom: (r, h) => (h.floor < 0 || r.Floor_code === h.floor) && (h.wall < 0 || r.Wall_code === h.wall) && (h.sound < 0 || r.Sound_code === h.sound) && (h.camera < 0 || r.Camera_through === h.camera),
};
const centreOf = (v: Float32Array, t: number, out: THREE.Vector3) => out.set((v[t * 9] + v[t * 9 + 3] + v[t * 9 + 6]) / 3, (v[t * 9 + 1] + v[t * 9 + 4] + v[t * 9 + 7]) / 3, (v[t * 9 + 2] + v[t * 9 + 5] + v[t * 9 + 8]) / 3);
const normalOf = (v: Float32Array, t: number, out: THREE.Vector3) => { const i = t * 9, ax = v[i + 3] - v[i], ay = v[i + 4] - v[i + 1], az = v[i + 5] - v[i + 2], bx = v[i + 6] - v[i], by = v[i + 7] - v[i + 1], bz = v[i + 8] - v[i + 2]; return out.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).normalize(); };
const cut = (v: Float32Array, t: number, m: THREE.Matrix4 | null) => [0, 1, 2].map((k) => { const p = new THREE.Vector3(v[t * 9 + k * 3], v[t * 9 + k * 3 + 1], v[t * 9 + k * 3 + 2]); return (m ? p.applyMatrix4(m) : p).toArray(); });

/** How the step of a change is called. */
export const materialsLabel = (list: { mat: any }[], type: string | Partial<Codes>) => `${changeTitle(type)} on ${list.length === 1 ? list[0].mat.name : `${list.length} materials`}`;

/** A model by itself, in a window of its own, in the place of the galaxy. */
export interface Stage {
  view: any; /** Before a change: true to go on, or false when the question was closed. The model can be another one afterwards: a copy. */ mine: () => Promise<boolean>; /** Reads again what changed in the files. */ update: () => Promise<void>;
  /** The first collision of a model that has none. */ first: (tris: number[][][], codes: Codes) => Promise<void>;
}
class Collision {
  stage: Stage | null = null; #kept: { radius: number; height: number } | null = null;
  version = 0; #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  changed() { this.version++; for (const fn of [...this.#listeners]) fn(); }

  tool: "select" | "paint" | "draw" | null = null;
  /** other: the wall code of a ground type, or the ground code of a wall type. null: left as it is. */
  paint: { type: string; other: number | null; sound: number | null; camera: number | null; /** the number of a camera */ number: number | null; /** the footsteps in hand, when only they are painted */ step: number; brush: Brush; radius: number } = { type: "F0", other: 0, sound: null, camera: null, number: null, step: 2, brush: "single", radius: 500 };
  shape: { kind: Shape; height: number; segments: number } = { kind: "box", height: 500, segments: 16 };
  draft: THREE.Vector3[] = [];
  picked: Group[] = [];
  highlight = { ...NONE };
  #up = new THREE.Vector3(0, 1, 0); #before = "models"; #jobs: Promise<any> = Promise.resolve(); #after = new Map<string, number[]>();

  /** What the colours, the lists and the brush are about: what a surface does, or how steps sound on it. */
  get by(): "surface" | "steps" { return shownBy() as any; }
  setBy(v: "surface" | "steps") { if (v === this.by) return; setShownBy(v); this.kcl?.hidden.clear(); this.applyFilter(); }
  /** The type the brush paints. */
  get hand() { return this.by === "steps" ? `S${this.paint.step}` : this.paint.type; }
  hold(type: string) { this.setPaint(type[0] === "S" ? { step: Number(type.slice(1)) } : { type }); }

  get view() { return this.stage ? this.stage.view : ed.viewport; }
  get mode(): string { return this.stage ? this.stage.view.mode : ed.mode; }
  setMode(mode: "translate" | "rotate" | "scale") { if (this.stage) { this.stage.view.setMode(mode); this.changed(); } else ed.setMode(mode); }
  /** Lets the collision be seen: the tools work on it. */
  #seen() { if (this.stage) { if (this.stage.view.view === "models") this.stage.view.setView("both"); } else if (ed.view === "models") ed.setView("both"); }
  /** Works on a model by itself until it is left again. */
  enter(stage: Stage) { if (this.stage) this.leave(this.stage); else if (this.tool) this.stop(); const { paint, shape } = this, size = stage.view.size; this.#kept = { radius: paint.radius, height: shape.height }; this.stage = stage; this.tool = null; this.picked = []; this.draft = []; this.highlight = { ...NONE }; paint.radius = Math.max(5, Math.round(size * 0.15)); shape.height = Math.max(5, Math.round(size * 0.4)); this.changed(); }
  leave(stage: Stage) { if (this.stage !== stage) return; this.stop(); this.stage = null; this.tool = null; this.picked = []; this.draft = []; this.highlight = { ...NONE }; if (this.#kept) { this.paint.radius = this.#kept.radius; this.shape.height = this.#kept.height; } this.#kept = null; setShownBy("surface"); this.changed(); }
  get kcl() { return this.view?.kcl; }
  /** The object whose collision is open. */
  get entry(): Entry | null { return this.kcl?.only ? this.view.entries.get(this.kcl.only) || null : null; }
  get count() { return this.picked.reduce((n, g) => n + g.tris.length, 0); }
  /** Codes the brush gives. */
  get codes(): Codes {
    if (this.tool === "paint" && this.by === "steps") return { Sound_code: this.paint.step };
    const p = this.paint, s = surfaceInfo(p.type), out: Codes = { [s.part]: s.value } as Codes; if (p.other !== null) out[s.part === "Floor_code" ? "Wall_code" : "Floor_code"] = s.part === "Floor_code" ? p.other : p.other;
    if (p.sound !== null) out.Sound_code = p.sound; if (p.camera !== null) out.Camera_through = p.camera; if (p.number !== null) out.camera_id = p.number; return out;
  }
  setPaint(patch: Partial<Collision["paint"]>) { if (patch.type && patch.type[0] !== this.paint.type[0]) patch = { other: 0, ...patch }; Object.assign(this.paint, patch); this.changed(); }
  setShape(patch: Partial<Collision["shape"]>) { Object.assign(this.shape, patch); if (patch.kind) this.draft = []; this.#showDraft(); this.changed(); }
  /** The models with collision of the object: { asset, list of its places }. */
  models(): { asset: any; list: any[] }[] { const out = new Map<string, { asset: any; list: any[] }>(); if (this.entry) for (const x of this.kcl.shown()) if (this.kcl.geometry(x.asset)) { const m = out.get(x.asset.name); if (m) m.list.push([x.entry, x.matrix]); else out.set(x.asset.name, { asset: x.asset, list: [[x.entry, x.matrix]] }); } return [...out.values()]; }

  /** The 3D view was made again: another section was open. */
  attached() { if (this.stage) return; this.tool = null; this.picked = []; this.draft = []; }
  detached() { if (this.stage) return; if (this.kcl?.only && this.#before === "models" && ed.view === "both") ed.view = "models"; this.tool = null; this.picked = []; this.draft = []; this.changed(); }
  /** Opens the collision of one object; one that has none can be given some. */
  async open(e: Entry, paint = false) {
    const [name, frame] = this.view.modelName(e).split("|"), list = await ed.library.get(name, Number(frame) || 0), has = list.some((x: any) => { const k = ed.library.collision(x); return k && !isNothing(k); });
    if (!has) { void dialogs.open("objectCollision", { entry: e }); return; }
    if (!this.kcl.only) this.#before = ed.view; this.kcl.only = e.key; this.view.focus([e]); if (ed.view === "models") ed.setView("both"); if (paint) this.startPaint(); else this.select(); this.kcl.layer(); ed.notify();
  }
  // ---- Tools ---------------------------------------------------------------------------------------
  /** Ends the tools and closes the object: it is selected again. */
  stop() {
    if (this.stage) { const v = this.view; this.tool = null; this.draft = []; this.#showDraft(); this.#choose([]); v.setTool(null); this.changed(); return; }
    if (!this.tool) return; const e = this.entry, v = this.view; this.tool = null; this.draft = []; this.#showDraft(); this.#choose([]); if (this.kcl) { this.kcl.only = null; this.kcl.outline(null); this.highlight = { ...NONE }; setShownBy("surface"); this.setAll(true); } v?.setTool(null);
    if (this.#before === "models" && ed.view === "both") ed.setView("models"); this.#before = ed.view; if (e) v.select([e.key]); this.changed(); ed.notify();
  }
  select() {
    const v = this.view; if (!v) return; this.tool = "select"; this.draft = []; this.#showDraft(); this.#seen(); v.select([]);
    v.setTool({ type: "geometry", quiet: true,
      hover: (ev: any) => { this.kcl.outline(ev && this.kcl.pick(ev)); },
      move: (ev: any, d: any) => { if (d.moved && (ev.shiftKey || d.box)) { d.box = true; this.kcl.outline(null); } },
      up: (ev: any, d: any) => {
        if (d.box) { this.#box(d, ev); return; } if (d.moved) return; const hit = this.kcl.pick(ev);
        if (!hit) { if (!ev.shiftKey && !ev.ctrlKey) this.#choose([]); return; }
        this.pick([{ asset: hit.asset, entry: hit.entry, matrix: hit.matrix, tris: [hit.tri] }], ev.ctrlKey || ev.metaKey || ev.shiftKey ? "toggle" : "replace");
      },
      menu: (ev: any) => { const hit = this.kcl.pick(ev); if (hit && !this.picked.some((g) => g.asset === hit.asset && g.tris.includes(hit.tri))) this.pick([{ asset: hit.asset, entry: hit.entry, matrix: hit.matrix, tris: [hit.tri] }]); v.emit("context", { x: ev.clientX, y: ev.clientY, spot: null }); },
    });
    this.changed();
  }
  startPaint() {
    const v = this.view; if (!v) return; this.tool = "paint"; this.draft = []; this.#showDraft(); this.#choose([]); this.#seen(); v.select([]);
    let stroke: Map<any, Set<number>> | null = null;
    const at = (ev: any) => { const hit = this.kcl.pick(ev); if (!hit || !stroke) return; const color = surfaceInfo(this.hand).color; if (["fill", "plane", "material"].includes(this.paint.brush) && stroke.get(hit.asset)?.has(hit.tri)) return; for (const [asset, tris] of this.#under(hit)) { let have = stroke.get(asset); if (!have) stroke.set(asset, have = new Set()); const fresh = tris.filter((t) => !have!.has(t)); for (const t of fresh) have.add(t); this.kcl.tint(asset, fresh, color); } };
    v.setTool({ type: "paint", cursor: "crosshair", quiet: true,
      hover: (ev: any) => { const hit = ev && this.kcl.pick(ev); this.kcl.outline(hit, hit && this.paint.brush === "radius" ? this.#under(hit).get(hit.asset) : undefined); },
      down: (ev: any) => { stroke = new Map(); this.kcl.outline(null); at(ev); }, move: at,
      up: () => { const done = stroke; stroke = null; if (done?.size) void this.setCodes([...done].map(([asset, tris]) => ({ asset, tris: [...tris] })), this.codes, this.by === "steps" ? `Paint the footsteps ${surfaceInfo(this.hand).title}` : `Paint ${surfaceInfo(this.hand).title}`); },
      alt: (ev: any) => { const hit = this.kcl.pick(ev); if (hit) this.take(hit); },
    });
    this.changed();
  }
  /** The brush takes what a surface does. */
  take(hit: Pick) { const row = this.rowOf(hit.asset, hit.tri), type = this.by === "steps" ? `S${row.Sound_code || 0}` : surfaceKey(row); if (type[0] === "S") this.hold(type); else this.setPaint({ type, other: type[0] === "F" ? row.Wall_code || 0 : row.Floor_code || 0, sound: row.Sound_code || 0, camera: row.Camera_through || 0 }); toast(`The brush paints ${type[0] === "S" ? "the footsteps " : ""}${surfaceInfo(type).title}`, { id: "take", duration: 1500 }); }
  /** Draws a shape: into the object that is open, or, with none open, an invisible object of its own. */
  draw(kind: Shape = this.shape.kind, type?: string) {
    const v = this.view; if (!v) return; if (!this.kcl.only) this.#before = ed.view; this.shape.kind = kind; if (type) this.setPaint(type[0] === "S" ? { sound: Number(type.slice(1)) } : { type }); this.tool = "draw"; this.draft = []; this.#choose([]); if (this.kcl.only) this.#seen(); v.select([]);
    v.setTool({ type: "draw", cursor: "crosshair", quiet: true, hover: (ev: any) => this.#showDraft(ev && this.#spot(ev)), menu: () => { if (this.draft.length) { this.draft.pop(); this.#showDraft(); this.changed(); } else this.leaveDraw(); },
      up: (ev: any, d: any) => {
        if (d.moved) return; const p = this.#spot(ev), first = this.draft[0]; if (!p) return; const last = this.draft.at(-1); if (last && last.distanceTo(p) < 1) return;
        if (this.shape.kind === "polygon" && this.draft.length > 2 && this.#near(first, ev)) { void this.finish(); return; }
        this.draft.push(p); this.#showDraft(); this.changed(); if (this.draft.length >= (COLLISION_SHAPES as any)[this.shape.kind].points) void this.finish();
      },
    });
    this.changed();
  }
  /** Escape: steps back, then ends the tool. False when there is nothing to stop. */
  escape() { if (!this.tool || (this.stage && this.tool === "select" && !this.picked.length)) return false; if (this.tool === "draw" && this.draft.length) { this.draft = []; this.#showDraft(); this.changed(); } else if (this.tool === "draw") this.leaveDraw(); else if (this.tool === "paint") this.select(); else if (this.picked.length) this.#choose([]); else this.stop(); return true; }
  /** Back to the triangles of the object, or, with none open, to the objects. */
  leaveDraw() { if (this.kcl?.only) this.select(); else this.stop(); }
  #near(p: THREE.Vector3, ev: any) { const v = this.view, r = v.canvas.getBoundingClientRect(), q = p.clone().project(v.camera); return Math.hypot(r.left + (q.x + 1) / 2 * r.width - ev.clientX, r.top + (1 - q.y) / 2 * r.height - ev.clientY) < 12; }

  // ---- Drawing shapes ----------------------------------------------------------------------------------
  // The first corner lies on what is under the pointer; the others too, or level with the first over empty space.
  #spot(ev: any): THREE.Vector3 | null {
    const v = this.view, hit = this.kcl.pick(ev) || v.pick(ev, { solid: true });
    if (!this.draft.length) { if (!hit) { const s = v.spotAt(ev); this.#up.copy(s.normal); return s.point; } this.#up.copy(hit.normal); return hit.point.clone(); }
    if (hit) return hit.point.clone(); return v.ray(ev).intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(this.#up, this.draft[0]), new THREE.Vector3());
  }
  // Shapes stand on the surface first clicked: "up" is away from it.
  #triangles(points: THREE.Vector3[]): number[][][] {
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.#up), back = turn.clone().invert(), o = points[0], flat = (p: THREE.Vector3) => p.clone().sub(o).applyQuaternion(back).toArray();
    return buildCollisionShape(this.shape.kind, points.map(flat) as any, { height: this.shape.height, segments: this.shape.segments, eye: flat(this.view.camera.position) as any }).map((t: any) => t.map((p: any) => new THREE.Vector3(...(p as [number, number, number])).applyQuaternion(turn).add(o).toArray()));
  }
  #showDraft(next: THREE.Vector3 | null = null) {
    const k = this.kcl; if (!k) return; if (this.tool !== "draw") { k.draft([]); return; } const points = next ? [...this.draft, next] : this.draft; let tris: any[] = []; const all = (COLLISION_SHAPES as any)[this.shape.kind].points;
    if (points.length >= Math.min(3, all)) try { tris = this.#triangles(points); } catch { /* not a shape yet */ } else if (points.length === 2) tris = [[points[0].toArray(), points[1].toArray(), points[1].toArray()]];
    k.draft(points, tris);
  }
  async finish() {
    const points = this.draft, target = this.kcl.only ? [...this.kcl.shown()][0] : null; if (points.length < 2) return; let tris: number[][][];
    try { tris = this.#triangles(points); } catch (e) { ed.fail("This shape cannot be made", e); this.draft = []; this.#showDraft(); this.changed(); return; }
    this.draft = []; this.#showDraft(); this.changed(); const name = (COLLISION_SHAPES as any)[this.shape.kind].label.toLowerCase();
    if (!target) { if (this.stage) { await this.#queue(() => this.stage!.first(tris, this.codes)); this.select(); return; } if (this.kcl.only) { this.select(); return; } const { addSolid } = await import("./solids"), row = await addSolid(tris, this.codes); this.stop(); if (row) ed.select([row]); return; }
    const back = target.matrix.clone().invert(), local = tris.map((t) => t.map((p) => new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(back).toArray())), mirrored = target.matrix.determinant() < 0; if (mirrored) for (const t of local) [t[1], t[2]] = [t[2], t[1]];
    await this.#reshape([{ asset: target.asset, entry: target.entry, matrix: target.matrix, tris: [] }], `Add a ${name} to the collision`, (k, _t, row) => { const flag = row({ ...this.codes }), made: any = appendTriangles(k, local, flag); made.tris = local.map((_, i) => k.count + i); return made; });
    this.select();
  }

  // ---- What the brush touches ------------------------------------------------------------------------------
  #under(hit: Pick): Map<any, number[]> {
    const { brush, radius } = this.paint, out = new Map<any, number[]>(), k = ed.library.collision(hit.asset), v = k.verts, a = new THREE.Vector3(); out.set(hit.asset, [hit.tri]); if (brush === "single") return out;
    if (brush === "radius") {
      const sphere = new THREE.Sphere(), hidden = this.kcl.hidden;
      for (const x of this.kcl.shown()) {
        const g = this.kcl.geometry(x.asset); if (!g) continue; sphere.copy(g.boundingSphere).applyMatrix4(x.matrix); if (sphere.center.distanceTo(hit.point) > sphere.radius + radius) continue;
        const kc = ed.library.collision(x.asset), type = typesOf(x.asset), found = new Set(out.get(x.asset)); for (let t = 0; t < kc.count; t++) if ((!kc.valid || kc.valid[t]) && centreOf(kc.verts, t, a).applyMatrix4(x.matrix).distanceToSquared(hit.point) <= radius * radius && !(hidden.size && hidden.has(type(kc.flags[t])))) found.add(t);
        if (found.size) out.set(x.asset, [...found]);
      }
      return out;
    }
    if (brush === "material") { const m = this.materials(hit.asset), of = m.of[hit.tri], l = m.list.find((x: any) => x.index === of); out.set(hit.asset, l ? l.tris : [...m.of.keys()].filter((t) => m.of[t] < 0)); return out; }
    const near = this.#neighbours(hit.asset, v, k.count), type = typesOf(hit.asset), kind = type(k.flags[hit.tri]), n0 = normalOf(v, hit.tri, new THREE.Vector3()), ok = brush === "fill" ? (t: number) => type(k.flags[t]) === kind : (t: number) => Math.abs(normalOf(v, t, a).dot(n0)) > 0.985, seen = new Set([hit.tri]), queue = [hit.tri];
    while (queue.length) for (const n of near[queue.pop()!]) if (!seen.has(n) && ok(n)) { seen.add(n); queue.push(n); }
    out.set(hit.asset, [...seen]); return out;
  }
  #neighbours(asset: any, v: Float32Array, count: number): number[][] {
    if (asset.kclNear?.verts === v) return asset.kclNear.list; const by = new Map<string, number[]>(), list: number[][] = Array.from({ length: count }, () => []);
    for (let i = 0; i < count * 3; i++) { const key = `${Math.round(v[i * 3])},${Math.round(v[i * 3 + 1])},${Math.round(v[i * 3 + 2])}`, l = by.get(key); if (l) l.push(Math.floor(i / 3)); else by.set(key, [Math.floor(i / 3)]); }
    for (const l of by.values()) for (const x of l) for (const y of l) if (x !== y) list[x].push(y); asset.kclNear = { verts: v, list }; return list;
  }
  /** What lies on each material of the model: { list: [{ index, mat, tris }], of: the material of each triangle }. */
  materials(asset: any) { return materialsUnder(asset, ed.library.collision(asset)); }
  /** Everything on one or more materials gets one surface, the same footsteps, or the same codes. */
  setMaterials(list: { asset: any; mat: any; tris: number[] }[], type: string | Partial<Codes>) {
    const by = new Map<any, Set<number>>(); for (const m of list) { let s = by.get(m.asset); if (!s) by.set(m.asset, s = new Set()); for (const t of m.tris) s.add(t); }
    return this.setCodes([...by].map(([asset, tris]) => ({ asset, tris: [...tris] })), codesOfType(type), materialsLabel(list, type));
  }
  setMaterial(asset: any, m: { mat: any; tris: number[] }, type: string) { return this.setMaterials([{ ...m, asset }], type); }
  rowOf(asset: any, tri: number): any { const k = ed.library.collision(asset); return codesOf(asset)?.rows[k.flags[tri]] || { Floor_code: 0, Wall_code: 0, Sound_code: 0, Camera_through: 0 }; }

  // ---- The selection ------------------------------------------------------------------------------------------
  pick(groups: Group[], how: "replace" | "add" | "toggle" = "replace", focus = false) {
    if (this.tool !== "select") this.select(); if (how === "replace") { this.#choose(groups); if (focus) this.focus(); return; }
    const all = this.picked.map((g) => ({ ...g, tris: [...g.tris] }));
    for (const g of groups) { const have = all.find((x) => x.asset === g.asset); if (!have) { all.push({ ...g }); continue; } const set = new Set(have.tris), off = how === "toggle" && g.tris.every((t) => set.has(t)); for (const t of g.tris) if (off) set.delete(t); else set.add(t); have.tris = [...set]; }
    this.#choose(all.filter((g) => g.tris.length)); if (focus) this.focus();
  }
  clear() { this.#choose([]); }
  /** Adds what one of the wide brushes would reach from the triangles selected. */
  grow(brush: "fill" | "plane" | "material") { const was = this.paint.brush, more: Group[] = []; this.paint.brush = brush; for (const g of this.picked) { const seen = new Set<number>(); for (const t of g.tris) if (!seen.has(t)) for (const x of this.#under({ asset: g.asset, tri: t } as Pick).get(g.asset)!) seen.add(x); more.push({ ...g, tris: [...seen] }); } this.paint.brush = was; this.pick(more, "add"); }
  #choose(groups: Group[]) {
    if (!groups.length && !this.picked.length) return; for (const g of groups) g.verts = ed.library.collision(g.asset)?.verts; this.picked = groups; this.kcl?.choose(groups); this.#hold(); this.changed();
  }
  #centre() { const c = new THREE.Vector3(), a = new THREE.Vector3(); let n = 0; for (const g of this.picked) for (const t of g.tris) { c.add(centreOf(g.verts!, t, a).applyMatrix4(g.matrix)); n++; } return c.multiplyScalar(1 / Math.max(1, n)); }
  #hold() {
    const v = this.view; if (!v) return; if (!this.picked.length) { if (v.hold) v.setHold(null); return; }
    v.setHold({ at: this.#centre(), move: (by: THREE.Matrix4) => this.kcl.choose(this.picked, by), end: (by: THREE.Matrix4) => { if (by.equals(new THREE.Matrix4())) { this.kcl.choose(this.picked); return; } void this.transform(by, { translate: "Move", rotate: "Turn", scale: "Scale" }[ed.mode] || "Move"); } });
  }
  focus() { const box = new THREE.Box3(); for (const g of this.picked) for (const t of g.tris) for (const p of cut(g.verts!, t, g.matrix)) box.expandByPoint(new THREE.Vector3(...(p as [number, number, number]))); if (!box.isEmpty()) this.view.focusBox(box); }
  // Everything whose middle is inside the box and faces the camera, on the first of each model's places it is found at.
  #box(d: any, ev: any) {
    const v = this.view, r = v.canvas.getBoundingClientRect(), x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY), found = new Map<any, Group>(), p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), hidden = this.kcl.hidden;
    for (const x of this.kcl.shown()) {
      if (found.has(x.asset) || !this.kcl.geometry(x.asset)) continue; const k = ed.library.collision(x.asset), type = typesOf(x.asset), tris: number[] = []; nm.getNormalMatrix(x.matrix);
      for (let t = 0; t < k.count; t++) { if (k.valid && !k.valid[t]) continue; if (hidden.size && hidden.has(type(k.flags[t]))) continue; centreOf(k.verts, t, p).applyMatrix4(x.matrix); if (normalOf(k.verts, t, n).applyMatrix3(nm).dot(v.camera.position.clone().sub(p)) <= 0) continue; p.project(v.camera); if (p.z > 1 || p.z < -1) continue; const X = r.left + (p.x + 1) / 2 * r.width, Y = r.top + (1 - p.y) / 2 * r.height; if (X >= x0 && X <= x1 && Y >= y0 && Y <= y1) tris.push(t); }
      if (tris.length) found.set(x.asset, { asset: x.asset, entry: x.entry, matrix: x.matrix, tris });
    }
    this.pick([...found.values()], ev.ctrlKey ? "toggle" : "add");
  }
  /** After an edit, undo or redo: the selection follows its triangles, or is dropped when they are others. */
  async refresh() {
    if (this.stage) await this.stage.update(); if (!this.kcl) return; if (!this.picked.length) { this.changed(); return; } const next: Group[] = [], lib = ed.library, list = this.picked, one = this.stage && this.view.asset, mine = this.entry && !one ? new Set(await lib.archivesOf(this.view.modelName(this.entry).split("|")[0])) : null, assets = one ? list.map(() => one) : await Promise.all(this.picked.map((g) => lib.load(g.asset.name, g.asset.frame))); let moved = false; if (lib !== ed.library || list !== this.picked) return; // chosen again meanwhile: the last change looks at it
    for (const [i, old] of this.picked.entries()) {
      const g = { ...old, asset: assets[i] || old.asset }, verts = lib.collision(g.asset)?.verts, after = this.#after.get(g.asset.path); if (!verts || (mine && !mine.has(g.asset.name))) { moved = true; continue; }
      if (after) { moved = true; if (after.length) next.push({ ...g, tris: after, verts }); } else if (verts === g.verts) next.push(g); else moved = true;
      const e = this.view.entries.get(g.entry.key), at = next.at(-1); if (at?.asset === g.asset && e?.copies?.[0] && e.copies.length === 1 && !at.matrix.equals(e.copies[0])) { at.matrix = e.copies[0]; moved = true; }
    }
    this.#after.clear(); this.picked = next; if (moved) { this.kcl.choose(next); this.#hold(); } this.changed();
  }

  // ---- Changes -----------------------------------------------------------------------------------------------
  // One after the other: a stroke can end while the archive of the one before is still being read.
  #queue<T>(job: () => Promise<T>) { const run = this.#jobs.then(job).catch((e) => { ed.fail("The collision was not changed", e); this.kcl?.repaint(); return null; }); this.#jobs = run; return run; }
  /** The same model in two colours is one file. */
  #files(groups: { asset: any; tris: number[] }[]) { const by = new Map<string, { path: string; kcl: string; tris: Set<number> }>(); for (const g of groups) { const j = by.get(g.asset.path) || { path: g.asset.path, kcl: g.asset.kclFile.path, tris: new Set<number>() }; for (const t of g.tris) j.tris.add(t); by.set(g.asset.path, j); } return [...by.values()]; }
  /** Before a change: the same triangles on the model to change, which becomes a copy when others share it. null when the question was closed. */
  async #mine<T extends { asset: any }>(groups: T[]): Promise<T[] | null> {
    if (this.stage) { if (!(await this.stage.mine())) { this.kcl.repaint(); this.kcl.choose(this.picked); return null; } const now = this.view.asset, on = <G extends { asset: any }>(g: G): G => ({ ...g, asset: now, verts: ed.library.collision(now).verts }); if (this.picked.length) this.picked = this.picked.map(on); return groups.map(on); }
    const e = this.entry; if (!e) return groups; const { collisionScope } = await import("@/views/models/Unique"), was = this.view.modelName(e).split("|"), to = await collisionScope(e);
    if (!to) { this.kcl.repaint(); this.kcl.choose(this.picked); return null; } if (to === true) return groups;
    const made = (await ed.library.get(to, Number(was[1]) || 0)).find((x: any) => x.hasCollision); if (!made) throw new Error(`${to} has no collision`);
    const swap = <G extends { asset: any }>(g: G): G => ({ ...g, asset: made, verts: ed.library.collision(made).verts }); if (this.picked.length) this.picked = this.picked.map(swap); return groups.map(swap);
  }
  async setCodes(groups: { asset: any; tris: number[] }[], codes: Codes, label: string, merge: string | null = null) {
    const change = groups.map((g) => { const rows = codesOf(g.asset)?.rows || [], k = ed.library.collision(g.asset); return { asset: g.asset, tris: g.tris.filter((t) => Object.entries(codes).some(([f, v]) => (rows[k.flags[t]]?.[f] || 0) !== v)) }; }).filter((g) => g.tris.length);
    if (!change.length) return null; return this.#queue(async () => { const on = await this.#mine(change); return on && editCollision(ed.game, label, this.#files(on).map((j) => ({ ...j, codes: () => codes })) as any, merge as any); });
  }
  setSelected(codes: Codes) { return this.setCodes(this.picked, codes, "Change what the collision does"); }
  #reshape(groups: Group[], label: string, shape: (k: any, tris: number[], row: (c: Codes) => number, g: Group) => any, merge: string | null = null) {
    return this.#queue(async () => { const on = await this.#mine(groups); if (!on) return null; groups = on; const jobs = this.#files(groups).map((j) => ({ ...j, shape: (k: any, tris: number[], row: any) => shape(k, tris, row, groups.find((g) => g.asset.path === j.path)!) })), own = !this.picked.length; if (own || on !== this.picked) this.picked = groups.map((g) => ({ ...g })); this.#after.clear(); try { await editCollision(ed.game, label, jobs as any, merge as any, this.#after); } catch (e) { if (own) this.picked = []; throw e; } });
  }
  transform(by: THREE.Matrix4, word: string) {
    return this.#reshape(this.picked, `${word} collision triangles`, (k, tris, _r, g) => {
      const m = g.matrix.clone().invert().multiply(by).multiply(g.matrix), verts = k.verts.slice(), p = new THREE.Vector3(), flip = m.determinant() < 0; for (const t of tris) for (let c = 0; c < 3; c++) { const i = t * 9 + c * 3; p.set(verts[i], verts[i + 1], verts[i + 2]).applyMatrix4(m); verts[i] = p.x; verts[i + 1] = p.y; verts[i + 2] = p.z; }
      return { ...(flip ? flipTriangles({ ...k, verts }, tris) : { ...k, verts }), tris };
    });
  }
  remove() { if (this.count) void this.#reshape(this.picked, `Delete ${this.count === 1 ? "a collision triangle" : `${this.count} collision triangles`}`, (k, tris) => ({ ...deleteTriangles(k, tris), tris: [] })); }
  flip() { if (this.count) void this.#reshape(this.picked, "Turn collision triangles around", (k, tris) => ({ ...flipTriangles(k, tris), tris })); }
  /** The copy stands a little off the first, along the way it faces, and is what is selected. */
  duplicate() {
    if (!this.count) return; const n = new THREE.Vector3(), a = new THREE.Vector3(), nm = new THREE.Matrix3(); for (const g of this.picked) { nm.getNormalMatrix(g.matrix); for (const t of g.tris) n.add(normalOf(g.verts!, t, a).applyMatrix3(nm).normalize()); } if (n.length() < 0.01) n.copy(this.view.fly.up); const by = n.normalize().multiplyScalar(this.stage ? this.view.size * 0.08 : 200);
    void this.#reshape(this.picked, "Duplicate collision triangles", (k, tris, _r, g) => { const m = g.matrix.clone().invert().multiply(new THREE.Matrix4().makeTranslation(by.x, by.y, by.z)).multiply(g.matrix), made: any = appendTriangles(k, tris.map((t) => cut(k.verts, t, m)), tris.map((t) => k.flags[t]) as any); made.tris = tris.map((_, i) => k.count + i); return made; });
  }
  /** One coordinate of a corner of the only triangle selected, in the model's own space. */
  setVertex(corner: number, axis: number, value: number) { const g = this.picked[0]; if (!g || this.count !== 1) return; void this.#reshape([g], "Move a corner of the collision", (k, tris) => { const verts = k.verts.slice(); verts[tris[0] * 9 + corner * 3 + axis] = value; return { ...k, verts, tris }; }, newEditKey()); }

  // ---- What is shown ---------------------------------------------------------------------------------------------
  setHighlight(patch: Partial<typeof NONE>) { this.highlight = { ...this.highlight, ...patch }; this.applyFilter(); if (this.highlight.mode !== "none") this.#seen(); }
  toggleType(key: string) { const h = this.kcl.hidden as Set<string>; if (h.has(key)) h.delete(key); else h.add(key); this.applyFilter(); }
  setAll(on: boolean) { const h = this.kcl.hidden as Set<string>; h.clear(); if (!on) for (const key of SURFACE.keys()) h.add(key); this.applyFilter(); }
  applyFilter() { const hl = this.highlight, test = TESTS[hl.mode]; this.kcl?.setFilter({ test: test ? (_type: string, asset: any, tri: number) => test(this.rowOf(asset, tri), hl) : null }); this.changed(); }
}
export const collision = new Collision();
Object.assign(globalThis, { collision });
export function useCollision() { useSyncExternalStore(collision.subscribe, () => collision.version); return collision; }
