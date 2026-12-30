// What everybody does at a frame of a cutscene, worked out from its tables: who is there, where, and in
// which animation. Actions that run an object's own code say nothing about how it looks; for those the
// animations of its model tell most of the story (a gate has "Open", a whole scene has one of its name).
import { actionKind } from '../data/cutscene-words.js';

const base = (n) => String(n || '').replace(/^.*\//, '').replace(/\.[^.]+$/, '').toLowerCase(), plain = (n) => base(n).replace(/[^a-z0-9]/g, '');
// Words of a part's name, and the animations that show it. The first one the object has is taken.
const MEANS = [
  [/\bopen/, ['open', 'move']], [/\bclos/, ['close']], [/vanish|disappear|\bleaves|removed|rescued/, ['disappear', 'vanish', 'leave', 'move']], [/break|crumbl|explo|destroy|blows/, ['break', 'crash', 'destroy', 'move', 'death']],
  [/recover|comes back|revival|grows|machine starts/, ['revival', 'recover', 'comeback']], [/transform|change/, ['metamorphosis', 'transform', 'change']], [/appear|enters|arrival|comes up|comes out|comes into/, ['appear', 'enter', 'arrival', 'rise', 'move']],
  [/rises|goes up/, ['rise', 'up', 'move']], [/falls|comes down|goes down|down\b/, ['fall', 'down', 'move']], [/turns|rotat|screw/, ['rotate', 'turn', 'move']], [/being hit|damage/, ['damage']], [/surpris/, ['surprise', 'surprised', 'reaction']],
  [/jump/, ['jump']], [/spin/, ['spin']], [/talk|line|introduc|explan|audience|shout/, ['talk']], [/moves|starts|take-off/, ['move']],
], GOES = /vanish|disappear|removed|\bbreaks|crumbles|explodes/;
const SEEN = { appear: true, leave: false }, SHOWN = { show: true, hide: false }, OWN = new Set(['own', 'state', 'aOn', 'bOn']), TALK = new Set(['talk', 'talk2', 'talk3']);

/** The animation of an object that lasts the whole cutscene: { name, from } or null. cameras: the events of the camera track. own: a scene made here, where a name or a length that fits is only chance. */
export function wholeScene(anims, { sheet, total, cameras = [], like = [], known = '', own: mine = false }) {
  if (known && anims.has(known)) return { name: known, from: 0 };
  for (const e of cameras) { const n = base(e.row.AnimCameraName); if (n && anims.has(n)) return { name: n, from: e.start }; }
  for (const n of like) if (anims.has(n)) return { name: n, from: 0 };
  if (mine) return null;
  const s = plain(sheet).replace(/^demo/, '').replace(/demo$/, ''), own = [...anims.values()].filter((a) => /^demo/.test(base(a.name)) && a.frames > 60), rest = (a) => plain(a.name).replace(/^demo/, ''), close = own.filter((a) => Math.abs(a.frames - total) <= 5).sort((a, b) => Math.abs(a.frames - total) - Math.abs(b.frames - total));
  const best = own.find((a) => rest(a) === s) || close.find((a) => rest(a).includes(s) || s.includes(rest(a))) || (close.length === 1 ? close[0] : null); return best ? { name: base(best.name), from: 0 } : null;
}
/** Which animation most likely shows an action of the object's own code: a name, or null. */
export function likelyAnimation(anims, { part = '', sheet = '', kind = 'own' }) {
  const no = String(sheet).match(/(\d)\D*$/)?.[1], text = part.toLowerCase(), more = String(sheet).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(), has = (n) => [n + (no ?? ''), n].find((x) => anims.has(x)) || null;
  if (kind === 'appear') return has('appear'); if (TALK.has(kind)) return has('talk');
  for (const t of [text, more]) for (const [say, names] of MEANS) if (say.test(t)) { const n = names.map(has).find(Boolean); if (n) return n; }
  const once = [...anims.values()].filter((a) => !a.loop && a.frames > 1); return has('move') || (anims.size <= 2 && once.length === 1 ? base(once[0].name) : null);
}

/**
 * What everyone does, as cues in the order they happen: { actors: Map(id → cues), mario: cues, own: [cue] }.
 * actors: [{ id, castId, named(name), anims: Map(lower case name → { name, frames, loop }) }].
 * say(name): the English words for the name of a part. known: the animation of the whole scene, when it is known. own: the scene was made here.
 * own: what runs only an object's own code and could not be shown.
 */
export function rehearse(cut, { game, actors, mario = new Map(), say = (n) => n, known = '', own = false }) {
  const l = cut.layout(), cameras = cut.events('camera', l).filter((e) => e.part).sort((a, b) => a.start - b.start), sheet = cut.item.sheet, out = { actors: new Map(), mario: [], own: [], total: l.end }, scenes = [];
  const acts = cut.events('action', l).filter((e) => e.part).sort((a, b) => a.start - b.start);
  for (const a of actors) {
    const cues = [], whole = wholeScene(a.anims, { sheet, total: l.end, cameras, known, own }); if (whole) { cues.push({ at: Math.max(0, whole.from), anim: { ...whole, guess: true, whole: true } }); scenes.push(whole.name); }
    for (const e of acts) {
      const r = e.row, id = r.CastID ?? -1; if (!a.named(r.CastName) || (id >= 0 && id !== a.castId)) continue;
      const kind = actionKind(game, r.ActionType), cue = { at: e.start, kind, row: r }, part = say(r.PartName), given = base(r.AnimName); if (kind in SEEN) cue.there = SEEN[kind]; if (kind in SHOWN) cue.shown = SHOWN[kind]; if (r.PosName) cue.place = r.PosName; if (TALK.has(kind)) cue.talks = e.start + Math.max(1, e.length);
      if (given) { if (a.anims.has(given)) cue.anim = { name: given, from: e.start }; else if (a.anims.size) cue.missing = r.AnimName; }
      else if (OWN.has(kind) || TALK.has(kind) || kind === 'appear') {
        const name = a.anims.size ? likelyAnimation(a.anims, { part, sheet, kind }) : null;
        if (name) cue.anim = { name, from: e.start, guess: true }; else if ((kind === 'own' || kind === 'state') && GOES.test(part.toLowerCase())) { cue.there = false; cue.guess = true; } else if (OWN.has(kind) && !whole) out.own.push({ ...cue, actor: a });
      }
      // A talk goes back to what was there before, everything else stays in its last picture.
      if (cue.anim && TALK.has(kind)) cue.anim.until = cue.talks; cues.push(cue);
    }
    if (cues.length) out.actors.set(a.id, cues);
  }
  // An animation made for the whole scene starts again where it was at every part, over anything else he was told to do.
  const m = wholeScene(mario, { sheet, total: l.end, cameras, like: scenes, known, own }), next = (f) => l.parts.map((p) => p.start).find((s) => s >= f), turns = cut.events('player', l).filter((e) => e.part).sort((a, b) => a.start - b.start); if (m) out.mario.push({ at: Math.max(0, m.from), anim: { ...m, guess: true, whole: true } });
  for (const e of turns) { const r = e.row, cue = { at: e.start, row: r }, given = base(r.BckName); if (r.PosName) cue.place = r.PosName; if (r.Visible === 0 || r.Visible === 1) cue.shown = r.Visible === 1; if (given) { if (!mario.has(given)) cue.missing = r.BckName; else if (!m || given === m.name) cue.anim = { name: given, from: e.start }; else if (next(e.start) !== e.start) cue.anim = { name: given, from: e.start, until: next(e.start) ?? Infinity }; } else if (r.PosName) cue.anim = null; out.mario.push(cue); }
  return out;
}
/** Where things are at a frame: { there, shown, place, anim: { name, from, … } | null, talks }. */
export function stateAt(cues, frame, anims = new Map()) {
  // Who only appears later is not there before, unless it has something to do by then.
  const first = (k) => cues.find((c) => c[k] !== undefined && !c.guess)?.[k], comes = cues.find((c) => c.there !== undefined && !c.guess), s = { there: !comes?.there || cues.some((c) => c.at < comes.at && (c.place || c.talks)), shown: first('shown') !== true, place: null, anim: null, talks: false }; let whole = null;
  for (const c of cues) {
    if (c.at > frame) break; if (c.there !== undefined) s.there = c.there; if (c.shown !== undefined) s.shown = c.shown; if (c.place) s.place = c.place; if (c.talks) s.talks = frame < c.talks; if (c.anim === undefined) continue; const a = c.anim;
    if (a?.whole) { whole = s.anim = a; continue; } if (whole && (a === null || a.guess)) continue; // what runs through the whole scene goes on under what is only a guess
    const last = a && frame >= a.from + (anims.get(a.name)?.frames ?? 0); if (a?.until !== undefined ? frame >= a.until : a?.guess && last && anims.has('wait')) { s.anim = whole; continue; } s.anim = a;
  }
  return s;
}
