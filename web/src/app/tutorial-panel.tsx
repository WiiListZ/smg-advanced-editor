// The tutorial being followed: a small window that stays over the editor and shows a step at a time. It
// is kept in the settings, so it is also there in the window a galaxy opens in.
import * as React from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, GraduationCap, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Step, openPlace, placeLabel } from "@/views/help/Tutorials";
import { stepsOf as steps, tutorial } from "../../js/data/tutorials.js";
import { dialogs } from "./dialogs-store";
import { ed, useEditor } from "./editor";

const WIDTH = 330, KEY = "tutorial-panel";
const place = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || { x: 340, y: 24 }; } catch { return { x: 340, y: 24 }; } };
/** Kept inside the window. x from the left, y from below. */
const inside = (p: { x: number; y: number }, height = 160) => ({ x: Math.max(8, Math.min(window.innerWidth - WIDTH - 8, p.x)), y: Math.max(8, Math.min(window.innerHeight - height - 8, p.y)) });
export function TutorialPanel() {
  useEditor(); const now = ed.settings?.following, t = now && (tutorial(now.id, ed.gameId) as any), [at, setAt] = React.useState(place), box = React.useRef<HTMLElement>(null), [, resized] = React.useState(0);
  React.useEffect(() => { const f = () => resized((n) => n + 1); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  if (!t) return null;
  const all = steps(t) as any[], n = Math.max(0, Math.min(all.length - 1, now.at || 0)), one = all[n], end = n === all.length - 1, go = (k: number) => void ed.saveSettings({ following: { id: t.id, at: k } }), leave = () => void ed.saveSettings({ following: null });
  const finish = () => void ed.saveSettings({ following: null, tutorialsDone: [...new Set([...(ed.settings.tutorialsDone || []), t.id])] });
  const drag = (e: React.PointerEvent) => {
    if (e.button || (e.target as HTMLElement).closest("button")) return; e.preventDefault(); const from = inside(at, box.current?.offsetHeight), { clientX, clientY } = e; let p = from;
    const move = (m: PointerEvent) => { p = inside({ x: from.x + m.clientX - clientX, y: from.y - (m.clientY - clientY) }, box.current?.offsetHeight); setAt(p); }, up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); localStorage.setItem(KEY, JSON.stringify(p)); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const p = inside(at, box.current?.offsetHeight), first = n === 0 || all[n - 1].part !== one.part;
  // The keys go on working where they did: its buttons do not take the keyboard.
  return (
    <aside ref={box} data-window-chrome data-tutorial-panel={t.id} aria-label={`Tutorial: ${t.title}`} style={{ left: p.x, bottom: p.y, width: WIDTH, pointerEvents: "auto" }} className="fixed z-[70] flex max-h-[60vh] flex-col rounded-lg border bg-popover text-[13px] shadow-xl" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("[data-lines]")) e.preventDefault(); }}>
      <header onPointerDown={drag} className="flex h-9 shrink-0 cursor-move select-none items-center gap-2 border-b pl-3 pr-1"><GraduationCap className="size-4 shrink-0 text-muted-foreground" /><b className="min-w-0 flex-1 truncate text-xs font-semibold" title={t.title}>{t.title}</b>
        <Button size="icon" variant="ghost" className="size-7" title="Read the whole tutorial" aria-label="Read the whole tutorial" onClick={() => void dialogs.open("help", { tab: "tutorials", tutorial: t.id })}><BookOpen /></Button>
        <Button size="icon" variant="ghost" className="size-7" title="Stop following it" aria-label="Stop following it" data-stop-following onClick={leave}><X /></Button></header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 leading-relaxed" key={n}>
        {one.title && <div className="mb-1 text-xs text-muted-foreground">{one.title}</div>}{first && t.parts[one.part].text && <p className="m-0 mb-2 text-xs text-muted-foreground">{t.parts[one.part].text}</p>}
        <Step step={one.step} />{one.code && <Step step={one.code} />}
        {n === 0 && <Button size="sm" variant="secondary" className="mt-2 h-7 text-xs" onClick={() => openPlace(t.go[1])}>{placeLabel(t)}<ArrowRight /></Button>}
      </div>
      <footer className="flex shrink-0 items-center gap-2 border-t px-2 py-1.5"><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!n} onClick={() => go(n - 1)}><ArrowLeft />Back</Button><span className="flex-1 text-center text-[11px] tabular-nums text-muted-foreground">{n + 1} of {all.length}</span>
        <Button size="sm" className="h-7 text-xs" data-next-step onClick={() => (end ? finish() : go(n + 1))}>{end ? <><Check />Done</> : <>Next<ArrowRight /></>}</Button></footer>
    </aside>
  );
}
