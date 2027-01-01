// The sounds of the small speaker of the Wii Remote.
import * as React from "react";
import { Gamepad2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { NumberField } from "@/app/number-field";
import { VirtualRows } from "@/app/virtual-rows";
import { Speaker } from "../../../js/core/speaker.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { Recording } from "./Recording";

let kept: { game: any; doc: any; job: Promise<any> } | null = null;
export function useSpeaker() {
  const g = ed.game, open = () => g?.docs.get("audiores/spkres/spkres.arc") || null, old = !!kept?.doc && kept.doc !== open();
  return useJob(() => { if (kept?.game !== g || (kept!.doc && kept!.doc !== open())) { const mine = { game: g, doc: null as any, job: new Speaker(g).load().then((s: any) => { mine.doc = s.doc; return s; }) }; kept = mine; } return kept!.job; }, [g, old]);
}
export function SpeakerList({ s, now, onPick }: { s: any; now: string | null; onPick: (name: string) => void }) {
  const [q, setQ] = React.useState(""), words = q.toLowerCase().split(/\s+/).filter(Boolean), found = (s.table as any[]).filter((r) => words.every((w) => `${r.name} ${effectTitle(r.name)}`.toLowerCase().replaceAll("_", " ").includes(w)));
  return (
    <div className="flex h-full flex-col">
      <div className="relative m-2 mb-1"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a sound" className="h-8 pl-8 text-xs" aria-label="Find a sound of the Wii Remote" /></div>
      <VirtualRows items={found} rowHeight={38} resetKey={q} show={found.findIndex((r) => r.name === now)} row={(r: any) => <button key={r.name} type="button" data-speaker-sound={r.name} onClick={() => onPick(r.name)} onDoubleClick={() => { onPick(r.name); setTimeout(() => (document.querySelector("[data-listen]") as HTMLElement)?.click(), 60); }} className={cn("flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent", now === r.name && "bg-accent")}><Gamepad2 className="size-4 shrink-0 text-emerald-300" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{effectTitle(r.name)}</span><span className="block truncate text-[10px] text-muted-foreground">{(s.waves[r.wave].samples / s.waves[r.wave].rate).toFixed(2)} s</span></span></button>} />
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} {found.length === 1 ? "sound" : "sounds"}</div>
    </div>
  );
}
export function SpeakerDetail({ s, name }: { s: any; name: string }) {
  const [open, setOpen] = React.useState(true), r = s.table.find((x: any) => x.name === name); if (!r) return null;
  return (
    <div className="flex h-full flex-col">
      <PanelHead icon={Gamepad2} title={effectTitle(name)} type={<span className="font-mono text-[11px]">{name}</span>} />
      <div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="mx-auto flex max-w-3xl flex-col gap-4">
        <Recording s={s} wave={s.waves[r.wave]} title={effectTitle(name)} open={open} onOpen={() => setOpen(!open)} />
        <div className="max-w-md"><SectionTitle>In the game</SectionTitle><Row label="Volume" text="How loud the speaker plays it, from 0 to 127."><NumberField integer value={r.volume} min={0} max={127} step={1} onValue={(v) => { if (needMod()) s.setVolume(r, v); }} aria-label="Volume of the speaker" /></Row></div>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">The speaker of the Wii Remote only plays high and simple sounds: a new recording is made into one channel at 6000 samples a second, so low notes and music come out poorly.</p>
      </div></div>
    </div>
  );
}
