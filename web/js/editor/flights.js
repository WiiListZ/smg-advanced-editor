// Mario on his way through the 3D view: from a launch star or a sling star, as the game flies him or flown by
// hand to make the path (core/flight.js), and as he was recorded while somebody played (core/ghosts.js).
import * as THREE from 'three';
import { flightFrames, isSling, usualFrames } from '../core/flight.js';
import { endToEnd, restroke, strokes } from './strokes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), HALF = 75; // the middle of Mario, above his feet
const STEP = 60, REACH = 6000, BEHIND = 1100, RISE = 0.24, LINE = '#4cc9f0', DEG = Math.PI / 180, JUMP = 1500;
const ANIMS = { start: 'spaceflystart', loop: 'spaceflyloop', end: 'spaceflyend', slingstart: 'spaceflyshortstart', sling: 'spaceflyshort' };

export class Flights {
  constructor(view) { this.view = view; this.job = null; }
  get recording() { return this.job?.kind === 'record' ? this.job : null; }
  get watching() { return this.job?.kind === 'watch' ? this.job : null; }
  get replaying() { return this.job?.kind === 'replay' ? this.job : null; }

  // ---- Mario ---------------------------------------------------------------------------------------------
  async #begin(kind, e, who = 'Mario') {
    this.stop(); const { view } = this, pose = e ? view.poseOf(e) : null, job = this.job = { kind, entry: e, ready: false, sling: !!e && isSling(e.row.name), frame: 0, head: pose ? V(0, 1, 0).transformDirection(pose) : V(0, 1, 0), turn: null, anims: {}, assets: [], group: new THREE.Group(), line: null, before: { position: view.camera.position.clone(), quaternion: view.camera.quaternion.clone(), up: view.fly.up.clone(), target: view.fly.target.clone(), distance: view.fly.distance } };
    const [assets, anims] = await Promise.all([view.library.copies(who), view.library.game.peek('ObjectData/MarioAnime.arc').catch(() => null)]);
    if (this.job !== job) { assets.forEach((a) => a.dispose()); return null; }
    job.assets = assets; for (const a of assets) job.group.add(a.toGroup());
    job.clips = new Map((anims?.files || []).filter((f) => /\.bck$/i.test(f.path)).map((f) => [f.path.toLowerCase().split('/').at(-1).slice(0, -4), f])); for (const [k, name] of Object.entries(ANIMS)) job.anims[k] = job.clips.get(name);
    await view.prepare(assets.flatMap((a) => a.toGroup().children)); if (this.job !== job) { assets.forEach((a) => a.dispose()); return null; }
    view.scene.add(job.group); job.ready = true; return job;
  }
  // He flies head first, face down. t: frames since this animation began.
  #pose(job, at, ahead, down, anim, t, ease = 1) {
    if (ahead.lengthSq() > 1e-6) job.head.lerp(ahead.clone().normalize(), ease); if (job.head.lengthSq() < 1e-4) job.head.copy(ahead); job.head.normalize();
    const y = job.head, z = down.clone().addScaledVector(y, -down.dot(y)); if (z.lengthSq() < 1e-3) z.copy(job.front || V(y.y, y.z, y.x)).addScaledVector(y, -z.dot(y)); z.normalize(); job.front = z.clone();
    job.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); job.group.position.copy(at).addScaledVector(y, -HALF);
    const file = job.anims[anim] || job.anims.loop; if (file && job.playing !== file) { job.assets[0]?.play('bck', file); job.playing = file; } for (const a of job.assets) a.update(t);
  }
  #draw(job, points) {
    const flat = endToEnd(points.map((p) => p.toArray ? p.toArray() : p)); if (job.line) { restroke(job.line, flat); return; }
    const l = job.line = strokes(flat, LINE); l.matrixAutoUpdate = false; l.frustumCulled = false; l.renderOrder = 500; this.view.signs.add(l);
  }
  stop({ back = true } = {}) {
    const job = this.job, { view } = this; if (!job) return; this.job = null; const f = view.fly;
    view.scene.remove(job.group); job.assets.forEach((a) => a.dispose()); if (job.line) { view.signs.remove(job.line); job.line.geometry.dispose(); }
    if (view.tool === job.tool && job.tool) view.setTool(null); f.setFollow(0); f.enabled = true;
    if (job.ready && back) { const b = job.before; f.put(b.position, b.target, b.up); f.distance = b.distance; } view.dirty = true; view.emit('flight', null);
  }
  #tool(job) { job.tool = { type: 'flight', cursor: '', quiet: true }; this.view.setTool(job.tool); this.view.canvas.focus(); this.view.emit('flight', job); }

  // ---- By hand -----------------------------------------------------------------------------------------------
  /** Mario waits at the star and goes where he is flown. */
  async record(e) {
    const job = await this.#begin('record', e); if (!job) return false; const { view } = this, pose = view.poseOf(e), at = V().setFromMatrixPosition(pose), own = V(0, 1, 0).transformDirection(pose);
    const up = view.fly.up.dot(own) > 0.5 ? view.fly.up.clone() : own, was = view.flightOf(e), ahead = was ? V(...was.at(1)).applyMatrix4(e.zm).sub(at) : V(0, 0, -1).applyQuaternion(view.camera.quaternion);
    // Level with the ground at the star: the way up is only a look away.
    ahead.addScaledVector(up, -ahead.dot(up)); if (ahead.lengthSq() < 1) ahead.copy(V(0, 0, 1).transformDirection(pose)).addScaledVector(up, -ahead.dot(up)); ahead.normalize().addScaledVector(up, 0.12);
    Object.assign(job, { flown: [at.clone()], length: 0, land: true, ahead: ahead.clone(), up }); view.fly.setFollow(RISE, at, ahead, BEHIND, up); this.#tool(job); this.#draw(job, [at, at]); return true;
  }
  /** Puts him back at the star. */
  again() { const j = this.recording; if (!j?.ready) return; const at = j.flown[0].clone(); j.flown = [at]; j.length = 0; this.view.fly.setFollow(RISE, at, j.ahead, BEHIND, j.up); this.#draw(j, [at, at]); this.#told(j); this.view.canvas.focus(); }
  /** Goes back along the way flown. */
  back(by = Math.max(250, (this.recording?.length || 0) * 0.02)) {
    const j = this.recording, f = this.view.fly; if (!j?.ready || (j.flown.length < 2 && j.flown[0].distanceTo(f.target) < 1)) return; const at = f.target.clone(); f.velocity.set(0, 0, 0);
    while (by > 0 && j.flown.length) { const to = j.flown.at(-1), d = at.distanceTo(to); if (d > by) { at.lerp(to, by / d); break; } at.copy(to); by -= d; if (j.flown.length === 1) break; j.flown.pop(); }
    f.setFollow(RISE, at); this.#measure(j); this.#draw(j, [...j.flown, at]); this.#told(j);
  }
  #measure(j) { j.length = 0; for (let i = 1; i < j.flown.length; i++) j.length += j.flown[i].distanceTo(j.flown[i - 1]); j.length += j.flown.at(-1).distanceTo(this.view.fly.target); }
  #told(j) { j.told = performance.now(); this.view.emit('flight', j); }
  setLand(on) { const j = this.recording; if (j) { j.land = on; this.#told(j); } }
  /** The way flown so far, in the space of the galaxy, down to the ground when he should land. */
  flown() {
    const j = this.recording; if (!j?.ready) return null; const at = this.view.fly.target.clone(), list = [...j.flown]; if (list.at(-1).distanceTo(at) > 1) list.push(at); if (list.length < 2) return null; let landed = null;
    if (j.land) { landed = this.view.nearestGround(at, REACH, at.clone().sub(list.at(-2)).normalize(), new Set([j.entry.key])); if (landed) list.push(landed.point.clone()); }
    return { points: list.map((p) => p.toArray()), landed: !!landed };
  }

  // ---- As the game does -----------------------------------------------------------------------------------------
  /** Follows the flight of a star that has a path, in its real time. */
  async watch(e) { if (!this.view.flightOf(e)) return false; const job = await this.#begin('watch', e); if (!job) return false; Object.assign(job, { way: this.view.flightOf(e), total: flightFrames(e.row), up: this.view.fly.up.clone() }); this.#draw(job, Array.from({ length: 129 }, (_, i) => V(...job.way.at(i / 128)).applyMatrix4(e.zm))); this.#tool(job); this.#follow(job, true); return true; }
  #follow(job, first = false) {
    const { view } = this, k = Math.min(1, job.frame / job.total), zm = job.entry.zm, at = V(...job.way.at(k)).applyMatrix4(zm), a = V(...job.way.at(Math.max(0, k - 0.006))).applyMatrix4(zm), b = V(...job.way.at(Math.min(1, k + 0.006))).applyMatrix4(zm), ahead = b.sub(a); if (ahead.lengthSq() < 1e-6) ahead.copy(job.head); ahead.normalize();
    // The way up is carried along the curve, so that the picture never turns over at once.
    const up = job.up.addScaledVector(ahead, -job.up.dot(ahead)); if (up.lengthSq() < 1e-3) up.set(ahead.y, ahead.z, ahead.x).addScaledVector(ahead, -up.dot(ahead)); up.normalize();
    const begin = Math.min(90, job.total * 0.2), end = job.total - 70, [anim, t] = job.sling ? (job.frame < 29 ? ['slingstart', job.frame] : ['sling', job.frame - 29]) : job.frame < begin ? ['start', job.frame] : job.frame > end && end > begin ? ['end', job.frame - end] : ['loop', job.frame - begin];
    this.#pose(job, at, ahead, up.clone().negate(), anim, t);
    const way = ahead.clone().multiplyScalar(-1).addScaledVector(up, 0.35), want = at.clone().addScaledVector(way, this.#roomAt(at, way, 950)), look = at.clone().addScaledVector(ahead, 500); job.eye = first ? want : job.eye.lerp(want, 0.2); view.fly.put(job.eye.clone(), look, up);
  }

  // ---- As it was played ---------------------------------------------------------------------------------------------
  /** Shows what was recorded of the player. frames: { pos, rot, scale, frame… } in the space of the galaxy; clip(frame): its animation. from, to: the part that counts. */
  async replay({ frames, clip, luigi = false, from = 0, to = frames.length - 1 }) {
    if (!frames.length) return false; const job = await this.#begin('replay', null, luigi ? 'Luigi' : 'Mario'); if (!job) return false;
    Object.assign(job, { frames, clip, from, to, frame: from, running: true, follow: true, up: V(0, 1, 0) }); this.#tool(job); this.#way(job); this.#show(job, true); return true;
  }
  // The way of the part that counts.
  #way(job) { const out = []; let last = null; for (let i = job.from; i <= job.to; i++) { const p = V(...job.frames[i].pos); if (!last || i === job.to || p.distanceTo(last) >= STEP / 2) { out.push(p); last = p; } } if (out.length < 2) out.push(out[0].clone()); this.#draw(job, out); }
  #show(job, first = false) {
    const { view } = this, f = view.fly, last = job.frames.length - 1, i = Math.min(last, Math.floor(job.frame)), a = job.frames[i], b = job.frames[Math.min(last, i + 1)], at = V(...a.pos), next = V(...b.pos), g = job.group; if (at.distanceTo(next) < JUMP) at.lerp(next, job.frame - i);
    g.position.copy(at); g.scale.set(...a.scale); g.quaternion.setFromEuler(new THREE.Euler(a.rot[0] * DEG, a.rot[1] * DEG, a.rot[2] * DEG, 'ZYX')); const file = job.clips.get(job.clip(a).toLowerCase()) || (job.playing || job.clips.get('wait'));
    if (file && job.playing !== file) { job.assets[0]?.play('bck', file); job.playing = file; } for (const x of job.assets) x.update(a.frame); view.dirty = true; if (!job.follow) return;
    // The camera keeps the side it looks from, and turns over with him where "up" is another way.
    const up = V(0, 1, 0).applyQuaternion(g.quaternion), middle = at.clone().addScaledVector(up, HALF * a.scale[1]); if (first) { job.up.copy(up); f.setFollow(0.1, middle, V(0, 0, 1).applyQuaternion(g.quaternion).addScaledVector(up, -0.1), BEHIND, up); return; }
    const was = job.up.clone(); job.up.lerp(up, 0.12); if (job.up.lengthSq() < 1e-3) job.up.copy(up); job.up.normalize(); const turn = new THREE.Quaternion().setFromUnitVectors(was, job.up); f.setFollow(0.1, middle, V(0, 0, -1).applyQuaternion(view.camera.quaternion).applyQuaternion(turn), f.distance, job.up);
  }
  /** Goes to a frame of the recording. */
  seek(frame) { const j = this.replaying; if (!j?.ready) return; j.frame = Math.max(0, Math.min(j.frames.length - 1, frame)); this.#show(j); this.#told(j); }
  run(on = !this.replaying?.running) { const j = this.replaying; if (!j) return; j.running = on; if (on && (j.frame >= j.to || j.frame < j.from)) j.frame = j.from; this.#told(j); }
  setFollowing(on) { const j = this.replaying; if (!j) return; j.follow = on; if (!on) this.view.fly.setFollow(0); else this.#show(j); this.#told(j); }
  /** Which part counts. */
  setPart(from, to) { const j = this.replaying; if (!j) return; j.from = Math.max(0, Math.min(from, to - 1)); j.to = Math.min(j.frames.length - 1, Math.max(to, j.from + 1)); this.#way(j); this.view.dirty = true; this.#told(j); }

  // How far from Mario the camera can be before something stands between them.
  #roomAt(from, way, far) { const l = way.length(), h = this.view.castRay(from, way.clone(), this.job.skip ??= new Set(this.job.entry ? [this.job.entry.key] : [])); return h && h.d < far * l ? Math.max(180, h.d / l * 0.85) : far; }
  /** dt: seconds. */
  play(dt) {
    const j = this.job, { view } = this; if (!j?.ready || !j.tool) return; if ((j.entry && !view.entries.has(j.entry.key)) || view.tool !== j.tool) { this.stop(); return; }
    if (j.kind === 'replay') { const was = j.frame; if (j.running) { j.frame += dt * 60; const end = was <= j.to ? j.to : j.frames.length - 1; if (j.frame >= end) { j.frame = end; j.running = false; } } if (j.running || j.frame !== was || j.follow) this.#show(j); if (performance.now() - (j.told || 0) > 60 && j.frame !== was) this.#told(j); else if (!j.running && j.frame !== was) this.#told(j); return; }
    if (j.kind === 'watch') { j.frame += dt * 60; if (j.frame > j.total + 25) { this.stop(); return; } this.#follow(j); if (performance.now() - (j.told || 0) > 100) this.#told(j); view.dirty = true; return; }
    const f = view.fly, at = f.target, last = j.flown.at(-1), moving = f.velocity.lengthSq() > 100; j.frame += dt * 60;
    // At once out of a wall, slowly away from Mario again.
    const free = this.#roomAt(at, f.behind(), f.distance), room = Math.min(f.room, f.distance); f.setRoom(free < room ? free : Math.min(free, room + (f.distance - room) * Math.min(1, dt * 3) + 1));
    if (at.distanceTo(last) >= STEP) { j.flown.push(at.clone()); this.#draw(j, j.flown); }
    this.#pose(j, at, moving ? f.velocity : V(), V(0, -1, 0).applyQuaternion(view.camera.quaternion), 'loop', j.frame, Math.min(1, dt * 9));
    if (moving) { this.#measure(j); if (performance.now() - (j.told || 0) > 100) this.#told(j); j.moving = true; } else if (j.moving) { j.moving = false; this.#measure(j); this.#told(j); } view.dirty = true;
  }
  /** How long the game takes for what was flown so far, in frames. */
  frames() { const j = this.recording; return j ? usualFrames(j.entry.row.name, j.length) : 0; }
}
