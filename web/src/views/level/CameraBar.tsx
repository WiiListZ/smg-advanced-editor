// The editor of a camera used while playing, under the 3D view: which one it is, how it follows Mario, where it
// stands and how wide it sees. The 3D view above shows what the game would show, and can be pulled about too.
import * as React from "react";
import { ChevronRight, Diamond, Footprints, PersonStanding, Play, Plus, RotateCcw, SkipBack, SkipForward, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Switch } from "@/components/ui/switch";
import { ed } from "@/app/editor";
import { titleOf, typeName, usePlayCamera } from "@/app/play-camera";
import { CAMERA_TYPES } from "../../../js/data/fields.js";
import { fovOf, spiralTime } from "../../../js/core/cameras.js";
import { zoneTitle } from "../../../js/core/names.js";
import { Dials, Slide, TypeSketch } from "./camera-dials";

const quiet = "text-muted-foreground";
export function CameraBar() {
  const c = usePlayCamera(), row = c.now, pose = c.pose, stand = c.stand, other = c.other, type = c.type, all = c.all.length;
  if (!row) return <div className="flex h-10 shrink-0 items-center gap-3 border-t bg-sidebar px-3 text-xs text-muted-foreground" data-camera-bar="none"><span>This galaxy has no camera of its own yet.</span><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void c.make()}><Plus />New camera</Button></div>;
  const { end } = c.alone ? spiralTime(row) : { end: 0 }, at = Math.min(end, c.time), fov = fovOf(row);
  return (
    <div className="flex shrink-0 select-none flex-col border-t bg-sidebar text-xs" data-camera-bar={row.id}>
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-hidden border-b px-2">
        <Button size="icon-sm" variant="ghost" aria-label="Previous camera" title="Previous camera (,)" disabled={all < 2} onClick={() => c.step(-1)}><SkipBack /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Next camera" title="Next camera (.)" disabled={all < 2} onClick={() => c.step(1)}><SkipForward /></Button>
        <span className="ml-2 min-w-0 shrink truncate font-medium" data-camera-name>{titleOf(row)}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{other ? <>The game shows another one here: <button type="button" data-camera-other className="cursor-pointer underline underline-offset-2 hover:text-foreground" onClick={() => c.choose(other.zone, other.row, { used: other.entry, keep: true })}>{titleOf(other.row)}</button></> : c.walking ? "Arrow keys or WASD: Mario walks. Shift: faster. Esc: done" : stand?.moved ? "Mario stands where you put him" : stand ? `${zoneTitle(c.zone.name)} · Mario at ${stand.from}` : zoneTitle(c.zone.name)}</span>
        {stand?.moved && !c.walking && <Button size="sm" variant="ghost" className={quiet} title="Mario goes back where the camera is used" onClick={() => c.back()}><RotateCcw />Back</Button>}
        {stand && !c.through && <Button size="sm" variant="ghost" className={quiet} title="Then click where Mario should stand, to see what the camera does there. Nothing is changed in the galaxy." onClick={() => c.putByClick()}><PersonStanding />Put Mario…</Button>}
        {stand && <Button size="sm" variant={c.walking ? "secondary" : "ghost"} className={c.walking ? "" : quiet} aria-pressed={c.walking} data-walk title="Mario walks with the arrow keys, and the cameras take turns as in the game" onClick={() => c.walk()}><Footprints />{c.walking ? "Stop walking" : "Walk Mario"}</Button>}
        <label className="flex shrink-0 cursor-pointer items-center gap-2 px-2 text-muted-foreground" title="On: the 3D view shows what the camera shows, and moving it moves the camera. Off: the camera is seen from outside."><Switch data-through checked={ed.settings.cameraThrough !== false} onCheckedChange={(on) => c.setThrough(on)} />Look through it</label>
        {!c.through && c.movable && <Button size="sm" data-camera-here title="Brings the camera to where the 3D view is now" onClick={() => c.fromView()}><Diamond />Bring it here<Kbd className="ml-0.5 border-primary-foreground/30 bg-transparent text-primary-foreground/80">K</Kbd></Button>}
      </div>
      <div className="flex h-[116px] items-center gap-5 overflow-x-auto overflow-y-hidden px-3">
        <button type="button" data-camera-type onClick={() => void c.changeType()} title="Change how it follows Mario" className="flex h-20 w-64 min-w-48 shrink cursor-pointer items-center gap-3 rounded-md border bg-muted/30 px-2.5 text-left hover:bg-accent"><TypeSketch type={type} className="h-12 w-[77px]" /><span className="min-w-0 flex-1"><span className="block text-xs font-medium leading-tight">{typeName(type)}</span><span className="mt-0.5 line-clamp-3 text-[11px] leading-snug text-muted-foreground">{(CAMERA_TYPES as any)[type]?.[1] || "A type used rarely."}</span></span><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></button>
        {pose ? <div className="min-w-0 flex-1"><Dials row={row} onValue={(v, done) => c.tryValues(v, done)}>
          {c.alone ? <div className="flex items-center gap-2" data-travel><Button size="icon-sm" variant="secondary" aria-label={c.travelling ? "Stop" : "Play its way"} title={c.travelling ? "Stop" : "Play its way"} onClick={() => c.playTravel()}>{c.travelling ? <Square /> : <Play />}</Button><div className="min-w-32 flex-1"><Slide label="On its way" shown={`${(at / 60).toFixed(1)} s of ${(end / 60).toFixed(1)}`} max={Math.max(1, end)} value={at} onValue={(t) => c.setTime(t)} /></div></div>
            : <Slide label="Zoom" shown={`${Math.round(fov)}°`} dial="zoom" min={10} max={90} value={100 - fov} onValue={(v, done) => c.tryValues({ fovy: 100 - v, "flag.nofovy": 1 }, done, "Change the camera")} />}
        </Dials></div>
          : <p className="m-0 max-w-md leading-relaxed text-muted-foreground">{type === "CAM_TYPE_EYEPOS_FIX_THERE" ? "This camera stays wherever the one before it was: there is nothing to place." : "What this type shows depends on things that only happen in the game. Its values are in the Inspector."}</p>}
      </div>
    </div>
  );
}
