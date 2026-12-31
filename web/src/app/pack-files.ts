// Files that come with a pack of scripts or with a module in C++, such as the models of its objects: how
// they meet the ones of the game, and how they go in as part of one step that can be undone.
import { ed } from "@/app/editor";
import { disk } from "../../js/api.js";
import { gameArchives } from "../../js/data/archives.js";
import { parseRARC } from "../../js/formats/rarc.js";

/** path: on the disc. The bytes are here, or in a file of the computer. */
export interface DiscFile { path: string; data?: Uint8Array; abs?: string }
/** new: nobody has it. same: it is here already, just like this. mine: the mod has another one. game: the game has one of its own. broken: it cannot be read. */
export type Meeting = "new" | "same" | "mine" | "game" | "broken";
export interface MetFile { path: string; data: Uint8Array; state: Meeting }

const isArc = (p: string) => /\.arc$/i.test(p), equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]), low = (s: string) => s.toLowerCase();
const inside = (a: any) => [...a.files].map((f: any) => [low(f.path), f.data] as [string, Uint8Array]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
const sameArchive = (a: any, b: any) => { const x = inside(a), y = inside(b); return x.length === y.length && x.every(([p, d], i) => p === y[i][0] && equal(d, y[i][1])); };
/** What is there now, or null: also one whose making was undone counts as nothing. */
async function there(path: string): Promise<any> { const d = isArc(path) ? await ed.game.archive(path).catch(() => null) : await ed.game.loose(path).catch(() => null); return d?.files.length ? d : null; }
/** The mod has this file, saved or not. */
export const ofTheMod = (path: string) => ed.game.modFiles.has(low(path)) || !!ed.game.docs.get(low(path))?.dirty;

export async function meetFiles(list: DiscFile[]): Promise<MetFile[]> {
  const out: MetFile[] = []; for (const f of list) {
    const data = f.data || (f.abs ? await disk.read(f.abs) : null); if (!data) continue; const now = await there(f.path); let state: Meeting = !now ? "new" : ofTheMod(f.path) ? "mine" : "game";
    try { if (isArc(f.path)) { const arc = parseRARC(data); if (now) { now.flush?.(); if (sameArchive(arc, now)) state = "same"; } } else if (now && equal(data, now.data)) state = "same"; } catch { state = "broken"; }
    out.push({ path: f.path, data, state });
  }
  return out;
}
/** The part of an edit that puts them in. */
export async function filesEdit(list: MetFile[]): Promise<{ targets: any[]; fn: () => void }> {
  const jobs: [any, () => void][] = []; for (const f of list) {
    if (isArc(f.path)) { const doc = (await ed.game.archive(f.path).catch(() => null)) || ed.game.newArchive(f.path), arc: any = parseRARC(f.data); if (doc.created) doc.arc.root = arc.root; jobs.push([doc, () => { doc.arc.files = arc.files; doc.arc.folders = arc.folders; doc.tables.clear(); doc.texts.clear(); }]); }
    else { const doc = (await ed.game.loose(f.path).catch(() => null)) || ed.game.newLoose(f.path); jobs.push([doc, () => { doc.data = f.data; }]); }
  }
  return { targets: jobs.map((j) => j[0]), fn: () => { for (const [, f] of jobs) f(); } };
}
/** The files that go along with a pack: those that came with it, and the models of the mod its scripts show. */
export function filesOf(pack: { info: any; scripts: any[] }): string[] {
  const models = pack.scripts.map((f) => f.result.info?.options.model).filter((m) => m && /^\w+$/.test(m) && !gameArchives("smg2").has(low(m))).map((m) => `ObjectData/${m}.arc`);
  return [...new Map([...pack.info.files, ...models].filter(ofTheMod).map((p: string) => [low(p), p])).values()].sort((a, b) => a.localeCompare(b));
}
/** Their bytes as they are now, with the changes that are not saved. */
export async function bytesOf(paths: string[]): Promise<{ path: string; data: Uint8Array }[]> {
  const out = []; for (const path of paths) { const d = await there(path); if (!d) continue; const data: Uint8Array | null = isArc(path) && !d.dirty ? await ed.game.read(path) : d.build(); if (data) out.push({ path, data }); } return out;
}
export const FILE_STATE: Record<Meeting, string> = { new: "New", same: "You already have it, exactly like this", mine: "Your mod has another file with this name", game: "Takes the place of a file of the game", broken: "It cannot be read" };
