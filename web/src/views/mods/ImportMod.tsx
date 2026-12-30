// Taking in a mod, whoever made it: an archive, a folder or a Riivolution XML. What it is, is found out here.
import * as React from "react";
import { FileArchive, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { api } from "../../../js/api.js";

export const MOD_FILE = /\.(zip|7z|xml)$/i;
/** Files that were dropped or chosen. An XML on its own says nothing: its files are found from where it is on the disk. */
export async function takeIn(f: File) {
  if (/\.xml$/i.test(f.name)) { ed.fail("Choose the XML with the button", "A dropped file does not say where it is, and the files of the mod are looked for beside its XML."); return false; }
  return ed.importMod({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
}
export function ImportMod({ close }: { close: (v?: any) => void }) {
  useEditor(); const [over, setOver] = React.useState(false);
  const file = async () => { const p = await api.openFile([{ name: "Mod", extensions: ["zip", "7z", "xml"] }], "Choose a mod"); if (!p) return; close(true); if (/\.xml$/i.test(p)) await ed.openXml(p); else await ed.importMod({ file: p }); };
  const folder = async () => { const p = await api.pickFolder("Choose the folder of a mod"); if (!p) return; close(true); await ed.openMod(p); };
  const drop = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = [...e.dataTransfer.files].find((x) => MOD_FILE.test(x.name)); if (!f) { ed.fail("This is not a mod", "Drop a .zip or a .7z, or choose a folder."); return; } close(true); void takeIn(f); };
  return <>
    <DialogHeader><DialogTitle>Import a mod</DialogTitle><DialogDescription>One of yours from another computer, or one somebody shared. The editor finds out what it is and opens it.</DialogDescription></DialogHeader>
    <div data-import-drop onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop} className={cn("flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-8 text-center", over && "border-primary bg-accent")}>
      <FileArchive className="size-7 text-muted-foreground" /><span className="text-[13px]">Drop a .zip or .7z here</span>
      <div className="flex flex-wrap justify-center gap-2"><Button size="sm" data-import-file onClick={() => void file()}><FileArchive />Choose a file…</Button><Button size="sm" variant="secondary" data-import-folder onClick={() => void folder()}><FolderOpen />Choose a folder…</Button></div>
    </div>
    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs leading-relaxed text-muted-foreground">
      <dt className="text-foreground">.zip, .7z</dt><dd className="m-0">Unpacked into your folder of mods.</dd>
      <dt className="text-foreground">Folder</dt><dd className="m-0">A mod made here, one for Riivolution, or files laid out like the disc. It stays where it is.</dd>
      <dt className="text-foreground">.xml</dt><dd className="m-0">The XML of a mod for Riivolution. What you change is saved into the files it names.</dd>
    </dl>
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button></DialogFooter>
  </>;
}
