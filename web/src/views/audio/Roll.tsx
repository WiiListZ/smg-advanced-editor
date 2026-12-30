// The notes of an effect, drawn over the chord of the music: from left to right in time, higher notes above.
// The notes of the part being edited can be dragged, and so can the bars under them, which say how loud they are.
import * as React from "react";
import { cn } from "@/lib/utils";
import { chordName, noteName } from "../../../js/formats/chords.js";

export interface Played { time: number; until: number; key: number; velocity: number; slot: number; index: number }
export interface Cell { index: number; time: number; until: number; key: number | null; velocity: number }
const COLUMN = 26, LOUD = 60, HEAD = 18, KEYS = 46, mod = (n: number) => ((n % 12) + 12) % 12;

/** The notes and the rests of a part in the order they come. */
export const cellsOf = (played: any, slot: number): Cell[] => [...played.notes.filter((n: any) => n.slot === slot).map((n: any) => ({ ...n })), ...played.rests.filter((r: any) => r.slot === slot && r.until > r.time).map((r: any) => ({ ...r, key: null, velocity: 0 }))].sort((a, b) => a.time - b.time);

export function Roll({ song, at, played, slot, step, position, onPick, onSlot, onDrag, onDrop, onPut, onLoud }: {
  song: any; at: number; played: any; slot: number; /** The step that is chosen, by its place in the part. */ step: number | null; /** The moment being heard, or null. */ position: number | null;
  onPick: (index: number) => void; onSlot: (slot: number, index: number) => void; /** A note is dragged to a key. all: the ones after it go with it. */ onDrag: (index: number, key: number, all: boolean, first: boolean) => void; onDrop: () => void;
  /** A double click: on a note takes it away, elsewhere puts one. index null: after the end, so many steps on. */ onPut: (index: number | null, key: number, after: number) => void; onLoud: (index: number, velocity: number, first: boolean) => void;
}) {
  const box = React.useRef<HTMLDivElement>(null), [width, setWidth] = React.useState(600), drag = React.useRef<any>(null);
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => setWidth(el.clientWidth)); o.observe(el); setWidth(el.clientWidth); return () => o.disconnect(); }, []);
  const cells = React.useMemo(() => cellsOf(played, slot), [played, slot]), every = [...played.notes, ...played.rests] as any[], from = every.length ? Math.min(...every.map((n) => n.time)) : at, to = every.length ? Math.max(...every.map((n) => n.until)) : at + 1;
  // One step is as wide as the shortest there is; long notes are longer.
  const lengths = every.map((n) => n.until - n.time).filter((x) => x > 0.01).sort((a, b) => a - b), unit = lengths[Math.floor(lengths.length / 4)] || 0.25, scale = COLUMN / unit, x = (t: number) => (t - from) * scale, full = Math.max(width, x(to) + COLUMN * 3);
  const keys = played.notes.map((n: any) => n.key) as number[]; let low = (keys.length ? Math.min(...keys) : 60) - 5, high = (keys.length ? Math.max(...keys) : 72) + 5; while (high - low < 26) { low--; high++; } low = Math.max(0, low); high = Math.min(127, high);
  // The rows stay as they are while a note is dragged, so that they do not run away from the pointer.
  const held = drag.current?.rows; if (held) [low, high] = held; const rows = high - low + 1, row = Math.max(7, Math.min(13, Math.round(400 / rows))), tall = HEAD + rows * row, y = (key: number) => HEAD + (high - key) * row, height = tall + LOUD + 8;
  const moments = song.moments.filter((m: any, i: number) => (m.time < from + full / scale && m.until > from) || (i === 0 && from < m.time)) as any[], starts = (t: number) => Math.min(...every.map((n) => n.time).filter((x) => x >= t), t + unit), beats = (song.marks[0] as number[]).filter((t) => t > from - 0.01 && x(t) < full), now = song.harmonyAt(at), tones: number[] = now.tones, chosen = cells.find((c) => c.index === step) || null;
  const where = (e: React.PointerEvent | React.MouseEvent) => { const r = (e.currentTarget as Element).getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, time = from + px / scale; return { px, py, key: Math.max(0, Math.min(127, high - Math.floor((py - HEAD) / row))), cell: cells.find((c) => time >= c.time && time < c.until) || null, after: Math.floor((px - x(cells.at(-1)?.until ?? from)) / COLUMN), loud: Math.max(1, Math.min(127, Math.round((1 - (py - tall - 4) / LOUD) * 127))) }; };
  const down = (e: React.PointerEvent) => {
    if (e.button) return; const w = where(e), hit = (e.target as Element).closest("[data-note]"), other = hit && +hit.getAttribute("data-slot")!;
    if (hit && other !== slot) { onSlot(other as number, +hit.getAttribute("data-note")!); return; } const cell = hit ? cells.find((c) => c.index === +hit.getAttribute("data-note")!) || null : w.cell; if (!cell) return; onPick(cell.index);
    if (w.py > tall) { if (cell.key !== null) { drag.current = { loud: true, index: cell.index, rows: [low, high] }; e.currentTarget.setPointerCapture(e.pointerId); onLoud(cell.index, w.loud, true); } } else if (hit && cell.key !== null) { drag.current = { index: cell.index, key: cell.key, rows: [low, high], first: true }; e.currentTarget.setPointerCapture(e.pointerId); }
  };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const w = where(e); if (d.loud) { const c = w.cell; if (c && c.key !== null) { onLoud(c.index, w.loud, false); if (c.index !== step) onPick(c.index); } } else if (w.key !== d.key) { d.key = w.key; onDrag(d.index, w.key, e.shiftKey, d.first); d.first = false; } };
  const up = () => { if (!drag.current) return; drag.current = null; onDrop(); };
  return (
    <div className="flex select-none overflow-hidden rounded-md border bg-background">
      <svg width={KEYS} height={height} className="shrink-0 border-r" aria-hidden>
        {Array.from({ length: rows }, (_, i) => high - i).filter((k) => tones.includes(mod(k))).map((k) => <text key={k} x={KEYS - 6} y={y(k) + row / 2 + 3} textAnchor="end" className={cn("text-[9px]", mod(k) === now.root ? "fill-foreground font-semibold" : "fill-muted-foreground")}>{noteName(k)}</text>)}
        <text x={KEYS - 6} y={tall + 14} textAnchor="end" className="fill-muted-foreground text-[9px]">Loud</text>
      </svg>
      <div ref={box} className="min-w-0 flex-1 overflow-x-auto">
        <svg width={full} height={height} className="block touch-none" data-roll onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={(e) => { const w = where(e); if (w.py > tall || w.py < HEAD) return; const hit = (e.target as Element).closest(`[data-note][data-slot="${slot}"]`); if (hit) onPut(+hit.getAttribute("data-note")!, w.key, 0); else if (w.cell) onPut(w.cell.index, w.key, 0); else if (w.after >= 0) onPut(null, w.key, w.after); }}>
          {moments.map((m, i) => { const a = Math.max(0, i ? x(starts(m.time)) : 0), b = Math.min(full, moments[i + 1] ? x(starts(moments[i + 1].time)) : full), h = m.harmony; return <g key={m.time}>{Array.from({ length: rows }, (_, k) => high - k).filter((k) => h.tones.includes(mod(k))).map((k) => <rect key={k} x={a} y={y(k)} width={Math.max(0, b - a)} height={row} className="fill-foreground" opacity={mod(k) === h.root ? 0.12 : 0.055} />)}<text x={a + 5} y={12} className="fill-muted-foreground text-[10px]">{chordName(m.chord)}</text>{i > 0 && <line x1={a} x2={a} y1={0} y2={tall} className="stroke-foreground/40" strokeDasharray="3 3" />}</g>; })}
          {cells.map((c, i) => <line key={i} x1={x(c.time)} x2={x(c.time)} y1={HEAD} y2={height} className="stroke-foreground/5" />)}
          {beats.map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={HEAD} y2={height} className="stroke-foreground/20" />)}
          {chosen && <rect x={x(chosen.time)} y={HEAD} width={Math.max(4, x(chosen.until) - x(chosen.time))} height={height - HEAD} className="fill-foreground" opacity={0.06} />}
          <line x1={0} x2={full} y1={tall} y2={tall} className="stroke-border" />
          {(played.notes as any[]).filter((n) => n.slot !== slot).map((n, i) => <rect key={`o${i}`} data-note={n.index} data-slot={n.slot} x={x(n.time) + 1} y={y(n.key) + 1} width={Math.max(3, x(n.until) - x(n.time) - 2)} height={row - 2} rx={1.5} className="cursor-pointer fill-muted-foreground/35 hover:fill-muted-foreground/60" />)}
          {cells.map((c, i) => c.key === null ? <line key={i} x1={x(c.time) + 8} x2={Math.max(x(c.time) + 10, x(c.until) - 8)} y1={tall + LOUD} y2={tall + LOUD} className="stroke-muted-foreground/50" strokeWidth={2} /> : <g key={i} data-note={c.index} data-slot={slot}>
            <rect x={x(c.time) + 1} y={y(c.key) + 0.5} width={Math.max(4, x(c.until) - x(c.time) - 2)} height={row - 1} rx={1.5} className={cn("cursor-ns-resize fill-rose-400 hover:fill-rose-300", c.index === step && "fill-rose-200 hover:fill-rose-200")} />
            <rect x={x(c.time) + 3} y={tall + 4 + LOUD * (1 - c.velocity / 127)} width={Math.max(3, Math.min(COLUMN, x(c.until) - x(c.time)) - 6)} height={LOUD * c.velocity / 127} rx={1} className={cn("cursor-ns-resize fill-rose-400/50", c.index === step && "fill-rose-200/80")} />
          </g>)}
          {position !== null && x(position) >= 0 && <line x1={x(position)} x2={x(position)} y1={0} y2={height} className="stroke-foreground" />}
        </svg>
      </div>
    </div>
  );
}
