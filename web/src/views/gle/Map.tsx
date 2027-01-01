// The whole game at a glance: every galaxy is a card, every way from one to another a line. A line is
// drawn from the dot of a card to another card; what is left to do is listed beside it.
import * as React from "react";
import { ArrowRight, Check, Crosshair, DoorOpen, Flag as FlagIcon, Globe2, LayoutDashboard, ListPlus, Minus, Pencil, Play, Plus, Route, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { SectionTitle, useJob } from "@/app/common";
import { playInDolphin } from "@/app/commands";
import { dialogs } from "@/app/dialogs-store";
import { openGalaxy } from "@/app/windows";
import { ed } from "@/app/editor";
import { listGalaxy, placeWay, removeGalaxy, removeWay, showWay, startHere, takeGalaxy, useGalaxy, type Way } from "@/app/gle";
import { Backdrop, renameGalaxy } from "@/app/media";
import { arrange, gameMap, linesOf, reached } from "../../../js/core/gle-map.js";
import { zoneTable } from "../../../js/core/gle.js";
import { messageFolder, zoneTitle } from "../../../js/core/names.js";
import { EXITS, MODES } from "../../../js/data/gle.js";
import { GalaxyBox, Where, galaxyTitle } from "./parts";

const W = 208, H = 60, DX = 292, DY = 82, M = 26;
interface GameMap { galaxies: { name: string; mode: number; ready: boolean; stars: number[] }[]; ways: Way[] }
type Chosen = { galaxy: string } | { a: string; b: string } | null;
let remembered: Chosen = null;
export const useGameMap = () => useJob(() => gameMap(ed.game, ed.language ? messageFolder(ed.game, ed.language) : null) as Promise<GameMap>, [ed.game, ed.gle, ed.language, ed.game.history.version]).value;
const startOf = () => (ed.gle!.system.SavePointList?.rows.find((r: any) => r.id === 0)?.GalaxyName || "") as string;

export function GameMapPage({ problems, go }: { problems: any[]; go: (tab: string) => void }) {
  const map = useGameMap(), start = startOf(), [chosen, pick] = React.useState<Chosen>(remembered), [own, setZoom] = React.useState(0), [room, setRoom] = React.useState<{ w: number; h: number } | null>(null), [drag, setDrag] = React.useState<{ name: string; x: number; y: number } | null>(null), [wire, setWire] = React.useState<{ from: string; x: number; y: number; over: string } | null>(null), plane = React.useRef<HTMLDivElement>(null), wireRef = React.useRef(wire); wireRef.current = wire;
  const setChosen = (c: Chosen) => { remembered = c; pick(c); }, auto = React.useMemo(() => (map ? (arrange(map, start) as Map<string, { col: number; row: number }>) : new Map()), [map, start]), saved = ((ed.mod?.info as any)?.gleMap || {}) as Record<string, [number, number]>;
  const watch = React.useCallback((el: HTMLDivElement | null) => { if (!el) return; const o = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight })); o.observe(el); }, []);
  if (!map) return null; const names = new Set(map.galaxies.map((g) => g.name)), lines = linesOf(map) as { a: string; b: string; there: boolean; back: boolean; walk: boolean }[];
  const spot = (n: string) => { if (drag?.name === n) return drag; const s = saved[n]; if (s) return { x: s[0], y: s[1] }; const p = auto.get(n) || { col: 0, row: 0 }; return { x: M + p.col * DX, y: M + p.row * DY }; };
  const width = Math.max(600, ...map.galaxies.map((g) => spot(g.name).x + W + 60)), height = Math.max(360, ...map.galaxies.map((g) => spot(g.name).y + H + 40));
  // Until the size is chosen by hand, everything is shown, as long as it can be read.
  const zoom = own || (room ? Math.max(0.55, Math.min(1, (room.w - 2) / width, (room.h - 2) / height)) : 1), scaleBy = (k: number) => setZoom(Math.min(1.5, Math.max(0.4, zoom * k)));
  const open = (n: string) => void openGalaxy(n), at = (ev: PointerEvent) => { const r = plane.current!.getBoundingClientRect(); return { x: (ev.clientX - r.left) / zoom, y: (ev.clientY - r.top) / zoom }; };
  // A card can be moved; where it was put is remembered with the mod.
  const grab = (e: React.PointerEvent, name: string) => {
    if (e.button) return; const from = spot(name), x0 = e.clientX, y0 = e.clientY; let last: { name: string; x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => { const dx = (ev.clientX - x0) / zoom, dy = (ev.clientY - y0) / zoom; if (!last && Math.hypot(dx, dy) < 5) return; last = { name, x: Math.max(0, Math.round(from.x + dx)), y: Math.max(0, Math.round(from.y + dy)) }; setDrag(last); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); if (last) void ed.updateMod({ gleMap: { ...saved, [name]: [last.x, last.y] } } as any).then(() => setDrag(null)); else setChosen({ galaxy: name }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const pull = (e: React.PointerEvent, from: string) => {
    e.preventDefault(); e.stopPropagation(); let moved = false; const x0 = e.clientX, y0 = e.clientY;
    const move = (ev: PointerEvent) => { moved ||= Math.hypot(ev.clientX - x0, ev.clientY - y0) > 5; const card = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement)?.closest?.("[data-map-galaxy]") as HTMLElement | null; setWire({ from, ...at(ev), over: card?.dataset.mapGalaxy || "" }); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); const w = wireRef.current; setWire(null); if (!moved) void dialogs.open("newWay", { from }); else if (w?.over) void dialogs.open("newWay", { from, to: w.over }).then((ok) => { if (ok) setChosen({ galaxy: from }); }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  // From the side of one card that faces the other.
  const line = (a: { x: number; y: number }, b: { x: number; y: number }, bw = W, bh = H) => {
    const ca = { x: a.x + W / 2, y: a.y + H / 2 }, cb = { x: b.x + bw / 2, y: b.y + bh / 2 }, dx = cb.x - ca.x, dy = cb.y - ca.y;
    if (Math.abs(dx) > W / 2 + bw / 2 + 8) { const s = Math.sign(dx), x1 = ca.x + (s * W) / 2, x2 = cb.x - (s * bw) / 2, k = Math.max(24, Math.abs(x2 - x1) / 2); return `M${x1},${ca.y} C${x1 + s * k},${ca.y} ${x2 - s * k},${cb.y} ${x2},${cb.y}`; }
    const s = Math.sign(dy) || 1, y1 = ca.y + (s * H) / 2, y2 = cb.y - (s * bh) / 2; if (Math.abs(dy) > H + bh && Math.abs(dx) < 40) { const x = Math.max(a.x + W, b.x + bw), k = 34; return `M${a.x + W},${ca.y} C${x + k},${ca.y} ${x + k},${cb.y} ${b.x + bw},${cb.y}`; } const k = Math.max(12, Math.abs(y2 - y1) / 2); return `M${ca.x},${y1} C${ca.x},${y1 + s * k} ${cb.x},${y2 - s * k} ${cb.x},${y2}`;
  };
  // A line that would pass behind other cards goes around them instead.
  const hidden = (d: [number, number][], l: { a: string; b: string }) => map.galaxies.filter((g) => { if (g.name === l.a || g.name === l.b) return false; const p = spot(g.name); return d.some(([x, y]) => x > p.x - 4 && x < p.x + W + 4 && y > p.y - 4 && y < p.y + H + 4); }).length;
  const wayOf = (l: { a: string; b: string }) => {
    const a = spot(l.a), b = spot(l.b), dx = b.x - a.x, points = (q: number[]) => Array.from({ length: 41 }, (_, i) => { const t = i / 40, u = 1 - t, at = (k: number) => u * u * u * q[k] + 3 * u * u * t * q[k + 2] + 3 * u * t * t * q[k + 4] + t * t * t * q[k + 6]; return [at(0), at(1)] as [number, number]; });
    const usual = line(a, b), read = (d: string) => d.replace(/[MC]/g, " ").trim().split(/[\s,]+/).map(Number); if (Math.abs(dx) <= W + 8) return usual; let best = usual, least = hidden(points(read(usual)), l); if (!least) return usual;
    for (const by of [-1, 1, -1.8, 1.8, -2.8, 2.8]) { const s = Math.sign(dx), up = by < 0, x1 = a.x + W / 2 + s * W * 0.3, x2 = b.x + W / 2 - s * W * 0.3, y1 = a.y + (up ? 0 : H), y2 = b.y + (up ? 0 : H), k = Math.abs(dx) * 0.22, q = [x1, y1, x1 + s * k, y1 + by * 70, x2 - s * k, y2 + by * 70, x2, y2], n = hidden(points(q), l); if (n < least) { least = n; best = `M${q[0]},${q[1]} C${q[2]},${q[3]} ${q[4]},${q[5]} ${q[6]},${q[7]}`; if (!n) break; } }
    return best;
  };
  const isLine = (l: { a: string; b: string }) => !!chosen && ("a" in chosen ? (chosen.a === l.a && chosen.b === l.b) || (chosen.a === l.b && chosen.b === l.a) : chosen.galaxy === l.a || chosen.galaxy === l.b), seen = reached(map, start);
  return (
    <div className="flex h-full min-h-0">
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-1.5 border-b px-3 py-1.5" data-map-tools><Button size="sm" className="h-7 text-xs" data-new-galaxy onClick={() => void dialogs.open("newGalaxy")}><Plus />New galaxy…</Button><Button size="sm" variant="secondary" className="h-7 text-xs" data-use-galaxy onClick={() => void takeGalaxy()}><ListPlus />From the original game…</Button><Button size="sm" variant="secondary" className="h-7 text-xs" data-new-way-tool disabled={map.galaxies.length < 2} title="Or drag from the dot of a card to another galaxy" onClick={() => void dialogs.open("newWay", { from: chosen && "galaxy" in chosen ? chosen.galaxy : start && names.has(start) ? start : map.galaxies[0].name })}><Route />New way…</Button><span className="min-w-0 flex-1 truncate px-2 text-right text-[11px] text-muted-foreground max-[1300px]:invisible">{map.galaxies.length > 1 ? "Double-click a galaxy to edit it. Drag from its dot to another one to join them." : map.galaxies.length ? "Double-click the galaxy to edit it." : ""}</span><Button size="sm" variant="secondary" className="h-7 text-xs" data-map-play disabled={!names.has(start)} title={names.has(start) ? "Saves the mod and starts it in Dolphin" : "Say first where a new game begins"} onClick={() => void playInDolphin()}><Play />Play</Button></div>
        <div ref={watch} className="min-h-0 flex-1 overflow-auto bg-black/20" data-game-map={map.galaxies.length} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest("[data-map-galaxy],[data-line]")) setChosen(null); }} onWheel={(e) => { if (e.ctrlKey) scaleBy(e.deltaY < 0 ? 1.1 : 0.9); }}>
          <div style={{ width: width * zoom, height: height * zoom }}><div ref={plane} className="relative origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
            <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden>
              <defs>{[["", "#66738c"], ["-on", "#7dd3fc"]].map(([id, c]) => <marker key={id} id={`way-end${id}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill={c} /></marker>)}</defs>
              {lines.map((l) => { const on = isLine(l), d = wayOf(l), end = `url(#way-end${on ? "-on" : ""})`; return <g key={`${l.a}|${l.b}`} data-line={`${l.a}|${l.b}`} className="cursor-pointer" onClick={() => setChosen({ a: l.a, b: l.b })}><path d={d} fill="none" stroke="transparent" strokeWidth={14} /><path d={d} fill="none" stroke={on ? "#7dd3fc" : "#55617a"} strokeWidth={on ? 2 : 1.5} strokeDasharray={l.walk ? undefined : "5 5"} markerEnd={l.there ? end : undefined} markerStart={l.back ? end : undefined} /></g>; })}
              {wire && <path d={line(spot(wire.from), wire.over && wire.over !== wire.from ? spot(wire.over) : wire, wire.over && wire.over !== wire.from ? W : 0, wire.over && wire.over !== wire.from ? H : 0)} fill="none" stroke="#7dd3fc" strokeWidth={2} strokeDasharray="5 4" />}
            </svg>
            {map.galaxies.map((g) => { const p = spot(g.name), on = !!chosen && "galaxy" in chosen && chosen.galaxy === g.name, kind = g.mode ? MODES.find((m) => m[0] === g.mode)?.[1] : `${g.stars.length} ${g.stars.length === 1 ? "star" : "stars"}`; return (
              <div key={g.name} data-map-galaxy={g.name} onPointerDown={(e) => grab(e, g.name)} onDoubleClick={() => open(g.name)} style={{ left: p.x, top: p.y, width: W, height: H }} className={cn("absolute cursor-pointer select-none rounded-md border bg-card hover:border-foreground/40", on && "border-sky-400 ring-1 ring-sky-400", wire?.over === g.name && wire.from !== g.name && "border-sky-300 ring-1 ring-sky-300", ed.stage?.name === g.name && !on && "border-foreground/50")}>
                <div className="absolute inset-0 overflow-hidden rounded-[5px]">{ed.settings.previews !== false && <Backdrop name={g.name} />}</div>
                <div className="pointer-events-none relative flex h-full flex-col justify-center px-2.5"><span className="flex items-center gap-1.5"><span className="truncate text-xs font-semibold">{galaxyTitle(g.name)}</span></span><span className="flex items-center gap-1 truncate text-[11px] text-foreground/75">{start === g.name && <FlagIcon className="size-3 shrink-0 fill-current text-[#9be27a]" />}{[start === g.name && "Start", kind, !g.ready && "not prepared", start && !seen.has(g.name) && "nothing leads here"].filter(Boolean).join(" · ")}</span></div>
                <button type="button" data-map-dot={g.name} aria-label={`New way from ${galaxyTitle(g.name)}`} title="Drag to the galaxy it should lead to" onPointerDown={(e) => pull(e, g.name)} onDoubleClick={(e) => e.stopPropagation()} className="absolute -right-[10px] top-1/2 flex size-5 -translate-y-1/2 cursor-crosshair items-center justify-center"><span className="size-2.5 rounded-full border-2 border-sky-400 bg-background hover:bg-sky-400" /></button>
              </div>); })}
          </div></div>
          {!map.galaxies.length && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-xs text-muted-foreground"><Globe2 className="size-6" />Your game has no galaxies yet.<Button size="sm" data-first-galaxy onClick={() => void dialogs.open("newGalaxy")}><Plus />Make the first one…</Button></div>}
        </div>
        <div className="flex h-9 shrink-0 items-center gap-4 border-t px-3 text-[11px] text-muted-foreground">
          <span className="flex shrink-0 items-center gap-1.5">
            <svg width="26" height="8"><path d="M0,4 H26" stroke="#8a97b0" strokeWidth="1.5" /></svg>Mario goes there</span><span className="flex shrink-0 items-center gap-1.5 max-[1100px]:hidden"><svg width="26" height="8"><path d="M0,4 H26" stroke="#8a97b0" strokeWidth="1.5" strokeDasharray="5 4" /></svg>After a star, when leaving, or not placed yet</span><span className="flex-1" />
          {Object.keys(saved).length > 0 && <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => void ed.updateMod({ gleMap: undefined } as any)}><LayoutDashboard />Tidy up</Button>}
          <Button size="icon" variant="ghost" className="size-7" aria-label="Smaller" onClick={() => scaleBy(1 / 1.2)}><Minus /></Button><Button size="sm" variant="ghost" className="h-7 text-[11px] tabular-nums" title="Show everything" onClick={() => setZoom(0)}>{Math.round(zoom * 100)}%</Button><Button size="icon" variant="ghost" className="size-7" aria-label="Bigger" onClick={() => scaleBy(1.2)}><Plus /></Button>
        </div>
      </div>
      <Grip id="game-map" of="after" min={250} />
      <aside className="flex w-[336px] shrink-0 max-[1100px]:w-[270px] flex-col overflow-y-auto border-l" key={chosen ? ("a" in chosen ? `${chosen.a}|${chosen.b}` : chosen.galaxy) : ""}>{chosen && "a" in chosen && names.has(chosen.a) && names.has(chosen.b) ? <Between map={map} a={chosen.a} b={chosen.b} close={() => setChosen(null)} pick={setChosen} /> : chosen && "galaxy" in chosen && names.has(chosen.galaxy) ? <OneGalaxy map={map} name={chosen.galaxy} close={() => setChosen(null)} go={go} /> : <Steps map={map} start={start} seen={seen} problems={problems} go={go} pick={setChosen} />}</aside>
    </div>
  );
}

const PanelTop = ({ title, note, close }: { title: string; note?: string; close: () => void }) => <div className="flex items-start gap-2 border-b px-4 py-3"><div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{title}</div>{note && <div className="truncate text-[11px] text-muted-foreground">{note}</div>}</div><Button size="icon" variant="ghost" className="size-6" aria-label="Close" onClick={close}><X /></Button></div>;

/** What a new game needs, in the order it is made. Only the step to do now is open; the others can be looked at. */
function Steps({ map, start, seen, problems, go, pick }: { map: GameMap; start: string; seen: Set<string>; problems: any[]; go: (tab: string) => void; pick: (c: Chosen) => void }) {
  const [looked, look] = React.useState<number | null>(null), alone = map.galaxies.filter((g) => !seen.has(g.name)), begins = map.galaxies.some((g) => g.name === start), bad = problems.filter((p) => p.level === "error"), rough = map.galaxies.filter((g) => !g.ready), listed = new Set((ed.gle!.system.GalaxyOrderList?.rows || []).map((r: any) => r.GalaxyName)), unlisted = map.galaxies.filter((g) => !g.mode && !listed.has(g.name));
  const unplaced = map.ways.filter((w) => !w.used && map.galaxies.some((g) => g.name === w.to) && !map.ways.some((x) => x.from === w.from && x.to === w.to && x.used)), few = map.galaxies.length < 2;
  const link = (g: string) => <button key={g} type="button" className="cursor-pointer text-foreground underline underline-offset-2" onClick={() => pick({ galaxy: g })}>{galaxyTitle(g)}</button>, listing = (l: { name: string }[]) => <>{l.slice(0, 4).map((g, i) => <React.Fragment key={g.name}>{i > 0 && ", "}{link(g.name)}</React.Fragment>)}{l.length > 4 && ` and ${l.length - 4} more`}</>;
  const steps: { title: string; done: boolean; text?: React.ReactNode; body?: React.ReactNode }[] = [
    { title: "Add the galaxies", done: map.galaxies.some((g) => !g.mode) && !rough.length, text: rough.length ? <>Not ready for the new game yet: {listing(rough)}.</> : map.galaxies.length && !map.galaxies.some((g) => !g.mode) ? "The hub is there. Now make a galaxy it leads to: the editor can put the pipe to it into the hub." : map.galaxies.length ? `${map.galaxies.length} in your game. One that leads to others is called a hub.` : "New ones, or those of the original game.", body: rough.length ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={async () => { for (const g of rough) await useGalaxy(g.name); }}>Make {rough.length === 1 ? "it" : "them"} ready</Button> : <div className="flex flex-wrap gap-1.5"><Button size="sm" variant={map.galaxies.some((g) => !g.mode) ? "outline" : "default"} className="h-7 text-xs" onClick={() => void dialogs.open("newGalaxy")}><Plus />New galaxy…</Button><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void takeGalaxy()}><ListPlus />From the original game…</Button></div> },
    { title: "Say where a new game begins", done: begins, text: "The first place Mario sees after choosing a file.", body: map.galaxies.length > 0 && <div className="w-full"><GalaxyBox label="A new game begins in" none={begins ? null : "Not chosen"} value={start} onValue={(v) => v && startHere(v)} /></div> },
    { title: "Join them", done: begins && !alone.length, text: few ? "With one galaxy there is nothing to join." : alone.length && begins ? <>Nothing leads to {listing(alone)}. Drag from the dot of a card to the galaxy it should lead to.</> : "Drag from the dot of a card to the galaxy it should lead to. After a star Mario comes back by himself." },
    { title: "Place the ways in", done: begins && !unplaced.length && (few || map.ways.some((w) => w.areas > 0)), text: unplaced.length ? "These lead somewhere, but there is no spot yet where Mario enters them:" : "Pipes, or areas of your own: whoever walks into one is taken there.", body: unplaced.slice(0, 5).map((w) => <button key={`${w.from}${w.zone}${w.index}`} type="button" data-unplaced onClick={() => void placeWay(w)} className="flex w-full cursor-pointer items-center gap-1.5 rounded-md border bg-card px-2 py-1.5 text-left text-[11.5px] hover:bg-accent"><span className="truncate">{galaxyTitle(w.from)}</span><ArrowRight className="size-3 shrink-0" /><span className="min-w-0 flex-1 truncate">{galaxyTitle(w.to)}</span><Crosshair className="size-3.5 shrink-0" /></button>) },
    { title: "Fill the star list", done: map.galaxies.length > 0 && !unlisted.length, text: unlisted.length ? <>Not in the list the player sees: {listing(unlisted)}.</> : "The list the player sees when the game is paused.", body: unlisted.length > 0 && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { for (const g of unlisted) listGalaxy(g.name, true); }}><ListPlus />Put {unlisted.length === 1 ? "it" : "them"} in</Button> },
    ...(bad.length && map.galaxies.length ? [{ title: `Fix ${bad.length} ${bad.length === 1 ? "problem" : "problems"}`, done: false, text: bad.slice(0, 3).map((p) => p.title).join(". ") + ".", body: <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => go("galaxies")}>Show them</Button> }] : []),
  ];
  const now = steps.findIndex((s) => !s.done), left = steps.filter((s) => !s.done).length, open = looked ?? now;
  return (
    <div className="flex flex-col gap-3 p-4" data-steps={left}>
      <div><div className="text-[13px] font-semibold">{left ? "What is left to do" : "Ready to play"}</div><p className="m-0 mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{left ? `${steps.length - left} of ${steps.length} done.` : "Everything a game needs is there. Go on with the galaxies, or add more."}</p></div>
      {!left && <Button size="sm" className="self-start" data-steps-play onClick={() => void playInDolphin()}><Play />Play in Dolphin</Button>}
      <ol className="m-0 flex list-none flex-col gap-0.5 p-0">{steps.map((s, i) => <li key={s.title} data-step={i + 1} data-done={s.done} className={cn("rounded-md", open === i && "bg-accent/50")}>
        <button type="button" aria-expanded={open === i} onClick={() => look(open === i ? -1 : i)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"><span className={cn("flex size-[18px] shrink-0 items-center justify-center rounded-full border text-[10.5px] tabular-nums", s.done ? "border-transparent bg-accent" : i === now ? "border-primary bg-primary text-primary-foreground" : "border-foreground/40")}>{s.done ? <Check className="size-3" /> : i + 1}</span><span className={cn("text-xs", s.done ? "text-muted-foreground" : "font-medium")}>{s.title}</span></button>
        {open === i && <div className="flex flex-col items-start gap-2 pb-2.5 pl-9 pr-2">{s.text && <div className="text-[11.5px] leading-relaxed text-muted-foreground">{s.text}</div>}{s.body}</div>}
      </li>)}</ol>
    </div>
  );
}

const leaves = (w: Way) => EXITS.filter(([t]) => w.exits.includes(t)).map(([, t]) => t.charAt(0).toLowerCase() + t.slice(1));
/** One way, with everything about it: how Mario takes it, and where he appears. */
function WayCard({ w, all, title }: { w: Way; all: Way[]; title: string }) {
  const [open, setOpen] = React.useState(false), doc = useJob(() => ed.game.archive(`StageData/${w.zone}/${w.zone}Map.arc`), [w.zone, ed.game]).value as any, table = doc && zoneTable({ archives: { Map: doc } }, "ChangeSceneListInfo"), row = table?.rows[w.index]; void all;
  return (
    <div className="rounded-md border bg-card" data-way={`${w.from}|${w.to}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-start gap-2 px-2.5 py-2 text-left hover:bg-accent/50"><DoorOpen className={cn("mt-0.5 size-3.5 shrink-0", w.used ? "text-[#7dd3fc]" : "text-muted-foreground")} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{title}</span><span className="block text-[11px] leading-snug text-muted-foreground">{[w.areas > 0 && `Mario walks in${w.areas > 1 ? ` (${w.areas} places)` : ""}`, w.talks > 0 && "in a conversation", ...leaves(w), !w.used && "Not placed yet"].filter(Boolean).join(", ")}{w.zone !== w.from && `, in ${zoneTitle(w.zone)}`}</span></span><Pencil className="mt-0.5 size-3 shrink-0 text-muted-foreground" /></button>
      <div className="flex flex-wrap gap-1 px-2 pb-2">{w.areas > 0 && <Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" data-show-way onClick={() => void showWay(w)}><Crosshair />Show the place</Button>}<Button size="sm" variant={w.used ? "ghost" : "secondary"} className="h-6 px-2 text-[11px]" data-place-way onClick={() => void placeWay(w)}><Plus />{w.areas ? "Another place" : "Place it in 3D"}</Button><span className="flex-1" /><Button size="icon" variant="ghost" className="size-6 text-muted-foreground" aria-label="Delete this way" onClick={() => void removeWay(w)}><Trash2 className="size-3.5" /></Button></div>
      {open && row && <div className="flex flex-col gap-1 border-t px-2.5 py-2">{<Where table={table} row={row} label="Change a way" />}</div>}
    </div>
  );
}
function Between({ map, a, b, close, pick }: { map: GameMap; a: string; b: string; close: () => void; pick: (c: Chosen) => void }) {
  const part = (from: string, to: string) => { const ways = map.ways.filter((w) => w.from === from && w.to === to); return <section key={from} className="flex flex-col gap-2"><SectionTitle className="mb-0" action={<Button size="sm" variant="ghost" className="h-7 text-xs font-normal" onClick={() => void dialogs.open("newWay", { from, to })}><Plus />Another</Button>}><button type="button" className="cursor-pointer hover:underline" onClick={() => pick({ galaxy: from })}>From {galaxyTitle(from)}</button></SectionTitle>{ways.map((w) => <WayCard key={`${w.zone}${w.index}`} w={w} all={ways} title={arrives(w)} />)}{!ways.length && <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">No way of its own. After a star, or when leaving, Mario comes back to where he entered.</p>}</section>; };
  return <><PanelTop title={`${galaxyTitle(a)} and ${galaxyTitle(b)}`} close={close} /><div className="flex flex-col gap-5 p-4">{part(a, b)}{part(b, a)}</div></>;
}
const arrives = (w: Way) => `${w.star > 0 ? ed.starTitle(w.to, w.star) : "The star menu"}, start ${w.start}${w.startZone ? ` in ${zoneTitle(w.startZone)}` : ""}`;
function OneGalaxy({ map, name, close, go }: { map: GameMap; name: string; close: () => void; go: (tab: string) => void }) {
  const g = map.galaxies.find((x) => x.name === name)!, out = map.ways.filter((w) => w.from === name), from = [...new Set(map.ways.filter((w) => w.to === name && w.from !== name && (w.areas || !w.exits.every((x) => x === "OnGameOver")) ).map((w) => w.from))], start = startOf() === name, listed = (ed.gle!.system.GalaxyOrderList?.rows || []).some((r: any) => r.GalaxyName === name);
  return <>
    <PanelTop title={galaxyTitle(name)} note={name} close={close} />
    <div className="flex flex-col gap-5 p-4" data-map-panel={name}>
      <div className="flex flex-wrap gap-1.5"><Button size="sm" className="h-7 text-xs" data-open-galaxy onClick={() => void openGalaxy(name)}><Globe2 />Open in 3D</Button>{!g.ready && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void useGalaxy(name)}>Prepare it</Button>}<Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void openGalaxy(name, `gle:${g.mode ? "kind" : "stars"}`)}>{g.mode ? "Its settings" : "Stars and rules"}</Button><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => renameGalaxy(name)}><Pencil />Rename…</Button></div>
      <section className="flex flex-col gap-2"><SectionTitle className="mb-0" action={<Button size="sm" variant="ghost" className="h-7 text-xs font-normal" data-new-way onClick={() => void dialogs.open("newWay", { from: name })}><Plus />New way…</Button>}>Leads to</SectionTitle>{out.map((w) => <WayCard key={`${w.zone}${w.index}`} w={w} all={out} title={w.to === name ? `This galaxy again, ${arrives(w).charAt(0).toLowerCase()}${arrives(w).slice(1)}` : galaxyTitle(w.to) || "Nowhere yet"} />)}{!out.length && <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">Nowhere of its own. After a star, or when leaving, Mario comes back to where he entered.</p>}</section>
      {from.length > 0 && <section><SectionTitle className="mb-1.5">Mario comes from</SectionTitle><p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{from.map(galaxyTitle).join(", ")}</p></section>}
      <div className="flex flex-col gap-1 border-t pt-3">
        <Button size="sm" variant="ghost" className="h-7 justify-start text-xs font-normal" disabled={start} onClick={() => startHere(name)}><FlagIcon />{start ? "New games begin here" : "Begin new games here"}</Button>
        {!g.mode && <Button size="sm" variant="ghost" className="h-7 justify-start text-xs font-normal" disabled={listed} onClick={() => { listGalaxy(name, true); toast(`${galaxyTitle(name)} is in the star list`); }}><ListPlus />{listed ? "It is in the star list" : "Put it into the star list"}</Button>}
        <Button size="sm" variant="ghost" className="h-7 justify-start text-xs font-normal text-destructive hover:text-destructive" onClick={() => void removeGalaxy(name)}><Trash2 />Take it out…</Button>
      </div>
    </div></>;
}
