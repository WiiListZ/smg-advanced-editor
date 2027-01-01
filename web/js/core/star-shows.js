// What a star shows, in the words of who looks at the galaxy: everything in a zone is always there or in one of 16
// layers, and a star turns layers on. Here the layers that hold something, with what it is and the stars that show it.
import { KINDS, LAYERS, layerBit } from './stage.js';

/** The stars that show layers of their own; green and hidden ones of Galaxy 2 are found in those of another. */
export const ownStars = (stage) => (stage.scenarios?.rows || []).map((r) => r.ScenarioNo).filter((no) => stage.playedIn(no) === no).sort((a, b) => a - b);
/** no: the star. →
 *  zones: in this star, with something only some stars show: [{ zone, always, layers: [{ layer, on, items, others }], empty }]
 *  same: in this star, and alike in all that have it; away: not in this star, with the layers that would place it. */
export function starShows(stage, no) {
  const stars = ownStars(stage), zones = [], same = [], away = [];
  for (const zone of stage.zones.values()) {
    if (!stage.scenarios?.has(zone.name)) continue;
    if (!stage.zoneIn(zone.name, no)) { away.push({ zone, by: [...new Map(zone.instances.flatMap((i) => i.layers).filter(([z, l]) => !stage.layerOn(z, l, no)).map(([z, layer]) => [`${z}|${layer}`, { zone: z, layer }])).values()] }); continue; }
    const by = new Map(); for (const i of zone.items()) { if (!by.has(i.layer)) by.set(i.layer, []); by.get(i.layer).push(i); }
    const layers = [], empty = []; for (const layer of LAYERS) { if (layer === 'Common') continue; const on = stage.layerOn(zone.name, layer, no), items = by.get(layer) || []; if (items.length) layers.push({ layer, on, items, others: stars.filter((s) => s !== no && stage.zoneIn(zone.name, s) && stage.layerOn(zone.name, layer, s)) }); else if (on) empty.push(layer); }
    const all = { zone, always: (by.get('Common') || []).length, layers, empty }; if (layers.length || empty.length) zones.push(all); else same.push(all);
  }
  return { stars, zones, same, away };
}
/** A layer that is empty and that no star has on; null when there is none left. */
export function freeLayer(stage, zoneName) {
  const used = new Set(stage.zones.get(zoneName).items().map((i) => i.layer)), rows = stage.scenarios.rows; return LAYERS.find((l) => l !== 'Common' && !used.has(l) && !rows.some((r) => (r[zoneName] ?? 0) >> layerBit(l) & 1)) || null;
}
const listing = (l) => (l.length === 1 ? `star ${l[0]}` : `stars ${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** In which stars a layer is, for who looks at one of them. */
export const shownIn = (on, others, stars) => (on ? (!others.length ? (stars.length > 1 ? 'Only in this star' : 'In this star') : others.length === stars.length - 1 ? 'In every star' : `Also in ${listing(others)}`) : others.length ? `In ${listing(others)}` : 'In no star');
const ONE = { gravity: 'gravity field' };
/** What is in a layer, in a few words: zones first, then objects by name and the rest by kind. → { names: ['Goomba ×3', …], more, face: the first one named } */
export function contentsOf(items, titleOf, first = (_name) => false, most = 4) {
  const count = new Map(), add = (item, key, rank, one, n = 1, many = null) => { const c = count.get(key) || { rank, one, many, n: 0, item }; c.n += n; count.set(key, c); };
  for (const i of items) if (i.kind === 'zone') add(i, `z${i.row.name}`, 0, `the zone ${titleOf(i)}`); else if (i.kind === 'object') add(i, `o${titleOf(i)}`, first(i.row.name) ? 1 : 2, titleOf(i)); else add(i, i.kind, 3, ONE[i.kind] || KINDS[i.kind].one.toLowerCase(), 1, ONE[i.kind] ? `${ONE[i.kind]}s` : KINDS[i.kind].many.toLowerCase());
  const all = [...count.values()].sort((a, b) => a.rank - b.rank || b.n - a.n), shown = all.slice(0, all.length === most + 1 ? most + 1 : most), names = shown.map((c) => (c.n === 1 ? c.one : c.many ? `${c.n} ${c.many}` : `${c.one} ×${c.n}`)), more = all.slice(shown.length).reduce((n, c) => n + c.n, 0);
  if (names[0]) names[0] = names[0][0].toUpperCase() + names[0].slice(1); return { names, more, face: all[0]?.item };
}
