import { cn } from "@/lib/utils";

/** Where something plays, and how long it is. It is always as wide as its longest text, so that what stands beside it does not move while the numbers run. Frames, 60 in a second. */
export function Clock({ now, total, digits = 2, title, className }: { now: number; total: number; digits?: number; title?: string; className?: string }) {
  const text = (f: number) => (f / 60).toFixed(digits), end = text(total);
  return (
    <span data-clock title={title} className={cn("shrink-0 whitespace-nowrap tabular-nums text-muted-foreground", className)}>
      <span className="inline-block text-right text-foreground" style={{ width: `${Math.max(end.length, text(now).length)}ch` }}>{text(now)}</span> / {end} s
    </span>
  );
}
