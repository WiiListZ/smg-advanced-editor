// The stars of the open galaxy: new ones and green ones. A green star needs a normal star that gives it, and every
// star a name in each language and an object with its number; all of it is looked after here, in the same step.
import { toast } from "sonner";
import { newRow } from "../../js/formats/bcsv.js";
import { fillNames } from "../../js/core/repairs.js";
import { nextFree } from "../../js/core/stage.js";
import { hostFor, isInside, STAR_TINT } from "../../js/core/star-look.js";
import { copyStar, lostStars, placeStars, starTables } from "../../js/core/star-places.js";
import { removeStar } from "../../js/core/star-remove.js";
import { ed } from "./editor";

/** What the icon of a star is painted with. */
export const starTint = (no: number): string => (STAR_TINT as any)[ed.stage?.starColor(no) || 0] || STAR_TINT[0];
const seeker = () => (ed.gle ? { PowerStarType: "Seeker", PowerStarColor: 2 } : { PowerStarType: "Green" });
const table = () => ed.stage.scenarios as any;
/** Changes the star table in one step. next: how its rows will be, for the names the game is going to ask for. also: more tables that fn writes. */
async function change(label: string, next: any[], fn: () => void, { also = [] as any[], star = 0 } = {}) {
  await fillNames(ed.game, ed.stage.name, { titleOf: (g: string) => ed.galaxyTitle(g), engine: !!ed.gle, rows: next, also: () => { if (star) placeNew(star, () => ed.edit(label, [table(), ...also], fn)); else ed.edit(label, [table(), ...also], fn); } }); await ed.reloadNames();
}
/** Without its object the game would stop. The name of the step stays that of the star. */
const placeNew = (no: number, first: () => void) => { const lost = () => lostStars(ed.stage).filter((l) => l.no === no); first(); if (lost().length) placeStars(ed.game, ed.stage, lost()); };
/** With the green or hidden star given by one of the normal ones, the one that is looked at if it can be. */
const given = (rows: any[], no: number) => { const host = hostFor(rows, no, !!ed.gle, ed.stage.playedIn(ed.scenario || 1)); return host ? rows.map((r) => (r.ScenarioNo === host ? { ...r, PowerStarId: r.PowerStarId | (1 << (no - 1)) } : r)) : rows; };
const write = (next: any[]) => { const t = table(), old = new Map<number, any>(t.rows.map((r: any) => [r.ScenarioNo, r])); for (const r of next) { const was = old.get(r.ScenarioNo); if (was) Object.assign(was, r); else t.rows.push(r); } };
function room(): number { const n = nextFree(table().rows.map((r: any) => r.ScenarioNo), 1); if (n > 8) toast.error("A galaxy has at most 8 stars"); return n > 8 ? 0 : n; }

/** A new star like another one. */
export async function addStar(like: any) {
  const n = room(); if (!n) return; const made = { ...like, ScenarioNo: n, PowerStarId: 1 << (n - 1) }, green = ed.stage.playedIn(like.ScenarioNo) !== like.ScenarioNo, next = [...table().rows, made];
  await change(`Add star ${n}`, green ? given(next, n) : next, () => { write(green ? given(next, n) : next); copyStar(ed.stage, like.ScenarioNo, n); }, { also: starTables(ed.stage, like.ScenarioNo), star: n }); ed.setScenario(n);
}
/** A new green star, to be looked for in the star that is shown. item: the object that becomes it; otherwise one is placed. Its number, or 0. */
export async function addGreenStar(item: any = null): Promise<number> {
  const n = room(); if (!n) return 0; const next = given([...table().rows, newRow(table(), { ScenarioNo: n, ScenarioName: "Green Star", PowerStarId: 1 << (n - 1), ...seeker() })], n);
  await change(`Add green star ${n}`, next, () => { write(next); if (item) item.row.Obj_arg0 = n; }, { also: item ? [item.table] : [], star: n }); return n;
}
/** Deletes a star; the ones after it move up. */
export async function deleteStar(no: number) { await removeStar(ed.game, ed.stage, no); await change(`Delete star ${no}`, table().rows, () => {}); ed.setScenario(Math.min(no, table().rows.length)); }
/** Another kind for a star: a green or hidden one is given by a normal star from now on. */
export async function setStarKind(row: any, kind: string) {
  const green = kind === seeker().PowerStarType, no = row.ScenarioNo, one = { ...row, PowerStarType: kind, ...(green && "PowerStarColor" in row && !row.PowerStarColor ? { PowerStarColor: 2 } : {}) }, all = table().rows.map((r: any) => (r === row ? one : r)), next = isInside(one, !!ed.gle) ? given(all, no) : all;
  await change(`Change star ${no}`, next, () => write(next));
}
