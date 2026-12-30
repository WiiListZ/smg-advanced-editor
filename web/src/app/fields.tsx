// The boxes of the Inspector: a label, the value, and what it means underneath.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { SelectBox } from "@/components/ui/select-box";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { ed } from "./editor";
import { Hint, InfoTip } from "./common";

const fmt = (n: number, int: boolean) => (int ? String(n) : String(Number(n.toFixed(3))));
let edits = 0;
/** Every change made with the same key becomes one undo step. */
export const newEditKey = () => `edit${++edits}`;
export const AXIS = [["X", "text-red-400"], ["Y", "text-green-400"], ["Z", "text-blue-400"]] as const;

// Number input that commits on Enter/blur and stays in sync with live edits.
function NumberInput({ value, mixed, onCommit, int, min, max, label }: { value: number; mixed?: boolean; onCommit: (v: number) => void; int?: boolean; min?: number; max?: number; label?: string }) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    let v = Number(draft.replace(",", ".")); const empty = draft.trim() === ""; setDraft(null);
    if (empty || !Number.isFinite(v)) return;
    if (int) v = Math.round(v); if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v);
    if (v !== value || mixed) onCommit(v);
  };
  return <input aria-label={label} className="h-7 w-full min-w-0 bg-transparent px-1.5 text-[12.5px] tabular-nums outline-none" placeholder={mixed ? "different" : undefined} value={draft ?? (mixed ? "" : fmt(value ?? 0, !!int))} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onFocus={(e) => e.target.select()}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setDraft(null); (e.target as HTMLInputElement).blur(); } }} />;
}

/** A number box with a draggable label on the left (drag left/right to change the value). onValue gets
 *  an undo key: the values of one drag share it. */
export function ScrubNumber({ label, color, value, mixed, onValue, step = 1, int, min, max, name }: { label?: React.ReactNode; color?: string; value: number; mixed?: boolean; onValue: (v: number, key?: string) => void; step?: number; int?: boolean; min?: number; max?: number; name?: string }) {
  const latest = React.useRef({ value, onValue }); latest.current = { value, onValue };
  const tidy = (v: number) => { v = int ? Math.round(v) : Math.round(v * 1000) / 1000; if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v); return v; };
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault(); const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const start = value ?? 0, x0 = e.clientX, key = newEditKey();
    const move = (ev: PointerEvent) => { const k = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1, base = Math.abs(step) >= 1 && Math.abs(start) > 1000 ? 10 : 1, v = tidy(start + (ev.clientX - x0) * step * k * base); if (v !== latest.current.value) latest.current.onValue(v, key); };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
  };
  const nudging = React.useRef<{ key: string; v: number } | null>(null), box = React.useRef<HTMLDivElement>(null);
  const nudge = (direction: number, big: boolean, count = 1) => { const n = (nudging.current ??= { key: newEditKey(), v: latest.current.value ?? 0 }); n.v = tidy(n.v + direction * step * count * (big ? 10 : 1)); latest.current.onValue(n.v, n.key); };
  const stop = () => { nudging.current = null; };
  React.useEffect(() => {
    const el = box.current; if (!el) return; let idle: number | undefined;
    const wheel = (e: WheelEvent) => { if (!el.contains(document.activeElement) || !e.deltaY) return; e.preventDefault(); nudge(e.deltaY < 0 ? 1 : -1, e.shiftKey); window.clearTimeout(idle); idle = window.setTimeout(stop, 350); };
    el.addEventListener("wheel", wheel, { passive: false }); return () => { el.removeEventListener("wheel", wheel); window.clearTimeout(idle); };
  }, []);
  const at = value ?? 0;
  return (
    <div ref={box} data-field={name} className="flex h-7 min-w-0 flex-1 items-center overflow-hidden rounded-md border border-input bg-black/20 focus-within:ring-2 focus-within:ring-ring">
      {label !== undefined && <Hint title="Drag to change" text="Drag left or right to change the value. Hold Shift for big steps, Alt for small steps."><span onPointerDown={onPointerDown} className={cn("flex h-full cursor-ew-resize select-none items-center border-r bg-muted px-1.5 text-[10px] font-bold hover:bg-accent", color)}>{label}</span></Hint>}
      <NumberInput label={name} value={value} mixed={mixed} onCommit={(v) => onValue(v)} int={int} min={min} max={max} />
      <NumberStepper className="static h-full shrink-0 rounded-none border-y-0 border-r-0" canUp={max === undefined || at < max} canDown={min === undefined || at > min} onStep={nudge} onDone={stop} />
    </div>
  );
}

/** Label, control and explanation of one value. */
export function FieldRow({ label, help, children, action, inline }: { label: React.ReactNode; help?: string; children: React.ReactNode; action?: React.ReactNode; inline?: boolean }) {
  const head = <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><span className="truncate">{label}</span>{help && <InfoTip title={typeof label === "string" ? label : undefined} text={help} />}{action && <span className="ml-auto flex shrink-0 items-center gap-1 normal-case tracking-normal">{action}</span>}</div>;
  return <div className="flex flex-col gap-1.5">{inline ? <div className="flex items-center justify-between gap-2">{head}{children}</div> : <>{head}{children}</>}{help && ed.settings.showDescriptions !== false && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground/80">{help}</p>}</div>;
}
export function Vec3({ values, onValue, step = 10, name }: { values: { value: number; mixed?: boolean }[]; onValue: (axis: number, v: number, key?: string) => void; step?: number; name: string }) {
  return <div className="flex gap-1.5">{AXIS.map(([l, color], i) => <ScrubNumber key={l} name={`${name}_${"xyz"[i]}`} label={l} color={color} step={step} value={values[i].value} mixed={values[i].mixed} onValue={(v, k) => onValue(i, v, k)} />)}</div>;
}
export function Choice({ value, options, onValue, name, number }: { value: any; options: [any, string][]; onValue: (v: any) => void; name: string; number?: boolean }) {
  const known = options.some(([v]) => v === value), [free, setFree] = React.useState(false);
  return <div className="flex flex-col gap-1">
    <SelectBox className="h-7 w-full" aria-label={name} value={free ? "other…" : value} onChange={(e) => { const t = e.target.value; if (t === "other…") { setFree(true); return; } setFree(false); onValue(number ? Number(t) : t); }}>{options.map(([v, l]) => <option key={String(v)} value={v}>{l}</option>)}{!known && !free && <option value={value}>{`${value} (not in the list)`}</option>}{number && <option value="other…">Another number…</option>}</SelectBox>
    {free && <ScrubNumber name={name} value={Number(value) || 0} int onValue={onValue} />}
  </div>;
}
export function TextValue({ value, onValue, name, placeholder, mono }: { value: string; onValue: (v: string) => void; name: string; placeholder?: string; mono?: boolean }) {
  const [draft, setDraft] = React.useState<string | null>(null), done = () => { if (draft !== null && draft !== value) onValue(draft); setDraft(null); };
  return <Input aria-label={name} data-field={name} value={draft ?? value ?? ""} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setDraft(null); } }} className={cn("h-7 text-xs", mono && "font-mono")} />;
}
export function Flag({ value, onValue, name }: { value: boolean; onValue: (v: boolean) => void; name: string }) { return <Switch checked={value} onCheckedChange={onValue} aria-label={name} data-field={name} />; }
