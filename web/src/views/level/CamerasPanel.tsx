// The cameras of every zone, and the editor of one camera with what it would show.
import * as React from "react";
import { Box, Camera, ChevronRight, Clapperboard, Copy, Eye, Move3d, PersonStanding, Play, Plus, RotateCcw, Search, Square, Trash2, Video } from "lucide-react";
import * as THREE from "three";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { IntroPanel } from "./IntroPanel";
import { intro, useIntro } from "@/app/intro";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Choice, FieldRow, Flag, ScrubNumber, TextValue, Vec3 } from "@/app/fields";
import { VirtualRows } from "@/app/virtual-rows";
import { CAMERA_TYPES, cameraField, cameraTitle } from "../../../js/data/fields.js";
import { ANGLES, CAMERA_USES, MOVES_ALONE, POINTS, canMove, cameraPose, fitCamera, fovOf, retype, spiralNumber, spiralTime } from "../../../js/core/cameras.js";
import { cameraWords } from "../../../js/data/camera-words.js";
import { addColumn, newRow } from "../../../js/formats/bcsv.js";
import { Dials, TypeSketch } from "./camera-dials";
import { cameraAreaName } from "@/app/commands";
import { objectInfo, zoneTitle } from "../../../js/core/names.js";

const DEG = 180 / Math.PI, typeName = (t: string) => (CAMERA_TYPES as any)[t]?.[0] || String(t).replace("CAM_TYPE_", "").toLowerCase().replaceAll("_", " ");
export const hexId = (n: number) => n.toString(16).padStart(4, "0");
/** What a camera is for, in words. */
function titleOf(row: any) { const id = String(row.id); return /^[eog]:/.test(id) ? cameraWords(id.startsWith("g:") ? id : id.slice(2), (jp: string) => (ed.japanese.has(jp) ? objectInfo(ed.japanese.get(jp)!, ed.game.id).title : null)) : cameraTitle(id); }
/** Things of the zone that use a camera. */
function usersOf(zone: any, row: any): any[] {
  const id = String(row.id), n = parseInt(id.slice(2), 16), out: any[] = [];
  if (id.startsWith("c:")) out.push(...zone.items("camarea").filter((i: any) => i.row.Obj_arg0 === n)); else if (id.startsWith("s:")) out.push(...zone.items("start").filter((i: any) => i.row.Camera_id === n));
  else if (id.startsWith("e:")) out.push(...[...ed.viewport.entries.values()].filter((e: any) => e.zone === zone && e.row.CameraSetId >= 0 && ed.cameraIdOf(e) === id));
  return out;
}
/** Where Mario was put by hand to try the cameras: near one camera, until another opens. */
let tried: { row: any; at: THREE.Vector3; up: THREE.Vector3 } | null = null;
export type Stand = { mario: THREE.Vector3; up: THREE.Vector3; front: THREE.Vector3; zone: THREE.Matrix4; from: string; moved?: boolean };
/** Something of the galaxy standing where it is, as what a camera follows. */
export function standAt(entry: any): Stand { return { mario: new THREE.Vector3().setFromMatrixPosition(entry.world), up: new THREE.Vector3(0, 1, 0).transformDirection(entry.pose), front: new THREE.Vector3(0, 0, 1).transformDirection(entry.pose), zone: entry.zm, from: ed.titleOf(entry) }; }
/** Where Mario would be while this camera is on: { mario, up, front, zone, from }. */
export function standOf(zone: any, row: any): Stand | null {
  const v = ed.viewport, users = usersOf(zone, row), user = users.find((u: any) => u.row === ed.selection[0]?.row) || users[0], entry = user && v.entries.get(v.keyOfRow(user.row)), inst = entry?.inst || zone.instances[0], m = v.instanceMatrix(inst) as THREE.Matrix4;
  const start = entry || [...v.entries.values()].find((e: any) => e.kind === "start" && e.zone === zone) || [...v.entries.values()].find((e: any) => e.kind === "start"); if (!start) return null;
  const up = new THREE.Vector3(0, 1, 0).transformDirection(start.pose), front = new THREE.Vector3(0, 0, 1).transformDirection(start.pose), at = new THREE.Vector3().setFromMatrixPosition(start.world);
  if (start.kind === "camarea") { at.addScaledVector(up, (start.row.scale_y || 1) * 500); const hit = v.castRay(at, up.clone().negate()); if (hit) at.copy(hit.point); }
  if (tried?.row === row) { const f = front.clone().addScaledVector(tried!.up, -front.dot(tried!.up)); if (f.lengthSq() < 1e-4) f.set(tried!.up.y, tried!.up.z, tried!.up.x).cross(tried!.up); return { mario: tried!.at.clone(), up: tried!.up.clone(), front: f.normalize(), zone: m, from: "where you put it", moved: true }; }
  return { mario: at, up, front, zone: m, from: entry ? ed.titleOf(entry) : "the start point" };
}

/** Moves the 3D view back until the camera and what it films are both in it. */
export function showCamera(zone: any, row: any) {
  const v = ed.viewport, s = v && standOf(zone, row), p = s && cameraPose(row, s); if (!s) return; const { mario, up, front } = s!;
  if (!p) { v.fly.lookFrom(mario.clone().addScaledVector(front, -1100).addScaledVector(up, 700), mario.clone().addScaledVector(up, 80), up); return; }
  const back = p.eye.clone().sub(p.target), d = Math.max(500, Math.min(6000, back.length())); if (back.lengthSq() < 1) back.copy(front).negate(); back.normalize();
  const side = new THREE.Vector3().crossVectors(p.up, back); if (side.lengthSq() < 0.01) side.copy(front); side.normalize();
  v.fly.lookFrom(p.eye.clone().addScaledVector(back, d * 0.45).addScaledVector(side, d * 0.55).addScaledVector(p.up, d * 0.3), p.eye.clone().lerp(p.target, Math.min(0.5, 3000 / Math.max(1, p.eye.distanceTo(p.target)))), p.up);
}
/** The intro of the star, or the cameras used while playing. */
export function CamerasPanel() {
  useIntro();
  const custom = !!intro.custom;
  return (
    <div className="flex h-full flex-col">
      {!custom && <div className="shrink-0 border-b p-2"><ToggleGroup type="single" value={ed.cameraTab} onValueChange={(v) => { if (!v) return; ed.cameraTab = v as any; ed.inspecting = null; ed.notify(); }} className="w-full gap-0.5 rounded-md border bg-muted/40 p-0.5"><ToggleGroupItem value="intro" className="h-7 flex-1 gap-1.5 text-xs" data-camera-tab="intro"><Clapperboard className="size-3.5" />Intro</ToggleGroupItem><ToggleGroupItem value="play" className="h-7 flex-1 gap-1.5 text-xs" data-camera-tab="play"><Video className="size-3.5" />While playing</ToggleGroupItem></ToggleGroup></div>}
      <div className="min-h-0 flex-1">{custom || (ed.cameraTab === "intro" && ed.stage.scenarios?.rows.length) ? <IntroPanel /> : <PlayCameras />}</div>
    </div>
  );
}
function PlayCameras() {
  useEditor(); const stage = ed.stage, [q, setQ] = React.useState(""), [only, setOnly] = React.useState("");
  const zones = [...stage.zones.values()].filter((z: any) => z.cameras) as any[], what = ed.inspecting, text = q.trim().toLowerCase();
  const rows = zones.filter((z) => !only || z.name === only).flatMap((z) => { const list = z.cameras.rows.map((row: any) => ({ z, row, title: titleOf(row) })).filter((r: any) => !text || `${r.title} ${r.row.id} ${typeName(r.row.camtype)} ${z.name}`.toLowerCase().includes(text)); return list.length && zones.length > 1 && !only ? [{ z, head: list.length }, ...list] : list; }) as any[];
  const add = async () => { const z = stage.zones.get(only || ed.zone) || zones[0]; if (!z?.cameras) { toast.error("This zone has no table of cameras"); return; } const o = await dialogs.open("newCamera", { zone: z.name }); if (o) makeCamera(z, o.type, o.area); };
  // The volumes that call cameras come into view with this list.
  React.useEffect(() => { const v = ed.viewport; if (!v || v.show.camarea) return; v.show.camarea = true; v.sync(); return () => { if (ed.settings.show?.camarea !== true) { v.show.camarea = false; if (!v.disposed && v.stage) v.sync(); } }; }, [ed.viewport]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-1.5 border-b p-2">
        <div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a camera" aria-label="Find a camera" className="h-8 pl-7 text-xs" /></div>
        <div className="flex gap-1.5">{zones.length > 1 && <SelectBox value={only} onChange={(e) => setOnly(e.target.value)} className="h-7 min-w-0 flex-1" aria-label="Zone"><option value="">Every zone</option>{zones.map((z) => <option key={z.name} value={z.name}>{zoneTitle(z.name)}</option>)}</SelectBox>}<Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={add}><Plus />New camera</Button></div>
      </div>
      <VirtualRows items={rows} rowHeight={40} show={what?.type === "camera" ? rows.findIndex((r) => r.row === what.row) : -1} resetKey={`${q}|${only}`} className="min-h-0 flex-1 overflow-y-auto p-1" row={(r) => r.head ? <div key={`z${r.z.name}`} className="flex h-10 items-end px-2 pb-1.5 text-[11px] font-medium text-muted-foreground">{zoneTitle(r.z.name)}<span className="ml-1.5">{r.head}</span></div>
        : <button key={`${r.z.name}${r.z.cameras.rows.indexOf(r.row)}`} type="button" data-camera={r.row.id} onClick={() => { ed.inspect({ type: "camera", zone: r.z.name, row: r.row }); showCamera(r.z, r.row); }} className={cn("flex h-10 w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent/70", what?.type === "camera" && what.row === r.row && "bg-primary/12 ring-1 ring-inset ring-primary/20")}><Video className="size-3.5 shrink-0 text-[#ff3434]" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{r.title}</span><span className="block truncate text-[10.5px] text-muted-foreground">{typeName(r.row.camtype)}</span></span></button>} />
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">A camera works where something calls it: a camera area, a start point, or an object that shows something.</p>
    </div>
  );
}
const BLANK = { version: 196631, camtype: "CAM_TYPE_XZ_PARA", angleA: Math.PI / 2, angleB: 0.3, dist: 1200, fovy: 45, camint: 120, uplay: 300, lplay: 800, gndint: 160, upper: 0.3, lower: 0.1, vpanuse: 1, pushdelay: 120, pushdelaylow: 120, udown: 120, "woffset.Y": 100, "vpanaxis.Y": 1, string: "" };
const freeId = (t: any) => { const used = new Set(t.rows.map((r: any) => String(r.id))); let n = 0; while (used.has(`c:${hexId(n)}`)) n++; return n; };
/** A new camera for a zone, ready for a camera area. Returns its number. */
export function addCamera(zone: any, id?: string, like?: any) {
  const t = zone.cameras, n = freeId(t), row: any = like ? { ...like } : { ...newRow(t), ...BLANK, version: t.rows[0]?.version ?? BLANK.version }; row.id = id || `c:${hexId(n)}`;
  ed.edit("New camera", [t], () => { t.rows.push(row); }); ed.levelTab = "cameras"; ed.cameraTab = "play"; ed.inspect({ type: "camera", zone: zone.name, row }); return n;
}
/** A camera that shows what the 3D view shows now, and (area) the volume Mario has to be in for it to work. */
function makeCamera(zone: any, type: string, area: boolean) {
  const v = ed.viewport, view = v.pose(), look = view.target.clone().sub(view.eye).normalize(), hit = v.castRay(view.eye.clone(), look.clone()), under = hit || v.castRay(view.target.clone(), v.fly.up.clone().negate()), up = under ? under.normal.clone() : v.fly.up.clone(), at = under ? under.point.clone() : view.target.clone(), t = zone.cameras, zm = v.instanceMatrix(zone.instances[0]) as THREE.Matrix4, where = v.standOn(at, up, zm);
  const front = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...([where.dir_x, where.dir_y, where.dir_z].map((d: number) => d / DEG) as [number, number, number]), "ZYX")).transformDirection(zm), stand: any = { mario: at, up, front, zone: zm };
  const n = freeId(t), row = { ...retype({ ...newRow(t), ...BLANK, version: t.rows[0]?.version ?? BLANK.version }, type, stand, view.eye, type === "CAM_TYPE_TOWER" ? at.clone().addScaledVector(front, -600) : null), id: `c:${hexId(n)}` } as any;
  if (area) { try { ed.addItems([{ kind: "camarea", zone: zone.name, layer: "Common", values: { name: cameraAreaName(), ...where, scale_x: 2, scale_y: 2, scale_z: 2, Obj_arg0: n } }], "New camera and its area", { targets: [t], fn: () => t.rows.push(row) }); } catch (e) { ed.fail("The camera could not be added", e); return; } }
  else ed.edit("New camera", [t], () => { t.rows.push(row); });
  tried = { row, at, up }; ed.levelTab = "cameras"; ed.cameraTab = "play"; ed.viewport.sync(); ed.inspect({ type: "camera", zone: zone.name, row });
}
/** When a camera that moves by itself starts and arrives, and its way to look at. */
function Travel({ row, time, onTime, onRow }: { row: any; time: number; onTime: (t: number) => void; onRow: (v: any, key?: string) => void }) {
  const { start, end } = spiralTime(row), raf = React.useRef(0), [on, setOn] = React.useState(false), stop = () => { cancelAnimationFrame(raf.current); setOn(false); };
  React.useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const play = () => { if (on) { stop(); return; } setOn(true); const t0 = performance.now(), step = () => { const f = (performance.now() - t0) * 0.06; if (f >= end) { onTime(end); setOn(false); return; } onTime(f); raf.current = requestAnimationFrame(step); }; step(); };
  return <>
    <div className="flex items-center gap-2" data-travel><Button size="icon" variant="secondary" className="size-7 shrink-0" aria-label={on ? "Stop" : "Play its way"} title={on ? "Stop" : "Play its way"} onClick={play}>{on ? <Square /> : <Play />}</Button><input type="range" min={0} max={Math.max(1, end)} aria-label="Frame" className="h-4 min-w-0 flex-1 cursor-pointer accent-primary" value={Math.min(end, time)} onChange={(e) => { stop(); onTime(Number(e.target.value)); }} /><span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{Math.round(Math.min(end, time))} / {end}</span></div>
    <FieldRow label="Starts moving after" help="Frames it waits first. 60 are one second."><ScrubNumber name="start" int min={0} value={start} onValue={(v, k) => onRow({ num1: spiralNumber(v, end) }, k)} /></FieldRow>
    <FieldRow label="Arrives at" help="Frames from when the camera is switched on."><ScrubNumber name="end" int min={0} value={end} onValue={(v, k) => onRow({ num1: spiralNumber(start, v) }, k)} /></FieldRow>
  </>;
}
const GROUPS = ["wpoint", "axis", "up", "woffset", "vpanaxis"], COMMON = ["fovy", "roll", "camint", "woffset", "loffsetv", "loffset"], RED = 0xff3434;
let marioModel: THREE.Object3D[] | null = null, modelOf: any = null;

export function CameraEditor({ zone: zoneName, row: real }: { zone: string; row: any }) {
  const zone = ed.stage.zones.get(zoneName), t = zone?.cameras, box = React.useRef<HTMLCanvasElement>(null), live = !!t?.rows.includes(real);
  // While something is pulled the new values are only shown; they are written when it is let go.
  const [temp, setTemp] = React.useState<any>(null), [time, setTime] = React.useState(Infinity), [, redraw] = React.useReducer((n: number) => n + 1, 0), [through, setThrough] = React.useState(false), row = temp ? { ...real, ...temp } : real;
  const type = String(row.camtype), alone = MOVES_ALONE.has(type), stand = live ? standOf(zone, real) : null, pose = stand && cameraPose(row, { ...stand, time }), state = `${JSON.stringify(row)}|${time}|${stand ? [...stand.mario.toArray(), ...stand.up.toArray()].map(Math.round) : ""}|${ed.loadingModels}|${ed.drawable}|${ed.mode}`;
  // The game only looks at the field of view of a camera when a flag says so, which most zones do not even have a column for.
  const set = (values: any, label = "Change the camera", key?: string) => { setTemp(null); ed.edit(label, [t], () => { if ("fovy" in values && !("flag.nofovy" in values)) { if (!t.field("flag.nofovy") && values.fovy !== 45) addColumn(t, "flag.nofovy", 0); if (t.field("flag.nofovy")) values = { ...values, "flag.nofovy": 1 }; } Object.assign(real, values); }, key); }, latest = React.useRef<any>(null); latest.current = { row, real, stand, pose, set, temp, through };
  React.useEffect(() => { if (!live) { ed.inspecting = null; ed.notify(); } }, [live]);
  React.useEffect(() => { if (tried && tried.row !== real) tried = null; setTemp(null); setTime(Infinity); setThrough(false); return () => { ed.viewport?.rig.clear(); ed.framed = false; ed.viewport?.setPictureFov(null, ed.settings.fov || 50); }; }, [real]);
  // Of all the lines in the view, only those of its own areas stay bright.
  const keys = live ? usersOf(zone, real).map((u: any) => ed.viewport?.keyOfRow(u.row)).filter(Boolean).join("|") : "";
  React.useEffect(() => { ed.viewport?.mark(keys ? keys.split("|") : ["-"]); return () => ed.viewport?.mark(null); }, [keys, real]);
  React.useEffect(() => { const lib = ed.library; if (modelOf === lib) return; modelOf = lib; marioModel = null; void lib.get("Mario").then((list: any[]) => { if (modelOf === lib) { marioModel = list.map((a) => a.toGroup()); redraw(); } }).catch(() => {}); }, []);
  // The camera, what it looks at and Mario, to be pulled about in the 3D view.
  React.useEffect(() => {
    const v = ed.viewport, s = latest.current.stand as Stand | null, p = latest.current.pose; if (!v || !live || !s) return;
    const inv = s.zone.clone().invert(), handles: any[] = [], lines: any[] = [], side = new THREE.Vector3().crossVectors(s.up, s.front).normalize();
    handles.push({ id: "mario", at: s.mario, color: 0xff8a3c, size: 0.018, ground: true, model: marioModel, pose: new THREE.Matrix4().makeBasis(side, s.up, s.front).setPosition(s.mario) });
    if (p && !through) { if (canMove(type)) handles.push({ id: "eye", at: p.eye, look: p.target, up: p.up, color: RED, size: 0.026 }); else handles.push({ id: "eye", at: p.eye, look: p.target, up: p.up, color: RED, size: 0.026, quiet: false }); lines.push({ points: [p.eye, p.target], color: "#ff3434" }); }
    if (type in POINTS) { const w = new THREE.Vector3(row["wpoint.X"], row["wpoint.Y"], row["wpoint.Z"]).applyMatrix4(s.zone); handles.push({ id: "point", at: w, color: 0xffffff, size: 0.018 }); if (type === "CAM_TYPE_TOWER" || type === "CAM_TYPE_TRUNDLE" || type === "CAM_TYPE_2D_SLIDE") { const a = new THREE.Vector3(row["axis.X"], row["axis.Y"], row["axis.Z"]); if (a.lengthSq() < 0.01) a.set(0, 1, 0); a.normalize().transformDirection(s.zone); lines.push({ points: [w.clone().addScaledVector(a, -4000), w.clone().addScaledVector(a, 4000)], color: "#ffffff" }); } }
    v.rig.set({ handles, lines, active: !through && v.rig.active && handles.some((h) => h.id === v.rig.active) ? v.rig.active : null, on: {
      drag: (id: string, at: THREE.Vector3, _turn: any, up: THREE.Vector3 | null) => {
        const L = latest.current; if (id === "mario") { tried = { row: real, at, up: up ? up.clone() : L.stand.up }; redraw(); return; }
        if (id === "eye") { const got = fitCamera(L.row, L.stand, at); if (got) setTemp((x: any) => ({ ...x, ...got })); return; }
        const w = at.clone().applyMatrix4(inv), next = { "wpoint.X": Math.round(w.x), "wpoint.Y": Math.round(w.y), "wpoint.Z": Math.round(w.z) }, eye = L.pose?.eye; setTemp((x: any) => { const r = { ...real, ...x, ...next }; return { ...x, ...next, ...(type === "CAM_TYPE_POINT_FIX" && eye ? fitCamera(r, L.stand, eye) : null) }; });
      },
      drop: (id: string) => { const L = latest.current; if (id !== "mario" && L.temp) L.set(L.temp, "Move a camera"); },
    } });
  }, [state, through, live, marioModel]);
  React.useEffect(() => { if (!pose || !box.current || !ed.viewport) return; const id = requestAnimationFrame(() => { if (box.current && latest.current.pose) ed.viewport?.lookInto(box.current, latest.current.pose); }); return () => cancelAnimationFrame(id); }, [state]);
  // Looking through it: the view moves with the camera, and the camera with the view.
  React.useEffect(() => {
    const v = ed.viewport, L = latest.current; ed.framed = through; if (!v) return; if (!through || !L.pose) { v.setPictureFov(null, ed.settings.fov || 50); ed.notify(); return; }
    v.setPictureFov(L.pose.fov); v.fly.put(L.pose.eye, L.pose.target, L.pose.up); let at = v.camera.position.clone(), q = v.camera.quaternion.clone(), moved = 0; ed.notify();
    const off = v.on("frame", () => { if (v.fly.anim) { at = v.camera.position.clone(); q = v.camera.quaternion.clone(); return; } if (v.camera.position.distanceTo(at) < 1 && v.camera.quaternion.angleTo(q) < 0.002) return; const turned = v.camera.position.distanceTo(at) < 1; at = v.camera.position.clone(); q = v.camera.quaternion.clone(); moved = performance.now(); const N = latest.current, p0 = N.pose; if (!N.stand || !p0) return;
      // Turned on the spot: a camera that follows Mario goes around him, a still one looks somewhere else.
      const reach = p0.eye.distanceTo(p0.target), look = new THREE.Vector3(0, 0, -1).applyQuaternion(q); let got: any = null;
      if (!turned) got = fitCamera(N.row, N.stand, at); else if (type === "CAM_TYPE_POINT_FIX") { const w = p0.eye.clone().addScaledVector(look, reach).applyMatrix4(N.stand.zone.clone().invert()), next = { "wpoint.X": Math.round(w.x), "wpoint.Y": Math.round(w.y), "wpoint.Z": Math.round(w.z) }; got = { ...next, ...fitCamera({ ...N.row, ...next }, N.stand, p0.eye) }; } else if (type !== "CAM_TYPE_EYEPOS_FIX") got = fitCamera(N.row, N.stand, p0.target.clone().addScaledVector(look, -reach));
      if (got) setTemp((x: any) => ({ ...x, ...got })); });
    const timer = setInterval(() => { if (!moved || performance.now() - moved < 350 || v.fly.active || v.fly.keys.size) return; moved = 0; const N = latest.current; if (N.temp && Object.entries(N.temp).some(([k, v]) => Math.abs((N.real[k] || 0) - (v as number)) > 0.0005)) N.set(N.temp, "Move a camera"); else if (N.temp) setTemp(null); const p = N.stand && cameraPose({ ...N.real }, N.stand); if (p) v.fly.lookFrom(p.eye, p.target, p.up); }, 80);
    return () => { off(); clearInterval(timer); };
  }, [through, real]);
  if (!live) return null;
  const uses = (CAMERA_USES as any)[type] as Record<string, [string, string]> | undefined, names = t.fields.map((f: any) => f.name) as string[], users = usersOf(zone, real), id = String(real.id);
  const single = (f: string, label?: string, help?: string) => {
    const info = cameraField(f) as any, field = t.field(f); if (!field) return null; const angle = ANGLES(type, f) || f === "roll", text = field.type === 1 || field.type === 6, name = label || info.label, shown = f === "fovy" ? fovOf(row) : row[f];
    if (info.type === "flag") return <FieldRow key={f} label={name} help={help ?? info.text} inline><Flag name={f} value={!!row[f]} onValue={(v) => set({ [f]: v ? 1 : 0 })} /></FieldRow>;
    return <FieldRow key={f} label={name} help={help ?? info.text}>{text ? <TextValue name={f} value={row[f]} onValue={(v) => set({ [f]: v })} /> : <ScrubNumber name={f} value={angle ? Math.round(shown * DEG * 100) / 100 : shown} step={angle ? 1 : info.step || 1} int={field.type !== 2} onValue={(v, k) => set({ [f]: angle ? v / DEG : v }, undefined, k)} />}</FieldRow>;
  };
  const group = (g: string, label?: string, help?: string) => names.includes(`${g}.X`) ? <FieldRow key={g} label={label || (cameraField(g) as any).label || g} help={help ?? (cameraField(g) as any).text}><Vec3 name={g} step={g === "axis" || g === "up" || g === "vpanaxis" ? 0.05 : 10} values={["X", "Y", "Z"].map((a) => ({ value: row[`${g}.${a}`] }))} onValue={(i, v, k) => set({ [`${g}.${"XYZ"[i]}`]: v }, undefined, k)} /></FieldRow> : null;
  const main = Object.entries(uses || {}).map(([f, [label, help]]) => (GROUPS.includes(f) ? group(f, label, help) : single(f, label, help))), used = new Set([...Object.keys(uses || {}), ...COMMON, ...(alone ? ["num1"] : []), "camtype", "id", "version"]), rest = names.filter((n) => !used.has(n) && !used.has(n.split(".")[0]));
  const change = async () => { const o = await dialogs.open("cameraType", { type }); if (!o) return; const eye = pose?.eye || null, centre = type in POINTS && o in POINTS ? new THREE.Vector3(row["wpoint.X"], row["wpoint.Y"], row["wpoint.Z"]).applyMatrix4(stand!.zone) : null, next = retype(real, o, stand, eye, centre); set(Object.fromEntries(Object.entries(next).filter(([k, v]) => real[k] !== v)), "Change the camera's type"); };
  const putMario = () => ed.viewport.startPlacing({ kind: "start", name: "Mario", assets: [], keep: false, onPlace: (spot: any) => { tried = { row: real, at: spot.point.clone(), up: spot.normal.clone() }; redraw(); } });
  const newArea = () => { if (!stand) return; const v = ed.viewport, where = v.standOn(stand.mario, stand.up, stand.zone, stand.front); ed.addItems([{ kind: "camarea", zone: zoneName, layer: "Common", values: { name: cameraAreaName(), ...where, scale_x: 2, scale_y: 2, scale_z: 2, Obj_arg0: parseInt(id.slice(2), 16) } }], "New camera area"); };
  const remove = async () => { if (users.length && !(await dialogs.confirm({ title: "Delete this camera?", description: `${users.length} ${users.length === 1 ? "thing uses" : "things use"} it. They will use the normal camera instead.`, confirmLabel: "Delete", destructive: true }))) return; ed.inspecting = null; ed.edit("Delete a camera", [t], () => { t.rows.splice(t.rows.indexOf(real), 1); }); };
  const small = "h-7 px-2 text-xs", movable = !!pose && canMove(type);
  return (
    <div className="flex flex-col gap-4 p-4" data-camera-editor={id}>
      <div className="flex items-center gap-2"><Camera className="size-4 shrink-0 text-[#ff3434]" /><span className="min-w-0 flex-1 truncate text-sm font-semibold" title={id}>{titleOf(real)}</span><span className="shrink-0 text-xs text-muted-foreground">{zoneTitle(zoneName)}</span></div>
      <div className="relative aspect-video w-full overflow-hidden rounded-md border bg-black/40"><canvas ref={box} width={640} height={360} className={cn("size-full", !pose && "invisible")} />{!pose && <p className="absolute inset-0 m-0 flex items-center justify-center px-6 text-center text-[11px] text-muted-foreground">{type === "CAM_TYPE_EYEPOS_FIX_THERE" ? "This camera stays wherever the one before it was." : "What this type shows depends on things that only happen in the game."}</p>}{pose && <span className="absolute bottom-1.5 left-1.5 rounded bg-background/80 px-1.5 py-0.5 text-[10.5px] text-muted-foreground">{stand!.moved ? "Mario where you put him" : `Mario at ${stand!.from}`}</span>}</div>
      <div className="flex flex-wrap gap-1.5">
        {movable && <Button size="sm" variant={through ? "default" : "secondary"} className={small} data-through title="The 3D view shows what the camera shows. Look around and fly: the camera follows." onClick={() => { if (through) showCamera(zone, real); setThrough(!through); }}><Eye />{through ? "Done" : "Look through it and move it"}</Button>}
        {pose && !movable && <Button size="sm" variant="secondary" className={small} onClick={() => ed.viewport.fly.lookFrom(pose.eye, pose.target, pose.up)}><Eye />Go there</Button>}
        {movable && !through && <Button size="sm" variant="secondary" className={small} title="Brings the camera to where the 3D view is now" onClick={() => { const got = fitCamera(real, stand, ed.viewport.camera.position.clone()); if (got) set(got, "Camera from the view"); }}><Video />Bring it here</Button>}
        {stand && <Button size="sm" variant="secondary" className={small} title="Then click where Mario should stand, to see what the camera does there. Nothing is changed in the galaxy." onClick={putMario}><PersonStanding />Put Mario…</Button>}
        {stand?.moved && <Button size="sm" variant="ghost" className={small} title="Mario goes back where the camera is used" onClick={() => { tried = null; redraw(); }}><RotateCcw />Back</Button>}
      </div>
      {movable && <p className="-mt-1 m-0 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"><Move3d className="mt-0.5 size-3.5 shrink-0" />In the 3D view, pull the red camera to move it and the orange cube to walk Mario around.</p>}
      <Separator />
      <FieldRow label="How it follows"><button type="button" data-change-type onClick={() => void change()} className="flex w-full cursor-pointer items-center gap-3 rounded-md border bg-muted/30 p-2 text-left hover:bg-accent"><TypeSketch type={type} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{typeName(type)}</span><span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{(CAMERA_TYPES as any)[type]?.[1] || "A type used rarely."}</span></span><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></button></FieldRow>
      <Dials row={row} onValue={(values, done) => { if (done) set({ ...latest.current.temp, ...values }, "Move a camera"); else setTemp((x: any) => ({ ...x, ...values })); }} />
      {alone && <Travel row={row} time={time} onTime={setTime} onRow={(v, k) => set(v, "Change the camera", k)} />}
      {main}
      <Separator />
      {COMMON.map((f) => (used.has(f) && uses?.[f] ? null : GROUPS.includes(f) ? group(f) : single(f)))}
      <Collapsible className="group/other border-t pt-3"><CollapsibleTrigger className="cursor-pointer text-xs font-semibold">Other values</CollapsibleTrigger><CollapsibleContent className="flex flex-col gap-3.5 pt-3">{[...new Set(rest.map((n) => (GROUPS.includes(n.split(".")[0]) ? n.split(".")[0] : n)))].map((n) => (GROUPS.includes(n) ? group(n) : single(n)))}<FieldRow label="Name in the game" help="c: camera areas, s: start points, e: objects and events, o: others. The number is hexadecimal."><TextValue name="id" mono value={id} onValue={(v) => set({ id: v })} /></FieldRow></CollapsibleContent></Collapsible>
      <div className="flex flex-col gap-0.5 border-t pt-3"><div className="mb-1 text-xs font-semibold">Used by</div>{users.slice(0, 12).map((u: any, i: number) => <button key={i} type="button" className="cursor-pointer truncate rounded px-1.5 py-1 text-left text-xs hover:bg-accent" onClick={() => ed.select([u], { focus: true })}>{ed.titleOf(u)}</button>)}{!users.length && <p className="m-0 text-xs text-muted-foreground">{id.startsWith("c:") ? "No area calls it yet, so the game never shows it." : id.startsWith("s:") ? "No start point calls it." : "Called by the game itself."}</p>}
        {id.startsWith("c:") && stand && <Button size="sm" variant="secondary" className={cn(small, "mt-1.5 self-start")} title="A box around Mario: while he is inside, this camera is on" onClick={newArea}><Box />Add an area around Mario</Button>}</div>
      <div className="flex flex-wrap gap-1.5 border-t pt-3"><Button size="sm" variant="secondary" className={small} onClick={() => addCamera(zone, undefined, real)}><Copy />Duplicate</Button><Button size="sm" variant="ghost" className={cn(small, "text-destructive hover:text-destructive")} onClick={() => void remove()}><Trash2 />Delete</Button></div>
    </div>
  );
}
