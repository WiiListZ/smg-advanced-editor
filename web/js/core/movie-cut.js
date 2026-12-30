// A movie put together from pieces: other movies, videos and pictures one after the other, with words over them and
// sounds below. All times are frames of the new movie. A cut is plain data and is never changed: every function gives a
// new one, so undo is keeping the old one.
//
//   clips   [{ id, source, from, frames, fit, volume, fadeIn, fadeOut }]   from: where in the source it begins
//   texts   [{ id, text, at, frames, size, place, color }]
//   sounds  [{ id, source, at, from, frames, volume, fadeIn, fadeOut }]
//   height  lines of the picture: 368 like the movies of the game, 448 for the whole screen
//   subtitles [{ id, message, at, frames }]   those the game shows itself, in the language of the player
let count = 0; export const newId = () => `m${++count}`;
export const newCut = (fps, more = {}) => ({ fps, height: 368, clips: [], texts: [], sounds: [], subtitles: [], ...more });
export const newClip = (source, frames, more = {}) => ({ id: newId(), source, from: 0, frames, fit: 'bars', volume: 1, fadeIn: 0, fadeOut: 0, ...more });
export const lengthOf = (cut) => cut.clips.reduce((n, c) => n + c.frames, 0);
/** The clips with the frame each one begins at. */
export const placed = (cut) => { let at = 0; return cut.clips.map((clip) => { const start = at; at += clip.frames; return { clip, start }; }); };
/** The clip at a frame; the last one also has the end. */
export function clipAt(cut, f) { const list = placed(cut); return list.find((x) => f >= x.start && f < x.start + x.clip.frames) || (f >= 0 ? list.at(-1) : list[0]) || null; }
/** What is seen at a frame: the clip, the frame of its source, how bright it is, the words over it. */
export function pictureOf(cut, f) {
  const at = clipAt(cut, f); if (!at) return null; const { clip } = at, k = Math.max(0, Math.min(clip.frames - 1, f - at.start));
  return { clip, at: clip.from + k, light: lightOf(clip, k), texts: cut.texts.filter((t) => f >= t.at && f < t.at + t.frames && t.text.trim()) };
}
export const lightOf = (c, k) => Math.max(0, Math.min(1, c.fadeIn ? (k + 1) / (c.fadeIn + 1) : 1, c.fadeOut ? (c.frames - k) / (c.fadeOut + 1) : 1));

// Where a frame of the old cut is in the new one: the same picture of the same source, in the same clip when it is still there.
function follow(before, after, f) {
  const at = clipAt(before, f); if (!at || f >= at.start + at.clip.frames) return at ? lengthOf(after) + (f - lengthOf(before)) : f; const { clip } = at, picture = clip.from + f - at.start, has = placed(after).filter((x) => x.clip.source === clip.source && picture >= x.clip.from && picture < x.clip.from + x.clip.frames), to = has.find((x) => x.clip.id === clip.id) || has.find((x) => x.clip.of === clip.id) || has[0];
  return to ? to.start + picture - to.clip.from : null;
}
/** Words and sounds go with the picture they were put on. What was on a part that is gone goes with it; a sound begins where that part was. */
function settle(before, after) {
  const words = (list) => list.flatMap((t) => { let first = null, last = null; for (let f = t.at; f < t.at + t.frames; f++) { const to = follow(before, after, f); if (to === null) continue; if (first === null) first = to; else if (to !== last + 1) break; last = to; } return first === null ? [] : [{ ...t, at: first, frames: last - first + 1 }]; });
  const sounds = after.sounds.map((s) => { let to = follow(before, after, s.at); for (let f = s.at; to === null && f < lengthOf(before); f++) to = follow(before, after, f); return { ...s, at: Math.max(0, to ?? Math.max(0, lengthOf(after) - 1)) }; });
  return { ...after, texts: words(after.texts), subtitles: words(after.subtitles), sounds };
}
const withClips = (cut, clips) => settle(cut, { ...cut, clips });
const clean = (c) => { const n = { ...c, frames: Math.max(1, Math.round(c.frames)), from: Math.max(0, Math.round(c.from)) }; n.fadeIn = Math.min(Math.round(n.fadeIn), n.frames); n.fadeOut = Math.min(Math.round(n.fadeOut), n.frames - n.fadeIn); return n; };

/** New clips at a place of the row (default: the end). */
export const addClips = (cut, clips, index = cut.clips.length) => withClips(cut, [...cut.clips.slice(0, index), ...clips.map(clean), ...cut.clips.slice(index)]);
/** Changes a clip, text, sound or subtitle: its settings, not where the others are. */
export const change = (cut, id, values) => ({ ...cut, clips: cut.clips.map((c) => (c.id === id ? clean({ ...c, ...values }) : c)), ...Object.fromEntries(['texts', 'sounds', 'subtitles'].map((k) => [k, cut[k].map((t) => { if (t.id !== id) return t; const n = { ...t, ...values }; return { ...n, at: Math.max(0, Math.round(n.at)), frames: Math.max(1, Math.round(n.frames)) }; })])) });
/** Cuts the clip at a frame in two. The same cut when there is nothing to cut there. */
export function split(cut, f) {
  const at = clipAt(cut, f), k = at ? f - at.start : 0; if (!at || k <= 0 || k >= at.clip.frames) return cut; const c = at.clip, i = cut.clips.indexOf(c);
  return { ...cut, clips: [...cut.clips.slice(0, i), clean({ ...c, frames: k, fadeOut: 0 }), clean({ ...c, id: newId(), of: c.id, from: c.from + k, frames: c.frames - k, fadeIn: 0 }), ...cut.clips.slice(i + 1)] };
}
/** Takes out everything from frame a up to b; what comes after moves up. */
export function cutOut(cut, a, b) { [a, b] = [Math.max(0, Math.min(a, b)), Math.min(lengthOf(cut), Math.max(a, b))]; if (b <= a) return cut; const two = split(split(cut, a), b), gone = new Set(placed(two).filter((x) => x.start >= a && x.start < b).map((x) => x.clip)); return withClips(two, two.clips.filter((c) => !gone.has(c))); }
/** Keeps only from frame a up to b. */
export const keepOnly = (cut, a, b) => cutOut(cutOut(cut, b, lengthOf(cut)), 0, a);
export const remove = (cut, id) => (cut.clips.some((c) => c.id === id) ? withClips(cut, cut.clips.filter((c) => c.id !== id)) : { ...cut, texts: cut.texts.filter((t) => t.id !== id), sounds: cut.sounds.filter((t) => t.id !== id), subtitles: cut.subtitles.filter((t) => t.id !== id) });
/** Puts a clip at another place of the row. */
export function moveClip(cut, id, index) { const c = cut.clips.find((x) => x.id === id), rest = cut.clips.filter((x) => x.id !== id); if (!c) return cut; index = Math.max(0, Math.min(rest.length, index)); return cut.clips.indexOf(c) === index ? cut : withClips(cut, [...rest.slice(0, index), c, ...rest.slice(index)]); }
/** Which place of the row a clip gets when its middle is dropped at a frame. */
export function placeFor(cut, id, f) { let at = 0, i = 0; for (const c of cut.clips) { if (c.id === id) continue; if (f < at + c.frames / 2) return i; at += c.frames; i++; } return i; }
/** Moves the beginning or the end of a clip by some frames, as far as its source goes. longest: frames of the source, Infinity for a still picture. */
export function trim(cut, id, side, by, longest) {
  const c = cut.clips.find((x) => x.id === id); if (!c) return cut; by = Math.round(by); let n;
  if (side === 'start') { by = Math.min(c.frames - 1, longest === Infinity ? by : Math.max(-c.from, by)); n = { ...c, from: longest === Infinity ? 0 : c.from + by, frames: c.frames - by }; } else n = { ...c, frames: Math.max(1, Math.min(longest - c.from, c.frames + by)) };
  return withClips(cut, cut.clips.map((x) => (x === c ? clean(n) : x)));
}
/** Another clip with the same settings right after it. */
export function twice(cut, id) { const i = cut.clips.findIndex((c) => c.id === id); if (i < 0) return cut; const c = cut.clips[i]; return addClips(cut, [{ ...c, id: newId() }], i + 1); }

/** Is the picture of this frame the one of the source, untouched? Then it is copied and stays as sharp as it is. */
export const plain = (p) => !!p && p.light === 1 && !p.texts.length;
/** Does the sound at a frame come from the clip alone, as it is there? */
export const plainSound = (cut, p, f) => !!p && p.light === 1 && p.clip.volume === 1 && !cut.sounds.some((s) => f >= s.at && f < s.at + s.frames);
/** The sound of the whole cut: two channels at `rate`. pcmOf(source): its channels at that rate, or null when it is silent. */
export function mix(cut, rate, pcmOf) {
  const per = rate / cut.fps, total = Math.round(lengthOf(cut) * per), out = [new Float32Array(total), new Float32Array(total)];
  const put = (item, at) => {
    const pcm = pcmOf(item.source); if (!pcm || !item.volume) return; const from = Math.round(item.from * per), start = Math.round(at * per), n = Math.min(Math.round((at + item.frames) * per) - start, total - start, pcm[0].length - from), rise = item.fadeIn * per, fall = item.fadeOut * per, len = Math.round(item.frames * per);
    for (const c of [0, 1]) { const x = pcm[Math.min(c, pcm.length - 1)], o = out[c]; for (let i = 0; i < n; i++) { let g = item.volume; if (i < rise) g *= i / rise; if (len - i < fall) g *= (len - i) / fall; o[start + i] += x[from + i] * g; } }
  };
  for (const { clip, start } of placed(cut)) put(clip, start); for (const s of cut.sounds) put(s, s.at);
  return out.map((o) => { const i = new Int16Array(total); for (let k = 0; k < total; k++) i[k] = Math.max(-32768, Math.min(32767, Math.round(o[k]))); return i; });
}
/** Moments of an old movie (frames) in the new one made from it: null when that picture is gone. source: which clips are the old movie. */
export function momentsOf(cut, source) { const list = placed(cut).filter((x) => x.clip.source === source); return (f) => { const x = list.find((x) => f >= x.clip.from && f < x.clip.from + x.clip.frames); return x ? x.start + f - x.clip.from : null; }; }
