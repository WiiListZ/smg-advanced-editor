// The beat and the chords of a track, on top of its audio: the ruler moves the beats, the edges of the blocks move
// the chords, and both can be heard with the music. Every change is a step of the editor that can be undone.
import * as React from "react";
import { AudioLines, Ear, Pause, Play, Redo2, RotateCcw, Save, SplitSquareHorizontal, Trash2, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogTitle } from "@/components/ui/dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Empty, Hint, Row, SectionTitle, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor } from "@/app/editor";
import { needMod, useMedia } from "@/app/media";
import { NumberField } from "@/app/number-field";
import { clock, player, usePlayer } from "@/app/player";
import { aboutAudio, audioOf, failed, findSong, songText } from "@/app/songs";
import { trackTitle } from "../../../js/core/music.js";
import { guideOver } from "../../../js/core/song-guide.js";
import * as S from "../../../js/core/songs.js";
import { chordName, LETTERS } from "../../../js/formats/chords.js";
import { ChordNotes, chordParts, ChordRows } from "./ChordPanel";

const RULER = 22, WAVE = 116, LANE = 40, LEAST = 14, MOST = 260, FINE = 200; // FINE: columns of the drawing in a second
const kept = { zoom: 52, beats: true, chords: false };
/** The highest and the lowest sample of each small piece, for the drawing. */
function shapeOf(pcm: Int16Array[], rate: number) { const x = pcm[0], step = rate / FINE, n = Math.ceil(x.length / step), out = new Float32Array(n * 2); for (let i = 0; i < n; i++) { let lo = 0, hi = 0; for (let k = Math.floor(i * step), e = Math.min(x.length, (i + 1) * step); k < e; k += 2) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } out[i * 2] = lo / 32768; out[i * 2 + 1] = hi / 32768; } return out; }

export function SongEditor({ id, close }: { id: string; close: () => void }) {
  useEditor(); const music = useMedia()?.music, p = usePlayer(), title = trackTitle(id), version = ed.game.history.version, h = ed.game.history, key = `song:${id}`, mine = p.id === key; useActivityNote(`Editing the beat of ${title}`);
  const job = useJob(async () => { await music.beside.load(); const a = await audioOf(id); return a && { ...a, shape: shapeOf(a.pcm, a.rate), about: aboutAudio(a) }; }, [id, music]), a = job.value;
  // Always what the files say, with the length of the audio as it is now.
  const song = React.useMemo(() => { if (!a) return null; const s = music.beside.read(id); return s && S.forAudio(s, a.about); }, [a, version]) as any, own = !!a && music.beside.isOwn(id), disc = !music?.isOwn(id);
  const [finding, setFinding] = React.useState<number | null>(null), find = async () => { if (finding !== null) return; setFinding(0); try { await findSong(id, setFinding); } catch (e) { failed(e); } setFinding(null); };
  const put = (next: any, label: string, merge: string | null = null) => { if (!needMod()) return; try { music.beside.write(id, next, label, merge); } catch (e) { failed(e); } };
  // A track without a song is listened to at once.
  const first = React.useRef(true); React.useEffect(() => { if (!a || !first.current) return; first.current = false; if (!song && music.beside.can(id)) void find(); }, [a]);
  const [chosen, setChosen] = React.useState(0), i = song ? Math.min(chosen, song.chords.length - 1) : 0, chord = song?.chords[i], [wide, setWide] = React.useState(false), alike = song ? song.chords.filter((c: any) => String(c.chord) === String(chord.chord)).length : 0;
  // ---- Hearing it, with the beats and the chords over the music
  const [sound, setSound] = React.useState({ beats: kept.beats, chords: kept.chords }); Object.assign(kept, sound);
  const open = () => { const at = mine ? p.position : here.current, was = mine && p.playing, pcm = song && (sound.beats || sound.chords) ? guideOver(a!.pcm, a!.rate, song, sound) : a!.pcm; player.open(key, title, pcm, a!.rate, a!.loop); player.seek(at); if (was) player.play(at); }, here = React.useRef(0), made = React.useRef<any>(null); if (mine) here.current = p.position;
  const listen = () => { if (!a) return; if (mine && made.current === song) { player.toggle(); return; } if (mine && p.playing) { player.pause(); return; } open(); made.current = song; player.play(here.current); };
  React.useEffect(() => { if (!mine || !a) return; const t = setTimeout(() => { open(); made.current = song; }, 220); return () => clearTimeout(t); }, [song, sound.beats, sound.chords]);
  React.useEffect(() => () => { if (player.id === key) player.stop(); }, []);
  const position = mine ? p.position : here.current, seek = (t: number) => { here.current = Math.max(0, Math.min(length, t)); if (mine) player.seek(here.current); else redraw(); }, [, redraw] = React.useReducer((n: number) => n + 1, 0);
  // ---- The drawing: only the part in view, as long pieces would be far too wide
  const box = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null), [zoom, setZoom] = React.useState(kept.zoom), [left, setLeft] = React.useState(0), [width, setWidth] = React.useState(800), length = a?.about.length || 1; kept.zoom = zoom;
  React.useEffect(() => { const b = box.current; if (!b) return; const o = new ResizeObserver(() => setWidth(b.clientWidth)); o.observe(b); setWidth(b.clientWidth); return () => o.disconnect(); }, [!!a]);
  const beats = React.useMemo(() => (song ? S.beatsOf(song) : []) as number[], [song]);
  React.useEffect(() => {
    const c = canvas.current; if (!c || !a) return; const k = devicePixelRatio, H = RULER + WAVE; c.width = Math.round(width * k); c.height = Math.round(H * k); const g = c.getContext("2d")!; g.scale(k, k); const from = left / zoom, until = (left + width) / zoom, X = (t: number) => t * zoom - left;
    if (a.about.loop) { g.fillStyle = "rgb(56 189 248 / 8%)"; g.fillRect(X(a.about.loop[0]), RULER, (a.about.loop[1] - a.about.loop[0]) * zoom, WAVE); }
    g.fillStyle = "#4b5563"; for (let x = 0; x < width; x++) { const s = Math.floor((from + x / zoom) * FINE), e = Math.max(s + 1, Math.floor((from + (x + 1) / zoom) * FINE)); let lo = 0, hi = 0; for (let j = s; j < e && j * 2 + 1 < a.shape.length; j++) { lo = Math.min(lo, a.shape[j * 2]); hi = Math.max(hi, a.shape[j * 2 + 1]); } const mid = RULER + WAVE / 2; g.fillRect(x, mid - hi * WAVE / 2, 1, Math.max(1, (hi - lo) * WAVE / 2)); }
    if (song) { const close = 60 / song.bpm * zoom; g.font = "10px system-ui, sans-serif"; g.textBaseline = "middle"; beats.forEach((t, n) => { if (t < from - 1 || t > until) return; const bar = ((n - song.down) % 4 + 4) % 4 === 0, x = Math.round(X(t)); if (!bar && close < 7) return; g.fillStyle = bar ? "rgb(251 191 36 / 75%)" : "rgb(251 191 36 / 26%)"; g.fillRect(x, bar ? 4 : RULER - 6, 1, WAVE + RULER - (bar ? 4 : RULER - 6)); if (bar && close * 4 > 26) { g.fillStyle = "#9ca3af"; g.fillText(String(Math.floor((n - song.down) / 4) + 1), x + 4, 10); } }); }
  }, [a, song, zoom, left, width]);
  // The view follows what is heard.
  React.useEffect(() => { const b = box.current; if (!b || !mine || !p.playing) return; const x = position * zoom; if (x > b.scrollLeft + b.clientWidth - 40 || x < b.scrollLeft) b.scrollLeft = Math.max(0, x - 60); }, [Math.floor(position * 8), p.playing]);
  const zoomTo = (z: number, at = width / 2) => { const b = box.current, t = (left + at) / zoom, next = Math.max(LEAST, Math.min(MOST, z)); setZoom(next); requestAnimationFrame(() => { if (b) b.scrollLeft = Math.max(0, t * next - at); }); };
  React.useEffect(() => { const b = box.current; if (!b) return; const f = (e: WheelEvent) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoomTo(zoom * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX - b.getBoundingClientRect().left); else b.scrollLeft += e.deltaY || e.deltaX; }; b.addEventListener("wheel", f, { passive: false }); return () => b.removeEventListener("wheel", f); });
  const timeOf = (e: React.PointerEvent | PointerEvent) => (e.clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft) / zoom;
  /** Follows the pointer until it is let go. */
  const follow = (e: React.PointerEvent, move: (t: number) => void) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); const go = (x: PointerEvent) => move(timeOf(x)), end = () => { el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); }; el.addEventListener("pointermove", go); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end); };
  const drags = React.useRef(0), choose = (t: number) => { if (song) setChosen(S.chordIndexAt(song, S.beatAt(song, t))); };
  const grid = (e: React.PointerEvent) => { if (!song || !needMod()) return; const from = timeOf(e), was = song, n = ++drags.current; follow(e, (t) => put(S.moved(was, t - from), "Move the beats", `grid${n}`)); };
  const edge = (e: React.PointerEvent, k: number) => { e.stopPropagation(); if (!needMod()) return; const was = song, n = ++drags.current; setChosen(k); follow(e, (t) => put(S.beginAt(was, k, S.beatAt(was, t)), "Move a chord", `edge${n}`)); };
  const split = () => { if (!song) return; const at = Math.max(0, Math.round(S.beatAt(song, position) * 2) / 2), next = S.splitAt(song, at); if (next.chords.length === song.chords.length) return; put(next, "New chord"); setChosen(S.chordIndexAt(next, at)); }, join = () => { if (!song || song.chords.length < 2) return; put(S.withoutChord(song, i), "Delete a chord"); setChosen(Math.max(0, i - 1)); };
  const go = (by: number) => { if (!song) return; const k = Math.max(0, Math.min(song.chords.length - 1, i + by)), t = k ? S.timeAt(song, song.chords[k].at) : 0; setChosen(k); seek(t); const b = box.current!; if (t * zoom < b.scrollLeft || t * zoom > b.scrollLeft + b.clientWidth - 60) b.scrollLeft = Math.max(0, t * zoom - 80); };
  React.useEffect(() => {
    const f = (e: KeyboardEvent) => { const el = e.target as HTMLElement; if (el.closest?.("[role=listbox]")) return; const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName), k = e.key.toLowerCase(); let done = true; if ((e.ctrlKey || e.metaKey) && !typing && (k === "z" || k === "y")) { if (k === "y" || e.shiftKey) ed.redo(); else ed.undo(); } else if (typing || e.ctrlKey || e.metaKey || e.altKey) return; else if (k === " " && el.tagName !== "BUTTON") listen(); else if (k === "s") split(); else if (k === "delete" || k === "backspace") join(); else if (k === "arrowleft") go(-1); else if (k === "arrowright") go(1); else done = false; if (done) { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener("keydown", f, true); return () => window.removeEventListener("keydown", f, true);
  });
  const parts = chord && chordParts(chord.chord, (made) => put(S.withChord(song, i, made, wide && alike > 1), "Chord of the music")), here0 = left / zoom - 2, here1 = (left + width) / zoom + 2, big = (n: number) => Math.round(n * 100) / 100;
  const tool = (Icon: any, label: string, text: string | undefined, shortcut: string | undefined, run: () => void, off = false) => <Hint title={label} text={text} shortcut={shortcut}><Button size="icon-sm" variant="ghost" aria-label={label} disabled={off} onClick={run}><Icon /></Button></Hint>;
  return (
    <div className="flex h-full min-h-0 flex-col" data-song-editor={id} data-ready={a && finding === null ? "" : undefined}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <DialogTitle className="truncate text-[13px]">Beat and chords of {title}</DialogTitle><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{finding !== null ? "Listening to the music…" : song ? songText(song) : ""}</span>
        {tool(Undo2, "Undo", undefined, "Ctrl+Z", () => ed.undo(), !h.undoStack.length)}{tool(Redo2, "Redo", undefined, "Ctrl+Y", () => ed.redo(), !h.redoStack.length)}
        <Button size="sm" variant="secondary" disabled={!ed.game.dirty} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-song onClick={() => close()}><X /></Button>
      </div>
      {!a ? <p className="m-0 py-16 text-center text-xs text-muted-foreground">{job.error || (job.busy ? "Reading the audio…" : "This track has no audio file.")}</p> : <>
        <div className="flex h-11 shrink-0 items-center gap-1.5 border-b px-3">
          <Button size="sm" variant="secondary" data-play-song onClick={listen}>{mine && p.playing ? <Pause /> : <Play />}{mine && p.playing ? "Pause" : "Listen"}</Button><span className="w-24 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{clock(position)} / {clock(length)}</span>
          {(["beats", "chords"] as const).map((k) => <label key={k} className="mr-2 flex cursor-pointer items-center gap-1.5 text-xs"><Checkbox checked={sound[k]} onCheckedChange={(x) => setSound({ ...sound, [k]: x === true })} aria-label={k === "beats" ? "Hear the beats" : "Hear the chords"} />{k === "beats" ? "Beats" : "Chords"}</label>)}
          <span className="flex-1" />
          <Hint title="Find again" text="Listens to the music and writes its beat and its chords anew."><Button size="sm" variant="ghost" data-find-song disabled={finding !== null} onClick={() => void find()}><Ear />{song ? "Find again" : "Find them"}</Button></Hint>
          <Button size="sm" variant="ghost" data-remove-song disabled={!own} onClick={() => { try { music.beside.remove(id, disc ? "Original beat and chords" : undefined); setChosen(0); } catch (e) { failed(e); } }}>{disc ? <RotateCcw /> : <Trash2 />}{disc ? "Original" : "Delete"}</Button>
          {tool(ZoomOut, "Further away", undefined, "Ctrl+Wheel", () => zoomTo(zoom / 1.5), zoom <= LEAST)}{tool(ZoomIn, "Closer", undefined, "Ctrl+Wheel", () => zoomTo(zoom * 1.5), zoom >= MOST)}
        </div>
        <div ref={box} className="relative shrink-0 select-none overflow-x-auto overflow-y-hidden border-b bg-black/20" onScroll={(e) => setLeft(e.currentTarget.scrollLeft)} data-song-view>
          <div className="relative" style={{ width: Math.max(width, length * zoom), height: RULER + WAVE + LANE }}>
            <canvas ref={canvas} className="pointer-events-none absolute top-0" style={{ left, width, height: RULER + WAVE }} />
            {song && <Hint title="The beats" text="Drag to move all of them; the chords go with them." hoverable={false}><div className="absolute inset-x-0 top-0 cursor-ew-resize" style={{ height: RULER }} data-song-ruler onPointerDown={grid} /></Hint>}
            <div className="absolute inset-x-0 cursor-text" style={{ top: RULER, height: WAVE }} data-song-wave onPointerDown={(e) => { const t = timeOf(e); seek(t); choose(t); follow(e, seek); }} />
            {song?.chords.map((c: any, k: number) => { const t = k ? S.timeAt(song, c.at) : 0, until = song.chords[k + 1] ? S.timeAt(song, song.chords[k + 1].at) : length; if (until < here0 || t > here1) return null; const name = chordName(c.chord), w = (until - t) * zoom; return (
              <button key={k} type="button" data-song-chord={k} aria-pressed={k === i} title={name} onClick={() => { setChosen(k); seek(t); }} className={cn("absolute cursor-pointer overflow-hidden rounded border border-rose-300/25 bg-rose-400/10 px-1.5 text-left text-[11px] hover:bg-rose-400/20", k === i && "border-rose-300/80 bg-rose-400/30")} style={{ left: t * zoom + 1, width: Math.max(3, w - 2), top: RULER + WAVE + 5, height: LANE - 10 }}>
                {k > 0 && <span className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize hover:bg-rose-300/60" data-song-edge={k} onPointerDown={(e) => edge(e, k)} onClick={(e) => e.stopPropagation()} />}{w > 20 && <span className="pointer-events-none whitespace-nowrap">{name}</span>}
              </button>); })}
            <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: position * zoom }} />
          </div>
        </div>
        {!song ? <div className="flex-1">{finding !== null ? <p className="m-0 py-14 text-center text-xs text-muted-foreground">Listening to the music… {Math.round(finding * 100)}%</p> : <Empty icon={AudioLines} title="Nothing for the effects to follow" text="Musical effects, like the notes of a Launch Star, play an ordinary sound over this track. Find its beat and its chords, or write them by hand."><Button size="sm" variant="secondary" onClick={() => put(S.plainSongOf(a.about), "New beat and chords")}>Write them by hand</Button></Empty>}</div> : (
          <div className="grid min-h-0 flex-1 gap-x-10 gap-y-5 overflow-y-auto p-4 lg:grid-cols-2">
            <div><SectionTitle>Beat</SectionTitle>
              <Row label="Beats a minute" text={song.steady ? undefined : "This music does not keep an even time. A number typed here makes all beats equally long."}><div className="flex gap-1.5"><NumberField value={big(song.bpm)} min={30} max={360} step={0.1} onValue={(v) => put(S.withTempo(song, v), "Tempo of the music", "tempo")} aria-label="Beats a minute" /><Hint title="Half as many beats" text="The chords stay where they are."><Button size="sm" variant="outline" className="h-8 px-2" data-song-half disabled={song.bpm < 60} onClick={() => put(S.halved(song), "Half as many beats")}>÷2</Button></Hint><Hint title="Twice as many beats" text="The chords stay where they are."><Button size="sm" variant="outline" className="h-8 px-2" data-song-double disabled={song.bpm > 180} onClick={() => put(S.doubled(song), "Twice as many beats")}>×2</Button></Hint></div></Row>
              <Row label="First beat (seconds)" text="Or drag the strip with the numbers above the music."><NumberField value={big(song.steady ? song.first : song.beats[0])} min={0} max={length} step={0.01} onValue={(v) => put(S.moved(song, v - (song.steady ? song.first : song.beats[0])), "Move the beats", "first")} aria-label="First beat" /></Row>
              <Row label="A bar begins at beat" text="Only for the numbers above the music: the game does not count bars."><SelectBox value={song.down} onChange={(e) => put(S.withDown(song, +e.target.value), "Bars of the music")} className="w-16" aria-label="First beat of a bar">{[1, 2, 3, 4].map((n) => <option key={n} value={n - 1}>{n}</option>)}</SelectBox></Row>
              <Row label="Fast notes in a beat" text="The speed of most effects. In the tracks of the game: more of them the slower the music is."><SelectBox value={song.fast} onChange={(e) => put(S.withFast(song, +e.target.value), "Fast notes in a beat")} className="w-16" aria-label="Fast notes in a beat">{[...new Set([3, 4, 6, 8, 12, song.fast])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n}</option>)}</SelectBox></Row>
              <Row label="Key" text="Where the notes between those of the chords come from."><div className="flex gap-1.5"><SelectBox value={song.key.root} onChange={(e) => put(S.withKey(song, { ...song.key, root: +e.target.value }), "Key of the music")} className="w-16 shrink-0" aria-label="Key">{LETTERS.map((l, n) => <option key={l} value={n}>{l}</option>)}</SelectBox><SelectBox value={song.key.minor ? 1 : 0} onChange={(e) => put(S.withKey(song, { ...song.key, minor: e.target.value === "1" }), "Key of the music")} className="min-w-0 flex-1" aria-label="Major or minor"><option value={0}>major</option><option value={1}>minor</option></SelectBox></div></Row>
            </div>
            <div><SectionTitle action={<span className="flex gap-1"><Hint title="Split" text="From the white line on the chord is one of its own." shortcut="S"><Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-song-split onClick={split}><SplitSquareHorizontal />Split here</Button></Hint><Hint title="Delete" text="The chord before it goes on in its place." shortcut="Del"><Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-song-join disabled={song.chords.length < 2} onClick={join}><Trash2 />Delete</Button></Hint></span>}>Chord at {clock(i ? S.timeAt(song, chord.at) : 0)}</SectionTitle>
              <ChordRows c={parts} />
              <Row label="Change it"><SelectBox value={wide && alike > 1 ? 1 : 0} onChange={(e) => setWide(e.target.value === "1")} disabled={alike < 2} className="w-full" aria-label="Where to change it"><option value={0}>Only here</option><option value={1}>{`Wherever this music has ${chordName(chord.chord)} (${alike} times)`}</option></SelectBox></Row>
              <div className="mt-2"><ChordNotes c={parts} /></div>
            </div>
          </div>)}
        <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground"><span>Space: listen</span><span>Left and right arrow: the chord before or after</span><span>S: split</span><span>Del: delete a chord</span><span>Ctrl + wheel: zoom</span></div>
      </>}
    </div>
  );
}
