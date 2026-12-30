// Files with hundreds of megabytes, such as movies: those only looked at do not stay in memory. The game here is made up.
import { expect, test } from "bun:test";
import { disk, open } from "./disk.ts";

const big = new Uint8Array(140 * 1024 * 1024), names = (g: any) => [...g.docs.keys()].map((k: string) => k.slice(10, -4)).join("");
const movies = () => open(disk(Object.fromEntries("abcdef".split("").map((n) => [`MovieData/${n}.thp`, big]))), "smg1"), at = (n: string) => `MovieData/${n}.thp`;

test("of the files that were only looked at, the ones unused for longest are let go", async () => {
  const g = await movies(); for (const n of "abc") await g.loose(at(n)); expect(names(g)).toBe("bc"); await g.loose(at("b")); await g.loose(at("d")); expect(names(g)).toBe("bd"); expect((await g.loose(at("a"))).data).toBe(big);
});
test("a changed file stays, also when it was let go before the change and after it was saved", async () => {
  const g = await movies(), first = await g.loose(at("a")); for (const n of "bcd") await g.loose(at(n)); expect(names(g)).toBe("cd");
  g.edit("Change", [first], () => { first.data = new Uint8Array(4); }); expect(await g.loose(at("a"))).toBe(first); for (const n of "bcdef") await g.loose(at(n)); expect(names(g)).toBe("aef");
  await g.save(); for (const n of "bcd") await g.loose(at(n)); expect(await g.loose(at("a"))).toBe(first); g.history.undo(); expect(first.data).toBe(big);
});
