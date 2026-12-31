// Every galaxy by world (Galaxy 2) or dome (Galaxy 1), with its miniature, its stars and a picture
// of the real place behind each row.
import * as React from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Copy, Ellipsis, Globe2, Layers3, Library, Pencil, Plus, Replace, RotateCcw, Search, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { useJob } from "@/app/common";
import { openGalaxy } from "@/app/windows";
import { createGalaxy, workspaceOf } from "@/app/commands";
import { isOwnGalaxy, takeBack } from "@/app/new-galaxy";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePreview, usePreviewQueue } from "@/app/previews";
import { zoneTitle } from "../../js/core/names.js";
import { Backdrop, MusicMenu, PictureMenu, renameGalaxy, useChanges } from "@/app/media";

export function GalaxiesView() {
  useEditor(); const queue = usePreviewQueue();
  const groups = ed.galaxyGroups(), [chosen, setChosen] = React.useState<string>(() => { const s = ed.lastGalaxy; return groups.find((g) => g.galaxies.includes(s))?.id || groups[0]?.id || "all"; }), [q, setQ] = React.useState("");
  const at = groups.findIndex((g) => g.id === chosen), group = groups[at], text = q.trim().toLowerCase(), show = ed.settings.previews !== false;
  const listed = text ? null : chosen, zones = chosen === "zones" || !!text;
  const found = (list: any[]) => list.filter((s) => !text || `${ed.galaxyTitle(s.name)} ${s.name}`.toLowerCase().includes(text));
  return (
    <div className="mx-auto flex h-full w-full max-w-[1240px] flex-col gap-3 p-5">
      <div className="flex shrink-0 items-center gap-3">
        {!ed.inWindow && <Globe2 className="size-5 text-muted-foreground" />}<div className="min-w-0 flex-1">{!ed.inWindow && <h1 className="m-0 text-[15px] font-semibold">{workspaceOf("galaxies").label}</h1>}<p className="m-0 text-xs text-muted-foreground">Every galaxy of {ed.game.info.name}. Click one to edit it in 3D, in a window of its own. Its picture, name and music can be changed here.</p></div>
        <div className="relative w-72"><Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a galaxy or zone…" aria-label="Search galaxies" className="h-8 pl-8 text-xs" /></div>
        <Button size="sm" data-new-galaxy onClick={() => void createGalaxy()}><Plus />New galaxy…</Button>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Draws each galaxy once from your game files; the pictures are kept for the next time"><Checkbox checked={show} onCheckedChange={(v) => void ed.saveSettings({ previews: v === true })} aria-label="Pictures" />Pictures{show && queue.left > 0 && <span className="tabular-nums text-muted-foreground">({queue.left} to draw)</span>}</label>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <nav aria-label={ed.game.id === "smg2" ? "Worlds" : "Domes"} className="flex w-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-r pr-3">
          <GroupButton icon={<Library className="size-4" />} label="All galaxies" count={ed.stages.galaxies.length} on={!text && chosen === "all"} onClick={() => { setChosen("all"); setQ(""); }} />
          <div className="mb-1 mt-2 px-2 text-[11px] font-medium text-muted-foreground">{ed.game.id === "smg2" ? "Worlds" : "Domes"}</div>
          {groups.map((g) => <GroupButton key={g.id} icon={g.icon ? <Mini name={g.icon} className="size-6" /> : <Globe2 className="size-4" />} label={g.name} count={g.galaxies.length} on={!text && chosen === g.id} onClick={() => { setChosen(g.id); setQ(""); }} />)}
          <div className="mb-1 mt-2 px-2 text-[11px] font-medium text-muted-foreground">Pieces</div>
          <GroupButton icon={<Layers3 className="size-4" />} label="Zones" count={ed.stages.zones.length} on={!text && chosen === "zones"} onClick={() => { setChosen("zones"); setQ(""); }} />
        </nav>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-1" key={text ? "search" : chosen}>
          {listed && group && <div className="mb-3 flex items-center justify-between">
            <Button size="icon" variant="outline" aria-label={ed.game.id === "smg2" ? "Previous world" : "Previous dome"} disabled={at <= 0} onClick={() => setChosen(groups[at - 1].id)}><ChevronLeft /></Button>
            <div className="flex items-center gap-3">{group.icon && <Mini name={group.icon} className="size-12" />}<div className="text-center"><div className="text-[15px] font-semibold">{group.name}</div><div className="text-xs text-muted-foreground">{group.galaxies.length} {group.galaxies.length === 1 ? "galaxy" : "galaxies"}</div></div></div>
            <Button size="icon" variant="outline" aria-label={ed.game.id === "smg2" ? "Next world" : "Next dome"} disabled={at >= groups.length - 1} onClick={() => setChosen(groups[at + 1].id)}><ChevronRight /></Button>
          </div>}
          {listed && group ? <div className="flex flex-col gap-2">{group.galaxies.map((n, i) => <BigRow key={n} name={n} no={i + 1} show={show} />)}</div>
            : <div className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
              {chosen !== "zones" || text ? found(ed.stages.galaxies).map((s) => <SmallRow key={s.name} stage={s} show={show} />) : null}
              {zones && found(ed.stages.zones).map((s) => <SmallRow key={s.name} stage={s} zone show={false} />)}
            </div>}
          {text && !found(ed.stages.galaxies).length && !found(ed.stages.zones).length && <p className="py-10 text-center text-xs text-muted-foreground">Nothing with this name.</p>}
        </div>
      </div>
    </div>
  );
}
function GroupButton({ icon, label, count, on, onClick }: { icon: React.ReactNode; label: string; count: number; on: boolean; onClick: () => void }) { return <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground", on && "bg-accent text-foreground")}><span className="flex w-6 justify-center">{icon}</span><span className="min-w-0 flex-1 truncate">{label}</span><span className="text-[11px] tabular-nums">{count}</span></button>; }
export function Mini({ name, className }: { name: string; className?: string }) { const url = usePreview("object", name); return url ? <img src={url} alt="" draggable={false} className={cn("rounded object-cover", className)} /> : <Globe2 className={cn("p-1 text-muted-foreground", className)} />; }
const changed = (name: string) => ed.stages.galaxies.find((s) => s.name === name)?.mod;

function BigRow({ name, no, show }: { name: string; no: number; show: boolean }) {
  const stars = useJob(async () => { const a = await ed.game.peek(`StageData/${name}/${name}Scenario.arc`), f = a?.files.find((x: any) => /scenariodata\.bcsv$/i.test(x.path)); return f ? a.table(f.path).rows.map((r: any, _: number, all: any[]) => ({ no: r.ScenarioNo, title: ed.starTitle(name, r.ScenarioNo, all), comet: r.Comet || "" })) : []; }, [name, ed.names]);
  const own = !!useJob(() => isOwnGalaxy(name), [name, ed.previewStamp]).value, changes = useChanges(name), badge = "rounded border border-sky-400/40 bg-background/70 px-1 text-[10px] leading-4 text-sky-300";
  // The row opens the galaxy; its menus lie on top of that button.
  return (
    <div data-stage-row={name} className="group relative flex h-[122px] shrink-0 items-start gap-3 overflow-hidden rounded-lg border bg-card p-3 hover:border-foreground/30">
      {show && <Backdrop name={name} />}
      <button type="button" data-stage={name} aria-label={`Open ${ed.galaxyTitle(name)}`} onClick={() => void openGalaxy(name)} className="absolute inset-0 cursor-pointer" />
      <span className="pointer-events-none relative w-5 pt-0.5 text-center text-xs tabular-nums text-muted-foreground">{no}</span><Mini name={ed.miniature(name)} className="pointer-events-none relative size-11" />
      <div className="pointer-events-none relative flex h-full min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5"><span className="truncate text-[13.5px] font-semibold">{ed.galaxyTitle(name)}</span><span data-code-name className="truncate text-xs text-muted-foreground">({name})</span>{own ? <span className={badge}>made by you</span> : <>{changes.picture && <span className={badge}>picture changed</span>}{(changes.music || changes.audio) && <span className={badge}>music changed</span>}</>}</span>
        <span className="mt-1 flex max-h-[36px] flex-wrap gap-x-3 gap-y-0.5 overflow-hidden text-[11px] text-foreground/80">{(stars.value || []).slice(0, 6).map((s: any) => <span key={s.no} className="flex items-center gap-1"><Star className="size-3 fill-current text-[#ffd84a]" />{s.title}</span>)}{(stars.value?.length || 0) > 6 && <span className="text-muted-foreground">+{stars.value!.length - 6}</span>}</span>
        <span className="pointer-events-auto mt-auto flex w-fit max-w-full items-center gap-1.5"><MusicMenu name={name} /><PictureMenu name={name} /><Button size="sm" variant="outline" className="h-7 shrink-0 gap-1.5 bg-background/75 px-2 text-xs font-normal" onClick={() => renameGalaxy(name)}><Pencil />Rename…</Button><MoreMenu name={name} own={own} /></span>
      </div>
      <span className="pointer-events-none relative flex items-center gap-1 self-center rounded-md bg-background/80 px-2.5 py-1.5 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100">Open<ArrowRight className="size-3.5" /></span>
    </div>
  );
}
/** What can be done with a whole galaxy: another one like it, another one in its place, and the way back. */
function MoreMenu({ name, own }: { name: string; own: boolean }) {
  const fits = !ed.gle && !/^WorldMap0\d/.test(name);
  return (
    <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="outline" className="size-7 shrink-0 bg-background/75" aria-label={`More for ${ed.galaxyTitle(name)}`} data-galaxy-more={name}><Ellipsis /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onSelect={() => void createGalaxy({ like: name })}><Copy />New galaxy like this…</DropdownMenuItem>
        {fits && <DropdownMenuItem onSelect={() => void createGalaxy({ place: "replace", over: name })}><Replace />Put a new galaxy in its place…</DropdownMenuItem>}
        <DropdownMenuSeparator />
        {own ? <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void takeBack(name)}><Trash2 />Delete…</DropdownMenuItem> : <DropdownMenuItem disabled={!changed(name)} onSelect={() => void takeBack(name)}><RotateCcw />Put the original back…</DropdownMenuItem>}
      </DropdownMenuContent></DropdownMenu>
  );
}
function SmallRow({ stage, zone, show }: { stage: any; zone?: boolean; show: boolean }) {
  return (
    <button type="button" data-stage={stage.name} onClick={() => void openGalaxy(stage.name)} className={cn("group relative flex min-w-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-md border bg-card px-2 text-left hover:border-foreground/30", show ? "h-20" : "h-12")}>
      {show && <Backdrop name={stage.name} />}
      {zone ? <span className="flex size-8 shrink-0 items-center justify-center"><Layers3 className="size-4 text-muted-foreground" /></span> : <Mini name={ed.miniature(stage.name)} className="relative size-9 shrink-0" />}
      <span className="relative min-w-0 flex-1"><span className="block truncate text-xs font-medium">{zone ? zoneTitle(stage.name) : ed.galaxyTitle(stage.name)}</span><span className="block truncate text-[10.5px] text-muted-foreground">{stage.name}{stage.mod ? " · changed by you" : ""}</span></span>
      <ArrowRight className="relative size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}
