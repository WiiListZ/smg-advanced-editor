// Saving straight into the files of the game: the originals are kept, and everything can be put back.
import { expect, test } from "bun:test";
import { DirectOverlay } from "../web/js/core/overlay.js";
import { Game } from "../web/js/core/game.js";

const bytes = (s: string) => new TextEncoder().encode(s), text = (d: any) => (d ? new TextDecoder().decode(d) : null);
/** A disk in memory, as blind to capitals as the one of Windows. */
function disk(files: Record<string, string>) {
  const all = new Map(Object.entries(files).map(([p, s]) => [p.toLowerCase(), { path: p, data: bytes(s) }])), get = (p: string) => all.get(p.toLowerCase());
  return {
    all: () => Object.fromEntries([...all.values()].map((f) => [f.path, text(f.data)])),
    read: async (p: string) => get(p)?.data || null, write: async (p: string, d: Uint8Array) => { all.set(p.toLowerCase(), { path: get(p)?.path || p, data: d }); }, remove: async (p: string) => { all.delete(p.toLowerCase()); },
    copy: async (from: string, to: string) => { all.set(to.toLowerCase(), { path: get(to)?.path || to, data: get(from)!.data }); }, same: async (pairs: [string, string][]) => pairs.map(([a, b]) => text(get(a)?.data) === text(get(b)?.data)),
    list: async (dir: string, deep = false) => { const out = new Map<string, any>(), at = `${dir}/`.toLowerCase(); for (const f of all.values()) if (f.path.toLowerCase().startsWith(at)) { const rest = f.path.slice(at.length), first = rest.split("/")[0]; if (deep) out.set(rest, { path: rest, dir: false, size: f.data.length, time: 1 }); else out.set(first, { path: first, dir: first !== rest, size: first === rest ? f.data.length : 0, time: 1 }); } return [...out.values()]; },
  } as any;
}
const GAME = { "C:/g/files/StageData/A/AMap.arc": "map of A", "C:/g/files/ObjectData/Coin.arc": "coin", "C:/g/sys/main.dol": "program" };
const open = async (d: any) => { const overlay = new DirectOverlay(d, "C:/own", "C:/g") as any, game = new Game({ id: "smg2", region: "E", root: "C:/g", overlay, disk: d } as any) as any; await game.refreshMod(); return game; };

test("a file is changed in the game, and its original comes back", async () => {
  const d = disk(GAME), g = await open(d); await g.put("ObjectData/coin.arc", bytes("my coin")); await g.put("ObjectData/coin.arc", bytes("my second coin")); await g.put("ObjectData/Mine.arc", bytes("mine"));
  expect(d.all()).toEqual({ ...GAME, "C:/g/files/ObjectData/Coin.arc": "my second coin", "C:/g/files/ObjectData/Mine.arc": "mine", "C:/own/originals/ObjectData/coin.arc": "coin", "C:/own/added.json": JSON.stringify(["ObjectData/Mine.arc"], null, 1) });
  const again = await open(d); expect([...again.modFiles].sort()).toEqual(["objectdata/coin.arc", "objectdata/mine.arc"]); expect(text(await again.read("ObjectData/Coin.arc"))).toBe("my second coin"); expect(text(await again.readOriginal("ObjectData/Coin.arc"))).toBe("coin");
  expect(await again.readOriginal("ObjectData/Mine.arc")).toBeNull(); expect(text(await again.readOriginal("StageData/A/AMap.arc"))).toBe("map of A"); expect([...(await again.originalObjects())]).toEqual(["objectdata/coin.arc"]);
  await again.takeOut(["ObjectData/Coin.arc", "ObjectData/Mine.arc"]); const { "C:/own/added.json": rest, ...now } = d.all(); expect(now).toEqual(GAME); expect(JSON.parse(rest)).toEqual([]);
});
test("two windows that save the same file keep the first version, not each other's", async () => {
  const d = disk(GAME), a = await open(d), b = await open(d); await a.put("ObjectData/Coin.arc", bytes("from a")); await b.put("ObjectData/Coin.arc", bytes("from b")); await a.put("New.bin", bytes("1")); await b.put("New.bin", bytes("2"));
  const c = await open(d); expect(text(await c.readOriginal("ObjectData/Coin.arc"))).toBe("coin"); expect(await c.readOriginal("New.bin")).toBeNull(); expect(JSON.parse(d.all()["C:/own/added.json"])).toEqual(["New.bin"]);
  await c.takeOut([...c.modFiles]); expect(d.all()["C:/g/files/ObjectData/Coin.arc"]).toBe("coin"); expect(d.all()["C:/g/files/New.bin"]).toBeUndefined();
});
test("a file that was put back by hand is not listed as changed", async () => {
  const d = disk(GAME), g = await open(d); await g.put("ObjectData/Coin.arc", bytes("mine")); await g.put("Other.bin", bytes("x")); await d.write("C:/g/files/ObjectData/Coin.arc", bytes("coin")); await d.remove("C:/g/files/Other.bin");
  const again = await open(d); expect([...again.modFiles]).toEqual([]); await again.put("ObjectData/Coin.arc", bytes("later")); expect(text(await again.readOriginal("ObjectData/Coin.arc"))).toBe("coin");
});
test("changes kept apart go into the game and out of it again", async () => {
  const apart = { "C:/own/files/ObjectData/Coin.arc": "my coin", "C:/own/files/StageData/B/BMap.arc": "new galaxy", "C:/own/files/CustomCode/CustomCode_USA.bin": "code" }, d = disk({ ...GAME, ...apart }), g = await open(d), o = g.overlay;
  expect((await o.waiting()).length).toBe(3); expect(await o.moveIn()).toBe(3); expect(await o.waiting()).toEqual([]); const all = d.all(); expect(all["C:/g/files/ObjectData/Coin.arc"]).toBe("my coin"); expect(all["C:/g/files/StageData/B/BMap.arc"]).toBe("new galaxy"); expect(all["C:/g/files/CustomCode/CustomCode_USA.bin"]).toBeUndefined(); expect(o.files.size).toBe(2);
  expect(await o.moveOut()).toBe(2); const { "C:/own/added.json": _, "C:/own/files/ObjectData/Coin.arc": coin, "C:/own/files/StageData/B/BMap.arc": map, ...rest } = d.all(); expect(rest).toEqual(GAME); expect([coin, map]).toEqual(["my coin", "new galaxy"]);
});
