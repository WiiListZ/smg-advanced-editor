// What a surface does, as fields: the same ones for the triangles of a collision and for the materials
// of a new model.
import * as React from "react";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { StepsButton, playSteps } from "@/app/footsteps";
import { codesIn, SOUND_CODES } from "../../js/formats/pa.js";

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
