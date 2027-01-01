// The light on things: the sets a zone uses, by number, and the colours of each set.
import * as React from "react";
import { Copy, Eye, EyeOff, Lightbulb, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Separator } from "@/components/ui/separator";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor } from "@/app/editor";
import { Hint } from "@/app/common";
import { LiveView, useStageStays, useWindowKeys } from "./LiveView";
import { FieldRow, Flag, ScrubNumber, TextValue, Vec3, newEditKey } from "@/app/fields";
import { nextFree } from "../../../js/core/stage.js";
import { newRow } from "../../../js/formats/bcsv.js";
import { zoneTitle } from "../../../js/core/names.js";
import { lightTitle } from "../../../js/data/light-words.js";

const hex = (row: any, p: string) => "#" + ["R", "G", "B"].map((c) => ((row[p + c] || 0) & 255).toString(16).padStart(2, "0")).join("");
const KINDS_OF_LIGHT = [["Player", "Mario", "The light on Mario and Luigi."], ["Strong", "Characters", "The light on characters, enemies and items."], ["Weak", "Weak light", "The light on things that should stand out less."], ["Planet", "Planets", "The light on planets, ground and scenery."]] as const;
function Swatch({ row }: { row: any }) { return <span className="flex shrink-0 overflow-hidden rounded border border-black/40">{["PlanetLight0Color", "PlanetLight1Color", "PlanetAmbient"].map((p) => <span key={p} className="h-3.5 w-2.5" style={{ background: hex(row, p) }} />)}</span>; }
export function LightsWindow({ close }: { close: (goesOn?: boolean) => void }) {
  useEditor(); useWindowKeys("lights"); const here = useStageStays(close), L = ed.lighting, [q, setQ] = React.useState(""), indexOf = (name?: string) => L?.rows.findIndex((x: any) => x.AreaLightName === name) ?? -1;
  // It begins with the light the galaxy itself uses.
  const [chosen, setChosen] = React.useState(() => { const own = L?.zoneTable(ed.stage?.name)?.rows; return Math.max(0, indexOf((own?.find((r: any) => r.LightID < 0) || own?.[0])?.AreaLightName ?? L?.rows[L.defaultIndex]?.AreaLightName)); });
  React.useEffect(() => () => { ed.viewport?.setLighting(ed.lighting, null); ed.notify(); }, []);
  if (!here || !L) return null;
  const at = L.rows[chosen] ? chosen : 0, tried = ed.viewport?.lightOverride ?? null, text = q.trim().toLowerCase(), zones = [...ed.stage.zones.values()].filter((z: any) => L.zoneTable(z.name)) as any[], sets = L.rows.map((row: any, i: number) => ({ row, i, title: lightTitle(row.AreaLightName) })).filter((s: any) => text && `${s.title} ${s.row.AreaLightName}`.toLowerCase().includes(text));
  const show = (i: number) => ed.tryLight(tried === i ? null : i), open = (i: number) => { setChosen(i); if (tried !== null) ed.tryLight(i); };
  const Line = ({ row, i, no, onNo, children }: any) => <div className={cn("group flex h-8 items-center gap-2 rounded px-1.5 hover:bg-accent/60", row && at === i && "bg-primary/12 ring-1 ring-inset ring-primary/20")} data-light={row?.AreaLightName}>{no !== undefined && <span className="w-6 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{no < 0 ? "all" : no}</span>}{row && <Swatch row={row} />}<button type="button" className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs" title={row?.AreaLightName} onClick={() => row && open(i)}>{row ? lightTitle(row.AreaLightName) : "Missing set"}</button>{children}<Hint title={tried === i ? "Back to the real light" : "Try it on everything"} hoverable={false}><button type="button" aria-label="Try this light" onClick={() => show(i)} className={cn("flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground", tried === i ? "text-sky-300" : "opacity-0 group-hover:opacity-100")}>{tried === i ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button></Hint></div>;
  const addTo = (z: any) => { const t = L.zoneTable(z.name), n = nextFree(t.rows.map((r: any) => r.LightID)); ed.edit(`Add light ${n}`, [t], () => { t.rows.push(newRow(t, { LightID: n, AreaLightName: L.rows[L.defaultIndex].AreaLightName })); }); };
  return (
    <><DialogHeader><DialogTitle>Lights</DialogTitle><DialogDescription>The colour and direction of the light on planets, characters and objects.</DialogDescription></DialogHeader><div className="flex min-h-0 flex-1 gap-4" data-lights>
    <div className="flex min-h-0 w-[380px] shrink-0 flex-col rounded-md border">
      <div className="shrink-0 border-b p-2"><div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a set of lights in the whole game" aria-label="Find a light" className="h-8 pl-7 text-xs" /></div></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {text ? <>{sets.slice(0, 200).map((s: any) => <Line key={s.i} row={s.row} i={s.i} />)}{!sets.length && <p className="py-6 text-center text-xs text-muted-foreground">Nothing with this name.</p>}</>
          : zones.map((z) => { const t = L.zoneTable(z.name); return <div key={z.name} className="mb-3"><div className="flex h-7 items-center gap-2 px-1.5 text-xs font-semibold"><span className="min-w-0 flex-1 truncate">{zoneTitle(z.name)}</span><Hint title="Add a light number" text="Light areas of this zone can then use it."><button type="button" aria-label={`Add a light to ${z.name}`} onClick={() => addTo(z)} className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"><Plus className="size-3.5" /></button></Hint></div>
            {t.rows.map((r: any, i: number) => { const at = L.rows.findIndex((x: any) => x.AreaLightName === r.AreaLightName); return <Line key={i} row={L.rows[at]} i={at} no={r.LightID}><SelectLight value={r.AreaLightName} onChange={(n) => ed.edit(`Light ${r.LightID}`, [t], () => { r.AreaLightName = n; })} /></Line>; })}
            {!t.rows.length && <p className="m-0 px-1.5 py-1 text-[11px] text-muted-foreground">Uses the light of the galaxy.</p>}</div>; })}
      </div>
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">"all" is the light everywhere. The numbers are used by light areas: inside one, its light replaces it.</p>
    </div>
    <Grip id="lights" gap={4} min={240} max={50} />
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <LiveView className="h-[clamp(160px,30vh,300px)] w-full" />
      <div className="min-h-0 flex-1 overflow-y-auto pr-2"><LightEditor key={at} row={L.rows[at]} onChoose={open} /></div>
    </div></div></>
  );
}
function SelectLight({ value, onChange }: { value: string; onChange: (n: string) => void }) { return <span className="opacity-0 group-hover:opacity-100 has-[[data-state=open]]:opacity-100"><SelectBox value={value} aria-label="Use another set" title="Use another set" className="h-6 w-7 px-1 [&>span]:hidden" onChange={(e) => onChange(e.target.value)}>{ed.lighting.rows.map((r: any, i: number) => <option key={i} value={r.AreaLightName}>{lightTitle(r.AreaLightName)}</option>)}</SelectBox></span>; }

function Colour({ row, p, label, set }: { row: any; p: string; label: string; set: (v: any, key?: string) => void }) {
  const key = React.useRef(newEditKey()), v = hex(row, p);
  return <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs"><input type="color" value={v} aria-label={label} onFocus={() => { key.current = newEditKey(); }} onChange={(e) => { const n = parseInt(e.target.value.slice(1), 16), signed = (x: number) => (x > 127 ? x - 256 : x); set({ [`${p}R`]: signed(n >> 16), [`${p}G`]: signed((n >> 8) & 255), [`${p}B`]: signed(n & 255) }, key.current); }} className="h-6 w-9 shrink-0 cursor-pointer rounded border border-input bg-transparent p-0.5" /><span className="truncate">{label}</span></label>;
}
function LightEditor({ row, onChoose }: { row: any; onChoose: (i: number) => void }) {
  const L = ed.lighting, t = L?.table; if (!t?.rows.includes(row)) return null;
  const set = (v: any, key?: string) => ed.edit("Change the light", [t], () => Object.assign(row, v), key), i = t.rows.indexOf(row), tried = ed.viewport?.lightOverride === i;
  const copy = () => { let name = `${row.AreaLightName} copy`, n = 2; while (t.rows.some((r: any) => r.AreaLightName === name)) name = `${row.AreaLightName} copy ${n++}`; const r = { ...row, AreaLightName: name }; ed.edit("New set of lights", [t], () => { t.rows.push(r); }); onChoose(t.rows.indexOf(r)); };
  return (
    <div className="flex flex-col gap-4" data-light-editor>
      <div className="flex items-center gap-2"><Lightbulb className="size-4 text-[#fff2b8]" /><span className="min-w-0 flex-1 truncate text-sm font-semibold" title={row.AreaLightName}>{lightTitle(row.AreaLightName)}</span><span className="text-xs text-muted-foreground">Set of lights</span></div>
      <p className="m-0 text-xs leading-relaxed text-muted-foreground">Every galaxy that uses this set changes with it. To change only this galaxy, make a copy and use that.</p>
      <div className="flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => ed.tryLight(tried ? null : i)}>{tried ? <EyeOff /> : <Eye />}{tried ? "Back to the real light" : "Try it on everything"}</Button><Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={copy}><Copy />Make a copy</Button></div>
      <div className="grid grid-cols-2 gap-6"><FieldRow label="Name"><TextValue name="AreaLightName" value={row.AreaLightName} onValue={(v) => set({ AreaLightName: v })} /></FieldRow>
      {t.has("Interpolate") && <FieldRow label="Blend time" help="Frames to change into this light. -1: the normal time."><ScrubNumber name="Interpolate" int min={-1} value={row.Interpolate} onValue={(v, k) => set({ Interpolate: v }, k)} /></FieldRow>}</div>
      <Separator /><div className="grid grid-cols-2 gap-x-6 gap-y-5">
      {KINDS_OF_LIGHT.map(([p, title, help]) => <div key={p} className="flex min-w-0 flex-col gap-3"><div><div className="text-xs font-semibold">{title}</div><p className="m-0 mt-0.5 text-[11px] text-muted-foreground">{help}</p></div>
        <div className="grid grid-cols-2 gap-2"><Colour row={row} p={`${p}Light0Color`} label="First light" set={set} /><Colour row={row} p={`${p}Light1Color`} label="Second light" set={set} /><Colour row={row} p={`${p}Ambient`} label="In the shade" set={set} /></div>
        {[0, 1].map((n) => <FieldRow key={n} label={n ? "Second light comes from" : "First light comes from"}><Vec3 name={`${p}Light${n}Pos`} step={100} values={["X", "Y", "Z"].map((a) => ({ value: row[`${p}Light${n}Pos${a}`] }))} onValue={(a, v, k) => set({ [`${p}Light${n}Pos${"XYZ"[a]}`]: v }, k)} /><label className="flex items-center gap-2 text-[11px] text-muted-foreground"><Flag name={`${p}Light${n}FollowCamera`} value={!!row[`${p}Light${n}FollowCamera`]} onValue={(v) => set({ [`${p}Light${n}FollowCamera`]: v ? 1 : 0 })} />Moves with the camera</label></FieldRow>)}</div>)}</div>
    </div>
  );
}
