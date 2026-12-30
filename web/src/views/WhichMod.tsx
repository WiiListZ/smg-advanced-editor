// A folder can hold several mods, or the same one for more than one region: the person says which to open.
import * as React from "react";
import { FileCode2, FolderClosed, PackageOpen, type LucideIcon } from "lucide-react";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEditor } from "@/app/editor";
import { REGIONS } from "../../js/core/game.js";

export interface FoundMod { /** Unpacked from an archive just now. */ packed?: boolean; kind: "project" | "xml" | "files"; path: string; title: string; game: any; regions: string[]; engine: number; files: number | null; named?: boolean; whole?: boolean; disc?: any; ini?: Record<string, string> | null; sys?: string | null; fits: boolean }
const KIND: Record<FoundMod["kind"], [LucideIcon, string]> = { project: [PackageOpen, "Mod of this editor"], xml: [FileCode2, "Riivolution XML"], files: [FolderClosed, "Loose files"] };
export function WhichMod({ list, from, close }: { list: FoundMod[]; from: string; close: (v?: any) => void }) {
  useEditor(); const none = !list.some((m) => m.fits), short = (p: string) => (p.toLowerCase().startsWith(`${from.toLowerCase()}/`) ? p.slice(from.length + 1) : p);
  const regions = (m: FoundMod) => m.regions.map((r) => (REGIONS as any)[r] || r).join(", ");
  return <>
    <DialogHeader><DialogTitle>Which mod?</DialogTitle><DialogDescription>{none ? "None of the mods in this folder is made for the region of the game set here. One can be opened all the same, but some of its files may not match." : "There is more than one thing to open in this folder."}</DialogDescription></DialogHeader>
    <div className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto" data-which-mod={list.length}>{list.map((m) => { const [I, kind] = KIND[m.kind]; return (
      <button key={m.path} type="button" data-found={m.kind} onClick={() => close(m)} className="flex cursor-pointer items-start gap-3 rounded-md border bg-card px-3 py-2 text-left hover:border-foreground/30 hover:bg-accent"><I className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{m.title}</span><span className="block truncate text-[11px] text-muted-foreground">{[m.kind === "files" && m.whole ? "A whole disc" : kind, m.files && `${m.files} files`, m.engine && `Galaxy Level Engine ${m.engine}`, regions(m)].filter(Boolean).join(" · ")}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground" title={m.path}>{short(m.path)}</span></span></button>); })}</div>
  </>;
}
