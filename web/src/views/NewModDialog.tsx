// A new mod: what is being made (changes to the game, or a new game with galaxies of one's own), its name,
// and for a new game what it begins with. Everything else has a good answer already, under "More".
import * as React from "react";
import { ChevronDown, ChevronRight, FolderOpen, Orbit, Package, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Row } from "@/app/common";
import { ed, useEditor, type GameId } from "@/app/editor";
import { startGame } from "@/app/new-game";
import { cn } from "@/lib/utils";
import { api } from "../../js/api.js";
import { GAMES } from "../../js/core/game.js";

type Kind = "changes" | "game";
/** One of a few ways to do something, with a line about each. */
export function Way({ icon: Icon, title, text, on, id, onClick }: { icon: LucideIcon; title: string; text: string; on: boolean; id: string; onClick: () => void }) {
  return <button type="button" role="radio" aria-checked={on} data-way-of={id} onClick={onClick} className={cn("flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-left hover:bg-accent", on && "border-primary/60 bg-accent")}><span className="flex items-center gap-2 text-[13px] font-semibold"><Icon className="size-4 shrink-0" />{title}</span><span className="text-[11.5px] leading-snug text-muted-foreground">{text}</span></button>;
}
/** kind: what is chosen at first. from: loose files the mod is made of; then only the answers are returned. why: what the mod is needed for. */
export function NewModDialog({ close, game: wanted, from, why, kind: first = "changes" }: { close: (v?: any) => void; game?: GameId; why?: string; kind?: Kind; from?: { title: string; path: string; whole?: boolean; packed?: boolean } }) {
  useEditor(); const own = !from && !!ed.game && !ed.modName, n = own ? ed.game.modFiles.size + (ed.game.scripts?.list.length || 0) + (ed.game.dirty ? 1 : 0) : 0, [bring, setBring] = React.useState(true), game = (wanted || ed.gameId || "smg2") as GameId;
  const asks = !from && !why && game === "smg2", [kind, setKind] = React.useState<Kind>(asks ? first : "changes"), [begins, setBegins] = React.useState<"both" | "one" | "none">("both"), [names, setNames] = React.useState({ hub: "Hub", first: "First galaxy" }), [more, setMore] = React.useState(false), whole = kind === "game";
  const [v, set] = React.useState({ name: from ? from.title : "", author: ed.settings.author || "", description: "", parent: ed.modsFolder.replaceAll("/", "\\") }), [error, setError] = React.useState("");
  const folderName = v.name.trim().replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, " ").replace(/[. ]+$/, ""), folder = v.parent && folderName ? `${v.parent.replace(/[\\/]+$/, "")}\\${folderName}` : "";
  const choose = async () => { const p = await api.pickFolder("Where should the mod's folder be made?", v.parent, true); if (p) set((s) => ({ ...s, parent: p })); };
  const create = async () => {
    try {
      await ed.saveSettings({ author: from ? ed.settings.author : v.author, modsFolder: v.parent }); if (await api.exists(folder)) throw new Error("There is already a folder with this name: give the mod another one."); if (from) { close({ ...v, game, name: v.name.trim(), folder }); return; }
      if (whole && !(await ed.mayLeave())) return; await ed.createMod({ ...v, game, name: v.name.trim(), folder, bring: !whole && bring && n > 0, fresh: whole }); close(true);
      if (whole) await startGame({ hub: begins === "both" ? names.hub : "", first: begins === "none" ? "" : names.first });
    } catch (e: any) { setError(e.message); }
  };
  const field = (k: "hub" | "first", label: string) => <Row label={label}><Input value={names[k]} onChange={(e) => setNames({ ...names, [k]: e.target.value })} aria-label={label} /></Row>;
  return (
    <form className="flex flex-col gap-4" data-new-mod-form={kind} onSubmit={(e) => { e.preventDefault(); if (folder) void create(); }}>
      <DialogHeader><DialogTitle>{from ? "Make a mod of these files" : why ? "This needs a mod" : "New mod"}</DialogTitle><DialogDescription>{from ? `${from.whole ? "This is a whole disc." : "These are loose files, laid out like the disc."} What differs from the game is copied into a new mod, together with the changes to the code.${from.packed ? "" : " The folder itself stays as it is."}` : why ? `${why} What you save while the mod is open goes into its folder.` : `A folder of its own for your work: the game itself stays as it is.${asks ? " What do you want to make?" : ""}`}</DialogDescription></DialogHeader>
      {asks && <div role="radiogroup" aria-label="What to make" className="grid grid-cols-2 gap-2"><Way id="changes" icon={Package} title="Changes to the game" text="Its galaxies, models, music or text, the way you like them. Everything else stays." on={!whole} onClick={() => setKind("changes")} /><Way id="game" icon={Orbit} title="A new game" text="Only your galaxies, with a hub that leads to them and your own star list. Uses Galaxy Level Engine." on={whole} onClick={() => setKind("game")} /></div>}
      <div className="flex flex-col gap-1">
        <Row label="Name"><Input autoFocus onFocus={(e) => e.target.select()} value={v.name} onChange={(e) => { set({ ...v, name: e.target.value }); setError(""); }} placeholder={whole ? "My galaxy game" : "My galaxy hack"} aria-label="Name" /></Row>
        {whole && <><Row label="It begins with"><SelectBox className="w-full" aria-label="It begins with" value={begins} onChange={(e) => setBegins(e.target.value as any)}><option value="both">A hub and a first galaxy, joined</option><option value="one">One galaxy</option><option value="none">Nothing: I make the galaxies</option></SelectBox></Row>{begins === "both" && field("hub", "Name of the hub")}{begins !== "none" && field("first", "Name of the first galaxy")}</>}
        <button type="button" aria-expanded={more} data-more onClick={() => setMore(!more)} className="flex h-7 cursor-pointer items-center gap-1 self-start rounded text-xs text-muted-foreground hover:text-foreground">{more ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}Author, description and folder</button>
        {more && <>
          <Row label="Author"><Input value={v.author} onChange={(e) => set({ ...v, author: e.target.value })} aria-label="Author" /></Row>
          <Row label="Description"><Input value={v.description} onChange={(e) => set({ ...v, description: e.target.value })} aria-label="Description" /></Row>
          <Row label="Made inside" text="A folder with the mod's name is made here."><div className="flex gap-1.5"><Input readOnly value={v.parent} placeholder="Choose a folder" aria-label="Made inside" /><Button type="button" variant="outline" size="icon" aria-label="Choose a folder" onClick={() => void choose()}><FolderOpen /></Button></div></Row></>}
      </div>
      {n > 0 && !whole && <label className="flex cursor-pointer items-start gap-2 text-xs"><Checkbox checked={bring} onCheckedChange={(x) => setBring(x === true)} className="mt-0.5" data-bring /><span>Put in what I changed until now<span className="block text-muted-foreground">{ed.direct ? "The game keeps these changes too. Off: the mod starts empty, and others would not get them with it." : "Off: the mod starts from the original game."}</span></span></label>}
      {whole && <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">The galaxies and world maps of {GAMES[game].name} are not in it, but you can take over any of them later. The engine is made by SuperHackio; it is downloaded once (3 MB).</p>}
      {error && <p className="m-0 text-xs text-destructive">{error}</p>}
      <DialogFooter><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!folder || !ed.base || (whole && ((begins === "both" && !names.hub.trim()) || (begins !== "none" && !names.first.trim())))} data-create-mod title={folder}>{from ? "Make the mod" : whole ? "Make the game" : "Make the mod"}</Button></DialogFooter>
    </form>
  );
}
