// A new cutscene begins with what happens first. Nothing is asked before that: its name, when it plays and
// all the rest come from the answer and are changed in the scene itself.
import * as React from "react";
import { Clapperboard, Code2, Copy, Globe2, MessageSquareText, PersonStanding, Search, UserPlus, Video, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed } from "@/app/editor";
import { PanelHead } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { useScene } from "@/app/cutscene";
import { MARIO, begin, cannot, everybody, japaneseOf, lookAt, type Does } from "@/app/cutscene-direct";
import { useSceneHelp } from "@/app/scene-help";
import { VirtualRows } from "@/app/virtual-rows";
import { zoneTitle } from "../../../js/core/names.js";
import { openCutsceneBuilder } from "../code/CutsceneBuilder";
import { ObjectPicture } from "../level/Catalogue";
import { canTalk } from "../text/talk";
import { DOES, item } from "./Choose";
import { TRACK, titleOfItem } from "./words";

type First = "talk" | "show" | "act" | "copy";
const FIRST: [First, string, LucideIcon, string, string][] = [
  ["talk", "Somebody talks", MessageSquareText, TRACK.action.color, "Who talks?"], ["show", "The camera shows something", Video, TRACK.camera.color, "What does it show?"],
  ["act", "Somebody does something", PersonStanding, TRACK.player.color, "Who?"], ["copy", "The same as another scene", Copy, "#9aa3b2", "Which scene?"],
];
export function Draft() {
  const s = useScene(), all = React.useMemo(() => everybody(), [ed.stage, ed.game.history.version, ed.scenario]), help = useSceneHelp(), canvas = React.useRef<HTMLCanvasElement>(null), over = React.useRef<any>(null), box = React.useRef<HTMLDivElement>(null), [size, setSize] = React.useState([640, 360]);
  const [first, setFirst] = React.useState<First>(all.some((x) => x.talks) ? "talk" : "show"), [who, setWho] = React.useState<any>(null), [some, setSome] = React.useState<any>(null), [q, setQ] = React.useState(""), [busy, setBusy] = React.useState(false), v2 = ed.game.id === "smg2", text = q.trim().toLowerCase(), manyZones = new Set(all.map((x) => x.entry.zone.name)).size > 1; void help;
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const fit = () => { const w = Math.min(el.clientWidth - 16, (el.clientHeight - 16) * 16 / 9); setSize([Math.max(64, Math.round(w)), Math.max(36, Math.round(w * 9 / 16))]); }; fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect(); }, []);
  // The galaxy itself: what the 3D view shows, or the one the pointer is on.
  React.useEffect(() => { let id = 0, last = 0; const step = (t: number) => { id = requestAnimationFrame(step); if (t - last < 33 || !canvas.current || !ed.viewport) return; last = t; ed.viewport.lookSoon(canvas.current, over.current || ed.viewport.pose()); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id); }, []);
  React.useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy && !(e.target as HTMLElement).closest("[role=dialog] input, [role=listbox], [role=menu]")) { e.preventDefault(); e.stopPropagation(); s.endDraft(); } }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true); }, [busy]);
  const start = async (o: Parameters<typeof begin>[0]) => { if (busy) return; setBusy(true); try { await begin(o); } catch (e) { ed.fail("The cutscene could not be made", e); } finally { setBusy(false); } };
  const point = (e: any) => { over.current = e ? lookAt(e) : null; }, pick = (e: any) => (first === "act" ? setWho({ title: ed.titleOf(e), entry: e }) : void start({ does: first as "talk", entry: e }));
  const bringNew = async () => {
    const o = await dialogs.open("addObject", { group: "people" }); if (!o) return; if (o.kind !== "object" || !japaneseOf(o.name)) { toast("Choose a character", { description: "Only objects the game has a name for can act in a cutscene." }); return; }
    const does = first; ed.setWorkspace("level"); void ed.startPlacing(o.kind, o.name, o.values || {}, false, { hint: "Click where it stands", then: () => { const e = ed.selection[0]; ed.setWorkspace("cutscenes", { again: true }); s.startDraft(); if (e) void begin({ does: does === "copy" ? "talk" : does, entry: e }); } });
  };
  const scenes = React.useMemo(() => (s.list || []).map((c) => ({ c, title: titleOfItem(c), note: c.places[0]?.[2] ? String(ed.galaxyTitle(c.places[0][2])) : zoneTitle(c.zone || "") })).filter((x) => !text || `${x.title} ${x.note} ${x.c.places[0]?.[2] || x.c.zone || ""} ${x.c.sheet}`.toLowerCase().includes(text)).sort((a, b) => Number(!!b.c.own) - Number(!!a.c.own) || a.title.localeCompare(b.title)), [s.list, text]);
  const shown = all.filter((x) => (first !== "talk" || canTalk(x.entry)) && (!text || `${x.title} ${x.entry.row.name}`.toLowerCase().includes(text))), tile = "flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs hover:bg-accent disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent", choice = FIRST.find(([x]) => x === first)!;
  return (
    <div className="flex h-full flex-col" data-draft aria-busy={busy}>
      <PanelHead icon={Clapperboard} title="New cutscene"><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => s.endDraft()}><X />Cancel</Button></PanelHead>
      <div ref={box} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black/40"><canvas ref={canvas} data-draft-picture width={Math.min(1280, size[0] * 2)} height={Math.min(720, size[1] * 2)} className="rounded-sm bg-black" style={{ width: size[0], height: size[1] }} /></div>
      <Grip id="new-cutscene-choices" of="after" tall min={150} max={70} />
      <div className="flex h-[46%] min-h-0 shrink-0 border-t bg-sidebar text-xs">
        <div className="flex w-64 shrink-0 flex-col border-r p-2"><div className="px-2 pb-1.5 pt-0.5 font-medium">What happens first?</div>
          {FIRST.map(([id, label, Icon, color]) => <button key={id} type="button" data-first={id} aria-pressed={first === id} className={cn(item, "py-2", first === id && "bg-accent font-medium")} onClick={() => { setFirst(id); setWho(null); setSome(null); setQ(""); over.current = null; }}><Icon className="size-4 shrink-0" style={{ color }} />{label}</button>)}
          {v2 && <button type="button" data-lua-cutscene className={cn(item, "mt-auto text-muted-foreground")} onClick={() => { s.endDraft(); void openCutsceneBuilder(); }}><Code2 className="size-4 shrink-0" />As a Lua script…</button>}
        </div>
        <Grip id="new-cutscene" min={170} />
        <div className="flex min-w-0 flex-1 flex-col p-2" onPointerLeave={() => point(null)}>
          <div className="flex h-8 shrink-0 items-center gap-2 px-1 pb-1.5"><span className="min-w-0 flex-1 truncate font-medium">{who || some ? <><button type="button" className="mr-2 cursor-pointer text-muted-foreground hover:text-foreground" onClick={() => { setWho(null); setSome(null); }}>‹ Somebody else</button>{who ? `What does ${who.title} do?` : `Which ${some.title}?`}</> : choice[4]}</span>
            {!who && !some && (first === "copy" || all.length > 12) && <div className="relative w-52"><Search className="absolute left-2 top-1.5 size-3.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find" aria-label="Find" className="h-7 pl-7 text-xs" /></div>}</div>
          {who ? <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] content-start gap-1.5 overflow-y-auto p-1">{DOES.filter(([d]) => (who.mario ? !["talk", "appear", "leave"].includes(d) : !["talk", "hide", "show"].includes(d))).map(([d, label, Icon, note]) => <button key={d} type="button" data-first-does={d} title={note} disabled={busy} className={tile} onClick={() => void start({ does: "act", entry: who.entry, mario: who.mario, how: d as Does })}><Icon className="size-4 shrink-0" style={{ color: TRACK.action.color }} /><span className="min-w-0 flex-1 truncate">{who.title} {label.replace(/^./, (x) => x.toLowerCase())}</span></button>)}</div>
            : some ? <div className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(190px,1fr))] content-start gap-1.5 overflow-y-auto p-1">{some.all.map((e: any, i: number) => <button key={e.key} type="button" disabled={busy} data-first-one={i} className={tile} onPointerEnter={() => point(e)} onFocus={() => point(e)} onClick={() => pick(e)}><ObjectPicture o={{ kind: "object", name: e.row.name }} className="size-7 shrink-0" /><span className="min-w-0 flex-1 truncate">{some.title} {i + 1}</span></button>)}</div>
            : first === "copy" ? <div className="flex min-h-0 flex-1 flex-col"><VirtualRows items={scenes} rowHeight={34} resetKey={text} row={(x: any) => <button key={x.c.id} type="button" disabled={busy} data-first-copy={x.c.sheet} className={cn(item, "h-[34px]")} onClick={() => void start({ does: "show", like: x.c })}><Clapperboard className="size-4 shrink-0 text-[#ff8fa3]" /><span className="min-w-0 flex-1 truncate">{x.title}</span><span className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground">{x.note}</span></button>} /></div>
            : <div className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(190px,1fr))] content-start gap-1.5 overflow-y-auto p-1">
              {first === "show" && !text && <button type="button" disabled={busy} data-first-view className={tile} onPointerEnter={() => point(null)} onClick={() => void start({ does: "show" })}><Globe2 className="mx-1 size-4 shrink-0" style={{ color: TRACK.camera.color }} /><span className="min-w-0 flex-1">What the 3D view shows</span></button>}
              {first !== "talk" && !text && <button type="button" disabled={busy} data-first-who={MARIO} className={tile} onPointerEnter={() => point(null)} onClick={() => (first === "act" ? setWho({ title: "Mario", mario: true }) : void start({ does: "show", mario: true }))}><ObjectPicture o={{ kind: "object", name: "Mario" }} className="size-7 shrink-0" /><span className="min-w-0 flex-1 truncate">Mario</span></button>}
              {shown.slice(0, 300).map((x) => { const no = first === "show" ? null : cannot(x.entry.row.name, first === "talk"); return <button key={x.key} type="button" disabled={busy || !!no?.never} data-first-who={x.entry.row.name} className={tile} title={no?.never ? `The game does not let ${x.title} ${first === "talk" ? "talk" : "act"} in a scene.` : undefined} onPointerEnter={() => point(x.entry)} onFocus={() => point(x.entry)} onClick={() => (x.all.length > 1 && !x.chosen ? setSome(x) : pick(x.entry))}><ObjectPicture o={{ kind: "object", name: x.entry.row.name }} className="size-7 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate">{x.title}</span>{(manyZones || no?.never) && <span className="block truncate text-[11px] text-muted-foreground">{no?.never ? first === "talk" ? "cannot talk in a scene" : "cannot act in a scene" : zoneTitle(x.entry.zone.name)}</span>}</span>{x.all.length > 1 && <span className="shrink-0 text-[11px] text-muted-foreground">×{x.all.length}</span>}</button>; })}
              {!text && <button type="button" disabled={busy} data-first-new className={tile} onPointerEnter={() => point(null)} onClick={() => void bringNew()}><UserPlus className="mx-1 size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">Somebody new…</span></button>}
              {!shown.length && text && <p className="m-0 p-2 text-muted-foreground">Nobody with these words.</p>}
            </div>}
        </div>
      </div>
    </div>
  );
}
