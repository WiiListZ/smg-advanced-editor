// Mods in any folder a person picks: projects of this editor, Riivolution XMLs, and loose files laid out
// like the disc (only what a mod changes, or a whole patched disc as it is played in Dolphin).
import { parseRiivolution } from '../formats/riivolution.js';
import { XmlOverlay } from './overlay.js';
import { engineCode } from './gle.js';

const TOP = /^(audiores|homebutton2|layoutdata|lightdata|localizedata|mappartsdata|moviedata|objectdata|particledata|scenariodata|stagedata|systemdata|customcode|(eu|us|jp|kr|tw|cn)[a-z]{4,})$/i, MAIN = /^(audiores|layoutdata|localizedata|objectdata|scenariodata|stagedata)$/i;
const slashes = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, ''), low = (s) => String(s).toLowerCase(), nameOf = (p) => p.split('/').pop(), parent = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/'))), words = (s) => s.replace(/[_-]+/g, ' ').trim();
const text = (d) => new TextDecoder().decode(d);
/** Which game a disc header is of. Mods of the engine for Dolphin call themselves SB3, so that both can be in its list. */
export function discOf(boot) {
  if (!boot || boot.length < 0x60) return null; const code = String.fromCharCode(...boot.subarray(0, 6)); if (!/^(RMG|SB[34])[A-Z]\d\d$/.test(code)) return null;
  let end = 0x20; while (end < 0x60 && boot[end]) end++; return { code, id: code.startsWith('RMG') ? 'smg1' : 'smg2', region: code[3], title: text(boot.subarray(0x20, end)).trim(), renamed: code.startsWith('SB3') };
}
// Loose files without a header: Galaxy 1 keeps each stage in one archive, Galaxy 2 in a folder of several.
async function gameOf(disk, dir, tops) {
  if (tops.some((n) => /^(scenariodata|localizedata)$/i.test(n))) return 'smg2'; if (tops.some((n) => /^(eu|us|jp|kr|tw|cn)[a-z]{4,}$/i.test(n) || low(n) === 'moviedata')) return 'smg1';
  const stage = tops.find((n) => low(n) === 'stagedata'), list = stage ? await disk.list(`${dir}/${stage}`).catch(() => []) : []; if (!list.length) return null; return list.some((f) => !f.dir && /\.arc$/i.test(f.path)) ? 'smg1' : 'smg2';
}
/** Everything that can be opened at \`dir\` or below it (and beside it, when it is only the files of a mod).
 *  [{ kind: 'project'|'xml'|'files', path, title, game, regions, engine, files, … }] */
export async function findMods(disk, dir, { region = null } = {}) {
  dir = slashes(dir); if (/\/(files|sys)$/i.test(dir)) dir = parent(dir); const out = [], seen = new Set(), cards = []; let left = 300;
  const xml = async (path) => {
    if (seen.has(low(path))) return; seen.add(low(path)); const d = await disk.read(path).catch(() => null); if (!d || d.length > 16 << 20) return; const t = text(d); let mod; try { mod = parseRiivolution(t); } catch { return; }
    const game = /^RMG/i.test(mod.game) ? 'smg1' : /^SB4/i.test(mod.game) ? 'smg2' : null; if (mod.game && !game) return; const regions = mod.regions.length ? mod.regions : mod.game.length > 3 ? [mod.game[3].toUpperCase()] : [], o = new XmlOverlay(disk, path, t); o.region = region && (!regions.length || regions.includes(region)) ? region : regions[0]; await o.refresh();
    const names = mod.options.map((x) => x.section || x.option).filter(Boolean); cards.push(...o.folders.map((f) => low(f.abs)), ...[...o.files.values()].map((f) => low(parent(f.abs))));
    out.push({ kind: 'xml', path, title: names[0] || words(nameOf(path).replace(/\.xml$/i, '')), game, regions, engine: game === 'smg2' || !game ? engineCode({ overlay: o }) : 0, files: o.files.size, named: mod.patches.some((p) => p.items.some((i) => /^(file|folder)$/.test(i.tag))), code: mod.patches.some((p) => p.items.some((i) => i.tag === 'memory')) });
  };
  const xmls = async (d, list) => { for (const f of list) if (!f.dir && /\.xml$/i.test(f.path)) await xml(`${d}/${f.path}`); };
  const look = async (d, depth) => {
    if (left-- <= 0) return; const list = await disk.list(d).catch(() => []), dirs = list.filter((f) => f.dir).map((f) => f.path);
    if (list.some((f) => !f.dir && low(f.path) === 'mod.json')) { try { const info = JSON.parse(text(await disk.read(`${d}/mod.json`))); if (info?.game) { out.push({ kind: 'project', path: d, title: info.name, game: info.game, regions: info.region ? [info.region] : [], engine: engineCode(null, info), files: null }); return; } } catch { /* not one of ours */ } }
    await xmls(d, list);
    const files = dirs.find((n) => low(n) === 'files'), inFiles = files ? (await disk.list(`${d}/${files}`).catch(() => [])).filter((f) => f.dir).map((f) => f.path) : [], at = inFiles.some((n) => MAIN.test(n)) ? `${d}/${files}` : dirs.some((n) => MAIN.test(n)) ? d : null;
    if (at) {
      const tops = at === d ? dirs : inFiles, disc = discOf(await disk.read(`${d}/sys/boot.bin`).catch(() => null)); let ini = null;
      // Next to a disc for Dolphin there is often the file with its code patches, called by its game ID.
      for (const b of [d, parent(d)]) for (const f of await disk.list(b).catch(() => [])) { const m = !f.dir && /^(RMG|SB[34])([A-Z])\d\d\.ini$/i.exec(f.path); if (m) (ini ??= {})[m[2].toUpperCase()] ??= `${b}/${f.path}`; }
      const game = disc?.id || (ini ? (Object.values(ini)[0].split('/').pop().toUpperCase().startsWith('RMG') ? 'smg1' : 'smg2') : await gameOf(disk, at, tops)), whole = !!(await disk.read(`${d}/sys/fst.bin`).catch(() => null)) || (tops.length > 9 && tops.some((n) => low(n) === 'systemdata'));
      out.push({ kind: 'files', path: at, title: disc?.title || words(nameOf(d)), game, regions: disc ? [disc.region] : ini ? Object.keys(ini) : [], engine: 0, files: null, disc, ini, whole, sys: disc ? `${d}/sys` : null });
    }
    if (depth < 3) for (const n of dirs) if (!TOP.test(n) && !/^(files|sys|disc|update|node_modules|\..*|\$.*)$/i.test(n)) await look(`${d}/${n}`, depth + 1);
  };
  await look(dir, 0);
  // The folder with the files of a mod was picked: its XML is beside it, or in "riivolution" beside it.
  if (!out.some((m) => m.kind !== 'files')) { const up = parent(dir), list = up ? await disk.list(up).catch(() => []) : [], r = list.find((f) => f.dir && low(f.path) === 'riivolution'), before = out.length; for (const [d, l] of [[up, list], ...(r ? [[`${up}/${r.path}`, await disk.list(`${up}/${r.path}`).catch(() => [])]] : [])]) await xmls(d, l); const near = out.splice(before), own = low(dir); out.push(...near.filter((m) => cards.some((c) => c === own || c.startsWith(`${own}/`)) && m.files)); }
  // Loose files an XML already leads to are the same mod.
  const order = ['project', 'xml', 'files']; return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).filter((m) => m.kind !== 'files' || !cards.some((c) => c === low(m.path) || c.startsWith(`${low(m.path)}/`)));
}
