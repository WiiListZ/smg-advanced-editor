// The file formats, written and read again. Nothing here comes from the games.
import { expect, test } from "bun:test";
import { addColumn, buildBCSV, createTable, hashName, newRow, parseBCSV, registerNames, tableFromCSV, tableToCSV, T_BYTE, T_FLOAT, T_INT, T_SHORT, T_STRING } from "../web/js/formats/bcsv.js";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { yaz0Compress, yaz0Decompress } from "../web/js/formats/yaz0.js";
import { buildAST, decodeAST, endAtLoop, parseAST, setLoop } from "../web/js/formats/ast.js";
import { buildCANM, parseCANM, valueAt } from "../web/js/formats/canm.js";
import { addFiles, parseRiivolution } from "../web/js/formats/riivolution.js";
import { buildModXml } from "../web/js/core/riivolution-mod.js";
import { History } from "../web/js/core/history.js";

const bytes = (n: number, f: (i: number) => number) => Uint8Array.from({ length: n }, (_, i) => f(i) & 255);

test("Yaz0 keeps every byte", () => {
  for (const d of [new Uint8Array(0), bytes(1, () => 7), bytes(5000, () => 0), bytes(9000, (i) => i * i >> 3), bytes(70000, (i) => (i % 777) ^ (i >> 9))]) expect(yaz0Decompress(yaz0Compress(d))).toEqual(d);
  expect(yaz0Compress(bytes(50000, () => 1)).length).toBeLessThan(2000);
});

test("archives keep files, folders and their order", () => {
  const files = [["Stage/jmp/Placement/Common/ObjInfo", 40], ["Stage/jmp/Placement/LayerA/ObjInfo", 0], ["Stage/camera.canm", 123]].map(([path, n], i) => ({ path: path as string, data: bytes(n as number, (k) => k * 3 + i), flags: 0x11, id: i }));
  for (const compress of [true, false]) {
    const back = parseRARC(buildRARC({ root: "stage", compressed: compress, keepSync: true, files: files.map((f) => ({ ...f })), folders: [] } as any, { compress } as any));
    expect(back.root).toBe("stage"); expect(back.compressed).toBe(compress);
    for (const f of files) expect(back.files.find((x) => x.path === f.path)?.data).toEqual(f.data);
  }
});

test("tables keep names, types and values", () => {
  registerNames(["name", "l_id", "pos_x", "SW_A", "flag"]);
  const t = createTable([["name", T_STRING], ["l_id", T_INT], ["pos_x", T_FLOAT], ["SW_A", T_SHORT], ["flag", T_BYTE]]);
  t.rows.push(newRow(t, { name: "コイン", l_id: -1, pos_x: 12.5, SW_A: -7, flag: 3 }), newRow(t, { name: "Coin", l_id: 70000, pos_x: -0.25, SW_A: 1000, flag: 0 }), newRow(t, { name: "Coin" }));
  const back = parseBCSV(buildBCSV(t)); expect(back.rows).toEqual(t.rows); expect(back.fields.map((f: any) => f.name).sort()).toEqual(t.fields.map((f: any) => f.name).sort());
  addColumn(back, "Unknown_new", T_INT, 5); expect(parseBCSV(buildBCSV(back)).rows[1][back.fields.at(-1).name] ?? parseBCSV(buildBCSV(back)).rows[1][`[${hashName("Unknown_new").toString(16).toUpperCase().padStart(8, "0")}]`]).toBe(5);
  expect(tableFromCSV(tableToCSV(t), t).rows).toEqual(t.rows);
});

test("music keeps its length, loop and shape", () => {
  const n = 28 * 400, wave = (hz: number) => Int16Array.from({ length: n }, (_, i) => Math.sin(i / 32000 * hz * Math.PI * 2) * 9000), pcm = [wave(440), wave(660)];
  for (const format of [0, 1]) {
    const file = buildAST({ pcm, rate: 32000, loop: true, loopStart: 2800, loopEnd: n, format } as any), a: any = parseAST(file), out = decodeAST(file) as any, got: Int16Array = (out.pcm || out)[0];
    expect([a.rate, a.channels, a.loopStart, a.loopEnd]).toEqual([32000, 2, 2800, n]);
    let off = 0; for (let i = 0; i < n; i++) off += Math.abs(got[i] - pcm[0][i]); expect(off / n).toBeLessThan(format ? 1 : 260);
  }
  // The game stops when a file goes on after the end of its loop: what comes after it is left out.
  for (const format of [0, 1]) { const long = buildAST({ pcm: [pcm[0], pcm[0]], rate: 32000, loop: true, loopStart: 100, loopEnd: n, format } as any), cut = endAtLoop(setLoop(long, true, 100, n - 6001)), a: any = parseAST(cut), was: any = decodeAST(long), now: any = decodeAST(cut); expect([a.samples, a.loopEnd, now.pcm[1].length]).toEqual([n - 6001, n - 6001, n - 6001]); expect(now.pcm[1]).toEqual(was.pcm[1].slice(0, n - 6001)); expect(endAtLoop(long)).toBe(long); expect(parseAST(buildAST({ pcm, rate: 32000, loop: true, loopStart: 0, loopEnd: 500, format } as any)).samples).toBe(500); }
});

test("camera flights keep their keys", () => {
  const key = (t: number, v: number) => ({ t, v, a: 0.5, b: 0.5 }), tracks = Object.fromEntries(["px", "py", "pz", "tx", "ty", "tz", "roll", "fov"].map((k, i) => [k, i === 7 ? [{ t: 0, v: 45, a: 0, b: 0 }] : [key(0, i), key(60, i * 100), key(120, 5)]]));
  const back: any = parseCANM(buildCANM({ frames: 120, baked: false, end: [0x3dcccccd, 0x49742400], tracks } as any)); expect(back.frames).toBe(120); expect(back.tracks.py.map((k: any) => [k.t, k.v])).toEqual([[0, 1], [60, 100], [120, 5]]); expect(valueAt(back.tracks.fov, 33)).toBeCloseTo(45);
});

test("a mod's XML says which files it changes", () => {
  const xml = buildModXml({ name: "Ice & Fire", id: "IceFire", game: "smg2", regions: ["E"], root: "/IceFire", folders: ["ObjectData", "StageData"], loose: ["opening.bnr"] } as any), r: any = parseRiivolution(xml);
  expect(xml).toContain("Ice &amp; Fire"); expect(xml).toContain('<id game="SB4">'); expect(xml.match(/<folder /g)?.length).toBe(2); expect(r).toBeTruthy();
  const more = addFiles(xml, "IceFire_files", [{ disc: "AudioRes/x.ast", external: "/IceFire/x.ast" }]); expect(more).toContain('disc="/AudioRes/x.ast"'); expect(() => parseRiivolution(more)).not.toThrow();
});

test("undo and redo bring back the values, and equal steps join", () => {
  const box = { v: 1, snapshot() { return this.v; }, restore(x: number) { this.v = x; }, touch() {} }, h = new History(null as any), set = (n: number, merge?: string) => h.edit("Set", [box] as any, () => { box.v = n; }, merge as any);
  set(2); set(3, "drag"); set(4, "drag"); expect(h.undoStack.length).toBe(2); h.undo(); expect(box.v).toBe(2); h.undo(); expect(box.v).toBe(1); h.redo(); h.redo(); expect(box.v).toBe(4);
  expect(() => h.edit("Fails", [box] as any, () => { box.v = 9; throw new Error("no"); })).toThrow(); expect(box.v).toBe(4);
});
