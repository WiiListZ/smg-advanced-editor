// The pictures of the galaxies in the game's menus: replaced, painted on, put back. Made up here.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildPicture, hasPicture, originalPicture, pictureChanged, pictureFile, PICTURES, readPicture, restorePicture, setPicture } from "../web/js/core/galaxy-info.js";
import { disk, open } from "./disk.ts";

const plain = (r: number, g: number, b: number) => { const p = new Uint8Array(256 * 72 * 4); for (let i = 0; i < p.length; i += 4) p.set([r, g, b, 255], i); return p; }, dot = (p: any) => [...p.rgba.subarray(4 * 5000, 4 * 5000 + 3)];
test("a picture is replaced, keeps its kind, and comes back", async () => {
  const red = buildPicture(plain(255, 0, 0)); red[1] = 2; const d = disk({ [PICTURES]: buildRARC({ root: "GalaxyInfoTexture", compressed: false, keepSync: false, folders: [], files: [{ path: "OneGalaxy.bti", data: red, flags: 0x11, id: 0 }] } as any) });
  const g = await open(d), doc = await g.archive(PICTURES); expect([hasPicture(doc, "onegalaxy"), hasPicture(doc, "NewGalaxy"), red[0], red.length]).toEqual([true, false, 14, 0x20 + 256 * 72 / 2] as any); expect(dot(readPicture(doc, "OneGalaxy"))).toEqual([255, 0, 0]);
  setPicture(g, doc, "OneGalaxy", plain(0, 0, 255), { format: 4 }); setPicture(g, doc, "NewGalaxy", plain(0, 255, 0)); expect([pictureFile(doc, "OneGalaxy")!.data[0], pictureFile(doc, "OneGalaxy")!.data[1], pictureFile(doc, "NewGalaxy")!.data[0]]).toEqual([4, 2, 14]); setPicture(g, doc, "OneGalaxy", plain(0, 255, 0)); expect(pictureFile(doc, "OneGalaxy")!.data[0]).toBe(4);
  expect(dot(readPicture(doc, "OneGalaxy"))).toEqual([0, 255, 0]); expect([await pictureChanged(g, doc, "OneGalaxy"), await pictureChanged(g, doc, "NewGalaxy")]).toEqual([true, true]); await g.save(); expect(parseRARC(await d.read(`C:/g/files/${PICTURES}`)).files.length).toBe(2); expect(dot(await originalPicture(g, "OneGalaxy"))).toEqual([255, 0, 0]);
  await restorePicture(g, doc, "OneGalaxy"); await restorePicture(g, doc, "NewGalaxy"); expect([dot(readPicture(doc, "OneGalaxy")), hasPicture(doc, "NewGalaxy"), await pictureChanged(g, doc, "OneGalaxy")]).toEqual([[255, 0, 0], false, false] as any); g.history.undo(); expect(hasPicture(doc, "NewGalaxy")).toBe(true);
});
