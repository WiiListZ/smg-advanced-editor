// Loads and keeps the models of a game: by object name, once each, however many copies are shown.
import { ModelAsset } from './model-asset.js';
import { LightTable } from './tev.js';
import { lightKindOf } from '../core/lights.js';
import { HELD, modelNameOf, PART_SIZE, WITH } from '../data/object-models.js';
import { gameArchives, neverHadModel } from '../data/archives.js';
import { parseKCL } from '../formats/kcl.js';
import { glassModel, isInvisibleModel } from './solid.js';

export const same = (a, b) => { if (a === b) return true; if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

export class ModelLibrary {
  constructor(game) { this.game = game; this.lights = new LightTable(); this.assets = new Map(); this.planets = null; this.products = null; }
  /** The game's lists: { planets, products }. Who asks keeps what they got: a change can have the lists read again meanwhile. */
  async #tables() {
    if (this.planets) return { planets: this.planets, products: this.products };
    const g = this.game, one = async (path) => { try { const a = await g.archive(path); const f = a?.files.find((x) => /\.bcsv$/i.test(x.path)); return f ? a.table(f.path).rows : []; } catch { return []; } };
    const planets = new Map((await one('ObjectData/PlanetMapDataTable.arc')).map((r) => [r.PlanetName, r])), products = new Map(g.id === 'smg2' ? (await one('ObjectData/ProductMapObjDataTable.arc')).map((r) => [r.ModelName, r]) : []);
    this.planets = planets; this.products = products; return { planets, products };
  }
  /** Reads the game's lists of planets and of simple objects. */
  lists() { return this.#tables(); }
  /** false: the game's own lists say the object has a model, and its archive is not there. A few of the original's never had one, and do without. */
  async exists(name) { const { planets, products } = await this.#tables(); if ((!planets.has(name) && !products.has(name)) || neverHadModel(name)) return null; return this.game.exists(`ObjectData/${name}.arc`); }
  /** Of these objects, the ones the game has a model for that is not here: [name]. */
  async missing(names) {
    const { planets, products } = await this.#tables(), known = gameArchives(this.game.id), out = [];
    for (const name of new Set(names)) { const main = modelNameOf(name); if (main && (known.get(main.toLowerCase()) || ((planets.has(name) || products.has(name)) && !neverHadModel(name))) && !(await this.game.exists(`ObjectData/${main}.arc`))) out.push(name); }
    return out;
  }
  /** Forgets the models read from these files (lower case paths). Returns the names of what has to be drawn again. */
  async forget(paths) { const names = []; for (const [key, job] of [...this.assets]) { const a = await Promise.resolve(job).catch(() => null); if (a?.path && paths.has(a.path.toLowerCase())) { this.assets.delete(key); names.push(a.name); } } if ([...paths].some((p) => /mapdatatable|mapobjdatatable/.test(p))) this.planets = null; return names; }
  /** Takes in changes made to open archives (painted collision, new textures, undo). Returns the names changed. */
  async refresh() {
    const changed = [];
    for (const [key, job] of [...this.assets]) {
      const a = await job; if (!a?.path) continue;
      const doc = this.game.docs.get(a.path.toLowerCase()); if (!doc?.files || (a.revision ?? 0) === doc.revision) continue;
      a.revision = doc.revision; doc.flush();
      const now = doc.files, kcl = now.find((f) => (a.kclFile ? f.path === a.kclFile.path : /\.kcl$/i.test(f.path))), differs = (re) => { const x = now.filter((f) => re.test(f.path)), y = a.source.filter((f) => re.test(f.path)); return x.length !== y.length || x.some((f, i) => f.path !== y[i].path || !same(f.data, y[i].data)); };
      const model = differs(/\.b(dl|md|ck|tk|rk|tp|va)$/i), collision = differs(/\.(kcl|pa)$/i); a.source = now.map((f) => ({ ...f }));
      if (model || (!!kcl !== !!a.kclFile)) { this.assets.delete(key); changed.push(a.name); continue; }
      if (!collision) continue;
      if (kcl) { const was = a.kcl; a.kclFile = kcl; a.kcl = null; if (was) { const k = this.collision(a); if (same(k.verts, was.verts)) k.verts = was.verts; else if (a.glass) { this.assets.delete(key); changed.push(a.name); continue; } } } // painting keeps the shape: so does the search tree made from it
      a.files = a.files.map((f) => now.find((x) => x.path === f.path) || f); a.pa = null; changed.push(a.name);
    }
    return changed;
  }
  isPlanet(name) { return !!this.planets?.has(name); }
  /** The archives that make up an object: its model, and the water of a planet. */
  async archivesOf(name) {
    const { planets } = await this.#tables();
    let main = modelNameOf(name);
    if (!main) return [];
    // Bowser's archive has another name in each game, and the names of the objects cross over.
    if (main !== name && !(await this.game.exists(`ObjectData/${main}.arc`)) && (await this.game.exists(`ObjectData/${name}.arc`))) main = name;
    const p = planets.get(name);
    return [main, ...(WITH[main] || []), ...(p?.WaterFlag ? [`${name}Water`] : [])];
  }
  /** Models of an object, or an empty list when it has none. frame: which of its colours. */
  async get(name, frame = 0) {
    const out = [];
    for (const a of await this.archivesOf(name)) {
      const m = await this.load(a, frame); if (!m) continue; out.push(m);
      for (const [n, bone] of Object.entries(HELD[a] || {})) { const key = `${n}@${frame ? `${a}|${frame}` : a}`; if (!this.assets.has(key)) this.assets.set(key, this.#make(n, 0, this.lights).then((x) => x?.follow(m, bone) || null)); const x = await this.assets.get(key); if (x) out.push(x); }
    }
    return out;
  }
  load(archive, frame = 0) {
    const key = frame ? `${archive}|${frame}` : archive;
    if (!this.assets.has(key)) this.assets.set(key, this.#make(archive, frame, this.lights, { size: PART_SIZE[archive] }));
    return this.assets.get(key);
  }
  async #make(archive, frame, lights, options = {}) {
    const path = `ObjectData/${archive}.arc`;
    if (!(await this.game.exists(path))) return null;
    try {
      const doc = await this.game.peek(path);
      const kcl = doc.files.find((f) => /\.kcl$/i.test(f.path) && f.path.toLowerCase().includes(archive.toLowerCase())) || doc.files.find((f) => /\.kcl$/i.test(f.path));
      let files = await this.#withAnimations(archive, doc.files), glass = false; const models = files.filter((f) => /\.b[dm][ld]$/i.test(f.path));
      if (kcl && models.every((f) => isInvisibleModel(f.data))) { const data = glassModel(kcl.data); if (data) { glass = true; files = [...files.filter((f) => !models.includes(f)), { path: `${archive}.bmd`, data }]; } }
      const asset = new ModelAsset(archive, files, lights, { light: lightKindOf(archive, doc, this.isPlanet(archive.replace(/Water$/, ''))), frame, skin: await this.#skin(archive), ...options });
      asset.glass = glass; asset.kclFile = kcl || null; asset.hasCollision = !!kcl; asset.path = path; asset.source = doc.files.map((f) => ({ ...f }));
      return asset;
    } catch (e) { if (!/has no model/.test(e.message)) console.warn(archive, e); return null; }
  }
  /** Models of an object that belong to the caller: they can play other animations, and must be disposed. shared: with the light of the galaxy. */
  async copies(name, frame = 0, { shared = false } = {}) { const lights = shared ? this.lights : new LightTable(), out = []; for (const a of await this.archivesOf(name)) { const m = await this.#make(a, frame, lights, { size: PART_SIZE[a] }); if (!m) continue; out.push(m); for (const [n, bone] of Object.entries(HELD[a] || {})) { const x = await this.#make(n, 0, lights); if (x) out.push(x.follow(m, bone)); } } return out; }
  /** One archive's model, for the caller alone. modelFile: which of the models inside. */
  copy(archive, frame = 0, options = {}) { return this.#make(archive, frame, new LightTable(), options); }
  // Some characters keep their animations in an archive of their own.
  async #withAnimations(archive, files) {
    if (archive === 'Mario') { const a = await this.game.peek('ObjectData/MarioAnime.arc').catch(() => null), wait = a?.files.find((f) => /^wait\.bck$/i.test(f.path)); return wait ? [...files, wait] : files; }
    const path = `ObjectData/${archive}Anim.arc`; if (!(await this.game.exists(path))) return files;
    const a = await this.game.peek(path).catch(() => null); return a ? [...files, ...a.files.filter((f) => !files.some((x) => x.path === f.path))] : files;
  }
  // The hands and faces Mario changes between are models without colours of their own: they are those of his body.
  async #skin(archive) { const [, of, part] = archive.match(/^(Mario|Luigi)(Face|Hand)[LR]?$/) || [], f = of && (await this.game.peek(`ObjectData/${of}.arc`).catch(() => null))?.files.find((x) => /\.b[dm][ld]$/i.test(x.path)); return f ? { data: f.data, material: `${part}_v` } : null; }
  collision(asset) { if (!asset.kclFile) return null; return (asset.kcl ??= parseKCL(asset.kclFile.data)); }
  dispose() { for (const a of this.assets.values()) a.then((m) => m?.dispose()); this.assets.clear(); }
}
