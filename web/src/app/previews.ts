// Pictures of galaxies and objects, drawn from the person's own game files by the same 3D view the
// editor uses while nothing else is going on, and kept on disk for the next time. Those in sight come first; with time
// to spare the rest of the list is made too, so that it is there when it is scrolled to.
import { dialogs } from "./dialogs-store";
import * as React from "react";
import { api, disk } from "../../js/api.js";
import { Game } from "../../js/core/game.js";
import { openStage } from "../../js/core/stage.js";
import { openLighting } from "../../js/core/lights.js";
import { ModelLibrary } from "../../js/editor/library.js";
import { Viewport } from "../../js/editor/viewport.js";
import { colorFrame } from "../../js/data/object-models.js";
import { ed } from "./editor";

type Kind = "galaxy" | "object";
type Job = { key: string; kind: Kind; name: string; look: number; wanted: number; /** Nobody shows it any more. */ gone?: boolean };
// Reading the disk, and drawing: while the graphics card prepares one object, the next ones are read.
const READS = 12, DRAWS = 5, SPARE_DRAWS = 2;
const urls = new Map<string, string | null>(), jobs = new Map<string, Job>(), active = new Set<string>(), absent = new Set<string>(), listeners = new Set<() => void>();
let running = false, view: any = null, game: any = null, library: any = null, objects: any = null, count = 0, stamp: any = null, ahead: Job[] = [], last = "", nudge = () => {};
const emit = () => { for (const f of [...listeners]) f(); }, subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, galaxiesLeft = () => { let n = 0; for (const j of jobs.values()) if (j.kind === "galaxy") n++; return n; };
export const previewState = { get left() { return galaxiesLeft(); }, get paused() { return ed.settings.previews === false; } };

/** look: the colour of an object that has several. */
const keyOf = (kind: Kind, id: string, look = 0) => {
  const g = ed.game, prefix = `${g.id}${g.region}`.replace(/\W/g, ""), low = id.toLowerCase(), name = look ? `${id}_c${look}` : id;
  // What is not saved yet is drawn from the open mod and not kept.
  const open = kind === "object" && g.docs.get(`objectdata/${low}.arc`); if (open?.dirty && open.files?.length) return `now/${name}_${open.revision}`;
  // A galaxy or object changed by the mod has its own picture, made again when those files change.
  const own: string[] | null = !ed.mod ? null : kind === "object" ? (g.modFiles.has(`objectdata/${low}.arc`) ? [`objectdata/${low}.arc`] : []) : [...g.modFiles].filter((p: any) => p.startsWith(`stagedata/${low}`));
  if (!own?.length) return `${prefix}/${kind}_${name}`;
  let mark = 0; for (const p of own) { const f = g.overlay?.files.get(p); for (const c of `${p}|${f?.size}|${f?.time || ed.previewStamp}`) mark = (Math.imul(mark, 31) + c.charCodeAt(0)) >>> 0; } return `mod_${ed.mod!.info.id.replace(/\W/g, "")}_${prefix}/${kind}_${name}_${mark.toString(36)}`;
};
/** Another reader of the open game: what is saved, apart from what is being changed. */
export function freshGame(): any { const g = ed.game, x: any = new Game({ id: g.id, region: g.region, root: g.root, overlay: g.overlay, spare: g.spare, disk } as any); x.modFiles = g.modFiles; x.engine = g.engine; return x; }
const outdated = () => { const g = ed.game; return !game || game.root !== g.root || game.overlay !== g.overlay || game.spare !== g.spare || count > 5; };
/** Only while nothing is being drawn: it may put another game in the place of this one. */
function engine() {
  if (!view) { const box = document.createElement("div"); box.style.cssText = "position:fixed;left:-2000px;top:0;width:640px;height:300px;visibility:hidden"; document.body.appendChild(box); view = new Viewport(box, { still: true }); view.resize(); for (const k of Object.keys(view.show)) view.show[k] = ["object", "mappart", "child", "start"].includes(k); }
  if (outdated()) { library?.dispose(); game = freshGame(); library = new ModelLibrary(game); objects = new ModelLibrary(game); count = 0; stamp = null; }
}
/** The files of the game are listed once, and again when some were saved. */
function current() { const g = ed.game; if (game.modFiles !== g.modFiles || stamp !== ed.previewStamp) { game.modFiles = g.modFiles; game.listing.clear(); stamp = ed.previewStamp; } game.engine = g.engine; return game; }
// Inside a galaxy the pictures wait for a moment in which nothing is being done.
let touched = 0; for (const type of ["pointermove", "pointerdown", "wheel", "keydown"]) window.addEventListener(type, () => { touched = performance.now(); }, { capture: true, passive: true });
const quiet = (ms: number) => performance.now() - touched > ms, busy = (kind: Kind) => !!ed.busy || (ed.workspace === "level" && !!ed.stage && (ed.loadingModels > 0 || (kind === "galaxy" && !quiet(dialogs.stack.some((d) => d.kind === "addZone") ? 250 : 2500))));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function drawObject(job: Job): Promise<HTMLCanvasElement | null> {
  const assets = await (job.key.startsWith("now/") ? ed.library : objects).copies(job.name, job.look); try { return assets.length ? await view.portrait(assets) : null; } finally { view.keepPrograms(assets); assets.forEach((a: any) => a.dispose()); }
}
async function drawGalaxy(job: Job): Promise<HTMLCanvasElement | null> {
  const g = game; count++; view.resize();
  const stage: any = await openStage(g, job.name, null); view.setLighting(null); view.scenario = stage.scenarios?.rows[0]?.ScenarioNo || 0; view.setStage(stage, library);
  view.setLighting(await openLighting(g, stage));
  await view.whenLoaded(); view.frameAll(); view.fly.finish(); view.markRoot.visible = false;
  for (const set of view.instanced.values()) if (set.asset.animated) set.asset.update(60);
  view.render(); const c = document.createElement("canvas"); c.width = 640; c.height = 300; c.getContext("2d")!.drawImage(view.canvas, 0, 0, 640, 300);
  g.docs.clear(); return c;
}
const done = (job: Job, blob: Blob | null) => { urls.set(job.key, blob ? URL.createObjectURL(blob) : null); jobs.delete(job.key); active.delete(job.key); emit(); nudge(); };
/** Looks for it on the disk, where it costs next to nothing. */
async function read(job: Job) { const saved = job.key.startsWith("now/") ? null : await api.preview(job.key).catch(() => null); if (saved) return done(job, saved); absent.add(job.key); active.delete(job.key); if (job.gone) jobs.delete(job.key); }
async function draw(job: Job) {
  try {
    if (job.kind === "galaxy" && previewState.paused) return done(job, null); const c = await (job.kind === "galaxy" ? drawGalaxy(job) : drawObject(job));
    if (!c) return done(job, null); // the next one does not wait until this is packed and written
    c.toBlob((blob) => { done(job, blob); if (blob && !job.key.startsWith("now/")) void api.savePreview(job.key, blob).catch(() => {}); }, "image/webp", 0.86);
  } catch (e) { console.warn("Picture of", job.name, e); done(job, null); }
}
/** The next of the list that nobody has asked for yet, from the last one in sight on. drawn: one that is not on the disk. */
function spare(drawn: boolean): Job | null {
  const from = Math.max(0, ahead.findIndex((x) => x.name === last)); for (let i = 0; i < ahead.length; i++) { const j = ahead[(from + i) % ahead.length]; if (absent.has(j.key) === drawn && !urls.has(j.key) && !active.has(j.key) && !jobs.has(j.key)) return j; } return null;
}
async function run() {
  if (running) return; running = true; let reads = 0, draws = 0, big = false;
  const start = (job: Job, what: (j: Job) => Promise<void>, over: () => void) => { active.add(job.key); void what(job).finally(() => { over(); nudge(); }); }, look = (j: Job) => { reads++; start(j, read, () => { reads--; }); };
  try {
    for (;;) {
      const order = [...jobs.values()].filter((j) => !active.has(j.key)).sort((a, b) => Number(a.kind === "galaxy") - Number(b.kind === "galaxy") || b.wanted - a.wanted); for (const j of order) if (!absent.has(j.key) && reads < READS) look(j);
      for (let j; !jobs.size && reads < READS && (j = spare(false)); ) look(j);
      const wanted = order.find((j) => absent.has(j.key)), next = wanted || (!jobs.size && !reads && quiet(700) && !document.hidden ? spare(true) : null);
      if (next && !big && !busy(next.kind) && draws < (next.kind === "galaxy" ? 1 : wanted ? DRAWS : SPARE_DRAWS) && !(outdated() && draws)) {
        if (!draws) engine(); current(); draws++; big = next.kind === "galaxy"; start(next, draw, () => { draws--; big = false; }); await pause(0); continue;
      }
      if (!jobs.size && !active.size && !spare(true) && !spare(false)) break;
      await new Promise<void>((r) => { const t = setTimeout(r, 200); nudge = () => { clearTimeout(t); r(); }; });
    }
  } finally { running = false; }
}
/** A zone that was just made is not on the disk yet: there is nothing to draw it from. */
const saved = (name: string) => [...ed.stages.galaxies, ...ed.stages.zones].some((s: any) => s.name === name);
/** The picture of a galaxy or object, or null until it is ready. Asking for it puts it in the queue. look: which of its colours an object has, when it is not the usual one. */
export function usePreview(kind: Kind, name: string | null, look = kind === "object" && name ? colorFrame({ name }) : 0): string | null {
  const key = name && ed.game && (kind === "object" || saved(name)) ? keyOf(kind, name, look) : null, url = React.useSyncExternalStore(subscribe, () => (key ? urls.get(key) : null));
  React.useEffect(() => {
    if (!key) return; if (kind === "object") last = name!; if (urls.has(key)) return;
    const j = jobs.get(key); if (j) Object.assign(j, { wanted: performance.now(), gone: false }); else jobs.set(key, { key, kind, name: name!, look, wanted: performance.now() }); nudge(); void run();
    return () => { const x = jobs.get(key); if (!x || kind !== "object") return; if (active.has(key)) x.gone = true; else jobs.delete(key); };
  }, [key, url === undefined]);
  return url || null;
}
/** The objects of a list whose pictures are made when there is time to spare. */
export function usePreviewsAhead(names: string[]) { const stamp = ed.previewStamp; React.useEffect(() => { ahead = names.map((name) => { const look = colorFrame({ name }); return { key: keyOf("object", name, look), kind: "object", name, look, wanted: 0 }; }); nudge(); void run(); return () => { ahead = []; }; }, [names, stamp]); }
export function usePreviewQueue() { React.useSyncExternalStore(subscribe, galaxiesLeft); return previewState; }
export async function redrawPreviews() { await api.clearPreviews(); for (const u of urls.values()) if (u) URL.revokeObjectURL(u); urls.clear(); absent.clear(); emit(); nudge(); }
