// Listening to a piece of audio and saying which part of it repeats: the same for the music, the recordings of
// the sounds and a new audio file.
import * as React from "react";
import { Layers, Pause, Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { ed } from "@/app/editor";
import { Hint, Row } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { NumberField } from "@/app/number-field";
import { clock, player, usePlayer } from "@/app/player";
import { Wave } from "./Wave";

export type Loop = [number, number] | null;
interface Audio { id: string; title: string; pcm: Int16Array[]; rate: number; loop: Loop }
/** The shortest part that can repeat, in samples. */
export const LEAST = { music: (rate: number) => Math.round(rate / 20), sound: () => 32 };
/** Opens a piece in the player, unless it is there already. */
export const useAudio = ({ id, title, pcm, rate, loop }: Audio) => { const p = usePlayer(), mine = p.id === id, open = () => { if (player.id !== id) player.open(id, title, pcm, rate, loop); }; return { p, mine, open, toggle: () => { if (mine) player.toggle(); else { open(); player.play(); } }, at: mine ? p.position : 0 }; };
export function PlayButton({ audio, disabled, listen = "Play", ...rest }: { audio: Audio | null; disabled?: boolean; listen?: string } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const { p, mine, toggle } = useAudio(audio || { id: "", title: "", pcm: [], rate: 1, loop: null }), on = !!audio && mine && p.playing;
  return <Button size="sm" variant="secondary" disabled={disabled || !audio} title={`${on ? "Pause" : listen} (Space)`} onClick={toggle} {...rest}>{on ? <Pause /> : <Play />}{on ? "Pause" : listen}</Button>;
}
/** Whether a dialog is open over an element: the keys are not for it then. */
const covered = (el: Element | null) => dialogs.stack.some((d) => !d.closing) && ![...document.querySelectorAll("[role=dialog]")].at(-1)?.contains(el);
/** Makes the part that repeats begin or end where the player is. */
export function LoopButtons({ audio, least, onLoop }: { audio: Audio; least: number; onLoop: (l: Loop, done?: boolean) => void }) {
  const { at, mine } = useAudio(audio), { pcm, rate, loop } = audio, length = pcm[0].length, here = Math.max(0, Math.min(length, Math.round(at * rate)));
  const from = () => onLoop([here, loop && loop[1] >= here + least ? loop[1] : length], true), to = () => onLoop([loop && loop[0] <= here - least ? loop[0] : 0, here], true), can = [here <= length - least, mine && here >= least], run = React.useRef<any>({}), box = React.useRef<HTMLSpanElement>(null); run.current = { from, to, can, mine };
  React.useEffect(() => { const key = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if ((k !== "i" && k !== "o") || e.ctrlKey || e.metaKey || e.altKey || covered(box.current) || (e.target as HTMLElement).closest("input,textarea,[role=combobox],[role=menu],[role=listbox]")) return; const r = run.current, i = k === "i" ? 0 : 1; if (r.mine && r.can[i]) { e.preventDefault(); (i ? r.to : r.from)(); } }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, []);
  return <span ref={box} className="contents"><Hint title="Repeat from here" text="The part that repeats begins where the white line is. Click the wave, or stop where you want it." shortcut="I"><Button size="sm" variant="outline" data-loop-from disabled={!can[0]} onClick={from}>Repeat from here</Button></Hint><Hint title="Repeat to here" text="The part that repeats ends where the white line is, and goes back to its beginning." shortcut="O"><Button size="sm" variant="outline" data-loop-to disabled={!can[1]} onClick={to}>Repeat to here</Button></Hint></span>;
}
export function Transport({ id, title, pcm, rate, loop, onLoop, least = LEAST.music(rate), height = 128, play = true, volume = true }: Audio & { /** done: the pointer let go, or a button was pressed. */ onLoop?: (l: Loop, done?: boolean) => void; least?: number; height?: number; /** With a Play button of its own. */ play?: boolean; volume?: boolean }) {
  const audio = { id, title, pcm, rate, loop }, { p, mine, open, at } = useAudio(audio), fine = pcm[0].length / rate < 10;
  React.useEffect(() => { if (player.id === id && JSON.stringify(player.loop) !== JSON.stringify(loop)) player.setLoop(loop); }, [loop?.[0], loop?.[1]]);
  const shown = mine && p.layers > 1 ? pcm.slice(p.layer * 2, p.layer * 2 + 2) : pcm, layers = Math.floor(pcm.length / 2);
  return (
    <div className="flex flex-col gap-3">
      <Wave pcm={shown} rate={rate} loop={loop} onLoop={onLoop} least={least} position={at} height={height} onSeek={(t) => { open(); player.seek(t); }} />
      {/* After a click on one of the other buttons the space bar is still Play, not that button again. */}
      <div className="flex flex-wrap items-center gap-2" onClick={(e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button:not([data-play])"); if (e.detail && b) b.blur(); }}>
        {play && <PlayButton audio={audio} data-play />}
        <Button size="icon" variant="ghost" className="size-8" aria-label="Stop" title="Stop" disabled={!mine} onClick={() => player.stop()}><Square /></Button>
        <span className="mr-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground" data-position>{clock(at, fine ? 3 : 2)} / {clock(pcm[0].length / rate, fine ? 3 : 2)}</span>
        {onLoop && <LoopButtons audio={audio} least={least} onLoop={onLoop} />}
        {loop && loop[1] / rate > 4 && <Hint title="Hear the join" text="Plays the last three seconds before it goes back, to check that the repeat is smooth."><Button size="sm" variant="outline" onClick={() => { open(); player.play(Math.max(0, loop[1] / rate - 3)); }}>Hear the join</Button></Hint>}
        {layers > 1 && <Hint wrap title="Layers" text={`This track is made of several recordings that play together. The game turns them up and down${ed.game.id === "smg2" ? ", for instance when Mario rides Yoshi" : " while Mario plays"}.`}><span className="flex items-center gap-1.5 text-xs"><Layers className="size-3.5 text-muted-foreground" />{Array.from({ length: layers }, (_, i) => <Button key={i} size="sm" variant={(mine ? p.layer : 0) === i ? "secondary" : "ghost"} className="h-7 px-2 text-xs" onClick={() => { open(); player.setLayer(i); }}>Layer {i + 1}</Button>)}</span></Hint>}
        {volume && <span className="ml-auto flex w-32 items-center gap-2" title="Volume of the editor"><Volume2 className="size-3.5 shrink-0 text-muted-foreground" /><Slider value={[p.volume]} min={0} max={1} step={0.01} onValueChange={([v]) => player.setVolume(v)} aria-label="Volume of the editor" /></span>}
      </div>
    </div>
  );
}
export function RepeatRows({ loop, length, rate, onLoop, least = LEAST.music(rate), first, text = "When it reaches the end of the blue part it goes back to its start. Drag the edges of the blue part, or type the seconds. What comes after it is left out when you save." }: { loop: Loop; length: number; rate: number; onLoop: (l: Loop, done?: boolean) => void; least?: number; /** What repeats when it is turned on. */ first?: Loop; text?: string }) {
  const step = least / rate < 0.02 ? 0.001 : 0.01, gap = Math.max(step, least / rate), set = (l: [number, number]) => onLoop([Math.max(0, l[0]), Math.min(length, l[1])], true);
  return <>
    <Row label="Repeats" text={text}><Checkbox checked={!!loop} onCheckedChange={(x) => onLoop(x === true ? first || [0, length] : null, true)} aria-label="Repeats" /></Row>
    {loop && <><Row label="Repeat from (seconds)"><NumberField value={loop[0] / rate} min={0} max={Math.max(0, loop[1] / rate - gap)} step={step} onValue={(s) => set([Math.round(s * rate), loop[1]])} aria-label="Repeat from" /></Row><Row label="Repeat to (seconds)"><NumberField value={loop[1] / rate} min={loop[0] / rate + gap} max={length / rate} step={step} onValue={(s) => set([loop[0], Math.round(s * rate)])} aria-label="Repeat to" /></Row></>}
  </>;
}
