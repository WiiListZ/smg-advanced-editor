// The galaxy as the 3D view shows it now, small, inside a window that covers the 3D view.
import * as React from "react";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";

export function LiveView({ className, children }: { className?: string; children?: React.ReactNode }) {
  useEditor(); const canvas = React.useRef<HTMLCanvasElement>(null), v = ed.viewport;
  React.useEffect(() => {
    if (!v) return;
    // The 3D view draws only when something changed: its picture is copied right after, cut to the shape of this one.
    const copy = () => {
      const c = canvas.current, from = v.renderer.domElement as HTMLCanvasElement; if (!c || !c.clientWidth || !from.width) return;
      const k = Math.min(2, window.devicePixelRatio), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const s = Math.min(from.width / w, from.height / h), sw = w * s, sh = h * s; c.getContext("2d")!.drawImage(from, (from.width - sw) / 2, (from.height - sh) / 2, sw, sh, 0, 0, w, h);
    };
    const off = v.on("frame", copy), size = new ResizeObserver(() => { v.dirty = true; }); size.observe(canvas.current!); v.dirty = true;
    return () => { off(); size.disconnect(); };
  }, [v]);
  return <div data-live-view className={cn("relative shrink-0 overflow-hidden rounded-md border bg-[#15171b]", className)}><canvas ref={canvas} className="absolute inset-0 size-full" />{children}</div>;
}
/** Undo, redo and save work in these windows as they do behind them. */
export function useWindowKeys(kind: string) {
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || !["z", "y", "s"].includes(k) || dialogs.stack.filter((d) => !d.closing).at(-1)?.kind !== kind) return;
      if (k !== "s" && (e.target as HTMLElement).closest?.("input:not([type=color]), textarea, [role=listbox], [role=menu]")) return;
      e.preventDefault(); if (k === "s") void ed.save(); else if (k === "y" || e.shiftKey) ed.redo(); else ed.undo();
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [kind]);
}
/** The window closes with the galaxy it is about. */
export function useStageStays(close: (goesOn?: boolean) => void) { const [name] = React.useState(ed.stage?.name), here = !!ed.stage && ed.stage.name === name; React.useEffect(() => { if (!here) close(true); }, [here]); return here; }
