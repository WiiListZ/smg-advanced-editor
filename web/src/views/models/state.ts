// The model open in the Models section: the archive being edited and the copy shown in 3D.
import * as React from "react";
import { ed, type Entry } from "@/app/editor";
import { needMod } from "@/app/media";
import { useJob } from "@/app/common";
import { isOwn, nameInCopy } from "../../../js/core/new-model.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { chooseScope, mustAsk } from "./Unique";
import { parseTEX1 } from "../../../js/formats/j3d.js";
import { encodeOver } from "../../../js/editor/texture-paint.js";

export interface OpenModel {
  name: string; doc: any; /** Path of the model file inside the archive. */ path: string; /** Every model file of the archive. */ models: string[]; asset: any; view: any;
  setPath: (p: string) => void; change: (label: string, fn: (data: Uint8Array) => Uint8Array, merge?: string) => boolean; changeFile: (label: string, fn: (doc: any) => void) => boolean; play: (kind: string, path: string | null) => void; /** Keeps the strokes of these layers; the model shown stays the same one. */ repaint: (label: string, layers: [number, any][]) => boolean; playing: Record<string, string | null>;
  /** For a picture that is not of a model: how it was on the disc. */ readOriginals?: () => Promise<any[] | null>;
}
export const isModel = (p: string) => /\.b[dm][ld]$/i.test(p);
export const isAnimation = (p: string) => /\.b(ck|ca|tk|rk|pk|tp|va)$/i.test(p);
export const extOf = (p: string) => p.split(".").pop()!.toLowerCase();

export const NOT_HERE = "Its file is not in the mod or in the game's folder.";
/** Opens an archive of ObjectData and keeps the 3D copy in step with its changes. from: the things of the
 *  galaxy it was opened from. onCopy: the change was only for them, and they have a model of their own now. */
export function useModel(name: string | null, view: any, { from, onCopy, path: wanted }: { from?: Entry[]; onCopy?: (name: string) => void; path?: string } = {}): { model: OpenModel | null; error: string | null; busy: boolean } {
  const job = useJob(async () => { if (!name) return null; const doc = await ed.game.archive(`ObjectData/${name}.arc`); if (!doc) throw new Error(NOT_HERE); return { name, doc }; }, [name, ed.game, ed.game.spare]);
  const own = useJob(async () => !name || (await isOwn(ed.game, name)), [name, ed.game]).value !== false, waiting = React.useRef<((d: any) => void) | null>(null), [again, reload] = React.useReducer((n) => n + 1, 0);
  const [asset, setAsset] = React.useState<any>(null), [picked, setPicked] = React.useState<string | null>(wanted || null), chosen = React.useRef<Record<string, string | null>>({}), [, redraw] = React.useReducer((n) => n + 1, 0), shown = React.useRef(""), painted = React.useRef<{ revision: number; asset: any; path: string } | null>(null);
  const doc = job.value?.name === name ? job.value?.doc : null, models: string[] = doc ? doc.files.filter((f: any) => isModel(f.path)).map((f: any) => f.path) : [], main = models.find((p) => p.replace(/\.\w+$/, "").toLowerCase() === name?.toLowerCase()) || models[0], path = picked && models.includes(picked) ? picked : main;
  const first = React.useRef(true); React.useEffect(() => { if (!first.current) setPicked(null); first.current = false; chosen.current = {}; shown.current = ""; setAsset(null); view?.setAssets([]); }, [name, view]);
  React.useEffect(() => {
    const p = painted.current; painted.current = null; if (p && doc && p.revision === doc.revision && p.path === path && view?.assets.includes(p.asset)) return;
    if (!view || !doc) return; if (!path) { view.setAssets([]); setAsset(null); return; } let off = false;
    void (async () => {
      doc.flush(); const a = await ed.library.copy(name!, 0, { modelFile: doc.file(path) }); if (off) { a?.dispose(); return; }
      if (a) { for (const [kind, p] of Object.entries(chosen.current)) a.play(kind, p ? a.files.find((f: any) => f.path === p) || null : null); a.lastTime = null; a.update(view.time); ed.library.collision(a); }
      const key = `${name}|${path}`; view.setAssets(a ? [a] : [], { keepView: shown.current === key }); shown.current = key; setAsset(a);
    })();
    return () => { off = true; };
  }, [view, doc, path, doc?.revision, again]);
  if (!name || !doc) return { model: null, error: job.error, busy: job.busy };
  const run = (d: any, label: string, fn: (doc: any) => void, merge?: string) => { try { ed.edit(label, [d], () => fn(d), merge); return true; } catch (e) { ed.fail("The model could not be changed", e); return false; } };
  const changeFile = (label: string, fn: (doc: any) => void, merge?: string) => {
    if (!needMod()) return false; if (!mustAsk(name, own)) return run(doc, label, fn, merge);
    // The first change of a model of the game: is it for every object like this? What was wanted waits for the answer.
    const asking = !!waiting.current; waiting.current = fn; if (asking) return false;
    const things = from || ed.modelFrom; void chooseScope(name, things.filter((e) => (modelNameOf(e.row.name) || e.row.name) === name)).then(async (to) => {
      const last = waiting.current!; waiting.current = null; if (!to) { reload(); return; } if (to === name) { run(doc, label, last, merge); return; }
      const copy = await ed.game.archive(`ObjectData/${to}.arc`), at = (p: string) => nameInCopy(p, name, to); run(copy, label, (d) => last({ get files() { return d.files; }, arc: d.arc, tables: d.tables, texts: d.texts, file: (p: string) => d.file(at(p)), setFile: (p: string, x: any) => d.setFile(at(p), x), removeFile: (p: string) => d.removeFile(at(p)) })); if (onCopy) onCopy(to); else { ed.modelKeep = true; ed.openModel(to, ed.modelFrom); }
    }); return false;
  };
  const repaint = (label: string, layers: [number, any][]) => {
    // The stroke is kept apart: when the person is asked which objects it is for, it is taken back from the picture until the answer.
    const T = asset.model.textures, kept = layers.map(([i, l]) => ({ i, l, pixels: l.pixels.slice(), base: l.base.slice(), view: l.view })); let data: Uint8Array | null = null, now = true;
    const done = changeFile(label, (d) => { const f = d.file(path), own = now ? T : parseTEX1(f.data) as any[]; data = f.data.slice(); for (const k of kept) encodeOver(own[k.i], k.pixels, k.base, data, now ? k.view : null); f.data = data; }); now = false; if (!done) return false;
    // The same model stays on the screen: its textures already show the new colours.
    const fresh = parseTEX1(data) as any[]; fresh.forEach((t, i) => { t._rgba = T[i]._rgba; }); for (const [i, l] of layers) { l.t = fresh[i]; asset.textures[i].needsUpdate = true; } asset.model.data = data; asset.model.textures = fresh; painted.current = { revision: doc.revision, asset, path }; return true;
  };
  return { error: null, busy: false, model: { repaint,
    name, doc, path, models, asset: asset && view?.assets.includes(asset) ? asset : null, view, setPath: setPicked, changeFile, change: (label, fn, merge) => changeFile(label, (d) => { const f = d.file(path); f.data = fn(f.data); }, merge),
    play: (kind, p) => { chosen.current = { ...chosen.current, [kind]: p }; if (asset) { asset.play(kind, p ? asset.files.find((f: any) => f.path === p) || null : null); view.time = 0; asset.lastTime = null; asset.update(0); } if (p) view.setPlaying(true); redraw(); },
    playing: asset ? Object.fromEntries(Object.entries(asset.anims).map(([k, a]: any) => [k, a?.file?.path || null])) : {},
  } };
}
