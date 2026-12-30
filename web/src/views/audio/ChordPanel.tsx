// The chord a music has at a moment. It is told beside the audio of each track, for the effects that follow it:
// changing it changes the arpeggios in the galaxies that play this music, and only there.
import * as React from "react";
import { AudioLines, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Row, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { clock } from "@/app/player";
import { editSong } from "@/app/songs";
import { bassFor, chordName, KINDS, LETTERS, makeChord } from "../../../js/formats/chords.js";

const NONE = 0x7f, mod = (n: number) => ((n % 12) + 12) % 12, MOST = 7;
/** What the controls of a chord show and do. put: gets the chord that was made. */
export function chordParts(chord: number[], put: (chord: number[]) => void) {
  const root = chord[1], bass = chord[0] === NONE ? root : chord[0], notes = [...new Set(chord.slice(1).filter((n) => n !== NONE))], steps = notes.map((n) => mod(n - root)).filter(Boolean).sort((x, y) => x - y).join(), kind = KINDS.findIndex(([, l]) => l.join() === steps);
  const give = (b: number, r: number, list: number[]) => { const made = makeChord(b, r, list); if (!made) toast(`A chord has at most ${MOST} notes`); else put(made); };
  return { root, bass, notes, kind, setRoot: (r: number) => give(notes.includes(bass) ? mod(bass - root + r) : bass, r, notes.map((n) => mod(n - root + r))), setKind: (i: number) => { const list = [root, ...KINDS[i][1].map((n) => mod(n + root))]; give(bassFor(bass, notes, list), root, list); }, setBass: (b: number) => give(b, root, notes), toggle: (n: number) => give(bass, root, notes.includes(n) ? notes.filter((x) => x !== n) : [...notes, n]) };
}
export function ChordRows({ c }: { c: ReturnType<typeof chordParts> }) {
  return <>
    <Row label="Chord"><div className="flex gap-1.5"><SelectBox value={c.root} onChange={(e) => c.setRoot(+e.target.value)} className="w-16 shrink-0" aria-label="Root of the chord">{LETTERS.map((l, i) => <option key={l} value={i}>{l}</option>)}</SelectBox><SelectBox value={c.kind} onChange={(e) => c.setKind(+e.target.value)} className="min-w-0 flex-1" aria-label="Kind of chord">{c.kind < 0 && <option value={-1}>Other</option>}{KINDS.map(([name], i) => <option key={name} value={i}>{name}</option>)}</SelectBox></div></Row>
    <Row label="Lowest note" text="The bass of the music. It counts as a note of the chord too."><SelectBox value={c.bass} onChange={(e) => c.setBass(+e.target.value)} className="w-16" aria-label="Bass of the chord">{LETTERS.map((l, i) => <option key={l} value={i}>{l}</option>)}</SelectBox></Row>
  </>;
}
export function ChordNotes({ c }: { c: ReturnType<typeof chordParts> }) {
  return <><div className="mb-1.5 text-xs text-muted-foreground">Notes it is made of</div>
    <div className="flex gap-1">{LETTERS.map((l, i) => { const on = c.notes.includes(i); return <button key={l} type="button" aria-pressed={on} aria-label={`${l} in the chord`} disabled={i === c.root} onClick={() => c.toggle(i)} className={cn("h-8 min-w-0 flex-1 cursor-pointer rounded border text-[11px] text-muted-foreground hover:bg-accent disabled:cursor-default", on && "border-rose-300/60 bg-rose-400/20 text-foreground", i === c.root && "font-semibold")}>{l}</button>; })}</div></>;
}
export function ChordPanel({ a, music, track, title, song, moment, one, onChanged }: { a: any; music: any; track: string; title: string; song: any; moment: number; /** The galaxy this is about, if only one. */ one: string | null; onChanged: () => void }) {
  const list = (names: string[]) => `${names.slice(0, 3).map((n) => ed.galaxyTitle(n)).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`, m = song.moments[moment], chord = m.chord as number[], same = song.moments.filter((x: any) => String(x.chord) === String(chord)).length as number, [wide, setWide] = React.useState(false), everywhere = wide && same > 1;
  const changed = useJob(() => a.chordsChanged(track), [a, track, ed.game.history.version]).value, used = [...new Set((a.tracksLike(track) as string[]).flatMap((id) => music.usersOf(id) as string[]))];
  const c = chordParts(chord, (made) => { if (!needMod()) return; try { a.setChord(track, moment, made, everywhere); onChanged(); } catch (x: any) { toast(x?.message || String(x)); } });
  return (
    <div className="rounded-md border p-3" data-chord-panel>
      <div className="grid gap-x-10 gap-y-1 lg:grid-cols-2">
        <div>
          <ChordRows c={c} />
          <Row label="Change it"><SelectBox value={everywhere ? 1 : 0} onChange={(e) => setWide(e.target.value === "1")} disabled={same < 2} className="w-full" aria-label="Where to change it"><option value={0}>Only at {clock(m.time)}</option><option value={1}>{`Wherever this music has ${chordName(chord)} (${same} times)`}</option></SelectBox></Row>
        </div>
        <div>
          <ChordNotes c={c} />
          <p className="m-0 mt-2 text-[11px] leading-relaxed text-muted-foreground">{one && used.includes(one) ? (used.length > 1 ? `The same music plays in ${list(used.filter((n) => n !== one))}: the change is heard there too, in every musical effect.` : `Only ${ed.galaxyTitle(one)} plays this music, so the change is heard only there, in every musical effect.`) : `The change is heard only where this music plays, in every musical effect: ${used.length ? list(used) : title}.`} What the music itself plays stays as it is.</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">{music.beside.can(track) && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" data-edit-song onClick={() => editSong(track)}><AudioLines />Beat and chords…</Button>}
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={!changed} onClick={() => void a.originalChords(track).then(() => toast.success("The original chords are back"), (x: any) => ed.fail("The original could not be put back", x))}><RotateCcw />Original chords of this music</Button></div>
        </div>
      </div>
    </div>
  );
}
