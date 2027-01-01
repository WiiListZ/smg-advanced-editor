// What a surface does, as fields: the same ones for the triangles of a collision and for the materials
// of a new model.
import * as React from "react";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { StepsButton, playSteps } from "@/app/footsteps";
import { InfoTip } from "@/app/common";
import { NumberField } from "@/app/number-field";
import { SURFACES } from "../../js/editor/collision-colors.js";
import { CAMERA_CODES, codesIn, FLOOR_CODES, SOUND_CODES, WALL_CODES } from "../../js/formats/pa.js";

export const SURFACE_HELP = {
  other: "What it does when it is steep: the game tells ground from walls by how they lean.", ground: "What it does to whoever stands on it, where it is flat enough to be ground.", sound: "The sound of steps on it. The button plays it.", camera: "Whether the camera stops in front of it or passes through.",
  number: "The camera of the galaxy used while Mario stands here, by its number in the Cameras tab. None: the usual one.",
};
export const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
/** One code of a surface. keep: it can also be left as it is. */
export function CodeSelect({ list, value, onValue, label, keep, mixed, className }: { list: any[]; value: number | null; onValue: (n: number | null) => void; label: string; keep?: boolean; mixed?: boolean; className?: string }) {
  return <SelectBox aria-label={label} className={cn("h-8 w-full rounded-md border bg-background px-2 text-xs text-foreground", className)} value={mixed ? "mixed" : value === null ? "" : value} onChange={(e) => { if (e.target.value !== "mixed") onValue(e.target.value === "" ? null : Number(e.target.value)); }}>
    {mixed && <option value="mixed">Different</option>}{keep && <option value="">Keep as it is</option>}{list.map((c) => <option key={c.value} value={c.value} title={c.text}>{words(c.name)}</option>)}{!mixed && value !== null && !list.some((c) => c.value === value) && <option value={value}>{value}</option>}
  </SelectBox>;
}
/** The footsteps of a surface: a choice is heard at once, and again with the button. */
export function StepsSelect({ value, onValue, keep, mixed }: { value: number | null; onValue: (n: number | null) => void; keep?: boolean; mixed?: boolean }) {
  return <div className="flex min-w-0 gap-1"><div className="min-w-0 flex-1"><CodeSelect label="Footsteps" list={codesIn(SOUND_CODES, ed.game.id)} value={value} keep={keep} mixed={mixed} onValue={(n) => { onValue(n); if (n) void playSteps(n).catch(() => {}); }} /></div><StepsButton code={mixed ? null : value} /></div>;
}
/** The camera a surface calls, by its number; 255 is none. */
export function CameraNumber({ value, mixed, onValue }: { value: number; mixed?: boolean; onValue: (n: number) => void }) {
  return value === 255 && !mixed ? <button type="button" onClick={() => onValue(0)} className="h-8 w-full cursor-pointer rounded-md border bg-background px-2 text-left text-xs text-foreground hover:bg-accent" aria-label="Camera number">None</button> : <NumberField aria-label="Camera number" value={mixed ? 255 : value} min={0} max={255} step={1} onValue={(v) => onValue(Math.round(v))} />;
}
export interface SurfaceCodes { Floor_code: number; Wall_code: number; Sound_code: number; Camera_through: number; camera_id: number }
const Row = ({ label, help, children }: { label: string; help: string; children: React.ReactNode }) => <div className="flex min-w-0 flex-col gap-1"><span className="flex items-center gap-1 text-[11px] text-muted-foreground">{label}<InfoTip text={help} className="size-3" /></span>{children}</div>;
/** Everything a surface can do, two fields on a line. */
export function SurfaceFields({ codes, mixed, onChange }: { codes: SurfaceCodes; mixed?: (k: keyof SurfaceCodes) => boolean; onChange: (patch: Partial<SurfaceCodes>) => void }) {
  const mix = (k: keyof SurfaceCodes) => !!mixed?.(k);
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2" data-surface-fields>
    <Row label="Ground" help={SURFACE_HELP.ground}><CodeSelect label="Ground" list={codesIn(FLOOR_CODES, ed.game.id)} value={codes.Floor_code} mixed={mix("Floor_code")} onValue={(v) => onChange({ Floor_code: v! })} /></Row>
    <Row label="Walls" help={SURFACE_HELP.other}><CodeSelect label="Walls" list={WALL_CODES} value={codes.Wall_code} mixed={mix("Wall_code")} onValue={(v) => onChange({ Wall_code: v! })} /></Row>
    <Row label="Footsteps" help={SURFACE_HELP.sound}><StepsSelect value={codes.Sound_code} mixed={mix("Sound_code")} onValue={(v) => onChange({ Sound_code: v! })} /></Row>
    <Row label="Camera" help={SURFACE_HELP.camera}><CodeSelect label="Camera" list={CAMERA_CODES} value={codes.Camera_through} mixed={mix("Camera_through")} onValue={(v) => onChange({ Camera_through: v! })} /></Row>
    <Row label="Camera number" help={SURFACE_HELP.number}><CameraNumber value={codes.camera_id} mixed={mix("camera_id")} onValue={(camera_id) => onChange({ camera_id })} /></Row>
  </div>;
}
/** The options of a list of surfaces: what the ground does, and what walls do. */
export const surfaceOptions = () => { const all = codesIn(SURFACES, ed.game.id) as any[]; return [["Ground", "Floor_code"], ["Walls", "Wall_code"]].map(([label, part]) => <optgroup key={part} label={label}>{all.filter((x) => x.part === part).map((x) => <option key={x.key} value={x.key} title={x.text}>{x.title}</option>)}</optgroup>); };
