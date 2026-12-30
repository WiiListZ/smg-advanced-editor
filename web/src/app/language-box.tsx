// The languages of the game text. The list is what the disc has, which depends on its region, and those that were added.
import { SelectBox } from "@/components/ui/select-box";
import { ed } from "./editor";
import { dialogs } from "./dialogs-store";
import { isAdded, missingLanguages } from "../../js/core/languages.js";

/** "UsEnglish" → "English"; with the region when two of them have the same name. */
export const languageName = (l: string) => { const name = l.slice(2).replace(/^(Simp|Trad)Chinese$/, (_, k) => `Chinese (${k === "Simp" ? "simplified" : "traditional"})`); return ed.languages.filter((x) => x.slice(2) === l.slice(2)).length > 1 ? `${name} (${l.slice(0, 2)})` : name; };
export const VERSIONS: Record<string, string> = { E: "American", P: "European", J: "Japanese", K: "Korean", W: "Taiwanese" };
export const canAddLanguage = () => missingLanguages(ed.game, ed.languages).length > 0;
/** Why there are these languages and no others. */
export function languageNote() {
  const root = ed.game?.root, name = VERSIONS[ed.game?.region], added = ed.languages.filter((l) => isAdded(ed.game, l)).map(languageName); if (!root) return "These are the languages in the files of this mod.";
  return added.length ? `${added.join(" and ")} ${added.length === 1 ? "was" : "were"} added. The others are on the disc${name ? ` of the ${name} version` : ""}.` : `${name ? `Your game is the ${name} version: these` : "These"} are all the languages on its disc.`;
}
const ADD = "+add";
export function LanguageBox({ value, onChange, className, "aria-label": label = "Language" }: { value: string; onChange: (l: string) => void; className?: string; "aria-label"?: string }) {
  return <SelectBox value={value} onChange={(e) => (e.target.value === ADD ? void dialogs.open("addLanguage") : onChange(e.target.value))} className={className} aria-label={label} note={languageNote()}>{ed.languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}{canAddLanguage() && <option value={ADD}>Add a language…</option>}</SelectBox>;
}
