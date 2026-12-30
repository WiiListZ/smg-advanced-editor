// What the objects of Galaxy Level Engine do, in the panel of what is selected: the lists they point
// into by number are read and written here, so that nobody has to look a number up.
import * as React from "react";
import { Crosshair, DoorOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { ed, type Entry } from "@/app/editor";
import { chooseDoor, listGalaxy, newEntryFor, ownEntryFor, placeArrival, quickPos } from "@/app/gle";
import { usersOf } from "../../../js/core/gle-map.js";
import { zoneTable } from "../../../js/core/gle.js";
import { Checks, GalaxyBox, Where, galaxyTitle } from "./parts";
import { SavedEntry } from "./galaxy";

/** The options these pieces take the place of. */
export const REPLACED: Record<string, string[]> = { SceneChangeArea: ["Obj_arg0"], ScenarioSwitch: ["Obj_arg0"], SetFlagSwitch: ["Obj_arg0"], QuickWarpArea: ["Obj_arg0"], GalaxyInfoArea: ["Obj_arg0"], RestartArea: ["Obj_arg0"] };
export const isEngineItem = (e: Entry) => !!ed.gle && !!e?.row?.name && ["object", "area"].includes(e.kind) && e.row.name in REPLACED;
const Say = ({ children }: { children: React.ReactNode }) => <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{children}</p>;
const Do = ({ icon: I, children, onClick, id }: { icon: any; children: React.ReactNode; onClick: () => void; id: string }) => <Button size="sm" variant="secondary" className="h-7 self-start text-xs" data-engine-do={id} onClick={onClick}><I />{children}</Button>;
export function EngineItem({ e }: { e: Entry }) {
  const name = e.row.name as string, n = e.row.Obj_arg0 as number, put = (Obj_arg0: number, label: string) => ed.setValues([{ entry: e, values: { Obj_arg0 } }], label);
  const listed = name === "SceneChangeArea" ? ["ChangeSceneListInfo", e.zone] : name === "ScenarioSwitch" || name === "SetFlagSwitch" ? [name, ed.stage.main] : null, table = listed ? zoneTable(listed[1], listed[0]) : null, row = table && n >= 0 ? table.rows[n] : null;
  const shared = row ? usersOf(ed.stage, listed![1], listed![0]).filter((u: any) => u.row !== e.row && u.row[u.field] === n) : [];
  const Shared = () => (shared.length ? <div className="flex flex-col items-start gap-1.5"><Say>{shared.length === 1 ? "Something else uses" : `${shared.length} other things use`} the same {name === "SceneChangeArea" ? "destination" : "entry"}: a change counts for all of them.</Say><Do icon={Plus} id="own" onClick={() => ownEntryFor(e, listed![0] as string, listed![1], row)}>Give this one its own</Do></div> : null);
  if (name === "SceneChangeArea") return row ? <><div className="flex flex-col gap-1" data-engine-item="warp"><Where table={table} row={row} label="Change where it leads" /></div><Shared /></> : <><Say>It leads nowhere yet: whoever walks in stays here.</Say><Do icon={DoorOpen} id="choose" onClick={() => void chooseDoor(e)}>Choose where it leads…</Do></>;
  if (name === "ScenarioSwitch") return row ? <><div data-engine-item="check"><Checks table={table} row={row} title="Its switch A turns on with" none="Always: it has no condition yet." invert /></div><Shared /></> : <><Say>It waits for nothing yet, and never turns its switch on.</Say><Do icon={Plus} id="choose" onClick={() => void newEntryFor(e, name)}>Say what it waits for</Do></>;
  if (name === "SetFlagSwitch") return row ? <><div className="flex flex-col gap-1" data-engine-item="saved"><SavedEntry table={table} row={row} /></div><Shared /></> : <><Say>It writes nothing yet into the save file.</Say><Do icon={Plus} id="choose" onClick={() => void newEntryFor(e, name)}>Say what it writes</Do></>;
  if (name === "QuickWarpArea") { const pos = quickPos(e.zone, n); return pos ? <div className="flex flex-wrap items-center gap-2 text-xs" data-engine-item="quick"><span className="min-w-0 flex-1">Mario appears at {pos.row.PosName}</span><Do icon={Crosshair} id="show" onClick={() => ed.select([pos], { focus: true })}>Show it</Do></div> : <><Say>{e.row.Obj_arg7 > n && n >= 0 ? `Mario appears at the nearest of the positions QuickWarpPos${n} to ${e.row.Obj_arg7}.` : "The place where Mario appears is not there yet."}</Say><Do icon={Crosshair} id="place" onClick={() => void placeArrival(e)}>Place where Mario appears</Do></>; }
  if (name === "GalaxyInfoArea") { const list = (ed.gle!.system.GalaxyOrderList?.rows || []) as any[], now = list[n]?.GalaxyName || ""; return <div className="flex flex-col gap-1.5 text-xs" data-engine-item="info"><span>Galaxy it shows</span><GalaxyBox value={now} none={now ? null : "Not chosen"} onValue={(v) => { if (!list.some((r) => r.GalaxyName === v)) listGalaxy(v, true); put(ed.gle!.system.GalaxyOrderList.rows.findIndex((r: any) => r.GalaxyName === v), `Show ${galaxyTitle(v)}`); }} /></div>; }
  const starts = [...new Set((e.zone.items("start") as any[]).map((s) => s.row.MarioNo as number))].sort((a, b) => a - b); return <div className="flex flex-col gap-1.5 text-xs" data-engine-item="restart"><span>Mario comes back at</span><SelectBox className="h-7 w-full" aria-label="Start point" value={String(n)} onChange={(x) => put(Number(x.target.value), "Change the checkpoint")}>{!starts.includes(n) && <option value={String(n)}>{n < 0 ? "Not chosen" : `Start point ${n} (missing)`}</option>}{starts.map((s) => <option key={s} value={String(s)}>Start point {s}</option>)}</SelectBox><Do icon={Plus} id="start" onClick={() => void placeArrival(e)}>A new start point for it</Do></div>;
}
