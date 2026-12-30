// Pictures of galaxies and objects, drawn from the person's own game files by the same 3D view the
// editor uses, one at a time while nothing else is going on, and kept on disk for the next time.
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
type Job = { key: string; kind: Kind; name: string; look: number; wanted: number };
const urls = new Map<string, string | null>(), jobs = new Map<string, Job>(), listeners = new Set<() => void>();
let version = 0, running = false, view: any = null, game: any = null, library: any = null, count = 0, failed = new Set<string>();
const emit = () => { version++; for (const f of [...listeners]) f(); };
export const previewState = { get left() { return [...jobs.values()].filter((j) => j.kind === "galaxy").length; }, get paused() { return ed.settings.previews === false; } };

/** look: the colour of an object that has several. */
const keyOf = (kind: Kind, id: string, look = 0) => {
  const g = ed.game, prefix = `${g.id}${g.region}`.replace(/\W/g, ""), low = id.toLowerCase(), name = look ? `${id}_c${look}` : id;
  // What is not saved yet is drawn from the open mod and not kept.
  const open = kind === "object" && g.docs.get(`objectdata/${low}.arc`); if (open?.dirty && open.files?.length) return `now/${name}_${open.revision}`;
  // A galaxy or object changed by the mod has its own picture, made again when the mod's files change.
  const own = ed.mod && [...g.modFiles].filter((p: any) => (kind === "galaxy" ? p.startsWith(`stagedata/${low}`) : p === `objectdata/${low}.arc`));
  return own?.length ? `mod_${ed.mod!.info.id.replace(/\W/g, "")}_${prefix}/${kind}_${name}_${ed.previewStamp}` : `${prefix}/${kind}_${name}`;
};
/** Another reader of the open game: what is saved, apart from what is being changed. */
export function freshGame(): any { const g = ed.game, x: any = new Game({ id: g.id, region: g.region, root: g.root, overlay: g.overlay, spare: g.spare, disk } as any); x.modFiles = g.modFiles; x.engine = g.engine; return x; }
function engine() {
  if (!view) { const box = document.createElement("div"); box.style.cssText = "position:fixed;left:-2000px;top:0;width:640px;height:300px;visibility:hidden"; document.body.appendChild(box); view = new Viewport(box, { still: true }); view.resize(); for (const k of Object.keys(view.show)) view.show[k] = ["object", "mappart", "child", "start"].includes(k); }
  const g = ed.game;
  if (!game || game.root !== g.root || game.overlay !== g.overlay || game.spare !== g.spare || count > 5) { library?.dispose(); game = freshGame(); library = new ModelLibrary(game); count = 0; }
  return game;
}
// Inside a galaxy the pictures wait for a moment in which nothing is being done.
let touched = 0; for (const type of ["pointermove", "pointerdown", "wheel", "keydown"]) window.addEventListener(type, () => { touched = performance.now(); }, { capture: true, passive: true });
const busy = (kind: Kind) => !!ed.busy || (ed.workspace === "level" && !!ed.stage && (ed.loadingModels > 0 || (kind === "galaxy" && performance.now() - touched < 2500)));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function draw(job: Job): Promise<HTMLCanvasElement | null> {
  if (job.key.startsWith("now/")) { engine(); const assets = await ed.library.copies(job.name, job.look); try { return assets.length ? await view.portrait(assets) : null; } finally { assets.forEach((a: any) => a.dispose()); } }
  const g = engine(); g.modFiles = ed.game.modFiles; g.engine = ed.game.engine; g.listing.clear();
  if (job.kind === "object") { const assets = await library.get(job.name, job.look); return assets.length ? await view.portrait(assets) : null; }
  count++;
  const stage: any = await openStage(g, job.name, null); view.setLighting(null); view.scenario = stage.scenarios?.rows[0]?.ScenarioNo || 0; view.setStage(stage, library);
  view.setLighting(await openLighting(g, stage));
  await view.whenLoaded(); view.frameAll(); view.fly.finish(); view.markRoot.visible = false;
  for (const set of view.instanced.values()) if (set.asset.animated) set.asset.update(60);
  view.render(); const c = document.createElement("canvas"); c.width = 640; c.height = 300; c.getContext("2d")!.drawImage(view.canvas, 0, 0, 640, 300);
  g.docs.clear(); return c;
}
async function run() {
  if (running) return; running = true;
  try {
    while (jobs.size) {
      const job = [...jobs.values()].sort((a, b) => Number(a.kind === "galaxy") - Number(b.kind === "galaxy") || b.wanted - a.wanted)[0];
      // One already on the disk costs nothing.
      if (busy(job.kind)) { const saved = job.kind === "galaxy" && !ed.busy ? await api.preview(job.key).catch(() => null) : null; if (saved) { urls.set(job.key, URL.createObjectURL(saved)); jobs.delete(job.key); emit(); } else await pause(300); continue; }
      try {
        const now = job.key.startsWith("now/"), saved = now ? null : await api.preview(job.key); let blob: Blob | null = saved;
        if (!blob && (job.kind === "object" || !previewState.paused)) { const c = await draw(job); blob = c && await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.86)); if (blob && !now) await api.savePreview(job.key, blob).catch(() => {}); }
        urls.set(job.key, blob ? URL.createObjectURL(blob) : null);
      } catch (e) { console.warn("Picture of", job.name, e); failed.add(job.key); urls.set(job.key, null); }
      jobs.delete(job.key); emit(); await pause(job.kind === "galaxy" ? 30 : 0);
    }
  } finally { running = false; }
}
/** The picture of a galaxy or object, or null until it is ready. Asking for it puts it in the queue. look: which of its colours an object has, when it is not the usual one. */
export function usePreview(kind: Kind, name: string | null, look = kind === "object" && name ? colorFrame({ name }) : 0): string | null {
  React.useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version);
  const key = name && ed.game ? keyOf(kind, name, look) : null;
  React.useEffect(() => { if (!key || urls.has(key)) return; const j = jobs.get(key); if (j) j.wanted = performance.now(); else { jobs.set(key, { key, kind, name: name!, look, wanted: performance.now() }); void run(); } return () => { const x = jobs.get(key); if (x && kind === "object") jobs.delete(key); }; }, [key]);
  return key ? urls.get(key) || null : null;
}
export function usePreviewQueue() { React.useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version); return previewState; }
export async function redrawPreviews() { await api.clearPreviews(); for (const u of urls.values()) if (u) URL.revokeObjectURL(u); urls.clear(); failed = new Set(); emit(); }
