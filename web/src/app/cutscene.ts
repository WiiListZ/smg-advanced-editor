// The cutscene open in the Cutscenes section: where the playhead is, what is selected, what its
// cameras see when the galaxy it plays in is open, and every change made to it.
import * as React from "react";
import * as THREE from "three";
import { toast } from "sonner";
import { Cutscene, TRACKS, createCutscene, dropCutscene, listCutscenes, renameCutscene } from "../../js/core/cutscenes.js";
import { freeSwitch, switchUses } from "../../js/core/checks.js";
import { openStage } from "../../js/core/stage.js";
import { openLighting } from "../../js/core/lights.js";
import { rehearse, stateAt } from "../../js/core/cutscene-play.js";
import { cameraPose, retype } from "../../js/core/cameras.js";
import { glideIn, glideStep, newShot } from "../../js/core/cutscene-shots.js";
import { Sounds } from "../../js/core/sounds.js";
import { objectInfo } from "../../js/core/names.js";
import { parseCANM, valueAt } from "../../js/formats/canm.js";
import { words } from "../../js/data/cutscene-words.js";
import { BRINGS, sceneCast } from "../../js/data/scene-casts.js";
import { unseen } from "../../js/data/scene-members.js";
import { CutsceneStage, animationsOf } from "../../js/editor/cutscene-stage.js";
import { ModelLibrary } from "../../js/editor/library.js";
import { Viewport } from "../../js/editor/viewport.js";
import { ed } from "./editor";
import { intro, readKeys, viewOf } from "./intro";
import { modelNameOf } from "../../js/data/object-models.js";
import { spaced } from "../../js/core/names.js";
import { listen } from "./media";
import { oneShot, player } from "./player";
import { freshGame } from "./previews";

export type Kind = "time" | "subpart" | "camera" | "player" | "action" | "sound" | "wipe";
export const seconds = (f: number) => `${(f / 60).toFixed(f % 60 ? 2 : 1).replace(/0$/, "").replace(/\.$/, "")} s`;
const base = (n: string) => String(n || "").replace(/\[.*\]$/, "");
/** The object a Japanese actor name stands for. */
export const objectOf = (jp: string): string | null => ed.japanese.get(jp) || ed.japanese.get(base(jp)) || null;
export const nameTitle = (jp: string) => words(jp, (n: string) => (ed.japanese.has(n) ? objectInfo(ed.japanese.get(n)!, ed.game.id).title : null)) as string;
/** What a step is called: by its number, unless somebody gave it a name. */
export const stepTitle = (p: any): string => (hasName(p.name) ? nameTitle(p.name) : `Step ${p.index + 1}`);
export const hasName = (n: string) => !/^(Part|Step)\s*\d*(\s\d+)*$/i.test(String(n || "").trim());
/** The name of a scene as its tables can have it: letters and digits. */
export const sheetName = (n: string) => n.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
/** What the names of the places begin with that a scene sets in its picture. */
export const placePrefix = (sheet: string) => String(sheet || "").replace(/[^A-Za-z0-9]/g, "") || "Scene";
export const isMario = (n: string) => !n || n === "マリオ" || n === "マリオアクター";

/** Keyframes the camera of a scene follows: the file, where they are told from, and when they are seen. */
export interface Flight { archive: string; path: string; file: string; data: Uint8Array; keys: any; matrix: THREE.Matrix4 | null; inv: THREE.Matrix4 | null; start: number; long: number; event: any; film: any }
const PARSED = new WeakMap<Uint8Array, any>(), parsed = (data: Uint8Array) => { let a = PARSED.get(data); if (a === undefined) { try { a = parseCANM(data); } catch (e) { console.warn("Camera animation", e); a = null; } PARSED.set(data, a); } return a; };
// A camera kept with an actor is told from where the actor stands.
const from = (v: any, at: any) => { const m = new THREE.Matrix4().extractRotation(at.pose).setPosition(new THREE.Vector3().setFromMatrixPosition(at.world)); return { ...v, eye: v.eye.applyMatrix4(m), target: v.target.applyMatrix4(m), up: v.up.transformDirection(m) }; };

class Scene {
  version = 0; #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  bump() { this.version++; for (const fn of [...this.#listeners]) fn(); }

  game: any = null; list: any[] | null = null; error = "";
  item: any = null; cut: any = null; head = 0; playing = false; speed = 1; loopPart = false; sel: { kind: Kind; row: any } | null = null; who: string | null = null;
  #raf = 0; #sounds: any = null;
  previewStamp = 0;
  animStamp = 0;
  /** A new scene whose first step is being chosen: nothing of it is in the game yet. */
  draft = false;
  /** Whose words are to be written next: the row of the talk that was just added. */
  writing: any = null;
  /** The name is to be written where it stands. */
  renaming = false;
  startDraft() { this.stop(); this.curtain(); this.item = null; this.cut = null; this.sel = null; this.who = null; this.framing = null; this.head = 0; this.draft = true; this.disposePreview(); this.bump(); }
  endDraft() { if (!this.draft) return; this.draft = false; this.bump(); }
  #pv: { box: HTMLDivElement; view: any; game: any; library: any; stage: any; name: string; loading: boolean; error: string; job: object | null; loads: number } | null = null;

  /** Reads the list again when another game or mod is open. */
  async load() {
    if (this.game === ed.game && this.list) return; this.disposePreview(); const game = (this.game = ed.game); this.list = null; this.item = null; this.cut = null; this.sel = null; this.who = null; this.draft = false; this.#files.clear(); this.#sounds = null; this.bump();
    try { const list = await listCutscenes(game); if (this.game === game) { this.list = list; this.adopt(); } } catch (e: any) { this.error = String(e?.message || e); this.list = []; } this.bump();
  }
  async refresh(sheet?: string, zone?: string | null) { this.list = await listCutscenes(this.game); this.adopt(); const it = sheet && this.list!.find((c) => c.sheet.toLowerCase() === sheet.toLowerCase() && (c.zone || null) === (zone || null)); if (it) await this.open(it); this.bump(); }
  /** Cutscenes the open galaxy uses belong to it, also those the original game did not have. */
  adopt() { if (!ed.stage || !this.list || ed.game !== this.game) return; for (const i of ed.stage.items("demo")) { const c = this.list.find((x) => x.sheet.toLowerCase() === String(i.row.TimeSheetName).toLowerCase() && (!x.zone || x.zone === i.zone.name)); if (c && !c.places.some((p: any) => p[0] === i.zone.name && p[2] === ed.stage.name)) { if (!c.places.length) { c.sheet = i.row.TimeSheetName; c.own = true; } c.places.push([i.zone.name, i.row.DemoName, ed.stage.name]); } } }
  /** Undo and redo can take a new scene away or bring it back: the list follows. */
  tidy() {
    if (!ed.stage || !this.list || ed.game !== this.game) return; const v = ed.game.history.version; if (v === this.#tidied) return; this.#tidied = v; const demos = ed.stage.items("demo") as any[], same = (c: any, i: any) => c.sheet.toLowerCase() === String(i.row.TimeSheetName).toLowerCase() && (!c.zone || c.zone === i.zone.name), gone = this.list.filter((c) => c.own && c.places.every((p: any) => p[2] === ed.stage.name) && !demos.some((i) => same(c, i))), back = demos.find((i) => i.row.TimeSheetName && !this.list!.some((c) => same(c, i)) && (gone.length > 0 || ed.game.history.redoStack.length !== this.#redos)); this.#redos = ed.game.history.redoStack.length;
    if (gone.length) { this.list = this.list.filter((c) => !gone.includes(c)); if (gone.includes(this.item)) { this.stop(); this.show = null; this.item = null; this.cut = null; this.sel = null; this.who = null; } this.bump(); } if (back) void this.refresh(back.row.TimeSheetName, this.game.id === "smg2" ? back.zone.name : null);
  }
  #tidied = -1; #redos = 0;
  async open(item: any) { this.stop(); this.show = null; this.draft = false; this.writing = null; this.item = item; this.head = 0; this.sel = null; this.who = null; this.framing = null; this.cut = null; this.#small.clear(); this.bump(); try { this.cut = await Cutscene.open(this.game, item); } catch (e) { ed.fail("The cutscene cannot be read", e); } this.bump(); }

  // ---- Offscreen preview when the cutscene's galaxy is not open in the main 3D view
  /** Stage or zone name to load in the background when the open galaxy does not have this cutscene. */
  previewStageName(item = this.item): string | null { return item?.places?.find((p: any) => p[2])?.[2] || item?.zone || null; }
  get previewLoading(): boolean { const name = this.previewStageName(); return !this.inOpenGalaxy && !!name && !!this.#pv && this.#pv.name === name && this.#pv.loading; }
  get previewPending(): boolean { return !this.inOpenGalaxy && !!this.view && this.view.pending > 0; }
  /** Loads the cutscene's galaxy into an offscreen 3D viewport when it is not already open. */
  async ensurePreview() {
    if (!this.item || !ed.game || ed.game !== this.game) return;
    if (this.inOpenGalaxy) { this.disposePreview(); return; }
    const name = this.previewStageName(); if (!name) return;
    if (this.#pv && this.#pv.name === name && (this.#pv.loading || this.#pv.stage)) return;
    const g = ed.game;
    let pv = this.#pv;
    if (!pv) {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;left:-2000px;top:0;width:960px;height:540px;visibility:hidden;pointer-events:none";
      document.body.appendChild(box);
      const view: any = new Viewport(box, { still: true });
      view.resize(); view.setClean(true); view.playing = false;
      for (const k of Object.keys(view.show)) view.show[k] = ["object", "mappart", "child", "start"].includes(k);
      view.on("loading", () => { this.previewStamp++; this.bump(); });
      view.on("loaded", () => { this.previewStamp++; this.bump(); });
      view.on("drawable", () => { this.previewStamp++; this.bump(); });
      const pg = freshGame(), library = new ModelLibrary(pg);
      pv = this.#pv = { box, view, game: pg, library, stage: null, name: "", loading: false, error: "", job: null, loads: 0 };
    } else if (pv.game.root !== g.root || pv.game.overlay !== g.overlay || pv.game.spare !== g.spare || pv.loads >= 3) {
      this.#stage?.clear(); this.#stage = null; this.show = null;
      pv.library?.dispose(); pv.game = freshGame(); pv.library = new ModelLibrary(pv.game); pv.loads = 0;
    } else {
      pv.game.modFiles = g.modFiles; pv.game.engine = g.engine; pv.game.listing.clear();
    }
    const job = {};
    pv.job = job; pv.name = name; pv.stage = null; pv.loading = true; pv.error = "";
    this.show = null; this.bump();
    try {
      const stage: any = await openStage(pv.game, name, null);
      if (this.#pv !== pv || pv.job !== job) return;
      pv.loads++;
      pv.stage = stage;
      pv.view.setLighting(null);
      pv.view.scenario = stage.scenarios?.rows[0]?.ScenarioNo || 1;
      pv.view.setStage(stage, pv.library);
      const light = await openLighting(pv.game, stage).catch(() => null);
      if (this.#pv !== pv || pv.job !== job) return;
      if (light) pv.view.setLighting(light);
      pv.loading = false;
      this.previewStamp++;
      this.findStar();
      this.bump();
      await pv.view.whenLoaded();
      if (this.#pv !== pv || pv.job !== job) return;
      this.previewStamp++;
      this.bump();
    } catch (e: any) {
      if (this.#pv !== pv || pv.job !== job) return;
      pv.loading = false; pv.stage = null; pv.error = String(e?.message || "The galaxy could not be loaded for preview.");
      this.bump();
    }
  }
  /** Frees the offscreen preview viewport and its GPU models when leaving Cutscenes. */
  disposePreview() {
    const pv = this.#pv; if (!pv) return;
    pv.job = null; this.#pv = null;
    if (this.#stage?.view === pv.view) { this.#stage.clear(); this.#stage = null; this.show = null; }
    pv.view.dispose(); pv.library?.dispose(); pv.box.remove();
  }
  /** Draws the cutscene camera into a preview canvas, whether from the open galaxy or the background preview. */
  renderPreview(canvas: HTMLCanvasElement, view: any, frame = this.head) {
    const v = this.view; if (!v) return;
    if (this.inOpenGalaxy) v.lookSoon(canvas, view, this.acting(frame));
    else v.lookInto(canvas, view, this.acting(frame));
  }

  // ---- Where it plays
  #groupsIn(stage: any, view: any): any[] {
    if (!stage || !this.item || ed.game !== this.game) return [];
    const demos: any[] = [...stage.zones.values()].flatMap((z: any) => z.items("demo")), all = demos.filter((i) => (!this.item.zone || i.zone.name === this.item.zone) && String(i.row.TimeSheetName).toLowerCase() === this.item.sheet.toLowerCase()), sub = (i: any) => i.row.name === "DemoSubGroup";
    const shownOf = (item: any) => (item && view ? view.entries.get(view.keyOfRow(item.row)) || null : null);
    const worth = (i: any) => (sub(i) ? 0 : 4) + ((i.zone.items() as any[]).some((x) => x.kind !== "demo" && x.row.DemoGroupId === i.row.l_id) ? 2 : 0) + (shownOf(i)?.on ? 1 : 0);
    const is = all.length > 1 ? all.map((i) => [worth(i), i]).reduce((a, b) => (b[0] > a[0] ? b : a))[1] : all[0];
    return is ? [is, ...demos.filter((i) => i !== is && sub(i) && i.row.DemoName === is.row.DemoName)] : [];
  }
  get #openGroups(): any[] {
    if (!ed.stage || !this.item || ed.game !== this.game) return [];
    const v = ed.viewport, now = [ed.stage, this.item, ed.game.history.version, ed.scenario, v?.entries.size];
    if (now.every((x, i) => x === this.#openCache.at[i])) return this.#openCache.are;
    const are = this.#groupsIn(ed.stage, v); this.#openCache = { at: now, are }; return are;
  }
  #openCache: { at: any[]; are: any[] } = { at: [], are: [] };
  /** True when the galaxy open in the main 3D editor contains this cutscene. */
  get inOpenGalaxy(): boolean { return this.#openGroups.length > 0; }
  /** Active stage for previewing this cutscene: the open galaxy if it has it, else the background preview stage. */
  get stage(): any {
    if (this.inOpenGalaxy) return ed.stage;
    const name = this.previewStageName();
    return name && this.#pv?.name === name ? this.#pv.stage : null;
  }
  /** Active 3D viewport for previewing this cutscene. */
  get view(): any {
    if (this.inOpenGalaxy) return ed.viewport;
    const name = this.previewStageName();
    return name && this.#pv?.name === name && this.#pv.stage ? this.#pv.view : null;
  }
  /** The entry of the active stage that starts this cutscene, or null. */
  get entry(): any { return this.groups[0] || null; }
  /** The entry together with its subgroups: they bring actors of other zones into the same cutscene. */
  get groups(): any[] {
    if (this.inOpenGalaxy) return this.#openGroups;
    const stage = this.stage, v = this.view; if (!stage || !this.item || ed.game !== this.game) return [];
    const now = [stage, this.item, ed.game.history.version, v?.scenario, v?.entries.size];
    if (now.every((x, i) => x === this.#groups.at[i])) return this.#groups.are;
    const are = this.#groupsIn(stage, v); this.#groups = { at: now, are }; return are;
  }
  #groups: { at: any[]; are: any[] } = { at: [], are: [] };
  get demo(): string { return this.entry?.row.DemoName ?? this.item?.places[0]?.[1] ?? ""; }
  /** Writable camera table of the open galaxy (null when only previewing in the background). */
  get cameras(): any { return this.inOpenGalaxy ? (this.entry?.zone.cameras || null) : null; }
  /** Things of the galaxy that take part. */
  get cast(): any[] { return this.groups.flatMap((e) => (e.zone.items() as any[]).filter((i) => i.row.DemoGroupId === e.row.l_id && i.kind !== "demo")); }
  /** Everything in the zones it plays in. */
  #around(kind?: string): any[] { return [...new Set(this.groups.map((e) => e.zone))].flatMap((z: any) => z.items(kind)); }
  /** The camera of a part, { row, zone }: the zone of a subgroup can have it too. */
  cameraOf(part: string): any { const id = this.cameraId(part); for (const { zone } of this.groups) { const row = zone.cameras?.rows.find((c: any) => c.id === id); if (row) return { row, zone }; } return null; }
  shown(item: any): any { const v = this.view; return item && v ? v.entries.get(v.keyOfRow(item.row)) || null : null; }
  actor(name: string, id = -1): any { const o = objectOf(name); if (!o) for (const n of (BRINGS as any)[name] || []) { const x = this.#unlinked(n); if (x) return x; } const all = this.cast.filter((i) => i.row.name === o); return this.shown(all.find((i) => id < 0 || i.row.CastId === id) || all[0]) || this.#unlinked(o, id); }
  // Some actors are not linked to the cutscene in the level: the game's code brings them in by their name. The one that is there in this star plays.
  #unlinked(o: string | null, id = -1): any { const all = o ? this.#around().filter((i) => i.row.name === o).map((i) => this.shown(i)).filter(Boolean) : [], here = all.filter((x) => x.on), first = (l: any[]) => l.find((x) => id >= 0 && x.row.CastId === id) || l[0]; return first(here) || first(all) || null; }
  /** Actors of its tables that are in the galaxy without being linked to it. */
  get called(): any[] { const mine = new Set(this.cast.map((i) => i.row.name)), out = new Map<string, any>(); for (const r of this.cut?.rows("action") || []) { const o = objectOf(r.CastName); if (o && !mine.has(o) && !out.has(o)) out.set(o, this.#unlinked(o, r.CastID ?? -1)); } return [...out.values()].filter(Boolean); }
  place(name: string): any { return name ? this.shown(this.#around("pos").find((i: any) => i.row.PosName === name)) : null; }
  /** Names for the actors: what takes part in the open galaxy, and what the tables already use. */
  actors() { const jp = new Map<string, string>(); for (const [j, en] of ed.japanese) if (!jp.has(en)) jp.set(en, j); const here = this.cast.map((i) => ({ value: jp.get(i.row.name), item: i })).filter((x) => x.value) as any[], out = new Map<string, any>(); for (const h of here) out.set(h.value, { value: h.value, title: nameTitle(h.value), group: "In this cutscene" }); for (const n of [...this.cut.rows("action").map((r: any) => r.CastName), ...this.cut.rows("camera").map((r: any) => r.CameraTargetName)]) if (n && !out.has(n)) out.set(n, { value: n, title: nameTitle(n), group: "Named by the cutscene" }); return [...out.values()]; }
  allActors() { const mine = this.actors(), have = new Set(mine.map((a) => a.value)); return [...mine, ...[...ed.japanese.keys()].filter((n) => !have.has(n)).map((n) => ({ value: n, title: nameTitle(n), group: "Every object" }))]; }
  places() { const have = new Set<string>(), out: any[] = []; for (const i of this.#around("pos")) if (i.row.PosName && !have.has(i.row.PosName)) { have.add(i.row.PosName); out.push({ value: i.row.PosName, title: nameTitle(i.row.PosName), group: "Positions of the zone" }); } for (const k of ["player", "action"]) for (const r of this.cut.rows(k)) if (r.PosName && !have.has(r.PosName)) { have.add(r.PosName); out.push({ value: r.PosName, title: nameTitle(r.PosName), group: "Named by the cutscene" }); } return out; }

  // ---- What is seen
  /** The camera at a frame, on its way from the shot before when the shot does not cut: { event, view?, film?, why? }. */
  cameraAt(frame: number): ReturnType<Scene["shotAt"]> {
    const c = this.shotAt(frame), n = c.view && !c.film ? this.glideOf(c.event) : 0; if (!n || frame - c.event.start >= n) return c;
    // Every frame goes on from the one before it. While it plays, the last one is still known.
    const last = this.#gliding, stamp = ed.game.history.version, whole = Math.floor(frame), known = this.playing && last?.row === c.event.row && last.stamp === stamp && last.at <= whole; let at = known ? last!.at : c.event.start, view = known ? last!.view : this.cameraAt(at - 1).view; if (!view) return c;
    const next = (v: any, f: number) => glideStep(v, this.shotAt(f).view || c.view, f - c.event.start, n); for (let f = at + 1; f <= whole; f++) view = next(view, f); this.#gliding = { row: c.event.row, at: whole, stamp, view };
    return { ...c, view: frame > whole ? glideStep(view, next(view, whole + 1), Math.sqrt(frame - whole), 1) : view };
  }
  #gliding: { row: any; at: number; stamp: number; view: any } | null = null;
  /** The frames a shot takes to come in from the one before; the first one of a scene comes from wherever the game's camera is. */
  glideOf(event: any): number { return event && event.start > 0 ? glideIn(event.row, this.cameraOf(event.row.PartName)?.row) : 0; }
  /** Brings the playhead to where the camera has arrived, before somebody moves it. */
  arrive() { const e = this.shotAt(this.head).event, to = e && e.start + Math.min(this.glideOf(e), e.length - 1); if (e && this.head < to) this.seek(to); }
  /** What a shot shows once its camera has arrived. */
  shotAt(frame: number): { event: any; view: any; film?: { name: string; source: string; start: number; end: number; overridesBcsv: boolean }; why: string } {
    const all = this.cut.events("camera").filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start), event = all.filter((e: any) => e.start <= frame).at(-1) || null;
    if (!this.entry) {
      const target = this.previewStageName();
      if (this.previewLoading && target) return { event, view: null, why: `Loading ${ed.galaxyTitle(target)}…` };
      if (this.#pv?.name === target && this.#pv?.error) return { event, view: null, why: this.#pv.error };
      if (target && this.stage) return { event, view: null, why: "This cutscene is not placed in that galaxy." };
      return { event, view: null, why: target ? `Loading ${ed.galaxyTitle(target)}…` : "No galaxy uses this cutscene." };
    }
    if (this.view?.entries.size && !this.shown(this.entry)) return { event, view: null, why: "The zone of this cutscene has no place in this galaxy: the game never plays it here." }; const film = this.#filmAt(frame, !!event); if (film) return { event, view: film.view, film: film.film, why: "" };
    if (!event) return { event, view: null, why: "The camera of the game goes on: this cutscene has not taken it yet." };
    const r = event.row, target = isMario(r.CameraTargetName) ? null : this.#moved(this.actor(r.CameraTargetName, r.CameraTargetCastID), frame), mario = this.marioAt(frame);
    if (r.AnimCameraName) {
      const anim = this.#anim(r.CameraTargetName, r.AnimCameraName); if (anim === undefined) return { event, view: null, why: "Reading the camera animation…" }; if (!anim) return { event, view: null, why: `The camera animation ${r.AnimCameraName} was not found in the model of ${nameTitle(r.CameraTargetName) || "the target"}.` };
      if (frame >= event.start + event.length) return { event, view: null, why: "The flight ended with its step: the camera of the game goes on." };
      const t = Math.min(frame - event.start, anim.frames - 1), pose = ["px", "py", "pz", "tx", "ty", "tz", "roll", "fov"].map((k) => valueAt(anim.tracks[k], Math.max(0, t))), v = viewOf(pose as any), at = target || mario; return { event, view: at ? from(v, at) : v, why: "" };
    }
    const own = this.cameraOf(r.PartName), row = own?.row; if (!row) return { event, view: null, why: "The zone has no camera for this step." };
    const s = this.standFor(r, own.zone, frame, event.start); if (!s) return { event, view: null, why: "What it follows is not in this galaxy." }; if (row.camtype === "CAM_TYPE_EYEPOS_FIX_THERE" && event.start > 0) s.before = this.cameraAt(event.start - 1).view; const view = cameraPose(row, s); return { event, view, why: view ? "" : row.camtype === "CAM_TYPE_EYEPOS_FIX_THERE" ? "The camera of the game stays where it was." : "What this type of camera shows depends on things that only happen in the game." };
  }
  /** What the camera of a shot goes by, as while playing it goes by Mario: where the one it follows stands. zone: whose camera it is. */
  standFor(r: any, zone: any, frame: number, start = frame): any {
    const on = isMario(r.CameraTargetName) ? this.marioAt(frame) : this.#moved(this.actor(r.CameraTargetName, r.CameraTargetCastID), frame) || this.show?.home; if (!on) return null;
    return { mario: new THREE.Vector3().setFromMatrixPosition(on.world), up: new THREE.Vector3(0, 1, 0).transformDirection(on.pose), front: new THREE.Vector3(0, 0, 1).transformDirection(on.pose), zone: this.shown(this.groups.find((g) => g.zone === zone))?.zm || on.zm, time: frame - start, before: null };
  }
  /** What the picture shows: what the camera of the cutscene sees, or a view from close by (near) while the game uses a camera of its own. */
  seen(frame: number): { event: any; view: any; film?: { name: string; source: string; start: number; end: number; overridesBcsv: boolean }; why: string; near?: boolean } {
    const c = this.cameraAt(frame), v = this.view, e = this.entry && this.shown(this.entry); if (c.view || !v || !e || !this.show || /^Reading|^Loading/.test(c.why)) return c;
    const r = c.event?.row, all = this.show.members, aim = r && !isMario(r.CameraTargetName) ? this.actor(r.CameraTargetName, r.CameraTargetCastID) : null, him = !aim && all.some((m) => m.id === "mario") ? this.marioAt(frame) : null, first = aim || all.find((m) => m.entry && !m.on)?.entry || e, on = him || this.#moved(first, frame), way = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).transformDirection(on.pose);
    // Behind Mario as in the game, in front of anything else.
    const at = new THREE.Vector3().setFromMatrixPosition(on.world), up = way(0, 1, 0), box = him ? null : v.boundsOf(first), size = box && !box.isEmpty() ? box.getBoundingSphere(new THREE.Sphere()) : null, far = him ? 900 : Math.max(500, Math.min(20000, (size?.radius || 300) * 2.6)); if (size && on === first) at.copy(size.center); else at.addScaledVector(up, him ? 120 : (size?.radius || 100) * 0.6);
    return { ...c, near: true, view: { eye: at.clone().addScaledVector(way(0, 0, 1), him ? -far : far).addScaledVector(up, far * 0.38), target: at, up, fov: 45 } };
  }
  cameraId(part: string) { return `e:${this.demo}[${part}]`; }
  marioAt(frame: number): any { const last = this.cut.events("player").filter((e: any) => e.part && e.start <= frame && e.row.PosName).sort((a: any, b: any) => a.start - b.start).at(-1), p = last && this.place(last.row.PosName); if (p) return p; const home = this.show?.home; if (home) return home; const v = this.view; return v ? [...v.entries.values()].find((e: any) => e.kind === "start" && e.zone === this.entry?.zone) || this.shown(this.entry) : null; }
  // Files of keyframes: as they are now in an archive that is open, else as they were read.
  #files = new Map<string, any>();
  #file(archive: string, name: string): { archive: string; path: string; file: string; data: Uint8Array } | null | undefined {
    const file = `${name.toLowerCase().replace(/\.canm$/, "")}.canm`, path = `ObjectData/${archive}.arc`, find = (doc: any) => { const f = doc?.files?.find((x: any) => x.path.split("/").pop().toLowerCase() === file); return f ? { archive, path, file: f.path, data: f.data } : null; }, open = this.game.docs.get(path.toLowerCase()) as any; if (open?.files) return find(open);
    const key = `${archive}|${file}`.toLowerCase(); if (this.#files.has(key)) return this.#files.get(key); this.#files.set(key, undefined); void this.game.peek(path).catch(() => null).then((doc: any) => { this.#files.set(key, find(doc)); this.bump(); }); return undefined;
  }
  /** The file a shot flies along: kept with whom it follows, or with somebody else of the scene. */
  #flightFile(target: string, name: string) {
    const o = objectOf(target) || target, model = modelNameOf(o), n = name.toLowerCase().replace(/\.canm$/, ""); for (const a of new Set([o, model, `${o}Anim`, `${model}Anim`, ...(this.show?.members || []).filter((m) => m.films.has(n)).map((m) => m.archive || m.model.split("|")[0])])) if (a) { const f = this.#file(a, name); if (f !== null) return f; } return null;
  }
  #anim(target: string, name: string) { const f = this.#flightFile(target, name); return f ? parsed(f.data) : f; }
  /** The keyframes the camera follows at a frame, and where they are told from; null when it follows none, undefined while they are read. */
  flightAt(frame = this.head): Flight | null | undefined {
    const c = this.cut && this.entry ? this.shotAt(frame) : null; if (!c) return null; const r = c.event?.row; let f: any, at: any = null, start = 0, long = 0;
    if (c.film) { f = this.#file(c.film.source, c.film.name); start = c.film.start; long = c.film.end - start; const own = this.show?.film; if (own && String(own.file) === c.film.source && own.base) at = own.base; else { const m = (this.show?.members || []).find((x: any) => (x.archive || x.model.split("|")[0]) === c.film!.source); at = m && (this.#moved(m.entry, frame, m) || m.base); } }
    else if (r?.AnimCameraName && frame < c.event.start + c.event.length) { f = this.#flightFile(r.CameraTargetName, r.AnimCameraName); start = c.event.start; long = c.event.length; at = this.followed(r, frame); } else return null;
    if (!f) return f; const keys = readKeys(f.data), { matrix, invMatrix } = this.anchorOf(at); return keys ? { ...f, keys, matrix, inv: invMatrix, start, long, event: c.film ? null : c.event, film: c.film || null } : null;
  }
  /** Whom a shot follows, where they are at a frame. */
  followed(row: any, frame: number): any { return (isMario(row.CameraTargetName) ? null : this.#moved(this.actor(row.CameraTargetName, row.CameraTargetCastID), frame)) || this.marioAt(frame); }
  // Some actors bring the camera of their own scene along: a flight with the name of the animation they play.
  #filmAt(frame: number, over = false): { view: any; film: { name: string; source: string; start: number; end: number; overridesBcsv: boolean } } | null {
    const own = this.show?.film, now = (archive: string, name: string, film: any) => { const f = this.#file(archive, name); return (f && parsed(f.data)) || film; };
    if (own && frame >= own.from && frame < own.to) {
      const is = now(own.file, own.fileName || own.name, own), v = viewOf(["px", "py", "pz", "tx", "ty", "tz", "roll", "fov"].map((k) => valueAt(is.tracks[k], Math.min(is.frames - 1, frame - own.from))) as any);
      return { view: own.base ? from(v, own.base) : v, film: { name: own.fileName || own.name, source: own.file, start: own.from, end: Math.min(own.to, own.from + own.frames), overridesBcsv: true } };
    }
    if (over) return null;
    for (const m of this.show?.members || []) {
      const a = stateAt(m.cues, frame, m.anims).anim, was = a && m.films.get(a.name);
      if (!was) continue;
      const film = now(m.archive || m.model.split("|")[0], was.fileName || a.name, was), t = Math.max(0, Math.min(film.frames - 1, frame - a.from)), v = viewOf(["px", "py", "pz", "tx", "ty", "tz", "roll", "fov"].map((k) => valueAt(film.tracks[k], t)) as any), at = this.#moved(m.entry, frame, m);
      return { view: at ? from(v, at) : v, film: { name: was.fileName || a.name, source: m.archive || m.model.split("|")[0], start: a.from, end: a.from + film.frames, overridesBcsv: false } };
    }
    return null;
  }
  /** Built-in game camera flights (.canm bundled in boss/object models, outside Camera.bcsv) active in this cutscene. */
  builtInFilms(): { name: string; source: string; start: number; end: number; overridesBcsv: boolean }[] {
    if (!this.show || !this.cut) return [];
    const l = this.cut.layout(), total = Math.max(1, l.total);
    const cams = this.cut.events("camera", l).filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start);
    const firstCam = cams[0]?.start ?? Infinity;
    const out: { name: string; source: string; start: number; end: number; overridesBcsv: boolean }[] = [], seen = new Set<string>();
    const own = this.show.film;
    if (own) {
      const start = Math.max(0, own.from), end = Math.min(total, own.to, own.from + own.frames);
      if (end > start) {
        const name = own.fileName || own.name;
        seen.add(`${name.toLowerCase()}|${start}`);
        out.push({ name, source: own.file, start, end, overridesBcsv: true });
      }
    }
    for (const m of this.show.members || []) {
      const source = m.archive || m.model.split("|")[0];
      for (const c of m.cues || []) {
        const a = c.anim, film = a && m.films.get(a.name);
        if (!film) continue;
        const start = Math.max(0, a.from), end = Math.min(total, firstCam, a.from + film.frames);
        if (end <= start) continue;
        const name = film.fileName || a.name, key = `${name.toLowerCase()}|${start}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ name, source, start, end, overridesBcsv: false });
      }
    }
    return out;
  }
  /** Something of the galaxy, where the cutscene has put it. */
  #moved(e: any, frame: number, m = this.show?.members.find((x: any) => x.entry === e)) { const p = m && stateAt(m.cues, frame, m.anims).place; return (p && this.place(p)) || m?.base || e; }

  // ---- Who plays it
  show: { key: string; members: any[]; own: any[]; home: any; film: any; ready: boolean } | null = null; #stage: any = null;
  /** Finds out what everybody does, and gets their models ready. Again after every change. */
  async gather() {
    const v = this.view, stage = this.stage, e = this.entry; if (!v || !stage || !e || !this.cut) { this.show = null; return; } const key = [this.item.id, stage.name, v.scenario, ed.game.history.version, v.pending > 0].join("|"); if (this.show?.key === key) return;
    const at = this.shown(e), have = this.cast.map((i) => this.shown(i)).filter((x) => x && (at?.on === false ? x.layer === at.layer || x.layer === "Common" : x.on)), was = this.show; have.push(...this.called.filter((x) => x.on && !have.some((y) => y.row.name === x.row.name))); if (this.#stage) this.#stage.own = !!this.item.own; const now: any = { key, members: was?.members || [], own: was?.own || [], home: was?.home || null, film: was?.film || null, ready: false }; this.show = now; if (!this.#stage || this.#stage.view !== v || this.#stage.of !== stage) { this.#stage?.clear(); this.#stage = new CutsceneStage(v); this.#stage.of = stage; this.#stage.own = !!this.item.own; }
    const moving = async (n: string, files: any[], other: string) => { const more = other !== n ? await this.game.peek(`ObjectData/${other}.arc`).catch(() => null) : null; return more ? this.#together(files, more.files) : files; };
    const actors: any[] = [], known = sceneCast(this.game.id, this.item), base = known && (known.at[0] === "@" ? this.shown((e.zone.items() as any[]).find((i) => i.row.name === known.at.slice(1))) : this.place(known.at));
    for (const x of have) { if (!["object", "mappart", "child"].includes(x.kind) || known?.gone.includes(x.row.name)) continue; const model = v.modelName(x), [n, look] = model.split("|"), assets = x.assets?.length ? x.assets : await v.library.get(n, Number(look) || 0).catch(() => []), files = assets[0]?.files || []; actors.push({ id: x.key, entry: x, model, archive: assets[0]?.name || n, castId: x.row.CastId ?? -1, named: (jp: string) => objectOf(jp) === x.row.name, anims: animationsOf(files), files }); }
    // Those the game's code brings in. One that stands in the level already takes the part.
    for (const [i, w] of (known?.who || []).entries()) {
      const assets = await v.library.get(w.model, 0).catch(() => []), files = await moving(w.model, assets[0]?.files || [], w.files), shows = assets[0]?.name, mine = w.on ? null : actors.find((a) => a.archive === shows), there = mine || w.on ? null : [...v.entries.values()].find((x: any) => x.on && x.zone === e.zone && ["object", "child"].includes(x.kind) && x.assets?.[0]?.name === shows) as any; if (!shows) continue;
      const named = (jp: string) => jp === w.name || (!!there && objectOf(jp) === there.row.name); if (mine) { const before = mine.named; Object.assign(mine, { base, files, anims: animationsOf(files), named: (jp: string) => named(jp) || before(jp) }); } else actors.push({ id: `own${i}`, entry: there, model: there ? v.modelName(there) : w.model, castId: -1, named, anims: animationsOf(files), files, base, on: w.on });
    }
    const film = known?.film ? await this.game.peek(`ObjectData/${known.film.file}.arc`).then((d: any) => { const f = d.files.find((x: any) => x.path.split("/").pop().toLowerCase() === `${known.film!.name}.canm`); return f ? { ...parseCANM(f.data), file: known.film!.file, fileName: f.path.split("/").pop().replace(/\.canm$/i, ""), name: known.film!.name, from: known.film!.from, to: known.film!.to, base } : null; }).catch(() => null) : null; if (this.show === now) now.film = film;
    const moves = await this.game.peek("ObjectData/MarioAnime.arc").catch(() => null), mario = moves ? animationsOf(moves.files) : new Map(); if (this.show !== now || !this.cut) return;
    const plan = rehearse(this.cut, { game: this.game.id, actors, mario, say: nameTitle, known: known?.anim, own: !!this.item.own }), places = new Map<string, any>(), place = (n: string) => { if (!places.has(n)) places.set(n, this.place(n)); return places.get(n); };
    const members = actors.filter((a) => plan.actors.has(a.id) || a.on).map((a) => ({ ...a, cues: plan.actors.get(a.id) || [{ at: 0 }], place, films: new Map(a.files.filter((f: any) => /\.canm$/i.test(f.path)).map((f: any) => [f.path.split("/").pop().slice(0, -5).toLowerCase(), f])) })); for (const m of members) for (const [n, f] of m.films as Map<string, any>) try { m.films.set(n, { ...parseCANM((f as any).data), fileName: (f as any).path.split("/").pop().replace(/\.canm$/i, "") }); } catch { m.films.delete(n); }
    // Mario is shown where the scene puts him, where the one stands he plays the scene with, or where the camera looks for him.
    const whole = plan.mario.find((c: any) => c.anim?.whole)?.anim.name, partner = whole && ((known && base) || members.find((m) => m.cues.some((c: any) => c.anim?.whole && c.anim.name === whole))?.entry); now.home = partner || null; const seen = this.item.own || plan.mario.some((c: any) => c.place) || partner || this.cut.rows("camera").some((r: any) => isMario(r.CameraTargetName) && !r.AnimCameraName);
    if (seen) members.push({ id: "mario", who: "mario", entry: null, model: "Mario", cues: plan.mario.length ? plan.mario : [{ at: 0 }], anims: mario, place, home: this.marioAt(0), films: new Map() });
    // Without his cap Mario has another head, a model that is only there while an animation asks for it.
    const his = members.at(-1), bare = seen ? await v.library.get("MarioHair", 0).catch(() => []) : []; if (bare.length) { const files = [...((await this.game.peek("ObjectData/MarioHairAnim.arc").catch(() => null))?.files || [])]; for (const n of await this.#besides("MarioHairAnim")) files.push(...((await this.game.peek(`ObjectData/${n}.arc`).catch(() => null))?.files || [])); const anims = animationsOf(files); if (his.cues.some((c: any) => c.anim && anims.has(c.anim.name))) members.push({ ...his, id: "hair", model: "MarioHair", anims, only: true, on: undefined }); if (this.show !== now) return; }
    if (seen) for (const [model, joint, axis] of [["MarioFace", "Face0", 0], ["MarioHandL", "HandL0", 1], ["MarioHandR", "HandR0", 2]] as const) members.push({ ...his, id: model, model, on: { model: "Mario", joint, axis } });
    now.members = members; now.own = plan.own; this.bump(); if (await this.#stage.load(members, known?.alone ? e.zone : null, known?.gone.length ? [e.zone, known.gone] : null) && this.show === now) { now.ready = true; this.#stage?.moved.clear(); this.bump(); }
  }
  /** Archives with more animations of a model, for the active galaxy only: PeachAnimPeachCastleGalaxy2. */
  async #besides(name: string): Promise<string[]> { const own = `${name}${this.stage?.name || ""}`.toLowerCase(); return (await this.game.list("ObjectData").catch(() => [])).map((e: any) => e.path.replace(/\.arc$/i, "")).filter((n: string) => n.toLowerCase().startsWith(own)); }
  #pairs = new WeakMap<any, Map<any, any[]>>();
  #together(a: any[], b: any[]): any[] { if (!this.#pairs.has(a)) this.#pairs.set(a, new Map()); const m = this.#pairs.get(a)!; if (!m.has(b)) m.set(b, [...a, ...b]); return m.get(b)!; }
  /** The actors on the stage: where they are, who is under a point of the picture. */
  get troupe(): any { return this.#stage; }
  /** The actors as they are at a frame, for the 3D view to draw. */
  acting(frame: number): any { if (!this.show || !this.#stage) return null; this.#stage.frame = frame; return this.#stage; }
  /** What the picture shows for a row of the action track: { anim, guess } | { missing } | { own: true } | null. */
  shownFor(row: any): any { for (const m of this.show?.members || []) for (const c of m.cues) if (c.row === row) return c.missing ? { missing: c.missing } : c.anim ? { anim: m.anims.get(c.anim.name)?.name, guess: !!c.anim.guess } : null; return this.show?.own.some((c) => c.row === row) ? { own: true } : null; }
  curtain() { this.show = null; this.#stage?.clear(); this.#stage = null; const b = this.#before; this.#before = null; if (b && b.stage === ed.stage && ed.scenario === b.now) ed.setScenario(b.star); }
  // A cutscene is looked at in a star it is played in; the star that was chosen before comes back afterwards.
  #before: { stage: any; star: number; now: number } | null = null;
  findStar() {
    const e = this.shown(this.entry), v = this.view; if (!v || !e || e.on !== false) return;
    const n = v.starOf(e); if (!n || n === v.scenario) return;
    if (this.inOpenGalaxy) { this.#before = { stage: ed.stage, star: this.#before?.stage === ed.stage ? this.#before!.star : ed.scenario, now: n }; ed.setScenario(n); }
    else v.setScenario(n);
  }

  /** How much of the picture a wipe covers at a frame: { colour, amount, circle }. */
  wipeAt(frame: number) { let out = { colour: "#000", amount: 0, circle: false }; for (const e of this.cut.events("wipe").filter((x: any) => x.part && x.start <= frame).sort((a: any, b: any) => a.start - b.start)) { const t = e.row.WipeType >= 2 ? 1 : Math.min(1, (frame - e.start) / Math.max(1, e.row.WipeFrame > 0 ? e.row.WipeFrame : 60)); out = { colour: /^白/.test(e.row.WipeName) ? "#fff" : "#000", amount: e.row.WipeType % 2 ? t : 1 - t, circle: /円|クッパ/.test(e.row.WipeName) }; } return out; }

  // ---- Playing
  /** Moves the playhead. A scene that plays goes on from there. */
  seek(frame: number) { this.head = Math.max(0, Math.round(frame)); if (this.playing) { if (this.head >= this.cut.layout().end - 1) this.stop(); else { this.#start(); this.#tune(); } } this.bump(); }
  setSpeed(v: number) { this.speed = v; if (this.playing) this.#start(); this.bump(); }
  setLoopPart(on: boolean) { this.loopPart = on; if (this.playing) this.#start(); this.bump(); }
  stepPart(dir: -1 | 1) {
    if (!this.cut) return; const parts = this.cut.layout().parts; if (!parts.length) return;
    const cur = this.partAt(), idx = cur ? cur.index : 0;
    const target = dir < 0 && cur && this.head > cur.start + (this.playing ? 30 : 5) ? cur : parts[Math.max(0, Math.min(parts.length - 1, idx + dir))];
    if (target) { this.select("time", target.row); this.seek(target.start); }
  }
  toggle() { if (this.playing) this.stop(); else this.play(); }
  stop() { this.#until = 0; if (!this.playing) return; this.playing = false; cancelAnimationFrame(this.#raf); player.stop(); this.bump(); }
  /** Plays only up to a frame: to look at one shot. */
  playTo(end: number) { this.#until = end; this.play(); }
  #until = 0;
  #run = { from: 0, clock: 0, last: 0, quiet: Infinity, lo: 0, end: 0, loop: false, stamp: -1 };
  // The clock starts at the playhead: when the scene begins to play, and again when something moves the playhead or changes the scene on the way.
  #start() {
    const l = this.cut.layout(), part = this.loopPart ? this.partAt() : null, lo = part ? part.start : 0, hi = part ? part.start + Math.max(1, part.length) : l.end; if (this.head >= hi - 1 || this.head < lo) this.head = lo;
    const stop = part ? undefined : l.parts.filter((p: any) => p.row.SuspendFlag > 0).map((p: any) => p.start + p.length).find((s: number) => s > this.head); this.#run = { from: this.head, clock: performance.now(), last: this.head - 1, quiet: Infinity, lo, end: this.#until > this.head && !part ? Math.min(stop ?? hi, this.#until) : stop ?? hi, loop: !!part, stamp: ed.game.history.version }; if (this.#until <= this.head) this.#until = 0;
  }
  // After a jump: the music that has started by then and not faded out, from where it would be.
  #tune() {
    let due: { id: string; at: number } | null = null; for (const e of this.cut.events("sound").filter((e: any) => e.part && e.start < this.head).sort((a: any, b: any) => a.start - b.start)) { const r = e.row; if (r.BgmWipeoutFrame >= 0) { if (e.start + r.BgmWipeoutFrame > this.head) this.#run.quiet = e.start + r.BgmWipeoutFrame; else due = null; } if (r.Bgm) { due = { id: r.Bgm, at: e.start }; this.#run.quiet = Infinity; } }
    if (!due) { player.stop(); return; } if (player.playing && String(player.id).endsWith(due.id)) return; const at = (this.head - due.at) / 60; void listen(due.id).then(() => { if (!this.playing) player.stop(); else if (player.playing && at < player.length) player.seek(at); });
  }
  play() {
    if (!this.cut) return; this.#start(); this.playing = true;
    const step = () => {
      if (!this.playing) return; if (this.#run.stamp !== ed.game.history.version) this.#start(); const run = this.#run, l = this.cut.layout(), f = Math.min(run.end, run.from + (performance.now() - run.clock) * 0.06 * this.speed);
      for (const e of this.cut.events("sound", l)) if (e.part && e.start > run.last && e.start <= f) { const r = e.row; if (r.BgmWipeoutFrame >= 0) run.quiet = e.start + r.BgmWipeoutFrame; if (r.Bgm) { run.quiet = Infinity; if (!player.playing || !String(player.id).endsWith(r.Bgm)) void listen(r.Bgm); } for (const s of [r.SystemSe, r.ActionSe]) if (s) void this.playEffect(s); }
      if (f >= run.quiet) { player.stop(); run.quiet = Infinity; } run.last = f; this.head = f;
      if (f >= run.end) {
        if (run.loop) { Object.assign(run, { from: run.lo, clock: performance.now(), last: run.lo - 1 }); this.head = run.lo; this.bump(); this.#raf = requestAnimationFrame(step); return; }
        this.playing = false; this.head = Math.round(run.end); if (run.end >= l.end || this.#until) player.stop(); if (this.#until) this.head--; this.#until = 0; this.bump(); return;
      }
      this.bump(); this.#raf = requestAnimationFrame(step);
    }; this.bump(); this.#raf = requestAnimationFrame(step);
  }
  async sounds() { return (this.#sounds ??= await new Sounds(this.game).load()); }
  async playEffect(name: string) { try { const s = await this.sounds(), e = s.effects.find((x: any) => x.name.toLowerCase() === name.toLowerCase()); if (!e?.waves?.length) return false; const w = await s.sound(e.waves[0]); oneShot(w.pcm, w.rate); return true; } catch (e) { console.warn("Sound", e); return false; } }

  // ---- Changes
  edit(label: string, fn: () => any, key?: string, more: any[] = []) { try { return ed.edit(label, [...this.cut.targets, ...more], fn, key); } catch (e) { ed.fail("The cutscene could not be changed", e); return null; } }
  set(kind: Kind, row: any, values: any, key?: string, label = "Change the cutscene") { this.edit(label, () => Object.assign(row, values), key); }
  /** Selects something on the time line, or nothing. */
  select(kind: Kind | null, row: any = null) { this.sel = kind ? { kind, row } : null; this.who = null; this.bump(); }
  /** Selects somebody of the scene instead of one thing they do. */
  selectWho(id: string | null) { this.sel = null; this.who = id; this.bump(); }
  /** A view that is being tried in the picture, instead of the one of the shot. */
  framing: any = null;
  frameWith(view: any) { this.framing = view; this.bump(); }
  // Small pictures of the shots, drawn one at a time while nothing else is going on.
  #small = new Map<any, { key: string; canvas: HTMLCanvasElement }>(); #drawing = 0;
  smallOf(row: any): HTMLCanvasElement | null { return this.#small.get(row)?.canvas || null; }
  /** Draws the small pictures that are out of date: of the shots, or of the steps (steps). Returns how to stop. */
  drawSmall(steps = false): () => void {
    const job = ++this.#drawing, go = () => {
      if (job !== this.#drawing) return; if (this.playing || this.framing || this.#stage?.moved.size || this.#stage?.trial) { setTimeout(go, 400); return; }
      const v = this.view; if (!v || !this.cut || !this.show?.ready) return; const key = `${this.item.id}|${ed.game.history.version}|${v.scenario}|${this.previewPending}`, next = (steps ? this.cut.layout().parts : this.cut.events("camera").filter((e: any) => e.part)).find((e: any) => this.#small.get(e.row)?.key !== key); if (!next) return;
      const canvas = this.#small.get(next.row)?.canvas || document.createElement("canvas"); canvas.width = steps ? 384 : 128; canvas.height = steps ? 216 : 72; const at = next.start + Math.min(Math.max(0, next.length - 1), steps ? Math.max(24, this.glideOf(this.shotAt(next.start).event)) : 24), view = steps ? this.seen(at).view : this.shotAt(at).view;
      if (view) { v.lookInto(canvas, view, this.acting(at)); this.acting(this.head); } else canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height); this.#small.set(next.row, { key, canvas }); this.bump(); setTimeout(go, 30);
    };
    const t = setTimeout(go, steps ? 500 : 350); return () => { clearTimeout(t); this.#drawing++; };
  }
  /** Draws the picture again, though the playhead did not move. */
  redraw() { this.previewStamp++; this.bump(); }
  #trying = 0;
  /** Goes on drawing while somebody tries an animation. */
  watchTrial() { cancelAnimationFrame(this.#trying); const step = () => { this.redraw(); if (this.#stage?.trial) this.#trying = requestAnimationFrame(step); }; step(); }
  get selected() { const s = this.sel; return s && this.cut?.rows(s.kind).includes(s.row) ? s : null; }
  /** The part under the playhead, or the last one. */
  partAt(frame = this.head) { const l = this.cut.layout(); return l.parts.find((p: any) => frame >= p.start && frame < p.start + p.length) || l.parts.at(-1) || null; }
  /** Which part or sub-part a new event should attach to: the selected one (or its owner), otherwise the one under the playhead. */
  targetPartName(): string | null {
    const s = this.selected;
    if (s?.kind === "time") return s.row.PartName;
    if (s?.kind === "subpart") return s.row.SubPartName;
    if (s && s.row.PartName) return s.row.PartName;
    return this.partAt()?.name || null;
  }
  addPart(at?: number) { const l = this.cut.layout(), i = at ?? (this.partAt()?.index ?? l.parts.length - 1) + 1, row = this.edit("Add a step", () => this.cut.addPart(i)); if (row) { this.select("time", row); this.seek(this.cut.layout().parts[i].start); } }
  addSub(main?: string, offset?: number) {
    const l = this.cut.layout(), p = main ? l.parts.find((x: any) => x.name === main) : this.partAt(); if (!p) return;
    const step = offset ?? Math.max(0, Math.min(Math.round(this.head - p.start), p.length));
    const row = this.edit("Add a delay", () => this.cut.addSub(p.name, step)); if (row) this.select("subpart", row);
  }
  add(kind: Kind, part?: string, values: any = {}) {
    if (!part) { this.addAt(kind, this.head, values); return; }
    let make: any = null, cams: any = null;
    // A camera of a part is a camera of the zone with a special name: it starts from what the 3D view shows.
    if (kind === "camera" && this.cameras && !this.cameras.rows.some((r: any) => r.id === this.cameraId(part))) { cams = this.cameras; const m = this.marioAt(this.head), v = ed.viewport?.pose(); if (m && v) { const s = { mario: new THREE.Vector3().setFromMatrixPosition(m.world), up: new THREE.Vector3(0, 1, 0).transformDirection(m.pose), front: new THREE.Vector3(0, 0, 1).transformDirection(m.pose), zone: m.zm }; make = { ...retype(newShot(cams), "CAM_TYPE_POINT_FIX", s, v.eye, v.target), id: this.cameraId(part) }; } else cams = null; }
    const row = this.edit(`Add to the cutscene`, () => { if (make) cams.rows.push(make); return this.cut.add(kind, { PartName: part, ...values }); }, undefined, cams ? [cams] : []); if (row) this.select(kind, row);
  }
  /** Adds an event at any frame on the timeline (creating/reusing a sub-part automatically if mid-part). */
  addAt(kind: Kind, frame = this.head, values: any = {}) {
    const cams = kind === "camera" ? this.cameras : null;
    const m = kind === "camera" ? this.marioAt(frame) : null, v = kind === "camera" ? ed.viewport?.pose() : null;
    const row = this.edit(`Add ${kind} to the cutscene`, () => {
      const partName = this.cut.partForFrame(frame);
      if (kind === "camera" && cams && !cams.rows.some((r: any) => r.id === this.cameraId(partName)) && m && v) {
        const s = { mario: new THREE.Vector3().setFromMatrixPosition(m.world), up: new THREE.Vector3(0, 1, 0).transformDirection(m.pose), front: new THREE.Vector3(0, 0, 1).transformDirection(m.pose), zone: m.zm };
        cams.rows.push({ ...retype(newShot(cams), "CAM_TYPE_POINT_FIX", s, v.eye, v.target), id: this.cameraId(partName) });
      }
      return this.cut.add(kind, { PartName: partName, ...values });
    }, undefined, cams ? [cams] : []);
    if (row) this.select(kind, row);
  }
  /** Moves an event freely to any frame on the timeline. */
  moveEvent(kind: Kind, row: any, frame: number, key?: string) {
    const cams = kind === "camera" ? this.cameras : null;
    this.edit("Move event", () => this.cut.moveEventToFrame(kind, row, frame, cams, this.demo), key, cams ? [cams] : []);
  }
  /** Moves an event to another main part, preserving its relative offset inside that part. */
  moveEventToPart(kind: Kind, row: any, partName: string) {
    const cams = kind === "camera" ? this.cameras : null;
    this.edit("Move to another step", () => this.cut.moveEventToPart(kind, row, partName, cams, this.demo), undefined, cams ? [cams] : []);
  }
  /** Resets a clip's custom length back to match its main part. */
  resetEventLength(kind: Kind, row: any) {
    const cams = kind === "camera" ? this.cameras : null;
    this.edit("Match the length of the step", () => this.cut.resetEventLength(kind, row, cams, this.demo), undefined, cams ? [cams] : []);
  }
  /** Resizes any part, sub-part or event clip on the timeline. */
  resizeItem(kind: Kind, row: any, length: number, key?: string) {
    const len = Math.max(1, Math.round(length));
    if (kind === "time") { this.set("time", row, { TotalStep: len }, key, "Length of a step"); return; }
    if (kind === "subpart") { this.set("subpart", row, { SubPartTotalStep: len }, key, "Length of a delay"); return; }
    if (kind === "camera" && !row.AnimCameraName) {
      const l = this.cut.layout(), cams = this.cut.events("camera", l).filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start);
      const cur = cams.find((e: any) => e.row === row), next = cur && cams.find((e: any) => e.start > cur.start);
      if (!cur || !next) return;
      const afterNext = cams.find((e: any) => e.start > next.start);
      const maxStart = Math.max(cur.start + 1, (afterNext ? afterNext.start : l.total) - 1);
      this.moveEvent("camera", next.row, Math.max(cur.start + 1, Math.min(maxStart, cur.start + len)), key);
      return;
    }
    const cams = kind === "camera" ? this.cameras : null;
    this.edit("Length of a clip", () => this.cut.resizeEvent(kind, row, len, cams, this.demo), key, cams ? [cams] : []);
  }
  /** Nudges the length of whatever is selected by `delta` frames. */
  nudgeLength(delta: number) {
    const s = this.selected; if (!s) return;
    const l = this.cut.layout();
    if (s.kind === "time") { this.resizeItem("time", s.row, Math.max(1, s.row.TotalStep + delta)); return; }
    if (s.kind === "subpart") { this.resizeItem("subpart", s.row, Math.max(1, s.row.SubPartTotalStep + delta)); return; }
    if (s.kind === "wipe") { if (s.row.WipeType < 2) this.resizeItem("wipe", s.row, Math.max(1, (s.row.WipeFrame > 0 ? s.row.WipeFrame : 60) + delta)); return; }
    const ev = this.cut.events(s.kind, l).find((e: any) => e.row === s.row);
    if (ev) this.resizeItem(s.kind, s.row, Math.max(1, ev.length + delta));
  }
  duplicateSelected() {
    const s = this.selected; if (!s) return;
    if (s.kind === "time") {
      const p = this.cut.layout().parts.find((x: any) => x.row === s.row); if (!p) return;
      const row = this.edit("Duplicate a step", () => this.cut.duplicatePart(p));
      if (row) { this.select("time", row); const np = this.cut.layout().parts.find((x: any) => x.row === row); if (np) this.seek(np.start); }
    } else if (s.kind !== "subpart") {
      const row = this.edit("Duplicate event", () => this.cut.duplicateEvent(s.kind, s.row));
      if (row) this.select(s.kind, row);
    }
  }
  remove(kind: Kind, row: any) {
    const cams = this.cameras, part = kind === "time" ? row.PartName : kind === "subpart" ? row.SubPartName : null;
    this.edit("Delete from the cutscene", () => { if (part !== null) this.cut.removePart(part, cams, this.demo); else this.cut.remove(kind, row); }, undefined, part !== null && cams ? [cams] : []);
    if (this.sel?.row === row) this.select(null);
  }
  removeSelected() { const s = this.selected; if (s) this.remove(s.kind, s.row); }
  rename(old: string, name: string) { name = name.trim(); if (!name || name === old) return; if (this.cut.names().has(name)) { ed.fail("The name is taken", new Error("Another step of this cutscene has this name.")); return; } const cams = this.cameras; this.edit("Rename a step", () => this.cut.rename(old, name, cams, this.demo), undefined, cams ? [cams] : []); }
  split() { const p = this.partAt(), at = Math.round(this.head - (p?.start || 0)); if (!p || at < 1 || at >= p.length) return; const row = this.edit("Cut a step in two", () => this.cut.split(p, at)); if (row) this.select("time", row); }
  /** Updates fields on this cutscene's DemoGroup row in the open galaxy (e.g. SW_APPEAR, DemoSkip). */
  setEntry(values: any, label = "Change cutscene", key?: string) {
    const e = this.entry; if (!this.inOpenGalaxy || !e) return;
    ed.edit(label, [e.table], () => Object.assign(e.row, values), key);
    this.bump();
  }
  /** Links an object in the open galaxy to this cutscene (DemoGroupId). */
  addActor(item: any) {
    const e = this.entry; if (!this.inOpenGalaxy || !e || !item) return;
    ed.edit("Add actor to cutscene", [item.table], () => { item.row.DemoGroupId = e.row.l_id; });
    ed.viewport?.sync(); this.bump();
  }
  /** Unlinks an object in the open galaxy from this cutscene. */
  removeActor(item: any) {
    if (!this.inOpenGalaxy || !item) return;
    ed.edit("Remove actor from cutscene", [item.table], () => { item.row.DemoGroupId = -1; });
    ed.viewport?.sync(); this.bump();
  }
  /** After a change of a flight in the 3D view: the lists of flights and the picture are made again. */
  invalidateAnims() { this.animStamp++; this.redraw(); }
  /** Opens this cutscene's galaxy in the 3D editor if it is not open yet, and waits until the viewport is ready. */
  async #ensureOpenGalaxy(): Promise<boolean> {
    if (!this.inOpenGalaxy) {
      const target = this.previewStageName();
      if (!target) { toast.error("Open the galaxy where this cutscene plays first"); return false; }
      await ed.openStage(target);
      if (!this.inOpenGalaxy) { toast.error("This cutscene is not placed in that galaxy"); return false; }
    }
    if (!ed.viewport) {
      ed.setWorkspace("level");
      for (let i = 0; i < 30 && !ed.viewport; i++) await new Promise((r) => requestAnimationFrame(r));
    }
    if (!ed.viewport) return false;
    await this.gather().catch(() => {});
    return true;
  }
  /** Where the keyframes of a camera are told from that is kept with somebody. */
  anchorOf(at: any): { matrix: THREE.Matrix4 | null; invMatrix: THREE.Matrix4 | null } {
    if (!at?.pose || !at?.world) return { matrix: null, invMatrix: null };
    const matrix = new THREE.Matrix4().extractRotation(at.pose).setPosition(new THREE.Vector3().setFromMatrixPosition(at.world));
    return { matrix, invMatrix: matrix.clone().invert() };
  }
  /** The model of the level that is kept in an archive: it moves while a flight of that archive is changed. */
  #modelOf(archive: string) { for (const e of ed.viewport?.entries.values() || []) if (e.assets?.[0]?.name?.toLowerCase() === archive.toLowerCase()) return e.assets[0]; return null; }
  /** Opens a built-in game camera flight (.canm inside a boss/actor archive) in the 3D keyframe editor. */
  async editBuiltInFlight(film: { name: string; source: string; start: number; end: number }, atFrame = this.head) {
    if (!(await this.#ensureOpenGalaxy())) return;
    const doc = await ed.game.archive(`ObjectData/${film.source}.arc`).catch(() => null);
    if (!doc) { toast.error(`Archive ObjectData/${film.source}.arc could not be opened`); return; }
    const wanted = `${film.name.replace(/\.canm$/i, "")}.canm`.toLowerCase();
    const f = doc.files.find((x: any) => x.path.split("/").pop().toLowerCase() === wanted);
    if (!f) { toast.error(`${film.name}.canm was not found in ${film.source}.arc`); return; }
    let anchor: any = null;
    if (this.show?.film && String(this.show.film.file).toLowerCase() === film.source.toLowerCase()) anchor = this.show.film.base;
    if (!anchor) {
      const m = (this.show?.members || []).find((x: any) => String(x.archive || x.model.split("|")[0]).toLowerCase() === film.source.toLowerCase());
      if (m) anchor = this.#moved(m.entry, atFrame, m) || m.base;
    }
    const { matrix, invMatrix } = this.anchorOf(anchor);
    intro.openCutsceneFlight({
      title: `${spaced(film.name.replace(/\.canm$/i, ""))}.canm`,
      subtitle: `ObjectData/${film.source}.arc`,
      actor: this.#modelOf(film.source),
      doc,
      path: f.path,
      matrix,
      invMatrix,
      initialFrame: Math.max(0, Math.round(atFrame - film.start)),
      onChange: () => this.invalidateAnims(),
      onDone: () => { this.invalidateAnims(); ed.setWorkspace("cutscenes", { again: true }); },
    });
  }
  /** Finds the archive holding a Camera.bcsv row's AnimCameraName and opens it in the 3D keyframe editor. */
  async editRowFlight(row: any, atFrame = this.head) {
    const raw = String(row?.AnimCameraName || "").trim();
    if (!raw) return;
    if (!(await this.#ensureOpenGalaxy())) return;
    const wanted = `${raw.replace(/\.canm$/i, "")}.canm`.toLowerCase();
    const obj = isMario(row.CameraTargetName) ? null : (objectOf(row.CameraTargetName) || row.CameraTargetName);
    const model = obj ? modelNameOf(obj) : null;
    const candidates = [...new Set([obj, model, obj && `${obj}Anim`, model && `${model}Anim`, ...(this.show?.members || []).map((m: any) => m.archive || m.model?.split("|")[0])].filter(Boolean))] as string[];
    let doc: any = null, file: any = null, archive = "";
    for (const name of candidates) {
      const d = await ed.game.archive(`ObjectData/${name}.arc`).catch(() => null);
      const f = d?.files.find((x: any) => x.path.split("/").pop().toLowerCase() === wanted);
      if (d && f) { doc = d; file = f; archive = name; break; }
    }
    if (!doc || !file) { toast.error(`${raw} was not found in the target object's archive`); return; }
    const l = this.cut.layout(), ev = this.cut.events("camera", l).find((e: any) => e.row === row);
    const startFrame = ev ? ev.start : 0;
    const target = isMario(row.CameraTargetName) ? null : this.#moved(this.actor(row.CameraTargetName, row.CameraTargetCastID), atFrame);
    const anchor = target || this.marioAt(atFrame);
    const { matrix, invMatrix } = this.anchorOf(anchor);
    const initialFrame = Math.max(0, Math.round(atFrame - startFrame));
    intro.openCutsceneFlight({
      title: `${spaced(raw.replace(/\.canm$/i, ""))}.canm`,
      subtitle: `ObjectData/${archive}.arc`,
      actor: this.#modelOf(archive),
      doc,
      path: file.path,
      matrix,
      invMatrix,
      initialFrame,
      onChange: () => this.invalidateAnims(),
      onDone: () => { this.invalidateAnims(); ed.setWorkspace("cutscenes", { again: true }); },
    });
  }
  /** Switches to the 3D view to place a trigger area (SwitchArea / SwitchCube) wired straight to this cutscene. */
  placeTriggerArea() {
    const e = this.entry, v = ed.viewport;
    if (!this.inOpenGalaxy || !e || !ed.stage || !v) return;
    const zone = e.zone, inst = zone.instances[0]; if (!inst) return;
    const sw = e.row.SW_APPEAR >= 0 ? e.row.SW_APPEAR : freeSwitch(ed.stage, zone);
    const areaName = this.game.id === "smg2" ? "SwitchArea" : "SwitchCube";
    const title = e.row.DemoName || this.item?.sheet || "cutscene";
    ed.setWorkspace("level");
    void ed.startPlacing("area", areaName, { SW_A: sw, scale_x: 1, scale_y: 1, scale_z: 1 }, false, {
      hint: `Click where Mario should walk to start "${title}" (Switch ${sw})`,
      put: (spot: any) => {
        const zm = v.instanceMatrix(inst), where = v.placeValues(spot.point, spot.normal, zm);
        const rows = ed.addItems(
          [{ kind: "area", zone: zone.name, layer: "Common", values: { name: areaName, ...where, scale_x: 1, scale_y: 1, scale_z: 1, SW_A: sw } }],
          "Add cutscene trigger area",
          e.row.SW_APPEAR === sw ? null : { targets: [e.table], fn: () => { e.row.SW_APPEAR = sw; } },
        );
        v.sync();
        if (!v.show.area) v.setShow("area", true);
        v.select(rows.map((r: any) => v.keyOfRow(r)));
        this.bump(); ed.setWorkspace("cutscenes", { again: true });
        toast.success("The scene starts when Mario walks in there", { description: "The area can be moved and resized in the 3D view.", action: { label: "Show it", onClick: () => { ed.setWorkspace("level"); v.focus(); } } });
      },
    });
  }
  /** Moves a step to another place in the scene. */
  moveStep(from: number, to: number) { if (from !== to && to >= 0 && to < this.cut.layout().parts.length) this.edit("Move a step", () => this.cut.movePart(from, to)); }
  /** Whether a scene of the open zones, or in Galaxy 1 of the game, has this name already. */
  taken(name: string, zone: string | null = this.entry?.zone.name || null, but: any = null) { return (this.list || []).some((c) => c !== but && c.sheet.toLowerCase() === name.toLowerCase() && (!c.zone || c.zone === zone)); }
  /** Every table that belongs to a scene made here. */
  #own() { const zones = [...new Set(this.groups.map((g) => g.zone))] as any[], names = new Set(["player", "action"].flatMap((k) => this.cut.rows(k).map((r: any) => r.PosName)).filter((n: string) => n?.startsWith(placePrefix(this.item.sheet)))), places = zones.flatMap((z) => z.items("pos")).filter((i: any) => names.has(i.row.PosName)) as any[]; return { zones, places, cameras: zones.map((z) => z.cameras).filter(Boolean) as any[] }; }
  /** Gives a scene made here another name. Its entry, its cameras and the places set in the picture follow. */
  async renameScene(title: string) {
    title = title.trim(); const sheet = sheetName(title), item = this.item; if (!this.inOpenGalaxy || !item?.own || !title || title === this.demo) return false;
    if (!sheet) { ed.fail("The scene keeps its name", new Error("Use letters or digits.")); return false; } if (this.taken(sheet, this.entry.zone.name, item)) { ed.fail("The name is taken", new Error("Another scene is called so already.")); return false; }
    const { places, cameras } = this.#own(), was = `e:${this.demo}[`, now = `e:${title}[`, before = placePrefix(item.sheet), after = placePrefix(sheet), groups = this.groups, zone = item.zone;
    const done = this.edit("Rename the cutscene", () => {
      for (const k of ["player", "action"]) for (const r of this.cut.rows(k)) if (places.some((i) => i.row.PosName === r.PosName)) r.PosName = after + r.PosName.slice(before.length); for (const i of places) i.row.PosName = after + i.row.PosName.slice(before.length);
      for (const c of cameras) for (const r of c.rows) if (String(r.id).startsWith(was)) r.id = now + r.id.slice(was.length); for (const g of groups) Object.assign(g.row, { DemoName: title, TimeSheetName: sheet }); if (sheet !== item.sheet) renameCutscene(this.cut, sheet); return true;
    }, undefined, [...new Set([...places.map((i) => i.table), ...cameras, ...groups.map((g) => g.table)])]);
    if (!done) return false; this.#tidied = ed.game.history.version; ed.viewport?.sync(); if (sheet !== item.sheet) await this.refresh(sheet, zone); else this.bump(); return true;
  }
  /** Takes a scene made here out of the game, with all that is only there for it. */
  deleteScene() {
    const item = this.item, e = this.entry; if (!this.inOpenGalaxy || !item?.own || !e) return; const { places, cameras } = this.#own(), groups = this.groups, cast = this.cast, was = `e:${this.demo}[`, sw = e.row.SW_APPEAR;
    // The areas that only start this scene go with it.
    const uses = sw >= 0 ? switchUses(ed.stage).filter((u: any) => u.id === sw && u.item.row !== e.row && (u.scope === "*" || u.scope === e.zone.name)) : [], areas = uses.every((u: any) => u.item.kind === "area" && u.role === "sets") ? uses.map((u: any) => u.item) : [], helpers = cast.filter((i) => unseen(i.row)), gone = [...groups, ...places, ...areas, ...helpers];
    // The keyframes of its moving cameras, in the files that are open.
    const last = (p: string) => p.split("/").pop()!.toLowerCase(), films = new Set(this.cut.rows("camera").map((r: any) => String(r.AnimCameraName || "").toLowerCase()).filter((n: string) => n.startsWith(`${placePrefix(item.sheet)}cam`.toLowerCase()))), docs = films.size ? ([...ed.game.docs.values()] as any[]).filter((d) => d?.files?.some?.((f: any) => films.has(last(f.path)))) : [];
    this.edit("Delete the cutscene", () => { for (const d of docs) for (const f of [...d.files]) if (films.has(last(f.path))) d.removeFile(f.path); for (const i of cast) i.row.DemoGroupId = -1; for (const i of gone) i.table.rows = i.table.rows.filter((r: any) => r !== i.row); for (const c of cameras) c.rows = c.rows.filter((r: any) => !String(r.id).startsWith(was)); dropCutscene(this.cut); }, undefined, [...new Set([...gone, ...cast].map((i) => i.table)), ...cameras, ...docs]);
    ed.viewport?.sync(); this.tidy(); toast(`${e.row.DemoName || item.sheet} is deleted`, { action: { label: "Undo", onClick: () => ed.undo() } });
  }
  /** The tables of a new cutscene and its entry in the open galaxy. around: the one Mario comes near to start it. */
  async create({ name, title, zone, like, template = "empty", trigger = "manual", around = null }: { name: string; title: string; zone: string; like?: any; template?: string; trigger?: "near" | "area" | "switch" | "manual"; around?: any }) {
    const v2 = this.game.id === "smg2", z = ed.stage.zones.get(zone), path = v2 ? `StageData/${zone}/${zone}Demo.arc` : "ObjectData/DemoSheet.arc"; let doc = await this.game.archive(path); if (!doc) doc = this.game.createArchive(path, { root: "Stage", compressed: true, keepSync: false, files: [], folders: ["csv"] });
    const from = like && (await Cutscene.open(this.game, like)), start = z.items("start")[0]?.row, at = start ? { pos_x: start.pos_x, pos_y: start.pos_y, pos_z: start.pos_z } : { pos_x: 0, pos_y: 0, pos_z: 0 };
    const twin = like && [...ed.stage.zones.values()].flatMap((x: any) => x.items("demo")).find((i: any) => i.zone === z && i.row.name !== "DemoSubGroup" && String(i.row.TimeSheetName).toLowerCase() === like.sheet.toLowerCase()), was = twin && `e:${twin.row.DemoName}[`, cams = was ? (z.cameras?.rows || []).filter((c: any) => String(c.id).startsWith(was)) : []; // in the same zone its cameras can be used too
    const near = trigger === "near" && around, sw = trigger === "switch" || near ? freeSwitch(ed.stage, z) : -1, r = around?.row;
    ed.addItems([{ kind: "demo", zone, layer: "Common", values: { name: "DemoGroup", DemoName: title || name, TimeSheetName: name, ...at, SW_APPEAR: sw, SW_DEAD: -1, SW_A: -1, SW_B: -1, DemoSkip: -1 } }, ...(near ? [{ kind: "area", zone, layer: "Common", values: { name: v2 ? "SwitchArea" : "SwitchCube", pos_x: r.pos_x, pos_y: r.pos_y, pos_z: r.pos_z, dir_x: r.dir_x, dir_y: r.dir_y, dir_z: r.dir_z, scale_x: 1, scale_y: 0.6, scale_z: 1, SW_A: sw } }] : [])], "New cutscene", { targets: [doc, ...(cams.length ? [z.cameras] : [])], fn: () => { for (const c of cams) z.cameras.rows.push({ ...c, id: `e:${title || name}[${String(c.id).slice(was.length)}` }); createCutscene(this.game, doc, name, from, template); } }); ed.viewport?.sync(); await this.refresh(name, v2 ? zone : null);
  }
}
export const scene = new Scene();
export { TRACKS };
export function useScene() { React.useSyncExternalStore(ed.subscribe, () => ed.version); React.useSyncExternalStore(scene.subscribe, () => scene.version); return scene; }
if (typeof window !== "undefined") (globalThis as any).scene = scene;
