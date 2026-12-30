// The mods of the person: what the list says about each, and everything that can be done with one.
import * as React from "react";
import { toast } from "sonner";
import { api, disk } from "../../js/api.js";
import { describeMod, findOwnMods } from "../../js/core/mod-list.js";
import { dialogs } from "./dialogs-store";
import { ed, useEditor, type GameId, type Mod } from "./editor";
import { inMain } from "./windows";

export interface About { there: boolean; kind: "game" | "changes" | "xml"; files: number; size: number; time: number; galaxies: { name: string; title: string }[] }
const known = new Map<string, About>(), same = (a: string, b: string) => a.replaceAll("\\", "/").toLowerCase() === b.replaceAll("\\", "/").toLowerCase();
let looked = "";
/** Mods of one game, the open one first; `rest` are those of the other game. What is known about each comes in while it is read. */
export function useMods() {
  useEditor(); const [, again] = React.useReducer((n: number) => n + 1, 0), id = ed.gameId, all = ed.mods.filter((m) => !m.info.own), open = (m: Mod) => !!ed.modName && same(m.path, ed.mod!.path), list = all.filter((m) => !id || m.info.game === id).sort((a, b) => Number(open(b)) - Number(open(a))), rest = all.filter((m) => !list.includes(m));
  // Mods that were copied into the folder of mods by hand are found too.
  React.useEffect(() => { const folder = ed.modsFolder; if (!ed.ready || !folder || looked === folder) return; looked = folder; void findOwnMods(disk, folder, [...ed.mods.map((m) => m.path), ...ed.hiddenMods]).then((found: any[]) => { const now = found.filter((f) => !ed.mods.some((m) => same(m.path, f.path))); if (now.length) void ed.saveSettings({ mods: [...ed.mods, ...now] }); }); }, [ed.ready, ed.modsFolder]);
  React.useEffect(() => { let live = true; void (async () => { for (const m of all) { const a = (await describeMod(disk, m, { language: ed.language, titleOf: (n: string) => (m.info.game === ed.gameId ? ed.names?.galaxies.get(n) || null : null) } as any).catch(() => null)) as About | null; if (!live) return; if (a) { known.set(m.path, a); again(); } } })(); return () => { live = false; }; }, [all.map((m) => m.path).join("|"), ed.mod?.path, ed.game?.modFiles.size, ed.game?.dirty, ed.language]);
  return { list, rest, about: known as ReadonlyMap<string, About>, isOpen: open };
}

/** From now on the editor works on this mod; null: on the game itself. */
export async function workOn(m: Mod | null) {
  if (!m) { if (ed.modName) await ed.closeMod(); else if (!ed.game) await ed.browseGame(); return !ed.modName; }
  if (ed.modName && same(ed.mod!.path, m.path)) { ed.setWorkspace("home"); return true; }
  if (known.get(m.path)?.there === false) { if (await dialogs.confirm({ title: `${m.info.name} is not there any more`, description: `${m.path}\n\nIts folder was moved, renamed or deleted. If you moved it, take it off the list and import it from where it is now.`, confirmLabel: "Take it off the list" })) await ed.forgetMod(m.path); return false; }
  await ed.openMod(m.path); return !!ed.modName && same(ed.mod!.path, m.path);
}
export async function newMod(props: { kind?: "game" | "changes" } = {}) { if (inMain("home:newMod")) return null; if (!ed.base && !(await ed.chooseGameFolder())) return null; return dialogs.open("newMod", { game: ed.gameId, ...props }); }
export const importMod = () => { if (!inMain("home:import")) void dialogs.open("importMod"); };
export const showMods = () => { if (!inMain("home:mods")) void dialogs.open("mods"); };
/** Exporting works on what is open. */
export async function exportOne(m: Mod) { if (await workOn(m)) void dialogs.open("export"); }
export const showFolder = (m: Mod) => void api.reveal(m.xml ? m.path : `${m.path}/mod.json`);

const nameless = (s: string) => s.replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, " ").trim();
/** Name, author, version and description. They are in the mod's own file, except for the name of a mod that is only an XML. */
export async function modDetails(m: Mod) {
  const v = await dialogs.form({ title: "Name and details", description: m.xml ? "This name is only for the list here: the one players see is in the XML." : undefined, confirmLabel: "Save", fields: [{ key: "name", label: "Name", type: "text", value: m.info.name }, ...(m.xml ? [] : [{ key: "author", label: "Author", type: "text" as const, value: m.info.author || "" }, { key: "version", label: "Version", type: "text" as const, value: m.info.version || "" }, { key: "description", label: "Description", type: "text" as const, value: m.info.description || "" }])] }); if (!v || !v.name.trim()) return;
  const patch = { ...v, name: v.name.trim() }; try {
    if (ed.mod && same(ed.mod.path, m.path)) { await ed.updateMod(patch); return; }
    let info = { ...m.info, ...patch }; if (!m.xml) { info = { ...(await api.openMod(m.path)).info, ...patch }; await disk.write(`${m.path}/mod.json`, new TextEncoder().encode(JSON.stringify(info, null, 2))); }
    await ed.saveSettings({ mods: ed.mods.map((x) => (x.path === m.path ? { ...x, info } : x)) });
  } catch (e) { ed.fail("The details could not be saved", e); }
}
/** The same mod again under another name, to try something without touching this one. */
export async function copyMod(m: Mod) {
  if (ed.game?.dirty && ed.mod && same(ed.mod.path, m.path) && !(await ed.save())) return;
  let name = `${m.info.name} copy`; for (let n = 2; await api.exists(`${ed.modsFolder}/${nameless(name)}`); n++) name = `${m.info.name} copy ${n}`;
  const v = await dialogs.form({ title: `Make a copy of ${m.info.name}`, description: "A mod of its own with the same files. What you change in one does not reach the other.", confirmLabel: "Make the copy", fields: [{ key: "name", label: "Name", type: "text", value: name }] }), folder = v && nameless(v.name) ? `${ed.modsFolder}/${nameless(v.name)}` : ""; if (!folder) return;
  const made = await ed.during("Copying the mod", async (step) => {
    if (await api.exists(folder)) throw new Error("There is already a folder with this name: give the copy another one."); const { info } = await api.openMod(m.path), next = { ...info, name: v!.name.trim(), id: v!.name.replace(/[^\w-]+/g, "") || "MyMod", created: new Date().toISOString() }, { path } = await api.createMod(folder, next);
    for (const f of (await disk.list(m.path)) as any[]) if (!/^(mod\.json|saves)$/i.test(f.path) && !/\.tmp$/i.test(f.path)) { step(f.path); await api.copy(`${m.path}/${f.path}`, `${path}/${f.path}`); } return { path: path.replaceAll("\\", "/"), info: next } as Mod;
  }, "The copy was not made"); if (!made) return;
  await ed.saveSettings({ mods: [...ed.mods, made] }); toast.success(`${made.info.name} is in the list`, { action: { label: "Work on it", onClick: () => void workOn(made) } });
}
/** The folder goes to the Recycle Bin. A mod that is an XML with its files is only taken off the list. */
export async function deleteMod(m: Mod) {
  const open = !!ed.modName && same(ed.mod!.path, m.path); if (!(await dialogs.confirm({ title: `Delete ${m.info.name}?`, description: `${m.path}\n\nThe whole folder goes to the Recycle Bin, from where it can still be put back.${open ? " The editor goes back to the game itself." : ""}`, confirmLabel: "Delete", destructive: true }))) return;
  if (open) { await ed.closeMod(); if (ed.modName) return; }
  const done = await ed.during("Deleting the mod", async () => { await api.openMod(m.path); await api.trashMod(m.path); return true; }, `${m.info.name} was not deleted`); if (!done) return;
  await ed.saveSettings({ mods: ed.mods.filter((x) => x.path !== m.path) }); known.delete(m.path); toast.success(`${m.info.name} is in the Recycle Bin`);
}
export const otherGame = (list: Mod[]) => list[0]?.info.game as GameId | undefined;
