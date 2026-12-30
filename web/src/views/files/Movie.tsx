// A movie of the story among the files: play it, and open it in the window where it is edited.
import * as React from "react";
import { Clapperboard, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { pictureAt, secondsOf, shapeOf, soundOf, type THP } from "@/app/movie";
import { showMovies } from "@/app/movie-place";
import { clock, player, usePlayer } from "@/app/player";
import { parseTHP } from "../../../js/formats/thp.js";

export function Movie({ path, file }: { path: string; file: any }) {
  const p = usePlayer(), data = file.data as Uint8Array, movie = React.useMemo<THP | null>(() => { try { return parseTHP(data); } catch { return null; } }, [data]), canvas = React.useRef<HTMLCanvasElement>(null), id = `movie:${path}`, mine = p.id === id, [still, setStill] = React.useState(0), busy = React.useRef(false), want = React.useRef(-1);
  const at = mine ? p.position : still, frame = movie ? Math.min(movie.frames.length - 1, Math.floor(at * movie.header.fps)) : 0;
  React.useEffect(() => { setStill(movie ? Math.min(5, secondsOf(movie) / 3) : 0); return () => { if (player.id === id) player.stop(); }; }, [movie]);
  // Frames are decoded one at a time; those that would come too late are left out.
  React.useEffect(() => { want.current = frame; if (!movie || busy.current) return; busy.current = true; void (async () => { try { for (let shown = -1; shown !== want.current;) { shown = want.current; const b = await pictureAt(movie, shown); canvas.current?.getContext("2d")!.drawImage(b, 0, 0); b.close(); } } catch (e) { console.warn("Movie", e); } finally { busy.current = false; } })(); }, [frame, movie]);
  if (!movie) return <p className="m-0 text-muted-foreground">This movie cannot be read.</p>;
  const open = () => { if (!mine) { const s = soundOf(movie) || [new Int16Array(Math.round(secondsOf(movie) * 32000))]; player.open(id, path.split("/").pop()!, s, movie.audio?.frequency || 32000, null); player.seek(still); } };
  return (
    <div className="flex flex-col gap-2" data-movie={movie.frames.length}>
      <canvas ref={canvas} width={movie.video.width} height={movie.video.height} className="w-full rounded border bg-black" style={{ aspectRatio: shapeOf(movie.video.height) }} />
      <div className="flex items-center gap-2"><Button size="icon" variant="secondary" className="size-8 shrink-0" aria-label={mine && p.playing ? "Pause" : "Play"} data-play-movie onClick={() => { open(); player.toggle(); }}>{mine && p.playing ? <Pause /> : <Play />}</Button><Slider value={[at]} min={0} max={secondsOf(movie)} step={0.05} onValueChange={([t]) => { if (mine) player.seek(t); else setStill(t); }} aria-label="Time" className="flex-1" /><span className="shrink-0 tabular-nums text-muted-foreground">{clock(at)} / {clock(secondsOf(movie))}</span></div>
      <Button size="sm" className="h-7 self-start text-xs" data-edit-movie onClick={() => { if (player.id === id) player.stop(); showMovies(path); }}><Clapperboard />Edit this movie</Button>
    </div>
  );
}
