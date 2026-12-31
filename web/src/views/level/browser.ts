// The objects a galaxy can hold, sorted into categories people understand. Used by the
// windows that add an object or change one into another.
import { ed } from "@/app/editor";
import { knownObjects } from "../../../js/data/known-objects.js";
import { databaseObjects, objectInfo } from "../../../js/core/names.js";
import { areaNote } from "../../../js/data/object-notes.js";
import { OWN } from "../../../js/data/own-objects.js";
import { argInfo } from "../../../js/data/fields.js";
import { KIND_HELP } from "../../../js/data/help.js";
import { isSky } from "../../../js/data/object-models.js";
import { gameArchives } from "../../../js/data/archives.js";
import { SECTIONS, groupLabel, groupsNow, groupOf as sortInto } from "../../../js/data/object-groups.js";
import { docOf, docsVersion } from "../../../js/data/object-docs.js";
export { SECTIONS, groupLabel, groupsNow };

/** group: its category. in: every category it is listed under (Custom and scripts are on top of its own). */
export interface Known { kind: string; name: string; title: string; text: string; group: string; in: string[]; count: number; values: any; mine?: boolean; search: string }
const ORDER = ["scripts", "mine", "coins", "stars", "items", "enemies", "people", "travel", "switches", "blocks", "hazards", "moving", "features", "planets", "plants", "bosses", "background", "effects", "gravity", "areas", "camareas", "helpers", "cutscenes", "other", "unknown"];
const groupOf = (kind: string, name: string, known = "") => sortInto(kind, name, { known, sky: kind === "object" && isSky(name), planet: ed.library?.isPlanet(name) });
let cache: { key: string; list: Known[] } | null = null;
export function knownList(): Known[] {
  const game = ed.game, mine = [...game.modFiles, ...[...game.docs.values()].filter((d: any) => d?.dirty && d.path).map((d: any) => d.path.toLowerCase())].filter((p: string) => /^objectdata\/[^/]+\.arc$/.test(p)), key = `${game.id}|${ed.databaseReady}|${!!ed.library?.planets}|${mine.join()}|${game.scripts?.version || 0}|${ed.factory.size}|${docsVersion()}`;
  if (cache?.key === key) return cache.list;
  const seen = new Set<string>(), out: Known[] = [], add = (kind: string, name: string, count: number, values: any, own = false, unknown = false) => {
    const id = `${kind}|${name}`; if (seen.has(id)) return; seen.add(id); const i = objectInfo(name, game.id), n = kind === "area" || kind === "camarea" ? areaNote(name) : null, title = n?.[0] && !i.className ? n[0] : i.title;
    const script = OWN.has(name) && !OWN.get(name)!.off, group = (i as any).own || (script ? "scripts" : groupOf(kind, own ? name.replace(/Own(Sky)?\d*$/, "$1") : name, i.group));
    out.push({ kind, name, title, text: i.notes || n?.[1] || "", group, in: [...new Set([group, ...(script ? ["scripts"] : own ? ["mine"] : []), ...(docOf(name) ? ["edited"] : []), ...(unknown && !i.notes ? ["unknown"] : [])])], count, values, mine: own, search: `${title} ${name} ${kind}`.toLowerCase() });
  };
  // Those of a pack that is off are not in the game.
  for (const [n, o] of OWN) if (!o.off) add("object", n, 0, {});
  for (const n of ownModels()) add("object", n, 0, {}, true);
  for (const o of knownObjects(game.id)) add(o.kind, o.name, o.count, o.values);
  for (const o of databaseObjects(game.id)) { const l = o.list, kind = /AreaObj/i.test(l) ? "area" : /CameraCube/i.test(l) ? "camarea" : /PlanetObj/i.test(l) ? "gravity" : /MapParts/i.test(l) ? "mappart" : "object"; if (!seen.has(`mappart|${o.name}`)) add(kind, o.name, 0, {}); }
  // What is left: objects the game can make that no level uses and nobody wrote about.
  for (const [name, kind] of ed.factory) if (name !== "Mario" && name !== "MarioActor" && !["object", "mappart", "area", "camarea", "gravity"].some((k) => seen.has(`${k}|${name}`))) add(kind, name, 0, {}, false, true);
  // The list of planets of Galaxy 1 has remarks of its makers between the names.
  for (const name of [...(ed.library?.planets?.keys() || []), ...(ed.library?.products?.keys() || [])]) if (/^\w+$/.test(name || "") && !seen.has(`object|${name}`) && !seen.has(`mappart|${name}`)) add("object", name, 0, {}, false, true);
  cache = { key, list: out }; return out;
}
let originals: Set<string> | null = null, originalsOf: any = null;
/** Models the mod adds, that the game does not have. */
export function ownModels(): string[] { const g = ed.game; if (originalsOf !== g) return []; return [...g.docs.values()].filter((d: any) => d?.path && d.files?.length && /^ObjectData\/[^/]+\.arc$/i.test(d.path) && !originals!.has(d.path.toLowerCase())).map((d: any) => d.path.slice(11, -4)).concat([...g.modFiles].filter((p: any) => /^objectdata\/[^/]+\.arc$/.test(p) && !originals!.has(p)).map((p: any) => modName(p))).filter((n, i, a) => a.indexOf(n) === i && !/anim$/i.test(n)); }
const modNames = new Map<string, string>(); const modName = (p: string) => modNames.get(p) || p.slice(11, -4);
export async function readOwnModels() {
  const g = ed.game; if (originalsOf === g && g.modFiles.size === modNames.size) return;
  const own = [...(g.overlay?.files.values() || [])].filter((f: any) => /^objectdata\/[^/]+$/i.test(f.path)).map((f: any) => ({ path: f.path.slice(11) }));
  originals = new Set([...(await g.originalObjects()), ...[...gameArchives(g.id).keys()].map((n) => `objectdata/${n}.arc`)]); originalsOf = g; modNames.clear(); for (const f of own) modNames.set(`objectdata/${f.path.toLowerCase()}`, f.path.replace(/\.arc$/i, "")); cache = null; ed.notify();
}
export function findObjects(q: string, group: string, kinds: string[] | null = null): Known[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), rank = (o: Known) => (o.mine ? 1 : o.group[0] === "=" ? 1.5 : ORDER.indexOf(o.group));
  const list = knownList().filter((o) => (!kinds || kinds.includes(o.kind)) && (!group || o.in.includes(group)) && words.every((w) => o.search.includes(w)));
  return group ? list : list.sort((a, b) => rank(a) - rank(b));
}
/** How many objects each category holds for the words typed. "" is all of them. */
export function countGroups(q: string, kinds: string[] | null = null): Map<string, number> {
  const out = new Map<string, number>(); for (const o of findObjects(q, "", kinds)) { for (const g of o.in) out.set(g, (out.get(g) || 0) + 1); out.set("", (out.get("") || 0) + 1); } return out;
}

// What can be said about an object nobody has described, from the group it is in.
const OF_GROUP: Record<string, string> = {
  mine: "A model you added to the game.", scripts: "Made with one of your scripts. Build the code before playing.", planets: "A piece of ground or a planet to stand on. A planet also needs a gravity field.", features: "An object that reacts to Mario or does something by itself.", items: "Something to pick up and use.", coins: "Something to collect.", stars: "Has to do with Power Stars.", enemies: "An enemy.", bosses: "A boss, or a part of its fight. It usually needs the paths, areas and switches of its own arena.",
  people: "A character. With a message number it talks to Mario.", travel: "Takes Mario somewhere else, or throws him.", switches: "Turns something on, or is part of a puzzle. What it turns on is chosen with its switches.", blocks: "Can be broken, opened or pushed.", hazards: "Hurts Mario.", moving: "A piece of ground that can move along a path or turn.", plants: "Decoration.", background: "Follows the camera, far away behind everything.", effects: "Something that is only seen or heard.",
  helpers: "Not seen in the game: it makes other things work.", cutscenes: "Used by cutscenes.", other: "The game never uses it, so it may not work.",
};
/** The description of an object: what is known about it, or what its group does. */
export function aboutObject(o: Known): { main: string; general: string; known: boolean } {
  const kind = (KIND_HELP as any)[o.kind]?.[1] || "", group = OF_GROUP[o.group] || kind;
  return o.text ? { main: o.text.replace(/\uFFFD/g, "°"), general: ["gravity", "area", "camarea", "mappart"].includes(o.kind) ? kind : "", known: true } : { main: o.in.includes("unknown") ? `${o.group === "other" ? "" : `${group} `}No level of the game uses it and nobody has written what it does, so it may not work.` : group, general: "", known: false };
}
/** Its options that are understood: [name, explanation]. */
export function optionsOf(o: Known): [string, string][] {
  const out: [string, string][] = [], fields = objectInfo(o.name, ed.game.id).fields, bit = ed.game.id === "smg2" ? 2 : 1;
  for (let i = 0; i < 8; i++) {
    const own = argInfo(o.name, i) as any; if (own) { out.push([own[0], own[1] || ""]); continue; }
    const f = fields?.[`Obj_arg${i}`]; if (f?.Name && (!f.Games || f.Games & bit)) out.push([f.Name, (f.Description || "").replace(/\uFFFD/g, "°")]);
  }
  return out;
}
