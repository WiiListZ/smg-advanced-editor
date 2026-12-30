// Taking a star out of a galaxy. The game counts the stars from 1 with no gaps, so the ones after it move up by one,
// together with everything that names them by number: their objects, names, music, opening cameras and ways.
import { listLanguages, messageFolder } from './names.js';
import { change } from './messages.js';
import { STAR_OBJECT } from './star-look.js';
import { openWorldMap, WORLDS } from './world-map.js';

const low = (s) => String(s).toLowerCase(), LISTS = /(^|\/)(ChangeSceneListInfo|StageInfo|ScenarioSettings)(\.bcsv)?$/i;
/** The tables of the whole game that say "this star of that galaxy": [{ table, galaxy, star, gone }], the names of the two columns and the star that takes the place of one that is gone (null: the row goes). */
async function mentions(game, engine) {
  const out = [], of = (doc, re, more) => { for (const f of doc?.files || []) if (re.test(f.path)) out.push({ table: doc.table(f.path), ...more }); }, ask = (path) => game.archive(path).catch(() => null);
  of(await ask('AudioRes/Info/StageBgmInfo.arc'), /ScenarioBgmInfo\.bcsv$/i, { galaxy: 'StageName', star: 'ScenarioNo', gone: null });
  if (!engine) { for (const no of WORLDS) { const m = await openWorldMap(game, no).catch(() => null); if (m) out.push({ table: m.linkTable, galaxy: 'CloseStageName', star: 'CloseStageScenarioNo', gone: 1 }); } return out; }
  const system = await ask('ObjectData/SystemDataTable.arc'); of(system, /SavePointList\.bcsv$/i, { galaxy: 'GalaxyName', star: 'ScenarioNo', gone: 1 }); of(system, /HubworldStarReturnDataTable\.bcsv$/i, { galaxy: 'GalaxyName', star: 'ScenarioNo', gone: null }); of(system, /\.bcsv$/i, {});
  for (const f of await game.list('StageData', true)) if (!f.dir && /(Map|Scenario|ZoneInfo)\.arc$/i.test(f.path) && game.modFiles.has(`stagedata/${low(f.path)}`)) { const doc = await ask(`StageData/${f.path}`); of(doc, /(^|\/)ChangeSceneListInfo(\.bcsv)?$/i, { galaxy: 'GalaxyName', star: 'ScenarioNo', gone: 1 }); of(doc, /(GalaxyInfo|ScenarioSwitch|StageInfo)(\.bcsv)?$/i, {}); }
  return out;
}
/** Takes star `no` out of the open galaxy (one undo step). */
export async function removeStar(game, stage, no) {
  const name = stage.name, two = game.id === 'smg2', engine = !!game.engine, rows = stage.scenarios.rows, last = Math.max(...rows.map((r) => r.ScenarioNo)), up = (n) => (n > no ? n - 1 : n), label = `Delete star ${no}`;
  const others = two ? await mentions(game, engine) : [], here = (g) => low(g || '') === low(name), needs = (t) => t.fields.map((f) => f.name).filter((f) => /^(RequireScenarioName\d*|Param00Str)$/.test(f)), called = new RegExp(`^${name} (\\d+)$`, 'i');
  const texts = []; for (const lang of await listLanguages(game)) { const doc = await game.archive(`${messageFolder(game, lang)}/${two ? 'SystemMessage' : 'Message'}.arc`).catch(() => null), inner = doc?.files.find((f) => (two ? /(^|\/)scenarioname\.msbt$/i : /\.bmg$/i).test(f.path))?.path; if (inner) texts.push([doc, inner]); }
  const map = stage.main.archives.Map, info = stage.galaxyInfo?.has('Type') ? stage.galaxyInfo : null, lists = [...stage.zones.values()].flatMap((z) => (z.archives.Map?.files || []).filter((f) => LISTS.test(f.path)).map((f) => z.archives.Map.table(f.path))).filter((t) => t.has('ScenarioNo') && !t.has('GalaxyName') && t.rows.some((r) => r.ScenarioNo >= no));
  const stars = stage.items().filter((i) => STAR_OBJECT.test(i.row.name) && i.row.Obj_arg0 >= no), touched = others.filter(({ table, galaxy, star }) => (galaxy ? table.rows.some((r) => here(r[galaxy]) && r[star] >= no) : needs(table).some((c) => table.rows.some((r) => Number(called.exec(r[c])?.[1]) >= no))));
  game.history.join(() => {
    for (const [doc, inner] of texts) if (doc.text(inner)) change(game, doc, inner, label, (w) => { let at = w.find(`ScenarioName_${name}${no}`); for (let n = no; n < last; n++) { const next = w.find(`ScenarioName_${name}${n + 1}`); if (at >= 0 && next >= 0) w.messages[at].text = w.messages[next].text; at = next; } if (at >= 0 && at === w.find(`ScenarioName_${name}${last}`)) w.remove(at); });
    const files = map?.files.filter((f) => /(^|\/)startscenario\d+\.canm$/i.test(f.path)) || [], numberOf = (f) => Number(/(\d+)\.canm$/i.exec(f.path)[1]);
    if (files.some((f) => numberOf(f) >= no)) game.edit(label, [map], () => { map.arc.files = map.arc.files.filter((f) => !files.includes(f) || numberOf(f) !== no); for (const f of files) if (numberOf(f) > no) f.path = f.path.replace(/\d+(?=\.canm$)/i, String(numberOf(f) - 1)); });
    game.edit(label, [stage.scenarios, info, ...lists, ...stars.map((i) => i.table), ...touched.map((m) => m.table)], () => {
      stage.scenarios.rows = rows.filter((r) => r.ScenarioNo !== no); for (const r of stage.scenarios.rows) { r.ScenarioNo = up(r.ScenarioNo); r.PowerStarId = (r.PowerStarId & ((1 << (no - 1)) - 1)) | ((r.PowerStarId >> no) << (no - 1)); }
      for (const i of stars) { if (i.row.Obj_arg0 === no) i.table.rows = i.table.rows.filter((r) => r !== i.row); else i.row.Obj_arg0--; }
      if (info) { const byStar = (r) => /^(Unlock|Mask)$/.test(r.Type); info.rows = info.rows.filter((r) => !(byStar(r) && r.Param00Int === no)); for (const r of info.rows) { if (byStar(r)) r.Param00Int = up(r.Param00Int); if (r.Type === 'TopNo') r.Param00Int = Math.min(r.Param00Int, last - 1); } }
      for (const t of lists) { t.rows = t.rows.filter((r) => r.ScenarioNo !== no); for (const r of t.rows) r.ScenarioNo = up(r.ScenarioNo); }
      for (const { table, galaxy, star, gone } of touched) {
        if (galaxy) { if (gone === null) table.rows = table.rows.filter((r) => !(here(r[galaxy]) && r[star] === no)); for (const r of table.rows) if (here(r[galaxy])) r[star] = r[star] === no ? gone : up(r[star]); }
        else for (const c of needs(table)) for (const r of table.rows) { const n = Number(called.exec(r[c])?.[1]); if (n === no) r[c] = ''; else if (n > no) r[c] = `${name} ${n - 1}`; }
      }
    });
  });
}
