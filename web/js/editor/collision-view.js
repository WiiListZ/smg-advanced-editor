// The collision in the 3D view: every model's surfaces in the colours of what they do, over the models
// or by themselves, and what the tools draw on them (the triangle under the pointer, the selection,
// a shape being drawn).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { collisionColors, linear, typesOf } from './collision-colors.js';
import { isNothing } from './collision-shapes.js';

// A hair nearer than what it covers (the logarithmic depth ignores polygon offset).
const nearer = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <logdepthbuf_fragment>', '#include <logdepthbuf_fragment>\n#if defined( USE_LOGDEPTHBUF )\n gl_FragDepth = max(0.0, gl_FragDepth - 3e-5);\n#endif'); }; return m; };
const SOLID = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
// Over the models: first only the depth of the nearest surface, then its colour, one coat for each pixel.
export const DEPTH = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, transparent: true });
export const OVER = nearer(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false, forceSinglePass: true, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
export const EDGES = nearer(new THREE.MeshBasicMaterial({ color: 0x0b0d12, wireframe: true, transparent: true, opacity: 0.25, depthWrite: false }));
const HOVER = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 });
const FILL = new THREE.MeshBasicMaterial({ color: 0xffdd57, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, depthTest: false }), RIM = new THREE.MeshBasicMaterial({ color: 0xffdd57, wireframe: true, transparent: true, opacity: 0.85, depthTest: false }), DOT = new THREE.MeshBasicMaterial({ color: 0xffdd57, depthTest: false });
const BALL = new THREE.SphereGeometry(1, 12, 8);

export class CollisionView {
  constructor(view) {
    this.view = view; this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.scene.add(this.root, new THREE.AmbientLight(0xffffff, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(1, 2, 1.5); this.scene.add(sun);
    this.marks = { hover: new THREE.Group(), chosen: new THREE.Group(), draft: new THREE.Group() }; view.front.add(...Object.values(this.marks));
    this.look = { opacity: 0.55, edges: true, model: true }; /** Key of the only thing whose collision is shown and touched. */ this.only = null; /** Types that are not shown. */ this.hidden = new Set(); /** What stands out: a function of (type, asset, triangle), or null. */ this.test = null; this.found = 0; this.stamp = 0;
  }
  get on() { const v = this.view; return v.view !== 'models' || (!!v.tool && v.tool.type !== 'flight' && v.tool.type !== 'camera'); }
  /** Colours over the models, not the collision alone. */
  get over() { const v = this.view; return v.tool?.type === 'paint' ? this.look.model : v.view !== 'collision'; }
  setLook(patch) { Object.assign(this.look, patch); OVER.opacity = this.look.opacity; this.layer(); this.view.dirty = true; }
  /** Shows other types, or lets others stand out. */
  setFilter({ hidden = this.hidden, test = this.test } = {}) { this.hidden = hidden; this.test = test; this.stamp++; this.layer(); this.view.dirty = true; }

  /** Colours as they really are, after a change that was not made. */
  repaint() { this.stamp++; this.layer(); this.view.dirty = true; }

  /** One geometry for each collision, made again only for what changed. */
  geometry(asset) {
    const k = this.view.library?.collision(asset); if (!k || !k.verts.length || isNothing(k)) return null;
    let d = asset.kclDraw;
    if (d?.verts !== k.verts) { d?.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(k.verts, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); d = asset.kclDraw = { verts: k.verts, geometry: g }; }
    if (d.flags !== k.flags || d.stamp !== this.stamp) {
      const type = typesOf(asset), old = d.geometry.index, { hidden } = this; d.geometry.setAttribute('color', new THREE.BufferAttribute(d.colors = collisionColors(asset, this.test ? (f, t) => !hidden.has(type(f)) && this.test(type(f), asset, t) : null), 3)); d.found = d.colors.found;
      if (!old || hidden.size || d.partial) { const list = []; for (let t = 0; t < k.count; t++) if ((!k.valid || k.valid[t]) && !hidden.has(type(k.flags[t]))) list.push(t * 3, t * 3 + 1, t * 3 + 2); d.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1)); d.tree = null; d.partial = hidden.size > 0; }
      d.flags = k.flags; d.stamp = this.stamp;
    }
    return d.geometry.index.count ? d.geometry : null;
  }
  layer() {
    // These meshes only borrow what they draw: nothing of theirs has to be freed.
    this.root.clear(); const v = this.view, { on, over } = this; this.root.visible = on; v.root.visible = !on || over; this.found = 0; if (!on || !v.library) return; const seen = new Set();
    const add = (g, m, set, order) => { const x = new THREE.InstancedMesh(g, m, 0); x.instanceMatrix = set.matAttr; x.count = set.list.length; x.frustumCulled = false; x.raycast = () => {}; x.renderOrder = order; this.root.add(x); };
    for (let set of v.instanced.values()) {
      if (set.sky || !set.asset.hasCollision) continue; if (this.only) { const list = set.list.filter(([e]) => e.key === this.only), at = new Float32Array(list.length * 16); list.forEach(([, m], i) => m.toArray(at, i * 16)); set = { asset: set.asset, list, matAttr: new THREE.InstancedBufferAttribute(at, 16) }; } if (!set.list.length) continue; const g = this.geometry(set.asset); if (!g) continue;
      if (over) { add(g, DEPTH, set, 40); add(g, OVER, set, 41); } else add(g, SOLID, set, 40); if (this.look.edges) add(g, EDGES, set, 42);
      if (!seen.has(set.asset)) { seen.add(set.asset); this.found += (set.asset.kclDraw.found || 0) * set.list.length; }
    }
  }
  render(camera) { if (!this.root.visible || !this.root.children.length) return; const r = this.view.renderer; if (this.over) r.clearDepth(); r.render(this.scene, camera); }

  // ---- What is under the pointer -------------------------------------------------------------------
  #tree(asset) { const g = this.geometry(asset); if (!g) return null; const d = asset.kclDraw; return (d.tree ??= new MeshBVH(g)); }
  /** Everything with collision that is shown, or the one thing being edited: { asset, entry, matrix }. */
  *shown() { for (const set of this.view.instanced.values()) if (!set.sky && set.asset.hasCollision) for (const [entry, matrix] of set.list) if (!this.only || entry.key === this.only) yield { asset: set.asset, entry, matrix }; }
  /** The nearest surface under the pointer: { asset, entry, matrix, tri, point, local, normal, d }, or null. */
  pick(ev) {
    const ray = this.view.ray(ev), sphere = new THREE.Sphere(); let best = null;
    for (const x of this.shown()) {
      const g = this.geometry(x.asset); if (!g) continue; sphere.copy(g.boundingSphere).applyMatrix4(x.matrix); if (!ray.intersectsSphere(sphere) || (best && sphere.center.distanceTo(ray.origin) - sphere.radius > best.d)) continue;
      const hit = this.#tree(x.asset).raycastFirst(ray.clone().applyMatrix4(x.matrix.clone().invert()), THREE.DoubleSide); if (!hit) continue;
      const local = hit.point.clone(), point = hit.point.applyMatrix4(x.matrix), d = point.distanceTo(ray.origin); if (!best || d < best.d) best = { ...x, d, point, local, tri: Math.floor(hit.face.a / 3), face: hit.face.normal.clone() };
    }
    if (best) { best.normal = best.face.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(best.matrix)).normalize(); if (best.normal.dot(ray.direction) > 0) best.normal.negate(); }
    return best;
  }
  /** Corners of a triangle in the galaxy. */
  corners(asset, matrix, tri) { const v = this.view.library.collision(asset).verts; return [0, 1, 2].map((k) => new THREE.Vector3(v[tri * 9 + k * 3], v[tri * 9 + k * 3 + 1], v[tri * 9 + k * 3 + 2]).applyMatrix4(matrix)); }

  // ---- Drawn by the tools ----------------------------------------------------------------------------
  #empty(g) { for (const c of [...g.children]) { g.remove(c); if (c.geometry !== BALL) c.geometry.dispose(); } this.view.dirty = true; }
  /** Colours of triangles being painted, before the change is made. */
  tint(asset, tris, color) { const a = asset.kclDraw?.geometry.attributes.color, c = linear(color); if (!a) return; for (const t of tris) for (let k = 0; k < 3; k++) a.setXYZ(t * 3 + k, ...c); a.needsUpdate = true; this.view.dirty = true; }
  /** Triangles of a brush, outlined in white. */
  outline(hit, tris = hit ? [hit.tri] : []) {
    const g = this.marks.hover, key = hit ? `${hit.asset.name}|${hit.entry.key}|${tris.length}|${tris[0]}|${tris.at(-1)}` : ''; if (this.hoverKey === key) return; this.hoverKey = key; this.#empty(g); if (!hit) return;
    const p = []; for (const t of tris) { const [a, b, c] = this.corners(hit.asset, hit.matrix, t); p.push(a, b, b, c, c, a); } const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), HOVER); l.renderOrder = 100; l.frustumCulled = false; g.add(l);
  }
  /** Selected triangles: [{ asset, matrix, tris }]. move: where they are being pulled. */
  choose(groups, move = null) {
    this.#empty(this.marks.chosen); const p = []; for (const x of groups) { const m = move ? move.clone().multiply(x.matrix) : x.matrix; for (const t of x.tris) p.push(...this.corners(x.asset, m, t)); } this.#sheet(this.marks.chosen, p);
  }
  /** A shape being drawn: its corners so far and the triangles it would make, [[a, b, c], …]. */
  draft(points, tris = []) { const g = this.marks.draft; this.#empty(g); this.#sheet(g, tris.flat().map((p) => new THREE.Vector3(...p))); for (const p of points) { const m = new THREE.Mesh(BALL, DOT); m.position.copy(p); m.scale.setScalar(Math.max(this.view.dot ?? 8, p.distanceTo(this.view.camera.position) * 0.006)); m.renderOrder = 101; g.add(m); } }
  #sheet(g, points) { if (!points.length) return; const geo = new THREE.BufferGeometry().setFromPoints(points); for (const [m, order] of [[FILL, 99], [RIM, 100]]) { const x = new THREE.Mesh(geo, m); x.renderOrder = order; x.frustumCulled = false; x.raycast = () => {}; g.add(x); } }
}
