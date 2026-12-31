// The intro of each star (or a cutscene .canm camera flight): its shots and keyframes on the left, the chosen keyframe in the Inspector.
import * as React from "react";
import { ArrowLeft, Clapperboard, Copy, Crosshair, Eye, FileDown, FileUp, Link2, MapPin, Play, Trash2, Video, Pause, ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { FieldRow, Flag, ScrubNumber, Vec3 } from "@/app/fields";
import { pickCanm, saveCanm } from "@/app/canm-files";
import { SHOT_COLORS, STYLES, intro, poseOf, seconds, useIntro } from "@/app/intro";
import { styleOf, waiting } from "../../../js/core/shots.js";

const stars = () => (ed.stage?.scenarios?.rows || []).map((r: any) => ({ no: r.ScenarioNo, title: ed.starTitle(ed.stage.name, r.ScenarioNo), has: !!intro.file(r.ScenarioNo) }));
export function IntroPanel() {
  useIntro(); const c = intro.custom, f = intro.flight, rest = !c && f && waiting(f), all = c ? [] : stars(), others = all.filter((s: any) => s.has && s.no !== intro.star), version = ed.game.history.version;
  React.useEffect(() => { intro.enter(); return () => intro.leave(); }, [ed.viewport]);
  React.useEffect(() => { intro.refresh(); }, [ed.scenario, ed.stage, version, c?.path]);
  const remove = async () => { if (await dialogs.confirm({ title: "Delete this intro?", description: "The star then starts right behind Mario, without a flight.", confirmLabel: "Delete", destructive: true })) intro.remove(); };
  const use = async () => { const d = await pickCanm(); if (d) intro.put(d); }, file = intro.file(), files = file && <span className="flex shrink-0"><Button size="icon" variant="ghost" className="size-7" aria-label="Save as a file" title="Save as a .canm file…" data-canm-save onClick={() => void saveCanm(file.path.split("/").pop(), file.data)}><FileDown /></Button><Button size="icon" variant="ghost" className="size-7" aria-label="Use a file" title="Use a .canm file in its place…" data-canm-use onClick={() => void use()}><FileUp /></Button></span>;
  return (
    <div className="flex h-full flex-col" data-intro-panel>
      <div className="flex shrink-0 flex-col gap-1.5 border-b p-2">
        {c ? <>
          <div className="flex items-center gap-1.5">
            <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`Back to ${c.back || "Cutscenes"}`} title={`Done: back to ${c.back || "Cutscenes"} (Esc)`} onClick={() => intro.finishCustom(true)}><ArrowLeft /></Button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold">{c.title}</div>
              {c.subtitle && <div className="truncate text-[10.5px] text-muted-foreground">{c.subtitle}</div>}
            </div>
            {files}
          </div>
          {c.around && c.around.list.length > 0 && <label className="flex items-center gap-2 text-xs text-muted-foreground"><span className="shrink-0">Shown around</span><SelectBox className="h-7 min-w-0 flex-1" aria-label="Shown around" value={c.around.list.indexOf(c.around.now)} onChange={(e) => c.around!.set(c.around!.list[Number(e.target.value)] || null)}>{c.around.list.map((e: any, i: number) => <option key={i} value={i}>{c.around!.title(e, i)}</option>)}<option value={-1}>Mario's start point</option></SelectBox></label>}
          {f && <Button size="sm" className="h-7 w-full text-xs" onClick={() => { if (!intro.playing) intro.head = 0; intro.toggle(); }}>{intro.playing ? <Pause /> : <Play />}{intro.playing ? "Stop" : "Play the flight"}</Button>}
        </> : <>
          <SelectBox className="h-8 w-full" aria-label="Star" value={intro.star} onChange={(e) => ed.setScenario(Number(e.target.value))}>{all.map((s: any) => <option key={s.no} value={s.no}>{`${s.no}. ${s.title}${s.has ? "" : " (no intro)"}`}</option>)}</SelectBox>
          {f && <div className="flex gap-1.5"><Button size="sm" className="h-7 flex-1 text-xs" onClick={() => { if (!intro.playing) intro.head = 0; intro.toggle(); }}>{intro.playing ? <Pause /> : <Play />}{intro.playing ? "Stop" : "Play the intro"}</Button>{files}<Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" onClick={() => void remove()} aria-label="Delete the intro" title="Delete the intro"><Trash2 /></Button></div>}
        </>}
      </div>
      {!f ? <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold"><Clapperboard className="size-4 text-muted-foreground" />{c ? "No keyframes yet" : "No intro yet"}</div>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">{c ? "Frame the 3D view where the cutscene camera should start, then create the first keyframe." : "The flight over the galaxy when this star starts. Without one the star starts right behind Mario."}</p>
        {!c && <Button size="sm" variant="secondary" onClick={() => intro.create("start")}><MapPin />Fly down to the start point</Button>}
        <Button size="sm" variant="secondary" onClick={() => intro.create("view")}><Video />Start from the 3D view</Button>
        <Button size="sm" variant="secondary" onClick={() => void use()}><FileUp />Use a .canm file…</Button>
        {!c && others.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="secondary"><Copy />Copy another star's</Button></DropdownMenuTrigger><DropdownMenuContent align="start">{others.map((s: any) => <DropdownMenuItem key={s.no} onSelect={() => intro.create("copy", s.no)}>{s.no}. {s.title}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
      </div>
        : <div className="min-h-0 flex-1 overflow-y-auto p-1">{f.shots.map((s: any, i: number) => (
          <div key={i} className="mb-1">
            <div className="flex h-7 items-center gap-2 px-2 text-xs"><span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: SHOT_COLORS[i % SHOT_COLORS.length] }} /><span className="min-w-0 flex-1 truncate font-medium">Shot {i + 1}</span><span className="tabular-nums text-muted-foreground">{seconds((f.shots[i + 1]?.from ?? f.frames) - s.from, 1)}</span></div>
            {s.keys.map((k: any) => { const n = intro.keys.findIndex((x) => x.key === k), on = intro.at?.key === k; return <button key={n} type="button" onClick={() => { intro.stop(); ed.inspecting = null; ed.viewport.select([]); intro.seek(k.t); }} className={cn("flex h-7 w-full cursor-pointer items-center gap-2 rounded pl-5 pr-2 text-left text-xs hover:bg-accent/70", on && "bg-primary/12 ring-1 ring-inset ring-primary/20")}><span className="size-2 shrink-0 rotate-45 border border-foreground/70" /><span className="min-w-0 flex-1 truncate">Keyframe {n + 1}{k === rest && <span className="text-muted-foreground"> · waits</span>}</span><span className="tabular-nums text-muted-foreground">{seconds(k.t)}</span></button>; })}
          </div>))}
          {intro.coversMoving && <div className="flex flex-col items-start gap-2 border-t px-2 py-2.5 text-xs text-muted-foreground" data-covers-moving><span>The camera still flies in the last second, while the game already closes the picture with black bars.</span><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => intro.waitAtEnd()}>Wait 1 s at the last view</Button></div>}
        </div>}
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">Move the playhead, fly to a view you like, press K. The camera flies from keyframe to keyframe; a cut jumps to the next shot.</p>
    </div>
  );
}

/** The keyframe at the playhead, in the Inspector. */
export function KeyframeEditor() {
  useIntro(); const c = intro.custom, f = intro.flight, at = intro.at, [stretch, setStretch] = React.useState(false); if (!f) return null;
  const pose = intro.worldPoseHere()!, shot = at ? at.shot : f.shots.findLastIndex((s: any) => s.from <= intro.head), style = at && styleOf(f, at.shot, at.key);
  const atWorld = at ? (c?.matrix ? poseOf(intro.viewOfPose(at.key.pose)) : at.key.pose) : null;
  const set = (i: number, v: number, key?: string) => { const p = [...atWorld!]; p[i] = v; intro.setWorldPose(at.key, p, key); };
  const lookAt = () => ed.viewport.startPlacing({ kind: "point", name: "", assets: [], keep: false, onPlace: (spot: any) => { const k = intro.at; if (!k) return; const p = [...(c?.matrix ? poseOf(intro.viewOfPose(k.key.pose)) : k.key.pose)]; [p[3], p[4], p[5]] = spot.point.toArray().map(Math.round); intro.setWorldPose(k.key, p); } });
  const button = "h-7 px-2 text-xs";
  return (
    <div className="flex flex-col gap-4 p-4" data-keyframe={at ? at.n : "none"}>
      <div className="flex items-center gap-2"><Clapperboard className="size-4 shrink-0" style={{ color: SHOT_COLORS[shot % SHOT_COLORS.length] }} /><span className="min-w-0 flex-1 truncate text-sm font-semibold">{at ? `Keyframe ${at.n + 1}` : `${c ? "Flight" : "Intro"} at ${seconds(intro.head)}`}</span><span className="shrink-0 text-xs text-muted-foreground">Shot {shot + 1} of {f.shots.length}</span></div>
      {!at ? <>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">No keyframe here: the camera is on its way from one to the next.</p>
        <div className="flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" className={button} onClick={() => intro.setFromView()}><Video />Add a keyframe from the 3D view</Button><Button size="sm" variant="secondary" className={button} onClick={() => intro.show(true)}><Eye />Go there</Button></div>
      </> : <>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" className={button} title="Sets the keyframe to what the 3D view shows (K)" onClick={() => intro.setFromView()}><Video />Use the 3D view</Button><Button size="sm" variant="secondary" className={button} onClick={() => intro.show(true)}><Eye />Go there</Button><Button size="sm" variant="secondary" className={button} title="Then click what the camera should look at" onClick={lookAt}><Crosshair />Look at…</Button>
          <Button size="sm" variant="secondary" className={button} title="Copies this view, to put it on another keyframe" onClick={() => { intro.copied = [...atWorld!]; intro.bump(); }}><Copy />Copy</Button>{intro.copied && <Button size="sm" variant="secondary" className={button} onClick={() => intro.setWorldPose(at.key, intro.copied!)}><ClipboardPaste />Paste</Button>}<Button size="sm" variant="ghost" className={cn(button, "text-destructive hover:text-destructive")} onClick={() => intro.removeKey(at)}><Trash2 />Delete</Button>
        </div>
        <Separator />
        <FieldRow label="Time" help={c ? "Seconds from the start of the flight." : "Seconds from the start of the intro."}><ScrubNumber name="time" value={Math.round(at.t / 0.6) / 100} step={0.05} min={0} onValue={(v) => intro.moveKey(at, v * 60)} /></FieldRow>
        <FieldRow label="How the camera passes" help={STYLES.find((s) => s[0] === style)?.[2] || "The curve the game's own animation has here."}><ToggleGroup type="single" value={style || ""} onValueChange={(v) => v && intro.setStyle(at, v)} className="w-full gap-0.5 rounded-md border bg-muted/40 p-0.5">{STYLES.map(([id, l]) => <ToggleGroupItem key={id} value={id} className="h-6 flex-1 px-1.5 text-xs" data-style={id}>{l}</ToggleGroupItem>)}</ToggleGroup></FieldRow>
        <FieldRow label="Camera" help="Where it is. Drag its cube in the 3D view to move it."><Vec3 name="eye" step={10} values={[0, 1, 2].map((i) => ({ value: Math.round(pose[i]) }))} onValue={(i, v, k) => set(i, v, k)} /></FieldRow>
        <FieldRow label="Looks at" help="The point in the middle of the picture: the white cube."><Vec3 name="target" step={10} values={[3, 4, 5].map((i) => ({ value: Math.round(pose[i]) }))} onValue={(i, v, k) => set(i + 3, v, k)} /></FieldRow>
        <div className="grid grid-cols-2 gap-3"><FieldRow label="Roll" help="Degrees. Tilts the picture."><ScrubNumber name="roll" value={Math.round(pose[6] * 100) / 100} step={1} onValue={(v, k) => set(6, v, k)} /></FieldRow><FieldRow label="Zoom" help="Field of view in degrees. Small values zoom in."><ScrubNumber name="fov" value={Math.round(pose[7] * 100) / 100} step={0.5} min={5} max={120} onValue={(v, k) => set(7, v, k)} /></FieldRow></div>
      </>}
      <Separator />
      <div className="flex flex-col gap-2"><div className="text-xs font-semibold">Shot {shot + 1}</div><div className="flex flex-wrap gap-1.5">{shot > 0 && <Button size="sm" variant="secondary" className={button} title="The camera flies across instead of jumping" onClick={() => intro.join(shot)}><Link2 />Join with the shot before</Button>}{f.shots.length > 1 && <Button size="sm" variant="ghost" className={cn(button, "text-destructive hover:text-destructive")} onClick={() => intro.removeShot(shot)}><Trash2 />Delete the shot</Button>}</div></div>
      <FieldRow label={c ? "Length of the flight" : "Length of the intro"} help={stretch ? "Everything gets slower or faster to fit." : "Only the last shot gets longer or shorter."}><ScrubNumber name="length" value={Math.round(f.frames / 0.6) / 100} step={0.1} min={0.5} onValue={(v, k) => intro.setLength(v * 60, stretch, k)} /></FieldRow>
      <FieldRow label="Change the speed of everything" inline><Flag name="stretch" value={stretch} onValue={setStretch} /></FieldRow>
    </div>
  );
}
