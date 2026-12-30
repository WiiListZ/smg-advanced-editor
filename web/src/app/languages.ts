// Adding a language to Galaxy 2 and taking it away, and its texts in a spreadsheet.
import { toast } from "sonner";
import * as core from "../../js/core/languages.js";
import { lettersForTitles } from "../../js/core/big-letters.js";
import { api, disk } from "../../js/api.js";
import { ed } from "./editor";
import { dialogs } from "./dialogs-store";
import { languageName } from "./language-box";

export const isAdded = (l: string | null) => core.isAdded(ed.game, l) as boolean;
/** The language that an added one is translated from. */
export const sourceOf = (l: string | null) => core.sourceLanguage(ed.game, ed.languages, l) as string | null;
/** Added here: its files are among the changes, so it can be taken away again. */
export const canRemove = (l: string | null) => !!l && isAdded(l) && !!ed.game?.modFiles.has(`localizedata/${l.toLowerCase()}/messagedata/systemmessage.arc`);

export async function addLanguage(v: { lang: string; from: string; other: string | null }) {
  if (!(await ed.ensureMod()) || (ed.game.dirty && !(await ed.save()))) return false; const game = ed.game, name = languageName(v.lang);
  const r = await ed.during<{ files: string[]; missing: number }>(`Adding ${name}`, async (step) => { const r = await core.addLanguage(game, { ...v, step } as any); await ed.reread(); await lettersForTitles(game, v.lang); return r; }); if (!r) return false;
  if (game.dirty && !(await ed.save())) return false; await ed.setLanguage(v.lang); ed.told(r.files); ed.notify();
  toast.success(`${name} is in ${ed.modName || "the game"}`, { description: r.missing ? `${r.missing.toLocaleString("en")} texts are still in ${languageName(v.from)}. In Dialogue you can write over them, or take them to a spreadsheet and back.` : "All its texts are there.", action: { label: "Dialogue", onClick: () => ed.setWorkspace("text") }, duration: 12000 }); return true;
}
export async function removeLanguage(l: string) {
  const name = languageName(l); if (!(await dialogs.confirm({ title: `Remove ${name}?`, description: "Its folder is deleted, with everything that was translated. This cannot be undone: save its texts as a table first if you may need them again.", confirmLabel: "Remove", destructive: true }))) return;
  if (ed.game.dirty && !(await ed.save())) return; const files = await ed.during<string[]>(`Removing ${name}`, async () => { const f = await core.removeLanguage(ed.game, l); await ed.reread(true); return f; }); if (files) { ed.told(files); toast.success(`${name} is removed`); }
}

const CSV = [{ name: "CSV table", extensions: ["csv"] }];
/** Excel splits a CSV at the sign that the language of Windows uses for lists: a semicolon where the comma is for decimals. */
const separator = () => ((1.5).toLocaleString().includes(",") ? ";" : ",");
export async function saveTexts() {
  const l = ed.language!, from = l === sourceOf(null) ? null : sourceOf(l), to = await api.saveFile(`${languageName(l)}.csv`, CSV, "Save the texts as a table"); if (!to) return;
  const ok = await ed.during("Collecting the texts", async () => { await disk.write(to, new TextEncoder().encode(await core.textsToCSV(ed.game, l, from, [from ? languageName(from) : "", languageName(l)], separator()))); return true; });
  if (ok) toast.success("The texts are saved", { description: `Change the column ${languageName(l)} and leave the others as they are. Words in [brackets] are colours, pictures and pauses.`, action: { label: "Show the file", onClick: () => void api.reveal(to) }, duration: 10000 });
}
export async function readTexts(path?: string) {
  const l = ed.language!, name = languageName(l), from = path || (await api.openFile(CSV, `Choose the table with the ${name} texts`)); if (!from) return;
  const r = await ed.during<{ changed: number; unknown: string[]; strange: string[] }>("Reading the texts", async () => {
    const data = await disk.read(from); if (!data) throw new Error("The file cannot be read"); let text = new TextDecoder().decode(data); if (text.includes("\ufffd")) text = new TextDecoder("windows-1252").decode(data); // as older versions of Excel save it
    return core.textsFromCSV(ed.game, l, text, name) as any;
  }); if (!r) return; const some = (list: string[]) => `${list.slice(0, 4).join(", ")}${list.length > 4 ? ` and ${list.length - 4} more` : ""}`;
  const notes = [r.unknown.length && `The game has no text called ${some(r.unknown)}.`, r.strange.length && `Words in brackets that the game does not know, shown as they are, in ${some(r.strange)}.`].filter(Boolean).join(" ");
  if (r.changed) { await ed.reloadNames(); (notes ? toast.warning : toast.success)(`${r.changed.toLocaleString("en")} ${r.changed === 1 ? "text" : "texts"} changed`, { description: notes || "Save to keep them.", duration: notes ? 15000 : 5000 }); } else (notes ? toast.warning : toast)("No text is different", { description: notes || undefined, duration: 9000 });
}
