// The sounds of the speaker of the Wii Remote: listening, replacing, volume. Works like Sounds (sounds.js)
// for one recording at a time, so the same windows can show both.
import { parseRARC } from '../formats/rarc.js';
import { buildSpeakerWaves, forSpeaker, parseSpeakerTable, parseSpeakerWaves, SPEAKER_RATE } from '../formats/speaker.js';

const PATH = 'AudioRes/SpkRes/SpkRes.arc', TABLE = /\.bct$/i, WAVES = /\.csw$/i, FILE = { name: 'Remote.aw' };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export class Speaker {
  constructor(game) { this.game = game; }
  async load() { this.doc = await this.game.archive(PATH); if (!this.doc) throw new Error('The sounds of the Wii Remote were not found'); return this; }
  #file(re, files = this.doc.files) { const f = files.find((x) => re.test(x.path)); if (!f) throw new Error('The sounds of the Wii Remote were not found'); return f; }
  get table() { const f = this.#file(TABLE); if (this.tableOf !== f.data) { this.tableOf = f.data; this.rows = parseSpeakerTable(f.data); } return this.rows; }
  get waves() { const f = this.#file(WAVES); if (this.wavesOf !== f.data) { this.wavesOf = f.data; this.kept = parseSpeakerWaves(f.data).map((w, index) => ({ index, file: FILE, rate: SPEAKER_RATE, samples: w.pcm.length, loop: !!w.loop, names: this.table.filter((r) => r.wave === index), data: w })); } return this.kept; }
  same(w) { return this.waves[w.index]; }
  async sound(w) { const x = this.same(w).data; return { pcm: [x.pcm], rate: SPEAKER_RATE, loop: x.loop }; }
  async original(w) { const raw = await this.game.readOriginal(PATH); if (!raw) throw new Error('The game folder is needed for the original sound'); const x = parseSpeakerWaves(this.#file(WAVES, parseRARC(raw).files).data)[w.index]; return { pcm: [x.pcm], rate: SPEAKER_RATE, loop: x.loop }; }
  async changed(w) { if (!this.game.modFiles.has(PATH.toLowerCase()) && !this.doc.dirty) return false; const o = await this.original(w); return !same(o.pcm[0], this.same(w).data.pcm); }
  /** Puts the recording of the disc back. */
  async restore(label, w) { await this.replace(label, w, await this.original(w)); }
  async replace(label, w, { pcm, rate, loop }) {
    const k = SPEAKER_RATE / rate, now = forSpeaker(pcm, rate), next = this.waves.map((x) => x.data); next[w.index] = { pcm: now, loop: loop ? [Math.round(loop[0] * k), Math.min(now.length, Math.round(loop[1] * k))] : null };
    this.game.edit(label, [this.doc], () => { this.doc.setFile(this.#file(WAVES).path, buildSpeakerWaves(next)); });
  }
  setVolume(row, volume) { const f = this.#file(TABLE), d = f.data.slice(); d[row.at + 2] = volume; this.game.edit('Volume of a sound', [this.doc], () => { this.doc.setFile(f.path, d); }, `speaker:${row.name}`); }
}
