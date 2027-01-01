// A screen in several languages: what each of them sees, how a change goes from one to the others, and that
// what was undone does not count as changed.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Game } from "../web/js/core/game.js";
import { DirectOverlay, FolderOverlay } from "../web/js/core/overlay.js";
import { parseBRLAN, parseBRLYT } from "../web/js/formats/brlyt.js";
import { buildBRLAN, buildBRLYT } from "../web/js/formats/layout-write.js";
import * as le from "../web/js/editor/layout-edit.js";
import { codeIn } from "../web/js/editor/layout-codes.js";
import { languagesOfPart, offIn, partIn, pathIn, placeOf, spread } from "../web/js/editor/layout-languages.js";
import { wordNames } from "../web/js/data/screen-words.js";

test("the language at the end of a name", () => {
  expect(codeIn("TxtStartUsEn")).toBe("UsEn"); expect(codeIn("TxtStart")).toBe(""); expect(codeIn("UsEn")).toBe(""); expect(placeOf("LocalizeData/UsFrench/LayoutData/GameOver.arc")).toEqual({ file: "GameOver.arc", language: "UsFrench" }); expect(placeOf("EuGerman/LayoutData/HomeButton.arc")?.language).toBe("EuGerman"); expect(placeOf("LayoutData/OneUp.arc")?.language).toBe(""); expect(placeOf("ObjectData/Kuribo.arc")).toBe(null);
  expect(wordNames("PauseMenu", "Txt1")[0]).toBe("pausemenu_backgame"); expect(wordNames("OneUp", "ShaOneUp")).toContain("layout_oneuponeup");
});

const real = { smg2: process.env.SMG2_ROOT || "", smg1: process.env.SMG1_ROOT || "" }, US = ["UsEnglish", "UsFrench", "UsSpanish"], EU = ["EuEnglish", "EuFrench", "EuGerman", "EuItalian", "EuSpanish", "EuDutch"];
/** The game itself, only read; what is written stays in memory. */
function open(id: "smg1" | "smg2", direct = false) {
  const made = new Map<string, Uint8Array>(), root = real[id].replace(/\\/g, "/"), disk = {
    read: async (p: string) => made.get(p) || (existsSync(p) ? new Uint8Array(readFileSync(p)) : null), write: async (p: string, d: Uint8Array) => { if (p.startsWith(root) && !direct) throw new Error("the game is only read"); made.set(p, d); }, remove: async (p: string) => void made.delete(p),
    list: async (dir: string, deep = false) => { dir = dir.replace(/\/+$/, ""); const own = [...made].filter(([p]) => p.startsWith(`${dir}/`)).map(([p, d]) => ({ path: p.slice(dir.length + 1), size: d.length, dir: false, time: 1 })); if (!existsSync(dir)) return own; return [...own, ...readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? [{ path: e.name, size: 0, dir: true, time: 0 }, ...(deep && /^(LayoutData|LocalizeData|Eu\w+|Us\w+)$/.test(e.name) ? readdirSync(join(dir, e.name), { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => ({ path: join(x.parentPath, x.name).replace(/\\/g, "/").slice(dir.length + 1), size: 1, dir: false, time: 0 })) : [])] : [{ path: e.name, size: 1, dir: false, time: 0 }]))]; },
  };
  return new Game({ id, region: id === "smg2" ? "E" : "P", root, overlay: direct ? new DirectOverlay(disk, "C:/mod", root) : new FolderOverlay(disk, "C:/mod"), disk } as any) as any;
}
const lyt = (d: any) => d.files.find((f: any) => /\.brlyt$/i.test(f.path)), layout = (d: any) => parseBRLYT(lyt(d).data) as any, part = (d: any, n: string) => le.paneNamed(layout(d), n) as any;
const change = (g: any, d: any, fn: (l: any, anims: any[]) => void) => { const l = layout(d), files = d.files.filter((f: any) => /\.brlan$/i.test(f.path)), anims = files.map((f: any) => parseBRLAN(f.data)); fn(l, anims); g.edit("Change", [d], () => { d.setFile(lyt(d).path, buildBRLYT(l)); files.forEach((f: any, i: number) => d.setFile(f.path, buildBRLAN(anims[i]))); }); };
const use = (g: any, r: any, ids = r.items.map((i: any) => i.id)) => { const list = r.apply(ids); g.edit("Use in every language", list.map((x: any) => x.doc), () => { for (const { doc, files } of list) for (const [p, d] of files) doc.setFile(p, d); }); return list; };

describe.skipIf(!existsSync(`${real.smg2}/files/LayoutData`))("languages of Galaxy 2", () => {
  test("a language sees its own parts, or those without a language", async () => {
    const g = open("smg2"), l = layout(await g.archive("LayoutData/FileSelect.arc")), en = offIn(l, "UsEnglish"), fr = offIn(l, "UsFrench"); expect(en.has("TxtStart")).toBe(true); expect(en.has("TxtStartUsEn")).toBe(false); expect(en.has("TxtStartJpJa")).toBe(true); expect(fr.has("TxtStart")).toBe(false); expect(fr.has("TxtStartUsEn")).toBe(true); expect(fr.has("TxtMii")).toBe(false);
    expect(partIn(l, "TxtStartUsEn", "UsFrench")).toBe("TxtStart"); expect(partIn(l, "TxtStart", "UsEnglish")).toBe("TxtStartUsEn"); expect(languagesOfPart(le.paneNamed(l, "TxtStart"), US)).toEqual(["UsFrench", "UsSpanish"]); expect(languagesOfPart(le.paneNamed(l, "TxtMii"), US)).toBe(null);
  });
  test("place, colours and movement go over, words only when they are asked for, and only once", async () => {
    const g = open("smg2"), d = await g.archive("LayoutData/FileSelect.arc"), was = part(d, "TxtStart"), own = part(d, "TxtStartUsEn");
    change(g, d, (l, anims) => { const p = le.paneNamed(l, "TxtStartUsEn") as any; p.trans[1] += 7; p.topColor = [9, 8, 7, 255]; p.text = "Go"; le.setKey(le.trackFor(anims[0], { name: "TxtStartUsEn", type: "RLPA", target: 5 }), 3, 45); });
    const r = await spread(g, d, US, "UsEnglish"); expect(r.items.map((i: any) => [i.name, i.text]).sort()).toEqual([["TxtStartUsEn", false], ["TxtStartUsEn", true]]); expect(r.items[0].languages).toEqual(["UsFrench", "UsSpanish"]); use(g, r, r.items.filter((i: any) => !i.text).map((i: any) => i.id));
    const now = part(d, "TxtStart"); expect(now.trans[1]).toBeCloseTo(was.trans[1] + 7, 3); expect(now.topColor).toEqual([9, 8, 7, 255]); expect(now.text).toBe(was.text); expect(part(d, "TxtStartJpJa").topColor).not.toEqual([9, 8, 7, 255]); expect(part(d, "TxtStartUsEn").trans[1]).toBeCloseTo(own.trans[1] + 7, 3);
    const anim = parseBRLAN(d.files.find((f: any) => /\.brlan$/i.test(f.path)).data) as any; expect(le.findTrack(anim, { name: "TxtStart", type: "RLPA", target: 5 } as any)?.keys.map((k: any) => k.value)).toEqual([45]);
    expect((await spread(g, d, US, "UsEnglish")).items.map((i: any) => i.text)).toEqual([true]); g.history.undo(); expect(part(d, "TxtStart").trans).toEqual(was.trans);
  });
  test("a new part beside those of a language is of that language, and goes to the others", async () => {
    const g = open("smg2"), d = await g.archive("LayoutData/FileSelect.arc"), pic = d.files.find((f: any) => /\.tpl$/i.test(f.path)).path.split("/").pop(), home = part(d, "TxtStartUsEn").parent.parent?.children.length ? part(d, "TxtStartUsEn").parent.name : ""; let name = "";
    change(g, d, (l) => { name = le.addPicture(l, home, pic, 32, 32, "UsEn"); }); expect(codeIn(name)).toBe("UsEn"); expect(name.length).toBeLessThanOrEqual(16); expect(offIn(layout(d), "UsEnglish").has(name)).toBe(false);
    use(g, await spread(g, d, US, "UsEnglish")); const fr = partIn(layout(d), name, "UsFrench"); expect(fr).toBe(name.slice(0, -4)); expect(part(d, fr).size).toEqual([32, 32]); expect(offIn(layout(d), "UsFrench").has(fr)).toBe(false); expect((await spread(g, d, US, "UsEnglish")).items).toEqual([]);
  });
  test("a screen that a language has of its own gets the change too", async () => {
    const g = open("smg2"), d = await g.archive("LayoutData/GameOver.arc"), list = await g.list("", true), path = pathIn(g, list, d.path, "UsFrench"); expect(path).toBe("LocalizeData/UsFrench/LayoutData/GameOver.arc"); expect(pathIn(g, list, path, "UsEnglish")).toBe("LayoutData/GameOver.arc");
    const tpl = d.files.find((f: any) => /\.tpl$/i.test(f.path)), other = tpl.data.slice(); other[other.length - 1] ^= 255; let name = "";
    g.edit("Paint", [d], () => d.setFile(tpl.path, other)); change(g, d, (l) => { name = le.addPicture(l, l.root.name, tpl.path.split("/").pop(), 20, 10); });
    const r = await spread(g, d, US, "UsEnglish"); expect(r.items.every((i: any) => i.languages.join() === "UsFrench,UsSpanish")).toBe(true); const done = use(g, r); expect(done.map((x: any) => x.doc.path).sort()).toEqual(["LocalizeData/UsFrench/LayoutData/GameOver.arc", "LocalizeData/UsSpanish/LayoutData/GameOver.arc"]);
    const fr = await g.archive(path), p = part(fr, name), l = layout(fr); expect(p.size).toEqual([20, 10]); expect(l.textures[l.materials[p.material].textures[0].index].toLowerCase()).toBe(tpl.path.split("/").pop().toLowerCase()); expect(fr.files.find((f: any) => f.path.split("/").pop().toLowerCase() === tpl.path.split("/").pop().toLowerCase()).data).toEqual(other); expect((await spread(g, d, US, "UsEnglish")).items).toEqual([]);
  });
  test("undone and saved again, the game itself has its own file back", async () => {
    const g = open("smg2", true), path = "LayoutData/OneUp.arc", was = await g.readOriginal(path), d = await g.archive(path); change(g, d, (l) => { (le.paneNamed(l, "TxtOneUp") as any).trans[0] = 50; }); await g.save(); expect(g.overlay.files.size).toBe(1); expect(await g.disk.read(`${g.root}/files/${path}`)).not.toEqual(was);
    g.history.undo(); await g.save(); expect(g.overlay.files.size).toBe(0); expect(g.modFiles.size).toBe(0); expect(await g.disk.read(`${g.root}/files/${path}`)).toEqual(was); g.history.redo(); await g.save(); expect(g.overlay.files.size).toBe(1); expect(await g.readOriginal(path)).toEqual(was);
  });
  test("what was undone is not changed any more, also after saving", async () => {
    const g = open("smg2"), path = "LayoutData/OneUp.arc", d = await g.archive(path), to = (x: number) => change(g, d, (l) => { (le.paneNamed(l, "TxtOneUp") as any).trans[0] = x; });
    to(50); expect(d.dirty).toBe(true); expect(await g.differs(path)).toBe(true); g.history.undo(); expect(d.dirty).toBe(false); expect(g.touched.size).toBe(0); expect(await g.differs(path)).toBe(false); g.history.redo(); expect(d.dirty).toBe(true);
    await g.save(); expect(d.dirty).toBe(false); expect(await g.differs(path)).toBe(true); g.history.undo(); expect(d.dirty).toBe(true); expect(await g.differs(path)).toBe(false); g.history.redo(); expect(d.dirty).toBe(false); g.history.undo(); await g.save(); expect(await g.differs(path)).toBe(false);
    d.touch(); to(9); g.history.undo(); expect(d.dirty).toBe(true); // something that no step knows of stays to be saved
  });
});
describe.skipIf(!existsSync(`${real.smg1}/files/LayoutData`))("languages of Galaxy 1", () => {
  test("another picture on a balloon goes to the other languages", async () => {
    const g = open("smg1"), d = await g.archive("LayoutData/ScenarioSelect.arc"), file = (n: string) => { const l = layout(d), p = le.paneNamed(l, n) as any; return l.textures[l.materials[p.material].textures[0].index].toLowerCase(); }, was = file("PicBalloonEuEn"), other = d.files.map((f: any) => f.path.split("/").pop()).find((n: string) => /\.tpl$/i.test(n) && n.toLowerCase() !== was);
    change(g, d, (l) => le.setPicture(l, (le.paneNamed(l, "PicBalloonEuEn") as any).material, 0, other)); const r = await spread(g, d, EU, "EuEnglish"), i = r.items.find((x: any) => x.name === "PicBalloonEuEn")!; expect(r.items.length).toBe(1); expect(i.what).toEqual(["picture"]); expect(i.languages).toEqual(EU.slice(1)); use(g, r);
    for (const n of ["PicBalloonEuGe", "PicBalloon"]) { expect(file(n)).toBe(other.toLowerCase()); expect(part(d, n).size).toEqual(part(d, "PicBalloonEuEn").size); } expect(file("PicBalloonJpJa")).toBe(was);
    // Painted, the picture is the same file: who shows another one takes it.
    const tpl = d.files.find((f: any) => f.path.toLowerCase().endsWith(other.toLowerCase())), data = tpl.data.slice(); data[data.length - 1] ^= 255; change(g, d, (l) => le.setPicture(l, (le.paneNamed(l, "PicBalloonEuGe") as any).material, 0, was)); g.edit("Paint", [d], () => d.setFile(tpl.path, data)); const again = await spread(g, d, EU, "EuEnglish"); expect(again.items.map((x: any) => x.languages)).toEqual([["EuGerman"]]); use(g, again); expect(file("PicBalloonEuGe")).toBe(other.toLowerCase());
  });
});
