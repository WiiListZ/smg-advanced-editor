// The Wiki of the editor on GitHub: the whole guide, and everything the scripts know. It opens in the browser.
import { BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "../../js/api.js";
import { REPO_URL } from "./updates";

export const WIKI_URL = `${REPO_URL}/wiki`;
/** The pages opened from inside the editor: names of files that scripts/build-wiki.ts writes. */
export const WIKI_PAGES = { home: "", scripts: "Lua-scripting", reference: "Lua-reference", recipes: "Lua-recipes", modules: "Use-modules-written-in-Cpp", build: "How-a-script-becomes-code" } as const;
export type WikiPage = keyof typeof WIKI_PAGES;
export const openWiki = (page: WikiPage = "home") => void api.openUrl(WIKI_PAGES[page] ? `${WIKI_URL}/${WIKI_PAGES[page]}` : WIKI_URL);
export function WikiButton({ page = "home", label = "Wiki", className }: { page?: WikiPage; label?: string; className?: string }) {
  return <Button size="sm" variant="ghost" className={className} data-wiki={page} title={page === "home" ? "The whole guide of the editor, in the browser" : "The documentation, in the browser"} onClick={() => openWiki(page)}><BookMarked />{label}</Button>;
}
