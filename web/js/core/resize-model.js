// Makes a model bigger or smaller: its shape, its animations and its collision, together with the
// versions of it the game shows from far away and its water.
import { j3dSections, parseJ3D } from '../formats/j3d.js';
import { setJoint } from '../formats/j3dedit.js';
import { parseAnim } from '../formats/j3danim.js';
import { buildBCK, copyAnim } from '../formats/j3danim-write.js';
import { buildKCL, parseKCL } from '../formats/kcl.js';

export const VERSIONS = ['Low', 'Middle', 'Water', 'Bloom', 'Indirect'];
/** The other archives that belong to the same object: [name, what it is]. */
export async function versionsOf(game, name) {
  const base = name.replace(/(Low|Middle|Water|Bloom|Indirect|Anim)$/, ''), words = { Low: 'far away', Middle: 'at medium distance', Water: 'its water', Bloom: 'its glow', Indirect: 'its distortions', Anim: 'its animations' }, out = [];
  for (const [end, text] of [['', 'the object itself'], ...Object.entries(words)]) if (base + end !== name && await game.exists(`ObjectData/${base}${end}.arc`)) out.push([base + end, text]);
  return out;
}
const scaleTrack = (t, f) => { if (!t) return; if (t.keys) for (const k of t.keys) { k[1] *= f; k[2] *= f; k[3] *= f; } else t.const *= f; };
export async function resizeModel(game, name, factor) {
  const names = [name, ...(await versionsOf(game, name)).map(([n]) => n).filter((n) => !/Anim$/.test(n))], docs = [];
  for (const n of names) { const d = await game.archive(`ObjectData/${n}.arc`); if (d) { d.flush(); docs.push(d); } }
  game.edit(`Size of ${name}`, docs, () => {
    for (const d of docs) for (const f of d.files) {
      if (/\.b[dm][ld]$/i.test(f.path)) { const m = parseJ3D(f.data); m.joints.forEach((j, i) => { if (j.parent < 0) f.data = setJoint(f.data, i, { scale: j.scale.map((x) => x * factor), translation: j.translation.map((x) => x * factor) }); }); f.data = scaleBounds(f.data, factor); }
      else if (/\.bck$/i.test(f.path)) { const a = copyAnim(parseAnim(f.data)); if (!a.joints[0]) continue; for (let c = 0; c < 3; c++) { a.joints[0].s[c] ||= { const: 1 }; scaleTrack(a.joints[0].s[c], factor); scaleTrack(a.joints[0].t[c], factor); } f.data = buildBCK(a); }
      else if (/\.kcl$/i.test(f.path)) { const k = parseKCL(f.data), n = [...k.valid].filter(Boolean).length, verts = new Float32Array(n * 9), flags = new Uint16Array(n); let at = 0; for (let i = 0; i < k.count; i++) if (k.valid[i]) { for (let c = 0; c < 9; c++) verts[at * 9 + c] = k.verts[i * 9 + c] * factor; flags[at++] = k.flags[i]; } if (n) f.data = buildKCL(verts, flags, { thickness: k.thickness }); }
    }
  });
  return names;
}
// The root joint also holds a radius and a box, which decide when the game stops drawing the object.
// They only ever grow: too large costs nothing, too small makes the object vanish at the screen's edge.
function scaleBounds(data, f) {
  if (f <= 1) return data; const at = j3dSections(data).find((s) => s.magic === 'JNT1').at, out = data.slice(), v = new DataView(out.buffer), root = at + v.getUint32(at + 0xc);
  for (let i = 0; i < 7; i++) v.setFloat32(root + 0x24 + i * 4, v.getFloat32(root + 0x24 + i * 4) * f); return out;
}
