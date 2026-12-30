// What becomes of a try played in Dolphin: the .gst of Ghost Luigi or the .pad of a Cosmic Spirit and a Tip
// Network, and the archive of the galaxy that holds them. What is in the files is in formats/ghost.js.
import { ghostFile, ghostPath, readGst, readPad, readings, writeGst, writePad } from '../formats/ghost.js';
import { LUIGI_ANIMS, PLAYER_ANIMS } from '../data/player-anims.js';

/** Numbers of one frame of a try: place, turn, size, frame and speed of the animation, its four tracks. */
const SEEN = 15;
/** The number the game makes of a name: over its bytes, taken as numbers from -128 to 127. */
export const nameHash = (s) => { let h = 0; for (const c of s) h = (Math.imul(h, 31) + ((c.charCodeAt(0) << 24) >> 24)) >>> 0; return h; };

/** Where Mario was in each frame, [x, y, z]. A frame that was seen a moment too early has the place of the one before: it is put in the middle again. */
export function wayOf(take) {
  const n = take.seen.length / SEEN, out = Array.from({ length: n }, (_, i) => [...take.seen.subarray(i * SEEN, i * SEEN + 3)]), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 2; i + 1 < n; i++) { if (far(out[i], out[i - 1])) continue; const was = far(out[i - 1], out[i - 2]), next = far(out[i + 1], out[i]); if (was > 1 && next > was * 1.6 && next < was * 2.6) out[i] = [0, 1, 2].map((k) => (out[i - 1][k] + out[i + 1][k]) / 2); }
  return out;
}
/** Frames for a .gst, from a frame of the try up to another one. */
export function framesOf(take, from = 0, to = take.seen.length / SEEN) {
  const way = wayOf(take), out = [];
  for (let i = Math.max(0, from); i < Math.min(way.length, to); i++) { const s = take.seen.subarray(i * SEEN, i * SEEN + SEEN), key = take.anims[take.anim[i * 2]] || '#', name = key.slice(1); out.push({ pos: way[i], rot: [...s.subarray(3, 6)], scale: [...s.subarray(6, 9)], name: key[0] === '=' ? name : '', hash: key[0] === '=' || !name ? 0 : nameHash(name), frame: s[9], rate: s[10], tracks: [...s.subarray(11, 15)] }); }
  return out;
}
/** The file with the animation a frame shows, without .bck: of the four that can be mixed, the one there is most of. */
export function animOf(frame, luigi = false) { const f = PLAYER_ANIMS.get(frame.hash || nameHash(frame.name || '')); if (!f) return ''; let best = 0; for (let i = 1; i < f.length; i++) if (frame.tracks[i] > frame.tracks[best]) best = i; const n = f[best] || f[0]; return luigi && LUIGI_ANIMS[n] || n; }
/** The frame of a recording, from a first one on, in which the player comes nearest to a place. */
export function nearestFrame(frames, at, from = 0) { let best = from, d = Infinity; for (let i = from; i < frames.length; i++) { const p = frames[i].pos, q = (p[0] - at[0]) ** 2 + (p[1] - at[1]) ** 2 + (p[2] - at[2]) ** 2; if (q < d - 1) { d = q; best = i; } } return best; }
/** The last frame of a .pad in which a button is held: also what is pressed in a talk, where nobody moves, is part of it. */
export function lastButton(pad) { let last = 0; for (const r of readings(readPad(pad).frames)) if (r.now[0] | r.now[1] | r.now[2] | r.now[3]) last = r.frame; return last; }
/** The part of a try to begin with: up to where the player stops (busy: not before this frame), and for Ghost Luigi (near: his place) from where he is passed. The moments marked with button 2 go before. */
export function usualPart(frames, marks = [], near = null, busy = 0) {
  const far = (i) => Math.hypot(...[0, 1, 2].map((k) => frames[i].pos[k] - frames[i - 1].pos[k])); let end = frames.length - 1; while (end > 1 && end > busy && far(end) < 1) end--; end = Math.min(frames.length - 1, end + 60);
  const from = near ? (marks.length > 1 || (marks.length === 1 && marks[0] < end / 2) ? marks[0] : nearestFrame(frames, near)) : 0, last = marks.at(-1); if (last > from && (marks.length > 1 || !near || last !== from)) end = last; return { from: Math.min(from, Math.max(0, end - 1)), to: end };
}
/** The .gst of a part of a try. */
export const gstOf = (take, from, to) => writeGst(framesOf(take, from, to));
/** The .pad of a try up to a frame. It always begins with the level, as the game shows it that way. */
export function padOf(take, to = Infinity) { if (!take.pad) throw new Error('This try has no save data with it.'); const p = readPad(take.pad); return writePad({ ...p, frames: p.frames.slice(0, to) }); }

// ---- The archive of a galaxy ------------------------------------------------------------------------------
export const ghostArchive = (galaxy) => `StageData/${galaxy}/${galaxy}Ghost.arc`;
/** The objects that show a recording, what they are called here, and the kind of file each needs. */
export const GHOST_OBJECTS = { GhostAttackGhost: { kind: 'luigi', title: 'Ghost Luigi' }, SuperDreamer: { kind: 'tips', title: 'Cosmic Spirit' }, Dreamer: { kind: 'tips', title: 'Tip Network' } };
/** Everything in a galaxy that shows a recording: { id, object, title, kind, number, star, stars, start, zone, zoneName, item, begins }.
    Ghost Luigi has one for every star he is in: his file has the number of the star, or with Galaxy Level Engine the one he is given. */
export function ghostsOf(stage, engine = false) {
  const out = [], order = [...new Set([stage.name, ...(stage.zoneList?.rows.map((r) => r.ZoneName) || [])])], all = (stage.scenarios?.rows || []).map((r) => r.ScenarioNo).sort((a, b) => a - b);
  for (const zone of stage.zones.values()) for (const item of zone.items('object')) {
    const about = GHOST_OBJECTS[item.row.name]; if (!about) continue; const seen = (n) => stage.layerOn(zone.name, item.layer, n) && zone.instances.some((i) => i.layers.every(([z, l]) => stage.layerOn(z, l, n))), stars = all.filter(seen), base = { object: item.row.name, ...about, item, stars, zone: Math.max(0, order.indexOf(zone.name)), zoneName: zone.name }, arg = item.row.Obj_arg0 ?? -1, own = item.row.Obj_arg7 ?? -1;
    if (about.kind === 'tips') { const start = Math.max(0, arg); out.push({ ...base, id: `${item.row.name}:${item.id}`, number: start, start, star: stars[0] || 1, begins: zone.items('start').some((s) => s.row.MarioNo === start) }); }
    else if (engine && own >= 0) out.push({ ...base, id: `${item.row.name}:${item.id}`, number: own, start: 0, star: stars[0] || 1, begins: true }); else for (const n of stars) out.push({ ...base, id: `${item.row.name}:${item.id}:${n}`, stars: [n], number: n, start: 0, star: n, begins: true });
  }
  const place = Object.keys(GHOST_OBJECTS); return out.sort((a, b) => place.indexOf(a.object) - place.indexOf(b.object) || a.number - b.number || a.zone - b.zone);
}
/** Why a try cannot become the recording of a place; empty when it can. */
export function unfit(take, target) {
  if (target.kind !== 'tips') return ''; if (take.luigi) return 'Played as Luigi. The game shows these recordings with Mario only.';
  if (take.start !== target.start || take.zone !== target.zone) return `It begins at start point ${take.start}${take.zone !== target.zone ? ' of another zone' : ''}. The recording has to begin at start point ${target.start}.`;
  if (target.stars.length && !target.stars.includes(take.scenario)) return `Played in star ${take.scenario}, where the ${target.title} is not.`;
  if (take.arrival) return 'It begins with Mario flying into the galaxy, which the recording would not do. Begin with "Record in Dolphin", or lose a life and go on.'; return take.pad ? '' : 'The progress of the player could not be read.';
}
/** The recordings an archive holds, by number. */
export function recordings(doc) { return (doc?.files || []).map((f) => ({ path: f.path, size: f.data.length, ...ghostFile(f.path) })).filter((r) => r.kind).sort((a, b) => a.kind.localeCompare(b.kind) || a.number - b.number); }
/** How long a recording is, in frames; 0 when it is damaged. */
export function lengthOf(kind, data) { try { return kind === 'tips' ? readPad(data).frames.length : readGst(data).length; } catch { return 0; } }
/** The archive of a galaxy, made when it has none: empty until something is put into it. */
export const openGhosts = async (game, galaxy) => (await game.archive(ghostArchive(galaxy))) || game.newArchive(ghostArchive(galaxy));
/** Puts a recording into the archive of a galaxy, in place of the one with its number. */
export async function putGhost(game, galaxy, kind, number, data) {
  if (!lengthOf(kind, data)) throw new Error(kind === 'tips' ? 'This is not a recording of the controller (.pad).' : 'This is not a recorded run (.gst).');
  const doc = await openGhosts(game, galaxy), path = ghostPath(kind, number), old = doc.files.find((f) => { const g = ghostFile(f.path); return g?.kind === kind && g.number === number; });
  game.edit(`Record ${path.split('/')[1]}`, [doc], () => { doc.arc.root = 'Stage'; doc.setFile(old?.path || path, data); }); return doc;
}
export async function dropGhost(game, galaxy, path) { const doc = await game.archive(ghostArchive(galaxy)); if (doc?.file(path)) game.edit(`Delete ${path.split('/').pop()}`, [doc], () => doc.removeFile(path)); }

// ---- From the start of the game to the place of the recording --------------------------------------------------
/** The script that goes there as soon as the game is up. show: plays the recording that is there, as 'Dreamer' or 'SuperDreamer' does. */
export function bootScript({ galaxy, star = 1, start = 0, zone = 0, show = '' }) {
  if (!/^\w+$/.test(galaxy)) throw new Error(`"${galaxy}" is not the name of a galaxy`); const at = [star, start, zone].map((n) => Math.trunc(Number(n) || 0)).join(', ');
  return `mod {}
-- Written by the editor for a recording: straight to the place it begins.
local gone = false
function onLevelStart(galaxy)
  if gone or galaxy ~= "FileSelect" then return end
  gone = true
  wait(1.5)
  game.loadProgress()
  game.knowItems()
  ${show ? `game.showTips("${galaxy}", ${at}, ${show === 'SuperDreamer'})` : `game.goTo("${galaxy}", ${at}, true)`}
end
`;
}
