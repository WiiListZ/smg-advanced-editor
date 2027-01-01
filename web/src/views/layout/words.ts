// The texts of a screen as the game writes them: from its messages, in the language that is chosen. Those
// that the program puts together (numbers, names) stay as the file has them.
import { ed } from "@/app/editor";
import { messageFolder, messagesOf } from "../../../js/core/names.js";
import { wordNames } from "../../../js/data/screen-words.js";
import { codeIn } from "../../../js/editor/layout-codes.js";
import { drawText } from "../../../js/editor/layout-text.js";
import { pieces } from "../../../js/formats/tags.js";

/** shown: what stands on the screen, with the pictures as letters from ICON on; null when only the game knows it. */
export type Word = { name: string; text: string; shown: string | null; doc: string };
export type Words = Map<string, Word>;
const ICON = 0xe000;
function shownOf(text: string, kind: string) {
  let out = ""; for (const p of pieces(text, kind) as any[]) { if (p.type === "page") break; if (p.type === "number" || p.type === "name") return null; if (p.type === "text") out += p.text; else if (p.type === "icon") out += String.fromCodePoint(ICON + p.value); else if (p.type === "player") out += "Mario"; }
  return out.replace(/\s+$/, "") || null;
}
let kept: { sign: string; words: Words } | null = null;
/** Every message that screens can show: its name in lower case → what it says. */
export async function gameWords(): Promise<Words> {
  const g = ed.game, l = ed.language; if (!g || !l) return new Map(); const docs = (await Promise.all((g.id === "smg2" ? ["LayoutMessage", "SystemMessage"] : ["Message"]).map((n) => g.archive(`${messageFolder(g, l)}/${n}.arc`).catch(() => null)))).filter(Boolean) as any[], sign = `${g.root}|${ed.modName}|${l}|${docs.map((d) => `${d.path}:${d.revision}`)}`; if (kept?.sign === sign) return kept.words;
  const words: Words = new Map(); for (const d of docs) for (const m of messagesOf(d) as any[]) if (m.message.text && !words.has(m.name.toLowerCase())) words.set(m.name.toLowerCase(), { name: m.name, text: m.message.text, shown: shownOf(m.message.text, m.text.kind), doc: d.path }); kept = { sign, words }; return words;
}
/** The message in a part of a screen, when it is known which. */
export function wordOf(words: Words | null | undefined, screen: string, pane: any): Word | null { if (!words || pane.kind !== "txt") return null; const code = codeIn(pane.name); for (const n of wordNames(screen, code ? pane.name.slice(0, -4) : pane.name)) { const w = words.get(n); if (w) return w; } return null; }
/** Draws the texts of a layout. */
export function textDrawer(g: CanvasRenderingContext2D, fonts: Map<string, any> | null | undefined, layout: any, screen: string, words: Words | null | undefined) {
  const icons = fonts?.get("picturefont.brfnt");
  return (pane: any, v: any, m: DOMMatrix, alpha: number, mat: any) => {
    const f = fonts?.get(String(layout.fonts[pane.font]).toLowerCase()); if (!f) return; const said = wordOf(words, screen, pane)?.shown, can = said && [...said].every((c) => { const n = c.codePointAt(0)!; return c === " " || c === "\n" || f.chars.has(n) || (n >= ICON && n < ICON + 256 && icons); });
    drawText(g, f, pane, v, m, alpha, mat, can ? said : undefined, icons);
  };
}
