// Every place of the game that plays a track, each with the menu that changes the music of that place only.
import * as React from "react";
import { Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ed } from "@/app/editor";
import { SectionTitle, useJob } from "@/app/common";
import { MusicMenu, placesOf, useMedia, type Place } from "@/app/media";
import { openGalaxy } from "@/app/windows";
import { extraNumber, startsOf } from "../../../js/core/music-starts.js";

const WHAT: Record<string, string> = { area: "a music area", restart: "a restart area", pipe: "a pipe" }, SHOWN = 12;
const list = (all: (string | number)[]) => (all.length < 2 ? String(all[0] ?? "") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
/** Which part of the galaxy it is, in words. */
function Where({ p }: { p: Place }) {
  const extra = p.extra !== undefined, by = useJob(async () => (extra ? await startsOf(ed.game, p.stage, p.extra!) : null), [p.stage, p.extra]).value as string[] | null;
  if (extra) return <>{`Extra track ${extraNumber(ed.game.id, p.extra!)}`}{by && (by.length ? `, started by ${list(by.map((k) => WHAT[k]))}` : ": no music area, restart area or pipe starts it")}</>;
  if (p.star) { const t = ed.starTitle(p.stage, p.star); return <>{`Star ${p.star}`}{t !== `Star ${p.star}` && `: ${t}`}</>; }
  return <>{p.except?.length ? `The whole galaxy, but not star ${list(p.except)}` : "The whole galaxy"}</>;
}
export function WhereItPlays({ id, own }: { id: string; own: boolean }) {
  const m = useMedia(), all = placesOf(m, id), [every, setEvery] = React.useState(false), shown = every ? all : all.slice(0, SHOWN); React.useEffect(() => setEvery(false), [id]);
  return (
    <div data-where={all.length}>
      <SectionTitle action={ed.game.id === "smg2" ? <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => ed.openTable("AudioRes/Info/StageBgmInfo.arc", "ScenarioBgmInfo.bcsv")}><Table2 />Table</Button> : undefined}>Where it plays</SectionTitle>
      {all.length ? <div className="flex flex-col gap-2.5">
        {shown.map((p) => <div key={`${p.stage}|${p.star ?? ""}|${p.extra ?? ""}`} data-place-row={`${p.stage}${p.extra !== undefined ? `+${p.extra}` : p.star ? `:${p.star}` : ""}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3">
          <span className="min-w-0"><button type="button" onClick={() => void openGalaxy(p.stage)} className="block max-w-full cursor-pointer truncate text-left text-xs hover:underline" title="Open it">{ed.galaxyTitle(p.stage)}</button><span className="block text-[11px] leading-snug text-muted-foreground"><Where p={p} /></span></span>
          <MusicMenu name={p.stage} star={p.star || 0} extra={p.extra} />
        </div>)}
        {all.length > shown.length && <Button size="sm" variant="ghost" className="h-7 self-start text-xs" onClick={() => setEvery(true)}>Show all {all.length}</Button>}
      </div> : <p className="m-0 text-xs leading-relaxed text-muted-foreground">{own ? "No galaxy plays it yet. Choose it in the settings of a galaxy, under Music." : "No galaxy has it in its table. The game may start it by itself, for instance in a cutscene or when something happens."}</p>}
    </div>
  );
}
