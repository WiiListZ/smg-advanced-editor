// Things nobody sees that can be stood on, and collision for objects that have none.
import * as THREE from "three";
import { toast } from "sonner";
import { freeSolid, makeSolid } from "../../js/core/object-collision.js";

import { ed, type Entry } from "./editor";
import { dialogs } from "./dialogs-store";
import type { Codes } from "./collision";

type Tri = number[][];
/** Makes an invisible object of these triangles, given in the galaxy, or in the space of a thing it stands on. */
export async function addSolid(tris: Tri[], codes: Codes, on: Entry | null = null) {
  try {
    const v = ed.viewport, zoneName = on?.zone.name || ed.zone || ed.stage.name, name = await freeSolid(ed.game); let values: any, local = tris;
    if (on) values = Object.fromEntries(["pos", "dir", "scale"].flatMap((p) => ["x", "y", "z"].map((a) => [`${p}_${a}`, on.row[`${p}_${a}`]])));
    else {
      const zm = v.instanceMatrix(ed.stage.zones.get(zoneName).instances[0]), back = zm.clone().invert(), box = new THREE.Box3(); local = tris.map((t) => t.map((p) => { const q = new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(back); box.expandByPoint(q); return q.toArray(); }));
      const c = box.getCenter(new THREE.Vector3()).round(); c.y = Math.round(box.min.y); values = { pos_x: c.x, pos_y: c.y, pos_z: c.z }; local = local.map((t) => t.map((p) => [p[0] - c.x, p[1] - c.y, p[2] - c.z]));
    }
    const job = ed.prepareItems([{ kind: "object", values: { name, ...values }, zone: zoneName, layer: on && on.kind !== "child" ? on.layer : undefined }]);
    await makeSolid(ed.game, name, local, codes, { label: "Add an invisible solid", also: job }); ed.library.planets = null; v.sync(); if (!v.show.object) v.setShow("object", true);
    toast.success("Invisible solid added", { description: `It is an object of its own, called ${name}. Move it like any other.` }); return job.rows[0];
  } catch (e) { ed.fail("The solid could not be added", e); return null; }
}
/** Asks what the collision of an object should be, and changes it. */
export const editObjectCollision = (e: Entry) => dialogs.open("objectCollision", { entry: e });

