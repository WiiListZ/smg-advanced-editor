// The cameras of every zone in a list with small pictures, and all the values of one. Moving it happens in the
// 3D view and in the bar under it (CameraBar).
import * as React from "react";
import { Box, Camera, ChevronRight, Copy, Plus, Search, Trash2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { IntroPanel } from "./IntroPanel";
import { CanmList } from "./CanmList";
import { intro, useIntro } from "@/app/intro";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { FieldRow, Flag, ScrubNumber, TextValue, Vec3 } from "@/app/fields";
import { playCamera, titleOf, typeName, usePlayCamera, usersOf } from "@/app/play-camera";
import { VirtualRows } from "@/app/virtual-rows";
import { CAMERA_TYPES, cameraField } from "../../../js/data/fields.js";
import { ANGLES, CAMERA_USES, fovOf, spiralNumber, spiralTime } from "../../../js/core/cameras.js";
import { TypeSketch } from "./camera-dials";
import { zoneTitle } from "../../../js/core/names.js";

const DEG = 180 / Math.PI;
/** The intro of the star, the cameras used while playing, or every camera file of the game. */
export function CamerasPanel() {
  useIntro();
  const custom = !!intro.custom;
  return (
    <div className="flex h-full flex-col">
      {!custom && <div className="shrink-0 border-b p-2"><ToggleGroup type="single" value={ed.cameraTab} onValueChange={(v) => { if (!v) return; ed.cameraTab = v as any; ed.inspecting = null; ed.notify(); }} className="w-full gap-0.5 rounded-md border bg-muted/40 p-0.5"><ToggleGroupItem value="intro" className="h-7 flex-1 gap-1.5 text-xs" data-camera-tab="intro">Intro</ToggleGroupItem><ToggleGroupItem value="play" className="h-7 flex-1 gap-1.5 text-xs" data-camera-tab="play">While playing</ToggleGroupItem><ToggleGroupItem value="files" className="h-7 flex-1 gap-1.5 text-xs" title="Every camera file (.canm) of the game" data-camera-tab="files">CANM files</ToggleGroupItem></ToggleGroup></div>}
      <div className="min-h-0 flex-1">{custom || (ed.cameraTab === "intro" && ed.stage.scenarios?.rows.length) ? <IntroPanel /> : ed.cameraTab === "files" ? <CanmList /> : <PlayCameras />}</div>
    </div>
  );
}
/** What a camera shows, small; its sign while there is no picture. */
function Small({ z, row }: { z: any; row: any }) {
  const ref = React.useRef<HTMLCanvasElement>(null), from = playCamera.smallOf(z, row); React.useEffect(() => { const c = ref.current; if (c && from) c.getContext("2d")!.drawImage(from, 0, 0); });
  return <span className="flex h-[41px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-sm bg-black/40">{from ? <canvas ref={ref} width={144} height={81} className="size-full" /> : <Video className="size-3.5 text-muted-foreground" />}</span>;
}
function PlayCameras() {
  const c = usePlayCamera(), stage = ed.stage, [q, setQ] = React.useState(""), [only, setOnly] = React.useState(""); useEditor();
  const zones = [...stage.zones.values()].filter((z: any) => z.cameras) as any[], text = q.trim().toLowerCase();
  const rows = zones.filter((z) => !only || z.name === only).flatMap((z) => { const list = z.cameras.rows.map((row: any) => ({ z, row, title: titleOf(row) })).filter((r: any) => !text || `${r.title} ${r.row.id} ${typeName(r.row.camtype)} ${z.name}`.toLowerCase().includes(text)); return list.length && zones.length > 1 && !only ? [{ z, head: list.length }, ...list] : list; }) as any[];
  React.useEffect(() => { c.enter(); return () => c.leave(); }, [ed.viewport]); React.useEffect(() => c.refresh(), [ed.version]);
  // The volumes that call cameras come into view with this list.
  React.useEffect(() => { const v = ed.viewport; if (!v || v.show.camarea) return; v.show.camarea = true; v.sync(); return () => { if (ed.settings.show?.camarea !== true) { v.show.camarea = false; if (!v.disposed && v.stage) v.sync(); } }; }, [ed.viewport]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-1.5 border-b p-2">
        <div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a camera" aria-label="Find a camera" className="h-8 pl-7 text-xs" /></div>
        <div className="flex gap-1.5">{zones.length > 1 && <SelectBox value={only} onChange={(e) => setOnly(e.target.value)} className="h-7 min-w-0 flex-1" aria-label="Zone"><option value="">Every zone</option>{zones.map((z) => <option key={z.name} value={z.name}>{zoneTitle(z.name)}</option>)}</SelectBox>}<Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => void c.make(stage.zones.get(only || ed.zone))}><Plus />New camera</Button></div>
      </div>
      <VirtualRows items={rows} rowHeight={49} show={rows.findIndex((r) => r.row === c.row)} resetKey={`${q}|${only}`} className="min-h-0 flex-1 overflow-y-auto p-1" row={(r) => r.head ? <div key={`z${r.z.name}`} className="flex h-[49px] items-end px-2 pb-1.5 text-[11px] font-medium text-muted-foreground">{zoneTitle(r.z.name)}<span className="ml-1.5">{r.head}</span></div>
        : <button key={`${r.z.name}${r.z.cameras.rows.indexOf(r.row)}`} type="button" data-camera={r.row.id} aria-pressed={c.row === r.row} onClick={() => c.choose(r.z, r.row)} className={cn("flex h-[49px] w-full cursor-pointer items-center gap-2 rounded px-1 text-left hover:bg-accent/70", c.row === r.row && "bg-accent")}><Small z={r.z} row={r.row} /><span className="min-w-0 flex-1"><span className="line-clamp-2 text-xs leading-tight">{r.title}</span><span className="block truncate text-[10.5px] text-muted-foreground">{typeName(r.row.camtype)}</span></span></button>} />
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">A camera works where something calls it: a camera area, a start point, or an object that shows something.</p>
    </div>
  );
}
const GROUPS = ["wpoint", "axis", "up", "woffset", "vpanaxis"], NAMES: Record<string, [string, string]> = { woffset: ["Look beside Mario", "Moves what it looks at, along the axes of the zone. Y is up."], wpoint: ["Point", "A place in the zone."], axis: ["Axis", "A direction in the zone."], up: ["Up", "Which way is up in the picture."], vpanaxis: ["Axis of the vertical follow", "Which way counts as height."] }, COMMON = ["fovy", "roll", "camint", "woffset", "loffsetv", "loffset"];

/** Every value of the camera that is open. */
export function CameraEditor({ zone: zoneName, row: real }: { zone: string; row: any }) {
  const c = usePlayCamera(), zone = ed.stage.zones.get(zoneName), t = zone?.cameras, live = !!t?.rows.includes(real), mine = c.row === real, row = mine ? c.now : real, type = String(row.camtype), alone = mine && c.alone, set = (values: any, label?: string, key?: string) => { if (c.row !== real) c.choose(zone, real, { inspect: false }); c.set(values, label, key); };
  if (!live) return null;
  const uses = (CAMERA_USES as any)[type] as Record<string, [string, string]> | undefined, names = t.fields.map((f: any) => f.name) as string[], users = usersOf(zone, real), id = String(real.id);
  const single = (f: string, label?: string, help?: string) => {
    const info = cameraField(f) as any, field = t.field(f); if (!field) return null; const angle = ANGLES(type, f) || f === "roll", text = field.type === 1 || field.type === 6, name = label || info.label, shown = f === "fovy" ? fovOf(row) : row[f], tip = angle ? String(help ?? info.text ?? "").replace("Radians", "Degrees") : help ?? info.text;
    if (info.type === "flag") return <FieldRow key={f} label={name} help={help ?? info.text} inline><Flag name={f} value={!!row[f]} onValue={(v) => set({ [f]: v ? 1 : 0 })} /></FieldRow>;
    return <FieldRow key={f} label={name} help={tip}>{text ? <TextValue name={f} value={row[f]} onValue={(v) => set({ [f]: v })} /> : <ScrubNumber name={f} value={angle ? Math.round(shown * DEG * 100) / 100 : shown} step={angle ? 1 : info.step || 1} int={field.type !== 2} onValue={(v, k) => set({ [f]: angle ? v / DEG : v }, undefined, k)} />}</FieldRow>;
  };
  const group = (g: string, label?: string, help?: string) => names.includes(`${g}.X`) ? <FieldRow key={g} label={label || NAMES[g][0]} help={help ?? NAMES[g][1]}><Vec3 name={g} step={g === "axis" || g === "up" || g === "vpanaxis" ? 0.05 : 10} values={["X", "Y", "Z"].map((a) => ({ value: row[`${g}.${a}`] }))} onValue={(i, v, k) => set({ [`${g}.${"XYZ"[i]}`]: v }, undefined, k)} /></FieldRow> : null;
  const main = Object.entries(uses || {}).map(([f, [label, help]]) => (GROUPS.includes(f) ? group(f, label, help) : single(f, label, help))), used = new Set([...Object.keys(uses || {}), ...COMMON, ...(alone ? ["num1"] : []), "camtype", "id", "version"]), rest = names.filter((n) => !used.has(n) && !used.has(n.split(".")[0]));
  const small = "h-7 px-2 text-xs", stand = mine ? c.stand : null, moves = spiralTime(row);
  return (
    <div className="flex flex-col gap-4 p-4" data-camera-editor={id}>
      <div className="flex items-center gap-2"><Camera className="size-4 shrink-0 text-[#ff3434]" /><span className="min-w-0 flex-1 truncate text-sm font-semibold" title={id}>{titleOf(real)}</span><span className="shrink-0 text-xs text-muted-foreground">{zoneTitle(zoneName)}</span></div>
      <FieldRow label="How it follows"><button type="button" data-change-type onClick={() => void c.changeType()} className="flex w-full cursor-pointer items-center gap-3 rounded-md border bg-muted/30 p-2 text-left hover:bg-accent"><TypeSketch type={type} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{typeName(type)}</span><span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{(CAMERA_TYPES as any)[type]?.[1] || "A type used rarely."}</span></span><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></button></FieldRow>
      {alone && <><FieldRow label="Starts moving after" help="Frames it waits first. 60 are one second."><ScrubNumber name="start" int min={0} value={moves.start} onValue={(v, k) => set({ num1: spiralNumber(v, moves.end) }, undefined, k)} /></FieldRow>
        <FieldRow label="Arrives at" help="Frames from when the camera is switched on."><ScrubNumber name="end" int min={0} value={moves.end} onValue={(v, k) => set({ num1: spiralNumber(moves.start, v) }, undefined, k)} /></FieldRow></>}
      {main}
      <Separator />
      {COMMON.map((f) => (used.has(f) && uses?.[f] ? null : GROUPS.includes(f) ? group(f) : single(f)))}
      <Collapsible className="group/other border-t pt-3"><CollapsibleTrigger className="cursor-pointer text-xs font-semibold">Other values</CollapsibleTrigger><CollapsibleContent className="flex flex-col gap-3.5 pt-3">{[...new Set(rest.map((n) => (GROUPS.includes(n.split(".")[0]) ? n.split(".")[0] : n)))].map((n) => (GROUPS.includes(n) ? group(n) : single(n)))}<FieldRow label="Name in the game" help="c: camera areas, s: start points, e: objects and events, o: others. The number is hexadecimal."><TextValue name="id" mono value={id} onValue={(v) => set({ id: v })} /></FieldRow></CollapsibleContent></Collapsible>
      <div className="flex flex-col gap-0.5 border-t pt-3"><div className="mb-1 text-xs font-semibold">Used by</div>{users.slice(0, 12).map((u: any, i: number) => <button key={i} type="button" className="cursor-pointer truncate rounded px-1.5 py-1 text-left text-xs hover:bg-accent" onClick={() => ed.select([u], { focus: true })}>{ed.titleOf(u)}</button>)}{!users.length && <p className="m-0 text-xs text-muted-foreground">{id.startsWith("c:") ? "No area calls it yet, so the game never shows it." : id.startsWith("s:") ? "No start point calls it." : "Called by the game itself."}</p>}
        {id.startsWith("c:") && stand && <Button size="sm" variant="secondary" className={cn(small, "mt-1.5 self-start")} title="A box around Mario: while he is inside, this camera is on" onClick={() => c.addArea()}><Box />Add an area around Mario</Button>}</div>
      <div className="flex flex-wrap gap-1.5 border-t pt-3"><Button size="sm" variant="secondary" className={small} onClick={() => c.add(zone, undefined, real)}><Copy />Duplicate</Button><Button size="sm" variant="ghost" className={cn(small, "text-destructive hover:text-destructive")} onClick={() => void c.remove()}><Trash2 />Delete</Button></div>
    </div>
  );
}
