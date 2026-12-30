// Whether every character may act and talk in cutscenes. Both games only let a few; a small change to their program
// lets in everybody who has something to say (core/scene-program.js). Without a mod it goes into the program of the
// game, whose original is kept like that of any other file; in a mod it is a memory patch.
import { sceneChange, sceneLines, scenePlaces, hasSceneLines } from "../../js/core/scene-program.js";
import { sharedPlaces } from "../../js/core/gle.js";
import { PROGRAM } from "../../js/core/overlay.js";
import { sceneRole } from "../../js/data/scene-members.js";
import * as React from "react";
import { ed } from "./editor";
import { canTakeBack, patchesOf, writeProgram } from "./program-changes";

class SceneHelp {
  /** on: everybody acts and talks. off: only some, and it can be changed. none: it cannot: the program is not as expected, or not there. */
  state: "on" | "off" | "none" = "none"; ready = false; #for: any[] = []; #lines = ""; #fns = new Set<() => void>(); version = 0;
  subscribe = (fn: () => void) => { this.#fns.add(fn); return () => { this.#fns.delete(fn); }; };
  #tell() { this.version++; for (const f of [...this.#fns]) f(); }
  /** Looks again when another game or mod is open. */
  async read(again = false): Promise<SceneHelp["state"]> {
    const now = [ed.game, ed.base?.root, ed.mod?.path, ed.inGame, ed.game?.overlay, ed.game?.overlay?.files.get(PROGRAM), ed.mod?.info.patches, ed.mod?.info.gle]; if (!again && this.ready && now.every((x, i) => x === this.#for[i])) return this.state; this.#for = now;
    const p = ed.game && (await ed.program().catch(() => null)); let state: SceneHelp["state"] = "none", lines = "";
    if (p && now.every((x, i) => x === this.#for[i])) {
      lines = sceneLines(p.original); const built = !lines && !!sceneChange(p.original)?.on;
      if (ed.inGame) state = sceneChange(p.now)?.on ? "on" : lines ? "off" : "none"; else { const have = patchesOf(); state = built || hasSceneLines(have, lines) ? "on" : lines && !sharedPlaces(have, scenePlaces(lines)).length ? "off" : "none"; }
    }
    this.state = state; this.#lines = lines; this.ready = true; this.#tell(); return state;
  }
  /** What somebody can do in a scene now. */
  role(object: string | null) { return sceneRole(ed.game?.id, object || "", this.state === "on") as { known: boolean; acts: boolean; talks: boolean; helped: boolean }; }
  /** Lets everybody take part. False: it did not work, and the person knows why. */
  async turnOn(): Promise<boolean> {
    if ((await this.read(true)) === "on") return true; if (this.state !== "off" || !(await ed.ensureMod())) return false;
    try { await writeProgram("Let every character act in cutscenes", scenePlaces(this.#lines), this.#lines); return (await this.read(true)) === "on"; } catch (e) { ed.fail("The program of the game could not be changed", e); await this.read(true); return false; }
  }
  /** Back to the game's own rule. */
  get canTurnOff() { return this.state === "on" && canTakeBack(); }
  async turnOff() {
    if (!this.canTurnOff) return;
    try { const p = await ed.program(); await writeProgram("Let only some characters act in cutscenes", scenePlaces(this.#lines || sceneLines(p!.original)), ""); } catch (e) { ed.fail("The program of the game could not be changed", e); }
    await this.read(true);
  }
}
export const sceneHelp = new SceneHelp();
export function useSceneHelp() { React.useSyncExternalStore(sceneHelp.subscribe, () => sceneHelp.version); React.useEffect(() => { void sceneHelp.read(); }); return sceneHelp; }
/** What the repairs of cutscenes have to know (core/scene-repairs.js). */
export async function sceneRules() { const state = await sceneHelp.read(); return { changed: state === "on", nameOf: (jp: string) => ed.japanese.get(jp) || "", change: state === "off" ? () => sceneHelp.turnOn() : null }; }
if (typeof window !== "undefined") (globalThis as any).sceneHelp = sceneHelp;
