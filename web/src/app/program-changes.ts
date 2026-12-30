// The small changes the editor makes to the program of the game, for cutscenes and for movies. Without a mod they go into
// the program itself, whose original is kept like that of any other file; in a mod they are memory patches. Several can be there at a time: each is
// known by the places it writes into, so one can be taken back without the others.
import { inPlaces, patched, placesOf, restored, withoutPlaces, writeLines } from "../../js/core/program.js";
import { sceneLines } from "../../js/core/scene-program.js";
import { moviePlaces } from "../../js/core/movie-program.js";
import { PROGRAM } from "../../js/core/overlay.js";
import { disk, withBackup } from "../../js/api.js";
import { ed } from "./editor";

export interface Place { at: number; size: number }
/** The memory patches of the open mod, as text. */
export const patchesOf = (): string => (ed.mod?.xml ? ed.game.overlay.mod.patches.flatMap((p: any) => p.items).filter((x: any) => x.tag === "memory").map((x: any) => `<memory offset="${x.attrs.offset}" value="${x.attrs.value || ""}" />`).join("\n") : `${ed.mod?.info.gle?.patches || ""}\n${ed.mod?.info.patches || ""}`);
/** The program as the game would run it now, and as it was. */
export async function programNow(): Promise<{ now: Uint8Array; original: Uint8Array } | null> { const p = ed.game && (await ed.program().catch(() => null)); return p && (ed.inGame ? p : { original: p.original, now: patched(p.now, patchesOf()) }); }
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Can what stands in these places be taken back? Not in a mod made of an XML file of somebody else. */
export const canTakeBack = () => !ed.mod?.xml && (!ed.inGame || !!ed.game?.overlay?.files.has(PROGRAM));
/** Puts lines into the program; what the editor wrote into these places before is taken back first. Without lines: only that. */
export async function writeProgram(label: string, places: Place[], lines: string) {
  if (!(await ed.ensureMod())) return false;
  await withBackup(label, async () => {
    if (ed.inGame) {
      const o = ed.game.overlay, p = await ed.program(); let made = p && restored(p.now, p.original, places); if (made && lines) made = writeLines(made, lines); if (!made) throw new Error("The program of the game is not as expected.");
      if (same(made, p!.original)) { if (o.files.has(PROGRAM)) await o.drop(PROGRAM); } else { await o.keep(PROGRAM); await disk.write(o.target(PROGRAM), made); } await ed.game.refreshMod();
    } else if (ed.mod!.xml) { if (lines) await ed.game.overlay.patch(lines.split("\n")); } else await ed.updateMod({ patches: [withoutPlaces(ed.mod!.info.patches, places), lines].filter(Boolean).join("\n").trim() || undefined });
  });
  ed.told([PROGRAM]); return true;
}
/** Memory patches of a mod, in two: the changes the editor knows, which can also go into the program itself, and everything else. */
export function knownChanges(original: Uint8Array, patches: string) { const places = [...placesOf(sceneLines(original)), ...moviePlaces(original)]; return { known: inPlaces(patches, places), others: withoutPlaces(patches, places) }; }
