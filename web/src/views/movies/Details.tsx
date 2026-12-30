// Beside the picture: what the chosen clip, words, sound or subtitle can do, or the movie itself when nothing is chosen.
import * as React from "react";
import { Copy, Languages, Scissors, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Slider } from "@/components/ui/slider";
import { Row, SectionTitle, sizeText } from "@/app/common";
import { NumberField } from "@/app/number-field";
import { PickText } from "@/app/pick-text";
import { CINEMA, WHOLE, alike, shapeOf } from "@/app/movie";
import { useMovies } from "@/app/movie-edit";
import { clock } from "@/app/player";

const tidy = (n: number) => Math.round(n * 100) / 100, percent = (v: number) => `${Math.round(v * 100)}%`;
export const COLORS = ["#ffffff", "#ffe680", "#9fd8ff", "#a9f0a0", "#ff9d9d", "#000000"];

/** Seconds on the screen, frames in the cut. */
function Seconds({ label, text, frames, fps, min = 0, max, onFrames }: { label: string; text?: string; frames: number; fps: number; min?: number; max?: number; onFrames: (f: number) => void }) {
  return <Row label={label} text={text}><NumberField value={tidy(frames / fps)} min={min} max={max === undefined ? undefined : tidy(max / fps)} step={0.1} onValue={(v) => onFrames(Math.round(v * fps))} aria-label={label} className="w-24" /></Row>;
}
function Loud({ value, onValue }: { value: number; onValue: (v: number) => void }) {
  return <Row label="Volume"><div className="flex w-full items-center gap-2"><Slider value={[value]} min={0} max={2} step={0.05} onValueChange={([v]) => onValue(v)} aria-label="Volume" className="flex-1" /><span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{percent(value)}</span></div></Row>;
}
function Actions({ cut, copy = true }: { cut?: boolean; copy?: boolean }) {
  const m = useMovies(); return <div className="mt-3 flex flex-wrap gap-1.5">{cut && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => m.split()}><Scissors />Cut at the line</Button>}{copy && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => m.duplicate()}><Copy />Duplicate</Button>}<Button size="sm" variant="secondary" className="h-7 text-xs" data-movie-remove onClick={() => m.removeSelected()}><Trash2 />Remove</Button></div>;
}

export function Details({ leave }: { leave: () => Promise<boolean> }) {
  const m = useMovies(), fps = m.fps, kind = m.selected?.kind, x = m.item(), set = (values: any, merge = "") => m.change(x.id, values, merge);
  if (!m.isOpen) return null;
  if (!x) return (
    <div className="p-3" data-movie-details="movie"><SectionTitle>The movie</SectionTitle>
      {m.own ? <Row label="Name" text="Only the editor shows it."><Input value={m.title} onChange={(e) => m.rename(e.target.value)} className="h-8 text-xs" aria-label="Name of the movie" data-movie-name /></Row> : <Row label="Name"><span className="text-xs">{m.title}</span></Row>}
      <Row label="Length"><span className="text-xs tabular-nums">{m.length ? `${clock(m.seconds)} (${m.length.toLocaleString("en")} pictures)` : "Empty"}</span></Row>
      {m.own && <Row label="On the screen" text="A 4:3 television cuts the sides of both."><SelectBox value={m.cut.height} onChange={(e) => m.setHeight(+e.target.value)} className="w-full" aria-label="On the screen"><option value={WHOLE}>The whole screen</option><option value={CINEMA}>Black bars above and below</option></SelectBox></Row>}
      <Row label="Pictures a second" text={m.isNew ? "Half as many make a file half as big." : undefined}>{m.isNew && !m.length ? <SelectBox value={m.fps > 40 ? "60" : "30"} onChange={(e) => m.setSpeed(e.target.value === "60")} className="w-full" aria-label="Pictures a second"><option value="60">60, like the movies of the game</option><option value="30">30</option></SelectBox> : <span className="text-xs">{Math.round(m.fps)}</span>}</Row>
      {m.length > 0 && <Row label="Size of the file" text="On the disc."><span className="text-xs tabular-nums">{m.dirty || !m.size ? `up to ${sizeText(m.length * 34000)}` : sizeText(m.size)}</span></Row>}
      <div className="mt-3 flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
        {m.game && <p className="m-0">The subtitles and the shakes of the controller stay with the picture they belong to when you cut or move it.</p>}
        {m.luigi && <p className="m-0">Subtitles and shakes of the controller are taken from the movie with Mario. Keep both movies equally long.</p>}
        {m.own && <p className="m-0">A galaxy plays it with a Movie Starter: <b className="font-medium text-foreground">Put it in a galaxy…</b> places one.</p>}
        <p className="m-0">Pictures you do not change are copied as they are and lose nothing.</p>
      </div>
    </div>);
  const s = kind === "clip" || kind === "sound" ? m.sources.get(x.source) : null, wide = s && s.kind !== "color" && s.kind !== "sound" && !alike(s.width / s.height, shapeOf(m.cut.height)), still = !!s && !Number.isFinite(s.frames);
  return (
    <div className="p-3" data-movie-details={kind}>
      {kind === "clip" && s && <><SectionTitle>{s.name}</SectionTitle>
        <p className="m-0 mb-1 text-[11.5px] text-muted-foreground">{s.kind === "movie" ? "A movie of the game" : s.kind === "video" ? `Video, ${s.width} × ${s.height}` : s.kind === "picture" ? `Picture, ${s.width} × ${s.height}` : "Nothing but black"}{still ? "" : `, ${clock(s.frames / fps)} long`}</p>
        {!still && <Seconds label="Begins at" text="Seconds from its beginning. What is before is left out." frames={x.from} fps={fps} max={x.from + x.frames - 1} onFrames={(f) => m.trim(x.id, "start", f - x.from, "from")} />}
        <Seconds label="Lasts" text="Seconds" frames={x.frames} fps={fps} min={0.02} max={still ? undefined : s.frames - x.from} onFrames={(f) => m.trim(x.id, "end", f - x.frames, "length")} />
        {wide && <Row label="Shape" text="It is not as wide as the movie."><SelectBox value={x.fit} onChange={(e) => set({ fit: e.target.value })} className="w-full" aria-label="Shape"><option value="bars">All of it, with black bars</option><option value="fill">Fill the screen, cut the edges</option><option value="stretch">Stretch it</option></SelectBox></Row>}
        {(s.kind === "movie" || s.kind === "video") && <Loud value={x.volume} onValue={(volume) => set({ volume }, "volume")} />}
        {s.kind !== "color" && <><Seconds label="Fade in" text="Seconds from black" frames={x.fadeIn} fps={fps} max={x.frames - x.fadeOut} onFrames={(fadeIn) => set({ fadeIn }, "in")} /><Seconds label="Fade out" text="Seconds to black" frames={x.fadeOut} fps={fps} max={x.frames - x.fadeIn} onFrames={(fadeOut) => set({ fadeOut }, "out")} /></>}
        <Actions cut /></>}
      {kind === "text" && <><SectionTitle>Words in the picture</SectionTitle>
        <textarea value={x.text} onChange={(e) => set({ text: e.target.value }, "text")} rows={3} aria-label="Words" data-movie-words className="mb-1 w-full resize-y rounded-md border bg-transparent px-2 py-1.5 text-xs outline-none focus:border-ring" />
        <Row label="Size"><SelectBox value={x.size} onChange={(e) => set({ size: e.target.value })} className="w-full" aria-label="Size"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></SelectBox></Row>
        <Row label="Place"><SelectBox value={x.place} onChange={(e) => set({ place: e.target.value })} className="w-full" aria-label="Place"><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option></SelectBox></Row>
        <Row label="Colour"><div className="flex items-center gap-1.5">{COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={x.color === c} onClick={() => set({ color: c })} className="size-5 cursor-pointer rounded border border-white/25 aria-pressed:ring-2 aria-pressed:ring-ring" style={{ background: c }} />)}<input type="color" value={x.color} onChange={(e) => set({ color: e.target.value }, "color")} aria-label="Another colour" className="h-6 w-8 cursor-pointer rounded border bg-transparent p-0" /></div></Row>
        <Seconds label="Appears at" text="Seconds" frames={x.at} fps={fps} max={Math.max(0, m.length - 1)} onFrames={(at) => set({ at }, "at")} /><Seconds label="Stays for" text="Seconds" frames={x.frames} fps={fps} min={0.05} onFrames={(frames) => set({ frames }, "length")} />
        <Actions /></>}
      {kind === "sound" && s && <><SectionTitle>{s.name}</SectionTitle>
        <p className="m-0 mb-1 text-[11.5px] text-muted-foreground">Sound, {clock(s.frames / fps)} long</p>
        <Loud value={x.volume} onValue={(volume) => set({ volume }, "volume")} />
        <Seconds label="Starts at" text="Seconds of the movie" frames={x.at} fps={fps} max={Math.max(0, m.length - 1)} onFrames={(at) => set({ at }, "at")} />
        <Seconds label="Begins from" text="Seconds of the sound that are left out" frames={x.from} fps={fps} max={s.frames - 3} onFrames={(from) => set({ from, frames: Math.min(x.frames, s.frames - from) }, "from")} />
        <Seconds label="Lasts" text="Seconds" frames={x.frames} fps={fps} min={0.05} max={s.frames - x.from} onFrames={(frames) => set({ frames }, "length")} />
        <Seconds label="Fade in" text="Seconds" frames={x.fadeIn} fps={fps} max={x.frames - x.fadeOut} onFrames={(fadeIn) => set({ fadeIn }, "in")} /><Seconds label="Fade out" text="Seconds" frames={x.fadeOut} fps={fps} max={x.frames - x.fadeIn} onFrames={(fadeOut) => set({ fadeOut }, "out")} />
        <Actions /></>}
      {kind === "subtitle" && <><SectionTitle>Subtitle of the game</SectionTitle>
        <p className="m-0 mb-2 whitespace-pre-line rounded border p-2 text-xs leading-relaxed">{m.words.get(x.message)?.text || x.message}</p>
        <Row label="Message" text="One of the texts the game has for its story."><PickText value={x.message} options={() => [...m.words].map(([value, w]) => ({ value, title: w.text, note: value }))} title={m.words.get(x.message)?.text} onValue={(message) => message && set({ message })} name="Message" none={null} free={false} /></Row>
        <Seconds label="Appears at" text="Seconds" frames={x.at} fps={fps} max={Math.max(0, m.length - 1)} onFrames={(at) => set({ at }, "at")} /><Seconds label="Stays for" text="Seconds" frames={x.frames} fps={fps} min={0.05} onFrames={(frames) => set({ frames }, "length")} />
        {m.words.has(x.message) && <Button size="sm" variant="secondary" className="mt-3 h-7 text-xs" onClick={async () => { const w = m.words.get(x.message)!; if (await leave()) m.openWords(w.doc, x.message); }}><Languages />Change its text in every language</Button>}
        <Actions copy={false} /></>}
    </div>);
}
