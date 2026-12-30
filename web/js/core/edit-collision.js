// Changes to the collision of the models: what its triangles do, and the triangles themselves.
import { parseKCL, patchKCLFlags, buildKCL } from '../formats/kcl.js';
import { newPA, paRow, buildPA } from '../formats/pa.js';
import { sound, nothing } from '../editor/collision-shapes.js';

const codeTable = (doc, kcl) => { const same = `${kcl.replace(/\.kcl$/i, '')}.pa`; return doc.file(same) ? same : doc.files.find((f) => /\.pa$/i.test(f.path))?.path || same; };
/** Every value of a row, so that a new row with one other code keeps the rest. */
const whole = (table, row, patch) => ({ ...Object.fromEntries(table.fields.map((f) => [f.name, row?.[f.name] ?? (f.name === 'camera_id' ? 0xff : 0)])), ...patch });

/**
 * One undo step over any number of models.
 * jobs: [{ path: archive, kcl: file inside, tris: numbers of triangles,
 *   codes?: (row) => codes to change,  or
 *   shape?: (k, tris, row) => { verts, flags, count, tris } (tris: what is selected afterwards; row(codes): number for new triangles) }]
 * out: takes the selection of each archive afterwards, path → triangles, only for changed shapes.
 */
export async function editCollision(game, label, jobs, merge = null, out = new Map()) {
  const open = [];
  for (const j of jobs) { const doc = await game.archive(j.path); if (!doc?.file(j.kcl)) throw new Error(`${j.path} has no collision`); const pa = codeTable(doc, j.kcl); open.push({ ...j, doc, pa, table: doc.file(pa) ? doc.table(pa) : null }); }
  game.edit(label, open.flatMap((o) => [o.doc, o.table]), () => {
    for (const { doc, pa, kcl, tris, codes, shape } of open) {
      if (!doc.file(pa)) doc.setFile(pa, buildPA(newPA([{}]))); const table = doc.table(pa), k = parseKCL(doc.file(kcl).data), row = (c) => { table.changed = true; return paRow(table, whole(table, null, c)); };
      if (codes) {
        const flags = k.flags.slice(), known = new Map(); for (const t of tris) { if (t >= k.count) continue; const f = flags[t]; if (!known.has(f)) known.set(f, paRow(table, whole(table, table.rows[f], codes(table.rows[f] || {})))); flags[t] = known.get(f); }
        table.changed = true; doc.setFile(kcl, patchKCLFlags({ ...k, flags })); continue;
      }
      const s = sound(k), made = shape(s, [...tris].map((t) => s.index.get(t)).filter((t) => t !== undefined), row), good = sound(made);
      const next = good.count ? good : nothing(); doc.setFile(kcl, buildKCL(next.verts, next.flags, { thickness: k.thickness })); out.set(doc.path, (made.tris || []).map((t) => good.index.get(t)).filter((t) => t !== undefined));
    }
  }, merge);
  return out;
}
