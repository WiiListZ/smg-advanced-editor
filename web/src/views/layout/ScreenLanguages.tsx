// What was changed in a screen for one language goes into the others: a list of it, to choose from.
import * as React from "react";
import { Languages } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Hint } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { languageName } from "@/app/language-box";
import { needMod } from "@/app/media";
import { spread } from "../../../js/editor/layout-languages.js";

type Item = { id: string; name: string; what: string[]; text: boolean; languages: string[] };
const named = (list: string[]) => { const n = list.map(languageName); return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n.at(-1)}` : n[0] || ""; };

export function ScreenLanguages({ close, items, from }: { close: (v?: any) => void; items: Item[]; from: string }) {
  const [on, setOn] = React.useState(() => new Set(items.filter((i) => !i.text).map((i) => i.id))), flip = (id: string, v: boolean) => setOn((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; }), to = ed.languages.filter((l) => items.some((i) => on.has(i.id) && i.languages.includes(l)));
  return <form className="flex min-h-0 flex-col gap-4" data-screen-languages={items.length} onSubmit={(e) => { e.preventDefault(); if (on.size) close([...on]); }}>
    <DialogHeader><DialogTitle>Use in every language</DialogTitle><DialogDescription>Changed in {languageName(from)}, and not yet the same in the other languages. Words are not ticked: they usually differ.</DialogDescription></DialogHeader>
    <div className="max-h-[50vh] overflow-y-auto rounded border">{items.map((i) => <label key={i.id} data-spread={i.id} className="flex cursor-pointer items-center gap-2.5 border-b px-2.5 py-1.5 text-xs last:border-0 hover:bg-accent/60"><Checkbox checked={on.has(i.id)} onCheckedChange={(v) => flip(i.id, v === true)} aria-label={`${i.name}, ${i.what.join(", ")}`} /><span className="min-w-0 flex-1"><span className="block truncate font-mono text-[11.5px]">{i.name}</span><span className="block truncate text-[11px] text-muted-foreground">{i.what.join(", ")}</span></span><span className="max-w-[45%] shrink-0 text-right text-[11px] text-muted-foreground">{named(i.languages)}</span></label>)}</div>
    <DialogFooter className="items-center"><span className="mr-auto min-w-0 text-xs text-muted-foreground">{to.length ? `Goes to ${named(to)}` : ""}</span><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!on.size} data-spread-now>Use in every language</Button></DialogFooter>
  </form>;
}
/** The button over a screen. */
export function EveryLanguage({ doc }: { doc: any }) {
  const [busy, setBusy] = React.useState(false); if (ed.languages.length < 2 || !ed.language) return null;
  const go = async () => {
    if (!needMod()) return; setBusy(true);
    try {
      const r = await spread(ed.game, doc, ed.languages, ed.language); if (!r.items.length) { toast("Every language has this already", { description: "Nothing is left that was changed for one language only." }); return; }
      const ids = (await dialogs.open("screenLanguages", { items: r.items, from: ed.language })) as string[] | undefined; if (!ids?.length) return; const list = r.apply(ids); if (!list.length) return;
      ed.edit("Use in every language", list.map((x: any) => x.doc), () => { for (const { doc: d, files } of list) for (const [p, data] of files) d.setFile(p, data); }); toast.success(`Now also in ${named(ed.languages.filter((l) => r.items.some((i: Item) => ids.includes(i.id) && i.languages.includes(l))))}`);
    } catch (e) { ed.fail("The other languages were not changed", e); } finally { setBusy(false); }
  };
  return <Hint title="Use in every language" text="Some parts of a screen, and some whole screens, are there once for each language. This takes what you changed for the one that is shown into the others."><Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" data-every-language disabled={busy} onClick={() => void go()}><Languages />Every language…</Button></Hint>;
}
