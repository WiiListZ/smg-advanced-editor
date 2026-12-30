// Zones are shared: two galaxies can place the same one, and a copy of a galaxy still uses those of the original.
// What must change in one galaxy only needs a zone of its own first.
import { hashName, registerNames } from '../formats/bcsv.js';

const PARTS = ['Map', 'Design', 'Sound', 'Light', 'Demo', 'Ghost', 'UseResource', 'ZoneInfo'], low = (s) => String(s).toLowerCase();
const pathOf = (zone, part) => `StageData/${zone}/${zone}${part}.arc`;
/** Is the zone in another galaxy too, or could it be: those on the disc belong to the original galaxies. */
const isOurs = async (game, stage, zone) => low(zone) === low(stage.name) || !(await game.readOriginal(pathOf(zone, 'Map')).catch(() => null));
/** Gives the galaxy copies of these zones, and of those they are placed in, under new names (one undo step). Returns a Map old name → new name; when it is not empty the galaxy has to be opened again. */
export async function ownZones(game, stage, names) {
  const wanted = new Set(), out = new Map(), base = stage.name.replace(/Galaxy$/i, ''), list = await game.list('StageData', false);
  const add = async (name) => { if (wanted.has(name) || (await isOurs(game, stage, name))) return; wanted.add(name); for (const z of stage.zones.values()) if (z.items('zone').some((i) => low(i.row.name) === low(name))) await add(z.name); };
  for (const n of names) await add(n); if (!wanted.size) return out;
  const taken = new Set(list.map((f) => low(f.path))); for (const n of wanted) { let next = `${base}${n}`; for (let i = 2; taken.has(low(next)); i++) next = `${base}${i}${n}`; taken.add(low(next)); out.set(n, next); } registerNames([...out.values()]);
  const copies = []; for (const [from, to] of out) for (const part of PARTS) { const doc = await game.archive(pathOf(from, part)).catch(() => null); if (doc?.files.length) copies.push([doc, game.newArchive(pathOf(to, part)), from, to]); }
  const renamed = (s, from, to) => s.replace(new RegExp(from, 'gi'), to), newName = (n) => [...out].find(([o]) => low(o) === low(n))?.[1], own = [...stage.zones.values()].filter((z) => !out.has(z.name)), rows = own.flatMap((z) => z.items('zone')).filter((i) => newName(i.row.name));
  game.edit('Zones of its own', [stage.scenarioDoc, stage.zoneList, stage.scenarios, ...new Set(rows.map((i) => i.table)), ...copies.map(([, d]) => d)], () => {
    for (const [doc, copy, from, to] of copies) {
      doc.flush(); copy.arc.root = doc.arc.root; copy.arc.folders = doc.arc.folders.map((f) => (typeof f === 'string' ? renamed(f, from, to) : f)); copy.arc.files = doc.files.map((f) => ({ ...f, path: renamed(f.path, from, to), data: f.data.slice() })); copy.tables.clear();
      for (const f of copy.files) if (/stageobjinfo$/i.test(f.path)) { const t = copy.table(f.path); for (const r of t.rows) { const n = newName(r.name); if (n) { r.name = n; t.changed = true; } } }
      if (/UseResource\.arc$/i.test(copy.path)) for (const f of copy.files) { const t = copy.table(f.path); if (t.has('ResourceName')) for (const r of t.rows) { const n = renamed(String(r.ResourceName), from, to); if (n !== r.ResourceName) { r.ResourceName = n; t.changed = true; } } }
    }
    for (const i of rows) i.row.name = newName(i.row.name);
    for (const r of stage.zoneList.rows) r.ZoneName = newName(r.ZoneName) || r.ZoneName;
    // A column of the stars for each zone, by its name.
    const t = stage.scenarios; t.fields = t.fields.map((f) => { const n = newName(f.name); if (!n) return f; for (const r of t.rows) { r[n] = r[f.name]; delete r[f.name]; } return { ...f, name: n, hash: hashName(n) }; });
  });
  return out;
}
