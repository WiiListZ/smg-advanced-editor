// The moving camera at the playhead, beside the picture: the file its keyframes are in (.canm), and the one that is here as numbers.
import * as React from "react";
import { ChevronLeft, ChevronRight, Diamond, Download, FolderInput, Globe2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Choice, ScrubNumber, Vec3 } from "@/app/fields";
import { STYLES } from "@/app/intro";
import { pickCanm, saveCanm } from "@/app/canm-files";
import { scene, seconds, useScene } from "@/app/cutscene";
import { addKey, deleteKey, keyHere, moveKeyTo, setKeyPose, setKeyStyle, shotNow, stepKey, useFile } from "@/app/shot-camera";
import { localToWorldView, poseOf } from "../../../js/core/cameras.js";
import { keyList, styleOf } from "../../../js/core/shots.js";

const small = "h-7 px-2 text-xs";
const Line = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-col gap-1.5"><span className="text-xs font-medium">{label}</span>{children}</div>;
export function FlightKey() {
  const s = useScene(), c = shotNow(), f = c?.flight; if (!c || c.way !== "moves" || !f) return null;
  const keys = keyList(f.keys) as any[], at = keyHere(f), file = f.file.split("/").pop()!, pose = at ? poseOf(localToWorldView(at.key.pose, f.matrix)) as number[] : null, style = at && styleOf(f.keys, at.shot, at.key);
  const set = (i: number, v: number, key?: string) => { const p = [...pose!]; p[i] = v; setKeyPose(at.n, p, key && `${key}:${at.n}`); }, round = (v: number, n = 0) => Math.round(v * 10 ** n) / 10 ** n;
  return (
    <div className="flex flex-col gap-3 border-t pt-3" data-flight-key={at ? at.n : "none"}>
      <div className="flex items-center gap-1"><div className="min-w-0 flex-1"><div className="text-xs font-semibold">Camera keyframes</div><div className="truncate font-mono text-[10.5px] text-muted-foreground" title={`${file}, kept in ${f.path}`} data-canm-name>{file}</div></div>
        <Button size="icon-sm" variant="ghost" aria-label="Save the camera file" title="Save this camera as a .canm file…" onClick={() => void saveCanm(file, f.data)}><Download /></Button><Button size="icon-sm" variant="ghost" aria-label="Use a camera file" title="Put a .canm file in its place…" onClick={async () => { const data = await pickCanm(); if (data) useFile(f, data); }}><FolderInput /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Edit in the 3D view" title="Its whole path in the 3D view" onClick={() => void (c.film ? s.editBuiltInFlight(c.film, s.head) : s.editRowFlight(c.row, s.head))}><Globe2 /></Button></div>
      <div className="flex items-center gap-1"><Button size="icon-sm" variant="ghost" aria-label="Keyframe before" onClick={() => stepKey(-1)}><ChevronLeft /></Button><span className="min-w-0 flex-1 text-center text-xs tabular-nums">{at ? `Keyframe ${at.n + 1} of ${keys.length}` : `Between two of ${keys.length} keyframes`}</span><Button size="icon-sm" variant="ghost" aria-label="Keyframe after" onClick={() => stepKey(1)}><ChevronRight /></Button></div>
      {!at || !pose ? <div className="flex flex-col items-start gap-2"><p className="m-0 text-xs leading-relaxed text-muted-foreground">Drag the picture to turn the camera here, or go to a keyframe to change its numbers.</p><Button size="sm" variant="secondary" className={small} onClick={addKey}><Diamond />Keyframe here</Button></div> : <>
        <div className="grid grid-cols-2 gap-3"><Line label="Time"><ScrubNumber name="key time" value={round(at.t / 60, 2)} step={0.05} min={0} onValue={(v) => moveKeyTo(at.n, Math.round(v * 60))} /></Line><Line label="Passes"><Choice name="how the keyframe is passed" value={style} options={[...STYLES.map(([k, label]) => [k, label] as [string, string]), ...(style === "own" || !style ? [[style, "As it is"] as [any, string]] : [])]} onValue={(v) => setKeyStyle(at.n, v)} /></Line></div>
        <Line label="Camera"><Vec3 name="key eye" step={10} values={[0, 1, 2].map((i) => ({ value: round(pose[i]) }))} onValue={set} /></Line>
        <Line label="Looks at"><Vec3 name="key target" step={10} values={[3, 4, 5].map((i) => ({ value: round(pose[i]) }))} onValue={(i, v, k) => set(i + 3, v, k)} /></Line>
        <div className="grid grid-cols-2 gap-3"><Line label="Roll"><ScrubNumber name="key roll" value={round(pose[6], 2)} step={1} onValue={(v, k) => set(6, v, k)} /></Line><Line label="Zoom"><ScrubNumber name="key fov" value={round(pose[7], 2)} step={0.5} min={5} max={120} onValue={(v, k) => set(7, v, k)} /></Line></div>
        <div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[11px] text-muted-foreground">At {seconds(f.start + Math.round(at.t))} of the scene</span><Button size="sm" variant="ghost" className={`${small} text-destructive hover:text-destructive`} disabled={keys.length < 2} onClick={() => deleteKey(at.n)}><Trash2 />Delete</Button></div>
      </>}
    </div>
  );
}
