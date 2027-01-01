// A message drawn like in the game: its own balloon layouts, font, colours, pictures and pages.
import * as React from "react";
import { Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { drawGlyph, glyphOf, parseBRFNT } from "../../../js/formats/brfnt.js";
import { pagesOf, TEXT_COLORS } from "../../../js/formats/tags.js";
import { corner, openLayout } from "../../../js/editor/game-layout.js";

export type Fonts = { text: any; picture: any };
const kept = new Map<string, Promise<any>>();
const once = <T,>(key: string, job: () => Promise<T | null>): Promise<T | null> => { if (!kept.has(key)) kept.set(key, job().catch((e) => { console.warn(key, e); return null; })); return kept.get(key)!; };
/** The two fonts of the game's messages, or null while they are read. */
export function useFonts(): Fonts | null {
  const g = ed.game, path = g?.id === "smg2" ? `LocalizeData/${ed.language}/LayoutData/Font.arc` : "LayoutData/Font.arc", key = `${g?.root}|${path}`;
  return useJob<Fonts | null>(() => once(key, async () => { const a = await g.peek(path); if (!a) return null; const font = (re: RegExp) => { const f = a.files.find((x: any) => re.test(x.path)); return f ? parseBRFNT(f.data) : null; }; const text = font(/MessageFont26/i), picture = font(/PictureFont/i); return text && picture ? { text, picture } : null; }), [key]).value;
}
const LAYOUTS: Record<string, string> = { event: "TalkBalloonEvent", short: "TalkBalloonStretch", sign: "SignboardBalloon", info: "InformationWindow", icon: "TalkBalloonLetter", story: "StoryBookText" };
const openGameLayout = (name: string) => { const g = ed.game; return once<any>(`${g.root}|layout|${name}`, async () => { const a = await g.peek(`LayoutData/${name}.arc`); return a ? openLayout(a) : null; }); };

export type Look = "event" | "short" | "sign" | "info" | "icon" | "story" | "menu";
/** Which balloon the game opens, as its own program chooses it. */
export function lookOf(kind: string, balloon: number | null, talk: number | null | undefined): Look {
  if (balloon === null) return "menu"; const own: Record<number, Look> = kind === "msbt" ? { 1: "short", 2: "event", 3: "sign", 4: "icon", 5: "story", 7: "story", 8: "menu" } : { 2: "short", 3: "event", 4: "sign", 5: "info", 6: "icon" };
  return own[balloon] || (talk === 1 ? "short" : "event");
}
export const WIDEST = 480; // the width of the game's text boxes; its longest dialogue line fills it exactly
export const linesOf = (look: Look) => (look === "short" || look === "story" ? 2 : look === "info" ? 7 : look === "menu" || look === "icon" ? 99 : 3);

type Style = { sx: number; sy: number; space: number; lineSpace: number };
const STYLE: Style = { sx: 0.9, sy: 1, space: 2, lineSpace: 0 };
type Letter = { font: any; code: number; x: number; base: number; size: number; color: string | null; at: number; order: number };
const SIZE = [0.75, 1, 1.5];
// A coloured word is multiplied by its own colour twice, so on screen it is deeper than in the table.
const DEEP = (TEXT_COLORS as any[]).map(([, hex]) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) ** 2 / 255)).join(" ")})`);
/** Letters of a page with their places in the game's own units, y down from the top of the text. */
export function layoutPage(page: any[], fonts: Fonts, st: Style = STYLE) {
  const letters: Letter[] = [], widths = [0], rise = fonts.text.baseline * st.sy; let color: string | null = null, size = 1, x = 0, base = rise, wait = 0, centre = false, order = 0;
  const put = (font: any, code: number) => {
    if (x) x += st.space; const picture = font !== fonts.text;
    letters.push({ font, code, x, base: base - (picture && ed.game.id === "smg2" ? 2 : 0), size, color: picture ? null : color, at: wait, order }); order++; x += glyphOf(font, code).advance * st.sx * size; widths[widths.length - 1] = x;
  };
  const write = (s: string) => { for (const c of s) if (c === "\n") { widths.push(0); x = 0; base += fonts.text.lineFeed * st.sy * size + st.lineSpace; } else put(fonts.text, c.codePointAt(0)!); };
  for (const p of page) {
    if (p.type === "text") write(p.text); else if (p.type === "icon") put(fonts.picture, 0x30 + p.value); else if (p.type === "color") color = p.value > 0 ? DEEP[p.value] || null : null;
    else if (p.type === "size") size = SIZE[p.value] ?? 1; else if (p.type === "pause") wait += p.frames; else if (p.type === "player") write("Mario"); else if (p.type === "number") write("0"); else if (p.type === "name") write("…"); else if (p.type === "centre") centre = true;
  }
  while (widths.length > 1 && !widths.at(-1)) widths.pop();
  const feed = fonts.text.lineFeed * st.sy + st.lineSpace;
  return { letters, centre, lines: widths.length, widths, width: Math.max(...widths), height: widths.length * feed - st.lineSpace, wait };
}
/** What a page is too much for: a plain sentence, or null when it fits. */
export function problemOf(l: { lines: number; width: number }, look: Look): string | null {
  const most = linesOf(look); if (l.lines > most) return `${l.lines} lines: this balloon holds ${most}. Put the rest on a new page.`;
  return look !== "menu" && look !== "icon" && look !== "story" && l.width > WIDEST + 1 ? "A line is wider than the balloon. Break it earlier." : null;
}

const SUFFIX = /(Us(En|Fr|Sp)|Eu(En|Fr|Ge|It|Sp)|JpJa|KrKo|CnSi|TwCh)$/;
// Frames until everything is written: 0.9 frames a letter, a little over 2 on signs. The rest is written at once.
const PACE: Partial<Record<Look, [number, number]>> = { event: [1, 0.9], short: [1, 0.9], sign: [0.4375, 0.9] };
const NO_LABEL = new Set(["Plate", "PicPlate", "IconText", "ShaIconA"]);
const ZOOM = 1.5, EDGE = 12;
function Page({ page, fonts, look, layout, button, playing, bare, onDone }: { bare?: boolean; page: any[]; fonts: Fonts; look: Look; layout: any; button: any; playing: boolean; onDone: () => void }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const scene = React.useMemo(() => {
    const first = layoutPage(page, fonts); if (!layout) return { l: first, box: { left: 0, right: Math.max(120, first.width), top: 0, bottom: -first.height }, anims: [], hidden: null as Set<string> | null, open: 0 };
    const anims: [string, number][] = [["wait", 0], ["beak", look === "event" ? 50 : 40]], hidden = new Set<string>(); let l = first;
    if (look === "short") { l = layoutPage(page, fonts, { ...STYLE, lineSpace: -2 }); anims.push([l.lines > 1 ? "twoline" : "oneline", l.width]); }
    if (look === "info") { anims.push(["line", l.height]); hidden.add("InfoWindowUp"); hidden.add("InfoWindowDown"); }
    if (look === "story") { anims.push(["windowsize", l.lines + 0.01]); for (const n of ["TextU", "TextC", "TextDDemo"]) hidden.add(n); }
    const box = layout.bounds(layout.pose(anims), hidden); box.left = Math.max(-304, box.left); box.right = Math.min(304, box.right);
    if (look !== "story") { box.left -= EDGE; box.right += EDGE; box.top += EDGE; box.bottom -= EDGE; } return { l, box, anims, hidden, open: look === "event" || look === "sign" ? 20 : 11 };
  }, [page, fonts, look, layout]);
  const { l, box } = scene, w = box.right - box.left, h = box.top - box.bottom, [speed, step] = PACE[look] || [0, 0], written = speed ? (1 + l.letters.length * step) / speed + l.wait : 0;
  const draw = React.useCallback((frame: number | null) => {
    const c = canvas.current; if (!c) return; const ctx = c.getContext("2d")!; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.imageSmoothingQuality = "high";
    const start = new DOMMatrix().scale(ZOOM, -ZOOM).translate(-box.left, -box.top), time = frame === null ? 1e9 : frame - scene.open;
    const letters = (m: DOMMatrix, left: number, top: number, st: Style, plain: string, shadow: boolean, alpha: number, text = l) => {
      ctx.save(); ctx.setTransform(DOMMatrix.fromMatrix(m).scale(1, -1));
      for (const g of text.letters) { const a = speed && frame !== null ? Math.max(0, Math.min(1, speed * (time - g.at) - g.order * step)) : 1; if (a <= 0) continue; ctx.globalAlpha = alpha * a; ctx.save(); ctx.translate(left + g.x, top + g.base); ctx.scale(st.sx * g.size, st.sy * g.size); drawGlyph(ctx, g.font, g.code, 0, -g.font.baseline, 1, shadow || g.font === fonts.text ? (shadow ? plain : g.color || plain) : null, shadow); ctx.restore(); }
      ctx.restore();
    };
    if (!layout) { letters(start, 0, 0, STYLE, "#f4f4f5", false, 1); return; }
    const anims = frame !== null && frame < scene.open ? [...scene.anims, ["appear", frame] as [string, number]] : scene.anims, pose = layout.pose(anims), language = ed.language!.slice(0, 4), names = new Set<string>(); layout.walk(pose, scene.hidden, (p: any) => { if (p.kind === "txt") names.add(p.name); });
    layout.draw(ctx, start, { pose, hidden: scene.hidden, text: (pane: any, v: any, m: DOMMatrix, alpha: number, mat: any) => {
      const root = pane.name.replace(SUFFIX, ""); if (pane.name !== (names.has(root + language) ? root + language : root)) return;
      const f = /Picture/i.test(layout.layout.fonts[pane.font]) ? fonts.picture : fonts.text, st = { sx: pane.fontSize[0] / f.width, sy: pane.fontSize[1] / f.height, space: pane.charSpace, lineSpace: pane.lineSpace }, text = layoutPage(page, fonts, st), [bw, bh] = v.size, [x, y] = corner(pane.origin, bw, bh);
      const across = pane.textOrigin % 3, down = Math.floor(pane.textOrigin / 3), left = x + (text.centre && !across ? (bw - text.width) / 2 : ((bw - text.width) * across) / 2), top = -y + ((bh - text.height) * down) / 2, c = mat?.white || [60, 60, 60, 255];
      letters(m, left, top, st, `rgb(${c.slice(0, 3).join(" ")})`, /^Sha/.test(pane.name), (alpha * c[3]) / 255, text);
    } });
    const at = button && (frame === null || time > written) && layout.place(look === "info" ? "AButtonPosC" : "AButtonPosition", pose);
    if (at) { const t = frame === null ? 0 : Math.max(0, time - written), grow = button.anims.get("appear").frames - 1; button.draw(ctx, DOMMatrix.fromMatrix(start).translate(at[0], at[1]), { pose: button.pose([["appear", frame === null ? grow : Math.min(grow, t)], ...(t > grow ? [["press", (t - grow) % 80]] : [])]), hidden: NO_LABEL }); }
  }, [scene, layout, button, fonts, page]);
  React.useEffect(() => {
    if (!playing) { draw(null); return; }
    let id = 0; const start = performance.now(), end = scene.open + written + 90; const tick = () => { const f = (performance.now() - start) * 0.06; draw(f); if (f > end) onDone(); else id = requestAnimationFrame(tick); }; tick(); return () => cancelAnimationFrame(id);
  }, [playing, draw]);
  return <canvas ref={canvas} width={Math.ceil(w * ZOOM)} height={Math.ceil(h * ZOOM)} style={{ width: w * 0.82, maxWidth: "100%" }} className={cn("block rounded-md", layout && !bare ? "bg-[#5d7591]" : "bg-transparent")} data-look={look} />;
}
/** Every page of a message, one under the other. Play opens the balloon and writes them letter by letter. */
export function Balloon({ text, kind, balloon, talk, className, plain, first }: { text: string; kind: string; balloon: number | null; talk?: number | null; className?: string; plain?: boolean; first?: boolean }) {
  const fonts = useFonts(), pages = React.useMemo(() => pagesOf(text, kind), [text, kind]), [at, setAt] = React.useState<number | null>(null), look = lookOf(kind, balloon, talk), fixed = balloon === (kind === "msbt" ? 2 : 3), pressed = (look === "event" && !fixed) || look === "sign" || look === "info";
  const parts = useJob(async () => ({ look, root: ed.game.root, layout: look === "menu" ? null : await openGameLayout(LAYOUTS[look]), button: pressed ? await openGameLayout("IconAButton") : null }), [look, pressed, ed.game.root]).value;
  React.useEffect(() => setAt(null), [text]);
  if (!fonts || !parts || parts.look !== look) return <div className="text-xs text-muted-foreground">…</div>;
  return (
    <div className={cn("flex flex-col items-center gap-2", className)} data-balloon>
      {(first ? pages.slice(0, 1) : pages).map((p, i) => { const bad = problemOf(layoutPage(p, fonts), look); return <React.Fragment key={i}>{(at === null || at === i) && <Page page={p} fonts={fonts} look={look} layout={parts.layout} button={parts.button} playing={at === i} bare={first} onDone={() => setAt(i + 1 < pages.length ? i + 1 : null)} />}{bad && at === null && <p className="m-0 text-[11px] text-amber-400">{bad}</p>}</React.Fragment>; })}
      {!plain && <button type="button" onClick={() => setAt(at === null ? 0 : null)} className="flex h-6 cursor-pointer items-center gap-1 rounded px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground">{at === null ? <Play className="size-3" /> : <Square className="size-3" />}{at === null ? "Play" : "Stop"}</button>}
    </div>
  );
}
/** One picture of the game's text, for menus. tint: its shades in another colour. */
export function TextIcon({ value, size = 24, tint }: { value: number; size?: number; tint?: string }) {
  const fonts = useFonts(), ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => { const c = ref.current; if (!c || !fonts) return; const ctx = c.getContext("2d", { willReadFrequently: !!tint })!, g = glyphOf(fonts.picture, 0x30 + value); ctx.clearRect(0, 0, c.width, c.height); drawGlyph(ctx, fonts.picture, 0x30 + value, (c.width - g.advance) / 2 - g.left, (c.height - fonts.picture.cellH) / 2, 1, null);
    if (tint) { const img = ctx.getImageData(0, 0, c.width, c.height), p = img.data, k = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255); for (let i = 0; i < p.length; i += 4) { const l = Math.min(255, Math.max(p[i], p[i + 1], p[i + 2]) * 1.2), white = Math.min(p[i], p[i + 1], p[i + 2]) / 255; for (let j = 0; j < 3; j++) p[i + j] = l * (k[j] + (1 - k[j]) * white * white); } ctx.putImageData(img, 0, 0); } }, [fonts, value, tint]);
  return <canvas ref={ref} width={44} height={40} style={{ width: size * 1.1, height: size }} />;
}
