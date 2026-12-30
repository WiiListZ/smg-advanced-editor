// Putting a movie together: cutting, joining, moving, and what goes along with the picture. Everything is made up here.
import { expect, test } from "bun:test";
import { addClips, change, clipAt, cutOut, keepOnly, lengthOf, lightOf, mix, momentsOf, moveClip, newClip, newCut, pictureOf, placeFor, placed, plain, remove, split, trim, twice } from "../web/js/core/movie-cut.js";

const row = (c: any) => c.clips.map((x: any) => `${x.source}${x.from}+${x.frames}`).join(" ");
const start = () => { let c: any = addClips(newCut(30), [newClip("a", 100), newClip("b", 50)]); return { ...c, texts: [{ id: "t", text: "Hi", at: 40, frames: 20 }], sounds: [{ id: "s", source: "m", at: 110, from: 0, frames: 30, volume: 1, fadeIn: 0, fadeOut: 0 }], subtitles: [{ id: "u", message: "X", at: 95, frames: 5 }] } as any; };

test("a cut in the middle makes two clips that show the same", () => {
  const c = start(), d = split(c, 30); expect(row(d)).toBe("a0+30 a30+70 b0+50"); expect(split(c, 0)).toBe(c); expect(split(c, 100)).toBe(c); for (const f of [0, 29, 30, 99, 100, 149]) expect([pictureOf(d, f)!.clip.source, pictureOf(d, f)!.at]).toEqual([pictureOf(c, f)!.clip.source, pictureOf(c, f)!.at]);
});
test("taking a part out: words and sounds stay on their picture, those of the part are gone", () => {
  const c = cutOut(start(), 10, 45); expect(row(c)).toBe("a0+10 a45+55 b0+50"); expect(lengthOf(c)).toBe(115); expect([c.texts[0].at, c.texts[0].frames]).toEqual([10, 15]); expect(c.sounds[0].at).toBe(75); expect(c.subtitles[0].at).toBe(60);
  const none = cutOut(start(), 90, 120); expect([none.texts.length, none.subtitles.length, none.sounds[0].at]).toEqual([1, 0, 90]); expect(row(keepOnly(start(), 20, 110))).toBe("a20+80 b0+10"); expect(row(cutOut(start(), 0, 500))).toBe("");
});
test("moving and removing clips takes what is on them along", () => {
  const c = start(), m = moveClip(c, c.clips[1].id, 0); expect(row(m)).toBe("b0+50 a0+100"); expect([m.texts[0].at, m.sounds[0].at, m.subtitles[0].at]).toEqual([90, 10, 145]); expect(moveClip(c, c.clips[0].id, 0)).toBe(c);
  expect([placeFor(c, c.clips[0].id, 10), placeFor(c, c.clips[0].id, 40), placeFor(c, c.clips[1].id, 40), placeFor(c, c.clips[1].id, 70)]).toEqual([0, 1, 0, 1]); const r = remove(c, c.clips[0].id); expect([row(r), r.texts.length, r.sounds[0].at]).toEqual(["b0+50", 0, 10]); expect(row(twice(c, c.clips[0].id))).toBe("a0+100 a0+100 b0+50"); expect(remove(c, "t").texts).toEqual([]);
});
test("the ends of a clip go as far as its source", () => {
  const c = start(), id = c.clips[0].id; expect(row(trim(c, id, "start", 30, 120))).toBe("a30+70 b0+50"); expect(row(trim(c, id, "start", -30, 120))).toBe("a0+100 b0+50"); expect(row(trim(c, id, "end", 60, 120))).toBe("a0+120 b0+50"); expect(row(trim(c, id, "end", -500, 120))).toBe("a0+1 b0+50"); expect(row(trim(c, id, "start", -20, Infinity))).toBe("a0+120 b0+50"); expect(trim(c, id, "start", 30, 120).texts[0].at).toBe(10);
});
test("fades, and which frames can be copied as they are", () => {
  let c = start(); c = change(c, c.clips[0].id, { fadeIn: 10, fadeOut: 4 }); expect(lightOf(c.clips[0], 0)).toBeCloseTo(1 / 11); expect(lightOf(c.clips[0], 10)).toBe(1); expect(lightOf(c.clips[0], 99)).toBeCloseTo(1 / 5); expect([5, 20, 45, 98, 120].map((f) => plain(pictureOf(c, f)))).toEqual([false, true, false, false, true]);
  expect(change(c, c.clips[1].id, { fadeIn: 40, fadeOut: 40 }).clips[1]).toMatchObject({ fadeIn: 40, fadeOut: 10 }); expect(clipAt(c, 150)!.clip.source).toBe("b");
});
test("the sounds are added together, at their places and as loud as asked", () => {
  let c = start(); c = change(c, c.clips[1].id, { volume: 0.5 }); const pcm: any = { a: [new Int16Array(4000).fill(100)], b: [new Int16Array(500).fill(200), new Int16Array(500).fill(400)], m: [new Int16Array(99999).fill(32000), new Int16Array(99999).fill(10)] }, [l, r] = mix(c, 300, (s: string) => pcm[s]);
  expect(l.length).toBe(1500); expect([l[0], l[999], l[1000], l[1099], l[1100], l[1399], l[1400]]).toEqual([100, 100, 100, 100, 32100, 32100, 100]); expect([r[1000], r[1100], r[1499]]).toEqual([200, 210, 200]); expect(mix(c, 300, () => null)[0].every((x: number) => x === 0)).toBe(true);
});
test("moments of the old movie, for its subtitles and shakes", () => { const at = momentsOf(cutOut(start(), 10, 45), "a"); expect([at(5), at(20), at(45), at(99)]).toEqual([5, null, 10, 64]); expect(placed(start())[1].start).toBe(100); });
