// What the list of mods says about each one: whether it is still there, how much was changed and when, and
// which galaxies it has. Read from the names of its files, so that a long list is quick.
import { Game } from './game.js';
import { FolderOverlay, XmlOverlay } from './overlay.js';
import { engineCode } from './gle.js';
import { listLanguages, loadNames, pickLanguage, spaced } from './names.js';

const slashes = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, ''), low = (s) => String(s).toLowerCase();
const text = (d) => new TextDecoder().decode(d);
/** The galaxies in a list of changed files: Galaxy 1 keeps each in one archive, Galaxy 2 in a folder. */
export const galaxiesOf = (paths) => { const out = new Map(); for (const p of paths) { const m = /^StageData\/([^/]+Galaxy)(\/|\.arc$)/i.exec(p); if (m) out.set(low(m[1]), m[1]); } return [...out.values()]; };
/** { there, kind: 'game' (made with the engine) | 'changes' | 'xml', files, size, time, galaxies: [{ name, title }] }. titleOf: names of the game's own galaxies. */
export async function describeMod(disk, mod, { language = null, titleOf = null } = {}) {
  const engine = !mod.xml && mod.info.game === 'smg2' && engineCode(null, mod.info), out = { there: false, kind: mod.xml ? 'xml' : engine ? 'game' : 'changes', files: 0, size: 0, time: 0, galaxies: [] };
  let overlay; if (mod.xml) { const d = await disk.read(mod.path).catch(() => null); if (!d) return out; try { overlay = new XmlOverlay(disk, mod.path, text(d)); overlay.region = mod.info.region; } catch { return out; } } else { if (!(await disk.read(`${mod.path}/mod.json`).catch(() => null))) return out; overlay = new FolderOverlay(disk, mod.path); }
  await overlay.refresh(); out.there = true; const list = [...overlay.files.values()]; out.files = list.length; for (const f of list) { out.size += f.size || 0; out.time = Math.max(out.time, f.time || 0); } if (!out.time) out.time = Date.parse(mod.info.created) || 0;
  // A new game has the galaxies the engine was told about; the others are those that were changed.
  const known = engine ? list.map((f) => /^ScenarioData\/(\w+)\.reg$/i.exec(f.path)?.[1]).filter((n) => n && /Galaxy$/i.test(n)) : [], names = engine ? known : galaxiesOf(list.map((f) => f.path)); let own = null;
  if (engine && names.length) { const game = new Game({ id: 'smg2', region: mod.info.region, overlay, disk }); await game.refreshMod(); own = (await loadNames(game, pickLanguage(await listLanguages(game), language)).catch(() => null))?.galaxies; }
  out.galaxies = names.map((name) => ({ name, title: own?.get(name) || titleOf?.(name) || spaced(name.replace(/Galaxy$/, '')) })); return out;
}
/** Mods of this editor in its folder of mods that the list does not have: copied there by hand, or left out of an older list. */
export async function findOwnMods(disk, folder, have = []) {
  if (!folder) return []; const known = new Set(have.map((p) => low(slashes(p)))), out = [];
  for (const f of await disk.list(slashes(folder)).catch(() => [])) { const path = `${slashes(folder)}/${f.path}`; if (!f.dir || f.path.startsWith('.') || known.has(low(path))) continue; const d = await disk.read(`${path}/mod.json`).catch(() => null); if (!d) continue; try { const info = JSON.parse(text(d)); if (info?.game && info.name && !info.own) out.push({ path, info }); } catch { /* not one of ours */ } }
  return out;
}
