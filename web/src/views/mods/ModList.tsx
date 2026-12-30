// What the editor works on: the game itself or one of the person's mods, with everything about each.
import * as React from "react";
import { ClipboardCopy, Disc3, EllipsisVertical, FileCode2, FolderOpen, ListX, Orbit, Package, Pencil, Share, SquareArrowOutUpRight, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { sizeText } from "@/app/common";
import { ed, type Mod } from "@/app/editor";
import { copyMod, deleteMod, exportOne, modDetails, showFolder, useMods, workOn, type About } from "@/app/mods";
import { GAMES, REGIONS } from "../../../js/core/game.js";

export const KINDS: Record<About["kind"], [LucideIcon, string]> = { game: [Orbit, "New game"], changes: [Package, "Changes to the game"], xml: [FileCode2, "Riivolution XML"] };
/** When something was, as one would say it. */
export function whenText(time: number) {
  if (!time) return ""; const d = new Date(time), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? `today at ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : days === 1 ? "yesterday" : days < 7 ? `${days} days ago` : d.toLocaleDateString([], { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}
export const galaxiesText = (a: About, most = 2) => (!a.galaxies.length ? "" : a.galaxies.length <= most + 1 ? a.galaxies.map((g) => g.title).join(", ") : `${a.galaxies.slice(0, most).map((g) => g.title).join(", ")} and ${a.galaxies.length - most} more`);

/** others: also the mods of the other game. after: something was chosen. */
export function ModList({ others, after }: { others?: boolean; after?: () => void }) {
  const { list, rest, about, isOpen } = useMods(), base = ed.base || (ed.game && !ed.mod?.xml ? ed.game : null), choose = async (m: Mod | null) => { if (await workOn(m)) after?.(); };
  return (
    <div role="radiogroup" aria-label="What to work on" data-mod-list={list.length} className="flex flex-col gap-1">
      {base && <Line on={!ed.modName && !!ed.game} icon={Disc3} title={GAMES[base.id].name} note={ed.direct ? "No mod: what you save goes into the game itself" : "No mod: your changes are kept in a folder apart"} id="game" onClick={() => void choose(null)} />}
      {[...list, ...(others ? rest : [])].map((m) => <One key={m.path} m={m} twin={list.some((x) => x !== m && x.info.name === m.info.name)} a={about.get(m.path)} on={isOpen(m)} onClick={() => void choose(m)} after={after} />)}
    </div>
  );
}
/** The folder a mod is in, to tell apart those with the same name. */
const folderOf = (m: Mod) => { const p = m.path.split("/"); return m.xml ? p.at(/^riivolution$/i.test(p.at(-2) || "") ? -3 : -2) || "" : p.at(-1) || ""; };
function One({ m, a, on, twin, onClick, after }: { m: Mod; a?: About; twin?: boolean; on: boolean; onClick: () => void; after?: () => void }) {
  const gone = a?.there === false, [Icon, kind] = KINDS[a?.kind || (m.xml ? "xml" : m.info.gle ? "game" : "changes")], other = m.info.game !== ed.gameId, note = gone ? "Its folder is not there any more" : [other && GAMES[m.info.game]?.short, kind, a && (galaxiesText(a, 4) || (a.files ? `${a.files} ${a.files === 1 ? "file" : "files"}` : "nothing in it yet")), a?.time && whenText(a.time)].filter(Boolean).join(" · ");
  const item = (I: LucideIcon, label: string, run: () => void, id: string, p: { off?: boolean; bad?: boolean } = {}) => <DropdownMenuItem disabled={p.off} data-mod-do={id} onSelect={run} className={cn(p.bad && "text-destructive focus:text-destructive")}><I />{label}</DropdownMenuItem>, go = (run: (m: Mod) => unknown) => () => { after?.(); void run(m); };
  return (
    <Line on={on} icon={Icon} title={m.info.name} aside={twin ? `in ${folderOf(m)}` : undefined} note={note} gone={gone} id={m.path} onClick={onClick}
      more={!gone ? <span className="block truncate text-[11px] text-muted-foreground" title={m.path}>{[m.info.author && `by ${m.info.author}`, a?.files ? sizeText(a.size) : "", (REGIONS as any)[m.info.region] || m.info.region, m.path].filter(Boolean).join(" · ")}</span> : undefined}
      side={<>
        {!gone && <Button size="sm" variant="ghost" className="h-7 shrink-0 text-xs" data-mod-export onClick={go(exportOne)}><Share />Export…</Button>}
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`More for ${m.info.name}`} data-mod-more><EllipsisVertical /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-56">
          {!on && item(SquareArrowOutUpRight, "Work on it", onClick, "open", { off: gone })}{item(Pencil, "Name and details…", () => void modDetails(m), "details", { off: gone })}{!m.xml && item(ClipboardCopy, "Make a copy…", () => void copyMod(m), "copy", { off: gone })}{item(Share, "Export…", go(exportOne), "export", { off: gone })}{item(FolderOpen, m.xml ? "Show its XML" : "Show its folder", () => showFolder(m), "folder", { off: gone })}
          <DropdownMenuSeparator />{!on && item(ListX, "Take it off this list", () => void ed.forgetMod(m.path), "forget")}{!m.xml && item(Trash2, "Delete…", () => void deleteMod(m), "delete", { off: gone, bad: true })}
        </DropdownMenuContent></DropdownMenu></>} />
  );
}
function Line({ on, icon: Icon, title, aside, note, more, side, gone, id, onClick }: { on: boolean; icon: LucideIcon; title: string; aside?: string; note: string; more?: React.ReactNode; side?: React.ReactNode; gone?: boolean; id: string; onClick: () => void }) {
  return (
    <div data-mod={id} data-on={on} className={cn("group flex min-w-0 items-center gap-1 rounded-md border bg-card pr-1", on ? "bg-accent" : "hover:bg-accent/60")}>
      <button type="button" role="radio" aria-checked={on} onClick={onClick} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2.5 py-2.5 text-left">
        <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded-full border", on ? "border-primary" : "border-muted-foreground/50 group-hover:border-foreground")}>{on && <span className="size-1.5 rounded-full bg-primary" />}</span>
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1"><span className={cn("block truncate text-[12.5px] font-medium", gone && "text-muted-foreground line-through")}>{title}{aside && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">{aside}</span>}</span><span className="block truncate text-[11px] text-muted-foreground">{note}</span>{more}</span>
        {on ? <span className="shrink-0 text-[11px] text-muted-foreground">Working on it</span> : !gone && <span className="shrink-0 text-[11px] text-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">Work on it</span>}
      </button>
      {side}
    </div>
  );
}
