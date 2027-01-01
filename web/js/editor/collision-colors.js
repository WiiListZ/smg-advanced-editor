// What a triangle of a collision is: it points to a row of the .pa table beside the .kcl. In the 3D
// view and in the lists its type is the wall code when it has one, and the ground code otherwise.
import { parsePA, CAMERA_CODES, FLOOR_CODES, SOUND_CODES, WALL_CODES } from '../formats/pa.js';

const spaced = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2');
/** Every type: { key, part, value, title, color, text }. codesIn(SURFACES, game) are those of one game. */
export const SURFACES = [
  ...FLOOR_CODES.map((c) => ({ key: `F${c.value}`, part: 'Floor_code', value: c.value, title: spaced(c.name), color: c.color, text: c.text, since: c.since })),
  ...WALL_CODES.slice(1).map((c) => ({ key: `W${c.value}`, part: 'Wall_code', value: c.value, title: { NotWallJump: 'No wall jumps', NotWallSlip: 'No wall slide', NotGrab: 'No edge to grab', GhostThroughCode: 'Boo passes through', NotSideStep: 'No side steps', Rebound: 'Bounces off', Fur: 'Honeycomb', NoAction: 'No action' }[c.name] || spaced(c.name), color: c.color, text: c.text })),
];
/** The same for the footsteps, which are a code of their own. */
export const STEPS = SOUND_CODES.map((c) => ({ key: `S${c.value}`, part: 'Sound_code', value: c.value, title: spaced(c.name), color: c.color, text: c.value ? `Steps sound as on ${spaced(c.name).toLowerCase()}.` : 'Without a choice the game uses the steps of Soil.', since: c.since }));
export const SURFACE = new Map([...SURFACES, ...STEPS].map((s) => [s.key, s]));
let by = 'surface';
/** What the colours and the lists are about: 'surface' (what it does) or 'steps' (how it sounds). */
export const shownBy = () => by;
export const setShownBy = (v) => { by = v; };
/** What a type changes in the table. Codes given one by one are already that. */
export const codesOfType = (key) => { if (typeof key === 'object') return key; const s = surfaceInfo(key); return s.part === 'Floor_code' ? { Floor_code: s.value, Wall_code: 0 } : { [s.part]: s.value }; };
export const surfaceKey = (row) => (row?.Wall_code ? `W${row.Wall_code}` : `F${row?.Floor_code || 0}`);
export const surfaceInfo = (key) => SURFACE.get(key) || { key, part: { W: 'Wall_code', S: 'Sound_code' }[key[0]] || 'Floor_code', value: Number(key.slice(1)), title: `Unknown ${key.slice(1)}`, color: '#7d8792', text: 'A code the game does not list.' };

/** How a change of surface is called: a type, or some codes. */
export function changeTitle(what) {
  if (typeof what === 'string') return `${surfaceInfo(what).title}${what[0] === 'S' ? ' footsteps' : ''}`; const [part, value] = Object.entries(what)[0];
  if (part === 'camera_id') return value === 0xff ? 'No camera number' : `Camera number ${value}`; if (part === 'Camera_through') return CAMERA_CODES[value]?.name || `Camera ${value}`; if (part === 'Wall_code' && !value) return 'Ordinary walls';
  return changeTitle(`${{ Floor_code: 'F', Wall_code: 'W', Sound_code: 'S' }[part]}${value}`);
}

export function codesOf(asset) {
  if (asset.pa) return asset.pa;
  const f = asset.files.find((x) => /\.pa$/i.test(x.path) && x.path.replace(/\.pa$/i, '').toLowerCase() === asset.kclFile.path.replace(/\.kcl$/i, '').toLowerCase()) || asset.files.find((x) => /\.pa$/i.test(x.path));
  try { asset.pa = f ? parsePA(f.data) : null; } catch { asset.pa = null; }
  asset.paFile = f || null;
  return asset.pa;
}
/** Type of a triangle of a model. */
export function typesOf(asset, as = by) { const rows = codesOf(asset)?.rows || [], steps = as === 'steps', keys = rows.map(steps ? (r) => `S${r.Sound_code || 0}` : surfaceKey); return (flag) => keys[flag] || (steps ? 'S0' : 'F0'); }
export const linear = (hex) => { const h = parseInt(hex.slice(1), 16); return [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((v) => v ** 2.2); };
/** Colour of every corner. test(flag, tri): what stands out in yellow, with the rest dimmed; null for none. */
export function collisionColors(asset, test = null) {
  const k = asset.kcl, type = typesOf(asset), n = k.flags.length, out = new Float32Array(n * 9), cache = new Map(); let found = 0;
  const rgb = (i) => { if (!cache.has(i)) cache.set(i, linear(surfaceInfo(type(i)).color)); return cache.get(i); };
  for (let i = 0; i < n; i++) { let c = rgb(k.flags[i]); if (test) { if (test(k.flags[i], i)) { c = [1, 0.84, 0]; found++; } else c = c.map((v) => v * 0.12); } for (let j = 0; j < 3; j++) out.set(c, i * 9 + j * 3); }
  out.found = found; return out;
}
