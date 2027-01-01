// Tries a script without the game: the same machine and the same order of things as in the game
// (cpp/LuaObject.cpp), with a pretend object, a pretend player and a flat ground. What cannot be shown,
// such as sounds, coins and effects, goes to the log.
import { LIBS } from "./api.js";
import { Env, Func, Table, Thing, Vec, Vm, framesOf, said } from "./vm.js";
const RAD = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new Vec(x, y, z), copy = (p) => (p ? V(p.x, p.y, p.z) : p), add = (a, b, k = 1) => V(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), mul = (a, k) => V(a.x * k, a.y * k, a.z * k), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = (a) => Math.hypot(a.x, a.y, a.z), unit = (a) => { const n = len(a); return n > 0.0001 ? mul(a, 1 / n) : V(); };
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x), UP = V(0, 1, 0), DOWN = V(0, -1, 0), GALAXY = "TryOutGalaxy";
/** What each hit is called in the script: [event, what onHit says]. */
const HIT = { onSpin: "spin", onStomp: "stomp", onGroundPound: "pound", onStarBit: "star bit" };

/** An object of the pretend level. Its script, if it has one, runs in the Trial. */
class Body {
  constructor(name, { position, rotation, scale } = {}) { this.start = { position: copy(position) || V(), rotation: copy(rotation) || V(), scale: copy(scale) || V(1, 1, 1) }; this.thing = new Thing(name); this.thing.body = this; this.name = name; this.fresh({}); }
  fresh(options) { Object.assign(this, { position: copy(this.start.position), rotation: copy(this.start.rotation), scale: copy(this.start.scale), velocity: V(), visible: true, solid: !!options.solid, removed: false, animation: "", animationFrame: 0, animationLength: 0, animationSpeed: 1, reach: options.touch ?? 100, along: 0, direction: 1, age: 0, touched: false, hidden: new Set() }); }
  get animationLeft() { return Math.max(0, this.animationLength - this.animationFrame); }
  get front() { const { x, y, z } = this.rotation, [sx, cx, sy, cy, sz, cz] = [x, y, z].flatMap((a) => [Math.sin(a * RAD), Math.cos(a * RAD)]); return V(cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy); }
}

/** How strong each shake of the camera is in the game, and the frames it lasts. */
const POWERS = { VeryWeak: 0.08, Weak: 0.2, NormalWeak: 0.5, Normal: 1, NormalStrong: 3, Strong: 6, VeryStrong: 9 }, SHAKE = 25;
export class Trial extends Body {
  /** script: the result of compile() · place: { position, rotation, scale } · args: { name: value } · modules: { name: program } for
   *  require · path: { length, at(distance), loop, points } · kept: what an earlier try kept · onPlay(name) → frames of an animation */
  constructor(script, { place = {}, args = {}, path = null, modules = {}, kept = null, onLog = null, onPlay = null } = {}) {
    super(script.program?.name || "Script", place); Object.assign(this, { script, path, modules, onLog, onPlay, mod: script.info.mod, keeps: kept }); this.args = Object.fromEntries(script.info.args.map((a) => [a.name, args[a.name] ?? a.value])); this.reset();
  }
  reset() {
    this.fresh(this.script.info.options); this.thing.fields = new Table(); this.ground = this.start.position.y;
    Object.assign(this, { frame: 0, time: 0, started: false, returned: false, switchA: false, switchB: false, wasA: false, wasB: false, touching: false, hits: new Set(), log: [], error: "", once: new Set(), tasks: [], mail: [], met: new Set(), others: [], switches: new Set(), onLand: false, pathEnd: false, talking: false, inLevel: true, wasLevel: false, loading: true, camera: { on: false, from: V(0, 400, 1200), at: V(), fovy: 45, turn: 0, turned: 0, turning: 0 }, shakes: new Map(), cutscene: false, demo: 0 });
    this.player = { position: add(this.start.position, V(0, 0, 400)), velocity: V(), life: 3, power: "", visible: true, control: true, onGround: true, spinning: false, pounding: false, swimming: false, dead: false }; this.counts = { coins: 0, purpleCoins: 0, starBits: 0, lives: 4, stars: 10, mission: 1 }; this.buttons = new Set(); this.pressed = new Set(); this.stick = [0, 0];
    this.classes = null; this.vm = new Vm({ trial: this, native: (key) => this.native(key), modules: this.modules, print: (s) => this.say(s), spawn: (t) => this.tasks.push(t) }); if (this.keeps) this.vm.kept = this.keeps; this.env = null; if (!this.script.program) return;
    const p = this.script.program; this.vm.link(p); this.env = new Env(p, this.mod ? undefined : this.thing, this.args); this.go(new Func(p.protos[0], this.env, []), [], "main"); this.loading = false;
    const o = this.script.info.options; if (o.animation) this.play(this, o.animation); if (o.appears === false) this.removed = true;
  }
  say(text) { this.log.push({ time: this.time, text }); if (this.log.length > 300) this.log.shift(); this.onLog?.(text); }
  /** Said a single time: something done on every frame would fill the log. */
  sayOnce(text) { if (!this.once.has(text)) { this.once.add(text); this.say(text); } }

  // ---- The camera
  /** The camera is taken or given back: what is seen gets there in that many seconds. */
  turnCamera(on, seconds) { const c = this.camera; if (c.on !== on) Object.assign(c, { on, turn: c.turn + 1, turned: this.frame, turning: Math.max(0, Math.round((seconds || 0) * 60)) }); }
  /** How far it has got there, from 0 to 1. */
  get cameraWay() { const c = this.camera; return c.turning ? Math.min(1, (this.frame - c.turned) / c.turning) : 1; }
  /** Where the picture of the player is, which a script asks for with camera.position. */
  lookFrom(from, at) { if (!this.camera.on) { this.camera.from = V(from.x, from.y, from.z); this.camera.at = V(at.x, at.y, at.z); } }
  /** A shake that is still going on does not start again; different ones add up. */
  shake(power) { const s = this.shakes.get(power); if (!s || this.frame - s.at >= SHAKE) this.shakes.set(power, { at: this.frame, size: POWERS[power] }); }
  /** How far up the picture is moved now: 1 is half of its height. */
  get shakeNow() {
    let y = 0; for (const s of this.shakes.values()) { const n = this.frame - s.at; if (s.every) { y -= s.size * Math.sin(Math.PI * 2 * (n % s.every) / s.every); continue; } const left = SHAKE - n; if (left > 0) y += s.size * Math.sin(Math.PI * 4 * left / SHAKE) * Math.sin(Math.PI / 2 * left / SHAKE); }
    return y * 30 / 456;
  }

  // ---- What is going on
  has(event) { return this.script.program?.events[event] !== undefined; }
  slot(event) { const at = this.script.program?.events[event], f = at === undefined ? null : this.env.slots[at]; return f instanceof Func ? f : null; }
  ran(task, r) { if (r === "wait") return; task.over = true; if (r !== "over") { this.error = this.vm.text(r.value); this.sayOnce(`Stopped: ${this.error}`); } }
  go(f, values, event) { const t = this.vm.task_(this.thing, f, values, event); this.tasks.push(t); this.ran(t, this.vm.begin(t)); }
  fire(event, ...values) { const f = this.env && this.slot(event); if (f) this.go(f, values, event); }
  fireOnce(event, ...values) { if (!this.tasks.some((t) => t.event === event && !t.over)) this.fire(event, ...values); }
  halt(event) { for (const t of this.tasks) if (t.event === event) t.over = true; }
  turn(on, was, onEvent, offEvent) { if (on === this[was]) return; this[was] = on; this.halt(onEvent); this.halt(offEvent); this.fire(on ? onEvent : offEvent); }
  kill() { if (this.removed) return; this.fire("onRemove"); for (const t of this.tasks) t.over = true; this.mail = []; this.returned = true; this.removed = true; }
  appear() { if (!this.removed) return; const o = this.script.info.options; this.removed = false; if (o.animation) this.play(this, o.animation); Object.assign(this, { age: 0, started: false, touched: false, onLand: false, pathEnd: false }); this.hits.clear(); this.met = new Set(); }

  /** One frame, in the order the game follows. */
  step() {
    if (!this.env) return; if (this.frame || this.started) this.vm.frame++;
    if (!this.removed) { this.goOn(); if (!this.removed) this.mod ? this.ofTheMod() : this.events(); if (!this.removed && !this.mod) { if (this.script.info.options.falls) { if (this.onGround) this.velocity = mul(this.velocity, 0.9); this.velocity = add(this.velocity, DOWN, 1.5); } this.age++; } }
    this.moves(this); for (const b of this.others) if (!b.removed) this.moves(b);
    const p = this.player, floor = this.start.position.y; p.position = add(p.position, p.velocity); if (p.position.y > floor) p.velocity = add(p.velocity, DOWN); else if (p.velocity.y < 0) { p.position = V(p.position.x, floor, p.position.z); p.velocity = V(); } p.onGround = p.position.y <= floor;
    this.pressed.clear(); this.time += 1 / 60; this.frame++;
  }
  goOn() {
    for (const t of [...this.tasks]) if (!t.over && !t.fresh && t.wait) { let r = null; try { if (!this.vm.ready(t)) continue; } catch (e) { r = this.vm.caught(e); t.over = true; } this.ran(t, r || this.vm.run(t)); }
    for (const t of [...this.tasks]) if (!t.over && t.fresh) this.ran(t, this.vm.begin(t)); this.tasks = this.tasks.filter((t) => !t.over);
  }
  ofTheMod() {
    if (!this.started) { this.started = true; this.fire("onStart"); } if (this.inLevel !== this.wasLevel) { this.wasLevel = this.inLevel; if (this.inLevel) this.fire("onLevelStart", GALAXY); else { this.fire("onLevelEnd"); this.halt("onLevelStart"); } } this.fireOnce("onUpdate", 1 / 60);
  }
  events() {
    if (!this.started) { this.started = true; if (this.returned) this.fire("onAppear"); if (this.removed) return; this.fire("onStart"); if (this.removed) return; }
    if (this.has("onSwitchOn") || this.has("onSwitchOff")) this.turn(this.switchA, "wasA", "onSwitchOn", "onSwitchOff"); if (this.has("onSwitchBOn") || this.has("onSwitchBOff")) this.turn(this.switchB, "wasB", "onSwitchBOn", "onSwitchBOff"); if (this.removed) return;
    const before = this.touched; this.touched = !!this.touching; if (this.touched !== before) this.fireOnce(this.touched ? "onTouch" : "onLeave"); if (this.removed) return;
    const hits = [...this.hits]; this.hits.clear(); for (const h of hits) { if (HIT[h]) this.fireOnce(h); if (this.removed) return; this.fireOnce("onHit", HIT[h] || h, undefined); if (this.removed) return; }
    if (this.has("onObjectTouch") || this.has("onObjectLeave")) { const now = new Set(this.others.filter((b) => !b.removed && len(add(b.position, this.position, -1)) < b.reach + this.reach)), old = this.met; this.met = now; for (const b of now) if (!old.has(b)) { this.fire("onObjectTouch", b.thing); if (this.removed) return; } for (const b of old) if (!now.has(b)) { this.fire("onObjectLeave", b.thing); if (this.removed) return; } }
    const ground = this.onGround; if (ground && !this.onLand) this.fireOnce("onLand"); this.onLand = ground; if (this.pathEnd) { this.pathEnd = false; this.fireOnce("onPathEnd"); } if (this.removed) return;
    const mail = this.mail; this.mail = []; for (const m of mail) { this.fire("onMessage", ...m); if (this.removed) return; } this.fireOnce("onUpdate", 1 / 60);
  }
  /** What the game does by itself: speed, landing, the animation. */
  moves(b) {
    if (b.removed) return; const o = b === this ? this.script.info.options : {}; if (!(b.velocity instanceof Vec)) b.velocity = copy(b.velocity); if (len(b.velocity)) b.position = add(b.position, b.velocity); if ((o.falls || o.bumps) && b.position.y < this.ground) { b.position = V(b.position.x, this.ground, b.position.z); b.velocity = V(b.velocity.x, 0, b.velocity.z); }
    if (b.animation && b.animationFrame < b.animationLength) b.animationFrame += b.animationSpeed;
  }
  get onGround() { const o = this.script.info.options; return !!(o.falls || o.bumps) && this.position.y <= this.ground; }
  play(b, name) { b.animation = name; b.animationFrame = 0; const n = b === this ? this.onPlay?.(name) : 0; b.animationLength = n || 60; if (!n && b === this) this.sayOnce(`${name}: the model has no animation with this name`); }
  faceTo(b, to, degrees) {
    let way = add(to, b.position, -1); way = V(way.x, 0, way.z); if (len(way) < 0.01) return true; way = unit(way); let from = b.front; from = unit(V(from.x, 0, from.z)); let there = true; const along = Math.max(-1, Math.min(1, dot(from, way)));
    if (degrees < 180 && len(from) > 0.5 && Math.acos(along) > degrees * RAD) { let side = add(way, from, -along); if (len(side) < 0.001) side = cross(UP, from); side = unit(side); way = add(mul(from, Math.cos(degrees * RAD)), side, Math.sin(degrees * RAD)); there = false; } b.rotation = V(0, Math.atan2(way.x, way.z) / RAD, 0); return there;
  }
  onPath(b) { b.position = copy(this.path.at(b.along)); }
  followPath(b, speed, end) {
    const p = this.path; if (!p) return false; const goal = () => !p.loop && (b.direction > 0 ? b.along >= p.length : b.along <= 0), there = goal(); if (!there || end !== "stop") b.along += speed * b.direction; let done = false;
    if (p.loop) { if (b.along >= p.length || b.along < 0) { done = true; if (end === "stop") b.along = b.along < 0 ? 0 : p.length; else b.along = ((b.along % p.length) + p.length) % p.length; } } else { b.along = Math.max(0, Math.min(p.length, b.along)); done = goal(); }
    this.onPath(b); if (!done) return false; if (end === "back") b.direction *= -1; else if (end === "loop" && !p.loop) b.along = 0; if (b === this && !(there && end === "stop")) this.pathEnd = true; return true;
  }

  // ---- What the game gives
  /** The function of the game under a name, or what stands for it here. A program keeps these for every try it is in: the try is asked to the machine. */
  native(key) {
    const now = (vm) => vm.host.trial; if (Object.hasOwn(KNOWN, key)) { const f = KNOWN[key]; return (vm, a) => f(now(vm), a, vm); }
    if (key.startsWith("kamek.") || key.startsWith("cpp.")) return key in CODE ? (vm, a) => CODE[key](now(vm), a, vm) : (vm) => { now(vm).sayOnce(`${key} works only in the real game`); return /read|address|code/.test(key) ? 0 : undefined; };
    if (key.startsWith("MR.")) return (vm, a) => { const e = vm.entry(key), t = now(vm), shake = key.match(/^MR\.shakeCamera(\w+)/)?.[1]; if (shake in POWERS) t.shake(shake); else if (shake === "Infinity") { const [size, speed] = a.filter((v) => typeof v === "number"); t.shakes.set("on", { at: t.frame, size: size ?? 1, every: 15 / (speed || 1) }); } else if (key.startsWith("MR.stopShakingCamera")) t.shakes.delete("on"); t.sayOnce(t.shown(e.title, a)); return e.x.r ? e.x.r.split(",").map(usual) : undefined; };
    const [lib, name] = key.replace(/=$/, "").split("."), x = LIBS[lib]?.[name]; if (!x || x.fn || lib === "math") return undefined;
    if (x.t) return lib === "player" ? (vm, a) => { const p = now(vm).player; if (key.endsWith("=")) p[name] = a[0]; else { const v = p[name]; return v === undefined ? usual(x.t) : isPlace(v) ? copy(v) : v; } } : () => usual(x.t);
    const often = /^(self\.loopSound|sound\.loop|music\.volume|cutscene\.isPart)$/.test(key), wait = x.wait;
    return (vm, a) => { const t = now(vm); t[often ? "sayOnce" : "say"](t.shown(`${lib}${lib === "self" ? ":" : "."}${name}`, lib === "self" ? a.slice(1) : a)); if (wait) { const s = a.find((v) => typeof v === "number"); vm.sleep(s ?? 0); } return x.r ? usual(x.r) : undefined; };
  }
  shown(title, a) { return `${title}(${a.filter((v) => v !== undefined).map((v) => (typeof v === "string" ? `"${v}"` : this.vm.text(v))).join(", ")})`; }
  others_(name, dead = true) { return [...(this.mod ? [] : [this]), ...this.others].filter((b) => (name === undefined || b.name === name) && (dead || !b.removed)); }
}
const isPlace = (v) => !!v && typeof v === "object" && "x" in v && "z" in v;
const usual = (r) => ({ num: 0, bool: false, str: "", vec: V(), tab: new Table() })[r];
const list = (things) => { const t = new Table(); things.forEach((x, i) => t.set(i + 1, x)); return t; }, spot = (p) => (p instanceof Thing ? p.body.position : p), glide = (key, from = (b, v) => v) => (t, [o, v, seconds, how], vm) => { const b = o.body, a = b[key], to = from(b, v); vm.glide(seconds, how !== "steady", (p) => { b[key] = p >= 1 ? to : add(a, add(to, a, -1), p); }); };
const put = (key) => (t, [o, v]) => { o.body[key] = v; }, get = (key) => (t, [o]) => (isPlace(o.body[key]) ? copy(o.body[key]) : o.body[key]), P = (t) => t.player, times = (key, title) => (t, [n]) => { t.counts[key] += n; t.say(`${title}: +${t.vm.text(n)}`); };
const KNOWN = {
  // Everywhere
  wait: (t, [s], vm) => vm.sleep(s), waitUntil: (t, [f], vm) => vm.until(f), every: (t, [s], vm) => { const n = framesOf(s); return n <= 1 || (vm.frame > 0 && vm.frame % n === 0); }, stop: (t, [h]) => { if (h.task?.main === h) h.task.over = true; }, "os.clock": (t) => t.time, "os.time": () => Math.floor((Date.now() - Date.UTC(2000, 0, 1)) / 1000),
  // The object
  "self.name": get("name"), "self.position": get("position"), "self.position=": put("position"), "self.rotation": get("rotation"), "self.rotation=": put("rotation"), "self.scale": get("scale"), "self.scale=": put("scale"), "self.velocity": get("velocity"), "self.velocity=": put("velocity"), "self.up": () => UP, "self.front": get("front"), "self.time": (t, [o]) => o.body.age / 60,
  "self.touch": get("reach"), "self.touch=": put("reach"), "self.touched": get("touched"), "self.onGround": (t, [o]) => !!o.body.onGround, "self.onWall": () => false, "self.carriesPlayer": (t, [o]) => o.body.solid && o.body.touched, "self.switchA": (t, [o]) => !!o.body.switchA, "self.switchB": (t, [o]) => !!o.body.switchB, "self.switchA=": put("switchA"), "self.switchB=": put("switchB"), "self.visible": get("visible"), "self.visible=": put("visible"), "self.solid": get("solid"), "self.solid=": (t, [o, v]) => { if (t.script.info.options.solid || o.body !== t) o.body.solid = v; }, "self.removed": get("removed"), "self.asleep": () => false,
  "self.hasPath": (t) => !!t.path, "self.pathLength": (t) => t.path?.length || 0, "self.pathPosition": (t, [o]) => (t.path ? o.body.along : 0), "self.pathPosition=": (t, [o, v]) => { if (t.path) { o.body.along = Math.max(0, Math.min(t.path.length, v)); t.onPath(o.body); } }, "self.pathPoints": (t) => (t.path ? t.path.points ?? 4 : 0),
  "self.pathPoint": (t, [o, n]) => { const c = t.path ? t.path.points ?? 4 : 0; return n >= 1 && n <= c ? copy(t.path.at((n - 1) * t.path.length / (t.path.loop ? c : c - 1))) : copy(o.body.position); }, "self.pathPlace": (t, [o, d]) => (t.path ? copy(t.path.at(Math.max(0, Math.min(t.path.length, d)))) : copy(o.body.position)), "self.followPath": (t, [o, speed, end]) => t.followPath(o.body, speed, end), "self.travelPath": (t, [o, speed], vm) => { const b = o.body; if (t.path && !t.path.loop && b.along >= t.path.length) b.along = 0; vm.until(() => t.path && speed > 0 ? !t.followPath(b, speed, "stop") : null); },
  "self.animation": get("animation"), "self.animationFrame": get("animationFrame"), "self.animationFrame=": put("animationFrame"), "self.animationSpeed": get("animationSpeed"), "self.animationSpeed=": put("animationSpeed"), "self.pointed": () => false, "self.talking": get("talking"),
  "self.moveTo": glide("position"), "self.moveBy": glide("position", (b, v) => add(b.position, v)), "self.turnTo": glide("rotation"), "self.turnBy": glide("rotation", (b, v) => add(b.rotation, v)), "self.scaleTo": glide("scale"),
  "self.play": (t, [o, n]) => t.play(o.body, n), "self.playAndWait": (t, [o, n], vm) => { const b = o.body; t.play(b, n); vm.until(() => (b.animation === n && b.animationLeft > 0 ? true : null)); }, "self.isPlaying": (t, [o, n]) => o.body.animation === n && o.body.animationLeft > 0, "self.hasAnimation": (t, [o, n]) => !t.onPlay || !!t.onPlay(n), "self.jointPosition": (t, [o]) => copy(o.body.position), "self.showPart": (t, [o, n]) => { o.body.hidden.delete(n); }, "self.hidePart": (t, [o, n]) => { o.body.hidden.add(n); },
  "self.distanceToPlayer": (t, [o]) => len(add(P(t).position, o.body.position, -1)), "self.isNearPlayer": (t, [o, d]) => len(add(P(t).position, o.body.position, -1)) < d, "self.distanceTo": (t, [o, p]) => len(add(spot(p), o.body.position, -1)), "self.isNear": (t, [o, p, d]) => len(add(spot(p), o.body.position, -1)) < d,
  "self.moveTowards": (t, [o, p, step]) => { const b = o.body, to = spot(p), way = add(to, b.position, -1), n = len(way); if (n <= step) { b.position = copy(to); return true; } b.position = add(b.position, way, step / n); return false; }, "self.faceTo": (t, [o, p]) => { t.faceTo(o.body, spot(p), 180); }, "self.facePlayer": (t, [o]) => { t.faceTo(o.body, P(t).position, 180); }, "self.turnTowards": (t, [o, p, d]) => t.faceTo(o.body, spot(p), d), "self.jump": (t, [o, n]) => { const b = o.body; b.velocity = V(b.velocity.x, n, b.velocity.z); b.position = add(b.position, UP, 0.01); },
  "self.hurtPlayer": (t, [o, how]) => { P(t).life = Math.max(0, P(t).life - 1); t.say(`The player is hurt (${how})`); }, "self.dropStar": (t) => t.say("The Power Star appears"), "self.talk": (t, a, vm) => { if (!t.script.info.options.talk) return vm.sleep(0); t.say(`Says "${t.script.info.options.talk}"`); t.talking = true; let n = 120; vm.until(() => (--n > 0 ? true : ((t.talking = false), null))); }, "self.canTalk": (t, [o]) => { const near = len(add(P(t).position, o.body.position, -1)) < 500 && t.pressed.has("A"); if (near) t.say(`Says "${t.script.info.options.talk}"`); return near; },
  "self.send": (t, [o, name, value]) => post(t, o.body, name, value), "self.appear": (t, [o]) => (o.body === t ? t.appear() : (o.body.removed = false)), "self.remove": (t, [o]) => { if (o.body.removed) return; t.say(o.body === t ? "Removed" : `${o.body.name}: removed`); if (o.body === t) t.kill(); else o.body.removed = true; },
  // The player
  "player.position=": (t, [v]) => { P(t).position = v; }, "player.center": (t) => add(P(t).position, UP, 75), "player.rotation": (t) => { const w = add(t.position, P(t).position, -1); return V(0, Math.atan2(w.x, w.z) / RAD, 0); }, "player.up": () => UP, "player.front": (t) => { const w = add(t.position, P(t).position, -1); return len(V(w.x, 0, w.z)) > 0.01 ? unit(V(w.x, 0, w.z)) : V(0, 0, 1); }, "player.visible=": (t, [v]) => { P(t).visible = v; }, "player.velocity=": (t, [v]) => { P(t).velocity = v; }, "player.rising": (t) => P(t).velocity.y > 0,
  "player.jump": (t, [n]) => { P(t).velocity = V(0, n, 0); t.say(`The player is thrown up: ${t.vm.text(n)}`); }, "player.throw": (t, [v]) => { P(t).velocity = v; t.say(`The player is thrown: ${t.vm.text(v)}`); }, "player.push": (t, [v]) => { P(t).position = add(P(t).position, v); }, "player.heal": (t, [n]) => { P(t).life += n; t.say("The player gets life back"); }, "player.kill": (t) => { P(t).dead = true; t.say("The player loses"); }, "player.become": (t, [p]) => { P(t).power = p === "normal" ? "" : p; t.say(`The player becomes "${p}"`); }, "player.is": (t, [p]) => (P(t).power || "normal") === p, "player.losePower": (t) => { P(t).power = ""; t.say("The player loses the power"); },
  // The level
  ...Object.fromEntries(["coins", "purpleCoins", "starBits", "lives", "stars", "mission"].map((k) => [`game.${k}`, (t) => t.counts[k]])), "game.galaxy": () => GALAXY, "game.language": () => "UsEnglish", "game.isGalaxy": (t, [n]) => n === GALAXY, "game.addCoins": times("coins", "Coins"), "game.addStarBits": times("starBits", "Star Bits"), "game.addLives": times("lives", "Lives"),
  "switches.isOn": (t, [n]) => t.switches.has(n), "switches.turnOn": (t, [n]) => { t.switches.add(n); t.say(`Switch ${n} on`); }, "switches.turnOff": (t, [n]) => { t.switches.delete(n); t.say(`Switch ${n} off`); },
  "objects.find": (t, [n]) => t.others_(n)[0]?.thing, "objects.count": (t, [n]) => t.others_(n, false).length, "objects.all": (t, [n]) => list(t.others_(n).map((b) => b.thing)), "objects.near": (t, [p, d, n]) => { const at = spot(p), far = (b) => len(add(b.position, at, -1)); return list(t.others_(n, false).filter((b) => b.thing !== p && far(b) <= d).sort((a, b) => far(a) - far(b)).map((b) => b.thing)); },
  "objects.prepare": (t, [n, count]) => { if (!t.loading) return t.sayOnce(`objects.prepare("${n}") works at the top of a script only`); for (let i = 0; i < Math.min(count, 100); i++) { const b = new Body(n); b.removed = true; t.others.push(b); } }, "objects.make": (t, [n, place, angles]) => { const b = t.others.find((x) => x.name === n && x.removed); if (!b) return void t.sayOnce(t.others.some((x) => x.name === n) ? `objects.make: every ${n} that was prepared is already there` : `objects.make: ${n} was not prepared. Write objects.prepare("${n}") at the top`); b.start.position = place; b.start.rotation = angles || b.start.rotation; b.fresh({}); t.say(`${n} appears at ${t.vm.text(place)}`); return b.thing; },
  "objects.tell": (t, [name, value]) => { t.say(t.shown("objects.tell", [name, value])); post(t, t, name, value); },
  "world.ground": (t, [p, depth]) => (p.y >= t.ground && p.y - t.ground <= depth ? V(p.x, t.ground, p.z) : undefined), "world.ray": (t, [a, b]) => { const k = (t.ground - a.y) / (b.y - a.y); return a.y >= t.ground && b.y < t.ground ? V(a.x + (b.x - a.x) * k, t.ground, a.z + (b.z - a.z) * k) : undefined; }, "world.gravity": () => DOWN,
  // What is seen and heard
  "camera.position": (t) => t.camera.from, "camera.front": (t) => unit(add(t.camera.at, t.camera.from, -1)), "camera.shake": (t, [how]) => { t.shake({ weak: "Weak", strong: "Strong" }[how] || "Normal"); t.say(t.shown("camera.shake", [how])); }, "camera.look": (t, [from, at, s]) => { t.turnCamera(true, s); Object.assign(t.camera, { from, at }); t.say(t.shown("camera.look", [from, at, s])); }, "camera.move": (t, [from, at, s, how], vm) => { const c = t.camera, a = c.from, b = c.at; t.say(t.shown("camera.move", [from, at, s])); if (!c.on) { t.turnCamera(true, s); Object.assign(c, { from, at }); return vm.sleep(s); } vm.glide(s, how !== "steady", (p) => { c.from = add(a, add(from, a, -1), p); c.at = add(b, add(at, b, -1), p); }); }, "camera.back": (t, [s]) => { if (t.camera.on) t.say("The camera goes back to the player"); t.turnCamera(false, s); }, "camera.zoom": (t, [n]) => { t.camera.fovy = n; },
  "cutscene.active": (t) => t.cutscene, "cutscene.start": (t, [how]) => { if (t.cutscene) return false; t.cutscene = true; t.say(t.shown("cutscene.start", [how])); return true; }, "cutscene.stop": (t) => { if (t.cutscene) t.say("The cutscene ends"); t.cutscene = false; }, "screen.message": (t, [s]) => t.say(`On the screen: "${s}"`),
  "remote.held": (t, [b]) => t.buttons.has(b), "remote.pressed": (t, [b]) => t.pressed.has(b), "remote.stickX": (t) => t.stick[0], "remote.stickY": (t) => t.stick[1], "remote.shaken": (t) => P(t).spinning, "remote.motion": () => DOWN, "music.playing": () => true,
};
function post(t, b, name, value) { if (b === t) { if (t.has("onMessage") && !t.removed) t.mail.push([name, value, t.thing]); } else t.say(`${b.name} receives "${name}"`); }
// The C++ of the game is not here: classes and memory are tables, so that a script goes on as far as it can.
const native = (title, call) => new Func(null, null, null, { key: title, x: { r: "any" }, title, spec: [], skip: 0, call: (vm, a) => call(a, vm) }), only = (t, key) => t.sayOnce(`${key} works only in the real game`), nameOf = (c) => (typeof c === "string" ? c : c instanceof Table ? c.said : "") || "";
const create = (key) => (t, a, vm) => { only(t, key); const c = a[0], o = new Table(), first = a[1]; o.set(0, 0); if (c instanceof Table) { const meta = new Table(); meta.set("__index", c); o.meta = meta; const build = vm.look(c, "construct"); if (build instanceof Func) vm.invoke(build, [o, ...a.slice(1)]); } else if (first instanceof Table) for (let i = 1; i <= first.length; i++) o.set(i - 1, first.get(i)); else if (first !== undefined) o.set(0, first); else if (/\[/.test(nameOf(c))) for (let i = 0, n = Number(/\[(\w+)\]/.exec(c)?.[1]) || 0; i < Math.min(n, 4096); i++) o.set(i, 0); return o; };
const int = (bits, signed) => (t, [x]) => { const m = 2 ** bits, n = (((Math.trunc(typeof x === "boolean" ? +x : +x || 0)) % m) + m) % m; return signed && n >= m / 2 ? n - m : n; };
const CODE = {
  "cpp.class": (t, [name]) => { only(t, "cpp.class"); const c = new Table(), [own, from] = name.split(/\s+:\s+/), parent = from && t.classes?.get(from.trim()); c.said = own.trim(); (t.classes ||= new Map()).set(c.said, c); if (parent) { const m = new Table(); m.set("__index", parent); c.meta = m; } return c; }, "cpp.object": (t, [n]) => t.say(`${n} can be placed in the levels`), "cpp.new": create("cpp.new"), "cpp.temp": create("cpp.temp"), "cpp.static": create("cpp.static"), "cpp.newIn": (t, a, vm) => create("cpp.newIn")(t, a.slice(2), vm), "cpp.tie": () => {}, "cpp.delete": () => {}, "cpp.cast": (t, [, o]) => o, "cpp.fn": (t, [n]) => native(String(n), () => only(t, String(n))), "cpp.text": (t, [s]) => (typeof s === "string" ? s : ""), "cpp.chars": (t, [s]) => { const o = new Table(); String(s ?? "").split("").forEach((c, i) => o.set(i, c.charCodeAt(0))); o.set(String(s ?? "").length, 0); return o; }, "cpp.wide": (t, a) => CODE["cpp.chars"](t, a), "cpp.sizeof": () => 0,
  "cpp.s32": int(32, true), "cpp.u32": int(32), "cpp.s16": int(16, true), "cpp.u16": int(16), "cpp.s8": int(8, true), "cpp.u8": int(8), "cpp.f32": (t, [x]) => Math.fround(+x || 0), "cpp.div": (t, [a, b]) => (b ? Math.trunc(a / b) : 0), "cpp.mod": (t, [a, b]) => (b ? a % b : 0),
};
