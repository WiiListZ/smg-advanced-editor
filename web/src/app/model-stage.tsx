// The small 3D views of the windows: one thing at a time, turned with the mouse.
import * as React from "react";
import { Loader2, Pause, PersonStanding, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Hint } from "@/app/common";
import { ed } from "@/app/editor";
import { SelectBox } from "@/components/ui/select-box";
import { ModelView } from "../../js/editor/model-view.js";
import { ModelAsset } from "../../js/editor/model-asset.js";
import { LightTable } from "../../js/editor/tev.js";
import { areaLines, gravityLines } from "../../js/editor/shapes.js";
import { colorFrame, GROUPS as COPIES } from "../../js/data/object-models.js";
import { colorOf } from "../../js/data/colors.js";
import { fileName } from "../../js/data/animation-names.js";

/** A 3D view that lives as long as the element. */
export function useModelView() {
  const box = React.useRef<HTMLDivElement>(null), [view, setView] = React.useState<any>(null);
  React.useEffect(() => { const v = new ModelView(box.current!); v.setPlaying(ed.settings.animations !== false); setView(v); (window as any).modelView = v; return () => { v.dispose(); setView(null); }; }, []);
  return { box, view };
}
export function StageButton({ label, text, on, onClick, children }: { label: string; text?: string; on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <Hint title={label} text={text}><button type="button" aria-label={label} aria-pressed={on} onClick={onClick} className={cn("flex size-7 cursor-pointer items-center justify-center rounded-md bg-black/45 text-white/85 hover:bg-black/70 hover:text-white [&_svg]:size-3.5", on && "bg-white/90 text-black hover:bg-white hover:text-black")}>{children}</button></Hint>;
}
const isIdle = (f: any, a: any) => !!a?.anims.bck && a.anims.bck.file?.path === f.path;
/** Where the copies of a ring stand; one in the middle for everything else. */
function copiesOf(name: string, values: any) {
  const g = (COPIES as any)[name]; if (!g?.count) return null; const arg = ([i, d]: [number, number]) => { const v = values?.[`Obj_arg${i}`]; return v > 0 ? v : d; }, n = Math.min(24, arg(g.count)), r = arg(g.radius);
  return Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, 0, Math.sin(i / n * Math.PI * 2) * r]);
}
/** A model that is not in the game yet. */
export function MadeStage({ bmd, className }: { bmd: Uint8Array; className?: string }) {
  const { box, view } = useModelView(); React.useEffect(() => { if (!view) return; const a = new ModelAsset("Model", [{ path: "Model.bmd", data: bmd }], new LightTable(), { light: "Planet" }) as any; a.kcl = null; view.setAssets([a]); view.turn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches && ed.settings.animations !== false); }, [view, bmd]);
  return <div data-object-stage="ready" data-made-model className={cn("relative overflow-hidden rounded-md bg-[#1d1f23]", className)}><div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" /></div>;
}
/** An object in 3D: drag to turn it, wheel to zoom, right button to move it. `fallback`: shown when it has no model. */
export function ObjectStage({ kind, name, values, className, fallback }: { kind: string; name: string; values?: any; className?: string; fallback?: React.ReactNode }) {
  const { box, view } = useModelView(), [state, setState] = React.useState<"loading" | "ready" | "none">("loading"), [playing, setPlaying] = React.useState(ed.settings.animations !== false), [mario, setMario] = React.useState(false), [anim, setAnim] = React.useState("");
  const main = view?.assets?.find((a: any) => a.files.some((f: any) => /\.bck$/i.test(f.path))) || null, list = state === "ready" && main ? main.files.filter((f: any) => /\.bck$/i.test(f.path)) : [], moves = state === "ready" && !!view?.assets.some((a: any) => a.animated);
  React.useEffect(() => {
    if (!view) return; let off = false; setState("loading"); setAnim("");
    void (async () => {
      const row = { name, kind, ...values, scale_x: 1, scale_y: 1, scale_z: 1 };
      if (["gravity", "area", "camarea"].includes(kind)) { const pts = kind === "gravity" ? gravityLines({ Range: 1000, Distant: 0, ...row }, null) : areaLines(row); if (off) return; view.setAssets([]); view.setLines([[pts, colorOf(kind, row)]]); setState(pts.length ? "ready" : "none"); }
      else { const assets = await ed.library.copies(name, colorFrame(row)); if (off) { assets.forEach((a: any) => a.dispose()); return; } if (view.lines.children.length) view.setLines([]); view.setAssets(assets, { copies: copiesOf(name, values) }); setState(assets.some((a: any) => a.draws.length) ? "ready" : "none"); }
      view.turn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches && ed.settings.animations !== false);
    })();
    return () => { off = true; };
  }, [view, kind, name]);
  React.useEffect(() => { if (!view) return; let off = false; void (async () => { const m = mario ? await ed.library.copies("Mario") : []; if (off) m.forEach((a: any) => a.dispose()); else if (m.length || view.friends.length) view.setFriends(m); })(); return () => { off = true; }; }, [view, mario, name]);
  const toggle = () => { view?.setPlaying(!playing); setPlaying(!playing); };
  return (
    <div data-object-stage={state} className={cn("relative overflow-hidden rounded-md bg-[#1d1f23]", className)} onKeyDown={(e) => { if (e.key === " " && e.target === view?.canvas) { e.preventDefault(); e.stopPropagation(); toggle(); } }}>
      <div ref={box} className={cn("absolute inset-0 cursor-grab active:cursor-grabbing", state === "none" && "invisible")} />
      {state === "none" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-[11px] text-white/60">{fallback}<span>Nothing to see: it has no model of its own.</span></div>}
      {state === "loading" && <Loader2 className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/50" />}
      {state === "ready" && <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1">
        {moves && <StageButton label={playing ? "Stop the animation" : "Play the animation"} onClick={toggle}>{playing ? <Pause /> : <Play />}</StageButton>}
        {list.length > 1 && <SelectBox aria-label="Animation" value={anim || list.find((f: any) => isIdle(f, main))?.path || ""} onChange={(e) => { setAnim(e.target.value); const f = main.files.find((x: any) => x.path === e.target.value); main.play("bck", f || null); view.time = 0; view.setPlaying(true); setPlaying(true); }} className="h-7 min-w-0 max-w-[150px] border-0 bg-black/45 text-white/90">{!list.some((f: any) => isIdle(f, main)) && !anim && <option value="">Animations</option>}{list.map((f: any) => <option key={f.path} value={f.path}>{fileName(f.path)}</option>)}</SelectBox>}
        <span className="flex-1" />
        <StageButton label="Mario beside it" text="Shows how big it is." on={mario} onClick={() => setMario(!mario)}><PersonStanding /></StageButton>
        <StageButton label="Back to the start" text="Drag to turn it, use the wheel to zoom, drag with the right button to move it." onClick={() => { if (view) { view.touched = false; view.frame(false); } }}><RotateCcw /></StageButton>
      </div>}
    </div>
  );
}
