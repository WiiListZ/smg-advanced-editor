// An arpeggio of its own for one galaxy (Galaxy 2). The game has one pattern of notes for each effect: another
// one is added beside it, and a script of the whole game gives it in the galaxies that want it.
import { ARPEGGIOS } from '../data/arpeggios.js';

export const SCRIPT = 'GalaxyArpeggios', MARK = '-- Made by the Musical effects page of Audio: which effect each galaxy has in place of another.';
// The page had another name before.
const made = (text) => /^-- Made by the (Musical effects|Arpeggios) page of Audio/.test(text || '');
const LINE = /^\s*\{ "(\w+)", "(ME_\w+)", "(ME_\w+)" \},$/gm;
/** What the script says: [{ stage, from, to }]. */
export const readOwn = (text) => [...(text || '').matchAll(LINE)].map(([, stage, from, to]) => ({ stage, from, to }));
export const writeOwn = (list) => `${MARK}
mod {}

local own = {
${list.map((x) => `  { "${x.stage}", "${x.from}", "${x.to}" },\n`).join('')}}

-- The function with which the game starts every arpeggio.
kamek.branch("startSystemME__2MRFPCc", "text", function(name)
  for _, o in ipairs(own) do
    if o[2] == name and game.isGalaxy(o[1]) then return kamek.original(o[3]) end
  end
  return kamek.original(name)
end)
`;
const nameOf = (stage, from) => `ME_OWN_${stage}_${from.replace(/^ME_/, '')}`;
/** Which effect of the game one of these stands for, and in which galaxy, or null. */
export function ownOf(name) { const m = /^ME_OWN_(\w+)$/.exec(name || ''), from = m && Object.keys(ARPEGGIOS).filter((k) => m[1].endsWith(k.slice(2))).sort((a, b) => b.length - a.length)[0]; return from ? { from, stage: m[1].slice(0, -(from.length - 2)) } : null; }
/** Every arpeggio that belongs to one galaxy: [{ stage, from, to }]. */
export const allOwn = (game) => listOf(game);
const file = (game) => game.scripts?.file(SCRIPT) || null, listOf = (game) => readOwn(game.scripts?.get(SCRIPT)?.text);
/** The effect a galaxy has in place of this one: its name, or null. */
export const inGalaxy = (game, stage, from) => listOf(game).find((x) => x.stage === stage && x.from === from)?.to || null;
/** Gives a galaxy a copy of an effect, to be changed on its own. Returns its name. */
export function addToGalaxy(game, arpeggios, stage, from) {
  const had = inGalaxy(game, stage, from); if (had && arpeggios.effect(had)) return had; const f = file(game); if (!f) throw new Error('Only Galaxy 2 can do this: it takes a script'); if (f.text && !made(f.text)) throw new Error(`The script ${SCRIPT} is not the one the editor makes: rename it first`);
  const to = nameOf(stage, from), text = writeOwn([...listOf(game).filter((x) => x.to !== to), { stage, from, to }]); // Its notes are still there when only the script was deleted.
  if (arpeggios.effect(to)) game.edit('New musical effect', [f], () => { f.text = text; }); else arpeggios.copy(from, to, [f], () => { f.text = text; }); return to;
}
/** Runs fn with the name of the effect to change, in one undo step: the one of the whole game, or with a stage the one of that galaxy, which gets it now if it had none. */
export function changeIn(game, arpeggios, stage, from, fn) { return stage ? game.history.join(() => fn(addToGalaxy(game, arpeggios, stage, from))) : fn(from); }
/** Gives the notes a galaxy has to another one, or with no stage to every galaxy: then it needs none of its own any more. */
export function giveTo(game, arpeggios, name, stage) {
  const own = ownOf(name), e = arpeggios.effect(name); if (!own || !e) return; const take = (to) => arpeggios.change(to, 'Copy a musical effect', () => ({ ...e, name: to }));
  game.history.join(() => { if (stage) take(addToGalaxy(game, arpeggios, stage, own.from)); else { take(own.from); removeFromGalaxy(game, arpeggios, name); } });
}
/** Takes it away: the galaxy has the one of the whole game again. */
export function removeFromGalaxy(game, arpeggios, name) { const f = file(game), left = listOf(game).filter((x) => x.to !== name), mine = made(f?.text); arpeggios.remove(name, mine ? [f] : [], () => { if (mine) f.text = left.length ? writeOwn(left) : null; }); }
