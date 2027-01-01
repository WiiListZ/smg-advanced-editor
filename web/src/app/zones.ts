// Zones in the open galaxy: adding one in front of the camera, giving the galaxy a copy of its own, taking one out.
import { toast } from "sonner";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { radiusOf } from "@/app/new-galaxy";
import * as core from "../../js/core/zones.js";
import { zoneTitle } from "../../js/core/names.js";
import { isSky } from "../../js/data/object-models.js";

export type NewZone = { name: string; like?: string; planet?: string | null; fresh?: boolean };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Only a galaxy has a list of zones: a zone opened by itself has none. */
export const canAddZones = () => !!ed.stage?.zoneList && !!ed.stage.scenarios;
/** Does the zone stand somewhere in this galaxy? */
export const isPlaced = (name: string) => ed.stage.items("zone").some((i: any) => i.row.name === name);
/** Why this zone cannot be added, or null. */
export function noRoom(name = ""): string | null {
  const s = ed.stage, most = core.MOST_ZONES; if (name && isPlaced(name)) return "This galaxy has it, and the game shows a zone only once in a star. Add a copy of it."; if (!s.zones.has(name) && s.zoneList.rows.length >= most) return `A galaxy can have ${most} zones at most, itself included.`;
  return s.items("zone").length >= most ? `Zones can stand in ${most} places at most.` : null;
}
/** The middle of what stands in a zone, and how far it reaches. Single things far away do not count. */
function extent(zone: any, fallback: number) {
  const at = zone.items().filter((i: any) => ["object", "mappart"].includes(i.kind) && !isSky(i.row.name)).map((i: any) => [i.row.pos_x || 0, i.row.pos_y || 0, i.row.pos_z || 0]); if (!at.length) return { middle: [0, 0, 0], radius: fallback };
  const middle = [0, 1, 2].map((k) => at.map((p: number[]) => p[k]).sort((a: number, b: number) => a - b)[at.length >> 1]), far = at.map((p: number[]) => Math.hypot(p[0] - middle[0], p[1] - middle[1], p[2] - middle[2])).sort((a: number, b: number) => a - b);
  return { middle, radius: Math.min(20000, Math.max(fallback, far[Math.floor((far.length - 1) * 0.8)] + 800)) };
}
/** Where a zone goes: what it holds stands in front of the camera. */
function inFront({ middle, radius }: { middle: number[]; radius: number }) {
  const cam = ed.viewport.camera, way = cam.getWorldDirection(cam.position.clone()), p = cam.position.clone().addScaledVector(way, Math.max(2500, radius * 2.4)).toArray() as number[];
  const [pos_x, pos_y, pos_z] = p.map((v, k) => Math.round((v - middle[k]) / 10) * 10); return { pos_x, pos_y, pos_z };
}
const place = (name: string, at: any, label: string) => ed.addItems([{ kind: "zone", zone: ed.stage.name, layer: "Common", values: { name, ...at } }], label);
function shown(rows: any[], look = true) { const v = ed.viewport; v.sync(); if (!v.show.zone) v.setShow("zone", true); v.select(rows.map((r: any) => v.keyOfRow(r))); if (look) v.focus(); }

/** Adds a zone to the open galaxy, in front of the camera (one step to undo). */
export async function addZone(z: NewZone, users: Map<string, any> | null = null): Promise<boolean> {
  const { game, stage } = ed, title = zoneTitle(z.name), label = `Add the zone ${title}`; if (ed.viewport.isolated) ed.editZone(null);
  const full = noRoom(z.like || z.fresh ? "" : z.name); if (full) { toast.error(full); return false; }
  try {
    if (!z.like && !z.fresh && stage.zones.has(z.name)) { shown(place(z.name, inFront(extent(stage.zones.get(z.name), 1000)), label)); return true; }
    const radius = z.planet ? await radiusOf(z.planet) : 1000, job = await ed.during(label, () => core.prepareZone(game, stage, { name: z.name, like: z.like || null, fresh: z.fresh ? { planet: z.planet || null, radius } : null, users } as any)); if (!job || ed.stage !== stage) return false;
    const at = inFront(z.fresh ? { middle: [0, 0, 0], radius } : extent(job.source, 1000)); shown(game.history.join(() => { job.run(); return place(z.name, at, label); }), !z.fresh);
    if (z.fresh) ed.zone = z.name; ed.setLevelTab("outline"); ed.notify(); return true;
  } catch (e) { ed.fail("The zone could not be added", e); return false; }
}
/** The galaxy gets a copy of a zone that others use too. */
export async function makeZoneUnique(name: string) {
  const { game, stage } = ed, title = zoneTitle(name), users = (await core.zoneUsers(game)).get(name.toLowerCase())?.filter((u: any) => u.galaxy !== stage.name) || [];
  if (!users.length) { toast(`Only this galaxy has ${title}`, { description: "It can be changed freely." }); return; }
  const free = await core.freeZoneName(game, name), v = await dialogs.form({ title: `Make ${title} unique`, description: `${users.length === 1 ? `${ed.galaxyTitle(users[0].galaxy)} has it too` : `${users.length} other galaxies have it too`}. This galaxy gets a copy, and what you change in it does not reach ${users.length === 1 ? "the other" : "the others"}.`, confirmLabel: "Make it unique", fields: [{ key: "name", label: "Name of the copy", type: "text", value: zoneTitle(free) }] }); if (!v || ed.stage !== stage) return;
  const to = v.name === zoneTitle(free) ? free : core.zoneNameFor(v.name), bad = await core.zoneProblem(game, to); if (bad) { toast.error(bad); return; }
  const alone = ed.viewport.isolated === name; if (alone) ed.editZone(null);
  try { await ed.during(`Copying ${title}`, () => core.makeZoneOwn(game, stage, name, to, `Make ${title} unique`)); if (ed.stage !== stage) return; ed.viewport.sync(); if (alone) ed.editZone(to); ed.notify(); toast.success(`${zoneTitle(to)} belongs to this galaxy alone`); } catch (e) { ed.fail("The zone could not be copied", e); }
}
/** Takes a zone out of the galaxy, with every place it stands in. */
export function takeZoneOut(name: string) {
  const title = zoneTitle(name), n = ed.stage.items("zone").filter((i: any) => i.row.name === name).length; if (ed.viewport.isolated) ed.editZone(null);
  core.takeZoneOut(ed.game, ed.stage, name, `Take out ${title}`); ed.viewport.sync(); toast(`${title} is out of this galaxy`, { description: `${n > 1 ? `It stood in ${plural(n, "place")}. ` : ""}Its files stay in the game.`, action: { label: "Undo", onClick: () => ed.undo() } });
}
