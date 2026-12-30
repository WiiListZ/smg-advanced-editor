import { expect, test } from "bun:test";
import { buildBCSV, createTable, parseBCSV, T_FLOAT, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { settleCameras } from "../web/js/core/camera-columns.js";
import { History } from "../web/js/core/history.js";

const table = () => { const t: any = createTable([["version", T_INT], ["id", T_STRING], ["dist", T_FLOAT]]); t.rows.push({ version: 196631, id: "c:0001", dist: 900 }); return Object.assign(t, { has: (n: string) => t.fields.some((f: any) => f.name === n) }); };

test("a camera whose zone has no column for its values keeps them when it is written", () => {
  const t = table(); t.rows.push({ version: 196631, id: "e:Scene[Start]", dist: 300, "wpoint.X": 0, "wpoint.Y": 120, "wpoint.Z": 0, "up.X": 0, "up.Y": 1, "up.Z": 0, "axis.X": 0.1, "axis.Y": 1.5, "axis.Z": 0 }); settleCameras(t);
  expect(t.has("wpoint.X") && t.has("wpoint.Z") && t.has("axis.Z")).toBe(true); expect(t.has("up.X")).toBe(false); // it is what the game takes anyway
  const back = parseBCSV(buildBCSV(t)); expect(back.rows[1]["wpoint.Y"]).toBe(120); expect(back.rows[1]["axis.Y"]).toBeCloseTo(1.5);
  // The camera that was there goes on as before: these are the values the game takes when nothing is said.
  expect([back.rows[0]["axis.X"], back.rows[0]["axis.Y"], back.rows[0]["wpoint.Y"], back.rows[0].dist]).toEqual([0, 1, 0, 900]);
});

test("undo takes the new columns away again", () => {
  const t = table(), before = t.fields.length; Object.assign(t, { changed: false, touch() {}, settle() { settleCameras(t); }, snapshot: () => ({ fields: t.fields, rows: t.rows.map((r: any) => ({ ...r })) }), restore: (s: any) => { t.fields = s.fields; t.rows = s.rows.map((r: any) => ({ ...r })); } });
  const h = new History(() => {}); h.edit("Pull the camera", [t], () => { t.rows[0]["wpoint.X"] = 50; }); expect(t.has("wpoint.X")).toBe(true); h.undo(); expect(t.fields.length).toBe(before); expect(t.rows[0]["wpoint.X"]).toBeUndefined(); h.redo(); expect(t.rows[0]["wpoint.X"]).toBe(50);
});
