// A game model ready to draw: geometry, textures, materials and the animation it plays by itself.
// Bones are applied on the graphics card (one small texture of matrices), so hundreds of copies of
// an object move for the cost of one.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseJ3D, isJ3D, textureRGBA, jointMatrices, poseMatrices, poseVertices } from '../formats/j3d.js';
import { parseAnim, bckLocal, evalTrack, animFrame } from '../formats/j3danim.js';
import { makeTEV, setTexMatrix } from './tev.js';
import { SPIN, STAR_BITS } from '../data/object-models.js';

const WRAP = [THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.MirroredRepeatWrapping];
const FILTER = [THREE.NearestFilter, THREE.LinearFilter, THREE.NearestMipmapNearestFilter, THREE.LinearMipmapNearestFilter, THREE.NearestMipmapLinearFilter, THREE.LinearMipmapLinearFilter];
const base = (p) => p.split('/').pop().replace(/\.[^.]+$/, '');
const ext = (p) => p.split('.').pop().toLowerCase();

export function makeTexture(t) {
  const x = new THREE.DataTexture(textureRGBA(t), t.width, t.height, THREE.RGBAFormat);
  x.wrapS = WRAP[t.wrapS] ?? THREE.RepeatWrapping; x.wrapT = WRAP[t.wrapT] ?? THREE.RepeatWrapping;
  x.magFilter = t.magFilter === 0 ? THREE.NearestFilter : THREE.LinearFilter; x.minFilter = FILTER[t.minFilter] ?? THREE.LinearFilter;
  x.generateMipmaps = t.minFilter >= 2; x.anisotropy = 4; x.needsUpdate = true; x.name = t.name;
  return x;
}

// What an object does while nobody touches it: the animations of the archive played by default.
const IDLE = ['wait', 'normal', 'move', 'rotate', 'fly', 'swim', 'walk', 'loop', 'on', 'open'];
const KINDS = ['bck', 'btk', 'brk', 'btp', 'bva'];
// Colour, texture and visibility animations of a few frames are not motion: each frame is one look
// of the object (the colours of a Toad, a Luma, a shell), and the game stops at the chosen one.
const isChoice = (f) => new DataView(f.data.buffer, f.data.byteOffset).getInt16(0x2a) <= 10;
// A few short ones do move: the edge of a black hole trembles in six frames.
const QUICK = /^blackhole$/;
const CHOICE = /^(colorchange|texchange|texturechange|color|bodycolor|powerstarcolor)$/;
// Colours an object only has once an animation of its is over: a Grand Star is grey until it has recovered.
const AFTER = { grandstar: { brk: 'recover' } };
// Rosalina's own one is the white light she appears in; Yoshi has open and closed eyes in one model.
const USUAL = { rosetta: { brk: 'normal' }, yoshi: { bva: 'blink' } };
const LAUNCHER_BRK = ['yellow', 'green', 'pink'];
export function idleAnimations(files, name, frame = 0) {
  const out = {}, own = name.toLowerCase();
  for (const e of KINDS) {
    const list = files.filter((f) => ext(f.path) === e && f.data.length > 0x30), key = (f) => base(f.path).toLowerCase(), find = (n) => list.find((f) => key(f) === n), after = AFTER[own]?.[e] && (find('powerstarcolor') || find(AFTER[own][e])), usual = USUAL[own]?.[e] && find(USUAL[own][e]); if (after || usual) { out[e] = after || usual; continue; }
    if (own === 'superspindriver' && e === 'brk') { out[e] = find(LAUNCHER_BRK[frame] || 'yellow') || find('yellow') || null; continue; }
    if (e === 'bva') { out[e] = find(own) || list.find((f) => CHOICE.test(key(f))) || (list.length === 1 ? list[0] : null); continue; }
    const looped = list.filter((f) => (f.data[0x28] === 2 || f.data[0x28] === 4) && !isChoice(f) && !CHOICE.test(key(f)));
    out[e] = (e === 'bck' ? null : list.find((f) => CHOICE.test(key(f)))) || find(own) || IDLE.map(find).find(Boolean) || (e === 'btk' ? looped[0] : null) || null;
  }
  return out;
}

// Mario's texture animations also hold the colours of his clothes with other powers; the game only takes his eyelids from them.
const BLINKS = { Mario: 'EyeLid_v', Luigi: 'EyeLid_v' };
// What the game hides in a model: the star already taken and the bronze one stand in the same place as the golden one.
const UNSEEN = { GrandStar: /^GrandStar(Empty|Bronze)$/ };
// A Power Star holds the empty one that stands for a star already taken: its visibility says which of the two is seen, not the colour.
const EMPTY = { PowerStar: 4 };
export class ModelAsset {
  /** files: the files of the model's archive. skin: { data, material }: another model it takes its look from. */
  constructor(name, files, lights, { modelFile = null, light = 'Strong', frame = 0, size = 1, skin = null } = {}) {
    this.name = name; this.size = size; this.files = files; this.light = light; this.frame = frame; this.spin = SPIN[name] || 0; this.turn = 0;
    const models = files.filter((f) => /^b[dm][ld]$/.test(ext(f.path)) && isJ3D(f.data));
    const main = modelFile || models.find((f) => base(f.path).toLowerCase() === name.toLowerCase()) || models[0];
    if (!main) throw new Error(`${name} has no model`);
    this.file = main; this.model = parseJ3D(main.data); if (skin) { const other = parseJ3D(skin.data), look = other.materials.find((m) => m.name === skin.material); if (look) { this.model.textures = other.textures; this.model.materials = this.model.materials.map((m) => ({ ...look, name: m.name })); } }
    this.lights = lights; this.anims = { bck: null, btk: null, brk: null, btp: null, bva: null };
    this.textures = this.model.textures.map(makeTexture);
    const n = Math.max(1, this.model.drawMatrices.length);
    this.pose = new THREE.DataTexture(new Float32Array(n * 12), 3, n, THREE.RGBAFormat, THREE.FloatType);
    this.draws = [];
    for (const d of this.model.draws) {
      const shape = this.model.shapes[d.shape], mat = this.model.materials[d.material];
      if (!shape || !mat || !shape.count || UNSEEN[name]?.test(mat.name)) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(shape.position, 3));
      g.setAttribute('aMtx', new THREE.BufferAttribute(Float32Array.from(shape.mtx), 1));
      if (shape.normal) g.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3));
      shape.colors.forEach((c, i) => c && g.setAttribute(`aColor${i}`, new THREE.BufferAttribute(c, 4)));
      shape.uvs.forEach((u, i) => u && g.setAttribute(`aUv${i}`, new THREE.BufferAttribute(u, 2)));
      const material = makeTEV(mat, { textures: this.textures, shape, pose: this.pose, lights, kind: light, billboard: shape.matrixType === 1 ? 1 : shape.matrixType === 2 ? 2 : 0 });
      // Order inside the model: solid parts in file order, then see-through ones.
      if (name === 'StarPiece') material.uniforms.uMat.value[0].set(...STAR_BITS[frame % 6], 1);
      this.draws.push({ geometry: g, material, mat, shape, shapeNo: d.shape, hidden: false, order: this.draws.length });
    }
    /** Everything in it always faces the camera. */
    this.flat = this.draws.length > 0 && this.draws.every((d) => d.shape.matrixType === 1);
    this.setPose(null, 0);
    this.#restMesh();
    this.playIdle();
  }
  /** From now on it goes wherever a bone of another model goes. */
  follow(asset, bone) { this.leader = { asset, bone }; this.setPose(null, 0); this.rest.dispose(); this.rest.boundsTree = null; this.#restMesh(); return this; }
  #matrices(local = null) { let m = poseMatrices(this.model, jointMatrices(this.model, local)); const to = this.leader?.asset.jointNow(this.leader.bone); if (to) m = m.map((x) => [0, 4, 8].flatMap((r) => [0, 1, 2, 3].map((c) => to[r] * x[c] + to[r + 1] * x[4 + c] + to[r + 2] * x[8 + c] + (c === 3 ? to[r + 3] : 0)))); return this.size === 1 ? m : m.map((x) => Array.from(x, (v) => v * this.size)); }
  #joints() { const { bck } = this.anims; return jointMatrices(this.model, bck && bck.duration > 1 ? bckLocal(bck, animFrame(bck, this.lastTime || 0)) : null); }
  /** Pairs of points joining every joint to its parent, in the pose shown now. */
  skeleton() { const J = this.#joints(), out = []; this.model.joints.forEach((j, i) => { const p = j.parent < 0 ? null : J[j.parent]; if (p) out.push(p[3], p[7], p[11], J[i][3], J[i][7], J[i][11]); }); return out; }
  #found(name) { return this.model.joints.findIndex((j) => j.name === name); }
  /** Where a bone is now: three rows of four numbers, or null. */
  jointNow(name) { const { bck } = this.anims, l = this.last; if (!l || l.bck !== bck || l.time !== this.lastTime) this.last = { bck, time: this.lastTime, joints: this.#joints() }; return this.last.joints[this.#found(name)] || null; }
  /** How far a bone is moved now, seen from the one before it: [x, y, z]. */
  jointMove(name) { const { bck } = this.anims, i = this.#found(name), j = this.model.joints[i]; return !j ? [0, 0, 0] : bck ? bckLocal(bck, animFrame(bck, this.lastTime || 0))(i, j).translation : j.translation; }
  /** How much lower and higher the bones reach in the pose shown now than in the model as it is made: [bottom, top]. */
  poseShift() { if (!this.anims.bck) return [0, 0]; const reach = (J) => { let lo = Infinity, hi = -Infinity; for (const m of J) { if (m[7] < lo) lo = m[7]; if (m[7] > hi) hi = m[7]; } return [lo, hi]; }, now = reach(this.#joints()), made = (this.made ||= reach(jointMatrices(this.model, null))); return now.map((v, i) => (v - made[i]) * this.size); }
  /** Where a joint is in the pose shown, with its turn and size. */
  jointMatrix(i) { const m = this.#joints()[i]; return m ? new THREE.Matrix4().set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1) : null; }
  jointPosition(i) { const m = this.#joints()[i]; return m ? [m[3], m[7], m[11]] : null; }
  setPose(bck, frame) {
    const m = bck || !this.spin ? this.#matrices(bck ? bckLocal(bck, frame) : null) : (this.still ||= this.#matrices()).map((x) => [...x]), a = this.pose.image.data;
    if (this.turn) { const c = Math.cos(this.turn), s = Math.sin(this.turn); for (const x of m) for (let k = 0; k < 4; k++) { const p = x[k], q = x[8 + k]; x[k] = c * p + s * q; x[8 + k] = c * q - s * p; } }
    m.forEach((x, i) => a.set(x, i * 12));
    if (!m.length) a.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
    this.pose.needsUpdate = true;
    this.currentMatrices = m;
    this.isRestPose = !bck && !this.turn && !this.leader;
    this.poseStamp = (this.poseStamp || 0) + 1;
    return m;
  }
  // The model at rest as one plain mesh: for texture painting, static picking, and collision mapping.
  // Per-draw, per-matrix local bounds are also recorded so animated poses get exact live bounds cheaply.
  #restMesh() {
    const m = this.#matrices(), total = this.draws.reduce((n, d) => n + d.shape.count, 0), pos = new Float32Array(total * 3);
    let at = 0;
    this.pickDraw = [];
    for (const d of this.draws) {
      const s = d.shape; poseVertices({ ...s, normal: null }, m, pos.subarray(at * 3, (at + s.count) * 3), null);
      this.pickDraw.push([at / 3, d]); at += s.count;
      const byMtx = new Map();
      for (let i = 0; i < s.count; i++) {
        const k = s.mtx[i], a = i * 3;
        const x = Number.isFinite(s.position[a]) ? s.position[a] : 0;
        const y = Number.isFinite(s.position[a + 1]) ? s.position[a + 1] : 0;
        const z = Number.isFinite(s.position[a + 2]) ? s.position[a + 2] : 0;
        let b = byMtx.get(k);
        if (!b) { b = [x, y, z, x, y, z]; byMtx.set(k, b); }
        else { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
      }
      d.mtxBounds = [...byMtx].map(([k, b]) => [k, (b[0] + b[3]) * 0.5, (b[1] + b[4]) * 0.5, (b[2] + b[5]) * 0.5, (b[3] - b[0]) * 0.5, (b[4] - b[1]) * 0.5, (b[5] - b[2]) * 0.5]);
    }
    for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) pos[i] = 0;
    // Clockwise on the console: turned round, so that normals point outwards.
    const index = new Uint32Array(total);
    for (let i = 0; i < total; i += 3) { index[i] = i; index[i + 1] = i + 2; index[i + 2] = i + 1; }
    this.rest = new THREE.BufferGeometry();
    this.rest.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rest.setIndex(new THREE.BufferAttribute(index, 1));
    this.rest.computeBoundingBox(); this.rest.computeBoundingSphere();
    if (!total) { this.rest.boundingBox = new THREE.Box3(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50)); this.rest.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80); }
    for (const d of this.draws) d.geometry.boundingSphere = this.rest.boundingSphere;
    this._boundStamp = -1; this._posedStamp = -1;
  }
  #updatePickBounds() {
    const stamp = this.poseStamp || 0;
    if (this._boundStamp === stamp) return;
    this._boundStamp = stamp;
    const hasHidden = this.draws.some((d) => d.hidden || !d.material.visible);
    this._livePick = !this.isRestPose || hasHidden;
    if (!this._livePick) {
      this._pickBox = this.rest.boundingBox;
      this._pickSphere = this.rest.index.count ? this.rest.boundingSphere : null;
      return;
    }
    const m = this.currentMatrices || this.#matrices();
    const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity, any = false;
    for (const d of this.draws) {
      if (d.hidden || !d.material.visible || !d.mtxBounds?.length) continue;
      any = true;
      for (const [k, cx, cy, cz, hx, hy, hz] of d.mtxBounds) {
        const mat = m[k] || m[0] || id;
        const X = mat[0] * cx + mat[1] * cy + mat[2] * cz + mat[3];
        const Y = mat[4] * cx + mat[5] * cy + mat[6] * cz + mat[7];
        const Z = mat[8] * cx + mat[9] * cy + mat[10] * cz + mat[11];
        const HX = Math.abs(mat[0]) * hx + Math.abs(mat[1]) * hy + Math.abs(mat[2]) * hz;
        const HY = Math.abs(mat[4]) * hx + Math.abs(mat[5]) * hy + Math.abs(mat[6]) * hz;
        const HZ = Math.abs(mat[8]) * hx + Math.abs(mat[9]) * hy + Math.abs(mat[10]) * hz;
        if (X - HX < minX) minX = X - HX; if (X + HX > maxX) maxX = X + HX;
        if (Y - HY < minY) minY = Y - HY; if (Y + HY > maxY) maxY = Y + HY;
        if (Z - HZ < minZ) minZ = Z - HZ; if (Z + HZ > maxZ) maxZ = Z + HZ;
      }
    }
    if (!any || !Number.isFinite(minX)) {
      this._pickBox = this.rest.boundingBox;
      this._pickSphere = null;
      return;
    }
    const box = (this._liveBox ||= new THREE.Box3());
    box.min.set(minX, minY, minZ); box.max.set(maxX, maxY, maxZ);
    this._pickBox = box;
    this._pickSphere = box.getBoundingSphere(this._liveSphere ||= new THREE.Sphere());
  }
  get bounds() { return this.pickBox(); }
  pickBox() { this.#updatePickBounds(); return this._pickBox || this.rest.boundingBox; }
  pickSphere() { this.#updatePickBounds(); return this._pickSphere; }
  bvh() { if (!this.rest.boundsTree && this.rest.index.count) this.rest.boundsTree = new MeshBVH(this.rest); return this.rest; }
  /** Raycasts a local-space ray against the currently visible posed triangles (matching what is drawn on screen). */
  raycastLocal(localRay) {
    this.#updatePickBounds();
    if (!this._pickSphere) return null;
    if (!this._livePick) return this.bvh().boundsTree.raycastFirst(localRay, THREE.DoubleSide);
    if (this.turn && !this.anims.bck && !this.leader && !this.draws.some((d) => d.hidden || !d.material.visible)) {
      const c = Math.cos(this.turn), s = Math.sin(this.turn), o = localRay.origin, d = localRay.direction;
      const rot = new THREE.Ray(
        new THREE.Vector3(c * o.x - s * o.z, o.y, s * o.x + c * o.z),
        new THREE.Vector3(c * d.x - s * d.z, d.y, s * d.x + c * d.z).normalize(),
      );
      const hit = this.bvh().boundsTree.raycastFirst(rot, THREE.DoubleSide);
      if (!hit) return null;
      const p = hit.point, n = hit.face.normal;
      return {
        distance: hit.distance,
        point: new THREE.Vector3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z),
        face: { normal: new THREE.Vector3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z) },
      };
    }
    if (this._posedStamp !== this.poseStamp) {
      this._posedStamp = this.poseStamp;
      const m = this.currentMatrices || this.#matrices();
      let total = 0;
      for (const d of this.draws) if (!d.hidden && d.material.visible) total += d.shape.count;
      this._posedCount = total;
      if (total) {
        if (!this._posedPos || this._posedPos.length < total * 3) this._posedPos = new Float32Array(total * 3);
        let at = 0;
        for (const d of this.draws) {
          if (d.hidden || !d.material.visible) continue;
          const s = d.shape;
          poseVertices({ ...s, normal: null }, m, this._posedPos.subarray(at * 3, (at + s.count) * 3), null);
          at += s.count;
        }
        for (let i = 0, n = total * 3; i < n; i++) if (!Number.isFinite(this._posedPos[i])) this._posedPos[i] = 0;
      }
      if (total > 18000) {
        const pos = this._posedPos.subarray(0, total * 3);
        if (!this._posedGeom || this._posedGeom.index.count !== total) {
          this._posedGeom?.dispose();
          const idx = new Uint32Array(total);
          for (let i = 0; i < total; i += 3) { idx[i] = i; idx[i + 1] = i + 2; idx[i + 2] = i + 1; }
          this._posedGeom = new THREE.BufferGeometry();
          this._posedGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          this._posedGeom.setIndex(new THREE.BufferAttribute(idx, 1));
          this._posedGeom.boundsTree = new MeshBVH(this._posedGeom);
        } else {
          this._posedGeom.attributes.position.array = pos;
          this._posedGeom.boundsTree.refit();
        }
      } else if (this._posedGeom) {
        this._posedGeom.dispose(); this._posedGeom = null;
      }
    }
    const total = this._posedCount;
    if (!total) return null;
    if (this._posedGeom) return this._posedGeom.boundsTree.raycastFirst(localRay, THREE.DoubleSide);
    return raycastTriangles(localRay, this._posedPos, total);
  }

  playIdle() {
    const idle = idleAnimations(this.files, this.name, this.frame);
    for (const kind of KINDS) this.play(kind, idle[kind]);
    this.update(0);
  }
  /** run: goes through its frames even when it is only a few looks of the object. */
  play(kind, file, run = false) {
    let a = null;
    if (file) try { a = parseAnim(file.data); a.file = file; a.still = !run && kind !== 'bck' && (kind === 'bva' || (a.duration <= 10 && !QUICK.test(base(file.path).toLowerCase())) || CHOICE.test(base(file.path).toLowerCase())); a.over = !run && AFTER[this.name.toLowerCase()]?.[kind] === base(file.path).toLowerCase(); } catch { a = null; }
    this.anims[kind] = a;
    // Back to the values of the material itself, then the animation takes over.
    for (const d of this.draws) {
      const u = d.material.uniforms, { mat, texMtx, maps } = d.material.userData;
      if (kind === 'btk') mat.texMtx.forEach((t, i) => t && setTexMatrix(texMtx[i], t));
      if (kind === 'brk') { mat.regs.forEach((c, i) => u.uRegs.value[i].set(...c)); mat.konst.forEach((c, i) => u.uKonst.value[i].set(...c)); }
      if (kind === 'btp') for (const [k, no] of maps) u[`uTex${k}`].value = this.textures[no];
    }
    if (kind === 'bck') this.setPose(a, 0);
    if (kind === 'bva') { for (const d of this.draws) d.hidden = false; this.poseStamp = (this.poseStamp || 0) + 1; }
    this.lastTime = null;
  }
  get animated() { return this.spin > 0 || !!this.leader?.asset.animated || KINDS.some((k) => this.anims[k] && !this.anims[k].still && !this.anims[k].over); }
  /** time in frames (60 per second). */
  update(time) {
    const { bck, btk, brk, btp, bva } = this.anims, at = (a) => (a.over ? a.duration : a.still ? Math.min(this.frame, Math.max(0, a.duration)) : animFrame(a, time));
    if (this.lastTime === time) return; this.leader?.asset.update(time);
    this.lastTime = time;
    this.turn = bck && bck.duration > 1 ? 0 : (this.spin * time % 360) * Math.PI / 180;
    if (bck && bck.duration > 1) this.setPose(bck, at(bck)); else if (this.spin || this.leader) this.setPose(null, 0);
    if (bva) {
      const fr = this.name in EMPTY ? Number(this.frame === EMPTY[this.name]) : Math.floor(at(bva));
      for (const d of this.draws) {
        const l = bva.shapes[d.shapeNo], hide = !!l?.length && !l[Math.min(fr, l.length - 1)];
        if (d.hidden !== hide) { d.hidden = hide; this.poseStamp = (this.poseStamp || 0) + 1; }
      }
    }
    if (!btk && !brk && !btp) return;
    for (const d of this.draws) {
      const u = d.material.uniforms, { mat, texMtx, maps } = d.material.userData;
      if (btk) { const fr = at(btk); for (const t of btk.entries) if (t.material === mat.name && mat.texMtx[t.slot]) { const m = mat.texMtx[t.slot]; setTexMatrix(texMtx[t.slot], { ...m, center: t.center }, [evalTrack(t.scale[0], fr, m.scale[0]), evalTrack(t.scale[1], fr, m.scale[1])], evalTrack(t.rotation, fr, m.rotation), [evalTrack(t.translation[0], fr, m.translation[0]), evalTrack(t.translation[1], fr, m.translation[1])]); } }
      if (brk) { const fr = at(brk); for (const [list, target] of [[brk.regs, u.uRegs.value], [brk.konst, u.uKonst.value]]) for (const t of list) if (t.material === mat.name && target[t.index]) { const v = target[t.index]; v.set(evalTrack(t.c[0], fr, v.x), evalTrack(t.c[1], fr, v.y), evalTrack(t.c[2], fr, v.z), evalTrack(t.c[3], fr, v.w)); } }
      if (btp) { const fr = Math.floor(at(btp)); for (const t of btp.entries) if (t.material === mat.name && maps.has(t.slot) && (BLINKS[this.name] ?? mat.name) === mat.name) { const x = this.textures[t.frames[Math.min(fr, t.frames.length - 1)]]; if (x) u[`uTex${t.slot}`].value = x; } }
    }
  }
  /** One copy as plain meshes (model viewer, previews). */
  toGroup() {
    const g = new THREE.Group();
    for (const d of this.draws) { const m = new THREE.Mesh(d.geometry, d.material); m.renderOrder = d.order; m.frustumCulled = false; m.userData.draw = d; m.visible = !d.hidden; g.add(m); }
    return g;
  }
  dispose() {
    for (const d of this.draws) { d.geometry.dispose(); d.material.dispose(); }
    this.textures.forEach((t) => t.dispose()); this.pose.dispose(); this.rest.dispose(); this._posedGeom?.dispose();
  }
}

export function raycastTriangles(ray, pos, vertCount) {
  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  let bestT = Infinity, nx = 0, ny = 1, nz = 0;
  for (let i = 0, n = vertCount * 3; i + 8 < n; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2];
    const e1x = pos[i + 3] - ax, e1y = pos[i + 4] - ay, e1z = pos[i + 5] - az;
    const e2x = pos[i + 6] - ax, e2y = pos[i + 7] - ay, e2z = pos[i + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-12 && det < 1e-12) continue;
    const inv = 1 / det;
    const tx = ox - ax, ty = oy - ay, tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t < 0 || t >= bestT) continue;
    bestT = t;
    nx = e2y * e1z - e2z * e1y; ny = e2z * e1x - e2x * e1z; nz = e2x * e1y - e2y * e1x;
  }
  if (bestT === Infinity) return null;
  const len = Math.hypot(nx, ny, nz) || 1;
  return {
    distance: bestT,
    point: new THREE.Vector3(ox + dx * bestT, oy + dy * bestT, oz + dz * bestT),
    face: { normal: new THREE.Vector3(nx / len, ny / len, nz / len) },
  };
}
