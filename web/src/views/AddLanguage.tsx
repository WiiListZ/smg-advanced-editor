// A language that the disc does not have: which one, and where its words come from.
import * as React from "react";
import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Row } from "@/app/common";
import { ed, useEditor } from "@/app/editor";
import { languageName, VERSIONS } from "@/app/language-box";
import { addLanguage, isAdded, sourceOf } from "@/app/languages";
import { api, disk } from "../../js/api.js";
import { languagePatch, languagesIn, missingLanguages } from "../../js/core/languages.js";

const COPY = "copy", OWN: Record<string, string> = { en: "English", de: "German", fr: "French", es: "Spanish", it: "Italian", nl: "Dutch" };
export function AddLanguage({ close }: { close: (v?: any) => void }) {
  useEditor(); const game = ed.game, version = VERSIONS[game.region] || "original", disc = ed.languages.filter((l) => !isAdded(l)), latin = missingLanguages(game, ed.languages) as string[], mine = OWN[navigator.language.slice(0, 2)];
  const [lang, setLang] = React.useState(latin.find((l) => l.slice(2) === mine) || latin.find((l) => /Italian$/.test(l)) || latin[0]), [words, setWords] = React.useState(sourceOf(null) || disc[0]), [dir, setDir] = React.useState(""), [found, setFound] = React.useState<Map<string, string> | null>(null), [busy, setBusy] = React.useState(false);
  const copy = words === COPY, name = languageName(lang), from = copy ? sourceOf(null) || disc[0] : words, there = found ? [...found.keys()] : [];
  // Those written with other letters need the fonts of a copy that has them.
  const list = copy && found ? (missingLanguages(game, ed.languages, true) as string[]).filter((l) => latin.includes(l) || found.has(l)) : latin;
  const choose = async () => {
    const p = await api.pickFolder("Choose the folder of the other copy, or of the mod", dir); if (!p) return; setBusy(true); setDir(p);
    try { const f = (await languagesIn(disk, p)) as Map<string, string>; setFound(f); const can = (missingLanguages(game, ed.languages, true) as string[]).filter((l) => f.has(l)); if (can.length && !can.includes(lang)) setLang(can[0]); } catch (e) { ed.fail("The folder could not be read", e); } finally { setBusy(false); }
  };
  const problem = !copy ? null : busy ? "Looking for languages…" : !dir ? "Choose the folder." : !there.length ? "There are no texts of Galaxy 2 in this folder." : !found!.has(lang) ? `${name} is not in this folder: it has ${there.map(languageName).join(", ")}.` : null;
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (problem) return; close(true); void addLanguage({ lang, from, other: copy ? found!.get(lang)! : null }); }}>
      <DialogHeader><DialogTitle>Add a language</DialogTitle><DialogDescription>Super Mario Galaxy 2 knows more languages than the disc of the {version} version has. It shows them as soon as their texts are there.</DialogDescription></DialogHeader>
      <div className="flex flex-col gap-1">
        <Row label="Language"><SelectBox aria-label="Language to add" className="w-full" value={lang} onChange={(e) => setLang(e.target.value)}>{list.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}</SelectBox></Row>
        <Row label="Words" text="Begin with the words of a language you have and translate them, or take them from a copy of the game that already speaks it."><SelectBox aria-label="Words" className="w-full" value={words} onChange={(e) => { setWords(e.target.value); if (e.target.value !== COPY && !latin.includes(lang)) setLang(latin[0]); }}>{disc.map((l) => <option key={l} value={l}>{`${languageName(l)}, to translate`}</option>)}<option value={COPY}>From another copy of the game, or a mod</option></SelectBox></Row>
        {copy && <Row label="Its folder"><div className="flex gap-1.5"><Input readOnly value={dir} title={dir} placeholder="Choose a folder" aria-label="Its folder" className="h-8 text-xs" /><Button type="button" variant="outline" size="icon" className="size-8 shrink-0" aria-label="Choose the folder" data-language-folder onClick={() => void choose()}><FolderOpen /></Button></div></Row>}
      </div>
      <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
        <p className="m-0">{copy ? "What you changed in the texts stays, and so do texts that the other copy does not have. Only its texts, letters and the pictures of its HOME menu are read." : `Every text begins in ${languageName(from)}. In Dialogue you see which ones are left and write over them, or take them all to a spreadsheet and back. Accented letters missing in the big titles are added.`}</p>
        <p className="m-0">{languagePatch(game.region, lang) ? `${version} consoles have no ${name} in their settings. Played from here (F5) the game speaks it anyway, and a mod you export gets the option “Language” in the menu of Riivolution.` : `The game speaks ${name} when the console is set to it.${game.region === "P" ? "" : " This was only tried with the American version."}`}</p>
      </div>
      <DialogFooter className="items-center"><span className="mr-auto text-xs text-muted-foreground" data-language-problem={problem || ""}>{problem}</span><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!!problem} data-add-language>Add {name}</Button></DialogFooter>
    </form>
  );
}
