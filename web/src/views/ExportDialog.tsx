// The mod for others: one .zip to share or an SD card to play from, both the way Riivolution wants it (an XML that
// says what to replace, and the files beside it), or the whole project, to go on with it on another computer.
import * as React from "react";
import { FileArchive, FolderOpen, Loader2, MemoryStick, PackageOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { languageName } from "@/app/language-box";
import { isAdded, languagePatch } from "../../js/core/languages.js";
import { Row, sizeText } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { cn } from "@/lib/utils";
import { api } from "../../js/api.js";
import { GAMES, REGIONS } from "../../js/core/game.js";
import { buildModXml } from "../../js/core/riivolution-mod.js";
import { dolPatches } from "../../js/core/import-mod.js";
import { PROGRAM } from "../../js/core/overlay.js";
import { hasEngineCode } from "../../js/core/gle.js";
import { brokenScripts, codeState, freshCode } from "./code/make-code";
import { Way } from "./NewModDialog";

type How = "zip" | "folder" | "project";
const ZIP = [{ name: "Zip archive", extensions: ["zip"] }];
/** What comes with a .zip, for whoever gets it. */
const howToPlay = (name: string, id: string, game: string, region: string | null, author: string) => [`${name}${author ? ` by ${author}` : ""}`, `A mod for ${game}${region ? ` (${region})` : ""}. The game itself is not in here: you need your own.`, "", "On a Wii", `1. Copy the folders "riivolution" and "${id}" to the main folder of an SD card.`, "2. Start Riivolution from the Homebrew Channel, with the disc of the game inside.", `3. Turn on "${name}" and start the game.`, "", "In Dolphin", '1. Unpack everything into a folder. Keep "riivolution" and the folder of the mod side by side.', "2. Right-click the game in the list and choose Start with Riivolution Patches.", `3. Choose riivolution/${id}.xml, turn on "${name}" and press Start.`, ""].join("\r\n");

/** Memory patches of a mod opened from an XML, as they are written there. */
const memoryOf = (overlay: any) => overlay.patches.flatMap((p: any) => p.items).filter((x: any) => x.tag === "memory").map((x: any) => `<memory ${Object.entries(x.attrs).map(([k, v]) => `${k}="${String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`).join(" ")} />`).join("\n");
export function ExportDialog({ close }: { close: (v?: any) => void }) {
  useEditor(); const mod = ed.mod!, xml = !!mod.xml, files = [...ed.game.overlay.files.values()] as any[], [name, setName] = React.useState(mod.info.name), [id, setId] = React.useState(mod.info.id || "MyMod"), [to, setTo] = React.useState<string>(ed.settings.exportFolder || ""), [all, setAll] = React.useState(false), [busy, setBusy] = React.useState(false), [done, setDone] = React.useState<{ how: How; path: string; size?: number } | null>(null), [how, setHow] = React.useState<How>(xml && ed.settings.exportWay === "project" ? "zip" : ed.settings.exportWay || "zip");
  // What was changed in the game itself: the mod was made over it, but others have the original.
  // The program of the game does not go along as a file: what is changed in it becomes lines of the XML.
  const [below, setBelow] = React.useState<any[]>([]), [belowLines, setBelowLines] = React.useState<string[]>([]), [withBelow, setWithBelow] = React.useState(true); React.useEffect(() => { let live = true; if (ed.modName) void ed.changedInGame().then(async (o: any) => { if (!o) return; const p = o.files.has(PROGRAM) && await ed.program(), lines = p ? dolPatches(p.original, p.now) || [] : []; if (live) { setBelow([...o.files.values()].filter((f: any) => f.path !== PROGRAM && !ed.game.overlay.files.has(f.path.toLowerCase()))); setBelowLines(lines); } }); return () => { live = false; }; }, []);
  const extra = withBelow ? below : [], lines = withBelow ? belowLines : [], over = below.length + (belowLines.length ? 1 : 0), also = (own: string) => [own, ...lines.filter((l) => !own.includes(l))].filter(Boolean).join("\n"), good = /^[\w-]+$/.test(id), size = [...files, ...extra].reduce((n, f) => n + (f.size || 0), 0), broken = ed.game.id === "smg2" ? brokenScripts().map((f: any) => f.name) : [], region = (ed.gle && !xml && mod.info.gle?.region) || mod.info.region, saves = !!ed.gle || (xml && ed.game.overlay.mod.patches.some((p: any) => p.items.some((x: any) => x.tag === "savegame"))), lost = !!ed.gle && !hasEngineCode(ed.game, mod.info), code = ed.game.id === "smg2" && codeState() !== "none", added = [...new Set([...files, ...extra].map((f) => /^LocalizeData\/(\w+)\/MessageData\/SystemMessage\.arc$/i.exec(f.path)?.[1]).filter(Boolean))].filter((l) => isAdded(ed.game, l) && languagePatch(region, l)) as string[], one = !!ed.gle || code || lines.length > 0 || (!xml && /<memory/i.test(mod.info.patches || ""));
  // Languages that the console has no setting for: the mod turns them on itself.
  const [spoken, setSpoken] = React.useState<string | null>(null), speak = spoken ?? (added.includes(ed.language!) ? ed.language! : added[0] || "");
  const choose = async () => { const p = await api.pickFolder("Choose the SD card, or any folder", to, true); if (p) setTo(p); };
  const run = async (replace = false) => {
    setBusy(true);
    try {
      if (how === "project") {
        if (ed.game.dirty && !(await ed.save())) return; const file = await api.saveFile(`${id}-project.zip`, ZIP, "Save the project"); if (!file) return;
        const r = await ed.during("Packing the project", () => api.packMod(mod.path, /\.zip$/i.test(file) ? file : `${file}.zip`, true), "The project was not exported"); if (r) { await ed.saveSettings({ exportWay: how }); setDone({ how, path: r.path, size: r.size }); } return;
      }
      if (!replace && ((ed.game.dirty && !(await ed.save())) || !(await freshCode()))) return;
      // Read again: the code may be a new file.
      const files = [...ed.game.overlay.files.values(), ...extra] as any[], tops = [...new Set(files.map((f) => f.path.split("/")[0]))].filter((x) => files.some((f) => f.path.startsWith(`${x}/`))), m = ed.mod!.info, body = { mod: xml ? ed.game.overlay.root : mod.path, to, id, replace, saves, xml: buildModXml({ name, id, game: m.game, regions: all && !one && !added.length ? [] : [region], languages: added.map((l) => ({ name: languageName(l), patch: languagePatch(region, l) })), speak: added.indexOf(speak) + 1, root: `/${id}`, folders: tops, patches: also(xml ? memoryOf(ed.game.overlay) : m.patches || ""), gle: saves ? { patches: xml ? "" : m.gle?.patches || "" } : null, loose: files.map((f) => f.path).filter((p) => !p.includes("/")) } as any), ...(xml || extra.length ? { files: files.map((f) => ({ path: f.path, abs: f.abs })), places: xml ? ed.game.overlay.places : [mod.path] } : {}) };
      if (how === "zip") {
        const file = await api.saveFile(`${id}.zip`, ZIP, "Save the mod"); if (!file) return; const r = await ed.during("Packing the mod", () => api.exportMod({ ...body, to: /\.zip$/i.test(file) ? file : `${file}.zip`, zip: true, replace: true, readme: howToPlay(name, id, GAMES[m.game].name, all && !one && !added.length ? null : (REGIONS as any)[region] || region, m.author) }), "The mod was not exported"); if (!r) return;
        await ed.saveSettings({ exportWay: how }); if (!xml) await ed.updateMod({ name, id }); setDone({ how, path: r.path, size: r.size }); return;
      }
      const r = await api.exportMod(body);
      if (r.exists) { if (await dialogs.confirm({ title: `Replace the folder ${id}?`, description: `${r.exists}\n\nIt is already there. Everything in it is replaced by this mod.`, confirmLabel: "Replace", destructive: true })) await run(true); return; }
      await ed.saveSettings({ exportFolder: to, exportWay: how }); if (!xml) await ed.updateMod({ name, id }); setDone({ how, path: r.path });
    } catch (e) { ed.fail("The mod was not exported", e); } finally { setBusy(false); }
  };
  if (done) return <>
    <DialogHeader><DialogTitle>{done.how === "project" ? "The project is packed" : "The mod is ready"}</DialogTitle><DialogDescription className="[overflow-wrap:anywhere]" data-exported={done.path}>{done.path}{done.size ? ` (${sizeText(done.size)})` : ""}</DialogDescription></DialogHeader>
    {done.how === "project" ? <p className="m-0 text-xs leading-relaxed text-muted-foreground">On the other computer open this editor, choose “Import…” under Mods and give it this file. It holds only what you changed, nothing of the original game.</p> : done.how === "zip" ? <p className="m-0 text-xs leading-relaxed text-muted-foreground">Send this one file to whoever wants to play. A text inside says how to start it on a Wii and in Dolphin. They need their own {GAMES[mod.info.game].name} ({(REGIONS as any)[region] || region}).</p> : <><ul className="m-0 flex list-none flex-col gap-1 rounded-md border p-3 font-mono text-[11.5px]"><li>riivolution/{id}.xml</li><li>{id}/ <span className="font-sans text-muted-foreground">{files.length + extra.length} {files.length + extra.length === 1 ? "file" : "files"}, {sizeText(size)}</span></li></ul>
    <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-xs leading-relaxed text-muted-foreground"><li>Both folders go in the main folder of the SD card.</li><li>On the console open Riivolution with the disc of {GAMES[mod.info.game].name} ({(REGIONS as any)[region] || region}) inside.</li><li>Turn on “{name}” and start the game.</li></ol></>}
    <DialogFooter><Button variant="outline" onClick={() => void api.reveal(done.how === "folder" ? `${done.path}/riivolution/${id}.xml` : done.path)}><FolderOpen />Show the folder</Button><Button onClick={() => close(true)}>Done</Button></DialogFooter>
  </>;
  return <>
    <DialogHeader><DialogTitle>Export {ed.modName}</DialogTitle><DialogDescription>{files.length + extra.length ? `${files.length + extra.length} ${files.length + extra.length === 1 ? "file" : "files"}, ${sizeText(size)}. Only what you changed, nothing of the original game.` : "You did not change any file yet."}</DialogDescription></DialogHeader>
    <div role="radiogroup" aria-label="What it is for" className={cn("grid gap-2", xml ? "grid-cols-2" : "grid-cols-3")}>
      <Way id="zip" icon={FileArchive} title="To share" text="One .zip for players, with a text that says how to start it." on={how === "zip"} onClick={() => setHow("zip")} />
      <Way id="folder" icon={MemoryStick} title="SD card or folder" text="Straight to where Riivolution or Dolphin reads it." on={how === "folder"} onClick={() => setHow("folder")} />
      {!xml && <Way id="project" icon={PackageOpen} title="The project" text="One .zip to go on working on another computer, or together." on={how === "project"} onClick={() => setHow("project")} />}
    </div>
    {how !== "project" && <><div className="flex flex-col gap-1">
      <Row label="Name in Riivolution"><Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name in Riivolution" /></Row>
      <Row label="Folder of the files" text="Letters, digits, - and _. The files go in a folder with this name."><Input value={id} onChange={(e) => setId(e.target.value.replace(/\s+/g, ""))} aria-label="Folder of the files" aria-invalid={!good} /></Row>
      {how === "folder" && <Row label="Put it in" text="The main folder of an SD card, or any folder to copy from later."><div className="flex gap-1.5"><Input readOnly value={to} placeholder="Choose a folder" aria-label="Put it in" /><Button type="button" variant="outline" size="icon" aria-label="Choose a folder" data-export-folder onClick={() => void choose()}><FolderOpen /></Button></div></Row>}
      {added.length > 0 && <Row label="Language" text="Consoles of this region have no setting for the languages you added, so the mod has an option “Language” in the menu of Riivolution. This is how it is set at first."><SelectBox aria-label="Language of the mod" className="w-full" value={speak} onChange={(e) => setSpoken(e.target.value)}>{added.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}<option value="">As the console is set</option></SelectBox></Row>}
      {one ? <p className="mb-0 mt-1 text-xs leading-relaxed text-muted-foreground" data-one-region>Only for discs of {(REGIONS as any)[region] || region}: {ed.gle ? "the code of Galaxy Level Engine" : "the code of the mod"} is different in each region.{ed.gle ? " The mod has its own save files." : ""}</p> : <label className="mt-1 flex cursor-pointer items-start gap-2 text-xs"><Checkbox checked={all} onCheckedChange={(v) => setAll(v === true)} className="mt-0.5" /><span>Show it for discs of other regions too<span className="block text-muted-foreground">Text folders differ between regions: leave this off unless you tried it.</span></span></label>}
    </div>
    {over > 0 && <label className="flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2.5 text-xs" data-below={over}><Checkbox checked={withBelow} onCheckedChange={(v) => setWithBelow(v === true)} className="mt-0.5" /><span className="min-w-0">Put in {over === 1 ? "the file" : `the ${over} files`} you changed in the game itself<span className="block leading-relaxed text-muted-foreground">They are not part of this mod, but here it is played over them. Others have the original game: without them it can look different, or not work.</span><span className="mt-1 block truncate font-mono text-[11px] text-muted-foreground" title={[...below.map((f) => f.path), ...(belowLines.length ? [PROGRAM] : [])].join("\n")}>{[...(belowLines.length ? ["the program of the game"] : []), ...below.map((f) => f.path.split("/").pop())].slice(0, 3).join(", ")}{over > 3 ? ` and ${over - 3} more` : ""}</span></span></label>}
    {xml && <p className="m-0 text-xs leading-relaxed text-muted-foreground">This mod already is in Riivolution's form and is saved in its own place. This makes a separate copy with one option that turns everything on.</p>}
    {xml && /valuefile=/i.test(memoryOf(ed.game.overlay)) && <p className="m-0 text-xs leading-relaxed text-amber-200">Its XML also loads code from files outside the disc (valuefile). Those are not copied: use the mod's own folder instead.</p>}</>}
    {lost && <p className="m-0 text-xs leading-relaxed text-amber-200">The mod has the tables of Galaxy Level Engine but not its code: the game would not start. <button type="button" className="cursor-pointer underline" onClick={() => { close(); ed.setWorkspace("gle"); }}>Open its window</button></p>}
    {broken.length > 0 && <p className="m-0 text-xs leading-relaxed text-amber-200">{broken.join(", ")} {broken.length === 1 ? "has" : "have"} mistakes: what comes from {broken.length === 1 ? "that script" : "those scripts"} will not be in the game. <button type="button" className="cursor-pointer underline" onClick={() => { close(); ed.codeTab = "scripts"; ed.setWorkspace("syati"); }}>Open the scripts</button></p>}
    <DialogFooter className="sm:items-center">{how !== "project" && <button type="button" className="mr-auto cursor-pointer text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground" title="Several options, each with its own files" onClick={() => { close(); void dialogs.open("riivolution"); }}>More options in the Riivolution menu…</button>}<Button variant="outline" onClick={() => close()}>Cancel</Button><Button disabled={busy || (how === "project" ? false : (!files.length && !extra.length && !lines.length && !mod.info.patches && !ed.game.dirty) || !good || !name.trim() || (how === "folder" && !to))} data-export-run onClick={() => void run()}>{busy && <Loader2 className="animate-spin" />}{how === "folder" ? "Export" : "Save the .zip…"}</Button></DialogFooter>
  </>;
}
