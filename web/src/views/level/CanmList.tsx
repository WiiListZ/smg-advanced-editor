// The camera files (CANM) of the open galaxy, to open any of them with its keyframes: its intros, and the flights the
// game plays in it. Those of other galaxies are in Files.
import * as React from "react";
import { Clapperboard, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ed, useEditor } from "@/app/editor";
import { intro, useIntro } from "@/app/intro";
import { openCameraFile, openIntro, useCameraFiles } from "@/app/canm-list";
import { VirtualRows } from "@/app/virtual-rows";
import { cameraTitle } from "../../../js/data/camera-files.js";

export function CanmList() {
  useEditor(); useIntro(); const [q, setQ] = React.useState(""), all = useCameraFiles(), words = q.toLowerCase().split(/\s+/).filter(Boolean), fits = (...t: string[]) => { const s = t.join(" ").toLowerCase(); return words.every((w) => s.includes(w)); };
  const intros = [...(ed.stage?.scenarios?.rows || [])].sort((a: any, b: any) => a.ScenarioNo - b.ScenarioNo).filter((r: any) => intro.file(r.ScenarioNo)).map((r: any) => ({ key: `i${r.ScenarioNo}`, title: ed.starTitle(ed.stage.name, r.ScenarioNo), file: intro.file(r.ScenarioNo).path.split("/").pop(), open: () => openIntro(r.ScenarioNo) })).filter((r: any) => fits(r.title, r.file, "intro"));
  const rowsOf = (list: typeof all) => list.flatMap((a) => { const files = a.files.filter((f) => fits(f, cameraTitle(f), a.name, a.title)); return files.length ? [{ key: a.name, title: a.title, small: true }, ...files.map((f) => ({ key: `${a.name}/${f}`, title: cameraTitle(f), file: `${f}.canm`, open: () => void openCameraFile(`ObjectData/${a.name}.arc`, `${f}.canm`) }))] : []; });
  const flights = rowsOf(all), rows: any[] = [...(intros.length ? [{ key: "h1", head: "Intros" }, ...intros] : []), ...(flights.length ? [{ key: "h2", head: "Objects and scenes" }, ...flights] : [])];
  return (
    <div className="flex h-full flex-col" data-canm-list>
      <div className="shrink-0 border-b p-2"><div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a camera file" aria-label="Find a camera file" className="h-8 pl-7 text-xs" /></div></div>
      {!rows.length && <p className="m-0 p-3 text-xs text-muted-foreground">{words.length ? "This galaxy has no camera file with this name." : "This galaxy has no camera files."}</p>}
      <VirtualRows items={rows} rowHeight={28} resetKey={q} className="min-h-0 flex-1 overflow-y-auto p-1" row={(r) => r.head ? <div key={r.key} className="flex h-7 items-end px-2 pb-1 text-xs font-semibold">{r.head}</div>
        : r.small ? <div key={r.key} className="flex h-7 items-end gap-2 px-2 pb-1 text-[11px] text-muted-foreground"><span className="min-w-0 truncate">{r.title}</span></div>
        : <button key={r.key} type="button" data-canm={r.file} title={r.file} onClick={r.open} className="flex h-7 w-full cursor-pointer items-center gap-2 rounded pl-3 pr-2 text-left text-xs hover:bg-accent/70"><Clapperboard className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{r.title}</span></button>} />
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">The camera files (CANM) this galaxy plays. Those of an object are for its scenes, such as the arrival of a boss.</p>
    </div>
  );
}
