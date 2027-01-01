// Riivolution mod editor: the options shown in the Riivolution menu, the patches they turn on and the
// files those patches replace. Opens and saves Riivolution XML, and exports a mod folder ready for an
// SD card (riivolution/<mod>.xml and the files) or for Dolphin (with a launcher it lists as a game).
import * as React from "react";
import { ChevronDown, FilePlus2, FileText, FolderOpen, FolderPlus, Globe2, Package, Plus, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { ed, type GameId } from "@/app/editor";
import { api, disk, withBackup } from "../../js/api.js";
import { GAMES, REGIONS } from "../../js/core/game.js";
import { ITEM_TAGS, ITEM_WORDS, checkMod, dolphinLauncher, fileItem, folderItem, memoryItems, modSlug, newMod, placeOf, readMod, renameMod, renamePatch, writeMod } from "../../js/core/riivolution-editor.js";

const XML_FILTER = [{ name: "Riivolution XML", extensions: ["xml"] }], JSON_FILTER = [{ name: "Dolphin launcher", extensions: ["json"] }], GAME_FILTER = [{ name: "Wii game", extensions: ["wbfs", "iso", "rvz", "ciso", "gcz", "wia", "dol"] }];
const encode = (text: string) => new TextEncoder().encode(text), slashes = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, ""), low = (p: string) => slashes(p).toLowerCase(), nameOf = (p: string) => slashes(p).split("/").pop()!, parent = (p: string) => slashes(p).split("/").slice(0, -1).join("/");
const field = "h-7 text-xs", MANY = 60, plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const gameName = () => (ed.game?.info || GAMES[(ed.base?.id || "smg2") as GameId]).name, freshName = () => ed.modName || `My ${gameName()} mod`;

/** The path on the disc of a file or folder of the open mod or of the game, or null. */
function discPathOf(path: string): string | null {
  const p = low(path); for (const f of (ed.game?.overlay?.files.values() || []) as Iterable<any>) if (low(f.abs) === p) return `/${f.path}`;
  for (const dir of [ed.mod && !ed.mod.xml && !ed.inGame && `${ed.mod.path}/files`, ...(ed.game?.overlay?.folders || []).map((f: any) => [f.abs, f.disc]), ed.base && `${ed.base.root}/files`, ed.game?.spare && [ed.game.spare, "ObjectData"]]) {
    if (!dir) continue; const [at, disc] = Array.isArray(dir) ? dir : [dir, ""]; if (p === low(at)) return `/${disc}`; if (p.startsWith(`${low(at)}/`)) return `/${[disc, slashes(path).slice(slashes(at).length + 1)].filter(Boolean).join("/")}`;
  }
  return null;
}
/** What the open mod changes, as rows of a patch: each file, or each folder at the top of the disc. */
function editedItems(folders: boolean): any[] {
  const files = [...(ed.game?.overlay?.files.values() || [])] as any[], m = ed.mod && !ed.mod.xml ? ed.mod.info : null, code = m ? [...(m.gle ? [{ tag: "savegame", attrs: { external: "saves", clone: "false" }, source: "" }, ...memoryItems(m.gle.patches)] : []), ...memoryItems(m.patches)] : [];
  if (!folders || ed.mod?.xml || ed.inGame) return [...files.map((f) => fileItem(f.path, f.abs)), ...code];
  const tops = [...new Set(files.filter((f) => f.path.includes("/")).map((f) => f.path.split("/")[0]))] as string[];
  return [...tops.map((t) => folderItem(t, `${ed.mod!.path}/files/${t}`)), ...files.filter((f) => !f.path.includes("/")).map((f) => fileItem(f.path, f.abs)), ...code];
}
const same = (a: any, b: any) => a.tag === b.tag && (a.tag === "savegame" || (a.tag === "memory" ? a.attrs.offset === b.attrs.offset : low(a.attrs.disc || "") === low(b.attrs.disc || "")));

export function RiivolutionDialog({ path: first, guard, close }: { path?: string; guard: React.MutableRefObject<(() => Promise<boolean>) | null>; close: (v?: any) => void }) {
  const start = () => { const region = ed.mod?.info.gle?.region || ed.mod?.info.region || ed.base?.region, items = editedItems((ed.game?.overlay?.files.size || 0) > MANY); return newMod(freshName(), ed.game?.id || ed.base?.id || "smg2", { items, regions: region && region !== "?" ? [region] : [] }); };
  const [name, setName] = React.useState(freshName), [mod, setMod] = React.useState<any>(start), [index, setIndex] = React.useState(0), [xmlPath, setXmlPath] = React.useState(""), [launcher, setLauncher] = React.useState(false), [busy, setBusy] = React.useState(""), [unsaved, setUnsaved] = React.useState(false);
  const [base, setBaseFile] = React.useState<string>(() => ed.settings.launcherGame?.[ed.game?.id || ""] || (ed.base ? `${ed.base.root}/sys/main.dol` : ""));
  const setBase = (v: string) => { setBaseFile(v); if (ed.game) void ed.saveSettings({ launcherGame: { ...ed.settings.launcherGame, [ed.game.id]: v } }); };
  useActivityNote("Setting up a Riivolution mod");
  // Every change goes through here: the mod is plain data, copied before it changes.
  const update = (fn: (m: any) => void) => { setMod((m: any) => { const next = structuredClone(m); fn(next); return next; }); setUnsaved(true); };
  const patch = mod.patches[index] || null, problems = checkMod(mod) as string[], regions: string[] = mod.regions, slug = modSlug(name), choices = [...new Set([...Object.keys(REGIONS), ...regions])];
  guard.current = async () => !unsaved || dialogs.confirm({ title: "Close the Riivolution window?", description: "The mod has changes that were not saved as XML or exported.", confirmLabel: "Close without saving", destructive: true });
  const leave = async () => { if (await guard.current!()) close(null); };

  // ---- XML files
  const load = async (path: string) => {
    try {
      const { text } = await api.openXml(path), next: any = readMod(text), xml = slashes(path), dir = parent(xml), root = /\/riivolution$/i.test(dir) ? parent(dir) : dir;
      // The files are beside the XML: found from the root of the card, or from the XML's own folder.
      for (const p of next.patches) for (const i of p.items) { const at = placeOf(next, p, i); if (at === null) continue; for (const b of [root, dir]) if (await api.exists(`${b}/${at}`)) { i.source = `${b}/${at}`; break; } }
      setMod(next); setIndex(0); setXmlPath(xml); setName(nameOf(xml).replace(/\.xml$/i, "")); setUnsaved(false); return next;
    } catch (e) { ed.fail("The XML could not be opened", e); return null; }
  };
  const mayDrop = async () => !unsaved || dialogs.confirm({ title: "Leave this mod?", description: "It has changes that were not saved as XML or exported.", confirmLabel: "Leave it", destructive: true });
  const openXml = async () => { if (!(await mayDrop())) return; const p = await api.openFile(XML_FILTER, "Open a Riivolution XML"); if (!p) return; const next = await load(p); if (next) toast.success(`Opened ${nameOf(p)}`, { description: `${plural(next.sections.length, "section")}, ${plural(next.patches.length, "patch", "patches")}` }); };
  React.useEffect(() => { const p = first || (ed.mod?.xml ? ed.mod.path : null); if (p) void load(p); }, []);
  const startNew = async () => { if (!(await mayDrop())) return; setName(freshName()); setMod(start()); setIndex(0); setXmlPath(""); setUnsaved(false); };
  const saveXml = async (as = false) => {
    const path = xmlPath && !as ? xmlPath : await api.saveFile(xmlPath ? nameOf(xmlPath) : `${slug}.xml`, XML_FILTER, "Save the Riivolution XML"); if (!path) return;
    try {
      await withBackup(`Save ${nameOf(path)}`, async () => {
        if (path === xmlPath) { const { backup } = await api.openXml(path, [path]), kept = `${slashes(backup)}/${nameOf(path)}`; if (!(await api.exists(kept))) await api.copy(path, kept); }
        await disk.write(path, encode(writeMod(mod)));
      }); setXmlPath(slashes(path)); setUnsaved(false); if (ed.mod?.xml && low(ed.mod.path) === low(path)) await ed.xmlChanged(); toast.success("The XML is saved", { description: path });
    } catch (e) { ed.fail("The XML was not saved", e); }
  };

  // ---- Export: the XML, and every file and folder with a place on this computer where the XML looks for it.
  const exportMod = async () => {
    if (problems.length && !(await dialogs.confirm({ title: "The mod has problems", description: problems.slice(0, 5).join("\n"), confirmLabel: "Export anyway" }))) return;
    if (ed.game?.dirty && !(await dialogs.confirm({ title: "Export without the last changes?", description: "The open mod has changes that are not saved yet: they are not in its files.", confirmLabel: "Export anyway" }))) return;
    if (launcher && !base.trim()) { toast.error("Choose the game for the Dolphin launcher"); return; }
    const picked = await api.pickFolder("Choose the SD card or a folder for the mod", ed.settings.exportFolder || "", true); if (!picked) return; const to = slashes(picked), xml = `${to}/riivolution/${slug}.xml`;
    if (await api.exists(xml) && !(await dialogs.confirm({ title: `Replace ${slug}.xml?`, description: `${xml}\n\nIt is already there. Files of the mod with the same names are replaced too.`, confirmLabel: "Replace", destructive: true }))) return;
    setBusy("Exporting…");
    try {
      const { copied, missing, json } = await withBackup(`Export Riivolution mod ${slug}`, async () => {
        const rows = mod.patches.flatMap((p: any) => p.items.map((i: any) => [placeOf(mod, p, i), i])).filter(([at]: any) => at !== null) as [string, any][]; let copied = 0, missing = 0;
        for (const [n, [at, item]] of rows.entries()) {
          setBusy(`Copying ${n + 1} of ${rows.length}…`); if (item.tag === "savegame" && !item.source && !at.split("/").includes("..")) { await api.makeFolder(`${to}/${at}`); continue; } if (!item.source || !(await api.exists(item.source))) { missing++; continue; }
          if (at.split("/").includes("..")) throw new Error(`${at} is outside the mod's folder`); if (low(item.source) !== low(`${to}/${at}`)) await api.copy(item.source, `${to}/${at}`); copied++;
        }
        await disk.write(xml, encode(writeMod(mod))); let json: string | null = null;
        if (launcher) { json = await api.saveFile(`${slug}.json`, JSON_FILTER, "Save the Dolphin launcher"); if (json) await disk.write(json, encode(JSON.stringify(dolphinLauncher(mod, { name, baseFile: slashes(base), sdRoot: to, xmlPath: xml }), null, 2))); }
        return { copied, missing, json };
      });
      await ed.saveSettings({ exportFolder: to }); setUnsaved(false);
      toast.success("The mod is exported", { description: `${plural(copied, "row")} copied${missing ? `, ${missing} without a file on this computer (not copied)` : ""}${json ? `. Dolphin launcher: ${json}` : ""}`, action: { label: "Show", onClick: () => void api.reveal(xml) }, duration: 12000 });
    } catch (e) { ed.fail("The mod was not exported", e); } finally { setBusy(""); }
  };

  // ---- Rows
  const add = (items: any[]) => update((m) => { if (!m.patches.length) m.patches.push({ attrs: { id: slug, root: `/${slug}` }, items: [] }); m.patches[Math.min(index, m.patches.length - 1)].items.push(...items); });
  const addEdited = (folders: boolean) => { const all = editedItems(folders), fresh = all.filter((x) => !patch?.items.some((i: any) => same(i, x))); if (!all.length) { toast("You did not change any file yet", { description: "Files and folders can also be added one by one." }); return; } if (fresh.length) add(fresh); toast.success(fresh.length ? `${plural(fresh.length, "row")} added` : "They are already in this patch"); };
  const askDisc = async (label: string, description: string, value: string) => (await dialogs.form({ title: "Where on the disc?", description, fields: [{ key: "disc", label, type: "text", value }], confirmLabel: "Add" }))?.disc as string | undefined;
  const addFile = async () => { const p = await api.openFile([], "Choose a file for the mod"); if (!p) return; const disc = discPathOf(p) || await askDisc("Disc file", `The file of the game that ${nameOf(p)} replaces.`, /\.arc$/i.test(p) ? `/ObjectData/${nameOf(p)}` : `/${nameOf(p)}`); if (disc) add([fileItem(disc, slashes(p))]); };
  const addFolder = async () => { const p = await api.pickFolder("Choose a folder for the mod", ed.mod && !ed.mod.xml ? ed.mod.path : ""); if (!p) return; const disc = discPathOf(p) || await askDisc("Disc folder", "The folder of the disc whose files this one replaces.", `/${nameOf(p)}`); if (disc) add([folderItem(disc, slashes(p))]); };
  const browse = async (i: number, tag: string) => { const p = tag === "folder" ? await api.pickFolder("Choose the folder", patch.items[i].source || "") : await api.openFile([], "Choose the file"); if (p) update((m) => { m.patches[index].items[i].source = slashes(p); }); };
  const setAttr = (target: any, key: string, value: string) => { if (value === "") delete target.attrs[key]; else target.attrs[key] = value; };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-riivolution>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5"><DialogTitle>Riivolution menu</DialogTitle><DialogDescription>Options shown in the Riivolution menu, the patches they turn on and the files those patches replace. Export a folder ready for the SD card or for Dolphin.</DialogDescription></div>
        <Button size="icon-sm" variant="ghost" title="Close" aria-label="Close the Riivolution window" onClick={() => void leave()}><X /></Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">Mod name<Input data-mod-name value={name} onChange={(e) => { const v = e.target.value; update((m) => renameMod(m, name, v)); setName(v); }} className="h-8 text-xs" /></label>
        <label className="flex w-28 flex-col gap-1 text-[11px] text-muted-foreground" title="RMG is Super Mario Galaxy, SB4 is Super Mario Galaxy 2. The regions are chosen beside it.">Game ID<Input value={mod.game} onChange={(e) => { const v = e.target.value.toUpperCase(); update((m) => { m.game = v; }); }} className="h-8 font-mono text-xs" /></label>
        <Popover>
          <PopoverTrigger asChild><Button size="sm" variant="secondary" className="h-8" aria-label="Choose the regions"><Globe2 /> Regions: {regions.length ? regions.join(", ") : "All"}</Button></PopoverTrigger>
          <PopoverContent align="start" className="flex w-64 flex-col gap-2 p-3 text-xs">
            <div className="font-medium">Game regions</div><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">The discs this mod is shown for. Text folders and code differ between regions.</p>
            <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-accent"><Checkbox checked={!regions.length} onCheckedChange={() => update((m) => { m.regions = []; })} /> All regions</label>
            <div className="border-t pt-1.5">{choices.map((c) => <label key={c} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-accent"><Checkbox data-region={c} checked={regions.includes(c)} onCheckedChange={(on) => update((m) => { m.regions = on ? [...new Set([...m.regions, c])] : m.regions.filter((x: string) => x !== c); })} /> {(REGIONS as any)[c] || c} <span className="font-mono text-muted-foreground">{c}</span></label>)}</div>
          </PopoverContent>
        </Popover>
        <Button size="sm" variant="ghost" className="h-8" onClick={() => void startNew()}><FilePlus2 /> New</Button>
        <Button size="sm" variant="secondary" className="h-8" data-open-xml onClick={() => void openXml()}><FolderOpen /> Open XML…</Button>
        <Button size="sm" variant="secondary" className="h-8" data-save-xml title={xmlPath || undefined} onClick={() => void saveXml()}><FileText /> {xmlPath ? "Save XML" : "Save XML…"}</Button>
        {xmlPath && <Button size="sm" variant="ghost" className="h-8" onClick={() => void saveXml(true)}>Save as…</Button>}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:flex">
        {/* What the player sees */}
        <div className="flex min-h-0 flex-col rounded-md border max-lg:!w-auto max-lg:!max-w-none lg:w-[41%] lg:shrink-0">
          <div className="flex items-center gap-2 border-b px-2.5 py-1.5 text-[11px]"><span className="flex-1 font-medium">Riivolution menu</span><Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-add-section onClick={() => update((m) => { m.sections.push({ name: "New section", attrs: {}, options: [] }); })}><Plus /> Section</Button></div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2 text-xs">
            {mod.sections.map((s: any, si: number) => (
              <div key={si} className="flex flex-col gap-2 rounded border p-2">
                <div className="flex items-center gap-1.5"><Input aria-label="Section name" value={s.name} onChange={(e) => { const v = e.target.value; update((m) => { m.sections[si].name = v; }); }} className={cn(field, "font-medium")} /><Button size="icon-sm" variant="ghost" title="Remove section" aria-label="Remove section" onClick={() => update((m) => { m.sections.splice(si, 1); })}><Trash2 /></Button></div>
                {s.options.map((o: any, oi: number) => { const opt = (m: any) => m.sections[si].options[oi]; return (
                  <div key={oi} className="flex flex-col gap-1.5 border-l-2 pl-2">
                    <div className="flex items-center gap-1.5">
                      <Input aria-label="Option name" value={o.attrs.name || ""} placeholder="Option name" onChange={(e) => { const v = e.target.value; update((m) => setAttr(opt(m), "name", v)); }} className={field} />
                      <label className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground" title="On when the player has not chosen yet"><Switch aria-label="On from the start" checked={Number(o.attrs.default || 0) > 0} onCheckedChange={(on) => update((m) => setAttr(opt(m), "default", on ? "1" : ""))} /> On</label>
                      <Button size="icon-sm" variant="ghost" title="Remove option" aria-label="Remove option" onClick={() => update((m) => { m.sections[si].options.splice(oi, 1); })}><Trash2 /></Button>
                    </div>
                    {o.choices.map((c: any, ci: number) => (
                      <div key={ci} className="flex flex-wrap items-center gap-1.5 pl-2">
                        <Input aria-label="Choice name" value={c.attrs.name || ""} placeholder="Choice" onChange={(e) => { const v = e.target.value; update((m) => setAttr(opt(m).choices[ci], "name", v)); }} className={cn(field, "w-32")} /><span className="text-[11px] text-muted-foreground">applies</span>
                        {mod.patches.map((p: any, pi: number) => <label key={pi} className="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-[10.5px] hover:bg-accent"><Checkbox aria-label={`Apply patch ${p.attrs.id || pi + 1}`} checked={c.patches.some((r: any) => r.id === p.attrs.id)} onCheckedChange={() => update((m) => { const refs = opt(m).choices[ci].patches, at = refs.findIndex((r: any) => r.id === p.attrs.id); if (at >= 0) refs.splice(at, 1); else refs.push({ id: p.attrs.id, attrs: {}, params: [] }); })} /><span className="font-mono">{p.attrs.id || "(no id)"}</span></label>)}
                        {o.choices.length > 1 && <Button size="icon-sm" variant="ghost" title="Remove choice" aria-label="Remove choice" onClick={() => update((m) => { opt(m).choices.splice(ci, 1); })}><Trash2 /></Button>}
                      </div>
                    ))}
                    <Button size="sm" variant="ghost" className="ml-2 h-6 self-start px-2 text-[11px]" data-add-choice onClick={() => update((m) => { opt(m).choices.push({ attrs: { name: `Choice ${o.choices.length + 1}` }, patches: [] }); })}><Plus /> Choice</Button>
                  </div>
                ); })}
                <Button size="sm" variant="ghost" className="h-6 self-start px-2 text-[11px]" data-add-option onClick={() => update((m) => { m.sections[si].options.push({ attrs: { name: "New option", default: "1" }, choices: [{ attrs: { name: "Enabled" }, patches: [] }] }); })}><Plus /> Option</Button>
              </div>
            ))}
            {!mod.sections.length && <p className="m-0 text-muted-foreground">No section: Riivolution shows nothing to turn on. Add a section and an option.</p>}
          </div>
        </div>

        <Grip id="riivolution" gap={3} min={300} className="max-lg:hidden" />
        {/* The patches and their files */}
        <div className="flex min-h-0 min-w-0 flex-col rounded-md border lg:flex-1">
          <div className="flex flex-wrap items-center gap-1.5 border-b px-2.5 py-1.5 text-[11px]">
            <span className="font-medium">Patch</span>
            <SelectBox aria-label="Patch" className="h-7 w-52" value={String(index)} onChange={(e) => setIndex(Number(e.target.value))}>{mod.patches.length ? mod.patches.map((p: any, i: number) => <option key={i} value={String(i)}>{p.attrs.id || `(patch ${i + 1})`} · {p.items.length}</option>) : <option value="0">No patch</option>}</SelectBox>
            <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-add-patch onClick={() => { const ids = mod.patches.map((p: any) => p.attrs.id); let n = mod.patches.length + 1; while (ids.includes(`patch${n}`)) n++; update((m) => { m.patches.push({ attrs: { id: `patch${n}`, root: `/${slug}` }, items: [] }); }); setIndex(mod.patches.length); }}><Plus /> Patch</Button>
            {patch && <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px] text-destructive" onClick={() => { const id = patch.attrs.id; update((m) => { m.patches.splice(index, 1); for (const s of m.sections) for (const o of s.options) for (const c of o.choices) if (!m.patches.some((p: any) => p.attrs.id === id)) c.patches = c.patches.filter((r: any) => r.id !== id); }); setIndex(0); }}><Trash2 /> Remove patch</Button>}
          </div>
          {patch ? <>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 border-b p-2 text-[11px] text-muted-foreground">
              <span>ID</span><Input aria-label="Patch ID" value={patch.attrs.id || ""} onChange={(e) => { const v = e.target.value; update((m) => renamePatch(m, m.patches[index], v)); }} className={cn(field, "font-mono")} />
              <span title="Folder on the SD card that the paths below start from">Mod folder</span><Input aria-label="Mod folder" value={patch.attrs.root || ""} placeholder="/MyMod" onChange={(e) => { const v = e.target.value; update((m) => setAttr(m.patches[index], "root", v)); }} className={cn(field, "font-mono")} />
            </div>
            <div className="flex flex-wrap gap-1.5 border-b p-2">
              <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="secondary" data-add-edited><Wand2 /> Add edited files <ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onSelect={() => addEdited(false)}>One row for each file</DropdownMenuItem><DropdownMenuItem disabled={!!ed.mod?.xml} onSelect={() => addEdited(true)}>One row for each folder of the disc</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
              <Button size="sm" variant="secondary" data-add-file onClick={() => void addFile()}><FilePlus2 /> Add file…</Button>
              <Button size="sm" variant="secondary" data-add-folder onClick={() => void addFolder()}><FolderPlus /> Add folder…</Button>
              <Button size="sm" variant="ghost" data-add-memory onClick={() => add([{ tag: "memory", attrs: { offset: "0x80000000", value: "00000000" } }])}><Plus /> Memory patch</Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {patch.items.map((item: any, ii: number) => {
                const known = ITEM_TAGS.includes(item.tag), it = (m: any) => m.patches[index].items[ii], place = item.tag === "memory" ? item.attrs.valuefile !== undefined : item.tag === "file" || item.tag === "folder";
                const attr = (key: string, label: string, placeholder = "") => <label className="flex min-w-0 flex-1 basis-32 flex-col gap-0.5 text-[10.5px] text-muted-foreground">{label}<Input data-attr={key} value={item.attrs[key] || ""} placeholder={placeholder} onChange={(e) => { const v = e.target.value; update((m) => { if (key === "valuefile") it(m).attrs[key] = v; else setAttr(it(m), key, v); }); }} className={cn(field, "font-mono")} /></label>;
                return (
                  <div key={ii} data-row={item.tag} className="flex flex-wrap items-end gap-2 border-b p-2">
                    <SelectBox aria-label="Kind" className="h-7 w-24" disabled={!known} value={item.tag} onChange={(e) => { const v = e.target.value; update((m) => { it(m).tag = v; }); }}>{(known ? ITEM_TAGS : [item.tag]).map((t: string) => <option key={t} value={t}>{(ITEM_WORDS as any)[t] || t}</option>)}</SelectBox>
                    {item.tag === "memory" ? <>{attr("offset", "Address", "0x80000000")}{item.attrs.valuefile !== undefined ? attr("valuefile", "File with the value") : attr("value", "New value (hex)")}{attr("original", "Only if it was (hex)")}</>
                      : item.tag === "file" || item.tag === "folder" ? <>{attr("disc", item.tag === "file" ? "Disc file" : "Disc folder", "/ObjectData/…")}{attr("external", "In the mod folder", "ObjectData/…")}{item.tag === "file" && item.attrs.offset !== undefined && attr("offset", "Written at (in the disc file)", "0x0")}</>
                      : item.tag === "savegame" ? <>{attr("external", "Folder of the saves")}{attr("clone", "Copy the save first")}</> : <span className="flex-1 font-mono text-[11px] text-muted-foreground">{Object.entries(item.attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}</span>}
                    {place && <div className="flex min-w-0 flex-[2] basis-52 flex-col gap-0.5 text-[10.5px] text-muted-foreground">On this computer (copied on export)<div className="flex gap-1"><Input aria-label="On this computer" title={item.source || undefined} value={item.source || ""} placeholder="Not set: it is not copied" onChange={(e) => { const v = e.target.value; update((m) => { it(m).source = v; }); }} className={cn(field, "font-mono")} /><Button size="sm" variant="secondary" className="h-7 px-2" aria-label="Choose it" onClick={() => void browse(ii, item.tag)}>…</Button></div></div>}
                    <Button size="icon-sm" variant="ghost" title="Remove" aria-label="Remove this row" onClick={() => update((m) => { m.patches[index].items.splice(ii, 1); })}><Trash2 /></Button>
                  </div>
                );
              })}
              {!patch.items.length && <p className="m-0 p-3 text-xs text-muted-foreground">Nothing yet. Add the files your mod changes, or any file or folder.</p>}
            </div>
          </> : <p className="m-0 p-3 text-xs text-muted-foreground">No patch. Add one to list the files of the mod.</p>}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t pt-2 text-[11px]">
        <div className="min-w-0 flex-1" data-riivolution-state={problems.length}>{problems.length ? <span className="text-destructive" title={problems.join("\n")}>{problems[0]}{problems.length > 1 ? ` (+${problems.length - 1} more)` : ""}</span> : <span className="text-muted-foreground">Ready. Export writes riivolution/{slug}.xml and the files under {mod.patches[0]?.attrs.root || "/"}.</span>}</div>
        <label className="flex items-center gap-1.5 text-muted-foreground" title="A small file that Dolphin lists like a game and that starts the mod"><Switch data-launcher checked={launcher} onCheckedChange={setLauncher} /> Dolphin launcher</label>
        {launcher && <div className="flex min-w-0 items-center gap-1"><Input aria-label="Game for the launcher" value={base} placeholder="The game (ISO, WBFS, main.dol…)" onChange={(e) => setBase(e.target.value)} className="h-7 w-64 font-mono text-[11px]" /><Button size="sm" variant="secondary" className="h-7 px-2" aria-label="Choose the game" onClick={async () => { const f = await api.openFile(GAME_FILTER, `Choose ${gameName()}`); if (f) setBase(slashes(f)); }}>…</Button></div>}
        <Button size="sm" variant="ghost" onClick={() => void leave()}>Close</Button>
        <Button size="sm" disabled={!!busy} data-export-mod onClick={() => void exportMod()}>{busy || <><Package /> Export mod folder…</>}</Button>
      </div>
    </div>
  );
}
