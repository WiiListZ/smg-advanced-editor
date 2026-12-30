// Asked when a galaxy opens and the mod or the game's folder does not hold the models of all its
// objects: another ObjectData folder can lend them, only to be seen.
import * as React from "react";
import { FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ed, useEditor } from "@/app/editor";

const SHOWN = 12;
export function MissingModels({ missing, all, close }: { missing: string[]; all: number; close: (v?: any) => void }) {
  useEditor(); const none = !ed.game.root, where = ed.modName ? (none ? "this mod" : "this mod or the game's folder") : "the game's folder";
  const choose = async () => {
    const n = await ed.setObjectData(); if (!n) return; const left = (await ed.missingModels()).missing; close(true);
    if (left.length) toast(`${n.toLocaleString("en")} models found`, { description: `Still without one: ${left.slice(0, 5).map((x) => ed.objectTitle(x)).join(", ")}${left.length > 5 ? ` and ${left.length - 5} more` : ""}.` });
    else toast.success("Every object of this galaxy has its model");
  };
  return <>
    <DialogHeader><DialogTitle>Some models are missing</DialogTitle><DialogDescription>{missing.length} of the {all} kinds of objects in this galaxy have a model that is not in {where}. They are shown as boxes.</DialogDescription></DialogHeader>
    <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-0.5 rounded-lg border bg-muted/20 px-3 py-2.5 text-xs">{missing.slice(0, SHOWN).map((n) => <li key={n} className="truncate" title={n}>{ed.objectTitle(n)}</li>)}{missing.length > SHOWN && <li className="text-muted-foreground">and {missing.length - SHOWN} more</li>}</ul>
    <p className="m-0 text-xs leading-relaxed text-muted-foreground">Choose an ObjectData folder that has all the objects of {ed.game.info.name}, and the missing models are read from it. It is only read: nothing of it goes into the mod. It can be changed in Settings.</p>
    <DialogFooter className="items-center"><label className="mr-auto flex items-center gap-2 text-xs text-muted-foreground"><Switch aria-label="Ask when models are missing" checked={ed.settings.askObjectData !== false} onCheckedChange={(on) => void ed.saveSettings({ askObjectData: on })} />Ask when models are missing</label><Button variant="outline" onClick={() => close(null)}>Not now</Button><Button data-choose-models onClick={() => void choose()}><FolderOpen />Choose the folder…</Button></DialogFooter>
  </>;
}
