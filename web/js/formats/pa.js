// Collision codes: the .pa table beside every KCL. The codes are the ones of the game's own list.
import { createTable, parseBCSV, buildBCSV, newRow, hashOf } from './bcsv.js';

// [key, colour in the 3D view, what it does, first game that knows it (1 when left out)]
export const FLOOR_CODES = [
  ['Normal', '#8f9aa8', 'Ordinary ground.'], ['Death', '#7f1d1d', 'Touching it costs a life.'], ['Slip', '#7dd3fc', 'Slippery: Mario slides down slopes.'], ['NoSlip', '#94a3b8', 'Never slides, even on steep slopes.'],
  ['DamageNormal', '#f87171', 'Hurts when touched.'], ['Ice', '#a5f3fc', 'Ice: skate with a spin.'], ['JumpLow', '#bef264', 'Bouncy, low jump.'], ['JumpMiddle', '#a3e635', 'Bouncy, medium jump.'], ['JumpHigh', '#65a30d', 'Bouncy, high jump.'],
  ['Slider', '#38bdf8', 'Slide: Mario goes down sitting.'], ['DamageFire', '#ea580c', 'Lava: burns Mario.'], ['JumpNormal', '#84cc16', 'Bouncy surface.'], ['FireDance', '#fb923c', 'Hot ground that makes Mario hop.'], ['Sand', '#fcd34d', 'Sand: slower running.'], ['Glass', '#cffafe', 'Glass.'],
  ['DamageElectric', '#facc15', 'Electric: shocks Mario.'], ['PullBack', '#c084fc', 'Pushes Mario back.'], ['Sink', '#d6a354', 'Quicksand: Mario sinks slowly.'], ['SinkPoison', '#9333ea', 'Poison swamp: Mario sinks and is lost.'], ['Slide', '#0ea5e9', 'Slippery slope.'],
  ['WaterBottomH', '#1d4ed8', 'Bottom of deep water.'], ['WaterBottomM', '#2563eb', 'Bottom of medium water.'], ['WaterBottomL', '#3b82f6', 'Bottom of shallow water.'], ['Wet', '#60a5fa', 'Wet ground.'], ['Needle', '#be123c', 'Spikes.'], ['SinkDeath', '#78350f', 'Quicksand that swallows Mario.'],
  ['Snow', '#f8fafc', 'Snow.'], ['RailMove', '#f0abfc', 'Carries Mario along the path of the object (conveyor).'], ['AreaMove', '#e879f9', 'Carries Mario as set by a move area.'], ['Press', '#dc2626', 'Crushes Mario.'], ['NoStampSand', '#fde68a', 'Sand without footprints.'], ['SinkDeathMud', '#451a03', 'Mud that swallows Mario.'], ['Brake', '#64748b', 'Slows Mario down.'], ['GlassIce', '#e0f2fe', 'Icy glass.'], ['JumpParasol', '#4ade80', 'Bounce on a parasol.'],
  ['Oil', '#3f3f46', 'Oil. No level of the game uses it.', 2], ['NoDig', '#a8a29e', 'The Spin Drill cannot go in here.', 2], ['Lawn', '#16a34a', 'Grass.', 2], ['Cloud', '#ddd6fe', 'Cloud.', 2], ['PressAndNoSlip', '#ef4444', 'Crushes Mario; never slides on it.', 2],
  ['ForceDash', '#f472b6', 'Pushes forward at full speed, like the panels for the rolling ball.', 2], ['DarkMatter', '#3b0764', 'Dark matter: Mario is lost in it.', 2], ['Dust', '#d6d3d1', 'Dust.', 2], ['SnowAndNoSlip', '#dbeafe', 'Snow where Mario never slides.', 2],
].map(([name, color, text, since = 1], value) => ({ value, name, color, text, since }));
export const WALL_CODES = [
  ['Normal', '#8f9aa8', 'Ordinary wall: wall jumps work.'], ['NotWallJump', '#f97316', 'No wall jumps.'], ['NotWallSlip', '#38bdf8', 'Mario does not slide along it.'], ['NotGrab', '#eab308', 'Its edge cannot be grabbed.'], ['GhostThroughCode', '#a78bfa', 'Boo Mario can pass through it.'], ['NotSideStep', '#22c55e', 'No side steps along it.'], ['Rebound', '#ec4899', 'Mario bounces off.'], ['Fur', '#b45309', 'Honeycomb: Bee Mario can climb it.'], ['NoAction', '#475569', 'No action works on it.'],
].map(([name, color, text], value) => ({ value, name, color, text }));
export const SOUND_CODES = ['None', 'Soil', 'Lawn', 'Stone', 'Marble', 'WoodThick', 'WoodThin', 'Metal', 'Snow', 'Ice', 'Shallow', 'Sand', 'Beach', 'Carpet', 'Mud', 'Honey', 'MetalHeavy', 'MarbleSnow', 'MarbleSoil', 'MetalSoil', 'Cloud', 'MarbleBeach', 'MarbleSand']
  .map((name, value) => ({ value, name, since: value > 15 ? 2 : 1, color: ['#94a3b8', '#a16207', '#22c55e', '#9ca3af', '#e5e7eb', '#92400e', '#b45309', '#64748b', '#f8fafc', '#a5f3fc', '#38bdf8', '#fcd34d', '#fde68a', '#be123c', '#78350f', '#f59e0b', '#334155', '#dbeafe', '#ca8a04', '#a16207', '#ddd6fe', '#fef3c7', '#fde047'][value], text: 'Footstep sound.' }));
export const CAMERA_CODES = [{ value: 0, name: 'Blocks the camera', color: '#64748b', text: 'The camera stays in front of it.' }, { value: 1, name: 'Camera goes through', color: '#22d3ee', text: 'The camera may pass through it.' }];
/** The codes a game knows: Galaxy 2 has a few more. */
export const codesIn = (list, game) => list.filter((c) => !(c.since > (game === 'smg1' ? 1 : 2)));
export const CODE_LISTS = { Floor_code: FLOOR_CODES, Wall_code: WALL_CODES, Sound_code: SOUND_CODES, Camera_through: CAMERA_CODES };

export function newPA(rows = [{}]) {
  const fields = [['camera_id', 0xff, 0], ['Sound_code', 0x7f00, 8], ['Floor_code', 0x1f8000, 15], ['Wall_code', 0x1e00000, 21], ['Camera_through', 0x2000000, 25]].map(([name, mask, shift]) => ({ hash: hashOf(name), name, mask, offset: 0, shift, type: 0 }));
  const t = { fields, rows: [], entrySize: 4 };
  t.rows = rows.map((r) => newRow(t, { camera_id: 0xff, ...r }));
  return t;
}
export const isPackedPA = (t) => !!t && t.fields.some((f) => f.name === 'Floor_code' && f.type === 0) && t.fields.some((f) => f.name === 'camera_id');
// The row with these codes, added when the table does not have it.
export function paRow(table, codes) {
  const i = table.rows.findIndex((r) => table.fields.every((f) => r[f.name] === (codes[f.name] ?? 0)));
  if (i >= 0) return i;
  if (table.rows.length >= 0xffff) throw new Error('Too many different surfaces in this collision');
  table.rows.push(newRow(table, codes));
  return table.rows.length - 1;
}
export { parseBCSV as parsePA, buildBCSV as buildPA, createTable };
