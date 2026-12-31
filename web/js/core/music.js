// The music: which track each star plays, and the audio file behind each track. Track names lead to
// files through the sound table in AudioRes/SMR.szs. Galaxy 2 chooses the tracks in tables
// (AudioRes/Info/StageBgmInfo.arc); Galaxy 1 does it in its program, so there they can only be read.
import { yaz0Compress } from '../formats/yaz0.js';
import { openTable } from '../formats/sounds.js';
import { addedTracks, parseSoundTable, trackIds, withTracks } from '../formats/sound-table.js';
import { SILENT, Songs } from './songs.js';
import { limitsOf } from './limits.js';
import { newRow } from '../formats/bcsv.js';
import { MUSIC_1 } from '../data/music-1.js';

const EXTRA = [0, 1, 2, 3, 4].map((i) => `ChangeBgmIdName${i}`);
const parsed = new WeakMap();
export class Music {
  /** engine: Galaxy Level Engine is in the mod, which leaves room for more tracks. */
  constructor(game, engine = false) { this.game = game; this.engine = engine; /** The beats and the chords of the tracks: to be loaded before they are asked for. */ this.beside = new Songs(game, this); }
  async load() {
    const g = this.game; this.doc = await g.loose('AudioRes/SMR.szs');
    this.disk = new Map((await g.list('AudioRes/Stream')).filter((f) => !f.dir).map((f) => [`audiores/stream/${f.path.toLowerCase()}`, `AudioRes/Stream/${f.path}`]));
    if (g.id === 'smg2') {
      this.info = await g.archive('AudioRes/Info/StageBgmInfo.arc'); this.scenario = this.info?.table('ScenarioBgmInfo.bcsv') || null; this.stage = this.info?.table('StageBgmInfo.bcsv') || null;
      this.multi = (await g.archive('AudioRes/Info/MultiBgmInfo.arc').catch(() => null))?.table('MultiBgmInfo.bcsv') || null; this.params = (await g.archive('AudioRes/Info/BgmParam.arc').catch(() => null))?.table('BgmParam.bcsv') || null;
    }
    return this;
  }
  // Always what the table says now: adding a track, or undoing it, changes the lists.
  get #table() { const d = this.doc?.data; if (!d) return { streams: new Map(), songs: new Map(), chords: new Map(), tracks: [] }; if (!parsed.has(d)) parsed.set(d, parseSoundTable(d)); return parsed.get(d); }
  get tracks() { return this.#table.tracks; }
  /** What goes beside each track, with the numbers of its sequence and of its list of chords, which the effects that follow the music use. */
  get songs() { return this.#table.songs; }
  get streams() { const { streams } = this.#table; for (const s of streams.values()) this.#located(s); return streams; }
  /** A stream with the path its file has now, or null when there is none. */
  #located(s) { if (!s) return null; const k = s.file.toLowerCase(), open = this.game.docs?.get(k); s.path = open?.created ? (open.files.length ? s.file : null) : this.disk?.get(k) || null; return s; }
  /** Can the track of a star be chosen? */
  get canChoose() { return !!this.scenario; }
  /** The stream of a track, or null when the game plays it from its own instruments. */
  streamOf(id) { if (!id) return null; const { streams } = this.#table; if (streams.has(id)) return this.#located(streams.get(id)); const m = this.multi?.rows.find((r) => r.MultiBgmName === id); return this.#located(streams.get(m?.StreamName || id.replace(/^MBGM_/, 'STM_'))); }
  /** What plays in a star. own: the star has a choice of its own. */
  trackOf(stage, star = 0) {
    if (this.scenario) { const rows = this.scenario.rows.filter((r) => r.StageName === stage), own = star ? rows.find((r) => r.ScenarioNo === star) : null, r = own || rows.find((x) => x.ScenarioNo === 0) || (star ? null : rows[0]); return { id: r?.BgmIdName || null, own: !!own, row: r || null }; }
    const m = MUSIC_1[stage]; return { id: (star && m?.[1]?.[star - 1]) || m?.[0] || null, own: !!(star && m?.[1]), row: null };
  }
  /** Tracks that music areas, restart areas and pipes start: 5 names (Galaxy 2) or 6 (Galaxy 1). */
  extrasOf(stage) { if (!this.stage) return MUSIC_1[stage]?.[2] || []; const r = this.stage.rows.find((x) => x.StageName === stage); return EXTRA.map((f) => r?.[f] || ''); }
  // The game finds a stage of the first table in the second one, and writes through a null pointer when it is not there.
  #extraRow(stage) { const t = this.stage; let r = t?.rows.find((x) => x.StageName === stage); if (t && !r) { r = newRow(t, { StageName: stage }); for (const f of t.fields) if (/^ChangeBgmState/.test(f.name)) r[f.name] = -1; t.rows.push(r); } return r; }
  /** Adds the rows that these stages lack in the second table. */
  complete(info, stages) { this.stage = info.table('StageBgmInfo.bcsv'); this.game.edit('Rows for the music', [this.stage], () => { for (const s of stages) this.#extraRow(s); }); }
  choose(stage, star, id) {
    const t = this.scenario; if (!t) return;
    this.game.edit(`Music of ${stage}`, this.#tables(), () => this.#choose(stage, star, id));
  }
  #choose(stage, star, id) {
    const t = this.scenario; if (id !== null) this.#extraRow(stage);
    const own = t.rows.find((r) => r.StageName === stage && r.ScenarioNo === star);
    // Some galaxies only have rows for their stars: a row for all of them would never be read. The stars that play what is shown for the galaxy change.
    if (id !== null && !star && !own) { const shown = this.trackOf(stage).id, stars = t.rows.filter((r) => r.StageName === stage && r.BgmIdName === shown); if (stars.length) { for (const r of stars) r.BgmIdName = id; return; } }
    if (id === null) { if (own && star) t.rows.splice(t.rows.indexOf(own), 1); return; }
    if (own) { own.BgmIdName = id; if (/^BGM_/.test(id) === false) own.StartType = own.StartType || 0; return; }
    const like = t.rows.find((r) => r.StageName === stage), row = newRow(t, { ...(like || {}), StageName: stage, ScenarioNo: star, BgmIdName: id }), last = t.rows.findLastIndex((r) => r.StageName === stage);
    t.rows.splice(last < 0 ? t.rows.length : last + 1, 0, row);
  }
  chooseExtra(stage, i, id) {
    const t = this.stage; if (!t) return;
    this.game.edit(`Extra track of ${stage}`, [t], () => { this.#extraRow(stage)[EXTRA[i]] = id || ''; });
  }
  /** Gives a galaxy all the music of another one: that of its stars and that of its music areas. extras: only the latter. */
  copy(from, to, extras = false) {
    const all = [...(extras || !this.scenario ? [] : [this.scenario]), ...(this.stage ? [this.stage] : [])]; if (!all.length || from === to) return;
    this.game.edit(`Music of ${to}`, [this.scenario, ...(this.stage ? [this.stage] : [])], () => { for (const t of all) { const rows = t.rows.filter((r) => r.StageName === from).map((r) => newRow(t, { ...r, StageName: to })); if (rows.length) t.rows = [...t.rows.filter((r) => r.StageName !== to), ...rows]; } this.#extraRow(to); });
  }
  /** Where a track is heard, first where it is the music of a whole galaxy: [{ stage, star, except }], star 0 is the galaxy but for the
   *  stars in except; and [{ stage, extra }], a place among the tracks that something inside the galaxy starts. */
  placesOf(id) {
    const s = this.streamOf(id), same = (x) => !!x && (x === id || (!!s && this.streamOf(x) === s)), whole = [], stars = [], extras = [];
    if (this.scenario) {
      for (const r of this.scenario.rows) { if (!same(r.BgmIdName)) continue; const rows = this.scenario.rows.filter((x) => x.StageName === r.StageName); if (!r.ScenarioNo) whole.push({ stage: r.StageName, star: 0, except: rows.filter((x) => x.ScenarioNo > 0 && !same(x.BgmIdName)).map((x) => x.ScenarioNo).sort((a, b) => a - b) }); else if (!rows.some((x) => !x.ScenarioNo && same(x.BgmIdName))) stars.push({ stage: r.StageName, star: r.ScenarioNo, except: [] }); }
      for (const r of this.stage?.rows || []) EXTRA.forEach((f, extra) => { if (same(r[f])) extras.push({ stage: r.StageName, extra }); });
    } else for (const [stage, [main, own, extra]] of Object.entries(MUSIC_1)) {
      const plays = (own || []).map((x) => same(x || main)), all = plays.length && plays.every((x) => !x);
      if (same(main) && !all) whole.push({ stage, star: 0, except: plays.flatMap((x, i) => (x ? [] : [i + 1])) }); else plays.forEach((x, i) => { if (x) stars.push({ stage, star: i + 1, except: [] }); });
      // The music of the galaxy is among its extra tracks too, to come back to it: that says nothing new.
      extra.forEach((x, i) => { if (same(x) && !same(main)) extras.push({ stage, extra: i }); });
    }
    return [...whole, ...stars, ...extras];
  }
  /** Galaxies whose stars or extras use a track's stream. */
  usersOf(id) { return [...new Set(this.placesOf(id).map((p) => p.stage))]; }
  /** Every track that can be chosen: [{ id, stream }], one for each stream and each instrument track in use. */
  list() {
    const out = new Map();
    for (const id of this.tracks) if (/^MBGM_/.test(id)) out.set(id, { id, stream: this.streamOf(id) });
    const covered = new Set([...out.values()].map((t) => t.stream?.name).filter(Boolean));
    for (const s of this.streams.values()) if (!covered.has(s.name)) out.set(s.name, { id: s.name, stream: s });
    for (const r of this.scenario?.rows || []) if (r.BgmIdName && !out.has(r.BgmIdName)) out.set(r.BgmIdName, { id: r.BgmIdName, stream: this.streamOf(r.BgmIdName) });
    return [...out.values()];
  }
  // ---- How loud: Galaxy 2 has a table for it, which it writes over what the sound table says
  #volumeRow(s) { return this.params?.rows.find((r) => r.SoundIdName === s?.name) || null; }
  volumeOf(id) { const s = this.streamOf(id); return this.#volumeRow(s)?.Volume ?? s?.volume ?? 0; }
  setVolume(id, volume) {
    const s = this.streamOf(id), n = Math.max(0, Math.min(127, Math.round(volume))), row = this.#volumeRow(s); if (!s) return;
    this.game.edit('Volume of the music', [row ? this.params : this.doc], () => { if (row) row.Volume = n; else { const d = openTable(this.doc.data).slice(); d[s.at] = n; this.doc.data = yaz0Compress(d); } }, `volume:${s.name}`);
  }
  // ---- Tracks of one's own (Galaxy 2): after those of the disc, with a file of their own
  /** How many tracks the game can have in all. */
  get most() { return limitsOf(this.game?.id, this.engine).tracks; }
  /** How many tracks can still be added. */
  get room() { return this.canChoose && this.multi && this.doc ? Math.max(0, this.most - this.multi.rows.length) : 0; }
  isOwn(id) { return /^(MBGM|STM)_OWN_/.test(id || ''); }
  /** A name for a track that no other one has. */
  freeName(from) { const base = String(from).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase()).slice(0, 24) || 'Track', has = (n) => this.tracks.some((t) => t.toLowerCase() === trackIds(n).track.toLowerCase()) || this.disk.has(`audiores/stream/own${n.toLowerCase()}.ast`); for (let i = 1; ; i++) { const n = `${base[0].toUpperCase()}${base.slice(1)}${i > 1 ? i : ''}`; if (!has(n)) return n; } }
  /** Adds a track. data: an AST. to: [stage, star] that plays it from now on. song: its beats and its chords, for the effects that follow them. Returns its id. */
  addTrack(name, data, { volume = 83, to = null, song = null } = {}) { return this.game.history.join(() => { const id = this.#addTrack(name, data, volume, to); if (song) this.beside.write(id, song, `New track ${trackTitle(id)}`); return id; }); }
  #addTrack(name, data, volume, to) {
    if (!this.canChoose || !this.multi) throw new Error('Only Galaxy 2 can have more tracks'); if (this.room < 1) throw new Error(`The game has room for ${this.most} tracks, and they are all taken`);
    const file = `AudioRes/Stream/Own${name}.ast`, { track, stream } = trackIds(name), audio = this.game.newLoose(file), all = [...addedTracks(this.doc.data), { name, file, volume }];
    this.game.edit(`New track ${trackTitle(track)}`, [this.doc, audio, this.multi, ...(this.params ? [this.params] : []), ...(to ? this.#tables() : [])], () => {
      audio.data = data; this.doc.data = yaz0Compress(withTracks(this.doc.data, all));
      // The game also starts a sequence beside the file, to follow its beat: this one has no notes, for as long as the track has no song.
      this.multi.rows.push(newRow(this.multi, { MultiBgmName: track, BgmName: SILENT, StreamName: stream, BeatRatio: 1 }));
      this.params?.rows.push(newRow(this.params, { SoundIdName: stream, Volume: volume })); if (to) this.#choose(to[0], to[1], track);
    });
    return track;
  }
  /** Takes a track of one's own away, with its file: whoever played it has no music. */
  async removeTrack(id) {
    const s = this.streamOf(id); if (!s || !this.isOwn(id)) return; const { track } = trackIds(s.name.slice(8)), k = s.file.toLowerCase(), audio = (await this.game.loose(s.path || s.file)) || this.game.newLoose(s.file); await this.beside.load();
    this.game.history.join(() => { this.beside.remove(track, `Delete ${trackTitle(track)}`); this.game.edit(`Delete ${trackTitle(track)}`, [this.doc, audio, this.multi, ...(this.params ? [this.params] : []), ...this.#tables()], () => {
      this.doc.data = yaz0Compress(withTracks(this.doc.data, addedTracks(this.doc.data).filter((x) => x.file.toLowerCase() !== k))); audio.created = true; audio.data = null;
      this.multi.rows = this.multi.rows.filter((r) => r.MultiBgmName !== track); if (this.params) this.params.rows = this.params.rows.filter((r) => r.SoundIdName !== s.name);
      this.scenario.rows = this.scenario.rows.filter((r) => r.BgmIdName !== track && r.BgmIdName !== s.name); for (const r of this.stage?.rows || []) for (const f of EXTRA) if (r[f] === track || r[f] === s.name) r[f] = '';
    }); });
  }
  /** Takes a galaxy that is gone out of the tables, with the tracks only it played that are not of the disc. */
  async forget(stage) {
    if (!this.scenario) return; const mine = new Set([...this.scenario.rows.filter((r) => r.StageName === stage).map((r) => r.BgmIdName), ...this.extrasOf(stage)].filter((id) => this.isOwn(id)));
    if ([this.scenario, this.stage].some((t) => t?.rows.some((r) => r.StageName === stage))) this.game.edit(`Music of ${stage}`, this.#tables(), () => { for (const t of this.#tables()) t.rows = t.rows.filter((r) => r.StageName !== stage); });
    for (const id of mine) if (!this.usersOf(id).length) await this.removeTrack(id);
  }
  #tables() { return [this.scenario, ...(this.stage ? [this.stage] : [])]; }
  file(id) { const s = this.streamOf(id); return s?.path ? this.game.loose(s.path) : null; }
  isReplaced(id) { const p = this.streamOf(id)?.path?.toLowerCase(); if (!p) return false; const doc = this.game.docs.get(p); return this.game.modFiles.has(p) || (!!doc?.dirty && doc.data !== doc.first); }
}
/** "MBGM_SMG2_GALAXY_02" → "Galaxy 02"; a track of one's own has the words of its name. */
export const trackTitle = (id) => { const own = /^(?:MBGM|STM)_OWN_(\w+)$/.exec(id || ''); if (own) return own[1].replace(/([a-z\d])([A-Z])/g, '$1 $2'); const s = String(id || '').replace(/^(MBGM|STM|BGM)_/, '').replace(/^SMG2?_/, '').replaceAll('_', ' ').toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : 'No music'; };
