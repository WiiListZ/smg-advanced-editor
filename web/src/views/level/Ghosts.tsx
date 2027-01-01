// Ghost Luigi, Cosmic Spirits and Tip Networks: the window with their recordings and the tries played in
// Dolphin, the box in the Inspector, and the bar over the 3D view that cuts a try.
import * as React from "react";
import { ArrowLeft, ChevronDown, Download, Eye, Ghost, HeartHandshake, MonitorPlay, Pause, Play, Plus, Trash2, TriangleAlert, Upload, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Kbd as Key } from "@/components/ui/kbd";
import { SelectBox } from "@/components/ui/select-box";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Empty, Hint, sizeText, useJob } from "@/app/common";
import { clock, ghosts, useGhosts, type Target, type Try } from "@/app/ghosts";
import { ed, useEditor, type Entry } from "@/app/editor";
import { zoneTitle } from "../../../js/core/names.js";
import { unfit } from "../../../js/core/ghosts.js";

const ICON: Record<string, any> = { GhostAttackGhost: Ghost, SuperDreamer: HeartHandshake, Dreamer: MonitorPlay };
const WHAT: Record<string, string> = {
  GhostAttackGhost: "He waits where you placed him and runs the recorded way when Mario touches him. Players see him only after they have taken the star once.",
  SuperDreamer: "After many lost lives she offers to finish the star. The level begins again at her start point and the game plays with your recording, up to the star.",
  Dreamer: "When Mario uses the screen, the level begins again at its start point and the game shows your recording. Mario then goes on from there himself.",
};
const HOW: Record<string, string> = {
  luigi: "Play the way Luigi should run. You can begin anywhere and run past him: the recording is cut to begin where he stands.",
  tips: "Dolphin goes straight to the start point. The recording begins with the level, so play it well from the first moment. Play as Mario, and do not point at the screen: the game does not repeat the pointer.",
};
const useRecordings = () => useJob(() => ghosts.list(), [ed.version, ed.stage]).value || [];
const placeOf = (t: Target) => (t.kind === "luigi" ? `Star ${t.star}` : `Start point ${t.start}${t.zone ? ` in ${zoneTitle(t.zoneName)}` : ""}`);

export function GhostsWindow({ id, close: leave }: { id?: string; close: (goesOn?: boolean) => void }) {
  useEditor(); const close = () => leave(true), g = useGhosts(true), stage = ed.stage, list = stage ? g.targets() : [], files = useRecordings(), [chosen, choose] = React.useState(id), t = list.find((x) => x.id === chosen) || (id ? list.find((x) => x.id.startsWith(`${id}:`)) : null) || list[0];
  React.useEffect(() => { if (!stage) close(); }, [stage]); if (!stage) return null;
  const fileOf = (x: Target) => files.find((f) => f.kind === x.kind && f.number === x.number), unused = files.filter((f) => !list.some((x) => x.kind === f.kind && x.number === f.number));
  const add = (name: string, hint: string) => { close(); void ed.startPlacing("object", name, name === "GhostAttackGhost" ? {} : { Obj_arg0: 0 }, false, { hint }); };
  return <>
    <DialogHeader><DialogTitle>Ghosts of {ed.galaxyTitle(stage.name)}</DialogTitle><DialogDescription>Runs that the game plays by itself. You play them in Dolphin, and the editor records.</DialogDescription></DialogHeader>
    <div className="flex min-h-0 flex-1 overflow-hidden rounded-md border" data-ghosts={list.length}>
      <div className="flex min-h-0 w-[270px] shrink-0 flex-col border-r">
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {list.map((x) => { const I = ICON[x.object], f = fileOf(x); return <button key={x.id} type="button" data-ghost={x.id} aria-pressed={x === t} onClick={() => choose(x.id)} className={cn("flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent/70", x === t && "bg-accent")}><I className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{x.title}</span><span className="block truncate text-[11px] text-muted-foreground">{placeOf(x)} · {f ? clock(f.frames) : "nothing recorded"}</span></span></button>; })}
          {unused.map((f) => <div key={f.path} className="flex items-center gap-1 rounded-md px-2 py-1.5" data-unused={f.path}><span className="min-w-0 flex-1"><span className="block truncate text-xs">{f.path.split("/").pop()}</span><span className="block truncate text-[11px] text-muted-foreground">{clock(f.frames)} · {f.kind === "jibberjay" ? "of a racing Jibberjay" : "nothing here uses it"}</span></span><Hint title="Export"><Button size="icon" variant="ghost" className="size-7" aria-label="Export" onClick={() => void g.export(f.path)}><Upload /></Button></Hint><Hint title="Delete"><Button size="icon" variant="ghost" className="size-7" aria-label="Delete" onClick={() => void g.drop(f.path)}><Trash2 /></Button></Hint></div>)}
          {!list.length && <p className="m-0 p-2 text-xs leading-relaxed text-muted-foreground">Nothing in this galaxy plays a recording yet. Add one of the three below and click where it goes.</p>}
        </div>
        <div className="border-t p-1.5"><DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 w-full justify-start text-xs" data-ghost-add><Plus />Add to the galaxy<ChevronDown className="ml-auto" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem onClick={() => add("GhostAttackGhost", "Click where Ghost Luigi should wait")}><Ghost />Ghost Luigi</DropdownMenuItem><DropdownMenuItem onClick={() => add("SuperDreamer", "Click where the Cosmic Spirit should float")}><HeartHandshake />Cosmic Spirit</DropdownMenuItem><DropdownMenuItem onClick={() => add("Dreamer", "Click where the Tip Network screen should stand")}><MonitorPlay />Tip Network</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu></div>
      </div>
      <Grip id="ghosts" min={190} />
      {t ? <Details key={t.id} t={t} file={fileOf(t)} close={close} /> : <Empty icon={Ghost} title="No ghosts here" text="Ghost Luigi shows a way to run after, a Cosmic Spirit finishes a star for the player, and a Tip Network shows how a part is done." />}
    </div>
  </>;
}
const Title = ({ children, note }: { children: React.ReactNode; note?: string }) => <div><h3 className="m-0 text-[13px] font-semibold">{children}</h3>{note && <p className="m-0 mt-0.5 text-xs leading-relaxed text-muted-foreground">{note}</p>}</div>;
const Careful = ({ children }: { children: React.ReactNode }) => <p className="m-0 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground"><TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" /><span>{children}</span></p>;

function Details({ t, file, close }: { t: Target; file: any; close: () => void }) {
  const g = useGhosts(), [star, setStar] = React.useState(t.stars.includes(ed.scenario) ? ed.scenario : t.star), tries = g.tries, tips = t.kind === "tips";
  const see = async (job: Promise<boolean | undefined>) => { if (await job) close(); };
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-4" data-ghost-details={t.object}>
    <Title note={WHAT[t.object]}>{t.title}, {placeOf(t).replace(/^S/, "s")}</Title>
    {tips && !t.begins && <Careful>The zone {zoneTitle(t.zoneName)} has no start point {t.start}. Add one there, or give the {t.title} the number of another in its options.</Careful>}
    {!t.stars.length && <Careful>No star shows the layer of this {t.title}.</Careful>}
    <section className="flex flex-col gap-2">
      <Title>Recording</Title>
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs" data-recorded={file ? file.frames : 0}>
        <span className="min-w-0 flex-1 truncate">{file ? <><span className="font-medium tabular-nums">{clock(file.frames)}</span> <span className="text-muted-foreground">{file.path.split("/").pop()}, {sizeText(file.size)}</span></> : <span className="text-muted-foreground">Nothing yet{tips ? ": in the game nothing would happen" : ": he would only stand there"}.</span>}</span>
        {file && (tips ? <Hint title="Watch it in Dolphin" text="Goes to the level and plays the recording as the game shows it."><Button size="sm" variant="ghost" className="h-7 text-xs" data-watch-game disabled={!!g.busy} onClick={() => void g.start(t, star, true)}><Play />Watch in Dolphin</Button></Hint> : <Hint title="Watch it in the 3D view" text="There it can be cut too."><Button size="sm" variant="ghost" className="h-7 text-xs" data-watch-file onClick={() => void see(g.seeFile(t, file.path))}><Eye />Watch</Button></Hint>)}
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void g.bring(t)}><Download />Import…</Button>
        {file && <><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void g.export(file.path)}><Upload />Export…</Button><Hint title="Delete the recording"><Button size="icon" variant="ghost" className="size-7" aria-label="Delete the recording" onClick={() => void g.drop(file.path)}><Trash2 /></Button></Hint></>}
      </div>
    </section>
    <section className="flex flex-col gap-2.5">
      <Title note={HOW[t.kind]}>Record</Title>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" data-record disabled={!!g.busy || (tips && !t.begins)} onClick={() => void g.start(t, star)}><Video />Record in Dolphin</Button>
        {t.stars.length > 1 && <SelectBox aria-label="Star" className="h-8 w-56" value={String(star)} onChange={(e) => setStar(+e.target.value)}>{t.stars.map((n) => <option key={n} value={n}>{`Star ${n}: ${ed.starTitle(ed.stage.name, n)}`}</option>)}</SelectBox>}
        <State />
      </div>
      <div className="flex flex-col divide-y rounded-md border" data-tries={tries.length}>
        {tries.map((x) => <One key={x.id} t={t} x={x} see={see} />)}
        {!tries.length && <p className="m-0 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">Every time the level begins, a new try appears here. Button <Key>2</Key> of the Wii Remote marks {tips ? "where the recording should end" : "where it should begin, and pressed again where it should end"}; it can also be cut afterwards.</p>}
      </div>
    </section>
  </div>;
}
function One({ t, x, see }: { t: Target; x: Try; see: (job: Promise<boolean | undefined>) => void }) {
  const g = useGhosts(), why = unfit(x, t), live = g.status?.now?.id === x.id && !x.over;
  return <div className="flex items-center gap-2 px-3 py-1.5 text-xs" data-try={x.id} data-fit={why ? "no" : "yes"}>
    <span className="min-w-0 flex-1"><span className={cn("font-medium", why && "text-muted-foreground")}>Try {x.id}</span> <span className="tabular-nums text-muted-foreground">{clock(x.frames)}{live ? ", still going" : ""} · star {x.scenario}{x.luigi ? " · as Luigi" : ""}{x.marks.length ? ` · ${x.marks.length === 1 ? "1 mark" : `${x.marks.length} marks`}` : ""}</span>
      {why ? <span className="block leading-relaxed text-muted-foreground">{why}</span> : x.lost > 0 && t.kind === "tips" && <span className="block leading-relaxed text-warning">{x.lost === 1 ? "One frame was" : `${x.lost} frames were`} missed, so the game may play it differently: watch it in Dolphin before you keep it.</span>}</span>
    <Button size="sm" variant="ghost" className="h-7 text-xs" data-see onClick={() => see(g.see(t, x))}><Eye />Look and cut</Button>
    <Button size="sm" variant="secondary" className="h-7 text-xs" data-use disabled={!!why} onClick={() => void g.use(t, x)}>Use it</Button>
  </div>;
}
function State() {
  const s = useGhosts().status; if (!s) return null; const here = s.now?.stage === ed.stage?.name && !s.now?.replay, on = s.state === "ready" && here;
  const text = s.state === "failed" ? s.game : s.state === "none" ? "Dolphin is not running." : s.state === "other" ? "Dolphin is playing the first Galaxy: only Galaxy 2 can be recorded." : s.state === "waiting" ? "Waiting for the game to start…" : on ? `Recording try ${s.now!.id}: ${clock(s.now!.frames)}` : s.now?.replay ? "The game is playing a recording." : "Ready: the recording begins with the level.";
  return <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground" data-recorder={s.state}>{on && <span className="size-2 shrink-0 rounded-full bg-destructive" />}<span className="tabular-nums">{text}</span></span>;
}

/** In the Inspector, for the three objects. */
export function GhostBox({ e }: { e: Entry }) {
  useEditor(); const files = useRecordings(), mine = ghosts.targets().filter((t) => t.item.row === e.row), first = mine[0], have = mine.filter((t) => files.some((f) => f.kind === t.kind && f.number === t.number)), luigi = e.row.name === "GhostAttackGhost";
  const text = !first ? "No star shows its layer, so it has no recording." : luigi && mine.length > 1 ? `In ${mine.length} stars, ${have.length ? `${have.length} with a recording` : "none with a recording"}.` : have.length ? `${luigi ? `For star ${first.star}` : `From start point ${first.start}`}: ${clock(files.find((f) => f.kind === first.kind && f.number === first.number)!.frames)}.` : `Nothing recorded yet for ${luigi ? `star ${first.star}` : `start point ${first.start}`}.`;
  return <div className="flex flex-col gap-2 rounded-md border p-3" data-ghost-box={have.length}>
    <div className="text-xs font-semibold">Recording</div><p className="m-0 text-xs leading-relaxed text-muted-foreground">{text}</p>
    {first && <Button size="sm" variant="secondary" className="h-7 self-start text-xs" data-ghost-open onClick={() => ghosts.open((mine.find((t) => t.star === ed.scenario) || first).id)}><Video />{have.length ? "Watch or record again…" : "Record it…"}</Button>}
  </div>;
}

/** Over the 3D view while a recording is shown. */
export function GhostBar() {
  const [, draw] = React.useReducer((n: number) => n + 1, 0), v = ed.viewport, g = useGhosts(), l = g.look, f = v?.flights, j = f?.replaying; React.useEffect(() => v?.on("flight", draw), [v]);
  if (!l || !j?.tool) return null; const last = j.frames.length - 1, at = Math.round(j.frame), tips = l.target.kind === "tips", whole = j.from === 0 && j.to === last, why = l.take ? unfit(l.take.about, l.target) : "", percent = (n: number) => `${n / last * 100}%`, back = () => v.canvas.focus();
  return <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center"><div className="pointer-events-auto flex w-full max-w-[900px] flex-col gap-2 rounded-md border bg-popover px-3 py-2 text-xs shadow" data-ghost-bar data-frame={at} data-from={j.from} data-to={j.to}>
    <div className="flex items-center gap-3">
      <Hint title={j.running ? "Pause" : "Play"} shortcut="Space"><Button size="icon" variant="ghost" className="size-7" aria-label={j.running ? "Pause" : "Play"} onClick={() => { f.run(); back(); }}>{j.running ? <Pause /> : <Play />}</Button></Hint>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5"><Slider aria-label="Moment" value={[j.frame]} min={0} max={last} step={1} onValueChange={([n]) => { f.run(false); f.seek(n); }} /><div className="relative h-1 rounded-full bg-muted" title="The part that is used"><div className="absolute inset-y-0 rounded-full bg-foreground/50" style={{ left: percent(j.from), right: `${100 - j.to / last * 100}%` }} /></div></div>
      <span className="w-28 shrink-0 text-right tabular-nums text-muted-foreground">{clock(at)} of {clock(last + 1)}</span>
    </div>
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-medium">{l.title}</span><span className="mr-auto tabular-nums text-muted-foreground">{l.take ? `for ${g.nameOf(l.target)} · ` : ""}{clock(j.to + 1 - j.from)} used</span>
      <label className="mr-2 flex cursor-pointer items-center gap-1.5"><Checkbox checked={j.follow} onCheckedChange={(on) => { f.setFollowing(!!on); back(); }} />Follow</label>
      {!tips && <Hint title="Begin here" text="What comes before this moment is left out."><Button size="sm" variant="outline" className="h-7" data-begin disabled={at >= last} onClick={() => { f.setPart(at, j.to > at ? j.to : last); back(); }}>Begin here</Button></Hint>}
      <Hint title="End here" text="What comes after this moment is left out."><Button size="sm" variant="outline" className="h-7" data-end disabled={at < 1} onClick={() => { f.setPart(j.from < at ? j.from : 0, at); back(); }}>End here</Button></Hint>
      <Button size="sm" variant="ghost" className="h-7" onClick={() => { f.setPart(0, last); back(); }} disabled={whole}>All of it</Button>
      <Button size="sm" variant="ghost" className="h-7" data-ghost-back onClick={() => g.back()}><ArrowLeft />Back</Button>
      <Hint title={l.take ? "Use this part" : "Keep only this part"} text={why || undefined}><Button size="sm" className="h-7" data-ghost-take disabled={!!why || (!l.take && whole)} onClick={() => void g.take()}>{l.take ? "Use it" : "Cut it"}</Button></Hint>
    </div>
  </div></div>;
}
