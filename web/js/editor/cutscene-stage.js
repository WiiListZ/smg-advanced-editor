// The actors of a cutscene in the 3D view: copies of their models that play what the scene asks for. They
// are only there while the picture of the cutscene is drawn; the level itself is never touched.
import * as THREE from 'three';
import { stateAt } from '../core/cutscene-play.js';
import { animHead } from '../formats/j3danim.js';
import { isBlackHole } from '../core/black-hole.js';
import { isSky } from '../data/object-models.js';

const base = (p) => p.replace(/^.*\//, '').replace(/\.[^.]+$/, '').toLowerCase(), ext = (p) => p.split('.').pop().toLowerCase(), KINDS = ['bck', 'btk', 'brk', 'btp', 'bva'], NONE = new THREE.Matrix4().makeScale(0, 0, 0), V = () => new THREE.Vector3();
const lists = new WeakMap();
/** The animations among files: Map(lower case name → { name, frames, loop, files: { bck, btk, … } }), of the ones that move the body. */
export function animationsOf(files) {
  if (lists.has(files)) return lists.get(files); const out = new Map();
  for (const f of files) { const k = ext(f.path); if (!KINDS.includes(k)) continue; const n = base(f.path); if (!out.has(n)) out.set(n, { name: f.path.replace(/^.*\//, '').replace(/\.[^.]+$/, ''), frames: 0, loop: false, files: {} }); const a = out.get(n); a.files[k] = f; if (k === 'bck' || !a.files.bck) try { const h = animHead(f.data); a.frames = Math.max(k === 'bck' ? 0 : a.frames, h.duration); a.loop = h.loop === 2 || h.loop === 4; } catch { delete a.files[k]; } }
  // One look of the object among several (its colours) is not something it does.
  for (const [n, a] of out) if (!a.files.bck && (a.frames <= 10 || !Object.keys(a.files).length)) out.delete(n);
  lists.set(files, out); return out;
}

// Those that give a star when they are beaten.
const BOSS = /^(Boss[A-Z]\w*|\w+King|Koopa(Vs\d|Lv\d|JrShip|JrRobot|JrCastle)?|DinoPackun\w*|Dodoryu|Polta|SkeletalFishBoss|TombSpider|TripodBoss|StinkBug\w*|(Water|Electric)Bazooka)$/;
export class CutsceneStage {
  constructor(view) {
    this.view = view; this.groups = []; this.pool = new Map(); this.job = null; this.frame = 0; this.loading = false;
    this.moved = new Map(); // who (see whoIs) → matrix: held somewhere else with the pointer, until the scene says so itself
    this.trial = null; // { who, name, from }: somebody tries an animation of theirs, from this moment of performance.now()
  }
  /** Mario is made of several models: all of them are 'mario'. */
  whoIs(m) { return m.who ?? m.id; }
  /**
   * Who acts: [{ entry (or null), model, cues, anims, place(name) → entry of a position or null, base: where its scene is played, home: entry where it is before, only: it is there only in animations of its own,
   * on: { model, joint, axis, off }: held by a bone of another one, off: [x, y, z, turn] away from it; axis: which number of the bone PartsControl says the one of its looks to show, files }].
   * alone: the zone of which nothing else is there. gone: [zone, names of objects that are not there].
   * Those with the same model and the same cues share one copy.
   */
  /** In a scene of one's own: launch and sling stars that wait for a switch are not there yet. */
  later(e) { return !!this.own && e.row.SW_APPEAR >= 0 && /SpinDriver/.test(e.row.name); }
  async load(members, alone = null, gone = null) {
    this.alone = alone; this.gone = gone; const job = this.job = {}, groups = new Map(), free = new Map([...this.pool].map(([k, l]) => [k, [...l]])), { view } = this; this.loading = true;
    for (const m of members) {
      const plays = m.cues.some((c) => c.anim) || !m.entry?.drawn || (members.length <= 40 && m.anims?.size && this.#small(m.entry)) || members.some((o) => o.on && (o.on.model === m.model || o.on.model === m.archive)), own = plays && !isSky(m.model.split('|')[0]) && !(m.entry && isBlackHole(m.entry.row.name)), key = own ? `${m.model}|${JSON.stringify(m.cues, (k, v) => (k === 'row' ? undefined : v))}|${m.on ? JSON.stringify(m.on) : ''}` : null;
      if (!key) { groups.set(m, { members: [m], cues: m.cues, anims: m.anims, sets: null }); continue; } if (!groups.has(key)) groups.set(key, { members: [], cues: m.cues, anims: m.anims, model: m.model, on: m.on || null, sets: [] }); groups.get(key).members.push(m);
    }
    for (const g of groups.values()) {
      if (!g.sets) continue; const [name, look] = g.model.split('|'), n = g.members.reduce((s, m) => s + Math.max(1, m.entry?.copies?.length || 1), 0), spare = free.get(g.model), i = spare ? spare.findIndex((x) => x.room >= n) : -1; let copy = i >= 0 ? spare.splice(i, 1)[0] : null;
      if (!copy) { const assets = await view.library.copies(name, Number(look) || 0, { shared: true }).catch(() => []); if (this.job !== job) { assets.forEach((a) => a.dispose()); return false; } copy = { assets, room: n, sets: assets.map((a) => view.actorSet(a, n)) }; if (!this.pool.has(g.model)) this.pool.set(g.model, []); this.pool.get(g.model).push(copy); }
      g.sets = copy.sets; g.assets = copy.assets; for (const a of copy.assets) a.playing = undefined;
    }
    for (const [k, l] of free) for (const c of l) { this.#drop(c); this.pool.set(k, this.pool.get(k).filter((x) => x !== c)); }
    this.groups = [...groups.values()].sort((a, b) => Number(!!a.on) - Number(!!b.on)); this.loading = false; await Promise.all([...view.warming]); if (this.job !== job) return false; view.dirty = true; return true;
  }
  #drop(c) { c.sets.forEach((s) => this.view.dropSet(s)); c.assets.forEach((a) => a.dispose()); }
  clear() { this.job = null; this.groups = []; for (const l of this.pool.values()) l.forEach((c) => this.#drop(c)); this.pool.clear(); }

  // Characters get a copy that can play anything they know; a planet with an animation stays as it is.
  #small(e) { const r = e.assets?.[0]?.pickSphere?.()?.radius; return !!r && r * Math.max(1, V().setFromMatrixScale(e.world).x) < 900; }
  /** Where a member is at a frame: its matrices, or [] when it is not there. */
  #spots(m, s) {
    if (!s.there || !s.shown || (m.only && !m.anims.has(s.anim?.name))) return []; const held = this.moved.get(this.whoIs(m)), at = (held && { pose: held }) || (s.place && m.place(s.place)) || m.base || null, e = m.entry; if (!at && !e) return m.home ? [m.home.pose] : [];
    if (!at) return e.copies?.length ? e.copies : [e.world]; const p = V(), q = new THREE.Quaternion(), z = V(); at.pose.decompose(p, q, z); return [new THREE.Matrix4().compose(p, q, e ? V().setFromMatrixScale(e.world) : V().setScalar(1))];
  }
  #assetsOf(g, m) { return g.sets?.length ? g.assets : m.entry?.assets || []; }
  /** Where somebody is at a frame: { matrix, box, there }, the box as the model is, before the matrix; or null. */
  whereIs(who, frame) {
    for (const g of this.groups) if (!g.on) for (const m of g.members) if (this.whoIs(m) === who && !m.only) {
      const s = stateAt(g.cues, frame, g.anims), spot = this.#spots(m, { ...s, there: true, shown: true })[0]; if (!spot) return null; const box = new THREE.Box3(); for (const a of this.#assetsOf(g, m)) if (a.bounds && !a.flat) box.union(a.bounds);
      // Somebody who sits or bows in the animation is not as tall as the model.
      if (g.sets?.length && !box.isEmpty()) { this.#play(g, s.anim, frame); const [low, high] = g.assets[0]?.poseShift() || [0, 0], tall = box.max.y - box.min.y; if (Math.abs(low) < tall && Math.abs(high) < tall) { box.min.y += low; box.max.y = Math.max(box.min.y + tall * 0.25, box.max.y + high); } }
      return { matrix: spot, box: box.isEmpty() ? new THREE.Box3(V().set(-60, 0, -60), V().set(60, 160, 60)) : box, there: s.there && s.shown, member: m };
    }
    return null;
  }
  /** Who is under a ray at a frame: { who, member, d, size } or null. The nearest one; one touched exactly comes before one that is only near the pointer. */
  pick(ray, frame) {
    let best = null; const inv = new THREE.Matrix4(), local = new THREE.Ray(), p = V();
    for (const g of this.groups) if (!g.on) {
      const s = stateAt(g.cues, frame, g.anims);
      for (const m of g.members) {
        if (m.entry && (isSky(m.entry.row.name) || isBlackHole(m.entry.row.name))) continue; const assets = this.#assetsOf(g, m);
        for (const spot of this.#spots(m, s)) for (const a of assets) {
          if (a.flat || !a.pickSphere?.() || Math.abs(spot.determinant()) < 1e-12) continue; local.copy(ray).applyMatrix4(inv.copy(spot).invert()); const size = a.pickSphere().radius * V().setFromMatrixScale(spot).x, hit = a.raycastLocal(local), at = hit ? p.copy(hit.point) : size < 900 && local.intersectBox(a.bounds, p); if (!at) continue;
          const d = at.clone().applyMatrix4(spot).distanceTo(ray.origin), rank = hit ? d : d + 1e7; if (!best || rank < best.rank) best = { who: this.whoIs(m), member: m, d, size, rank };
        }
      }
    }
    return best;
  }
  #light(m) { const e = m.elements, k = `${Math.round(e[12])},${Math.round(e[13])},${Math.round(e[14])}`; if (this.lit?.of !== this.view.lighting) this.lit = { of: this.view.lighting, at: new Map() }; if (!this.lit.at.has(k)) this.lit.at.set(k, this.view.lightAt(m)); return this.lit.at.get(k); }
  /** Puts everyone where they are at a frame, for one picture. leave() undoes it. */
  enter() {
    const { view } = this, frame = this.frame, back = this.back = [], write = (set, i, m) => { back.push([set, i, set.matrices.slice(i * 16, i * 16 + 16)]); m.toArray(set.matrices, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; }, gone = new Set();
    // Mario of the start points is not in the scene: the one who acts is.
    // Neither are the stars that come out when a switch says so or a boss of their zone is beaten.
    const cast = new Set(this.groups.flatMap((g) => g.members.map((m) => m.entry))), bosses = new Set(); for (const e of view.entries.values()) if (e.on && BOSS.test(e.row.name)) bosses.add(e.zone);
    for (const e of view.entries.values()) if (e.kind === 'start' || (this.alone && e.zone === this.alone && !isSky(e.row.name)) || (this.gone && e.zone === this.gone[0] && this.gone[1].includes(e.row.name)) || (!cast.has(e) && (this.later(e) || e.row.name === 'GrandStar' || (e.row.name === 'PowerStar' && (e.row.SW_APPEAR >= 0 || bosses.has(e.zone)))))) for (const [set, i] of e.slots || []) write(set, i, NONE);
    for (const g of this.groups) {
      const t = this.trial, s = t && !g.on && g.members.some((m) => this.whoIs(m) === t.who) ? { ...stateAt(g.cues, frame, g.anims), there: true, shown: true, anim: { name: t.name, from: frame - (performance.now() - t.from) * 0.06 } } : stateAt(g.cues, frame, g.anims), mine = g.sets?.length && g.sets.every((x) => x.meshes.every((m) => !m.userData.waiting)), held = g.on ? this.#held(g) : null; let n = 0;
      if (mine && !g.on) this.#play(g, s.anim, frame); if (g.on && !held) continue; if (mine && g.on && g.on.axis === undefined) this.#play(g, s.anim, frame);
      for (const m of g.members) {
        const spots = this.#spots(m, s), slots = m.entry?.slots || []; if (!spots.length && m.entry) gone.add(m.entry);
        if (!mine) { const per = Math.max(1, m.entry?.copies?.length || 1); slots.forEach(([set, i], k) => write(set, i, spots[k % per] || NONE)); continue; }
        for (const [set, i] of slots) write(set, i, NONE);
        for (let spot of spots) { if (held) spot = new THREE.Matrix4().multiplyMatrices(spot, held); const light = this.#light(spot); for (const set of g.sets) { spot.toArray(set.matrices, n * 16); set.light[n] = light; set.sel[n] = 0; } n++; }
      }
      if (mine) for (const set of g.sets) { set.lightAttr.needsUpdate = true; for (const x of set.meshes) { x.count = n; x.instanceMatrix.needsUpdate = true; } }
    }
    this.skies = view.skies; view.skies = (view.skies || []).filter((e) => !gone.has(e)); this.specks = view.holes.specks.children.filter((o) => gone.has(o.userData.entry)); for (const o of this.specks) o.visible = false;
    if (!view.playing) this.#others(frame);
  }
  // Mario's hands and his face are models of their own, held by his bones; one of his bones is only there to say which.
  #held(g) {
    const by = this.groups.find((x) => !x.on && x.assets && (x.model === g.on.model || x.assets[0]?.name === g.on.model))?.assets[0], m = by?.jointNow(g.on.joint); if (!m) return null;
    if (g.on.axis !== undefined) { const list = g.assets?.[0]?.draws || [], look = Math.max(0, Math.min(list.length - 1, Math.floor(0.49 + by.jointMove('PartsControl')[g.on.axis] / 10))); list.forEach((d) => { d.hidden = d.shapeNo !== look; }); for (const d of by.draws) if (/^(Face|Hand)_v/.test(d.mat.name)) d.hidden = true; }
    const to = new THREE.Matrix4().set(...m, 0, 0, 0, 1); return g.on.off ? to.multiply(new THREE.Matrix4().makeRotationY((g.on.off[3] || 0) * Math.PI / 180).setPosition(...g.on.off.slice(0, 3))) : to;
  }
  #others(time) { for (const set of this.view.instanced.values()) if (set.list.length && set.asset.animated) set.asset.update(time); }
  #play(g, anim, frame) {
    for (const asset of g.assets) {
      if (asset.playing !== (anim?.name || '')) {
        asset.playing = anim?.name || ''; asset.playIdle(); const files = anim && (asset === g.assets[0] || asset.files.some((f) => base(f.path) === anim.name)) ? (asset === g.assets[0] ? g.anims : animationsOf(asset.files)).get(anim.name)?.files : null;
        if (files) { for (const k of KINDS) if (files[k]) asset.play(k, files[k], true); }
      }
      asset.update(anim ? Math.max(0, frame - anim.from) : frame);
    }
  }
  leave() {
    for (const [set, i, m] of this.back.reverse()) { set.matrices.set(m, i * 16); for (const x of set.meshes) x.instanceMatrix.needsUpdate = true; } this.back = [];
    for (const g of this.groups) for (const set of g.sets || []) for (const x of set.meshes) x.count = 0; this.view.skies = this.skies; for (const o of this.specks) o.visible = true; if (!this.view.playing) this.#others(this.view.time);
  }
}
