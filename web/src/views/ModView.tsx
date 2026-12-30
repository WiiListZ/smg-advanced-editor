// What was changed, in the game itself or in the open mod: every file with a way back to the original, a
// check of every galaxy it touches, and the ways out of the editor (Dolphin, a mod to share).
import * as React from "react";
import { ArrowRight, AudioLines, Box, ChevronDown, ChevronRight, CircleCheck, CircleX, Code2, File, FolderOpen, Globe2, History, Info, Languages, Loader2, PackageCheck, PackagePlus, Play, Search, Settings2, Share, ShieldCheck, TriangleAlert, Undo2, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Empty, Row, SectionTitle, sizeText, useJob } from "@/app/common";
import { exportMod, playInDolphin } from "@/app/commands";
import { showMods } from "@/app/mods";
import { dialogs } from "@/app/dialogs-store";
import { openGalaxy } from "@/app/windows";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor } from "@/app/editor";
import { Backdrop } from "@/app/media";
import { api, withBackup } from "../../js/api.js";
import { findProblems } from "../../js/core/checks.js";
import { checkGle, gleProblems, hasEngineCode } from "../../js/core/gle.js";
import { wholeGame } from "@/app/gle";
import { compareArchives } from "../../js/core/diff.js";
import { GAMES, REGIONS } from "../../js/core/game.js";
import { zoneTitle } from "../../js/core/names.js";
import { openStage } from "../../js/core/stage.js";
import { DISC_FOLDERS } from "../../js/data/file-kinds.js";
import { codeProblems } from "./code/make-code";

type Item = { path: string; title: string; size: number; time: number; saved: boolean; group: string; stage?: string };
const GROUPS: [string, string, LucideIcon][] = [["stages", "Galaxies and zones", Globe2], ["objects", "Objects and models", Box], ["text", "Text", Languages], ["audio", "Audio", AudioLines], ["code", "Code", Code2], ["game", "Rest of the game", Settings2]];
const SPECIAL: Record<string, string> = { galaxyinfotexture: "Pictures of the galaxies", objnametable: "Names of objects", productmapobjdatatable: "List of simple objects", stagebgminfo: "Which music plays where", lightdata: "Light", effect: "Effects", systemmessage: "Names of galaxies and stars", layoutmessage: "Menus", scenecommonmessage: "Characters found everywhere", message: "All the text" };
function itemOf(path: string, size: number, time: number, saved: boolean): Item {
  const name = path.split("/").pop()!.replace(/\.arc$/i, ""), known = SPECIAL[name.toLowerCase()], make = (group: string, title: string, stage?: string): Item => ({ path, size, time, saved, group, title, stage });
  if (path === "main.dol") return make("code", "The program of the game: every character acts in cutscenes");
  const s = path.match(/^StageData\/(?:([^/]+)\/)?/i); if (s) { const scene = s[1] || name, part = name.slice(scene.length).replace(/^./, (c) => c.toUpperCase()), words: Record<string, string> = { Map: "objects", Design: "scenery", Sound: "sounds", Scenario: "stars", Light: "light", Demo: "cutscenes", Ghost: "ghosts", ZoneInfo: "zone list" }; return make("stages", known || `${/Galaxy$/i.test(scene) ? ed.galaxyTitle(scene) : zoneTitle(scene)}${s[1] && part ? ` · ${words[part] || part}` : ""}`, [...ed.stages.galaxies, ...ed.stages.zones].find((x: any) => x.name === scene)?.name); }
  if (/MessageData\//i.test(path)) { const lang = path.match(/(?:LocalizeData\/)?(\w+)\/MessageData/i)?.[1] || ""; return make("text", `${known || (/(Galaxy|Zone)$/.test(name) ? ed.galaxyTitle(name) : zoneTitle(name))} · ${lang.replace(/^(Us|Eu|Jp|Kr|As|Cn|Tw)(?=[A-Z])/, "")}`); }
  if (/^(ObjectData|MapPartsData)\//i.test(path)) return make("objects", known || ed.objectTitle(name)); if (/^AudioRes\//i.test(path)) return make("audio", known || name); if (/^CustomCode\//i.test(path)) return make("code", "The code of the mod");
  return make("game", known || name);
}
const openItem = (i: Item) => { if (i.stage) void openGalaxy(i.stage); else if (i.group === "objects" && !SPECIAL[i.path.split("/").pop()!.replace(/\.arc$/i, "").toLowerCase()]) ed.openModel(i.path.split("/").pop()!.replace(/\.arc$/i, "")); else if (i.group === "text") ed.openText(i.path); else if (i.group === "audio" && /\.(ast|aw)$/i.test(i.path)) ed.openAudio(i.path); else if (i.group === "code") { ed.codeTab = "build"; ed.setWorkspace("syati"); } else ed.openFiles(i.path); };

function Differences({ path }: { path: string }) {
  const doc = ed.game.docs.get(path.toLowerCase()), job = useJob(async () => { const old = await ed.game.readOriginal(path), now = doc?.build ? doc.build() : await ed.game.read(path); return now ? { old: !!old, list: compareArchives(old, now) as any[] | null } : null; }, [path, doc?.revision]), d = job.value; if (!d) return <p className="m-0 py-1 pl-9 text-[11.5px] text-muted-foreground">{job.busy ? "Comparing…" : "This file could not be read."}</p>;
  if (!d.old) return <p className="m-0 py-1 pl-9 text-[11.5px] text-muted-foreground">{ed.game.root ? "A new file: the game does not have it." : "Set the game's folder to compare it with the original."}</p>; if (!d.list) return <p className="m-0 py-1 pl-9 text-[11.5px] text-muted-foreground">Replaced whole.</p>;
  if (!d.list.length) return <p className="m-0 py-1 pl-9 text-[11.5px] text-muted-foreground">The same as in the game: the original can be put back.</p>;
  return <div className="flex flex-col py-1 pl-9">{d.list.slice(0, 40).map((f) => <button key={f.path} type="button" disabled={f.state === "gone"} onClick={() => ed.openFiles(`${path}|${f.path}`)} className="flex h-6 cursor-pointer items-center gap-2 rounded px-2 text-left text-[11.5px] hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent"><span className="min-w-0 truncate">{f.path}</span><span className="shrink-0 text-muted-foreground">{f.note}</span></button>)}{d.list.length > 40 && <span className="px-2 text-[11.5px] text-muted-foreground">and {d.list.length - 40} more</span>}</div>;
}
/** Takes files out of what is changed, here and in the other windows. */
async function undone(paths: string[]) { await withBackup(paths.length === 1 ? `Put original ${paths[0].split("/").pop()} back` : `Put ${paths.length} originals back`, () => ed.game.takeOut(paths)); ed.told(paths); await ed.reopen(); }
function Changes({ items }: { items: Item[] }) {
  const [q, setQ] = React.useState(""), [open, setOpen] = React.useState<string | null>(null), text = q.trim().toLowerCase(), shown = items.filter((i) => !text || `${i.title} ${i.path}`.toLowerCase().includes(text));
  const takeOut = async (i: Item) => {
    const has = !!(await ed.game.readOriginal(i.path)); if (!(await dialogs.confirm({ title: has ? `Put the original ${i.title} back?` : `Delete ${i.title}?`, description: `${i.path}\n\n${has ? "Everything you changed in this file is lost, and the game uses its own again" : "The game does not have this file: what uses it will not find it"}.${ed.mod!.xml ? " The first version is kept in the editor's backups." : ""}`, confirmLabel: has ? "Put it back" : "Delete it", destructive: true }))) return;
    if (!(await ed.mayLeave())) return; await undone([i.path]); toast.success(has ? `${i.title} is the original again` : `${i.title} is deleted`);
  };
  const allBack = async () => {
    const list = items.filter((i) => i.saved); if (!(await dialogs.confirm({ title: "Put the whole game back as it was?", description: `${list.length} ${list.length === 1 ? "file goes" : "files go"} back to the original. Everything you changed${ed.modName ? ` in ${ed.modName}` : ""} is lost, and this cannot be undone.${ed.mod!.xml ? " The first versions are kept in the editor's backups." : ""}`, confirmLabel: "Put everything back", destructive: true }))) return;
    if (!(await ed.mayLeave())) return; await undone(list.map((i) => i.path)); toast.success("The game is as it was");
  };
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2"><h2 className="m-0 flex-1 text-[13px] font-semibold">What you changed</h2>{items.some((i) => i.saved) && <Button size="sm" variant="ghost" className="h-7 text-xs" data-all-back onClick={() => void allBack()}><Undo2 />Put everything back…</Button>}{items.length > 8 && <div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file" aria-label="Find a file" className="h-8 w-52 pl-8 text-xs" /></div>}</div>
      {!items.length && <p className="m-0 rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">Nothing yet. Whatever you change and save appears here, file by file.</p>}
      {GROUPS.map(([id, label, Icon]) => { const list = shown.filter((i) => i.group === id); return list.length ? (
        <div key={id} className="rounded-md border" data-change-group={id}><div className="flex h-8 items-center gap-2 border-b px-3 text-xs font-medium"><Icon className="size-3.5 text-muted-foreground" />{label}<span className="font-normal text-muted-foreground">{list.length}</span></div>
          <div className="p-1">{list.map((i) => <div key={i.path}><div className="group flex h-8 items-center gap-1 rounded pr-1 hover:bg-accent/60" data-changed-file={i.path}>
            <button type="button" aria-label="What changed" title="What changed" aria-expanded={open === i.path} onClick={() => setOpen(open === i.path ? null : i.path)} className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-1.5 text-left text-xs">{open === i.path ? <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}<span className="min-w-0 shrink truncate">{i.title}</span><span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{i.path}</span></button>
            {i.saved ? <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{sizeText(i.size)}</span> : <span className="shrink-0 text-[11px] text-amber-200">Not saved yet</span>}
            <Button size="icon" variant="ghost" className="size-7" title="Open it" aria-label={`Open ${i.title}`} onClick={() => openItem(i)}><ArrowRight /></Button><Button size="icon" variant="ghost" className="size-7 opacity-0 focus-visible:opacity-100 group-hover:opacity-100" disabled={!i.saved} title="Put the original back…" aria-label={`Put the original ${i.title} back`} data-take-out onClick={() => void takeOut(i)}><Undo2 /></Button>
          </div>{open === i.path && <Differences path={i.path} />}</div>)}</div></div>) : null; })}
    </section>
  );
}

type Checked = { name: string; title: string; problems: any[] };
let lastCheck: { game: any; when: Date; list: Checked[] } | null = null;
const LOOK: Record<string, [LucideIcon, string]> = { error: [CircleX, "text-red-400"], warning: [TriangleAlert, "text-warning"], info: [Info, "text-sky-300"] };
function Check({ stages }: { stages: string[] }) {
  const [busy, setBusy] = React.useState(""), [, again] = React.useReducer((n: number) => n + 1, 0), result = lastCheck?.game === ed.game ? lastCheck : null;
  const run = async () => {
    const list: Checked[] = [], titleOf = (n: string) => ed.galaxyTitle(n); if (ed.gle) { setBusy("Galaxy Level Engine"); const whole: any[] = await checkGle(ed.game, wholeGame()); if (!hasEngineCode(ed.game, ed.mod?.info)) whole.unshift({ level: "error", title: "The code of the engine is missing", text: "The mod has the tables of the engine but not its memory patches: the game would not start with it." }); list.push({ name: "", title: "Galaxy Level Engine", problems: whole }); }
    setBusy("Names and objects"); list.push({ name: "*", title: "Names and objects", problems: await ed.repairs() });
    for (const [i, name] of stages.entries()) { const title = /Galaxy$/i.test(name) ? ed.galaxyTitle(name) : zoneTitle(name); setBusy(`${title} (${i + 1} of ${stages.length})`); try { const stage = ed.stage?.name === name ? ed.stage : await openStage(ed.game, name), problems = await findProblems(ed.game, stage, { exists: (n: string) => ed.library.exists(n), engine: !!ed.gle } as any); list.push({ name, title, problems: [...codeProblems(stage), ...(ed.gle ? (await gleProblems(ed.game, stage, titleOf, ed.engine)).filter((p: any) => !p.stops) : []), ...problems].filter((p: any) => p.level !== "info") }); } catch (e) { list.push({ name, title, problems: [{ level: "error", title: "It cannot be opened", text: String((e as Error)?.message || e) }] }); } }
    lastCheck = { game: ed.game, when: new Date(), list }; setBusy(""); again();
  };
  const all = result?.list.reduce((n, s) => n + s.problems.length, 0) || 0;
  return (
    <section className="flex flex-col gap-2" data-mod-check={result ? all : ""}>
      <SectionTitle className="mb-0" action={<Button size="sm" variant="secondary" className="h-7 text-xs" disabled={(!stages.length && !ed.gle) || !!busy} data-check-mod onClick={() => void run()}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{result ? "Check again" : "Check"}</Button>}>Before playing</SectionTitle>
      <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{busy || (!stages.length && !ed.gle ? "No galaxy has changed: there is nothing to check." : result ? all ? `${all} ${all === 1 ? "thing" : "things"} to look at.` : "No mistakes found." : `Looks for mistakes that crash the game or make a galaxy impossible to finish, in ${stages.length} ${stages.length === 1 ? "place" : "places"}.`)}</p>
      {result?.list.filter((s) => s.problems.length).map((s) => <div key={s.name} className="rounded-md border"><button type="button" disabled={s.name === "*"} onClick={() => { if (!s.name) { ed.setWorkspace("gle"); return; } void openGalaxy(s.name, "level:check"); }} title={s.name === "*" ? undefined : "Open it"} className="flex w-full cursor-pointer items-center gap-2 border-b px-2.5 py-1.5 text-left text-xs font-medium hover:bg-accent"><span className="flex-1 truncate">{s.title}</span>{s.name !== "*" && <ArrowRight className="size-3.5 text-muted-foreground" />}</button>
        <div className="flex flex-col gap-2 p-2.5">{s.problems.slice(0, 12).map((p, i) => { const [I, color] = LOOK[p.level]; return <div key={i} className="flex gap-2 text-[11.5px]"><I className={cn("mt-0.5 size-3.5 shrink-0", color)} /><span className="min-w-0 flex-1"><span className="block">{p.title}</span><span className="block leading-snug text-muted-foreground">{p.text}</span>{p.fix && <Button size="sm" variant="secondary" className="mt-1 h-6 px-2 text-[11px]" onClick={async () => { await ed.mend([p]); if (!p.fix.open) await run(); }}>{p.fix.open ? <ArrowRight /> : <Wrench />}{p.fix.label}</Button>}</span></div>; })}</div></div>)}
      {result && !all && !busy && <span className="flex items-center gap-1.5 text-xs text-emerald-300"><CircleCheck className="size-3.5" />Checked at {result.when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
    </section>
  );
}
function Details() {
  const m = ed.mod!.info, [v, set] = React.useState({ name: m.name, author: m.author || "", version: m.version || "", description: m.description || "" }), keep = () => { const next = { ...v, name: v.name.trim() || m.name }; if (next.name !== m.name || next.author !== (m.author || "") || next.version !== (m.version || "") || next.description !== (m.description || "")) void ed.updateMod(next); };
  React.useEffect(() => { set({ name: m.name, author: m.author || "", version: m.version || "", description: m.description || "" }); }, [ed.mod!.path]);
  const field = (k: keyof typeof v, label: string) => <Row label={label}><Input value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })} onBlur={keep} onKeyDown={(e) => { if (e.key === "Enter") keep(); }} aria-label={label} className="h-8 text-xs" /></Row>;
  const open = (path: string) => <button type="button" title={path} onClick={() => void api.reveal(path)} className="block max-w-full cursor-pointer truncate text-left text-xs text-muted-foreground hover:text-foreground hover:underline">{path}</button>;
  if (ed.inGame) return <section className="flex flex-col"><SectionTitle className="mb-1">Where they are</SectionTitle><p className="m-0 mb-1 text-[11.5px] leading-relaxed text-muted-foreground">Saved into the game's own files. The originals are kept beside, and come back from this list.</p><Row label="Game">{open(`${ed.base!.root}/files`)}</Row><Row label="Originals">{open(`${ed.mod!.path}/originals`)}</Row></section>;
  return <section className="flex flex-col"><SectionTitle className="mb-1" action={m.own ? <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-separate title="Copies these changes into a mod with its own name" onClick={() => void dialogs.open("newMod", { game: m.game })}><PackagePlus />Make a mod…</Button> : undefined}>{m.own ? "Where they are kept" : "About the mod"}</SectionTitle>{!m.own && field("name", "Name")}{!m.own && <>{field("author", "Author")}{field("version", "Version")}{field("description", "Description")}</>}<Row label="Game"><span className="text-xs">{GAMES[m.game].name}, {(REGIONS as any)[m.region] || m.region}</span></Row><Row label="Folder">{open(ed.mod!.path)}</Row></section>;
}
export function ModView() {
  useEditor(); useActivityNote("Looking over the changes"); const game = ed.game, mod = ed.mod;
  if (!mod || !game) return <Empty icon={PackageCheck} title="Nothing changed yet" text="Every file you change and save is listed here, with a way back to the original."><Button size="sm" onClick={() => ed.setWorkspace("galaxies")}><Globe2 />Choose a galaxy</Button>{!ed.solo && <Button size="sm" variant="outline" onClick={() => showMods()}><FolderOpen />Your mods…</Button>}</Empty>;
  const saved = [...game.overlay.files.values()] as any[], unsaved = new Set([...game.touched].filter((d: any) => !d.outside && d.dirty).map((d: any) => d.path as string)), low = new Set([...unsaved].map((p) => p.toLowerCase()));
  const items = [...saved.map((f) => itemOf(f.path, f.size, f.time, !low.has(f.path.toLowerCase()))), ...[...unsaved].filter((p) => !game.overlay.files.has(p.toLowerCase())).map((p) => itemOf(p, 0, 0, false))].sort((a, b) => a.title.localeCompare(b.title)), stages = [...new Set(items.map((i) => i.stage).filter(Boolean))] as string[], size = saved.reduce((n, f) => n + (f.size || 0), 0), scripts = game.scripts?.list.length || 0;
  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-6">
      <header className="relative flex items-center gap-3 overflow-hidden rounded-lg border bg-card px-4 py-3">{ed.lastGalaxy && <Backdrop name={ed.lastGalaxy} />}
        <div className="relative min-w-0 flex-1"><h1 className="m-0 truncate text-[15px] font-semibold">{ed.modName || `Your changes to ${game.info.name}`}</h1><p className="m-0 text-xs text-muted-foreground">{saved.length} {saved.length === 1 ? "file" : "files"}, {sizeText(size)}{scripts ? `, ${scripts} ${scripts === 1 ? "script" : "scripts"}` : ""}{game.dirty ? " · changes not saved yet" : ""}</p></div>
        <div className="relative flex gap-2"><Button size="sm" variant="secondary" data-mod-backups onClick={() => void dialogs.open("backups")}><History />Backups…</Button><Button size="sm" variant="secondary" data-play onClick={() => void playInDolphin()}><Play />Play in Dolphin</Button>{ed.inGame ? <Button size="sm" data-share title="Copies these changes into a mod, which others can load over their own game" onClick={() => void exportMod()}><Share />Share as a mod…</Button> : <><Button size="sm" variant="secondary" data-riivolution-editor title="Options of the Riivolution menu, patches and files" onClick={() => void dialogs.open("riivolution")}><PackagePlus />Riivolution menu…</Button><Button size="sm" data-export onClick={() => void dialogs.open("export")}><Share />Export…</Button></>}</div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"><Changes items={items} /><aside className="flex flex-col gap-6"><Details /><Check stages={stages} /></aside></div>
    </div></div>
  );
}
