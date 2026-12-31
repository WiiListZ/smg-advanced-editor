// What stands in a galaxy and starts one of its extra tracks: music areas, restart areas and pipes. They name the
// track by its number. Read from the files of the galaxy without opening it.
const PARTS = ['Map', 'Design', 'Sound'], known = new WeakMap();
/** The number things in a galaxy call an extra track by. In Galaxy 2 number 0 is the galaxy's own music. */
export const extraNumber = (gameId, i) => (gameId === 'smg2' ? i + 1 : i);
/** The number of the track a thing starts, or -1. */
export function startedBy(row) {
  const n = row.name || '', at = (k) => row[`Obj_arg${k}`] ?? -1;
  if (/^(ChangeBgm|BgmChange)/.test(n)) return at(0) === 0 ? at(1) : at(0) === 1 ? at(2) : -1;
  return /^Restart/.test(n) ? at(1) : n === 'EarthenPipe' ? at(4) : -1;
}
const KIND = (n) => (/^Restart/.test(n) ? 'restart' : n === 'EarthenPipe' ? 'pipe' : 'area');
/** { number: Set of area | restart | pipe } */
async function read(game, stage) {
  const out = {}, two = game.id === 'smg2', scenario = await game.peek(`StageData/${stage}/${stage}Scenario.arc`), list = scenario?.files.find((f) => /zonelist\.bcsv$/i.test(f.path)), zones = new Set([stage, ...(list ? scenario.table(list.path).rows.map((r) => r.ZoneName) : [])]);
  for (const z of zones) for (const path of two ? PARTS.map((p) => `StageData/${z}/${z}${p}.arc`) : [`StageData/${z}.arc`]) {
    if (!z || !(await game.exists(path))) continue; const a = await game.peek(path); if (!a) continue;
    for (const f of a.files) if (/\/(areaobjinfo|objinfo)$/i.test(f.path.replace(/\.bcsv$/i, ''))) for (const r of a.table(f.path)?.rows || []) { const n = startedBy(r); if (n >= 0) (out[n] ??= new Set()).add(KIND(r.name)); }
  }
  return out;
}
/** What starts the extra track in place i of a galaxy: a list of area, restart and pipe, empty when nothing that stands there does. */
export async function startsOf(game, stage, i) {
  if (!known.has(game)) known.set(game, { last: Promise.resolve(), stages: new Map() }); const k = known.get(game);
  // One galaxy after the other: a track can be an extra of many.
  if (!k.stages.has(stage)) { const job = k.last.then(() => read(game, stage)); k.last = job.catch(() => {}); k.stages.set(stage, job); }
  return [...((await k.stages.get(stage))[extraNumber(game.id, i)] || [])];
}
/** Reads the galaxies again the next time they are asked for. */
export const forgetStarts = (game) => { known.delete(game); };
