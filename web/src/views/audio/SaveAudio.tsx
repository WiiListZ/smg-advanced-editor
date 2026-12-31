// "Save as…" for music and recordings: a list of formats, each with what it is for.
import * as React from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ed } from "@/app/editor";
import { FORMATS, saveSound, together, type Format, type Sound } from "@/app/save-audio";

/** more: what can be saved only of this one: [name, what it is, what saves it]. children: the button. */
export function SaveAudio({ sound, more = [], children }: { sound: Sound | null; more?: [string, string, () => Promise<void>][]; children: React.ReactElement }) {
  const layers = sound ? Math.floor(sound.pcm.length / 2) : 1, [part, setPart] = React.useState("all"), fail = (e: unknown) => ed.fail("The audio could not be saved", e), one = Number(part) || 0;
  const save = (f: Format) => { if (!sound) return; const s = layers < 2 || (part === "all" && f === "brstm") ? sound : part === "all" ? { ...sound, pcm: together(sound.pcm) } : { ...sound, name: `${sound.name} layer ${one + 1}`, pcm: sound.pcm.slice(one * 2, one * 2 + 2) }; void saveSound(f, s).catch(fail); };
  const item = (id: string, label: string, note: string, run: () => void) => <DropdownMenuItem key={id} data-save-audio={id} onSelect={run} className="gap-3"><span className="w-14 shrink-0">{label}</span><span className="text-xs text-muted-foreground">{note}</span></DropdownMenuItem>;
  return (
    <DropdownMenu><DropdownMenuTrigger asChild disabled={!sound}>{children}</DropdownMenuTrigger><DropdownMenuContent align="end" className="w-[340px]">
      {layers > 1 && <><DropdownMenuLabel className="normal-case tracking-normal">What to save</DropdownMenuLabel><DropdownMenuRadioGroup value={part} onValueChange={setPart}><DropdownMenuRadioItem value="all" onSelect={(e) => e.preventDefault()}>All its layers together</DropdownMenuRadioItem>{Array.from({ length: layers }, (_, i) => <DropdownMenuRadioItem key={i} value={String(i)} data-save-layer={i} onSelect={(e) => e.preventDefault()}>Only layer {i + 1}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup><DropdownMenuSeparator /></>}
      {FORMATS.map((f) => item(f.id, f.label, f.note, () => save(f.id)))}
      {more.map(([label, note, run]) => item(label.toLowerCase(), label, note, () => void run().catch(fail)))}
    </DropdownMenuContent></DropdownMenu>
  );
}
