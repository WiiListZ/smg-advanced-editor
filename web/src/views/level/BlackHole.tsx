// What a black hole swallows and how large it looks: two different things in the game.
import * as React from "react";
import { Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ed, type Entry } from "@/app/editor";
import { Choice, FieldRow, ScrubNumber, Vec3 } from "@/app/fields";
import { holeAs, holeLook, holeReach, isBlackHole } from "../../../js/core/black-hole.js";

/** The fields these rows take the place of. */
export const HOLE_FIELDS = ["Obj_arg0"];
export const areHoles = (list: Entry[]) => list.every((e) => isBlackHole(e.row.name) && e.row.name === list[0].row.name && e.kind !== "path" && e.kind !== "point");

export function BlackHole({ list }: { list: Entry[] }) {
  const e = list[0], row = e.row, reach = holeReach(row) as { radius?: number; half?: number[] }, box = !!reach.half, look = Math.round(holeLook(row) * 1000), own = row.Obj_arg0 !== undefined && row.Obj_arg0 !== -1;
  const mixed = (f: (r: any) => number) => list.some((x) => f(x.row) !== f(row)), put = (label: string, values: (r: any) => any, key?: string) => ed.setValues(list.map((entry) => ({ entry, values: values(entry.row) })), label, key);
  const link = (label: string, onClick: () => void) => <button type="button" className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={onClick}>{label}</button>;
  return <>
    <FieldRow label="It swallows" help="The outline in the 3D view shows where. Whoever comes in is lost, however far the whirl in the middle is."><Choice name="hole_shape" value={box ? "box" : "ball"} options={[["ball", "What is in a ball around it"], ["box", "What is in a box around it"]]} onValue={(v) => put(v === "box" ? "Swallow in a box" : "Swallow in a ball", (r) => holeAs(r, v === "box"))} /></FieldRow>
    {box ? <FieldRow label="Size of the box"><Vec3 name="hole_box" step={10} values={[0, 1, 2].map((i) => ({ value: Math.round(reach.half![i] * 2), mixed: mixed((r) => (holeReach(r) as any).half[i]) }))} onValue={(axis, v, key) => put("Change the box of the black hole", () => ({ [`scale_${"xyz"[axis]}`]: Math.max(1, v) / 1000 }), key)} /></FieldRow>
      : <FieldRow label="How far it reaches" help="From its middle to the edge of the ball."><ScrubNumber name="hole_radius" step={10} min={1} value={Math.round(reach.radius!)} mixed={mixed((r) => (holeReach(r) as any).radius)} onValue={(v, key) => put("Change how far the black hole reaches", () => ({ scale_x: v / 500, scale_y: v / 500, scale_z: v / 500 }), key)} /></FieldRow>}
    {row.Obj_arg0 !== undefined && <FieldRow label="Width of the whirl" help={own ? "Only how large it looks. Where it swallows stays the same." : box ? "Only how large it looks. The size of the box does not change it." : "Only how large it looks. It follows the reach until you change it here."} action={own && link(box ? "Normal size" : "Follow the reach", () => put("Change how large the black hole looks", () => ({ Obj_arg0: -1 })))}><ScrubNumber name="hole_look" step={10} int min={1} value={look} mixed={mixed(holeLook)} onValue={(v, key) => put("Change how large the black hole looks", () => ({ Obj_arg0: v }), key)} /></FieldRow>}
    {list.length === 1 && <Show e={e} />}
  </>;
}
function Show({ e }: { e: Entry }) {
  const v = ed.viewport, [, draw] = React.useReducer((n: number) => n + 1, 0), on = v?.holes.swallowing === e.key; React.useEffect(() => v?.on("swallow", draw), [v]);
  return <Button size="sm" variant="outline" data-swallow={on ? "on" : "off"} className="h-7 self-start text-xs" onClick={() => (on ? v.holes.stop() : void v.swallow(e))}>{on ? <Square /> : <Play />}{on ? "Stop" : "Show it swallow Mario"}</Button>;
}
