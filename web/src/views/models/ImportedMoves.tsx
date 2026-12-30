// The bones and animations of a 3D file that is brought in: which of them the object gets, and what each is for.
import * as React from "react";
import { Pause, Play, Repeat } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Hint, Row, SectionTitle } from "@/app/common";
import { ed } from "@/app/editor";
import { matchJoints } from "../../../js/editor/model-rig.js";
import { idleAnimations } from "../../../js/editor/model-asset.js";
import { jointMatrices, parseJ3D } from "../../../js/formats/j3d.js";
import { parseAnim } from "../../../js/formats/j3danim.js";
import { exportedPose } from "../../../js/editor/model-export.js";
import { fileName } from "../../../js/data/animation-names.js";

export interface Clip { name: string; frames: number; loop: boolean; take: () => Float64Array; forget: () => void }
/** The model that is replaced, and its movements. */
export interface OldModel { model: any; moves: { path: string; data: Uint8Array; anim: any }[]; idle: string; solid: boolean }
const seconds = (n: number) => `${(n / 60).toFixed(n < 600 ? 1 : 0)} s`, bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
// How people call the movements that the game knows under other names.
const ALSO: [RegExp, RegExp][] = [[/^wait/, /idle|stand|breath/], [/^walk/, /walk/], [/^run|^dash/, /run|sprint/], [/^jump/, /jump/], [/^talk/, /talk|speak/], [/^spin/, /spin|twirl/], [/^swim/, /swim/], [/^turn/, /turn/], [/^fly/, /fly/]];

export async function readOld(name: string): Promise<OldModel | null> {
  const doc = await ed.game.archive(`ObjectData/${name}.arc`); if (!doc) return null; doc.flush(); const models = doc.files.filter((f: any) => /\.b[dm][ld]$/i.test(f.path)), main = models.find((f: any) => new RegExp(`(^|/)${name}\\.b[dm][ld]$`, "i").test(f.path)) || models[0]; if (!main) return null;
  const moves = doc.files.filter((f: any) => /\.bck$/i.test(f.path)).flatMap((f: any) => { try { return [{ path: f.path, data: f.data, anim: parseAnim(f.data) }]; } catch { return []; } }), idle = (idleAnimations(doc.files, name) as any).bck?.path || ""; return { model: parseJ3D(main.data), moves, idle, solid: doc.files.some((f: any) => /\.kcl$/i.test(f.path)) };
}
/** Does an animation of the file go another way than the one of the game with its name, as this editor gives it to other programs? */
function differs(model: any, c: Clip, b: any, where: (c: Clip, f: number) => number[][]) {
  if (Math.abs(c.frames - b.duration) > 2) return true; let size = 1; for (const m of jointMatrices(model)) size = Math.max(size, Math.hypot(m[3], m[7], m[11]));
  for (let k = 0; k <= 8; k++) { const f = Math.round(b.duration * k / 8), A = where(c, Math.min(c.frames, f)), B = exportedPose(model, b, f); for (let i = 0; i < A.length; i++) for (let n = 0; n < 12; n++) if (Math.abs(A[i][n] - B[i][n]) > (n % 4 === 3 ? size * 0.01 : 0.04)) return true; } return false;
}
/** What the person chose; `reset` starts again for another file. */
export function useMoves(rig: any, old: OldModel | null, replace: boolean) {
  const [on, setOn] = React.useState(true), [main, setMain] = React.useState(""), [out, setOut] = React.useState<string[]>([]), [loops, setLoops] = React.useState<Record<string, boolean>>({}), [taken, setTaken] = React.useState<Record<string, string>>({}), [look, setLook] = React.useState<string | null>(null);
  const clips: Clip[] = rig?.clips || [], use = !!rig && on, same = React.useMemo(() => (use && old ? !!matchJoints(rig, old.model) : false), [use, rig, old]), clip = (n: string) => clips.find((c) => c.name === n) || null;
  React.useEffect(() => { setLook(null); setOut([]); setLoops({}); setMain((clips.find((c) => /idle|wait|loop|stand/i.test(c.name)) || clips[0])?.name || ""); }, [rig]);
  const loopOf = (c: Clip) => loops[c.name] ?? (c.name === main || c.loop);
  return { rig, old, replace, use, setOn, clips, same, clip, main, setMain, out, setOut, loops, setLoops, taken, setTaken, look, setLook, loopOf,
    /** The clips a new object gets, the one that plays by itself first. */
    kept: use && !replace ? [...clips.filter((c) => c.name === main), ...clips.filter((c) => c.name !== main && !out.includes(c.name))] : [],
    /** The clip whose start the model and its collision are shown in. */
    first: !use ? null : replace ? clip(taken[old?.idle || ""] || "") : clip(main),
    /** Which movements of the replaced model come from the file, when nothing was chosen yet. */
    guess(where: (c: Clip, f: number) => number[][]) {
      if (!old) return; const next: Record<string, string> = {}; for (const m of old.moves) { const n = bare(fileName(m.path) as string) || "", k = bare(m.path.split("/").pop()!.replace(/\.\w+$/, "")), hit = clips.find((c) => bare(c.name) === k || bare(c.name) === n); if (hit && (!same || differs(old.model, hit, m.anim, where))) next[m.path] = hit.name; else if (!hit && !same) { const like = ALSO.find(([game]) => game.test(k)), c = like && clips.find((c) => like[1].test(c.name.toLowerCase())); if (c) next[m.path] = c.name; } }
      if (!same && old.idle && !next[old.idle] && clips.length) next[old.idle] = (clip(main) || clips[0]).name; setTaken(next);
    } };
}
export type Moves = ReturnType<typeof useMoves>;

const PlayButton = ({ on, name, onClick }: { on: boolean; name: string; onClick: () => void }) => <button type="button" aria-label={on ? `Stop ${name}` : `Play ${name}`} data-play-clip={name} onClick={onClick} className={cn("flex size-6 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-accent [&_svg]:size-3.5", on && "bg-primary text-primary-foreground hover:bg-primary/90")}>{on ? <Pause /> : <Play />}</button>;
const Note = ({ children }: { children: React.ReactNode }) => <p className="m-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">{children}</p>;
export function ImportedMoves({ m, playing }: { m: Moves; playing: string }) {
  const { rig, old, clips, replace } = m, play = (key: string) => m.setLook(playing === key ? "" : key), what = `${rig.bones ? `${rig.bones} ${rig.bones === 1 ? "bone" : "bones"}` : `${rig.joints.length} moving ${rig.joints.length === 1 ? "part" : "parts"}`}, ${clips.length || "no"} ${clips.length === 1 ? "animation" : "animations"}`;
  return <>
    <SectionTitle className="mt-4">Animations</SectionTitle>
    <Row label="Bones and animations" text="Off: the model stands still, as the file has it."><label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={m.use} onCheckedChange={(v) => m.setOn(v === true)} aria-label="Bones and animations" />{what}</label></Row>
    {m.use && !replace && clips.length > 0 && <>
      <Row label="Plays by itself" text="As soon as the galaxy begins."><SelectBox value={m.main} onChange={(e) => { m.setMain(e.target.value); m.setLook(null); }} className="h-8 w-full" aria-label="Plays by itself">{clips.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}<option value="">None</option></SelectBox></Row>
      <div data-clips className="mt-1 max-h-56 overflow-y-auto rounded border p-1">{clips.map((c) => { const key = `clip:${c.name}`, mine = c.name === m.main, on = mine || !m.out.includes(c.name), loop = m.loopOf(c); return <div key={c.name} className="flex h-8 items-center gap-1.5 px-1 text-xs"><PlayButton on={playing === key} name={c.name} onClick={() => play(key)} /><span className={cn("min-w-0 flex-1 truncate", !on && "text-muted-foreground line-through")}>{c.name}</span><span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{seconds(c.frames)}</span>
        <Hint title={loop ? "Starts again at its end" : "Plays once"} text="Click to change it."><button type="button" aria-label={`Repeat ${c.name}`} aria-pressed={loop} onClick={() => m.setLoops({ ...m.loops, [c.name]: !loop })} className={cn("flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground/50 hover:bg-accent [&_svg]:size-3.5", loop && "text-foreground")}><Repeat /></button></Hint>
        <Checkbox checked={on} disabled={mine} onCheckedChange={(v) => m.setOut(v === true ? m.out.filter((n) => n !== c.name) : [...m.out, c.name])} aria-label={`Take ${c.name}`} /></div>; })}</div>
      {clips.length > 1 && <Note>The others stay in the object under their names, for cutscenes{ed.game.id === "smg2" ? " and scripts" : ""}.</Note>}
    </>}
    {m.use && !clips.length && <Note>Movements for these bones can be made later in Models › Animations.</Note>}
    {m.use && replace && old && old.moves.length > 0 && <>
      <Note>{m.same ? "The bones have the names of the old ones, so the animations of the game still fit. Take one from the file where you changed it." : "These bones are not those of the old model. Choose what it does in each animation the game starts."}</Note>
      {old.moves.length > 3 && clips.length > 0 && <Row label="All of them" text="The same for every animation. Change single ones in the list below."><SelectBox value={old.moves.every((o) => (m.taken[o.path] || "") === (m.taken[old.moves[0].path] || "")) ? m.taken[old.moves[0].path] || "" : "*"} onChange={(e) => { if (e.target.value === "*") return; m.setTaken(Object.fromEntries(old.moves.map((o) => [o.path, e.target.value]))); m.setLook(`old:${old.idle || old.moves[0].path}`); }} className="h-8 w-full" aria-label="All of them"><option value="*">Each its own</option><option value="">{m.same ? "As it is" : "Stands still"}</option>{clips.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</SelectBox></Row>}
      <div data-old-moves className="mt-1.5 max-h-72 overflow-y-auto rounded border p-1">{old.moves.map((o) => { const key = `old:${o.path}`; return <div key={o.path} className="flex h-8 items-center gap-1.5 px-1 text-xs"><PlayButton on={playing === key} name={fileName(o.path) as string} onClick={() => play(key)} /><span className="min-w-0 flex-1 truncate" title={o.path}>{fileName(o.path) as string}</span><SelectBox value={m.taken[o.path] || ""} onChange={(e) => { m.setTaken({ ...m.taken, [o.path]: e.target.value }); m.setLook(key); }} className="h-7 w-36 shrink-0" aria-label={`Movement for ${fileName(o.path)}`}><option value="">{m.same ? "As it is" : "Stands still"}</option>{clips.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</SelectBox></div>; })}</div>
    </>}
    {rig.shapes && <Note>Shape keys are left out: the game only moves joints.</Note>}
  </>;
}
