// The bar over the story and the time line of a cutscene: playing, adding, and which of the two is shown.
import * as React from "react";
import { ChevronLeft, ChevronRight, Copy, ListChecks, Pause, Play, Repeat, SkipBack, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Clock } from "@/components/ui/clock";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { useScene } from "@/app/cutscene";
import { todo } from "@/app/cutscene-direct";
import { AddMenu } from "./Choose";
import { TodoList } from "./Todo";

const SPEEDS = [0.5, 1, 2];
/** The story, step by step, or the time line with everything at its moment. */
export const asStory = () => ed.settings.cutsceneView !== "time";
export function Bar({ adding, setAdding, children }: { adding: boolean; setAdding: (v: boolean) => void; children?: React.ReactNode }) {
  const s = useScene(), l = s.cut.layout(), tasks = todo(), sel = s.selected, story = asStory(), nextSpeed = () => s.setSpeed(SPEEDS[(SPEEDS.indexOf(s.speed) + 1) % SPEEDS.length]);
  const tab = (on: boolean, id: string, label: string, title: string) => <button type="button" role="tab" aria-selected={on} data-cutscene-view={id} title={title} onClick={() => { if (!on) void ed.saveSettings({ cutsceneView: id }); }} className={cn("h-6 cursor-pointer rounded px-2 text-xs", on ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>;
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 overflow-hidden border-b px-2 text-xs">
      <div role="tablist" className="mr-1 flex shrink-0 items-center gap-0.5 rounded-md border p-px">{tab(story, "story", "Story", "What happens, one step after another")}{tab(!story, "time", "Time line", "Everything at its moment, one line for each")}</div>
      <Button size="icon-sm" variant="ghost" aria-label="Back to the start" title="Back to the start (Home)" onClick={() => s.seek(0)}><SkipBack /></Button>
      <Button size="icon-sm" variant="ghost" aria-label="Previous step" title="Previous step ([)" onClick={() => s.stepPart(-1)}><ChevronLeft /></Button>
      <Button size="icon-sm" aria-label={s.playing ? "Pause" : "Play"} title={s.playing ? "Pause (Space)" : "Play from the playhead (Space)"} onClick={() => s.toggle()} data-play-cutscene>{s.playing ? <Pause /> : <Play />}</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Next step" title="Next step (])" onClick={() => s.stepPart(1)}><ChevronRight /></Button>
      <Clock className="mx-2" now={Math.round(s.head)} total={l.total} title={`Frame ${Math.round(s.head)}`} />
      <Button size="sm" variant="ghost" className="h-7 px-1.5 text-[11px] tabular-nums text-muted-foreground hover:text-foreground" title="Playback speed" onClick={nextSpeed}>{s.speed}×</Button>
      <Button size="icon-sm" variant={s.loopPart ? "secondary" : "ghost"} aria-label="Loop this step" aria-pressed={s.loopPart} title={s.loopPart ? "Looping this step (L)" : "Loop this step while playing (L)"} onClick={() => s.setLoopPart(!s.loopPart)}><Repeat /></Button>
      <AddMenu open={adding} setOpen={setAdding} />
      {tasks.length > 0 && (
        <Popover>
          <PopoverTrigger asChild><button type="button" data-todo-button className={cn("ml-1 flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 text-xs hover:bg-accent", tasks.some((x) => x.must) ? "text-amber-300" : "text-muted-foreground hover:text-foreground")} title="What is missing in this scene"><ListChecks className="size-3.5" />{tasks.length} to do</button></PopoverTrigger>
          <PopoverContent align="start" className="max-h-80 w-96 overflow-y-auto p-2"><TodoList tasks={tasks} /></PopoverContent>
        </Popover>
      )}
      <span className="ml-auto" />
      <Button size="icon-sm" variant="ghost" className="text-muted-foreground" disabled={!sel || sel.kind === "subpart"} aria-label="Duplicate" title="Duplicate what is selected (Ctrl+D)" onClick={() => s.duplicateSelected()}><Copy /></Button>
      <Button size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={!sel} aria-label="Delete" title="Delete what is selected (Del)" onClick={() => s.removeSelected()}><Trash2 /></Button>
      {children}
    </div>
  );
}
