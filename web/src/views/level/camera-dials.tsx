// The parts of the camera editor one can turn and pull: the dials, the distance, and the cards to choose
// how a camera follows Mario.
import * as React from "react";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { CAMERA_TYPES } from "../../../js/data/fields.js";
import { COMMON_TYPES, TURN } from "../../../js/core/cameras.js";

const DEG = 180 / Math.PI, wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** Pointer drag on an SVG: angle around its middle. */
function useTurn(onAngle: (x: number, y: number, done: boolean) => void) {
  const down = React.useRef(false), last = React.useRef([0, 0]), at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); last.current = [((e.clientX - r.left) / r.width) * 100 - 50, ((e.clientY - r.top) / r.height) * 100 - 50]; return last.current; };
  return { onPointerDown: (e: React.PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); down.current = true; const [x, y] = at(e); onAngle(x, y, false); }, onPointerMove: (e: React.PointerEvent) => { if (down.current) { const [x, y] = at(e); onAngle(x, y, false); } }, onPointerUp: (e: React.PointerEvent) => { if (!down.current) return; down.current = false; const [x, y] = at(e); onAngle(x, y, true); } };
}
const Eye = ({ x, y, angle }: { x: number; y: number; angle: number }) => <g transform={`translate(${x} ${y}) rotate(${angle * DEG})`}><path d="M -5 -4 H 4 V 4 H -5 Z M 4 -2 L 9 -5 V 5 L 4 2 Z" fill="#ff3434" /></g>;
/** A value on a slider with its name and what it is now. */
export function Slide({ label, shown, value, min = 0, max = 1000, dial, onValue }: { label: string; shown: string; value: number; min?: number; max?: number; dial?: string; onValue: (v: number, done: boolean) => void }) {
  const done = (e: React.SyntheticEvent<HTMLInputElement>) => onValue(Number(e.currentTarget.value), true);
  return <label className="flex min-w-0 flex-col gap-1"><span className="flex gap-2 text-[11px] text-muted-foreground"><span className="min-w-0 flex-1 truncate">{label}</span><span className="tabular-nums text-foreground">{shown}</span></span>
    <input type="range" min={min} max={max} aria-label={label} data-dial={dial} className="h-4 w-full cursor-pointer accent-primary" value={Math.max(min, Math.min(max, Math.round(value)))} onChange={(e) => onValue(Number(e.target.value), false)} onPointerUp={done} onKeyUp={done} /></label>;
}
/** How a camera stands, to be turned by hand: seen from above, seen from the side, and how far. Only what its type has. */
export function Dials({ row, onValue, children }: { row: any; onValue: (values: any, done: boolean) => void; children?: React.ReactNode }) {
  const T = (TURN as any)[row.camtype] as any; const range = row.camtype === "CAM_TYPE_FOLLOW" || row.camtype === "CAM_TYPE_WONDER_PLANET", far = range ? ((row["axis.X"] || 1200) + (row["axis.Y"] || 800)) / 2 : row.dist, what = T?.point ? "the point" : "Mario";
  const side = T?.side ? wrap(row[T.side[0]] * T.side[1] + T.side[2]) : 0, rise = T?.rise ? wrap(row[T.rise[0]] * T.rise[1]) : 0, r4 = (n: number) => Math.round(n * 1e4) / 1e4, snap = (a: number) => { const d = a * DEG, n = Math.round(d / 15) * 15; return Math.abs(d - n) < 2.5 ? n / DEG : a; };
  const above = useTurn((x, y, done) => onValue({ [T.side[0]]: r4(wrap((snap(Math.atan2(x, y)) - T.side[2]) * T.side[1])) }, done)), beside = useTurn((x, y, done) => onValue({ [T.rise[0]]: r4(Math.max(-1.55, Math.min(1.55, snap(Math.atan2(-y, Math.max(0.001, x + 30))))) * T.rise[1]) }, done));
  const steps = Math.log(20000 / 200), setFar = (v: number, done: boolean) => { const d = Math.round(200 * Math.exp((v / 1000) * steps) / 10) * 10; onValue(range ? { "axis.X": Math.round((row["axis.X"] || 1200) * d / far), "axis.Y": Math.round((row["axis.Y"] || 800) * d / far) } : { dist: d }, done); };
  const R = 38, sx = Math.sin(side) * R, sy = Math.cos(side) * R, L = 62, rx = -30 + Math.cos(rise) * L, ry = -Math.sin(rise) * L * 0.72;
  const head = "text-[11px] text-muted-foreground", face = "size-20 shrink-0 cursor-grab touch-none rounded-md border bg-black/20 active:cursor-grabbing";
  return (
    <div className="flex min-w-0 items-center gap-4" data-dials>
        {T?.side && <div className="flex flex-col items-center gap-1"><svg viewBox="-50 -50 100 100" className={face} role="slider" aria-label={`Around ${what}`} aria-valuenow={Math.round(side * DEG)} data-dial="side" {...above}>
          <circle r={R} fill="none" stroke="currentColor" strokeOpacity="0.25" />{Array.from({ length: 8 }, (_, i) => <line key={i} x1="0" y1={R - 3} x2="0" y2={R + 3} stroke="currentColor" strokeOpacity="0.35" transform={`rotate(${i * 45})`} />)}
          <path d={`M 0 0 L ${sx} ${sy}`} stroke="#ff3434" strokeOpacity="0.5" strokeDasharray="3 2" /><circle r="5" fill="#ff8a3c" />{T.faces && <path d="M -3.5 6 L 0 12 L 3.5 6 Z" fill="#ff8a3c" />}<Eye x={sx} y={sy} angle={Math.atan2(-sy, -sx)} />
        </svg><span className={head}>From above</span></div>}
        {T?.rise && <div className="flex flex-col items-center gap-1"><svg viewBox="-50 -50 100 100" className={face} role="slider" aria-label={`Height over ${what}`} aria-valuenow={Math.round(rise * DEG)} data-dial="rise" {...beside}>
          <line x1="-46" y1="0" x2="46" y2="0" stroke="currentColor" strokeOpacity="0.35" /><path d={`M -30 ${-L * 0.72} A ${L} ${L * 0.72} 0 0 1 -30 ${L * 0.72}`} fill="none" stroke="currentColor" strokeOpacity="0.25" />
          <path d={`M -30 0 L ${rx} ${ry}`} stroke="#ff3434" strokeOpacity="0.5" strokeDasharray="3 2" /><circle cx="-30" cy="-4" r="4.5" fill="#ff8a3c" /><Eye x={rx} y={ry} angle={Math.atan2(-ry, -30 - rx)} />
        </svg><span className={head}>From the side</span></div>}
      <div className="flex min-w-40 max-w-80 flex-1 flex-col gap-2.5">
        {(T || row.camtype === "CAM_TYPE_2D_SLIDE") && <Slide label={range ? "Distance, about" : `Distance from ${what}`} shown={String(Math.round(far))} dial="far" value={Math.log(Math.max(200, far) / 200) / steps * 1000} onValue={setFar} />}
        {children}
      </div>
    </div>
  );
}

// Small drawings of what each kind does: orange is Mario, red the camera, grey the way they move.
const M = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="3" fill="#ff8a3c" />, C = ({ x, y, a = 0 }: { x: number; y: number; a?: number }) => <path d="M -4 -3 H 3 V 3 H -4 Z M 3 -1.5 L 7 -4 V 4 L 3 1.5 Z" fill="#ff3434" transform={`translate(${x} ${y}) rotate(${a})`} />, W = ({ d }: { d: string }) => <path d={d} fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" />, D = ({ d }: { d: string }) => <path d={d} fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" strokeDasharray="2.5 2" />;
const SKETCH: Record<string, React.ReactNode> = {
  CAM_TYPE_XZ_PARA: <><W d="M 6 34 H 58" /><M x={22} y={30} /><M x={46} y={30} /><C x={12} y={12} a={60} /><C x={36} y={12} a={60} /><D d="M 20 10 H 30" /></>, CAM_TYPE_FOLLOW: <><W d="M 6 34 H 58" /><M x={46} y={30} /><C x={16} y={20} a={18} /><D d="M 24 24 L 41 29" /></>,
  CAM_TYPE_EYEPOS_FIX: <><W d="M 6 34 H 58" /><M x={14} y={30} /><M x={50} y={30} /><C x={32} y={9} a={90} /><D d="M 28 16 L 16 27 M 36 16 L 48 27" /></>, CAM_TYPE_POINT_FIX: <><W d="M 6 34 H 58" /><C x={12} y={14} a={25} /><D d="M 20 18 L 44 28" /><rect x="44" y="26" width="6" height="6" fill="currentColor" opacity="0.8" /></>,
  CAM_TYPE_TOWER: <><rect x="27" y="4" width="10" height="32" fill="currentColor" opacity="0.18" /><D d="M 12 24 A 20 7 0 0 0 52 24" /><M x={32} y={28} /><C x={12} y={22} a={20} /></>, CAM_TYPE_WONDER_PLANET: <><circle cx="32" cy="34" r="15" fill="currentColor" opacity="0.18" /><M x={32} y={16} /><C x={32} y={5} a={90} /><D d="M 14 22 A 21 21 0 0 1 24 13 M 40 13 A 21 21 0 0 1 50 22" /></>,
  CAM_TYPE_2D_SLIDE: <><W d="M 6 14 H 58" /><M x={20} y={10} /><M x={44} y={10} /><C x={20} y={32} a={-90} /><C x={44} y={32} a={-90} /><D d="M 26 33 H 38" /></>, CAM_TYPE_CUBE_PLANET: <><rect x="20" y="16" width="24" height="22" fill="currentColor" opacity="0.18" /><M x={32} y={12} /><C x={17} y={5} a={30} /><D d="M 46 14 V 34" /></>,
  CAM_TYPE_OBJ_PARALLEL: <><rect x="34" y="18" width="14" height="14" fill="currentColor" opacity="0.25" /><C x={13} y={14} a={20} /><D d="M 21 17 L 33 23" /></>, CAM_TYPE_EYEPOS_FIX_THERE: <><W d="M 6 34 H 58" /><M x={48} y={30} /><C x={18} y={14} a={28} /><D d="M 8 14 H 12" /></>,
};
export function TypeSketch({ type, className }: { type: string; className?: string }) { return <svg viewBox="0 0 64 40" className={cn("h-10 w-16 shrink-0 rounded bg-black/25", className)} aria-hidden>{SKETCH[type] || <><W d="M 6 34 H 58" /><M x={44} y={30} /><C x={18} y={16} a={25} /></>}</svg>; }
const words = (t: string) => (CAMERA_TYPES as any)[t] || [t.replace("CAM_TYPE_", "").toLowerCase().replaceAll("_", " "), ""];
function Cards({ value, onValue }: { value: string; onValue: (t: string) => void }) {
  return <div className="grid grid-cols-2 gap-2">{Object.keys(COMMON_TYPES).map((t) => <button key={t} type="button" data-type={t} onClick={() => onValue(t)} className={cn("flex cursor-pointer items-center gap-3 rounded-md border p-2 text-left hover:bg-accent", value === t && "border-primary bg-primary/10")}><TypeSketch type={t} className="h-12 w-[77px]" /><span className="min-w-0"><span className="block text-xs font-medium">{words(t)[0]}</span><span className="block text-[11px] leading-snug text-muted-foreground">{words(t)[1]}</span></span></button>)}</div>;
}
export function CameraTypeDialog({ type, close }: { type: string; close: (v?: any) => void }) {
  const [value, setValue] = React.useState(type), others = Object.keys(CAMERA_TYPES).filter((t) => !(t in COMMON_TYPES));
  return <><DialogHeader><DialogTitle>How should it follow Mario?</DialogTitle><DialogDescription>The camera stays where it is when the new kind can do that.</DialogDescription></DialogHeader><Cards value={value} onValue={setValue} />
    <label className="flex items-center gap-3 text-xs"><span className="shrink-0 text-muted-foreground">Other kinds, for special places</span><SelectBox className="h-8 min-w-0 flex-1" aria-label="Other kinds" value={value in COMMON_TYPES ? "" : value} onChange={(e) => e.target.value && setValue(e.target.value)}><option value="">Choose…</option>{others.map((t) => <option key={t} value={t}>{words(t)[0]}</option>)}</SelectBox></label>
    {!(value in COMMON_TYPES) && words(value)[1] && <p className="m-0 text-xs text-muted-foreground">{words(value)[1]}</p>}
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button disabled={value === type} onClick={() => close(value)}>Change</Button></DialogFooter></>;
}
export function NewCameraDialog({ close }: { close: (v?: any) => void }) {
  const [value, setValue] = React.useState("CAM_TYPE_XZ_PARA"), [area, setArea] = React.useState(true);
  return <><DialogHeader><DialogTitle>New camera</DialogTitle><DialogDescription>It starts from what the 3D view shows now.</DialogDescription></DialogHeader><Cards value={value} onValue={setValue} />
    <label className="flex cursor-pointer items-center gap-4 rounded-lg border bg-muted/20 px-4 py-3"><span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">Turn it on in an area around here</span><span className="block text-xs leading-relaxed text-muted-foreground">Adds a box in the middle of the view. While Mario is inside, the game uses this camera.</span></span><Switch checked={area} onCheckedChange={setArea} aria-label="Add an area" /></label>
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button onClick={() => close({ type: value, area })}>Add the camera</Button></DialogFooter></>;
}
