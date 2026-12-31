// The sound effects of the open game: which recordings each one plays, and replacing them. Two files
// change together: the recordings (AudioRes/Waves/*.aw) and the table that says where each one is.
import { yaz0Compress } from '../formats/yaz0.js';
import { decodeWave, openTable, parseSounds, replaceWave, restoreWave, setWaveLoop } from '../formats/sounds.js';

const TABLE = 'AudioRes/SMR.szs', parsed = new WeakMap();
const STEPS = 0x44, SHALLOW = 10; // the bank of the footsteps, and the surface whose steps are splashes
export class Sounds {
  constructor(game) { this.game = game; }
  async load() { this.doc = await this.game.loose(TABLE); if (!this.doc) throw new Error('The sound table of the game was not found'); return this; }
  /** Always fits the table as it is now. */
  get table() { const d = this.doc.data; if (!parsed.has(d)) parsed.set(d, parseSounds(d)); return parsed.get(d); }
  get effects() { return this.table.effects; }
  /** Recordings no effect leads to: instruments of the music, and a few the game picks by itself. */
  get others() { return (this.table.others ??= this.table.files.flatMap((f) => f.waves).filter((w) => !w.names.length)); }
  same(w) { return this.table.files.find((f) => f.name === w.file.name)?.waves[w.index] || null; }
  path(w) { return `AudioRes/Waves/${w.file.name}`; }
  async sound(w) { const aw = await this.game.loose(this.path(w)); if (!aw) throw new Error(`${this.path(w)} is missing`); return decodeWave(aw.data, this.same(w)); }
  /**
   * One step on a surface, as the game plays it: [{ pcm, rate, volume }], empty when it has none. The
   * number of the surface (Sound_code) picks an instrument of the bank of the steps and twelve of its
   * notes: six for the left foot and six for the right, chosen by chance. A second instrument adds
   * the heel on some surfaces.
   */
  async step(code, right = false, chance = Math.random()) {
    const n = Math.max(1, code) - 1, key = 24 + (n % 7) * 12 + (right ? 6 : 0) + Math.floor(chance * 6), out = [], bank = this.table.banks.get(STEPS);
    for (const program of [0, 8]) for (const z of bank?.[program + Math.floor(n / 7)] || []) if (key >= z.low && key <= z.high) for (const [group, id, volume, pitch] of z.waves) {
      // In shallow water the game plays the same recordings from another effect: here they are heard at their own volume.
      const w = this.table.groups.get(group)?.get(id), loud = volume || (code === SHALLOW && program === 0 ? 0.8 : 0); if (!w || !loud) continue;
      const s = await this.sound(w); out.push({ pcm: s.pcm, rate: s.rate * pitch * 2 ** ((key - w.key) / 12), volume: Math.min(1.2, loud) });
    }
    return out;
  }
  /** Does the game have steps for this surface? */
  hasStep(code) { const n = Math.max(1, code) - 1, key = 24 + (n % 7) * 12; return !!this.table.banks.get(STEPS)?.[Math.floor(n / 7)]?.some((z) => key >= z.low && key <= z.high && z.waves.length); }
  effect(name) { const t = this.table; t.byName ??= new Map(t.effects.map((e) => [e.name, e])); return t.byName.get(name) || null; }
  /** The effect with this number: its group and its place, as the sounds of the animations write it. */
  effectOf(id) { const t = this.table; t.byId ??= new Map(t.effects.map((e) => [e.id, e])); return t.byId.get(id) || null; }
  /** An effect about as the game plays it: [{ pcm, rate, volume, loop }], one for each of its parts. */
  async heard(name) {
    const e = this.effect(name), out = []; if (!e) return out; const parts = new Map(); for (const p of e.plays) { if (!parts.has(p.track)) parts.set(p.track, []); parts.get(p.track).push(p); }
    for (const list of parts.values()) { const any = list.filter((p) => p.any), p = any.length ? any[Math.floor(Math.random() * any.length)] : list[0], s = await this.sound(p.wave); out.push({ pcm: s.pcm, rate: s.rate * p.speed, volume: Math.min(1.2, p.volume || 1), loop: s.loop }); }
    return out;
  }
  /** How loud the game plays an effect, from 0 to 127. */
  setVolume(name, volume) { const e = this.effect(name), d = openTable(this.doc.data).slice(); d[e.at + 1] = Math.max(0, Math.min(127, Math.round(volume))); this.game.edit('Volume of a sound', [this.doc], () => { this.doc.data = yaz0Compress(d); }, `volume:${name}`); }
  /** Only in some galaxies: Galaxy 2 reads the recordings of a sound when something needs it, but not those in the first file of a group with more files. */
  partial(name) { if (this.game.id !== 'smg2') return false; const t = this.table; t.firsts ??= new Set(t.files.filter((f) => t.files.some((x) => x !== f && x.group === f.group) && t.files.find((x) => x.group === f.group) === f)); const e = this.effect(name); return !!e?.waves.length && e.waves.every((w) => t.firsts.has(w.file)); }
  /** How long it lasts, in seconds; 0 when it repeats. */
  length(name) { const e = this.effect(name); return e?.plays.length ? Math.max(...e.plays.map((p) => (p.wave.loop ? 0 : p.wave.samples / (p.wave.rate * p.speed)))) : 0; }
  /** Has this recording changed since the disc? */
  async changed(w) {
    const touched = (path) => this.game.modFiles.has(path.toLowerCase()) || !!this.game.docs.get(path.toLowerCase())?.dirty, audio = touched(this.path(w)); if (!audio && !touched(TABLE)) return false;
    const o = await this.#first(w), n = this.same(w); if (['samples', 'rate', 'loop'].some((k) => o[k] !== n[k]) || (o.loop && (o.loopStart !== n.loopStart || o.loopEnd !== n.loopEnd))) return true;
    if (!audio) return false; const old = await this.original(w), now = await this.sound(w); return old.pcm[0].some((v, i) => v !== now.pcm[0][i]);
  }
  /** What the first table says of a recording. That table never changes, so it is read once. */
  async #first(w) { this.first ??= this.game.readOriginal(TABLE).then((d) => (d ? parseSounds(d) : null)); const t = await this.first; if (!t) { this.first = null; throw new Error('The game folder is needed for the original sound'); } const o = t.files.find((f) => f.name === w.file.name)?.waves[w.index]; if (!o) throw new Error('The original sound was not found'); return o; }
  async #firstFile(w) { const aw = await this.game.readOriginal(this.path(w)); if (!aw) throw new Error('The game folder is needed for the original sound'); return aw; }
  async original(w) { return decodeWave(await this.#firstFile(w), await this.#first(w)); }
  /** Puts the recording of the disc back, with its loop. */
  async restore(label, w) { const o = await this.#first(w), old = await this.#firstFile(w), aw = await this.game.loose(this.path(w)), now = this.same(w); this.#write(label, aw, restoreWave(openTable(this.doc.data), aw.data, now.file, now, o, old)); }
  /** Which part of a recording repeats: [from, to] in samples, or null. */
  async setLoop(label, w, loop) { const { pcm } = await this.sound(w), now = this.same(w), out = setWaveLoop(this.doc.data, now.file, now, loop, pcm[0]); this.game.edit(label, [this.doc], () => { this.doc.data = yaz0Compress(out); }, `loop:${w.file.name}/${w.index}`); }
  async replace(label, w, { pcm, rate, loop }) {
    const aw = await this.game.loose(this.path(w)), now = this.same(w), out = replaceWave(openTable(this.doc.data), aw.data, now.file, now, { pcm: pcm[0], rate, loop }); this.#write(label, aw, out);
  }
  #write(label, aw, out) { this.game.edit(label, [this.doc, aw], () => { this.doc.data = yaz0Compress(out.table); aw.data = out.aw; }); }
}
