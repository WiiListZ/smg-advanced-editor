// The oldest zones of Galaxy 1 have tables without some columns: what is put there must not be lost.
import { expect, test } from "bun:test";
import { buildBCSV, createTable, parseBCSV, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { columnsOf, settleObjects } from "../web/js/core/camera-columns.js";
import { defaultRow } from "../web/js/core/stage.js";

const table = (inner: string) => { const t: any = createTable([["name", T_STRING], ["l_id", T_INT], ["pos_x", T_FLOAT], ["SW_APPEAR", T_INT]]); t.rows.push({ name: "Coin", l_id: 0, pos_x: 5, SW_APPEAR: -1 }); return Object.assign(t, { inner, has: (n: string) => t.fields.some((f: any) => f.name === n) }); };
test("a link to a cutscene makes its column, and the others are linked to nothing", () => {
  const t = table("jmp/Placement/Common/ObjInfo"); t.rows.push(defaultRow(t, "object", { name: "PoleNoModel", l_id: 1, DemoGroupId: 3, GroupId: -1, Nonsense: 4 })); expect(t.rows[1].Nonsense).toBeUndefined(); settleObjects(t);
  const back = parseBCSV(buildBCSV(t)); expect(back.rows.map((r: any) => r.DemoGroupId)).toEqual([-1, 3]); expect(t.has("GroupId")).toBe(false); expect(back.rows[0]).toMatchObject({ name: "Coin", pos_x: 5, SW_APPEAR: -1 });
});
test("nothing changes when nothing is needed", () => { const t = table("jmp/placement/layera/areaobjinfo"), before = buildBCSV(t); t.rows.push(defaultRow(t, "area", { name: "SwitchCube", Obj_arg4: -1 })); t.rows.pop(); settleObjects(t); expect(buildBCSV(t)).toEqual(before); });
test("only the tables of a zone get columns", () => { expect(columnsOf("jmp/List/ChangeSceneListInfo")).toBeNull(); expect(columnsOf("Other/ObjInfo")).toBeNull(); const t = table("ActorInfo/ObjInfo"); t.rows[0].DemoGroupId = 2; settleObjects(t); expect(t.fields.length).toBe(4); });
