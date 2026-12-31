// The wave of a piece of audio. The white line is where it plays from: press anywhere and drag it. The part that
// repeats is blue, and its two edges are dragged as well.
import * as React from "react";
import { cn } from "@/lib/utils";

const GRIP = 18; // the strip at the top that is always for the line, and the one at the bottom where the edges have their handles
type Grab = "line" | 0 | 1;
/** The shape of the sound. onSeek: the line was put somewhere, in seconds; held: the button is still down. */
export function Wave({ pcm, rate, loop, onLoop, least = rate / 10, position, start = 0, onSeek, height = 96 }: { pcm: Int16Array[]; rate: number; loop: [number, number] | null; /** done: the pointer let go. */ onLoop?: (l: [number, number], done?: boolean) => void; /** The shortest part that can repeat, in samples. */ least?: number; position?: number; /** Where Play was told to begin. */ start?: number; onSeek?: (t: number, held: boolean) => void; height?: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null), n = pcm[0].length, grab = React.useRef<Grab | null>(null), last = React.useRef<[number, number] | null>(null), by = React.useRef(0), put = React.useRef(0), [over, setOver] = React.useState<Grab | "near" | null>(null), line = (position || 0) * rate / n;
  React.useEffect(() => {
    const c = ref.current!, w = c.width = c.clientWidth * devicePixelRatio, h = c.height = height * devicePixelRatio, g = c.getContext("2d")!; g.fillStyle = "#4b5563"; const x = pcm[0], step = n / w;
    // Each column shows its own part of the time, so that the line and the edges of the loop stand on what is heard there.
    for (let i = 0; i < w; i++) { let k = Math.floor(i * step), lo = 0, hi = 0; if (step < 8) lo = hi = x[Math.max(0, k - 1)] || 0; for (const e = Math.min(n, Math.max(k + 1, Math.floor((i + 1) * step))), s = Math.max(1, Math.floor(step) >> 6); k < e; k += s) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } g.fillRect(i, h / 2 - hi / 32768 * h / 2, 1, Math.max(1, (hi - lo) / 32768 * h / 2)); }
  }, [pcm, height]);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return (e.clientX - r.left) / r.width; }, inside = (x: number) => Math.max(0, Math.min(1, x));
  /** What is under the pointer. Where the line stands on an edge, the line is taken, and the edge by its handle. */
  const under = (e: React.PointerEvent): Grab => {
    const r = ref.current!.getBoundingClientRect(), y = e.clientY - r.top, p = at(e); if (!loop || !onLoop || y < GRIP) return "line"; const far = loop.map((x) => Math.abs(x / n - p) * r.width), i = far[0] < far[1] || (far[0] === far[1] && p < loop[0] / n) ? 0 : 1;
    return y > r.height - GRIP ? (far[i] < 10 ? i : "line") : far[i] < 7 && far[i] < Math.abs(line - p) * r.width ? i : "line";
  };
  const drop = () => { const g = grab.current; grab.current = null; if (g === null) return; if (g === "line") onSeek?.(put.current, false); else if (last.current) onLoop!(last.current, true); last.current = null; };
  const edge = (i: 0 | 1) => <span data-loop-edge={i} className={cn("absolute bottom-0 h-[18px] w-[9px] bg-sky-400", i ? "right-0 rounded-tl-sm" : "left-0 rounded-tr-sm", over === i && "bg-sky-200")} />;
  return (
    <div data-wave className={cn("relative cursor-pointer touch-none select-none overflow-hidden rounded-md border bg-black/20", (over === 0 || over === 1) && "cursor-ew-resize", over === "near" && "cursor-grab active:cursor-grabbing")} style={{ height }}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const g = grab.current = under(e), p = at(e); last.current = null; if (g === "line") onSeek?.((put.current = inside(p) * n / rate), true); else by.current = loop![g] / n - p; }}
      onPointerMove={(e) => {
        const g = grab.current; if (g === null) { const u = under(e); setOver(u === "line" && Math.abs(line - at(e)) * ref.current!.clientWidth < 7 ? "near" : u); return; } if (g === "line") { onSeek?.((put.current = inside(at(e)) * n / rate), true); return; } if (!loop) return;
        const l: [number, number] = [...loop], x = Math.round(inside(at(e) + by.current) * n); l[g] = g ? Math.max(l[0] + least, x) : Math.min(l[1] - least, x); if (l[g] < 0 || l[g] > n || l[g] === loop[g]) return; last.current = l; onLoop!(l);
      }} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => { if (grab.current === null) setOver(null); }}>
      <canvas ref={ref} className="absolute inset-0 size-full" />
      {loop && <div data-loop className="pointer-events-none absolute inset-y-0 border-x-2 border-sky-400 bg-sky-400/10" style={{ left: `${loop[0] / n * 100}%`, right: `${(1 - loop[1] / n) * 100}%` }}>{onLoop && <>{edge(0)}{edge(1)}</>}</div>}
      {position !== undefined && <>
        {start > 0 && Math.abs(start - position) > 0.01 && <div data-start className="pointer-events-none absolute inset-y-0 border-l border-dashed border-foreground/50" style={{ left: `${start * rate / n * 100}%` }} />}
        <div data-line className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: `${line * 100}%` }} />
        <svg viewBox="0 0 11 12" className="pointer-events-none absolute top-0 h-3 w-[11px] fill-foreground" style={{ left: `clamp(0px, calc(${line * 100}% - 5px), calc(100% - 11px))` }}><path d="M1 0h9v6L5.5 11 1 6z" /></svg>
      </>}
    </div>
  );
}
