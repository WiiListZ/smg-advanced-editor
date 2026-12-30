// Lines with a width on the screen (plain WebGL lines are always one pixel). One material for each
// colour and state, shared by all lines.
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';

const STROKES = new Map(), SCREEN = new THREE.Vector2(1, 1), WIDER = { selected: 1.5, hover: 1.35, faint: 0.5, '': 1, path: 0.65, pathHover: 0.85, pathSelected: 1.0 }; let strokeWidth = 3;
export function stroke(color, state = '') {
  const key = state === 'selected' || state === 'hover' ? state : `${color}|${state}`; let m = STROKES.get(key); if (m) return m;
  const isPath = state.startsWith('path');
  m = new LineMaterial({ color: state === 'selected' ? 0xffb52e : state === 'hover' ? 0xffffff : color, transparent: !isPath, opacity: state === 'faint' ? 0.16 : state || isPath ? 1 : 0.92, depthTest: state !== 'selected', linewidth: strokeWidth * (WIDER[state] ?? 1) }); m.resolution.copy(SCREEN); STROKES.set(key, m); return m;
}
export function setStrokes({ width = strokeWidth, screen = null }) { strokeWidth = width; if (screen) SCREEN.set(...screen); for (const [k, m] of STROKES) { m.linewidth = width * (WIDER[k.includes('|') ? k.split('|')[1] : k] ?? 1); m.resolution.copy(SCREEN); } }
/** Line segments with that width; userData.thin is the same without it, for the pointer to find. */
export function strokes(points, color, state = '') { const l = new LineSegments2(new LineSegmentsGeometry().setPositions(points), stroke(color, state)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); l.userData.thin = new THREE.LineSegments(g); l.raycast = () => {}; return l; }
/** Other points for a line that is already drawn. */
export function restroke(l, points) { l.geometry.dispose(); l.geometry = new LineSegmentsGeometry().setPositions(points); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); l.userData.thin.geometry.dispose(); l.userData.thin.geometry = g; }
/** The segments of a line through these points, end to end. */
export function endToEnd(c) { const out = []; for (let i = 1; i < c.length; i++) out.push(...c[i - 1], ...c[i]); return out.length ? out : [0, 0, 0, 0, 0, 0]; }
