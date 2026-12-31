// The wave of a piece of audio, with the part that repeats: its edges can be dragged, a click goes there.
import * as React from "react";

/** The shape of the sound, with the part that repeats; the two edges can be dragged. */
export function Wave({ pcm, rate, loop, onLoop, least = rate / 10, position, onSeek, height = 96 }: { pcm: Int16Array[]; rate: number; loop: [number, number] | null; /** done: the pointer let go. */ onLoop?: (l: [number, number], done?: boolean) => void; /** The shortest part that can repeat, in samples. */ least?: number; position?: number; onSeek?: (t: number) => void; height?: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null), n = pcm[0].length, grab = React.useRef<0 | 1 | null>(null), last = React.useRef<[number, number] | null>(null);
  React.useEffect(() => {
    const c = ref.current!, w = c.width = c.clientWidth * devicePixelRatio, h = c.height = height * devicePixelRatio, g = c.getContext("2d")!; g.fillStyle = "#4b5563"; const x = pcm[0], step = n / w;
    // Each column shows its own part of the time, so that the line and the edges of the loop stand on what is heard there.
    for (let i = 0; i < w; i++) { let k = Math.floor(i * step), lo = 0, hi = 0; if (step < 8) lo = hi = x[Math.max(0, k - 1)] || 0; for (const e = Math.min(n, Math.max(k + 1, Math.floor((i + 1) * step))), s = Math.max(1, Math.floor(step) >> 6); k < e; k += s) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } g.fillRect(i, h / 2 - hi / 32768 * h / 2, 1, Math.max(1, (hi - lo) / 32768 * h / 2)); }
  }, [pcm, height]);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); }, edge = (e: React.PointerEvent) => { const p = at(e), w = ref.current!.clientWidth, far = loop && onLoop ? loop.map((x) => Math.abs(x / n - p) * w) : [9, 9]; return Math.min(...far) >= 7 ? null : far[0] < far[1] ? 0 : 1; };
  return (
    <div className="relative select-none overflow-hidden rounded-md border bg-black/20" style={{ height }} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = edge(e); last.current = null; if (grab.current === null) onSeek?.(at(e) * n / rate); }} onPointerMove={(e) => { const i = grab.current; if (i === null || !loop) { e.currentTarget.style.cursor = !e.buttons && edge(e) !== null ? "ew-resize" : ""; return; } const l: [number, number] = [...loop]; l[i] = Math.round(at(e) * n); if (l[1] - l[0] >= least) { last.current = l; onLoop!(l); } }} onPointerUp={() => { grab.current = null; if (last.current) { onLoop!(last.current, true); last.current = null; } }}>
      <canvas ref={ref} className="absolute inset-0 size-full" />
      {loop && <div data-loop className="pointer-events-none absolute inset-y-0 border-x-2 border-sky-400 bg-sky-400/10" style={{ left: `${loop[0] / n * 100}%`, right: `${(1 - loop[1] / n) * 100}%` }} />}
      {position !== undefined && <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: `${position * rate / n * 100}%` }} />}
    </div>
  );
}
