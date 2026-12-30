// The animations of a model, and its joints: moving a joint while an animation is open makes a key.
import * as React from "react";
import { Bone, FileDown, FileUp, Pause, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Hint, Row } from "@/app/common";
import { Vec3 } from "@/app/fields";
import { NumberField } from "@/app/number-field";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { api, disk } from "../../../js/api.js";
import { LOOP, animFrame, parseAnim } from "../../../js/formats/j3danim.js";
import { buildBCK, copyAnim, keyFrames, moveKeys, newBCK, removeKeys, retime, setKey, valueAt } from "../../../js/formats/j3danim-write.js";
import { setJoint } from "../../../js/formats/j3dedit.js";
import { KIND_NAMES, fileName } from "../../../js/data/animation-names.js";
import { FILES_3D, is3D, movesFrom } from "./moves-from-file";
import { extOf, isAnimation, type OpenModel } from "./state";

const seconds = (frames: number) => `${(frames / 60).toFixed(frames < 600 ? 1 : 0)} s`, file = (m: OpenModel, p: string) => m.doc.file(p);
/** Changes the movement being played. */
export function editMotion(m: OpenModel, label: string, fn: (a: any) => void, merge?: string) {
  const path = m.playing.bck; if (!path || !file(m, path)) { if (path) toast.error("This animation is kept in another archive", { description: `Open ${m.name}Anim to change it.` }); return; }
  if (!needMod()) return; ed.edit(label, [m.doc], () => { const f = file(m, path), a = copyAnim(parseAnim(f.data)); fn(a); f.data = buildBCK(a); }, merge);
}
export function Animations({ m }: { m: OpenModel }) {
  const files = (m.asset.files as any[]).filter((f) => isAnimation(f.path)), kinds = Object.keys(KIND_NAMES).filter((k) => files.some((f) => extOf(f.path) === k)), [chosen, setChosen] = React.useState<string | null>(null);
  const add = async () => {
    if (!needMod()) return; const v = await dialogs.form({ title: "New animation", description: `An animation called ${m.name} plays by itself on most objects. Other names only play when the game's code asks for them.`, confirmLabel: "Make it", fields: [{ key: "name", label: "Name", type: "text", value: files.some((f) => f.path.toLowerCase() === `${m.name}.bck`.toLowerCase()) ? "Move" : m.name }, { key: "length", label: "Length in seconds", type: "number", value: 2, min: 0.1, max: 60, step: 0.1 }] } as any); if (!v) return;
    const name = String(v.name).replace(/[^\w]/g, "") || "Move", path = `${ed.game.id === "smg1" ? name.toLowerCase() : name}.bck`; if (m.doc.file(path)) { toast.error(`${path} already exists`); return; }
    if (m.changeFile(`New animation ${name}`, (d) => d.setFile(path, buildBCK(newBCK(m.asset.model.joints, Math.max(1, Math.round(v.length * 60))))))) { setTimeout(() => m.play("bck", path), 400); toast.success("Animation made", { description: "Choose a joint in Joints, go to a moment, then move it: that makes a key." }); }
  };
  const bring = async (old?: any) => { if (!needMod()) return; const p = await api.openFile([{ name: "Animations", extensions: old ? [extOf(old.path), ...(extOf(old.path) === "bck" ? FILES_3D : [])] : ["bck", "btk", "brk", "btp", "bva", "bpk", ...FILES_3D] }], old ? "Choose the animation that replaces it" : "Choose an animation file"); if (!p) return; if (is3D(p)) return movesFrom(m, p, old); try { const data = await disk.read(p); parseAnim(data); const name = p.split(/[\\/]/).pop()!; m.changeFile(old ? `Replace ${old.path}` : `Add ${name}`, (d) => d.setFile(old ? old.path : ed.game.id === "smg1" ? name.toLowerCase() : name, data)); } catch (e) { ed.fail("This animation could not be used", e); } };
  const save = async (f: any) => { const p = await api.saveFile(f.path.split("/").pop(), [{ name: "Animation", extensions: [extOf(f.path)] }], "Save the animation"); if (p) { await disk.write(p, f.data); toast.success("Animation saved"); } };
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 gap-1 border-b p-2"><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void add()} disabled={!m.asset.model.joints.length}><Plus />New movement</Button><Hint title="Add a file" text="An animation of the game, or a .glb, .fbx or .dae whose bones have the names of the joints of this model."><Button size="sm" variant="ghost" className="h-7 text-xs" data-add-animation onClick={() => void bring()}><FileUp />Add a file…</Button></Hint></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!files.length && <p className="m-0 p-2 text-xs leading-relaxed text-muted-foreground">This model has no animations.</p>}
        {kinds.map((k) => <div key={k} className="mb-3"><Hint title={(KIND_NAMES as any)[k][0]} text={(KIND_NAMES as any)[k][1]} side="left"><div className="px-1 pb-1 text-xs font-semibold">{(KIND_NAMES as any)[k][0]}</div></Hint>
          {files.filter((f) => extOf(f.path) === k).map((f) => { let a: any = null; try { a = parseAnim(f.data); } catch { /* shown without details */ } const on = m.playing[k] === f.path, open = chosen === f.path, own = !!m.doc.file(f.path); return <div key={f.path} className={cn("rounded", open && "border bg-card")}>
            <div className="flex h-8 items-center gap-1.5 px-1"><button type="button" aria-label={on ? `Stop ${f.path}` : `Play ${f.path}`} data-animation={f.path} onClick={() => m.play(k, on ? null : f.path)} className={cn("flex size-6 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-accent [&_svg]:size-3.5", on && "bg-primary text-primary-foreground hover:bg-primary/90")}>{on ? <Pause /> : <Play />}</button>
              <button type="button" onClick={() => setChosen(open ? null : f.path)} aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-xs"><span className="min-w-0 flex-1 truncate">{fileName(f.path)}</span>{a && <span className="shrink-0 text-[11px] text-muted-foreground">{a.duration > 1 ? seconds(a.duration) : "one look"}</span>}</button></div>
            {open && a && <div className="flex flex-col gap-1 border-t p-2">
              <Row label="At the end"><SelectBox disabled={!own} value={a.loop} onChange={(e) => m.changeFile(`Repeat of ${f.path}`, (d) => { const x = d.file(f.path), c = x.data.slice(); c[a.loopAt] = Number(e.target.value); x.data = c; })} className="h-7 w-full" aria-label="At the end">{Object.entries(LOOP).map(([v, l]) => <option key={v} value={v}>{l as string}</option>)}</SelectBox></Row>
              {k === "bck" && <Row label="Length (seconds)" text="Shorter is faster: the whole movement is squeezed or stretched."><NumberField value={Math.round(a.duration / 0.6) / 100} min={0.02} max={500} step={0.1} onValue={(v) => m.changeFile(`Length of ${f.path}`, (d) => { const x = d.file(f.path), b = copyAnim(parseAnim(x.data)); retime(b, Math.max(1, Math.round(v * 60))); x.data = buildBCK(b); })} aria-label="Length" disabled={!own} /></Row>}
              <div className="flex gap-1"><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void save(f)}><FileDown />Save…</Button><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!own} onClick={() => void bring(f)}><FileUp />Replace…</Button><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!own} onClick={() => m.changeFile(`Delete ${f.path}`, (d) => d.removeFile(f.path))}><Trash2 />Delete</Button></div>
              {!own && <p className="m-0 text-[11px] text-muted-foreground">Kept in {m.name}Anim: open that archive to change it.</p>}
            </div>}</div>; })}</div>)}
      </div>
    </div>
  );
}

const DEG = 180 / Math.PI;
export function Joints({ m, chosen, onChoose, frame }: { m: OpenModel; chosen: number; onChoose: (i: number) => void; frame: number }) {
  const J = m.asset.model.joints as any[], j = J[chosen], anim = m.asset.anims.bck, moving = anim && anim.duration > 1 && !!anim.joints[chosen], depth = J.map((_, i) => { let n = 0, p = J[i].parent; while (p >= 0 && n < 40) { n++; p = J[p].parent; } return n; });
  React.useEffect(() => { m.view.setBones(true); m.view.markJoint(chosen); return () => { m.view?.setBones(false); m.view?.markJoint(-1); }; }, [m.view, m.asset, chosen]);
  const box = React.useRef<HTMLDivElement>(null); React.useEffect(() => { box.current?.querySelector(`[data-joint="${chosen}"]`)?.scrollIntoView({ block: "nearest" }); }, [chosen]);
  if (!j) return null; const at = Math.round(frame), now = (kind: "s" | "r" | "t", c: number) => { const rest = kind === "s" ? j.scale[c] : kind === "r" ? j.rotation[c] : j.translation[c], v = moving ? valueAt(anim, chosen, kind, c, at, rest) : rest; return kind === "r" ? Math.round(v * DEG * 100) / 100 : Math.round(v * 1000) / 1000; };
  const set = (kind: "s" | "r" | "t", c: number, v: number, key?: string) => {
    const value = kind === "r" ? v / DEG : v, merge = key ? `joint:${chosen}:${kind}:${key}` : undefined;
    if (moving) { m.view.setPlaying(false); editMotion(m, `Key of ${j.name}`, (a) => setKey(a, chosen, kind, c, at, value), merge); return; }
    const name = kind === "s" ? "scale" : kind === "r" ? "rotation" : "translation", list = [...j[name]]; list[c] = value; m.change(`Joint ${j.name}`, (d) => setJoint(d, chosen, { scale: undefined, rotation: undefined, translation: undefined, [name]: list } as any), merge);
  };
  const row = (label: string, kind: "s" | "r" | "t", step: number) => <div><div className="mb-1 text-xs text-muted-foreground">{label}</div><Vec3 name={`joint_${kind}`} step={step} values={[0, 1, 2].map((c) => ({ value: now(kind, c) }))} onValue={(c, v, k) => set(kind, c, v, k)} /></div>;
  return (
    <div className="flex h-full flex-col">
      <div ref={box} className="max-h-[50%] shrink-0 overflow-y-auto border-b p-1.5">{J.map((x, i) => <button key={i} type="button" data-joint={i} onClick={() => onChoose(i)} style={{ paddingLeft: 6 + depth[i] * 12 }} className={cn("flex h-7 w-full cursor-pointer items-center gap-1.5 rounded pr-2 text-left text-xs hover:bg-accent", i === chosen && "bg-accent")}><Bone className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 truncate">{x.name}</span>{anim?.joints[i] && keyFrames(anim.joints[i]).length > 0 && <span className="ml-auto size-1.5 shrink-0 rotate-45 bg-amber-300" title="Has keys in this animation" />}</button>)}</div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <div className="text-sm font-semibold">{j.name}</div>
        <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{moving ? `A change makes a key in "${fileName(anim.file.path)}" at ${(at / 60).toFixed(2)} s. Stop the animation above to change how the model stands at rest.` : "How the model stands at rest. An animation that moves this joint has its own values."}</p>
        {row("Position", "t", 1)}{row("Turn (degrees)", "r", 1)}{row("Size", "s", 0.01)}
        {moving && keyFrames(anim.joints[chosen]).some((k) => Math.abs(k - at) < 0.5) && <Button size="sm" variant="outline" className="self-start" onClick={() => editMotion(m, `Delete key of ${j.name}`, (a) => removeKeys(a, chosen, at))}><Trash2 />Delete the key here</Button>}
      </div>
    </div>
  );
}

/** The line under the picture: play, the moment shown, and the keys of the joint being changed. */
export function Transport({ m, joint, onFrame }: { m: OpenModel; joint: number; onFrame: (f: number) => void }) {
  const [frame, setFrame] = React.useState(0), [playing, setPlaying] = React.useState(!!m.view.playing), [speed, setSpeed] = React.useState(1), line = React.useRef<HTMLDivElement>(null), drag = React.useRef<number | null>(null), [ghost, setGhost] = React.useState<[number, number] | null>(null);
  const anims = Object.values(m.asset.anims).filter((a: any) => a && !a.still) as any[], lead = m.asset.anims.bck?.duration > 1 ? m.asset.anims.bck : anims.sort((a, b) => b.duration - a.duration)[0] || null, length = Math.max(1, lead?.duration || 1);
  React.useEffect(() => {
    const v = m.view; let last = 0; const show = () => { const f = lead ? animFrame(lead, v.time) : 0; setFrame(f); onFrame(f); }, tick = () => { const t = performance.now(); if (t - last < 80) return; last = t; show(); }, state = () => { setPlaying(v.playing); if (!v.playing) show(); };
    v.addEventListener("tick", tick); v.addEventListener("playing", state); state(); return () => { v.removeEventListener("tick", tick); v.removeEventListener("playing", state); };
  }, [m.view, lead]);
  const seek = (f: number) => { m.view.setPlaying(false); m.view.seek(f); setFrame(f); onFrame(f); }, at = (e: React.PointerEvent) => { const r = line.current!.getBoundingClientRect(); return Math.max(0, Math.min(length, Math.round((e.clientX - r.left) / r.width * length))); };
  const keys = joint >= 0 && lead?.type === "bck" && lead.joints[joint] ? keyFrames(lead.joints[joint]) : [];
  if (!lead) return <div className="flex h-11 shrink-0 items-center border-t px-3 text-xs text-muted-foreground">Nothing moves: this model has no animation playing.</div>;
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-t px-3">
      <Button size="icon" variant="secondary" className="size-7" data-model-play aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play (Space)"} onClick={() => m.view.setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</Button>
      <span className="max-w-32 truncate text-xs">{lead.file ? fileName(lead.file.path) : ""}</span>
      <div ref={line} data-model-line className="relative h-7 min-w-0 flex-1 cursor-pointer touch-none" onPointerDown={(e) => { if (drag.current !== null) return; e.currentTarget.setPointerCapture(e.pointerId); seek(at(e)); }} onPointerMove={(e) => { if (e.buttons & 1 && e.currentTarget.hasPointerCapture(e.pointerId) && drag.current === null) seek(at(e)); }}>
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded bg-muted" /><div className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded bg-primary/60" style={{ width: `${frame / length * 100}%` }} />
        {keys.map((k) => { const x = ghost?.[0] === k ? ghost[1] : k; return <span key={k} title={`Key at ${(k / 60).toFixed(2)} s. Drag it to move it.`} data-key={k} className={cn("absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize border border-black/60 bg-amber-300", Math.abs(k - frame) < 0.5 && "bg-white")} style={{ left: `${x / length * 100}%` }}
          onPointerDown={(e) => { e.stopPropagation(); drag.current = k; e.currentTarget.setPointerCapture(e.pointerId); setGhost([k, k]); }} onPointerMove={(e) => { if (drag.current === k) setGhost([k, at(e)]); }} onPointerUp={(e) => { const to = at(e); drag.current = null; setGhost(null); if (to !== Math.round(k) && Math.abs(to - k) >= 1) { editMotion(m, "Move a key", (a) => moveKeys(a, joint, k, to)); seek(to); } else seek(k); }} />; })}
        <span className="pointer-events-none absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-foreground" style={{ left: `${frame / length * 100}%` }} />
      </div>
      <span className="w-24 text-right text-xs tabular-nums text-muted-foreground">{(frame / 60).toFixed(2)} / {(length / 60).toFixed(2)} s</span>
      <SelectBox value={speed} onChange={(e) => { const v = Number(e.target.value); setSpeed(v); m.view.speed = v; }} className="h-7 w-[74px]" aria-label="Speed of the preview" title="Speed of the preview">{[0.1, 0.25, 0.5, 1, 2].map((v) => <option key={v} value={v}>{v}×</option>)}</SelectBox>
    </div>
  );
}
