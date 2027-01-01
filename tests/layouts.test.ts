// Screens of the game: what is read is written back the same, and changes stay after writing. Those of the
// game itself are tried when SMG2_ROOT says where it is.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { parseRARC } from "../web/js/formats/rarc.js";
import { parseBRLAN, parseBRLYT, parseTPL } from "../web/js/formats/brlyt.js";
import { buildBRLAN, buildBRLYT, buildTPL, setBTI, setTPL } from "../web/js/formats/layout-write.js";
import { readBTI } from "../web/js/formats/j3d.js";
import { decodeGX } from "../web/js/formats/gx.js";
import { buildPicture } from "../web/js/core/galaxy-info.js";
import * as le from "../web/js/editor/layout-edit.js";

const ROOT = process.env.SMG2_ROOT || "", DIR = `${ROOT}/files/LayoutData`, there = existsSync(DIR);
const open = (n: string) => parseRARC(new Uint8Array(readFileSync(`${DIR}/${n}.arc`))) as any, file = (a: any, re: RegExp) => a.files.find((f: any) => re.test(f.path)).data as Uint8Array;

describe.skipIf(!there)("the screens of the game", () => {
  test("every layout and animation is written back as it was", () => {
    let n = 0; for (const name of readdirSync(DIR)) { if (!/\.arc$/i.test(name)) continue; for (const f of (parseRARC(new Uint8Array(readFileSync(`${DIR}/${name}`))) as any).files) { const now = /\.brlyt$/i.test(f.path) ? buildBRLYT(parseBRLYT(f.data)) : /\.brlan$/i.test(f.path) ? buildBRLAN(parseBRLAN(f.data)) : null; if (!now) continue; n++; expect(Buffer.compare(now, f.data), f.path).toBe(0); } } expect(n).toBeGreaterThan(300);
  });
  test("parts are copied, renamed, moved and taken away with their animations", () => {
    const a = open("PauseMenu"), L = parseBRLYT(file(a, /brlyt$/i)) as any, anims = a.files.filter((f: any) => /brlan$/i.test(f.path)).map((f: any) => parseBRLAN(f.data)), before = le.paneList(L).length, mats = L.materials.length;
    const box = le.paneNamed(L, "BoxButton1")!.parent, copy = le.copyPart(L, anims, box.name)!; expect(le.paneNamed(L, copy)!.children.length).toBe(box.children.length); expect(L.materials.length).toBeGreaterThan(mats);
    const again = parseBRLYT(buildBRLYT(L)) as any, names = le.paneList(again).map((x: any) => x.pane.name); expect(new Set(names).size).toBe(names.length); expect(names).toContain(copy);
    const box2 = le.paneNamed(again, copy)!, pic = le.paneList({ root: box2 }).map((x: any) => x.pane).find((c: any) => c.kind === "pic")!; expect(again.materials[pic.material].name).toBe(pic.name);
    le.renamePane(again, anims, copy, "MyButton"); expect(le.paneNamed(again, "MyButton")).toBeTruthy(); expect(anims.some((x: any) => x.panes.some((e: any) => e.name === copy))).toBe(false);
    le.removePane(again, anims, "MyButton"); expect(le.paneList(again).length).toBe(before); for (const x of anims) parseBRLAN(buildBRLAN(x));
  });
  test("a new picture can be put in a screen", () => {
    const a = open("ButtonGuidance"), L = parseBRLYT(file(a, /brlyt$/i)) as any, name = le.addPicture(L, L.root.name, "Mine.tpl", 64, 32), now = parseBRLYT(buildBRLYT(L)) as any, p = le.paneNamed(now, name)!;
    expect(now.textures[now.materials[p.material].textures[0].index]).toBe("Mine.tpl"); expect(p.size).toEqual([64, 32]); expect(le.moveInto(now, name, now.root.children[0].name)).toBe(true); expect(le.moveInto(now, now.root.children[0].name, name)).toBe(false);
  });
  test("a longer animation has its end in both places", () => {
    const a = open("ButtonGuidance"), A = parseBRLAN(file(a, /Appear\.brlan$/i)) as any, was = A.frames, end = new DataView(A.before[0].buffer).getInt16(22); le.setLength(A, was + 30); const d = buildBRLAN(A), now = parseBRLAN(d) as any; expect(now.frames).toBe(was + 30); expect(new DataView(now.before[0].buffer).getInt16(22)).toBe(end + 30);
  });
  test("texts can become longer", () => {
    const a = open("ButtonGuidance"), L = parseBRLYT(file(a, /brlyt$/i)) as any, t = le.paneList(L).map((x: any) => x.pane).find((p: any) => p.kind === "txt"), text = "A text that is longer than the one that was there before, to be sure"; t.text = text; expect(le.paneNamed(parseBRLYT(buildBRLYT(L)), t.name)!.text).toBe(text);
  });
});
test("keys", () => {
  const tag: any = { dataType: 2, keys: [] }; le.setKey(tag, 0, 0); le.setKey(tag, 20, 10); le.setKey(tag, 10, 5); expect(tag.keys.map((k: any) => k.frame)).toEqual([0, 10, 20]); expect(tag.keys[1].slope).toBeCloseTo(0.75, 3); // a key on the curve leaves it as it is
  le.setKey(tag, 10, 7); expect(tag.keys.length).toBe(3); expect(le.moveKeys(tag, [1], 50)).toBe(9); expect(le.moveKeys(tag, [0], -5)).toBe(0); expect(le.moveKeys(tag, [2], 100, 40)).toBe(20);
  le.setCurve(tag, 0, "straight"); expect(le.curveOf(tag, 0)).toBe("straight"); le.setCurve(tag, 0, "soft"); expect(le.curveOf(tag, 0)).toBe("soft");
});
test("another point of a part leaves it where it is", () => {
  const p: any = { size: [100, 40], origin: 4, trans: [10, 20, 0], rot: [0, 0, 0], scale: [1, 1], children: [{ trans: [0, 0, 0] }] }; le.setOrigin(p, 0); expect(p.trans).toEqual([-40, 40, 0]); expect(p.children[0].trans.slice(0, 2)).toEqual([50, -20]); le.setOrigin(p, 4); expect(p.trans).toEqual([10, 20, 0]);
});
test("pictures of another size and kind", () => {
  const made = (w: number, h: number) => { const p = new Uint8Array(w * h * 4); for (let i = 0; i < p.length; i += 4) p.set([255, 0, 0, 255], i); return p; };
  const shown = (d: Uint8Array) => { const { image: t } = parseTPL(d)[0]; return [t.width, t.height, t.format, [...decodeGX(d, t.dataOffset, t.width, t.height, t.format).subarray(0, 4)]]; };
  let d = buildTPL(made(16, 16), 16, 16, 5); expect(shown(d)).toEqual([16, 16, 5, [255, 0, 0, 255]]); d = setTPL(d, 0, made(64, 32), 64, 32, 6); expect(shown(d)).toEqual([64, 32, 6, [255, 0, 0, 255]]); d = setTPL(d, 0, made(8, 8), 8, 8, 4); expect(d.length).toBe(64 + 128);
  const b = readBTI(setBTI(buildPicture(made(32, 8), [32, 8]), made(16, 64), 16, 64, 5)); expect([b.width, b.height, b.format, b.levels]).toEqual([16, 64, 5, 1]);
});
