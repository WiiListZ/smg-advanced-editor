// Recordings of the player for Ghost Luigi, Cosmic Spirits and Tip Networks: played in Dolphin while the
// editor watches, looked at in the 3D view, cut there and kept in the galaxy.
import * as React from "react";
import { toast } from "sonner";
import { bootScript, dropGhost, framesOf, animOf, ghostArchive, ghostsOf, gstOf, lastButton, lengthOf, padOf, putGhost, recordings, usualPart } from "../../js/core/ghosts.js";
import { readGst, writeGst } from "../../js/formats/ghost.js";
import { api, disk } from "../../js/api.js";
import { collision } from "./collision";
import { toPlay } from "./commands";
import { dialogs } from "./dialogs-store";
import { ed, type Entry } from "./editor";
import { intro } from "./intro";

/** Something in the galaxy that shows a recording. */
export interface Target { id: string; object: string; title: string; kind: "luigi" | "tips"; number: number; star: number; stars: number[]; start: number; zone: number; zoneName: string; item: any; begins: boolean }
/** One go at a level, as the recorder saw it. */
export interface Try { id: number; stage: string; scenario: number; start: number; zone: number; luigi: boolean; replay: boolean; arrival: boolean; began: number; over: boolean; lost: number; frames: number; marks: number[]; pad: boolean }
export interface Status { state: "none" | "waiting" | "other" | "ready" | "failed"; game: string; now: Try | null; takes: Try[] }
interface Look { target: Target; title: string; frames: any[]; take: any | null; from: number; to: number }

export const isGhost = (e?: Entry | null) => !!e && ed.game?.id === "smg2" && ["GhostAttackGhost", "SuperDreamer", "Dreamer"].includes(e.row.name);
export const clock = (frames: number) => { const s = frames / 60; return s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`; };
const listeners = new Set<() => void>(); let version = 0, users = 0, timer: any = null; const emit = () => { version++; for (const f of [...listeners]) f(); };
const taken = new Map<string, Promise<any>>();
/** A try with everything in it, read once: an ended one does not change any more. */
const takeOf = (t: Try): Promise<any> => { const k = `${t.id}|${t.began}|${t.over ? 1 : t.frames}`; if (!taken.has(k)) { if (taken.size > 6) taken.delete(taken.keys().next().value!); const job = api.recorderTake(t.id); taken.set(k, job); job.catch(() => taken.delete(k)); } return taken.get(k)!; };
const entryOf = (t: Target): Entry | undefined => { const m = ed.viewport?.entries; return m && ([...m.values()] as any[]).find((x) => x.row === t.item.row); };
const spot = (t: Target) => { const e = entryOf(t); return e ? [e.world.elements[12], e.world.elements[13], e.world.elements[14]] : [t.item.row.pos_x, t.item.row.pos_y, t.item.row.pos_z]; };

export const ghosts = {
  status: null as Status | null, look: null as Look | null, busy: "",
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
  /** Asks the recorder again and again, for as long as somebody shows what it says. */
  follow() { users++; const ask = async () => { timer = null; try { ghosts.status = await api.recorder(); } catch (e) { ghosts.status = { state: "failed", game: String((e as Error)?.message || e), now: null, takes: [] }; } emit(); if (users && !timer) timer = setTimeout(ask, 400); }; if (!timer) { timer = 1; void ask(); } return () => { users--; if (!users) { clearTimeout(timer); timer = null; } }; },
  targets(): Target[] { return ed.stage?.scenarios ? ghostsOf(ed.stage, !!ed.gle) as Target[] : []; },
  /** The tries of this galaxy, the newest first, without those where a recording was played back. */
  get tries(): Try[] { const s = this.status, all = s ? [...s.takes.filter((t) => t.id !== s.now?.id)] : []; if (s?.now && s.now.frames >= 60) all.push(s.now); return all.filter((t) => t.stage === ed.stage?.name && !t.replay).reverse(); },
  open(id?: string) { void dialogs.open("ghosts", { id }); },

  // ---- In Dolphin
  /** Starts the game at the place where the recording begins. show: plays the recording that is there instead. */
  async start(t: Target, star = t.star, show = false) {
    if (this.busy) return; this.busy = show ? "watch" : "record"; emit();
    try {
      const what = await toPlay(); if (!what) return; const { codeWith } = await import("@/views/code/make-code"), text = bootScript({ galaxy: ed.stage.name, star, start: t.kind === "tips" ? t.start : 0, zone: t.kind === "tips" ? t.zone : 0, show: show ? t.object : "" }), made: any = await codeWith(text);
      if (!show) await api.recorder(true); if (made.why) { if (show) { toast("This mod cannot go straight to a recording", { description: made.why }); return; } await api.play(what); toast("Go to the level yourself", { description: `${made.why} The recording works all the same: begin the star, and every try is listed here.`, duration: 12000 }); return; }
      let data = ""; for (let i = 0; i < made.data.length; i += 8192) data += String.fromCharCode(...made.data.subarray(i, i + 8192)); await api.play({ ...what, record: { code: { file: made.file, data: btoa(data), patches: made.patches } } });
      toast.success("Dolphin is starting", { description: show ? "The recording is played as the game shows it." : "It goes straight to the level. Your own progress in the game is not touched." });
    } catch (e) { ed.fail("Dolphin could not start", e); } finally { this.busy = ""; emit(); }
  },

  // ---- What becomes of a try
  partOf(t: Target, frames: any[], take: any) { const luigi = t.kind === "luigi"; return usualPart(frames, take.about.marks, luigi ? spot(t) as any : null, luigi || !take.pad ? 0 : lastButton(take.pad)) as { from: number; to: number }; },
  async use(t: Target, one: Try) { try { const take = await takeOf(one), frames = framesOf(take), p = this.partOf(t, frames, take); await this.keep(t, take, p.from, p.to); } catch (e) { ed.fail("The recording could not be used", e); } },
  async keep(t: Target, take: any, from: number, to: number) {
    await putGhost(ed.game, ed.stage.name, t.kind, t.number, t.kind === "tips" ? padOf(take, to + 1) : gstOf(take, from, to + 1)); ed.notify();
    toast.success(`The recording is in the galaxy`, { description: `${this.nameOf(t)}: ${clock(to + 1 - (t.kind === "tips" ? 0 : from))}. Ctrl+Z takes it back.` });
  },
  nameOf(t: Target) { return t.kind === "luigi" ? `${t.title}, star ${t.star}` : `${t.title}, start point ${t.start}`; },
  /** The recordings the galaxy has now. */
  async list(): Promise<{ path: string; kind: string; number: number; size: number; frames: number }[]> { const doc = await ed.game.archive(ghostArchive(ed.stage.name)); return recordings(doc).map((r: any) => ({ ...r, frames: lengthOf(r.kind, doc.file(r.path).data) })); },
  async bring(t: Target) { const ext = t.kind === "tips" ? "pad" : "gst", p = await api.openFile([{ name: t.kind === "tips" ? "Recording of the controller" : "Recorded run", extensions: [ext] }], "Import a recording"); if (!p) return; try { const d = await disk.read(p); if (!d) throw new Error("The file could not be read"); await putGhost(ed.game, ed.stage.name, t.kind, t.number, d); ed.notify(); toast.success("The recording is in the galaxy", { description: `${this.nameOf(t)}: ${clock(lengthOf(t.kind, d))}.` }); } catch (e) { ed.fail("The recording could not be imported", e); } },
  async export(path: string) { const doc = await ed.game.archive(ghostArchive(ed.stage.name)), f = doc?.file(path); if (!f) return; const name = path.split("/").pop()!, to = await api.saveFile(name, [{ name: "Recording", extensions: [name.split(".").pop()] }], "Export the recording"); if (to) { await disk.write(to, f.data); toast.success("Recording exported"); } },
  async drop(path: string) { await dropGhost(ed.game, ed.stage.name, path); ed.notify(); },

  // ---- In the 3D view
  async show(look: Look) {
    collision.stop(); intro.stop(); ed.viewport.stopPlacing(); const luigi = look.target.kind === "luigi" || !!look.take?.about.luigi, v = ed.viewport;
    // What was selected would be outlined over the player: the ghost itself is, in its place.
    const own = entryOf(look.target); if (ed.selection.some((e: Entry) => e !== own)) ed.select(own ? [own] : []);
    if (!(await v.flights.replay({ frames: look.frames, clip: (f: any) => animOf(f, luigi), luigi, from: look.from, to: look.to }))) { toast.error("The recording could not be shown"); return false; } this.look = look; emit(); return true;
  },
  async see(t: Target, one: Try) { try { const take = await takeOf(one), frames = framesOf(take), p = this.partOf(t, frames, take); return await this.show({ target: t, title: `Try ${one.id}`, frames, take, ...p }); } catch (e) { ed.fail("The recording could not be shown", e); return false; } },
  async seeFile(t: Target, path: string) { const doc = await ed.game.archive(ghostArchive(ed.stage.name)), frames = readGst(doc.file(path).data); return this.show({ target: t, title: this.nameOf(t), frames, take: null, from: 0, to: frames.length - 1 }); },
  /** The part chosen in the 3D view becomes the recording. */
  async take() {
    const l = this.look, j = ed.viewport?.flights.replaying; if (!l || !j) return; const { from, to } = j;
    try { if (l.take) await this.keep(l.target, l.take, from, to); else { await putGhost(ed.game, ed.stage.name, l.target.kind, l.target.number, writeGst(l.frames.slice(from, to + 1).map((f, i) => (i ? f : { ...f, begins: true })))); ed.notify(); toast.success("The recording was cut", { description: `${clock(to + 1 - from)} are left. Ctrl+Z takes it back.` }); } this.back(); } catch (e) { ed.fail("The recording could not be used", e); }
  },
  /** Back from the 3D view to the window. */
  back() { const l = this.look; this.look = null; ed.viewport?.flights.stop(); emit(); if (l) this.open(l.target.id); },
};
/** What the recorder says, asked for while this is shown. on: false only listens to changes. */
export function useGhosts(on = false) { React.useSyncExternalStore(ghosts.subscribe, () => version); React.useEffect(() => (on ? ghosts.follow() : undefined), [on]); return ghosts; }
