// The tables of cameras only have the columns that the cameras of their zone needed: one of three has no point to look
// at, for instance. A value without a column would be left out when the table is written, so the column is made; the other
// cameras get what the game takes when nothing is said. name: [type of the column, that value]
import { layoutFields, T_FLOAT, T_INT, T_SHORT, T_STRING } from '../formats/bcsv.js';

const F = T_FLOAT, I = T_INT, xyz = (name, x, y, z) => [[`${name}.X`, [F, x]], [`${name}.Y`, [F, y]], [`${name}.Z`, [F, z]]];
export const CAMERA_COLUMNS = Object.fromEntries([
  ...xyz('axis', 0, 1, 0), ...xyz('wpoint', 0, 0, 0), ...xyz('up', 0, 1, 0), ...xyz('woffset', 0, 0, 0), ...xyz('vpanaxis', 0, 1, 0),
  ['angleA', [F, 0]], ['angleB', [F, 0.3]], ['dist', [F, 1200]], ['num1', [I, 1]], ['num2', [I, 0]], ['string', [T_STRING, '']], ['fovy', [F, 45]], ['roll', [F, 0]], ['loffset', [F, 0]], ['loffsetv', [F, 0]], ['camint', [I, 120]],
  ['upper', [F, 0.3]], ['lower', [F, 0.1]], ['gndint', [I, 160]], ['uplay', [F, 300]], ['lplay', [F, 800]], ['pushdelay', [I, 120]], ['pushdelaylow', [I, 120]], ['udown', [I, 120]], ['vpanuse', [I, 1]],
  ['evfrm', [I, 0]], ['evpriority', [I, 1]], ['camendint', [I, 120]], ['eflag.enableErpFrame', [I, 0]], ['eflag.enableEndErpFrame', [I, 0]], ['gflag.thru', [I, 0]], ['gflag.camendint', [I, 0]], ['gflag.enableEndErpFrame', [I, 0]],
  ...['nofovy', 'noreset', 'lofserpoff', 'antibluroff', 'collisionoff', 'subjectiveoff'].map((n) => [`flag.${n}`, [I, 0]]),
]);
const group = (name) => { const m = /^(.*)\.[XYZ]$/.exec(name); return m ? ['X', 'Y', 'Z'].map((a) => `${m[1]}.${a}`) : [name]; };
function settle(table, columns, together = (n) => [n]) {
  const missing = Object.keys(columns).filter((n) => !table.has(n)); if (!missing.length) return;
  const need = new Set(missing.filter((n) => table.rows.some((r) => r[n] !== undefined && r[n] !== columns[n][1])).flatMap(together).filter((n) => !table.has(n)));
  if (need.size) Object.assign(table, layoutFields([...table.fields.map((f) => ({ name: f.name, type: f.type })), ...[...need].map((name) => ({ name, type: columns[name][0] }))]));
  for (const r of table.rows) for (const n of missing) if (!need.has(n)) delete r[n]; else r[n] ??= columns[n][1];
}
/** Makes the columns that the values of these cameras need. */
export const settleCameras = (table) => settle(table, CAMERA_COLUMNS, group);

// The oldest zones of Galaxy 1 (PhantomIceMazeZone, for one) were made before some columns were there: nothing in them
// can be linked to a cutscene or a group until the column is made. -1 is "not used" in all of them.
const S = T_SHORT, off = (type, ...names) => Object.fromEntries(names.map((n) => [n, [type, -1]])), THINGS = { ...off(I, 'CastId', 'SW_SLEEP'), ...off(S, 'DemoGroupId', 'GroupId', 'MapParts_ID') };
const FIELDS = { ...off(I, 'FollowId', 'Obj_arg4', 'Obj_arg5', 'Obj_arg6', 'Obj_arg7', 'SW_APPEAR', 'SW_SLEEP'), ...off(S, 'ChildObjId', 'DemoGroupId', 'GroupId', 'MapParts_ID', 'Obj_ID') };
export const OBJECT_COLUMNS = { objinfo: THINGS, mappartsinfo: THINGS, childobjinfo: THINGS, areaobjinfo: FIELDS, cameracubeinfo: FIELDS, planetobjinfo: FIELDS, generalposinfo: off(S, 'ChildObjId', 'Obj_ID'), soundinfo: off(I, 'SW_APPEAR'), startinfo: off(I, 'Obj_arg0'), commonpathinfo: off(I, 'path_arg4', 'path_arg5', 'path_arg6', 'path_arg7') };
/** The columns a table of a zone can be given, by its place in the archive; null for others. */
export const columnsOf = (inner) => (/^jmp\//i.test(inner || '') && OBJECT_COLUMNS[inner.split('/').at(-1).toLowerCase()]) || null;
/** The same for the objects of a zone. */
export function settleObjects(table) { const c = columnsOf(table.inner); if (c) settle(table, c); }
