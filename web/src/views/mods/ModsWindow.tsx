// All the mods of the person: which one is worked on, new ones, and those that come from others.
import * as React from "react";
import { FolderOpen, Import, PackagePlus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ed, useEditor } from "@/app/editor";
import { importMod, newMod, otherGame, useMods } from "@/app/mods";
import { api } from "../../../js/api.js";
import { GAMES } from "../../../js/core/game.js";
import { ModList } from "./ModList";

export function ModsWindow({ close }: { close: (v?: any) => void }) {
  useEditor(); const { list, rest } = useMods(), [others, setOthers] = React.useState(false), folder = ed.modsFolder.replaceAll("/", "\\"), after = () => close(true);
  const place = async () => { const p = await api.pickFolder("Where should new mods be made?", folder, true); if (p) await ed.saveSettings({ modsFolder: p }); };
  return <>
    <DialogHeader><DialogTitle>Your mods</DialogTitle><DialogDescription>Choose what to work on. A mod has a folder of its own: the game itself stays as it is while you work on one.</DialogDescription></DialogHeader>
    <div className="flex flex-wrap gap-2"><Button size="sm" data-new-mod disabled={!ed.base} onClick={() => { close(); void newMod(); }}><PackagePlus />New mod…</Button><Button size="sm" variant="secondary" data-import-mod onClick={() => { close(); importMod(); }}><Import />Import…</Button></div>
    <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1"><ModList others={others} after={after} />
      {!list.length && <p className="m-0 mt-2 flex items-center justify-center gap-2 rounded-md border border-dashed px-4 py-8 text-xs text-muted-foreground"><Search className="size-3.5" />No mod of {ed.gameId ? GAMES[ed.gameId].name : "the game"} yet.</p>}
      {rest.length > 0 && <button type="button" data-other-mods onClick={() => setOthers(!others)} className="mt-2 cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground">{others ? "Hide" : "Show"} {rest.length} for {GAMES[otherGame(rest)!]?.name}</button>}</div>
    <div className="flex items-center gap-2 border-t pt-3 text-[11px] text-muted-foreground"><span className="min-w-0 flex-1 truncate" title={folder}>New and imported mods go in {folder || "a folder you choose"}</span><Button size="sm" variant="ghost" className="h-7 text-xs" data-mods-folder onClick={() => void place()}><FolderOpen />Another folder…</Button></div>
  </>;
}
