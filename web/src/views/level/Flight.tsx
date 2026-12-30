// The path of a launch star or a sling star, flown by hand: the buttons in the Inspector and the bar
// over the 3D view while Mario is on his way.
import * as React from "react";
import { Play, Rocket, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Clock } from "@/components/ui/clock";
import { Checkbox } from "@/components/ui/checkbox";
import { Kbd as Key } from "@/components/ui/kbd";
import { ed, type Entry } from "@/app/editor";
import { Hint } from "@/app/common";
import { flight } from "@/app/flight";
import { flightFrames, isSling } from "../../../js/core/flight.js";

const useFlight = () => { const [, draw] = React.useReducer((n: number) => n + 1, 0), v = ed.viewport; React.useEffect(() => v?.on("flight", draw), [v]); return v?.flights; };
const seconds = (frames: number) => `${(frames / 60).toFixed(1)} s`;

export function Flight({ e }: { e: Entry }) {
  const f = useFlight(), way = ed.viewport?.flightOf(e), sling = isSling(e.row.name), mine = f?.job?.entry.key === e.key, on = mine && f.watching;
  return <div className="flex flex-col gap-2 rounded-md border p-3" data-flight={way ? "path" : "none"}>
    <div className="text-xs font-semibold">Flight</div>
    <p className="m-0 text-xs leading-relaxed text-muted-foreground">{way ? `${Math.round(way.length).toLocaleString("en")} units in ${seconds(flightFrames(e.row))}, ${way.arc ? "in an arc: with two points the first is the greatest height and the second the landing." : "along its path."}` : sling ? "No path yet: it throws Mario straight ahead." : "No path yet: Mario would not know where to go."}</p>
    <div className="flex flex-wrap gap-1.5">
      <Hint title="Fly the path" text="You move Mario from the star to where he should land, and the way you take becomes its path."><Button size="sm" variant="secondary" className="h-7 text-xs" data-fly disabled={mine} onClick={() => void flight.record(e)}><Rocket />{way ? "Fly a new path" : "Fly the path"}</Button></Hint>
      {way && <Button size="sm" variant="outline" className="h-7 text-xs" data-watch={on ? "on" : "off"} onClick={() => (on ? flight.stop() : void flight.watch(e))}>{on ? <Square /> : <Play />}{on ? "Stop" : "Watch it"}</Button>}
    </div>
  </div>;
}

/** Is Mario on his way? */
export const useFlying = () => !!useFlight()?.job?.tool;
export function FlightBar() {
  const f = useFlight(), j = f?.job; if (!j?.tool || j.kind === "replay") return null; const back = () => ed.viewport.canvas.focus(), box = "pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-popover px-3 py-2 text-xs shadow", over = (bar: React.ReactNode) => <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-center">{bar}</div>;
  if (f.watching) return over(<div className={box} data-flight-bar="watch"><span className="font-medium">{ed.objectTitle(j.entry.row.name)}</span><Clock now={Math.min(j.frame, j.total)} total={j.total} digits={1} /><Button size="sm" variant="ghost" className="h-7" onClick={() => flight.stop()}>Stop (Esc)</Button></div>);
  return over(<div className={box} data-flight-bar="record">
    <span className="flex items-center gap-1.5 font-medium"><Rocket className="size-4" />Fly to where Mario should land</span>
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground"><span><Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> move</span><span><Key>E</Key> <Key>Q</Key> up, down</span><span>Right-drag: steer</span><span>Wheel: speed</span><span><Key>Shift</Key> faster</span><span><Key>Backspace</Key> go back</span></span>
    <span className="min-w-44 whitespace-nowrap tabular-nums" data-flown={Math.round(j.length)}>{Math.round(j.length).toLocaleString("en")} units · {seconds(f.frames())} in the game</span>
    <Hint title="Land on the ground" text="The path ends on the nearest surface around Mario. Off: it ends exactly where he is."><label className="flex cursor-pointer items-center gap-1.5"><Checkbox checked={j.land} onCheckedChange={(on) => { f.setLand(!!on); back(); }} />Land on the ground</label></Hint>
    <span className="flex items-center gap-1.5"><Button size="sm" variant="ghost" className="h-7" onClick={() => flight.stop()}>Cancel</Button><Button size="sm" variant="outline" className="h-7" disabled={j.length < 1} onClick={() => f.again()}>Start again</Button><Button size="sm" className="h-7" data-fly-done disabled={j.length < 300} onClick={() => flight.finish()}>Done (Enter)</Button></span>
  </div>);
}
