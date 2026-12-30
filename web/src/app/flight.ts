// Making the path of a launch star or a sling star by flying it: from the star to where Mario should land.
import { toast } from "sonner";
import { Matrix4, Vector3 } from "three";
import { defaultRow } from "../../js/core/stage.js";
import { flightFrames, flightOf, isLauncher, isSling, pathFromFlight, usualFrames } from "../../js/core/flight.js";
import { collision } from "./collision";
import { intro } from "./intro";
import { ed, type Entry } from "./editor";

export const canFly = (e?: Entry | null) => !!e && ["object", "mappart", "child"].includes(e.kind) && isLauncher(e.row.name) && e.row.CommonPath_ID !== undefined;
const flights = () => ed.viewport?.flights;
export const flight = {
  get job() { return flights()?.job || null; },
  async record(e: Entry) { this.clear(); if (!(await flights().record(e)) && ed.viewport) toast.error("The flight could not begin", { description: "Mario's model was not found." }); },
  async watch(e: Entry) { this.clear(); if (!(await flights().watch(e))) toast("It has no path yet"); },
  clear() { collision.stop(); intro.stop(); ed.viewport.stopPlacing(); },
  stop() { flights()?.stop(); },
  /** The way flown becomes the path of the star, in one step to undo. */
  finish() {
    const f = flights(), j = f?.recording; if (!j?.ready) return; const flown = f.flown(), e: Entry = j.entry;
    const inv = new Matrix4().copy(e.zm).invert(), points = flown && pathFromFlight(flown.points.map((p: number[]) => new Vector3(...p).applyMatrix4(inv).toArray()));
    if (!points || j.length < 300) { toast("Fly a little farther first", { description: "Mario has not left the star yet." }); return; }
    const values: any = { Obj_arg0: this.time(e, points) }; saveFlight(e, points, values); f.stop();
    const v = ed.viewport; v.sync(); if (!v.show.path) ed.setShow("path", true); v.select([v.keyOfRow(e.row)]);
    toast.success("The path is ready", { description: `${points.length} points, ${(values.Obj_arg0 / 60).toFixed(1)} seconds of flight.${j.land && !flown.landed ? " There was no ground near the end: it stops in the air." : ""}`, action: { label: "Watch it", onClick: () => { const now = v.entries.get(e.key); if (now) void this.watch(now); } }, duration: 8000 });
  },
  /** Frames for a new path: as fast as this star was before, or as the game's own stars are. */
  time(e: Entry, points: any[]) {
    const at = [e.row.pos_x, e.row.pos_y, e.row.pos_z], length = flightOf(at, { type: "Bezier" }, points)!.length, was = ed.viewport.flightOf(e), pace = was && e.row.Obj_arg0 > 0 ? was.length / flightFrames(e.row) : 0;
    return pace > 15 && pace < 260 ? Math.max(40, Math.round(length / pace)) : usualFrames(e.row.name, length);
  },
};
/** Points for a star: into its own path when nothing else uses that, or into a new one. */
function saveFlight(e: Entry, points: any[], values: any) {
  const now = ed.viewport.pathOf(e), shared = now && [...e.zone.lists].some((l: any) => l.kind !== "path" && l.table.rows.some((r: any) => r !== e.row && r.CommonPath_ID === now.row.l_id)), label = isSling(e.row.name) ? "Fly the path of the sling star" : "Fly the path of the launch star";
  const put = () => { for (const [k, v] of Object.entries(values)) if (e.table.has(k)) e.row[k] = v; };
  if (now && !shared) return ed.edit(label, [now.points, now.table, e.table], () => { now.points.rows = points.map((p) => defaultRow(now.points, "point", p)); Object.assign(now.row, { type: "Bezier", closed: "OPEN" }); ed.fixPath({ zone: e.zone, row: now.row, table: now.table } as any); put(); return [now.row]; });
  const job = ed.prepareItems([{ kind: "path", values: { type: "Bezier", closed: "OPEN", usage: "General" }, points, zone: e.zone.name }]);
  return ed.edit(label, [...job.targets, e.table], () => { const rows = job.fn(); e.row.CommonPath_ID = rows[0].l_id; put(); return rows; });
}
