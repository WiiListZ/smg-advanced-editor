// The song of a track: where its beats fall and which chords it has. The effects of the game that follow the music
// (the notes of a Launch Star, coins, flip panels) read it from two files that go beside the audio: a sequence that
// marks the beats and a list of chords. Here both are written for music that has none, or that has another audio
// than on the disc. They are always new files after those of the game, whose own ones stay as they are.
import { buildChords, LETTERS, makeChord, parseChords, parseRhythm } from '../formats/chords.js';
import { buildRhythm, fastIn, noteOf, packRhythm } from '../formats/rhythm.js';
import { addedSongs, songId, withSong, withSongs } from '../formats/sound-table.js';
import { isYaz0, yaz0Compress, yaz0Decompress } from '../formats/yaz0.js';
import { byNumber, numbersOf } from '../formats/rarc.js';
import { keyOf, SCALES } from './listen.js';

export const CHORDS = 'AudioRes/Info/JaiChord.arc', BEATS = 'AudioRes/Seqs/JaiSeq.arc', SILENT = 'BGM_SMG2_BOSS_07B';
const NONE = 0x7f, NO_CHORDS = 0xffff, MOST = 250, BIGGEST = 24000, mod = (n, m = 12) => ((n % m) + m) % m, half = (n) => Math.round(n * 2) / 2, same = (a, b) => a.toLowerCase() === b.toLowerCase();
const open = (d) => (isYaz0(d) ? yaz0Decompress(d) : d);

// ---- A song: { bpm, first: when the first beat falls, steady, beats: the time of each when it is not steady, down: the
// first beat that begins a bar of four, fast: fast notes in a beat, key: { root, minor }, length, rate, loop: [from, to] or
// null, chords: [{ at, chord, scale? }] }. Times in seconds, `at` in beats from the first one, halves too.
/** When each beat falls, up to the end of the music. */
export function beatsOf(s) { const end = s.loop ? s.loop[1] : s.length; if (!s.steady) return s.beats.filter((t) => t < end); const out = []; for (let i = 0; s.first + i * 60 / s.bpm < end - 1e-6; i++) out.push(s.first + i * 60 / s.bpm); return out; }
/** The time of a place given in beats. */
export function timeAt(s, at) { if (s.steady) return s.first + at * 60 / s.bpm; const b = s.beats, i = Math.max(0, Math.min(b.length - 2, Math.floor(at))); return b.length < 2 ? (b[0] || 0) + at * 60 / s.bpm : b[i] + (at - i) * (b[i + 1] - b[i]); }
/** The place of a time in beats, not rounded. */
export function beatAt(s, time) { if (s.steady) return (time - s.first) * s.bpm / 60; const b = s.beats; if (b.length < 2) return (time - (b[0] || 0)) * s.bpm / 60; let i = b.findLastIndex((t) => t <= time); i = Math.max(0, Math.min(b.length - 2, i)); return i + (time - b[i]) / (b[i + 1] - b[i]); }
// One chord for each place, the first one from the very beginning.
const tidy = (s) => { const list = [...s.chords].sort((a, b) => a.at - b.at), kept = []; for (const c of list) { if (kept.length && (c.at <= 0 || c.at === kept.at(-1).at)) kept.pop(); kept.push(c); } const chords = kept.map((c, i) => (i ? c : { ...c, at: 0 })); return { ...s, down: mod(s.down, 4), chords }; };
// The first beat is the first one of the music, not one before it or further on.
const settled = (s) => { if (!s.steady) return tidy(s); const p = 60 / s.bpm, by = Math.floor(s.first / p + 1e-9); return tidy({ ...s, first: Math.max(0, s.first - by * p), down: s.down + by, chords: s.chords.map((c, i) => (i ? { ...c, at: c.at + by } : c)) }); };
/** From what listenTo gives. about: { length, rate, loop } of the audio, in seconds. */
export function songFrom(heard, { length, rate, loop }) {
  return settled({ bpm: heard.bpm, first: heard.beats[0], steady: heard.steady, beats: heard.steady ? null : heard.beats, down: heard.down, fast: fastIn(heard.bpm), key: heard.key, length, rate, loop, chords: heard.chords.map((c) => ({ at: c.beat, chord: makeChord(c.root, c.root, c.notes) })) });
}
/** C major all along, at a tempo: to write a song by hand. */
export const plainSongOf = ({ length, rate, loop }, bpm = 120) => ({ bpm, first: 0, steady: true, beats: null, down: 0, fast: fastIn(bpm), key: { root: 0, minor: false }, length, rate, loop, chords: [{ at: 0, chord: makeChord(0, 0, [0, 4, 7]) }] });
/** Another tempo: the chords stay at their beats. Music that did not keep an even time does from now on. */
export function withTempo(s, bpm) { const now = { ...s, bpm, steady: true, beats: null, first: s.steady ? s.first : s.beats[0], fast: s.fast === fastIn(s.bpm) ? fastIn(bpm) : s.fast }; return settled(s.steady ? now : { ...now, chords: s.chords.map((c) => ({ ...c, at: half(beatAt(now, timeAt(s, c.at))) })) }); }
/** Twice as many beats, or half of them; the chords stay where they are. */
export function doubled(s) { const bpm = s.bpm * 2, beats = s.beats && s.beats.flatMap((t, i, l) => [t, t + ((l[i + 1] ?? t + 60 / s.bpm) - t) / 2]); return settled({ ...s, bpm, beats, down: s.down * 2, fast: fastIn(bpm), chords: s.chords.map((c) => ({ ...c, at: c.at * 2 })) }); }
export function halved(s) { const bpm = s.bpm / 2, odd = s.down % 2, beats = s.beats && s.beats.filter((_, i) => i % 2 === odd); return settled({ ...s, bpm, beats, first: s.first + odd * 60 / s.bpm, down: (s.down - odd) / 2, fast: fastIn(bpm), chords: s.chords.map((c, i) => ({ ...c, at: i ? half((c.at - odd) / 2) : 0 })) }); }
/** Moves all beats, and the chords with them. */
export function moved(s, by) { return s.steady ? settled({ ...s, first: s.first + by }) : { ...s, first: s.first + by, beats: s.beats.map((t) => t + by) }; }
export const withDown = (s, beat) => ({ ...s, down: mod(beat, 4) });
export const withFast = (s, fast) => ({ ...s, fast });
/** Another key: the notes between those of the chords are its own from now on. */
export const withKey = (s, key) => ({ ...s, key, chords: s.chords.map(({ scale, ...c }) => c) });
export const chordIndexAt = (s, at) => Math.max(0, s.chords.findLastIndex((c) => c.at <= at + 1e-6));
/** Gives a chord of the song other notes. everywhere: also wherever else it has the same ones. */
export function withChord(s, i, chord, everywhere = false) { const old = String(s.chords[i].chord); return { ...s, chords: s.chords.map((c, k) => (k === i || (everywhere && String(c.chord) === old) ? { ...c, chord, ...(c.scale ? { scale: fitting(c.scale, chord) } : {}) } : c)) }; }
/** Lets a chord begin at a place that has none of its own yet; until the next one it takes the place of what was there. */
export function splitAt(s, at, chord = null) { at = half(at); const i = chordIndexAt(s, at), c = s.chords[i]; chord ||= c.chord; if (c.at === at) return withChord(s, i, chord); return { ...s, chords: [...s.chords.slice(0, i + 1), { ...c, at, chord, ...(c.scale ? { scale: fitting(c.scale, chord) } : {}) }, ...s.chords.slice(i + 1)] }; }
/** Takes a chord away: the one before it goes on, or the next one begins sooner. */
export function withoutChord(s, i) { return s.chords.length < 2 ? s : tidy({ ...s, chords: s.chords.filter((_, k) => k !== i) }); }
/** Lets a chord begin at another place, between the one before it and the one after it. */
export function beginAt(s, i, at) { if (!i) return s; const low = s.chords[i - 1].at + 0.5, high = s.chords[i + 1] ? s.chords[i + 1].at - 0.5 : Math.floor(beatAt(s, s.loop ? s.loop[1] : s.length) * 2 - 1) / 2; return { ...s, chords: s.chords.map((c, k) => (k === i ? { ...c, at: Math.max(low, Math.min(high, half(at))) } : c)) }; }
/** The same song for an audio that begins and repeats at other places. */
export const forAudio = (s, { length, rate, loop }) => { const end = loop ? loop[1] : length, chords = s.chords.filter((c, i) => !i || timeAt(s, c.at) < end - 0.01); return { ...s, length, rate, loop, chords }; };
export const keyName = (k) => (k ? `${LETTERS[k.root]} ${k.minor ? 'minor' : 'major'}` : '');

// ---- Scales
/** A scale with every note of a chord in it: one that it lacks takes the place of the note next to it, the one that leaves the fewest half steps. */
function withNotes(notes, chord) {
  const own = [...new Set(chord.filter((n) => n !== NONE).map((n) => mod(n)))]; let now = new Set(notes); const steps = (l) => [...l].filter((n) => l.has(mod(n + 1))).length;
  for (const n of own.slice(1).concat(own[0])) { if (now.has(n)) continue; const ways = [mod(n - 1), mod(n + 1)].filter((x) => now.has(x) && !own.includes(x)).map((x) => new Set([...now, n].filter((y) => y !== x))).sort((a, b) => steps(a) - steps(b)); now = ways[0] || new Set([...now, n]); }
  return [...now].sort((a, b) => a - b);
}
const full = (list) => [...list, ...Array(12 - list.length).fill(NONE)], both = (list) => ({ up: full(list), down: full(list) });
const scaleFor = (key, chord) => both(withNotes(SCALES[key?.minor ? 'minor' : 'major'].map((n) => mod(n + (key?.root || 0))), chord));
const fitting = (scale, chord) => { const bare = (l) => l.filter((n) => n !== NONE); return { up: full(withNotes(bare(scale.up), chord)), down: full(withNotes(bare(scale.down), chord)) }; };
/** The key that a row of chords makes likely. */
export function keyFrom(s) { const sum = new Float32Array(12); s.chords.forEach((c, i) => { const long = (s.chords[i + 1]?.at ?? c.at + 4) - c.at; for (const n of new Set(c.chord.slice(1))) if (n !== NONE) sum[n] += long * (n === c.chord[1] ? 1.5 : 1); }); return keyOf(sum); }

// ---- The two files
// The console plays 32028.5 samples a second and steps through a recording by 4096ths of one: an audio of 32000 lasts
// a little longer than it says. Tried in Dolphin: 1.00009 times.
const slowness = (rate) => { const step = 4096 * rate / 32028.5; return step / Math.floor(step); }, straight = (r, slow) => (slow === 1 ? r : { ...r, marks: r.marks.map((l) => l.map((t) => t / slow)), changes: r.changes.map((c) => ({ ...c, time: c.time / slow })), end: r.end / slow });
/** note: what else to keep with it. alone: for Galaxy 1, see buildRhythm. */
export function songFiles(s, note = {}, alone = false) {
  const chords = [], scales = [], one = new Map(), sets = new Map(), few = s.chords.length <= MOST, place = (map, list, key, value) => { if (!map.has(key)) { map.set(key, list.length); list.push(value); } return map.get(key); };
  // As on the disc each change has a chord of its own, so that one of them can become another; not when there are too many.
  const changes = s.chords.map((c, i) => { const scale = c.scale || scaleFor(s.key, c.chord); return { time: i ? timeAt(s, c.at) : 0, chord: place(one, chords, few ? i : String(c.chord), c.chord), scale: place(sets, scales, `${scale.up}/${scale.down}`, scale) }; });
  if (chords.length > 255 || scales.length > 255) throw new Error('This music has too many different chords'); const { bpm, first, steady, down, fast, key, length, rate, loop } = s, slow = alone ? slowness(rate) : 1;
  const sequence = buildRhythm({ beats: beatsOf(s), changes, length, loop, bpm, fast, alone, slow, note: { v: 1, ...(alone && { slow }), bpm, first, steady, down, fast, key, length, rate, loop, scales: s.chords.some((c) => c.scale), ...note } }); if (sequence.length > BIGGEST) throw new Error('This music is too long for the effects to follow it'); return { sequence, chords: buildChords({ chords, scales }) };
}
/** A song from its two files, those of the game too. */
export function readSong(sequence, list) {
  const d = open(sequence), note = noteOf(d), r = straight(parseRhythm(d), note?.slow || 1), { chords, scales } = parseChords(list), marks = r.marks[0]; if (!marks.length || !r.changes.length) return null; const p = 60 / (note?.bpm || r.tempo), even = marks.every((t, i) => !i || Math.abs(t - marks[i - 1] - p) < 0.004), steady = note ? note.steady : even, fast = Math.round(r.marks[3].length / marks.length) || fastIn(r.tempo);
  const s = { bpm: note?.bpm || r.tempo, first: note?.first ?? marks[0], steady, beats: steady ? null : marks, down: note?.down ?? 0, fast: note?.fast ?? fast, key: note?.key || null, length: note?.length ?? r.end, rate: note?.rate ?? 32000, loop: note?.loop ?? null, chords: r.changes.filter((c) => chords[c.chord]).map((c) => ({ at: 0, time: c.time, chord: chords[c.chord], ...((!note || note.scales) && scales[c.scale] ? { scale: scales[c.scale] } : {}) })) };
  s.chords = s.chords.map(({ time, ...c }, i) => ({ ...c, at: i ? Math.max(0, half(beatAt(s, time))) : 0 })); const song = tidy(s); song.key ||= keyFrom(song); return song;
}

// ---- In the game
const nameIn = (key) => key.toLowerCase(), seqPath = (key) => `own_${nameIn(key)}_midi_cnv.szs`, listPath = (key) => `own_${nameIn(key)}_midi.cit`;
export class Songs {
  constructor(game, music) { this.game = game; this.music = music; this.lists = null; this.beats = null; }
  async load() { [this.lists, this.beats] = await Promise.all([CHORDS, BEATS].map((p) => this.game.archive(p).catch(() => null))); return this; }
  // Galaxy 2 has a table that says which sequence goes beside which audio. Galaxy 1 finds it by the name of the track.
  #row(id) { return this.music.multi?.rows.find((r) => r.MultiBgmName === id) || null; }
  /** The name of what goes beside a track, or null when nothing can. */
  besideOf(id) { if (!id) return null; if (this.music.multi) return this.#row(id)?.BgmName || null; const n = /^MBGM_/.test(id) ? id.slice(1) : ''; return this.music.songs.has(n) ? n : null; }
  /** Can the beats and the chords of this track be written? */
  can(id) { return !!this.lists && !!this.beats && !!this.besideOf(id) && !!this.music.streamOf(id); }
  // An added track has its own name, which never has a line in it; one of the disc another beginning.
  #key(id) { const own = /^MBGM_OWN_(\w+)$/.exec(id); return own ? own[1] : `Disc_${id.slice(5)}`; }
  /** The two files of a track, the editor's or those of the game: { sequence, list, own }, or null. */
  filesOf(id) {
    const x = this.can(id) ? this.music.songs.get(this.besideOf(id)) : null; if (!x || x.chords === NO_CHORDS || !x.follow) return null;
    const list = byNumber(this.lists.arc, x.chords), sequence = byNumber(this.beats.arc, x.sequence); return list && sequence ? { sequence, list, own: same(sequence.path, seqPath(this.#key(id))) } : null;
  }
  /** Was the song of this track written here? */
  isOwn(id) { return !!this.filesOf(id)?.own; }
  read(id) { const f = this.filesOf(id); return f ? readSong(f.sequence.data, f.list.data) : null; }
  #targets() { return [this.beats, this.lists, this.music.doc, ...(this.music.multi ? [this.music.multi] : [])]; }
  /** Gives a track this song. */
  write(id, song, label = 'Beat and chords', merge = null) {
    if (!this.can(id)) throw new Error('The effects cannot follow this track'); const key = this.#key(id), old = this.filesOf(id), was = old?.own ? noteOf(open(old.sequence.data))?.was : this.#now(id), made = songFiles(song, { was }, !this.music.multi), packed = packRhythm(made.sequence);
    this.game.edit(label, this.#targets(), () => {
      this.beats.setFile(seqPath(key), packed); this.beats.file(seqPath(key)).flags = 0x95; this.lists.setFile(listPath(key), made.chords); if (!old?.own) this.#point(key);
      // How many beats there are before the part that repeats and in it: the game keeps count of them with these.
      const r = this.#row(id); if (r) { const beats = beatsOf(song), [from, to] = song.loop || [0, 0], before = song.loop ? beats.filter((t) => t < from - 0.02).length : 0; Object.assign(r, { BgmName: songId(key), BeatRatio: 1, IntoBeat: before, LoopBeat: song.loop ? beats.filter((t) => t >= from - 0.02 && t < to - 0.02).length : 0, LoopStartSample: Math.round(from * song.rate), LoopEndSample: Math.round(to * song.rate) }); }
    }, merge && `song:${id}:${merge}`);
  }
  /** What the game has for a track now, to go back to it. */
  #now(id) { const r = this.#row(id), name = this.besideOf(id), x = this.music.songs.get(name); return r ? { bgm: name, beats: [r.IntoBeat, r.LoopBeat, r.LoopStartSample, r.LoopEndSample] } : { sequence: x.sequence, chords: x.chords, follow: x.follow }; }
  /** Takes away the song written here: a track of the disc has its own again, an added one has none. */
  remove(id, label = 'No beat and chords') {
    const f = this.filesOf(id); if (!f?.own) return; const key = this.#key(id), was = noteOf(open(f.sequence.data))?.was, r = this.#row(id);
    this.game.edit(label, this.#targets(), () => {
      this.beats.removeFile(seqPath(key)); this.lists.removeFile(listPath(key)); this.#point(null, r ? null : { name: this.besideOf(id), was });
      if (r) { const [IntoBeat, LoopBeat, LoopStartSample, LoopEndSample] = was?.beats || [0, 0, 0, 0]; Object.assign(r, { BgmName: was?.bgm || SILENT, IntoBeat, LoopBeat, LoopStartSample, LoopEndSample }); }
    });
  }
  // The sound table names the files by their numbers, which move when one goes away: all those of the editor are written again.
  #point(key, back = null) {
    const m = this.music, numbers = (doc) => { const ids = numbersOf(doc.arc); return (path) => { for (const [f, n] of ids) if (same(f.path, path)) return n; return null; }; }, seq = numbers(this.beats), list = numbers(this.lists);
    if (m.multi) { const keys = addedSongs(m.doc.data).map((x) => x.name); if (key && !keys.includes(key)) keys.push(key); m.doc.data = yaz0Compress(withSongs(m.doc.data, keys.filter((k) => seq(seqPath(k)) !== null && list(listPath(k)) !== null).map((k) => ({ name: k, sequence: seq(seqPath(k)), chords: list(listPath(k)) })))); return; }
    let d = open(m.doc.data); for (const name of m.songs.keys()) { const k = `Disc_${name.slice(4)}`, sequence = seq(seqPath(k)), chords = list(listPath(k)); if (sequence !== null && chords !== null) d = withSong(d, name, { sequence, chords, follow: 1 }); } if (back?.was) d = withSong(d, back.name, back.was); m.doc.data = yaz0Compress(d);
  }
}
