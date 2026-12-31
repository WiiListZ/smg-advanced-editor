// The settings of the galaxy itself: preview picture, names, music. A window over the 3D view.
import * as React from "react";
import { KeyboardMusic, Paintbrush, Pencil, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ed, useEditor } from "@/app/editor";
import { starTint } from "@/app/stars";
import { editPicture, MusicMenu, PictureMenu, renameGalaxy, restoreGalaxy, trackNote, useChanges, useGalaxyPicture, useMedia } from "@/app/media";
import { extraNumber } from "../../js/core/music-starts.js";
import { inGalaxy } from "../../js/core/galaxy-arpeggios.js";
import { arpeggioTitle } from "../../js/data/arpeggios.js";

export function GalaxySettings({ close }: { close: (goesOn?: boolean) => void }) {
  useEditor(); const name = ed.stage?.name as string, m = useMedia(), pic = useGalaxyPicture(name), changes = useChanges(name), stars = ([...(ed.stage?.scenarios?.rows || [])] as any[]).sort((a, b) => a.ScenarioNo - b.ScenarioNo), extras = m?.music?.extrasOf(name) || [], id = m?.music?.trackOf(name).id;
  React.useEffect(() => { if (!name) close(true); }, [name]); if (!name) return null;
  const head = (text: string, note: string) => <div><h3 className="m-0 text-[13px] font-semibold">{text}</h3><p className="m-0 mt-0.5 text-xs leading-relaxed text-muted-foreground">{note}</p></div>;
  return (
    <>
      <DialogHeader><DialogTitle>{ed.galaxyTitle(name)}</DialogTitle><DialogDescription>What the player sees and hears of this {ed.galaxyOrder().includes(name) ? "galaxy" : "zone"}.</DialogDescription></DialogHeader>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6 overflow-hidden" data-galaxy-settings>
        <section className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1">
          {head("Preview picture", pic.official ? "The picture the game shows when this galaxy is chosen." : "The game has no picture of this place; this one is drawn by the editor. A picture you add is used only if the game asks for it.")}
          <button type="button" title="Edit the picture" data-picture-edit disabled={!m?.pictures} onClick={() => editPicture(name)} className="relative aspect-[256/72] w-full shrink-0 cursor-pointer overflow-hidden rounded-md border bg-black/30 p-0 hover:border-foreground/40">{pic.url && <img src={pic.url} alt="" className="size-full object-cover" />}</button>
          <div className="flex gap-1.5"><Button size="sm" variant="secondary" className="h-7 text-xs" disabled={!m?.pictures} onClick={() => editPicture(name)}><Paintbrush />Edit…</Button><PictureMenu name={name} /></div>
          <div className="flex items-start gap-3 border-t pt-4"><div className="min-w-0 flex-1">{head("Names", "The galaxy and its stars, in each language your copy of the game has.")}</div><Button size="sm" variant="secondary" onClick={() => renameGalaxy(name)}><Pencil />Rename…</Button></div>
          {stars.length > 0 && <ol className="m-0 flex list-none flex-col divide-y rounded-md border p-0">{stars.map((s) => <li key={s.ScenarioNo} className="flex items-center gap-2 px-3 py-2 text-xs"><Star className="size-3.5 shrink-0 fill-current" style={{ color: starTint(s.ScenarioNo) }} /><span className="w-4 shrink-0 tabular-nums text-muted-foreground">{s.ScenarioNo}</span><span className="min-w-0 flex-1 truncate">{ed.starTitle(name, s.ScenarioNo)}</span></li>)}</ol>}
        </section>
        <section className="flex min-h-0 flex-col gap-4 overflow-y-auto border-l pl-6 pr-1">
          {head("Music", id ? `Heard in: ${trackNote(m, id)}.` : "The track that plays in this place.")}
          <MusicMenu name={name} />
          <div className="flex flex-col gap-1.5" data-galaxy-arpeggios><h3 className="m-0 text-xs font-medium">Musical effects</h3><p className="m-0 text-xs leading-relaxed text-muted-foreground">{ed.game.id === "smg2" ? "The notes the stars play over the music. Changed from here, they change only in this galaxy." : "The notes the stars play over the music. They follow its chords, which can be changed for this music."}</p><div className="flex gap-1.5">{["ME_MAGIC_L", "ME_MAGIC"].map((k) => <Button key={k} size="sm" variant="secondary" className="h-7 text-xs" aria-label={`Edit the notes of the ${arpeggioTitle(k)}`} onClick={() => { close(true); ed.openArpeggio(k); }}><KeyboardMusic className="text-rose-300" />{arpeggioTitle(k)}…{inGalaxy(ed.game, name, k) && <span className="text-[10px] text-sky-300">its own here</span>}</Button>)}</div></div>
          {m?.music?.canChoose && stars.length > 1 && <div className="flex flex-col gap-1.5 border-t pt-4">{head("Music of each star", "A star can have its own track, for instance under a comet.")}{stars.map((s) => <div key={s.ScenarioNo} className="flex items-center gap-2"><Star className="size-3.5 shrink-0 fill-current" style={{ color: starTint(s.ScenarioNo) }} /><span className="w-40 shrink-0 truncate text-xs" title={ed.starTitle(name, s.ScenarioNo)}>{ed.starTitle(name, s.ScenarioNo)}</span><MusicMenu name={name} star={s.ScenarioNo} className="flex-1" /></div>)}</div>}
          {extras.length > 0 && <div className="flex flex-col gap-1.5 border-t pt-4">{head("Extra tracks", `Started inside the galaxy by music areas, restart areas and pipes, by their number.${ed.game.id === "smg2" ? " Number 0 is the music of the galaxy itself." : ""}`)}{extras.map((_: any, i: number) => <div key={i} className="flex items-center gap-2"><span className="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{extraNumber(ed.game.id, i)}</span><MusicMenu name={name} extra={i} className="flex-1" /></div>)}</div>}
        </section>
      </div>
      {(changes.picture || changes.music) && <Button size="sm" variant="ghost" className="self-start" onClick={() => void restoreGalaxy(name)}><RotateCcw />Original picture and music</Button>}
    </>
  );
}
