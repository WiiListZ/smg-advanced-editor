// The Lua scripts of the mod that give a Power Star: which objects do it, when, and which star it is. The game
// links a star to an object by its name (AppearPowerStarObj), and an object made by a script has the script's name.
import { isShown } from './star-places.js';

/** The functions of the game that make a star appear. */
const CALLS = /\b(requestAppearPowerStar(FromBelow)?|appearPowerStar(WithoutDemo|ContinueCurrentDemo)|appearEventPowerStar)\b/, GIVES = /[:.]dropStar\s*\(|\b(requestAppearPowerStar(FromBelow)?|appearPowerStar(WithoutDemo|ContinueCurrentDemo)|appearEventPowerStar)\b/;
const WHEN = { onSwitchOn: 'when its switch A goes on', onSwitchOff: 'when its switch A goes off', onSwitchBOn: 'when its switch B goes on', onSwitchBOff: 'when its switch B goes off', onTouch: 'when Mario touches it', onLeave: 'when Mario leaves it', onSpin: 'when Mario spins into it', onStomp: 'when Mario jumps on it', onGroundPound: 'when Mario ground-pounds it', onStarBit: 'when a Star Bit hits it', onHit: 'when it is hit', onObjectTouch: 'when another object touches it', onLand: 'when it lands', onPathEnd: 'when it reaches the end of its path', onRemove: 'when it goes away', onMessage: 'when another script tells it to' };

/** The scripts whose objects give a star: themselves, or through a script they require. list: [{ name, uses, requires, text }]. → Set of names */
export function giving(list) {
  const by = new Map(list.map((s) => [s.name, s])), known = new Map(), ask = (s) => { if (known.has(s.name)) return known.get(s.name); known.set(s.name, false); const yes = [...s.uses].includes('star') || CALLS.test(s.text || '') || [...(s.requires || [])].some((n) => by.has(n) && ask(by.get(n))); known.set(s.name, yes); return yes; };
  return new Set(list.filter(ask).map((s) => s.name));
}
/** When a script gives its star, in words: from the event the call is in. */
export function whenGiven(text) {
  const bare = String(text || '').replace(/--\[\[[\s\S]*?\]\]|--[^\n]*/g, (m) => m.replace(/[^\n]/g, ' ')), at = bare.search(GIVES); let found = ''; if (at < 0) return 'when its script gives it';
  for (const m of bare.slice(0, at).matchAll(/^function\s+(\w+)/gm)) found = m[1]; return WHEN[found] || 'when its script gives it';
}
/** Objects of the mod's scripts that give a star: Map(name → { file, when }). */
export function starScripts(game) {
  const out = new Map(), files = game?.scripts?.active?.filter((f) => f.result.program) || [], yes = giving(files.map((f) => ({ name: f.name, uses: f.result.uses, requires: f.result.requires, text: f.text })));
  for (const file of files) if (yes.has(file.name)) for (const name of file.kind === 'object' ? [file.name, ...file.objects] : file.objects) if (!out.has(name)) out.set(name, { file, when: whenGiven(file.text) });
  return out;
}
/** The star an object of a script gives while `scene` is played, as the code of the scripts looks for it: the one that waits for its name, or that of the mission. 0: none. */
export function starOfScript(stage, name, scene) {
  const rows = stage.scenarios?.rows || [], mask = stage.scenarioRow(scene)?.PowerStarId || 0; let star = 0;
  for (const no of [scene, ...rows.map((r) => r.ScenarioNo).sort((a, b) => a - b)]) { if (!(mask >> (no - 1) & 1)) continue; if (stage.scenarioRow(no)?.AppearPowerStarObj === name) return no; star ||= no; }
  return star;
}
/** The placed object of a script that gives a star nobody is written for: { item, name, scene }, or null. The star is hidden until then. */
export function givenByScript(stage, no, scenes, scripts) {
  if (!scripts.size) return null; const items = stage.items().filter((i) => scripts.has(i.row.name)); for (const scene of scenes) { const item = items.find((i) => isShown(stage, i, scene) && starOfScript(stage, i.row.name, scene) === no); if (item) return { item, name: item.row.name, scene }; } return null;
}
