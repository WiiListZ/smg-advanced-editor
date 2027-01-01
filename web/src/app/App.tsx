import * as React from "react";
import { Globe2, GraduationCap, Loader2, X } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ed, useEditor, type Workspace } from "./editor";
import { DialogHost } from "./DialogHost";
import { dialogs, useDialogStack } from "./dialogs-store";
import { DiscordActivity } from "./discord-activity";
import { UpdateBar } from "./updates";
import { TutorialPanel } from "./tutorial-panel";
import { TitleBar, WindowEdges } from "./TitleBar";
import { workspaceOf, closeApp, onKeyDown } from "./commands";
import { Home } from "@/views/Home";
import { GalaxiesView } from "@/views/GalaxiesView";
import { LevelView } from "@/views/LevelView";
import { ModelsView } from "@/views/ModelsView";
import { ScreensView } from "@/views/ScreensView";
import { CutscenesView } from "@/views/CutscenesView";
import { TextView } from "@/views/TextView";
import { AudioView } from "@/views/AudioView";
import { TablesView } from "@/views/TablesView";
import { FilesView } from "@/views/FilesView";
import { WorldMapView } from "@/views/WorldMapView";
import { GleView } from "@/views/GleView";
import { SyatiView } from "@/views/SyatiView";
import { ModView } from "@/views/ModView";
import { onDropFiles } from "@/views/drop";
import { Button } from "@/components/ui/button";
import { tutorialHere } from "@/views/help/Tutorials";
import { Empty } from "./common";
import { openHome } from "./windows";

const VIEWS: Record<string, React.ComponentType> = { galaxies: GalaxiesView, models: ModelsView, screens: ScreensView, cutscenes: CutscenesView, text: TextView, audio: AudioView, tables: TablesView, files: FilesView, syati: SyatiView, mod: ModView, worldmap: WorldMapView, gle: GleView };

export function App() {
  useEditor();
  React.useEffect(() => {
    void ed.start();
    const block = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.("input,textarea,[data-allow-menu]")) e.preventDefault(); };
    const zoom = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
    // An open dialog keeps the wheel for itself and for nothing else on the page: lists that open from it are
    // beside it in the page, and would not scroll. Nothing behind a dialog can be reached anyway.
    const free = (e: Event) => { if (!(e as WheelEvent).ctrlKey) e.stopPropagation(); };
    const leave = (e: BeforeUnloadEvent) => { if (ed.game?.dirty) { e.preventDefault(); e.returnValue = ""; } };
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } };
    window.addEventListener("keydown", onKeyDown); window.addEventListener("contextmenu", block); window.addEventListener("wheel", zoom, { passive: false }); window.addEventListener("beforeunload", leave); window.addEventListener("dragover", over); window.addEventListener("drop", onDropFiles); for (const t of ["wheel", "touchmove"]) document.body.addEventListener(t, free, { passive: true });
    if ((window as any).__winctl) { setTimeout(() => ed.windowAction("ready"), 50); (window as any).__closeWindow = () => void closeApp(true); ed.windowAction("ask-first"); }
    return () => { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("contextmenu", block); window.removeEventListener("wheel", zoom); window.removeEventListener("beforeunload", leave); window.removeEventListener("dragover", over); window.removeEventListener("drop", onDropFiles); for (const t of ["wheel", "touchmove"]) document.body.removeEventListener(t, free); };
  }, []);
  const under = ed.under, over = under.includes("level"), seen = over || ed.workspace === "level";
  // The tools on the screen: the open one, and before it the world map when it was opened from there.
  const tools = [...under, ed.workspace].filter((w) => VIEWS[w] && (ed.game || w === "syati"));
  // Behind a window the 3D view keeps its last picture. Cutscenes draw their preview with it, so there it goes on.
  React.useEffect(() => { if (ed.viewport) ed.viewport.paused = ed.workspace !== "level" && ed.workspace !== "cutscenes"; });
  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-screen flex-col">
        <TitleBar />
        {ed.ready && <UpdateBar />}
        <div className="flex min-h-0 flex-1">
          <main className="relative min-w-0 flex-1">
            {/* The 3D view stays mounted while another section is open, so coming back is instant. */}
            <div className={cn("absolute inset-0 isolate", !seen && "invisible")} {...(over ? { inert: "" } : {})}>{ed.stage && <LevelView />}</div>
            {ed.solo && !ed.stage && ed.ready && !ed.busy && <div className="absolute inset-0 bg-background"><Empty icon={Globe2} title="The galaxy could not be opened"><Button size="sm" variant="secondary" onClick={() => void openHome()}>Go to Home</Button></Empty></div>}
            {ed.workspace === "home" && !ed.solo && <div className="absolute inset-0 bg-background"><Home /></div>}
            {tools.map((w, i) => {
              const View = VIEWS[w], top = i === tools.length - 1, depth = i + (over ? 1 : 0), key = w === "worldmap" ? w : "tool", view = <ViewBoundary key={w}><View /></ViewBoundary>;
              return depth ? <ToolWindow key={key} id={w} depth={depth} top={top}>{view}</ToolWindow> : <div key={key} data-tool-page={w} className="absolute inset-0 isolate bg-background" {...(top ? {} : { inert: "" })}>{view}</div>;
            })}
          </main>
        </div>
        <Busy />
      </div>
      <DialogHost /><TutorialPanel /><DiscordActivity /><WindowEdges /><Notices />
    </TooltipProvider>
  );
}
/** A tool opened from the 3D editor or the world map: a large window over it. The cross, Escape or a click beside it go back.
 *  depth: how many things are behind it. top: false while another window is over this one. */
function ToolWindow({ id, depth, top, children }: { id: Workspace; depth: number; top: boolean; children: React.ReactNode }) {
  const w = workspaceOf(id), box = React.useRef<HTMLElement>(null), beside = React.useRef(false), close = () => ed.closeTool(), back = ed.under[depth - 1] === "worldmap" ? "the world map" : "the 3D view";
  // The keyboard goes to the window, away from what is behind it.
  React.useEffect(() => { if (top && !box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true }); }, [w.id, top]);
  // A click that only closes an open menu, or that ends a drag begun inside, does not close the window.
  return (
    <div data-tool-backdrop {...(top ? {} : { inert: "" })} className={cn("absolute inset-0 z-40 animate-[fade-in_150ms_ease-out] bg-black/50 backdrop-blur-[2px]", depth > 1 ? "px-16 pb-7 pt-14" : "px-10 py-7")} onPointerDownCapture={(e) => { beside.current = e.target === e.currentTarget && !document.querySelector("[data-radix-popper-content-wrapper]"); }} onClick={(e) => { if (e.target === e.currentTarget && beside.current) close(); }}>
      <section ref={box} tabIndex={-1} aria-label={w.label} data-tool-window={top ? w.id : undefined} className="mx-auto flex h-full max-w-[1800px] animate-in flex-col overflow-hidden rounded-xl border bg-background shadow-2xl outline-none">
        <header className="flex h-10 shrink-0 items-center gap-2 border-b bg-sidebar pl-4 pr-1.5">
          <w.icon className="size-4 shrink-0 text-muted-foreground" /><h2 className="m-0 shrink-0 text-[13px] font-semibold">{w.label}</h2><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{w.text}</span>
          <button type="button" aria-label="Tutorial about this window" title="Tutorial about this window" onClick={() => void dialogs.open("help", { tab: "tutorials", tutorial: tutorialHere() })} className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><GraduationCap className="size-4" /></button>
          <button type="button" aria-label="Close" title={`Back to ${back} (Esc)`} onClick={close} className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-4" /></button>
        </header>
        <div className="relative min-h-0 flex-1">{children}</div>
      </section>
    </div>
  );
}
class ViewBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error("A section stopped working:", error); }
  render() { return this.state.error ? <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-sm"><p className="m-0 font-semibold">This section stopped working</p><pre className="max-w-[800px] overflow-auto whitespace-pre-wrap rounded border p-2 font-mono text-[11px]">{this.state.error.message}</pre><button type="button" className="rounded border px-3 py-1.5 hover:bg-accent" onClick={() => this.setState({ error: null })}>Try again</button></div> : this.props.children; }
}
/** Something is being read or saved. The title bar stays free, so the window can still be moved, minimized or closed. */
function Busy() {
  const b = ed.busy; if (!b) return null;
  return (
    <div role="status" data-window-chrome style={{ pointerEvents: "auto" }} className="fixed inset-x-0 bottom-0 top-10 z-[80] flex items-center justify-center bg-black/50 pb-10">
      <div className="w-80 rounded-lg border bg-popover p-4 shadow-xl">
        <div className="flex items-center gap-2 text-[13px] font-semibold"><Loader2 className="size-4 animate-spin" />{b.title}</div>
        <div className="mt-2 h-4 truncate text-xs text-muted-foreground">{b.detail}</div>
        <div className="mt-2 h-1 overflow-hidden rounded bg-muted"><div className={cn("h-full bg-primary", b.value === undefined && "w-1/3 animate-pulse")} style={b.value === undefined ? undefined : { width: `${Math.round(b.value * 100)}%` }} /></div>
        {ed.leaving && <div data-leaving className="mt-3 flex items-center gap-2 border-t pt-2.5 text-xs text-muted-foreground"><span className="min-w-0 flex-1">The window closes when this is done.{ed.game?.dirty ? " Closing now loses what is not saved." : ""}</span><Button size="sm" variant="secondary" className="h-7 shrink-0 text-xs" onClick={() => ed.windowAction("close")}>Close now</Button></div>}
      </div>
    </div>
  );
}
/** Notices stay out of the way of the buttons of an open window. */
function Notices() { const open = useDialogStack().some((d) => !d.closing); return <Toaster position={open ? "bottom-left" : "bottom-right"} />; }
