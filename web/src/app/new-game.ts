// A new game with Galaxy Level Engine that can be played from the start: a hub, and a first galaxy that a
// pipe in it leads to. From there on everything can be changed and added.
import { toast } from "sonner";
import { ROUND_PLANETS } from "../../js/data/gle.js";
import { galaxyProblem, nameFor } from "../../js/core/make-galaxy.js";
import { ed } from "./editor";
import { installEngine } from "./gle";
import { makeGalaxy, type NewGalaxy } from "./new-galaxy";

/** Titles; "" leaves one out. */
export interface FirstGalaxies { hub: string; first: string }
const HUB_PLANET = ROUND_PLANETS[0], FIRST_PLANET = ROUND_PLANETS[1] || ROUND_PLANETS[0];
/** A name for the files that no galaxy has yet. */
function freeName(title: string) { const taken = ed.stages.galaxies.map((s: any) => s.name as string), base = (nameFor(title) || "NewGalaxy").replace(/Galaxy$/, ""); for (let n = 1; ; n++) { const name = `${base}${n > 1 ? n : ""}Galaxy`; if (!galaxyProblem(name, taken) || n > 99) return name; } }
const plain = (title: string, more: Partial<NewGalaxy>): NewGalaxy => ({ place: "engine", name: freeName(title), title, like: null, stars: [], planet: HUB_PLANET, sky: "SummerSky", music: "IslandFleetGalaxy", world: 1, beside: 0, after: 0, miniature: "", worldName: "", mode: 0, list: false, start: false, ...more });

/** Puts the engine into the open mod and makes the first galaxies. */
export async function startGame(v: FirstGalaxies) {
  if (!(await installEngine(null, true)) || !ed.gle) return false; const hub = v.hub.trim() && plain(v.hub.trim(), { mode: 2, start: true });
  if (hub && !(await makeGalaxy(hub))) return false; const first = v.first.trim() && plain(v.first.trim(), { planet: FIRST_PLANET, sky: "GalaxySky", stars: ["The first star"], list: true, start: !hub, pipeFrom: hub ? hub.name : "" }); if (first && !(await makeGalaxy(first))) return false;
  ed.setWorkspace("gle"); if (hub || first) toast.success(`${ed.modName} can be played`, { description: "Play starts it. Double-click a galaxy on the map to change it.", duration: 8000 }); return true;
}
