// What the window of a screen works on: the layout, its animations, the part and the moment shown. Every
// change is written into the files of the archive at once, as one step of Undo.
import * as React from "react";
import { ed } from "@/app/editor";
import { languageName } from "@/app/language-box";
import { needMod } from "@/app/media";
import { parseBRLAN, parseBRLYT } from "../../../js/formats/brlyt.js";
import { buildBRLAN, buildBRLYT } from "../../../js/formats/layout-write.js";
import { parseBRFNT } from "../../../js/formats/brfnt.js";
import { openLayout } from "../../../js/editor/game-layout.js";
import * as le from "../../../js/editor/layout-edit.js";
import { codeIn, languagesOfPart, offIn, partIn } from "../../../js/editor/layout-languages.js";

export type Anim = { name: string; path: string; anim: any };
/** One value that can change: what it is for the layout, and which track of an animation has it. */
export type Value = { id: string; label: string; type: string; target: number; index: number; material: boolean; get: (o: any) => number; set: (o: any, v: number) => void; stepped?: boolean };
export const base = (p: string) => p.split("/").pop()!, stem = (p: string) => base(p).replace(/\.[^.]+$/, "");
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The moment shown, and whether it goes on. Those who draw it listen; nothing else is drawn again on each frame. */
export class Clock extends EventTarget {
  frame = 0; playing = false; length = 1; loop = false; #raf = 0; #last = 0;
  set(frame: number) { this.frame = Math.max(0, frame); this.dispatchEvent(new Event("frame")); }
  play(on: boolean) {
    if (on === this.playing) return; this.playing = on; cancelAnimationFrame(this.#raf); if (on) { if (this.frame >= this.length - 1) this.frame = 0; this.#last = performance.now(); this.#raf = requestAnimationFrame(this.#tick); } else this.frame = Math.round(this.frame); this.dispatchEvent(new Event("playing")); this.dispatchEvent(new Event("frame"));
  }
  #tick = (now: number) => { let f = this.frame + (now - this.#last) * 0.06; this.#last = now; if (f >= this.length - 1) { if (this.loop) f %= Math.max(1, this.length); else { this.frame = this.length - 1; this.play(false); return; } } this.frame = f; this.dispatchEvent(new Event("frame")); this.#raf = requestAnimationFrame(this.#tick); };
  stop() { cancelAnimationFrame(this.#raf); this.playing = false; }
}
/** Drawn again when the moment changes, at most once in so many milliseconds while it plays. */
export function useClock(c: Clock, every = 120) {
  const [, again] = React.useReducer((n) => n + 1, 0), last = React.useRef(0);
  React.useEffect(() => { const f = () => { const now = performance.now(); if (c.playing && now - last.current < every) return; last.current = now; again(); }; c.addEventListener("frame", f); c.addEventListener("playing", f); return () => { c.removeEventListener("frame", f); c.removeEventListener("playing", f); }; }, [c, every]); return c;
}

let fonts: { key: string; list: Promise<Map<string, any>> } | null = null;
/** Every font of the game: name of its file, in lower case → font. */
export function gameFonts(): Promise<Map<string, any>> {
  const g = ed.game, path = g?.id === "smg2" ? `LocalizeData/${ed.language}/LayoutData/Font.arc` : "LayoutData/Font.arc", key = `${g?.root}|${ed.modName}|${path}`;
  if (fonts?.key !== key) fonts = { key, list: (async () => { const a = await g.peek(path).catch(() => null); return new Map((a?.files || []).filter((f: any) => /\.brfnt$/i.test(f.path)).map((f: any) => [base(f.path).toLowerCase(), parseBRFNT(f.data)])) as Map<string, any>; })() }; return fonts.list;
}

const ABROAD: Record<string, string> = { Jp: "Japanese", Kr: "Korean", Cn: "Chinese", Tw: "Chinese", Us: "American version", Eu: "European version" };
/** The languages that see a part, when it is not in all of them. */
export function languagesAt(pane: any): string | null { const l = ed.language ? (languagesOfPart(pane, ed.languages) as string[] | null) : null; return !l ? null : l.length ? l.map(languageName).join(", ") : ABROAD[codeIn(pane.name).slice(0, 2)] || "No language here"; }
/** Parts that stand once for each language: those the game does not show in the language that is chosen. */
export const ofOthers = (layout: any): Set<string> => offIn(layout, ed.language);

export function useScreen(doc: any, inner: string) {
  const first = /\.brlan$/i.test(inner), paths: string[] = doc.files.map((f: any) => f.path), lyt = (!first && paths.find((p) => p.toLowerCase() === inner.toLowerCase())) || paths.find((p) => /\.brlyt$/i.test(p)) || null;
  const before = React.useRef<any>(null), gl = React.useMemo(() => (before.current = openLayout(doc, { path: lyt, before: before.current, lonely: true } as any)), [doc, lyt, doc.revision, ed.version]);
  const anims: Anim[] = paths.filter((p) => /\.brlan$/i.test(p)).map((p) => ({ name: stem(p), path: p, anim: gl.anims.get(stem(p).toLowerCase()) })).filter((a) => a.anim).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const [animName, setAnimName] = React.useState<string | null>(first ? stem(inner) : null), [selected, select] = React.useState<string | null>(null), [own, setOwn] = React.useState<Map<string, boolean>>(() => new Map()), [clock] = React.useState(() => new Clock());
  const now = anims.find((a) => a.name.toLowerCase() === animName?.toLowerCase()) || null; clock.length = now?.anim.frames || 1; clock.loop = !!now?.anim.loop; React.useEffect(() => () => clock.stop(), [clock]);
  // Seen is what the game shows in this language, except for what was hidden or shown by hand.
  const off = React.useMemo(() => ofOthers(gl.layout), [gl.layout, ed.language]), hidden = React.useMemo(() => { const h = new Set(off); for (const [n, on] of own) if (on) h.add(n); else h.delete(n); return h; }, [off, own]), setHidden = (to: Set<string>) => setOwn((m) => { const o = new Map(m); for (const n of new Set([...to, ...hidden])) if (to.has(n) !== hidden.has(n)) o.set(n, to.has(n)); return o; }), spoken = React.useRef(ed.language);
  React.useEffect(() => { if (spoken.current === ed.language) return; spoken.current = ed.language; setOwn(new Map()); select((n) => n && partIn(gl.layout, n, ed.language)); }, [ed.language]);
  const L = gl.layout, pane = selected === null ? null : (le.paneNamed(L, selected) as any);
  const pose = () => (now ? gl.pose([[now.name.toLowerCase(), clock.frame]]) : null);
  /** fn gets the layout, its animations and the one that is chosen, to change them. */
  const change = (label: string, fn: (layout: any, list: any[], chosen: any) => any, merge?: string, /** Which files it can change: fewer of them make a drag lighter. */ scope: "all" | "layout" | "anim" = "all"): any => {
    if (!needMod()) return; let out: any;
    try {
      const layout = lyt ? parseBRLYT(doc.file(lyt).data) : null, mine = scope === "all" ? anims : scope === "anim" && now ? [now] : [], list = mine.map((a) => parseBRLAN(doc.file(a.path).data)); out = fn(layout, list, now ? list[mine.indexOf(now)] || null : null);
      const files = [...(layout && scope !== "anim" ? [[lyt!, buildBRLYT(layout)] as const] : []), ...mine.map((a, i) => [a.path, buildBRLAN(list[i])] as const)].filter(([p, d]) => !same(doc.file(p).data, d)); if (files.length) ed.edit(label, [doc], () => { for (const [p, d] of files) doc.setFile(p, d); }, merge);
    } catch (e) { ed.fail("The screen was not changed", e); } return out;
  };
  const setAnim = (name: string | null) => { clock.play(false); setAnimName(name); clock.set(0); };
  const idOf = (v: Value, name: string) => ({ name, material: v.material, type: v.type, index: v.index, target: v.target });
  /** The owner of a value in a layout: the part, or a material. */
  const ownerIn = (layout: any, v: Value, name: string) => (v.material ? layout.materials.find((m: any) => m.name === name) : le.paneNamed(layout, name));
  /** Gives values to a part or a material: to the animation that is chosen, at this moment, otherwise to the screen itself. */
  const setValues = (label: string, list: { v: Value; name: string; value: number }[], merge?: string) => { const at = Math.round(clock.frame); change(label, (layout, _all, chosen) => {
    for (const { v, name, value } of list) {
      const owner = ownerIn(layout, v, name); if (!owner) continue; if (!chosen) { v.set(owner, value); continue; }
      const t = le.trackFor(chosen, idOf(v, name)); if (!t.keys.length && at > 0) le.setKey(t, 0, v.get(owner)); le.setKey(t, at, value); // it starts from what it was
    }
  }, merge ? `${merge}|${now?.name}|${at}` : undefined, now ? "anim" : "layout"); };
  /** A value as it is at this moment. */
  const valueNow = (v: Value, name: string, p = pose()) => { const owner = ownerIn(L, v, name), posed = p && (v.material ? p.materials.get(name) : p.panes.get(name)); return owner ? v.get(posed ? { ...owner, ...posed } : owner) : 0; };
  return { doc, gl, L, lyt, anims, now, setAnim, selected, select, pane, hidden, setHidden, clock, pose, change, setValues, valueNow, idOf };
}
export type Screen = ReturnType<typeof useScreen>;
let count = 0; /** A name for one drag or one typing, so that it is a single step of Undo. */
export const gesture = () => `layout-${++count}`;
