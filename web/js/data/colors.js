// The colour of every kind of thing in the 3D view and the lists. Areas are cyan, cameras red and
// gravity green, as level editors for these games have always drawn them; areas with a job that
// matters at a glance (water, death, switches…) have their own.
import { isBlackHole } from '../core/black-hole.js';
export const HOLE_COLOR = '#ff3fa4'; // black holes, and the place where they swallow
export const KIND_COLORS = { object: '#f0a43a', mappart: '#e07b4c', child: '#c9b458', gravity: '#21d321', area: '#4bffff', camarea: '#ff3434', start: '#ffd84a', path: '#a98bff', point: '#a98bff', pos: '#ff8a1f', demo: '#ff8fa3', sound: '#ff7dff', zone: '#c3c8d2', debug: '#b5813a', change: '#9aa77c' };
export const NO_GRAVITY = '#00d6a3';
export const AREA_COLORS = [
  [/^Water|^Ocean/, '#4f7dff', 'Water'], [/^Death|^DarkMatter/, '#ff7a1a', 'Death'], [/^Switch/, '#ffe54b', 'Switches'], [/Light|^Glare|^Bloom|^SimpleBloom/, '#fff2b8', 'Light and glow'], [/Bgm|^Sound|^Audio|SeOff|SeProhibit/, '#c98bff', 'Music and sound'],
  [/Message|Guidance|^Information/, '#9be27a', 'Messages'], [/Camera/, '#ff3434', 'Cameras'], [/Restart|Warp|ChangeStage|ChangeScene/, '#ff8fd0', 'Restart and warps'], [/Gravity/, '#21d321', 'Gravity'],
];
// Strong, distinct path colours: the white borders of the cubes and the lighter colour of a selected path stand out on them.
const pathColors = ['#e03c3c', '#2b82e6', '#28b84a', '#e68a1e', '#9b42e6', '#1cb5c4', '#d9388a', '#c9b31c', '#55b828', '#485ee0', '#d95b38', '#20a884', '#c238c9', '#3399cc', '#b87333', '#7848d9'];
/** The colour of a selected path: every channel raised by `boost`. */
export function pathSelectColor(hex, boost = 0.35) {
  const n = parseInt(String(hex || '#ffffff').replace('#', ''), 16);
  const ch = (s) => Math.min(255, Math.round(((n >> s) & 255) + boost * 255)).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
export function colorOf(kind, row) {
  if (isBlackHole(row?.name)) return HOLE_COLOR;
  if (kind === 'gravity' && /^ZeroGravity/.test(row?.name || '')) return NO_GRAVITY;
  if (kind === 'area') return AREA_COLORS.find(([re]) => re.test(row?.name || ''))?.[1] || KIND_COLORS.area;
  if (kind === 'path') return pathColors[Math.abs(row?.l_id ?? row?.no ?? 0) % pathColors.length];
  return KIND_COLORS[kind] || '#ffffff';
}
