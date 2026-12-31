// Opening scripts and modules in VS Code or another program, and taking over what is changed there.
import * as React from "react";
import { ChevronDown, FolderOpen, SquareArrowOutUpRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ed, useEditor } from "@/app/editor";
import { Hint } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { api } from "../../../js/api.js";

interface Ide { id: string; name: string; path: string }
let found: Ide[] | null = null;
function useIdes(): Ide[] { const [list, set] = React.useState(found), own = ed.settings.ide?.path; React.useEffect(() => { let off = false; void api.ides().then((l: Ide[]) => { found = l; if (!off) set(l); }).catch(() => { found = []; }); return () => { off = true; }; }, [own]); return list || []; }

/** folder: what the program opens (a function when before() makes it); file: the one it shows, inside that folder. before: puts the files on the disk. */
export function IdeButton({ folder, file, line, before }: { folder: string | (() => string); file: string; line?: () => number; before?: () => Promise<void> }) {
  useEditor(); const ides = useIdes(), now = ides.find((x) => x.id === ed.settings.ide?.id) || ides[0], where = () => (typeof folder === "string" ? folder : folder());
  const open = async (id: string) => { const at = line?.() || 1; try { await before?.(); const r = await api.openIde({ id, folder: where(), file: `${where()}/${file}`, line: at }); toast(`Opening in ${r.name}`, { description: "What you save there shows up here by itself." }); } catch (e) { ed.fail("The program did not open", e); } };
  const use = async (x: Ide) => { await ed.saveSettings({ ide: { ...ed.settings.ide, id: x.id } }); await open(x.id); };
  const other = async () => { const path = await api.openFile([{ name: "Program", extensions: ["exe"] }], "Choose your code editor"); if (!path) return; await ed.saveSettings({ ide: { id: "own", path } }); const list: Ide[] = await api.ides(), x = list.find((y) => y.path.toLowerCase() === path.toLowerCase()); found = list; if (x) await use(x); };
  return <span className="flex items-center">
    {now && <Hint title={`Open in ${now.name}`} text="Edit there if you like it better: the 3D try-out, the checks and the build stay here and follow each time you save."><Button size="sm" variant="ghost" className="h-7 rounded-r-none pr-1.5 text-xs" data-open-ide={now.id} onClick={() => void open(now.id)}><SquareArrowOutUpRight />Open in {now.name}</Button></Hint>}
    <DropdownMenu><DropdownMenuTrigger asChild>{now ? <Button size="icon" variant="ghost" className="h-7 w-5 rounded-l-none" aria-label="Open in another program" data-ides><ChevronDown className="!size-3" /></Button> : <Button size="sm" variant="ghost" className="h-7 text-xs" data-ides><SquareArrowOutUpRight />Open in…<ChevronDown className="!size-3 opacity-60" /></Button>}</DropdownMenuTrigger><DropdownMenuContent align="end">
      {ides.map((x) => <DropdownMenuItem key={x.id} data-ide={x.id} onSelect={() => void use(x)}><SquareArrowOutUpRight />{x.name}</DropdownMenuItem>)}{ides.length > 0 && <DropdownMenuSeparator />}
      <DropdownMenuItem onSelect={() => void other()}>Another program…</DropdownMenuItem><DropdownMenuItem onSelect={async () => { try { await before?.(); await api.reveal(`${where()}/${file}`); } catch (e) { ed.fail("The folder did not open", e); } }}><FolderOpen />Show in the folder</DropdownMenuItem>
    </DropdownMenuContent></DropdownMenu>
  </span>;
}

/** While the section is open, scripts changed on the disk by another program are read again. */
export function useOutsideChanges() {
  React.useEffect(() => {
    let busy = false, off = false;
    const look = async () => {
      const s = ed.game?.scripts; if (busy || off || !s?.times || document.hidden) return; busy = true;
      try {
        const { changed, both } = await s.catchUp(); if (off) return; if (changed.length) toast(`${changed.join(", ")} read again`, { description: "Changed by another program.", duration: 1800 });
        for (const b of both) if (await dialogs.confirm({ title: `${b.name} was changed in two places`, description: "Another program saved this script while it had changes here that were not saved yet. Which one do you want to keep? You can undo the choice.", confirmLabel: "The one from the disk", cancelLabel: "The one here" })) s.take(b.file, b.text);
      } catch (e) { console.warn("Scripts on the disk", e); } finally { busy = false; }
    };
    const t = window.setInterval(look, 1500); window.addEventListener("focus", look); void look(); return () => { off = true; window.clearInterval(t); window.removeEventListener("focus", look); };
  }, [ed.game]);
}
