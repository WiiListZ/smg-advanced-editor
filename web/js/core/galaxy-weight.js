// Whether the models of a galaxy still fit in the memory. Galaxy 2 keeps a share of it for the files of the objects, and
// stops when it is full: some galaxies of the original leave less than half a megabyte. What is added to a galaxy, and
// models that got bigger, are weighed here; the share is made larger as long as the rest of the galaxy can spare it.
import { modelNameOf, WITH } from '../data/object-models.js';
import { STAYS, USES } from '../data/memory-use.js';
import { parseRARC } from '../formats/rarc.js';
import { isYaz0 } from '../formats/yaz0.js';
import { Archive } from './game.js';
import { openStage } from './stage.js';

const KB = 1024, SPARE = 200 /* KB left free */, UNSEEN = 1000 /* KB of files that belong to no placed object, in a galaxy that nobody measured */, UNSURE = 700 /* how far off that can be */, STEP = 64;
const low = (s) => String(s).toLowerCase(), stays = new Set(STAYS.map((n) => `objectdata/${low(n)}.arc`)), PARTS = ['', 'Middle', 'Low', 'Bloom', 'Anim', 'Water'];
const unpacked = (d) => (!d ? 0 : isYaz0(d) ? new DataView(d.buffer, d.byteOffset, d.byteLength).getUint32(4) : d.length);
const known = new WeakMap(), notesOf = (game) => { let n = known.get(game); if (!n) known.set(game, (n = { size: new Map(), placed: new Map() })); return n; };

/** Bytes of an archive once the game has unpacked it. first: as it is on the disc. */
async function sizeOf(game, path, first = false) {
  const key = low(path), { size } = notesOf(game), open = first ? null : game.docs.get(key), own = first ? null : game.overlay?.files.get(key);
  if (open?.files && (open.dirty || open.created)) return open.files.reduce((n, f) => n + f.data.length + 96, 0);
  const id = own ? `${key}|${own.size}|${own.time}` : key; if (!size.has(id)) size.set(id, unpacked(await (own ? game.read(path) : game.readOriginal(path)).catch(() => null))); return size.get(id);
}
/** The archives that placed things ask for, each with the name it is placed under. */
async function archivesOf(game, stage, items = stage.items()) {
  const there = new Map((await game.list('ObjectData')).filter((f) => !f.dir).map((f) => [low(f.path), f.path])), out = new Map(); for (const [k, d] of game.docs) if (d?.created && k.startsWith('objectdata/')) { if (d.files?.length) there.set(k.slice(11), d.path.slice(11)); else there.delete(k.slice(11)); }
  for (const name of new Set(items.filter((i) => ['object', 'mappart', 'child'].includes(i.kind)).map((i) => i.row.name))) for (const a of [modelNameOf(name), name, ...(WITH[name] || [])]) if (a) for (const end of PARTS) { const p = there.get(low(`${a}${end}.arc`)); if (p && !stays.has(`objectdata/${low(p)}`) && !out.has(low(p))) out.set(low(p), { path: `ObjectData/${p}`, name }); }
  return out;
}
/** Only one mission is in the memory at a time: what each of them needs, in bytes, and the archives of the heaviest. */
async function missionsOf(game, stage, first = false) {
  const nos = [...new Set((stage.scenarios?.rows || []).map((r) => r.ScenarioNo))].sort((a, b) => a - b), out = { sums: [], heaviest: new Map() };
  for (const no of nos.length ? nos : [0]) { const list = await archivesOf(game, stage, stage.items().filter((i) => stage.layerOn(i.zone.name, i.layer, no))); let sum = 0; for (const { path } of list.values()) sum += await sizeOf(game, path, first); if (!out.sums.some((n) => n >= sum)) out.heaviest = list; out.sums.push(sum); }
  let places = 0; for (const zone of stage.zones.keys()) for (const f of await game.list(`StageData/${zone}`).catch(() => [])) if (!f.dir && /\.arc$/i.test(f.path) && !/Scenario\.arc$/i.test(f.path)) places += await sizeOf(game, `StageData/${zone}/${f.path}`, first);
  return { ...out, sums: out.sums.map((n) => (n + places) / KB) };
}
async function onDisc(game, name) {
  const { placed } = notesOf(game); if (!placed.has(name)) { const disc = { id: game.id, list: (...a) => game.list(...a), archive: async (p) => { const d = await game.readOriginal(p); return d ? new Archive(game, p, parseRARC(d)) : null; } }; const stage = await openStage(disc, name).catch(() => null); placed.set(name, stage && { all: await archivesOf(game, stage), ...(await missionsOf(game, stage, true)) }); }
  return placed.get(name);
}
/** What a galaxy asks of the memory, in KB: { need, top, sure, added: [{ name, size }] }. top: the largest share it can have. like: the galaxy of the disc it is, or was copied from; share: what the disc gives that one. */
export async function weigh(game, stage, like = null, share = Infinity) {
  const use = like && USES[like], was = use ? await onDisc(game, like) : null, now = await missionsOf(game, stage), by = new Map();
  // Some objects bring files that nobody placed: how many was measured, in the first mission. The others of the original fit too.
  const unseen = was ? Math.min(use[0] - was.sums[0], share - SPARE - Math.max(...was.sums)) : UNSEEN;
  for (const [key, { path, name }] of now.heaviest) { const size = (await sizeOf(game, path)) - (was?.all.has(key) ? await sizeOf(game, path, true) : 0); if (size > KB) by.set(name, (by.get(name) || 0) + size); }
  return { need: Math.ceil(Math.max(...now.sums) + unseen), top: was ? use[1] : USES.usual[1], sure: !!was, added: [...by].map(([name, size]) => ({ name, size: Math.round(size / KB) })).sort((a, b) => b.size - a.size) };
}
const amount = (kb) => (kb >= 1000 ? `${Math.round(kb / 102.4) / 10} MB` : `${Math.max(10, Math.round(kb / 10) * 10)} KB`);
/** The problem of a galaxy that does not fit (see checks.js), in a list. have: its share now in KB; share: the one that galaxy `like` has on the disc; give(kb) makes it larger; extra: KB that every galaxy has on top, with the engine. */
export async function weightProblems(game, stage, { like, share, have, give, extra = 0, name = '', title, titleOf = (n) => n }) {
  const w = await weigh(game, stage, like, share), need = w.need + extra + SPARE, top = w.top + extra; if (need <= have) return [];
  const items = (names) => (name ? [] : stage.items().filter((i) => names.has(i.row.name))), big = w.added.slice(0, 5), over = need - top;
  if (over > 0 && (w.sure || over > UNSURE)) return [{ level: 'error', stops: true, title: `${title} has more models than fit in the memory`, text: `About ${amount(over)} too much: the game stops while the galaxy loads. ${big.length ? `The heaviest${w.sure ? ' that were added' : ''}: ${big.map((a) => `${titleOf(a.name)} (${amount(a.size)})`).join(', ')}. ` : ''}Take some of them out, or import your own again with smaller textures.`, items: items(new Set(big.map((a) => a.name))), where: 'galaxies' }];
  const want = Math.min(top, Math.ceil(need / STEP) * STEP); if (want <= have) return [];
  return [{ level: 'error', stops: true, title: `${title} needs more memory for its models`, text: 'The game keeps a fixed part of the memory for the models and places of a galaxy, and stops while it loads when that part is full. With what is placed here now it is too small. It can be made larger.', items: [], fix: { label: 'Give the memory', run: () => give(want) }, where: 'galaxies' }];
}
