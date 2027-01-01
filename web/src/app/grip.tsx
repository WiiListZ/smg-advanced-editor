// The line between two parts of a window. Dragged, it changes the part that has a size of its own, the one before or
// after it; the other takes what is left. A double click puts it back. The size is kept under its name.
import * as React from "react";
import { cn } from "@/lib/utils";
import { keepSize, sizeOf } from "./sizes";

/** of: which neighbour has the size. gap: the space between the parts when they are not side by side (4 is gap-4).
 *  max: the most it may take, in percent of both together. tall: the parts are one above the other. */
export function Grip({ id, of = "before", min = 140, max = 60, gap = 0, tall, className }: { id: string; of?: "before" | "after"; min?: number; max?: number; gap?: number; tall?: boolean; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null), held = React.useRef<{ at: number; size: number } | null>(null), [dragged, setDragged] = React.useState(false);
  const part = () => (of === "before" ? ref.current?.previousElementSibling : ref.current?.nextElementSibling) as HTMLElement | null;
  const now = () => { const r = part()?.getBoundingClientRect(); return r ? (tall ? r.height : r.width) : 0; };
  const room = () => { const p = ref.current?.parentElement; return p ? (tall ? p.clientHeight : p.clientWidth) : 0; };
  const apply = () => {
    const p = part(), size = sizeOf(id); if (!p) return; const set = typeof size === "number";
    p.style[tall ? "height" : "width"] = set ? `${size}px` : ""; p.style[tall ? "maxHeight" : "maxWidth"] = set ? `${max}%` : "";
  };
  const give = (size?: number) => { keepSize(id, size === undefined ? undefined : Math.round(Math.max(min, Math.min(room() * max / 100, size)))); apply(); };
  React.useLayoutEffect(apply); // at every drawing: the neighbour may be another element than before
  const at = (e: React.PointerEvent) => (tall ? e.clientY : e.clientX), way = of === "before" ? 1 : -1;
  const end = () => { held.current = null; setDragged(false); };
  const key = (e: React.KeyboardEvent) => {
    const by = ({ [tall ? "ArrowUp" : "ArrowLeft"]: -16, [tall ? "ArrowDown" : "ArrowRight"]: 16 } as Record<string, number>)[e.key]; if (!by) return;
    e.preventDefault(); e.stopPropagation(); give(now() + by * way);
  };
  return (
    <div ref={ref} data-grip={id} role="separator" aria-orientation={tall ? "horizontal" : "vertical"} aria-label="Size of the parts" tabIndex={0}
      style={gap ? { [tall ? "marginBlock" : "marginInline"]: -(gap * 4 + 1) / 2 } : tall ? { marginBlock: -0.5 } : { marginInline: -0.5 }}
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); held.current = { at: at(e), size: now() }; setDragged(true); }}
      onPointerMove={(e) => { const h = held.current; if (h && at(e) !== h.at) give(h.size + (at(e) - h.at) * way); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onDoubleClick={(e) => { e.stopPropagation(); give(); }} onKeyDown={key}
      className={cn("relative z-30 shrink-0 touch-none self-stretch transition-colors after:absolute hover:bg-primary/60 focus-visible:bg-primary focus-visible:outline-none",
        tall ? "h-px cursor-row-resize after:inset-x-0 after:top-1/2 after:h-2 after:-translate-y-1/2" : "w-px cursor-col-resize after:inset-y-0 after:left-1/2 after:w-2 after:-translate-x-1/2", gap && !dragged && "before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:bg-border",
        gap && !dragged && (tall ? "before:h-1 before:w-8" : "before:h-8 before:w-1"), dragged && "bg-primary hover:bg-primary", className)} />
  );
}
