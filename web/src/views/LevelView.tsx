// The galaxy editor: tools on top, lists on the left, the 3D view, the Inspector on the right.
import * as React from "react";
import { ArrowLeft, Camera, CircleAlert, Copy, Lightbulb, ListTree, Mouse, Star, ToggleRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ed, useEditor, useHover, KINDS } from "@/app/editor";
import { Hint } from "@/app/common";
import { Toolbar } from "@/app/Toolbar";
import { MenuAt } from "@/app/menu-at";
import { copyCameraCoords } from "@/app/commands";
import { contextActions } from "@/app/context-actions";
import { zoneTitle } from "../../js/core/names.js";
import { Outliner } from "./level/Outliner";
import { Inspector } from "./level/Inspector";
import { StarsPanel } from "./level/StarsPanel";
import { CamerasPanel } from "./level/CamerasPanel";
import { IntroFrame, IntroTimeline, PictureFrame } from "./level/IntroTimeline";
import { BAR, useIntroOpen } from "@/app/intro";
import { playCamera, usePlayOpen } from "@/app/play-camera";
import { CameraBar } from "./level/CameraBar";
import { useShotCapture } from "@/app/shot-capture";
import { CaptureBar } from "./level/CaptureBar";
import { useCollision } from "@/app/collision";
import { LightsPanel } from "./level/LightsPanel";
import { SwitchesPanel } from "./level/SwitchesPanel";
import { ChecksPanel } from "./level/ChecksPanel";
import { CollisionPanel, SolidBar } from "./level/CollisionPanel";
import { FlightBar, useFlying } from "./level/Flight";
import { GhostBar } from "./level/Ghosts";

const TABS = [
  ["outline", "Galaxy", ListTree, "Everything in this galaxy, kind by kind and zone by zone.", Outliner], ["cameras", "Cameras", Camera, "The cameras of each zone, with a preview.", CamerasPanel],
  ["check", "Check", CircleAlert, "Mistakes found in this galaxy, and how to fix them.", ChecksPanel],
] as const;
/** Opened from the rows on top of the Galaxy list: they take its place until the arrow goes back. */
const PAGES = [
  ["stars", "Stars", Star, "The stars of this galaxy, and what each one shows.", StarsPanel], ["lights", "Lights", Lightbulb, "The light on planets, characters and objects.", LightsPanel], ["switches", "Switches", ToggleRight, "What turns on what.", SwitchesPanel],
] as const;

export function LevelView() {
  const intro = useIntroOpen(), cameras = usePlayOpen(), at = useCollision(), solid = !at.stage && !!at.entry; // the collision of an object takes the place of the lists
  const page = PAGES.find((t) => t[0] === ed.levelTab), Panel = (page || TABS.find((t) => t[0] === ed.levelTab))?.[4] || Outliner, bad = ed.problems.filter((p) => p.level !== "info").length;
  return (
    <div className="flex h-full flex-col">
      <Toolbar />
      <ResizablePanelGroup direction="horizontal" autoSaveId="level" className="min-h-0 flex-1">
        <ResizablePanel defaultSize={20} minSize={15} className="flex min-w-0 flex-col bg-sidebar">
          {!solid && <Tabs value={page ? "outline" : ed.levelTab} onValueChange={(t) => ed.setLevelTab(t)} className="shrink-0 border-b p-2">
            <TabsList className="grid h-auto w-full grid-cols-3">
              {TABS.map(([id, label, Icon, text]) => (
                <Hint key={id} title={label} text={text} wrap><TabsTrigger value={id} data-level-tab={id} onClick={() => ed.setLevelTab(id)} className="relative h-auto w-full flex-col gap-0.5 px-0 py-1"><Icon className="size-3.5" /><span className="text-[10.5px] leading-tight">{label}</span>{id === "check" && bad > 0 && <span className="absolute right-1.5 top-0.5 rounded-full bg-amber-500 px-1 text-[9px] font-semibold leading-3.5 text-black">{bad > 99 ? "99+" : bad}</span>}</TabsTrigger></Hint>
              ))}
            </TabsList>
          </Tabs>}
          {!solid && page && <PageHead label={page[1]} Icon={page[2]} text={page[3]} />}
          <div className="min-h-0 flex-1" data-level-panel={solid ? "collision" : ed.levelTab}>{solid ? <CollisionPanel /> : <Panel />}</div>
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel defaultSize={57} minSize={30} className="flex min-w-0 flex-col"><Canvas />{intro > 0 ? <IntroTimeline /> : cameras > 0 && <CameraBar />}</ResizablePanel>
        <ResizableHandle />
        <ResizablePanel defaultSize={23} minSize={16} className="flex min-w-0 flex-col bg-sidebar">
          <div className="flex h-9 shrink-0 items-center border-b px-4 text-xs font-medium text-muted-foreground">Inspector</div>
          <div className="min-h-0 flex-1" data-inspector><Inspector /></div>
        </ResizablePanel>
      </ResizablePanelGroup>
      <StatusBar />
    </div>
  );
}

function PageHead({ label, Icon, text }: { label: string; Icon: any; text: string }) {
  return <div className="flex h-10 shrink-0 items-center gap-1.5 border-b pl-1.5 pr-3" data-level-page><Hint title="Back to the galaxy" text="Shows the list of everything again (Esc)."><Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Back to the galaxy" data-page-close onClick={() => ed.setLevelTab("outline")}><ArrowLeft /></Button></Hint><Icon className="size-4 shrink-0 text-muted-foreground" /><Hint title={label} text={text}><span className="text-[13px] font-semibold">{label}</span></Hint></div>;
}
function Canvas() {
  const box = React.useRef<HTMLDivElement>(null), intro = useIntroOpen(), looking = usePlayOpen() === 2, flying = useFlying(), capturing = !!useShotCapture();
  React.useEffect(() => ed.attachViewport(box.current!), []);
  const drag = (e: React.DragEvent) => { if (!e.dataTransfer.types.includes("text/x-object")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; ed.viewport?.moveGhost(e.nativeEvent); };
  const drop = (e: React.DragEvent) => { const data = e.dataTransfer.getData("text/x-object"); if (!data) return; e.preventDefault(); const { kind, name, values } = JSON.parse(data), spot = ed.viewport.spotAt(e.nativeEvent); ed.viewport.stopPlacing(); ed.placeAt(kind, name, spot, values); };
  const p = ed.placing, chip = "pointer-events-none absolute flex items-center gap-1.5 rounded-md border bg-background/80 px-2.5 py-1.5 text-[11px] text-muted-foreground";
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden" onDragOver={drag} onDrop={drop} onDragLeave={() => { if (ed.viewport?.placing?.dragged) ed.viewport.stopPlacing(); }}>
      <div ref={box} data-viewport className="absolute inset-0" />
      {intro > 0 ? <IntroFrame /> : capturing ? <PictureFrame bar={BAR} /> : looking && <PictureFrame />}
      {p && !p.dragged && <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-md border bg-popover px-3 py-1.5 text-xs shadow">{p.hint ? `${p.hint}.` : <>Click where {p.kind === "point" ? "the point" : <b>{(p.name && ed.objectTitle(p.name)) || KINDS[p.kind as keyof typeof KINDS]?.one}</b>} should go. Hold Shift to place more.</>}<button type="button" aria-label="Stop placing" onClick={() => ed.viewport.stopPlacing()} className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-3.5" /></button></div>}
      {ed.loadingModels > 0 ? <div className={`${chip} bottom-2 left-2`}>Loading models: {ed.loadingModels} left</div> : ed.settings.viewHints !== false && !flying && !capturing && <div className={`${chip} bottom-2 left-2`}><Mouse className="size-3.5" />{looking && playCamera.movable ? `${playCamera.turns === "rise" ? "Drag up or down: higher, lower · Shift-drag: aside" : playCamera.turns === "aside" ? "Drag: aside" : "Drag: around Mario · Shift-drag: aside"} · Wheel: closer · Click the ground: Mario stands there` : "Right-drag: free look · Middle-drag: pan · Wheel: zoom · Click view + WASD/QE: fly"}</div>}
      <CaptureBar />
      <SolidBar />
      <FlightBar />
      <GhostBar />
      <MenuAt at={ed.menuAt} items={ed.menuAt ? contextActions() : []} onClose={() => { ed.menuAt = null; ed.notify(); }} />
    </div>
  );
}
function CameraCoords() {
  const v = ed.viewport, [pos, setPos] = React.useState<[number, number, number] | null>(null);
  React.useEffect(() => {
    if (!v) return;
    let last: [number, number, number] = [NaN, NaN, NaN];
    const sync = () => {
      const p = v.camera.position, x = Math.round(p.x), y = Math.round(p.y), z = Math.round(p.z);
      if (x !== last[0] || y !== last[1] || z !== last[2]) { last = [x, y, z]; setPos([x, y, z]); }
    };
    sync();
    return v.on("frame", sync);
  }, [v]);
  if (!pos) return null;
  return (
    <button
      type="button"
      data-camera-coords
      onClick={() => void copyCameraCoords("vec")}
      title="Click to copy current camera position vec(x, y, z) to clipboard"
      className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 font-mono tabular-nums text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Copy className="size-3 shrink-0 opacity-75" />
      <span>Cam {pos[0]} {pos[1]} {pos[2]}</span>
    </button>
  );
}
function StatusBar() {
  const h = useHover(), s = ed.selection, v = ed.viewport, one = s.length === 1 ? s[0] : null, r = one?.row, at = one ? (one.kind === "point" ? [r.pnt0_x, r.pnt0_y, r.pnt0_z] : r.pos_x !== undefined ? [r.pos_x, r.pos_y, r.pos_z] : null) : null;
  return (
    <div className="flex h-7 shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t bg-sidebar px-3 text-[11px] text-muted-foreground" data-status>
      <span className="min-w-0 truncate">{one ? `${ed.titleOf(one)} · in the zone ${zoneTitle(one.zone.name)}` : s.length ? `${s.length} selected` : "Nothing selected"}</span>
      {at && <span className="font-mono tabular-nums">X {Math.round(at[0])} &nbsp;Y {Math.round(at[1])} &nbsp;Z {Math.round(at[2])}</span>}
      <span className="flex-1" />
      {h?.entry && <span className="min-w-0 truncate">{ed.titleOf(h.entry)} under the pointer</span>}
      <CameraCoords />
      <span title="Fly speed: hold the right button and turn the wheel">Speed {(v?.fly.speed || 1).toFixed(2)}×</span>
    </div>
  );
}
