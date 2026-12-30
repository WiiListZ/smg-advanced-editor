// Movies in a galaxy: the object that starts one, and the area Mario walks into to turn it on.
import { toast } from "sonner";
import { SKIPS, movieNumber } from "../../js/core/movie-program.js";
import { freeSwitch } from "../../js/core/checks.js";
import { dialogs } from "./dialogs-store";
import { ed } from "./editor";
import { movies } from "./movie-edit";
import { openGalaxy } from "./windows";

/** A lets the player skip it: movies of the game cannot be skipped this way. */
export const argOf = (n: number, skips = true) => (n && skips ? n + SKIPS : n);
/** Where the movie starts: an area that turns on a switch, and the starter that waits for it. */
export async function placeMovie(n: number, title: string) {
  if (!ed.stage) return; ed.setWorkspace("level"); for (let i = 0; i < 100 && !ed.viewport; i++) await new Promise((r) => setTimeout(r, 100));
  await ed.startPlacing("area", "SwitchCube", {}, false, { hint: `Click where Mario walks to start ${title}`, put: (spot: any) => {
    const zone = ed.stage.zones.get(ed.zone || ed.stage.name), sw = freeSwitch(ed.stage, zone), rows = ed.placeTogether(spot, [{ kind: "area", values: { name: "SwitchCube", scale_x: 0.6, scale_y: 0.6, scale_z: 0.6, SW_A: sw } }, { kind: "object", values: { name: "MovieStarter", Obj_arg0: argOf(n), SW_APPEAR: sw, scale_x: 1, scale_y: 1, scale_z: 1 } }], 0, `${title} in the galaxy`);
    if (rows) toast.success(`${title} starts when Mario walks in there`, { description: "Move and resize the area like any other. The game stops the galaxy while the movie plays." });
  } });
}
/** From the movies window: makes the movie when it has to be, closes the window and goes to a galaxy. */
export async function putInGalaxy(leave: () => Promise<boolean>) {
  if ((movies.isNew || movies.dirty) && !(await movies.make())) return; const n = movieNumber(movies.path!), title = movies.title || `Movie ${n}`; if (!n) return;
  if (ed.stage) { if (await leave()) await placeMovie(n, title); return; }
  const v = await dialogs.form({ title: `Where does ${title} play?`, description: "The galaxy opens, and there you click the place that starts it.", fields: [{ key: "galaxy", label: "Galaxy", type: "select", value: ed.recent || ed.stages.galaxies[0]?.name, options: ed.stages.galaxies.map((s: any) => [s.name, String(ed.galaxyTitle(s.name))] as [string, string]).sort((a: any, b: any) => a[1].localeCompare(b[1])) }], confirmLabel: "Open it" });
  if (v?.galaxy && (await leave())) await openGalaxy(v.galaxy, `movie:${n}:${title}`);
}
export const showMovies = (path?: string, create = false) => { if (ed.game?.id !== "smg1") { toast("Only Super Mario Galaxy 1 has movies"); return; } void dialogs.open("movies", { path, create }); };
