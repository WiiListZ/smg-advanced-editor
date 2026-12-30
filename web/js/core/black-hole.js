// Black holes: how large one looks, where it swallows what comes in, and how things are drawn to its
// middle. All of it as the game's own code has it, which is the same in both games. How large it looks
// and where it swallows are two different things: many have a small whirl in a very large box.
export const isBlackHole = (name) => name === 'BlackHole' || name === 'BlackHoleCube';
/** The model of the middle is drawn at half the size of the whirl around it. */
export const CORE = 0.5;
const size = (v) => Math.abs(v ?? 1);

/** How many times its models are drawn: option 0 in thousandths. Without it, a round one takes its own scale and one with a box stays at 1. */
export function holeLook(row) { const a = row.Obj_arg0 ?? -1; return a !== -1 ? Math.abs(a) / 1000 : row.name === 'BlackHoleCube' ? 1 : size(row.scale_x); }
/** Where it swallows: { radius } around it, or { half: [x, y, z] } for a box with it in the middle. Of the three scales a round one only reads the first. */
export function holeReach(row) { return row.name === 'BlackHoleCube' ? { half: [row.scale_x, row.scale_y, row.scale_z].map((v) => size(v) * 500) } : { radius: size(row.scale_x) * 500 }; }
/** The values that give it the other shape, keeping how large it looks. */
export function holeAs(row, box) {
  const look = holeLook(row), s = box ? size(row.scale_x) : Math.max(size(row.scale_x), size(row.scale_y), size(row.scale_z)), own = box ? 1 : s;
  return { name: box ? 'BlackHoleCube' : 'BlackHole', scale_x: s, scale_y: s, scale_z: s, Obj_arg0: Math.abs(look - own) < 5e-4 ? -1 : Math.round(look * 1000) };
}

// ---- What is drawn in ------------------------------------------------------------------------------
// The specks of the effect BlackHoleSuction, with the numbers it has in both games: every ten frames
// something appears in the middle that, four times, throws ten specks around at random. Each lives nine
// frames, getting smaller: it goes to the middle, and around it the faster the nearer.
const LIFE = 9, EVERY = 3, RATE = 0.3, SOURCE = 10, SPECKS = 10, AROUND = 600, PULL = 6.5, NEAR = 288.73, SPIN = 8, FAR = 612.42;
/** The effect is drawn at this part of the size of the whirl; a speck is this large (half its side). */
export const EFFECT = 0.8, SPECK = 25 * 0.35, MOST = 80;
export class Suction {
  /** random: numbers from 0 to 1. `at` has x, y, z and size (1 to 0) of `count` specks; z points at the camera. */
  constructor(random = Math.random) { this.random = random; this.at = new Float32Array(MOST * 4); this.specks = []; this.sources = []; this.due = 1; this.tick = 0; this.count = 0; for (let i = 0; i < 30; i++) this.step(); }
  step() {
    if (this.tick++ % EVERY === 0) { this.due += RATE; while (this.due >= 1) { this.due--; this.sources.push(0); } }
    this.specks = this.specks.filter((s) => { if (++s.age >= LIFE) return false; if (s.age) this.#pull(s); return true; });
    for (const age of this.sources) if (age % EVERY === 0) for (let k = 0; k < SPECKS; k++) this.specks.push(this.#speck());
    this.sources = this.sources.map((age) => age + 1).filter((age) => age < SOURCE);
    this.count = Math.min(MOST, this.specks.length);
    for (let i = 0; i < this.count; i++) { const s = this.specks[i]; this.at.set([s.x, s.y, s.z, 1 - s.age / LIFE], i * 4); }
  }
  #speck() { const r = () => this.random() - 0.5, v = [r(), r(), r()], l = Math.hypot(...v) || 1, d = AROUND * this.random(); return { age: 0, x: v[0] / l * d, y: v[1] / l * d, z: v[2] / l * d }; }
  #pull(s) {
    const d = Math.hypot(s.x, s.y, s.z), flat = Math.hypot(s.x, s.y); if (d < 1e-3) return;
    const pull = d > NEAR ? PULL * NEAR * NEAR / (d * d) : PULL, turn = flat > FAR || flat < 1e-3 ? 0 : SPIN * (1 - flat * flat / (FAR * FAR)), { x, y, z } = s;
    s.x += -x / d * pull - (flat ? y / flat : 0) * turn; s.y += -y / d * pull + (flat ? x / flat : 0) * turn; s.z += -z / d * pull;
  }
}

// ---- Mario, swallowed --------------------------------------------------------------------------------
/** Frames until Mario is out of sight, and until he has reached the middle. */
export const HIDDEN = 165, GONE = 180;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return l > 1e-6 ? a.map((v) => v / l) : [0, 0, 0]; };
/** A point turned around an axis of length 1. */
const turned = (p, k, angle) => { const c = Math.cos(angle), s = Math.sin(angle), x = cross(k, p), d = dot(k, p) * (1 - c); return p.map((v, i) => v * c + x[i] * s + k[i] * d); };
const between = (a, b, t) => { const c = Math.max(-1, Math.min(1, dot(a, b))), w = Math.acos(c); if (w < 1e-4 || Math.PI - w < 1e-4) return [...a]; const s = Math.sin(w); return a.map((v, i) => (v * Math.sin((1 - t) * w) + b[i] * Math.sin(t * w)) / s); };
/** Mario from the moment he is caught. hole, from, eye: points; back: where the camera looks from (length 1). */
export class Swallowed {
  constructor({ hole, from, eye, back }) {
    this.hole = hole; this.back = back; this.frame = 0; this.scale = 1; this.rel = from.map((v, i) => v - hole[i]);
    // He goes round an axis that starts beside him, turned to the camera, and ends pointing at it.
    const side = unit(cross(unit(eye.map((v, i) => v - hole[i])), unit(this.rel))), far = -dot(eye.map((v, i) => v - from[i]), back);
    this.axis = unit(turned(this.rel, side, Math.atan(far / (Math.hypot(...this.rel) || 1)))); if (!dot(this.axis, this.axis)) this.axis = [...back];
  }
  get at() { return this.rel.map((v, i) => v + this.hole[i]); }
  get hidden() { return this.frame >= HIDDEN; }
  step() {
    const n = this.frame++, angle = Math.min(0.7, n * 0.0018 * (n < GONE ? Math.sqrt(n / GONE) : 1)), left = Math.max(0, GONE - n);
    this.rel = turned(this.rel, this.axis, angle).map((v) => v * left / (1 + left)); this.axis = between(this.axis, this.back, 0.01); this.scale = Math.max(0.7, 1 - n * 0.002);
  }
}
/** Where the edge of what it swallows is, going from its middle in a direction (length 1, in its own space). */
export function holeEdge(row, dir) { const r = holeReach(row); return r.radius ?? Math.min(...r.half.map((h, i) => (Math.abs(dir[i]) < 1e-6 ? Infinity : h / Math.abs(dir[i])))); }
