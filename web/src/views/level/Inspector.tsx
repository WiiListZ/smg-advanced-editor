// What is selected, with every value it has: a name, a box to change it and what it means.
import * as React from "react";
import { Paintbrush, ArrowDownToLine, Box, BrickWall, Camera, ChevronDown, ChevronRight, Clapperboard, Copy, CopyPlus, Crosshair, Film, Focus, KeyboardMusic, Lightbulb, MessageSquareText, Plus, Repeat, Replace, Settings2, Table2, Trash2, Unplug, FileCode2, Volume2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SelectBox } from "@/components/ui/select-box";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { makeUnique } from "@/views/models/Unique";
import { openScript } from "@/views/code/Scripts";
import { OWN as SCRIPTED } from "../../../js/data/own-objects.js";
import { ed, useEditor, KINDS, type Entry } from "@/app/editor";
import { collision } from "@/app/collision";
import { dialogs } from "@/app/dialogs-store";
import { canAddZones, makeZoneUnique, takeZoneOut } from "@/app/zones";
import { Hint, useJob } from "@/app/common";
import { Choice, FieldRow, Flag, ScrubNumber, TextValue, Vec3 } from "@/app/fields";
import { ARPEGGIO_OF } from "../../../js/data/arpeggios.js";
import { KIND_HELP } from "../../../js/data/help.js";
import { argInfo, cameraTitle, fieldInfo } from "../../../js/data/fields.js";
import { FIRST_MOVIE, GAME_MOVIES, SKIPS } from "../../../js/core/movie-program.js";
import { listMovies, type Listed } from "@/app/movie-edit";
import { argOf, showMovies } from "@/app/movie-place";
import { colorOf } from "../../../js/data/colors.js";
import { objectInfo, zoneTitle } from "../../../js/core/names.js";
import { toast } from "sonner";
import { freeSwitch, isSwitch, moveSwitch, switchGroups } from "../../../js/core/checks.js";
import { layerLabel, LAYERS } from "../../../js/core/stage.js";
import { areaNote } from "../../../js/data/object-notes.js";
import { STAR_COLOR_NAME, STAR_OBJECT } from "../../../js/core/star-look.js";
import { addGreenStar } from "@/app/stars";
import { ObjectPicture } from "./Catalogue";
import { CameraEditor } from "./CamerasPanel";
import { KeyframeEditor } from "./IntroPanel";
import { useIntroOpen } from "@/app/intro";
import { freeCamera } from "@/app/play-camera";
import { talkName } from "../../../js/core/messages.js";
import { canTalk, openTalk } from "../text/talk";
import { mustSpeak } from "../../../js/core/speakers.js";
import { EngineItem, REPLACED, isEngineItem } from "../gle/inspect";
import { BlackHole, HOLE_FIELDS, areHoles } from "./BlackHole";
import { Flight } from "./Flight";
import { Followers, OfPath, PathBox, hasPathBox } from "./PathBox";
import { canFly } from "@/app/flight";
import { isLauncher } from "../../../js/core/flight.js";
import { isGhost } from "@/app/ghosts";
import { GhostBox } from "./Ghosts";
import { iconOf } from "./icons";
import type { Known } from "./browser";

export function Inspector() {
  const open = useIntroOpen(), what = ed.inspecting, sel = ed.selection, keyframe = !what && !sel.length && open === 2;
  return <div className="h-full overflow-y-auto" key={what ? what.type : keyframe ? "keyframe" : "selection"}>{what?.type === "camera" ? <CameraEditor zone={what.zone} row={what.row} /> : sel.length ? <Selected list={sel} /> : keyframe ? <KeyframeEditor /> : <Nothing />}</div>;
}
function Nothing() {
  const keys: [string, string][] = [["Click", "select"], ["Shift or Ctrl + click", "add to the selection"], ["Drag on empty space", "select in a box"], ["Drag something", "move it freely"], ["Double click", "select and move closer"], ["Right click", "menu"], ["Right-drag", "look around"], ["Middle-drag", "slide the view"], ["Wheel", "closer, farther"], ["Q W E R", "select, move, rotate, scale"], ["Space", "play or stop the animations"]];
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="text-sm font-semibold">Nothing selected</div>
      <p className="m-0 text-xs leading-relaxed text-muted-foreground">Click something in the 3D view or in the list to see and change its values.</p>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">{keys.map(([k, t]) => <React.Fragment key={k}><dt className="text-foreground">{k}</dt><dd className="m-0 text-muted-foreground">{t}</dd></React.Fragment>)}</dl>
      <Button size="sm" variant="secondary" className="self-start" onClick={() => void dialogs.open("galaxySettings")}><Settings2 />Picture, name and music</Button>
    </div>
  );
}

const SWITCHES = ["SW_APPEAR", "SW_DEAD", "SW_A", "SW_B", "SW_AWAKE", "SW_SLEEP", "SW_PARAM"], LINKS = ["CameraSetId", "Camera_id", "MessageId", "CommonPath_ID", "MapParts_ID", "ParentID", "ParentId", "FollowId", "DemoGroupId", "CastId", "GroupId", "ViewGroupId", "ClippingGroupId"];
const PLACE = /^(pos|dir|scale)_[xyz]$|^pnt\d_[xyz]$/, OWN: Record<string, string[]> = {
  gravity: ["Range", "Distant", "Priority", "Inverse", "Power", "Gravity_type"], area: ["AreaShapeNo", "Priority"], camarea: ["AreaShapeNo", "Validity", "Priority", "InterpolateIn", "InterpolateOut"], start: ["MarioNo"], path: ["closed", "usage"], pos: ["PosName"], demo: ["DemoName", "TimeSheetName", "DemoSkip"],
  mappart: ["MoveConditionType", "RotateSpeed", "RotateAngle", "RotateAxis", "RotateAccelType", "RotateStopTime", "RotateType"],
};
type Get = (f: string) => { value: any; mixed: boolean }; type Set_ = (f: string, v: any, key?: string, label?: string) => void;

/** of: whose section it is. With another one that has something in it, it opens by itself. */
function Section({ title, count, open = false, of, children }: { title: string; count?: number; open?: boolean; of?: string; children: React.ReactNode }) {
  const [shown, setShown] = React.useState(open); React.useEffect(() => { if (open) setShown(true); }, [of]);
  return <Collapsible open={shown} onOpenChange={setShown} className="group/section border-t pt-3"><CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-1.5 text-left text-xs font-semibold"><ChevronRight className="size-3.5 text-muted-foreground transition-transform group-data-[state=open]/section:rotate-90" />{title}{count ? <span className="font-normal text-muted-foreground">{count}</span> : null}</CollapsibleTrigger><CollapsibleContent className="flex flex-col gap-3.5 pt-3">{children}</CollapsibleContent></Collapsible>;
}

function Selected({ list }: { list: Entry[] }) {
  const e = list[0], same = list.every((x) => x.kind === e.kind), row = e.row, kind = e.kind, many = list.length > 1, help = KIND_HELP[kind as keyof typeof KIND_HELP] as any, named = many && list.every((x) => x.row.name === row.name);
  const get: Get = (f) => { const v = row[f]; return { value: v, mixed: many && list.some((x) => x.row[f] !== v) }; };
  const set: Set_ = (f, v, key, label) => ed.setValues(list.filter((x) => x.table.has(f)).map((entry) => ({ entry, values: { [f]: v } })), label || `Change ${fieldInfo(f).label.toLowerCase()}`, key);
  const has = (f: string) => same && list.every((x) => x.table.has(f)), info = objectInfo(row.name || "", ed.game.id), note = kind === "area" || kind === "camarea" ? areaNote(row.name) : null, text = (kind === "point" ? "" : info.notes) || note?.[1] || (same ? help?.[1] : "") || "";
  const modelled = ["object", "mappart", "child"].includes(kind), Icon = iconOf(kind, row.name), title = !many ? ed.titleOf(e) : named ? `${list.length} × ${ed.titleOf(e)}` : `${list.length} selected`;
  return (
    <div className="flex flex-col gap-4 p-4" data-selected={many ? list.length : row.name || kind}>
      <div className="flex items-center gap-2"><Icon className="size-4 shrink-0" style={{ color: colorOf(kind, row) }} /><span className="min-w-0 flex-1 truncate text-sm font-semibold" title={row.name}>{title}</span><span className="shrink-0 text-xs text-muted-foreground">{same ? (many ? KINDS[kind as keyof typeof KINDS]?.many ?? "Path points" : KINDS[kind as keyof typeof KINDS]?.one ?? "Path point") : "Different things"}</span></div>
      {(text || same && row.name && !many) && (!many || named) && <LongText text={text} edit={same && !many && ["object", "mappart", "child", "gravity", "area", "camarea"].includes(kind) && row.name ? () => void dialogs.open("objectDatabase", { name: row.name, kind }) : undefined} />}
      {same && !many && help?.[2]?.length > 0 && ed.settings.showDescriptions !== false && <Collapsible className="group/tips rounded-md border bg-muted/40"><CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-xs font-medium"><Lightbulb className="size-3.5 text-warning" />Tips<ChevronRight className="ml-auto size-3.5 text-muted-foreground transition-transform group-data-[state=open]/tips:rotate-90" /></CollapsibleTrigger><CollapsibleContent><ul className="m-0 flex list-disc flex-col gap-1.5 pb-3 pl-7 pr-3 text-[11.5px] leading-relaxed text-muted-foreground">{help[2].map((t: string) => <li key={t}>{t}</li>)}</ul></CollapsibleContent></Collapsible>}
      <Actions e={e} many={many} modelled={modelled} />
      <Separator />
      {same && kind !== "point" && row.name !== undefined && kind !== "path" && kind !== "start" && <NameRow e={e} mixed={get("name").mixed} modelled={modelled} set={set} />}
      {same && kind === "path" && <FieldRow label="Name"><TextValue name="name" value={row.name} onValue={(v) => set("name", v)} /></FieldRow>}
      {same && !many && isEngineItem(e) && <EngineItem key={row.name} e={e} />}
      {same && !many && canFly(e) && <Flight e={e} />}
      {same && !many && isGhost(e) && <GhostBox e={e} />}
      {same && !many && canTalk(e) && <MessageRow e={e} get={get} set={set} />}
      {same && hasPathBox(list) && <PathBox list={list} />}
      {same && !many && kind === "path" && <Followers e={e} />}
      {same && kind === "point" && list.every((x) => x.path === e.path) && <OfPath e={e} />}
      <Place list={list} get={get} set={set} />
      {same && areHoles(list) && <BlackHole list={list} />}
      {same && !["point", "path"].includes(kind) && <LayerRow list={list} />}
      {same && kind === "zone" && <ZoneInfo e={e} />}
      {same && (OWN[kind] || []).filter(has).map((f) => <Value key={f} f={f} get={get} set={set} e={e} />)}
      {same && <Options list={list} get={get} set={set} has={has} info={info} />}
      {same && <Switches e={e} get={get} set={set} has={has} info={info} />}
      {same && <Links e={e} get={get} set={set} has={has} skipMessage={!many && canTalk(e)} skipPath={hasPathBox(list)} />}
      {same && <Others e={e} get={get} set={set} has={has} many={many} />}
    </div>
  );
}
function LongText({ text, edit }: { text: string; edit?: () => void }) { const [all, setAll] = React.useState(false), long = text.length > 230; return <p className="m-0 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{long && !all ? `${text.slice(0, 210).trimEnd()}… ` : text}{long && <button type="button" className="cursor-pointer text-foreground underline-offset-2 hover:underline" onClick={() => setAll(!all)}>{all ? " Less" : "More"}</button>}{edit && <>{" "}<button type="button" data-edit-description className="cursor-pointer text-muted-foreground/80 underline-offset-2 hover:text-foreground hover:underline" title="Its name, category, description and options in the object database" onClick={edit}>{text ? "Edit" : "Write a description"}</button></>}</p>; }
function Actions({ e, many, modelled }: { e: Entry; many: boolean; modelled: boolean }) {
  const B = ({ icon: I, label, text, onClick, bad }: { icon: any; label: string; text?: string; onClick: () => void; bad?: boolean }) => <Hint title={label} text={text}><Button size="sm" variant={bad ? "ghost" : "secondary"} className={cn("h-7 gap-1.5 px-2 text-xs", bad && "text-destructive hover:text-destructive")} onClick={onClick}><I />{label}</Button></Hint>, k = e.kind;
  return (
    <div className="flex flex-wrap gap-1.5" data-actions>
      {k !== "path" && k !== "zone" && <B icon={ArrowDownToLine} label="Ground" text="Puts it on the surface below, standing as gravity wants." onClick={() => ed.drop()} />}
      {k !== "point" && <B icon={Copy} label="Duplicate" onClick={() => ed.duplicate()} />}
      <B icon={Crosshair} label="Focus" onClick={() => ed.viewport.focus()} />
      {!many && (k === "point" || k === "path") && <B icon={Plus} label="Add a point" text="Then click where it goes." onClick={() => ed.addPoint()} />}
      {!many && k === "path" && <B icon={Repeat} label="Turn around" text="The first point becomes the last." onClick={() => ed.reversePath(e)} />}
      {!many && k === "zone" && <B icon={Focus} label="Edit it alone" text="Shows only this zone, to change what is in it." onClick={() => ed.editZone(e.row.name)} />}
      {!many && k === "zone" && canAddZones() && <B icon={CopyPlus} label="Make unique" text="Gives this galaxy a copy of the zone, so that changes to it reach no other galaxy." onClick={() => void makeZoneUnique(e.row.name)} />}
      {!many && k === "zone" && canAddZones() && <B icon={Unplug} label="Take out" text="Takes the zone out of this galaxy, wherever it stands in it. Its files stay in the game." onClick={() => takeZoneOut(e.row.name)} />}
      {!many && k === "demo" && <B icon={Clapperboard} label="Edit the cutscene" onClick={() => ed.openCutscene(e.zone.name, e.row.TimeSheetName || e.row.DemoName)} />}
      {!many && SCRIPTED.has(e.row.name) && <B icon={FileCode2} label="Script" text="Opens the script that says what it does." onClick={() => openScript(e.row.name)} />}
      {!many && modelled && <B icon={Box} label="Model" text="Its model, textures, animations and collision." onClick={() => ed.openModel(e.row.name, [e])} />}
      {!many && modelled && <B icon={Paintbrush} label="Textures" text="Paint on it, change its colours or use your own pictures." onClick={() => ed.openTextures(e.row.name, [e])} />}
      {!many && modelled && <B icon={Volume2} label="Sounds" text="Which sounds it makes, and with which animation or action." onClick={() => ed.openSounds(e.row.name, [e])} />}
      {!many && ARPEGGIO_OF[e.row.name] && <B icon={KeyboardMusic} label="Musical effect" text={ed.game.id === "smg2" ? "The notes it plays over the music, in this galaxy alone or in all of them." : "The notes it plays over the music. They are the same in every galaxy."} onClick={() => ed.openArpeggio(ARPEGGIO_OF[e.row.name])} />}
      {modelled && <B icon={CopyPlus} label="Make unique" text={`Gives ${many ? "these" : "this one"} a model of ${many ? "their" : "its"} own, so that new colours and textures change nothing else.`} onClick={() => void makeUnique(e.row.name, [...ed.selection])} />}
      {!many && modelled && <B icon={BrickWall} label="Collision" text="What its surfaces do, triangle by triangle. An object without a collision can be given one." onClick={() => void collision.open(e)} />}
      <B icon={Trash2} label="Delete" bad onClick={() => ed.removeSelected()} />
    </div>
  );
}
function NameRow({ e, mixed, modelled, set }: { e: Entry; mixed: boolean; modelled: boolean; set: Set_ }) {
  const pick = async () => { const o = await dialogs.open<Known>("pickObject", { title: "Change into", text: "Position, switches and links stay as they are; the options may mean something else.", action: "Change into this", kinds: e.kind === "child" ? ["object"] : e.kind === "area" ? ["area"] : [e.kind], current: e.row.name }); if (!o) return; const before = ed.game.history.top, rows = [...ed.selection].map((x) => x.row); set("name", o.name, undefined, `Change into ${o.title}`); void ed.firstWords(rows, before); };
  const canPick = ["object", "mappart", "child", "gravity", "area", "camarea"].includes(e.kind);
  return <FieldRow label={modelled ? "Object" : e.kind === "gravity" ? "Kind of gravity" : e.kind === "zone" ? "Zone" : "Kind"}><div className="flex items-center gap-2">{modelled && <ObjectPicture o={{ kind: e.kind, name: e.row.name }} look={STAR_OBJECT.test(e.row.name) ? ed.viewport?.lookOf(e.row) : undefined} className="h-11 w-14 shrink-0" />}<div className="min-w-0 flex-1"><TextValue name="name" mono value={mixed ? "" : e.row.name} placeholder={mixed ? "different" : undefined} onValue={(v) => set("name", v.trim(), undefined, "Change the object")} /></div>{canPick && <Hint title="Change…" text="Turns it into another object, keeping its place."><Button size="icon" variant="outline" className="size-7 shrink-0" aria-label="Change the object" onClick={() => void pick()}><Replace /></Button></Hint>}</div></FieldRow>;
}
function MessageRow({ e, get, set }: { e: Entry; get: Get; set: Set_ }) {
  const { value: id } = get("MessageId"), has = id >= 0;
  const name = has ? talkName(ed.game, e.zone.name, e.row.name, id) : null;
  return (
    <FieldRow
      label="Message"
      help={has ? `${name} — open it in Dialogue to read or edit.` : mustSpeak(ed.game.id, e.row.name) ? "The game stops when this character has no words. Press Messages to write them." : "No message yet. Set an ID or press Messages to write one."}
      action={has && !mustSpeak(ed.game.id, e.row.name) && <button type="button" className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={() => set("MessageId", -1)}>None</button>}
    >
      <div className="flex items-center gap-1.5" data-message-row>
        <ScrubNumber name="MessageId" int min={-1} value={id} onValue={(v, k) => set("MessageId", v, k)} />
        <Button size="sm" variant="secondary" className="h-7 shrink-0 gap-1.5 px-2.5 text-xs" onClick={() => void openTalk(e)}>
          <MessageSquareText className="size-3.5 text-[#9be27a]" />
          Messages
        </Button>
      </div>
    </FieldRow>
  );
}
function Place({ list, get, set }: { list: Entry[]; get: Get; set: Set_ }) {
  const e = list[0], vec = (p: string) => (["x", "y", "z"] as const).map((a) => get(`${p}_${a}`)), put = (p: string, label: string) => (axis: number, v: number, key?: string) => set(`${p}_${"xyz"[axis]}`, v, key, label);
  if (list.every((x) => x.kind === "point")) {
    // Moving the point takes its handles with it.
    const move = (axis: number, v: number, key?: string) => { const a = "xyz"[axis]; ed.setValues(list.map((entry) => { const d = v - entry.row[`pnt0_${a}`]; return { entry, values: { [`pnt0_${a}`]: v, [`pnt1_${a}`]: entry.row[`pnt1_${a}`] + d, [`pnt2_${a}`]: entry.row[`pnt2_${a}`] + d } }; }), "Move the point", key); };
    return <><FieldRow label="Position"><Vec3 name="pnt0" values={vec("pnt0")} onValue={move} /></FieldRow><FieldRow label="Handle before" help="Bends the line that arrives here."><Vec3 name="pnt1" values={vec("pnt1")} onValue={put("pnt1", "Move the handle")} /></FieldRow><FieldRow label="Handle after" help="Bends the line that leaves from here."><Vec3 name="pnt2" values={vec("pnt2")} onValue={put("pnt2", "Move the handle")} /></FieldRow>
      <Button size="sm" variant="outline" className="h-7 self-start text-xs" onClick={() => ed.setValues(list.map((entry) => ({ entry, values: Object.fromEntries([1, 2].flatMap((n) => ["x", "y", "z"].map((a) => [`pnt${n}_${a}`, entry.row[`pnt0_${a}`]]))) })), "Sharp corner")}>Sharp corner</Button></>;
  }
  if (e.row.pos_x === undefined) return null;
  const aimedByPath = list.length === 1 && e.kind !== "path" && isLauncher(e.row.name) && !!ed.viewport?.pathOf(e);
  return <>
    <FieldRow label="Position"><Vec3 name="pos" values={vec("pos")} onValue={put("pos", "Move")} /></FieldRow>
    {e.row.dir_x !== undefined && <FieldRow label="Rotation (°)" help={aimedByPath ? "The game aims this star along its path and ignores these angles. Change the path or Turn at the landing instead." : undefined}><Vec3 name="dir" step={1} values={vec("dir")} onValue={put("dir", "Rotate")} /></FieldRow>}
    {e.row.scale_x !== undefined && !areHoles(list) && <FieldRow label="Scale"><Vec3 name="scale" step={0.05} values={vec("scale")} onValue={put("scale", "Scale")} /></FieldRow>}
  </>;
}
function LayerRow({ list }: { list: Entry[] }) {
  const e = list[0], mixed = list.some((x) => x.layer !== e.layer), stage = ed.stage, stars = (stage.scenarios?.rows || []).filter((s: any) => stage.layerOn(e.zone.name, e.layer, stage.playedIn(s.ScenarioNo))).map((s: any) => s.ScenarioNo).sort((a: number, b: number) => a - b), total = stage.scenarios?.rows.length || 0;
  const help = e.layer === "Common" ? "Always there, in every star." : stars.length === 0 ? "No star shows this layer now. Turn it on under Stars." : stars.length === total ? "Every star shows this layer." : `Shown in star ${stars.join(", ")}. Which star shows which layer is under Stars.`;
  return <FieldRow label="Layer" help={help} action={total > 0 && <button type="button" className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={() => ed.setLevelTab("stars")}>Stars…</button>}><SelectBox aria-label="Layer" className="h-7 w-full" value={mixed ? "" : e.layer} onChange={(x) => ed.moveToLayer(x.target.value)}>{mixed && <option value="">different</option>}{LAYERS.map((l) => <option key={l} value={l}>{layerLabel(l)}</option>)}</SelectBox></FieldRow>;
}
function ZoneInfo({ e }: { e: Entry }) { const z = ed.stage.zones.get(e.row.name); return <p className="m-0 text-xs text-muted-foreground">{z ? `Holds ${z.items().length} things.` : "This zone has no files."}</p>; }

/** One value, edited the way its kind wants. */
function Value({ f, get, set, e, label, help, choices, action, flagOff }: { f: string; get: Get; set: Set_; e: Entry; label?: string; help?: string; choices?: [any, string][]; action?: React.ReactNode; flagOff?: number }) {
  const i = fieldInfo(f) as any, { value, mixed } = get(f), name = label || i.label, field = e.table.field(f), text = field && (field.type === 1 || field.type === 6), opts = choices || i.options;
  if (i.type === "flag") return <FieldRow label={name} help={help ?? i.text} inline><Flag name={f} value={flagOff !== undefined ? value !== flagOff : !!value && value !== -1} onValue={(v) => set(f, v ? 1 : flagOff ?? 0)} /></FieldRow>;
  return <FieldRow label={name} help={help ?? i.text} action={action}>{opts && !mixed ? <Choice name={f} value={value} options={opts} number={!text} onValue={(v) => set(f, v)} /> : text ? <TextValue name={f} value={mixed ? "" : value} placeholder={mixed ? "different" : undefined} onValue={(v) => set(f, v)} /> : <ScrubNumber name={f} value={value} mixed={mixed} int={field?.type !== 2} step={i.step || (field?.type === 2 ? 0.1 : 1)} onValue={(v, k) => set(f, v, k)} />}</FieldRow>;
}
const clean = (t: string) => t.replace(/�/g, "°");
function Options({ list, get, set, has, info }: { list: Entry[]; get: Get; set: Set_; has: (f: string) => boolean; info: any }) {
  const e = list[0], names = list.every((x) => x.row.name === e.row.name), bit = ed.game.id === "smg2" ? 2 : 1, known: React.ReactNode[] = [], free: string[] = [];
  const prefix = e.kind === "point" ? "point_arg" : e.kind === "path" ? "path_arg" : "Obj_arg";
  for (let i = 0; i < 8; i++) {
    const f = `${prefix}${i}`; if (!has(f) || (list.length === 1 && isEngineItem(e) && REPLACED[e.row.name].includes(f)) || (areHoles(list) && HOLE_FIELDS.includes(f))) continue;
    const own = names && prefix === "Obj_arg" ? argInfo(e.row.name, i) : null, db = names ? info.fields?.[f] ?? info.fields?.[f.replace(/^p/, "P")] : null, use = db && (!db.Games || db.Games & bit) ? db : null;
    if (i === 0 && prefix === "Obj_arg" && names && e.row.name === "MovieStarter") { known.push(<MovieChoice key={f} get={get} set={set} />); continue; }
    if (own && i === 0 && STAR_OBJECT.test(e.row.name) && ed.stage.scenarios?.rows.length) known.push(<StarNumber key={f} e={e} get={get} set={set} label={own[0]} />);
    else if (own) known.push(<Value key={f} f={f} e={e} get={get} set={set} label={own[0]} help={own[1] || undefined} choices={own[2] as any} />);
    else if (use?.Name) {
      const v = get(f), values = (use.Values || []).filter((x: any) => /^-?\d+$/.test(x.Value)), help = clean(use.Description || "");
      if (use.Type === "Boolean") known.push(<FieldRow key={f} label={clean(use.Name)} help={help} inline><Flag name={f} value={v.value !== -1} onValue={(on) => set(f, on ? 1 : -1)} /></FieldRow>);
      else known.push(<Value key={f} f={f} e={e} get={get} set={set} label={clean(use.Name)} help={help} choices={values.length ? [...(values.some((x: any) => x.Value === "-1") ? [] : [[-1, "Normal"]]), ...values.map((x: any) => [Number(x.Value), clean(x.Notes)])] as any : undefined} />);
    } else free.push(f);
  }
  if (e.kind === "camarea" || e.kind === "area" && /Camera/.test(e.row.name)) known.unshift(<CameraLink key="cam" e={e} set={set} />);
  const used = free.filter((f) => get(f).value !== -1).length;
  return <>
    {known}
    {free.length > 0 && <Section title={known.length ? "Other options" : "Options"} count={used} open={!known.length && used > 0}>
      <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{ed.databaseReady ? "Nothing is known about these for this object. -1 is the normal value." : "What they do depends on the object. -1 is the normal value. Settings can download what the community knows about each object."}</p>
      <div className="grid grid-cols-2 gap-2">{free.map((f) => <ScrubNumber key={f} name={f} label={f.replace(/^.*arg/, "")} int value={get(f).value} mixed={get(f).mixed} onValue={(v, k) => set(f, v, k)} />)}</div>
    </Section>}
  </>;
}
/** Which movie it starts, by its name, and whether the player can skip it. */
function MovieChoice({ get, set }: { get: Get; set: Set_ }) {
  const { value: v, mixed } = get("Obj_arg0"), own = v >= FIRST_MOVIE, n = own ? v % SKIPS : v, list = useJob<Listed[]>(() => listMovies(), [ed.game, ed.version]).value || [], numberOf = (m: Listed) => m.own || GAME_MOVIES.indexOf(m.name.replace(/\.thp$/i, "")), now = list.find((m) => numberOf(m) === n), all = list.filter((m) => numberOf(m) >= 0);
  return <><FieldRow label="Movie" help="It starts when the switch it appears with is turned on, and turns on the switch under Dead when it ends. The movies of the story also do what the story does after them." action={now && <button type="button" data-open-movie className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={() => showMovies(now.path)}>Edit it</button>}>
    <Choice name="Obj_arg0" value={mixed ? undefined : n} options={[...(now || !list.length ? [] : [[n, n < 0 ? "Choose…" : `Movie ${n}, not there`]]), ...all.map((m) => [numberOf(m), m.title])] as any} number onValue={(x) => set("Obj_arg0", argOf(x, x >= FIRST_MOVIE))} /></FieldRow>
    {own && <FieldRow label="A skips it" help="Pressing A ends the movie." inline><Flag name="MovieSkips" value={v >= SKIPS} onValue={(on) => set("Obj_arg0", argOf(n, on))} /></FieldRow>}
    <Button size="sm" variant="outline" className="h-7 self-start text-xs font-normal" onClick={() => showMovies(undefined, true)}><Film />New movie…</Button></>;
}
/** Which star of the galaxy it is: the star decides its colour. */
function StarNumber({ e, get, set, label }: { e: Entry; get: Get; set: Set_; label: string }) {
  const stage = ed.stage, v = get("Obj_arg0").value, look = ed.viewport?.lookOf(e.row) || 0, rows = [...stage.scenarios.rows].sort((a: any, b: any) => a.ScenarioNo - b.ScenarioNo) as any[], pale = e.row.name === "GreenStar" && look !== 2, host = v > 0 ? stage.playedIn(v) : v;
  return <><Value f="Obj_arg0" e={e} get={get} set={set} label={label} help={host !== v ? `Which star of the galaxy it is. Mario finds it in star ${host}.` : "Which star of the galaxy it is. Its colour is the one of that star."} choices={[...(v < 0 || e.row.name === "ExterminationPowerStar" ? [[-1, "None"]] : []), ...rows.map((r) => [r.ScenarioNo, `${r.ScenarioNo}. ${ed.starTitle(stage.name, r.ScenarioNo)}`])] as any} />
    {pale && <div className="flex flex-col items-start gap-1.5" data-pale-star><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">This star is {(STAR_COLOR_NAME as any)[look] || "yellow"} in the game: star {v} is not a green one.</p><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => void addGreenStar(e)}><Plus />Make a green star</Button></div>}
  </>;
}
function CameraLink({ e, set }: { e: Entry; set: Set_ }) {
  const id = ed.cameraIdOf(e), row = id && e.zone.cameras?.rows.find((r: any) => String(r.id) === id);
  return <div className="flex gap-1.5"><Button size="sm" variant="outline" className="h-7 min-w-0 flex-1 justify-start text-xs font-normal" disabled={!id} onClick={() => ed.openCameraOf(e)}><Camera className="text-red-400" />{row ? `Edit ${cameraTitle(id).toLowerCase()}` : id ? `Make ${cameraTitle(id).toLowerCase()}` : "It uses no camera"}</Button>
    {e.kind === "camarea" && <Hint title="New camera ID" text="Gives this area a number no other camera of the zone has. Then make its camera with the button beside."><Button size="sm" variant="outline" data-new-camera-id className="h-7 shrink-0 text-xs font-normal" onClick={() => set("Obj_arg0", freeCamera(e.zone), undefined, "New camera ID")}><Plus />New camera ID</Button></Hint>}</div>;
}
function Switches({ e, get, set, has, info }: { e: Entry; get: Get; set: Set_; has: (f: string) => boolean; info: any }) {
  const fields = SWITCHES.filter(has); if (!fields.length) return null;
  const used = fields.filter((f) => get(f).value >= 0 || get(f).mixed), area = e.kind === "area" || e.kind === "camarea", TEXT: Record<string, [string, string]> = area && /^Switch/.test(e.row.name) ? { SW_A: ["Turns on", "The switch this area turns on."], SW_B: ["Works when", "The area works only while this switch is on."] } : area || e.kind === "gravity" ? { SW_A: ["Works when", "It works only while this switch is on."], SW_B: ["Off when", "It stops working while this switch is on."] } : {};
  return <Section title="Switches" count={used.length} open={used.length > 0} of={e.key}>
    {fields.map((f) => { const db = info.fields?.[f]?.Description; return <SwitchRow key={f} f={f} e={e} get={get} set={set} label={TEXT[f]?.[0] || (fieldInfo(f) as any).label} help={TEXT[f]?.[1] || (db ? clean(db) : (fieldInfo(f) as any).text)} />; })}
  </Section>;
}
const MenuLine = ({ title, text }: { title: string; text: string }) => <span className="flex flex-col"><span className="text-xs">{title}</span><span className="text-[10.5px] text-muted-foreground">{text}</span></span>;
/** A new switch (id below 0), or makes one of the zone or one of the whole galaxy. What uses it here goes along, so nothing comes apart. */
async function giveSwitch(f: string, id: number, whole: boolean, set: Set_) {
  const zones = [...new Set(ed.selection.map((x) => x.zone))], full = () => void toast.error(whole ? "All the switches of the galaxy are in use" : "All the switches of this zone are in use", { description: "There are 128 of them." });
  if (id < 0) { const n = zones.length === 1 || whole ? freeSwitch(ed.stage, zones[0], whole) : Math.max(...zones.map((z) => freeSwitch(ed.stage, z))); if (!isSwitch(n)) return full(); set(f, n, undefined, whole ? "New switch of the galaxy" : "New switch"); return; }
  const to = moveSwitch(ed.stage, zones, id, whole); if (to.id === null) return full();
  if (to.left.length) { const names = [...new Set(to.left.map((u: any) => zoneTitle(u.item.zone.name)))] as string[]; if (!(await dialogs.confirm({ title: "Only for this zone?", description: `Switch ${id} is also used in ${names.length > 3 ? `${names.length} other zones` : names.join(", ")}. There it stays ${id}, so what is in this zone will no longer work together with it.`, confirmLabel: "Only this zone" }))) return; }
  ed.edit(`Switch ${id} becomes ${to.id}`, [...new Set(to.uses.map((u: any) => u.item.table))], () => { for (const u of to.uses) u.item.row[u.field] = to.id; });
  if (to.uses.length > 1) toast(`Switch ${id} is now ${to.id}`, { description: `In all the ${to.uses.length} places that use it here.` });
}
function SwitchRow({ f, e, get, set, label, help }: { f: string; e: Entry; get: Get; set: Set_; label: string; help: string }) {
  const { value, mixed } = get(f), on = value >= 0, group = on && !mixed ? switchGroups(ed.stage).find((g: any) => g.id === value && (g.scope === "*" || g.scope === e.zone.name)) : null, others = group?.uses.filter((u: any) => u.item.row !== e.row) || [];
  return <FieldRow label={`${label} (${f})`} help={help} action={<><DropdownMenu><DropdownMenuTrigger asChild><button type="button" data-new-switch={f} className="flex cursor-pointer items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground">New switch<ChevronDown className="size-3" /></button></DropdownMenuTrigger><DropdownMenuContent align="end">
      <DropdownMenuItem data-for="zone" onSelect={() => void giveSwitch(f, -1, false, set)}><MenuLine title="For this zone" text="Only what is in this zone sees it." /></DropdownMenuItem><DropdownMenuItem data-for="galaxy" onSelect={() => void giveSwitch(f, -1, true, set)}><MenuLine title="For the whole galaxy" text="Every zone sees it." /></DropdownMenuItem>
      {on && !mixed && <><DropdownMenuSeparator /><DropdownMenuItem data-for="other" onSelect={() => void giveSwitch(f, value, value < 1000, set)}><MenuLine title={value < 1000 ? `Make switch ${value} one of the whole galaxy` : `Make switch ${value} one of this zone`} text="What uses it in this zone goes along." /></DropdownMenuItem></>}
    </DropdownMenuContent></DropdownMenu>{(on || mixed) && <button type="button" className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={() => set(f, -1)}>None</button>}</>}>
    <ScrubNumber name={f} int min={-1} value={value} mixed={mixed} onValue={(v, k) => set(f, v, k)} />
    {on && !mixed && isSwitch(value) && <p className="m-0 text-[11px] text-muted-foreground" data-switch-scope={value >= 1000 ? "galaxy" : "zone"}>{value >= 1000 ? "Switch of the whole galaxy" : `Switch of this zone, ${zoneTitle(e.zone.name)}`}</p>}
    {on && !mixed && !isSwitch(value) && <p className="m-0 text-[11px] leading-relaxed text-warning" data-no-switch>The game has no switch {value}. Use 0 to 127 for this zone, or 1000 to 1127 for the whole galaxy.</p>}
    {on && !mixed && <div className="flex flex-col gap-0.5" data-switch-users={others.length}>{others.slice(0, 5).map((u: any, i: number) => { const I = iconOf(u.item.kind, u.item.row.name); return <button key={i} type="button" onClick={() => ed.select([u.item], { focus: true })} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-[11px] hover:bg-accent"><I className="size-3 shrink-0" style={{ color: colorOf(u.item.kind, u.item.row) }} /><span className="truncate">{ed.titleOf(u.item)}</span><span className="ml-auto shrink-0 text-muted-foreground">{u.role === "sets" ? "turns it on" : u.role === "waits" ? "waits for it" : (fieldInfo(u.field) as any).label}</span></button>; })}{others.length > 5 && <button type="button" className="cursor-pointer px-1 text-left text-[11px] text-muted-foreground hover:text-foreground" onClick={() => ed.setLevelTab("switches")}>and {others.length - 5} more…</button>}{!others.length && <span className="px-1 text-[11px] text-muted-foreground">Nothing else uses this switch.</span>}</div>}
  </FieldRow>;
}
function Links({ e, get, set, has, skipMessage = false, skipPath = false }: { e: Entry; get: Get; set: Set_; has: (f: string) => boolean; skipMessage?: boolean; skipPath?: boolean }) {
  const fields = LINKS.filter((f) => has(f) && !(e.kind === "path") && !(skipMessage && f === "MessageId") && !(skipPath && f === "CommonPath_ID")); if (!fields.length) return null; const used = fields.filter((f) => get(f).value >= 0).length, parts = e.zone.items("mappart"), paths = e.zone.items("path"), demos = e.zone.items("demo");
  const open = (label: string, run: () => void) => <button type="button" className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={run}>{label}</button>;
  const refs = (items: any[], id: string, title: (i: any) => string) => [[-1, "None"], ...items.map((i) => [i.row[id], `${title(i)} (${i.row[id]})`])] as [any, string][];
  return <Section title="Links" count={used} open={used > 0}>{fields.map((f) => {
    const v = get(f).value;
    if (f === "CommonPath_ID") { const p = paths.find((x: any) => x.row.l_id === v); return <Value key={f} f={f} e={e} get={get} set={set} choices={refs(paths, "l_id", (i) => ed.titleOf(i))} action={p && open("Show it", () => ed.select([p], { focus: true }))} />; }
    if (["MapParts_ID", "ParentID", "ParentId", "FollowId"].includes(f)) { const p = parts.find((x: any) => x.row.l_id === v); return <Value key={f} f={f} e={e} get={get} set={set} choices={parts.length ? refs(parts, "l_id", (i) => ed.titleOf(i)) : undefined} action={p && open("Show it", () => ed.select([p], { focus: true }))} />; }
    if (f === "DemoGroupId") { const p = demos.find((x: any) => x.row.l_id === v); return <Value key={f} f={f} e={e} get={get} set={set} choices={demos.length ? refs(demos, "l_id", (i) => i.row.DemoName || i.row.name) : undefined} action={p && open("Open it", () => ed.openCutscene(e.zone.name, p.row.TimeSheetName || p.row.DemoName))} />; }
    if (f === "CameraSetId" || f === "Camera_id") return <Value key={f} f={f} e={e} get={get} set={set} action={<>{f === "Camera_id" && open("New ID", () => set(f, freeCamera(e.zone, "s"), undefined, "New camera ID"))}{v >= 0 && open("Open it", () => ed.openCameraOf(e))}</>} />;
    if (f === "MessageId") return <Value key={f} f={f} e={e} get={get} set={set} action={v >= 0 && open("Open it", () => void openTalk(e))} />;
    return <Value key={f} f={f} e={e} get={get} set={set} />;
  })}</Section>;
}
function Others({ e, get, set, has, many }: { e: Entry; get: Get; set: Set_; has: (f: string) => boolean; many: boolean }) {
  const shown = new Set([...SWITCHES, ...LINKS, ...(OWN[e.kind] || []), "name"]), fields = e.table.fields.map((f: any) => f.name).filter((n: string) => !shown.has(n) && !PLACE.test(n) && !/^(Obj|path|point)_arg\d$/.test(n) && has(n));
  return <Section title="Other values">
    {fields.map((f: string) => <Value key={f} f={f} e={e} get={get} set={set} />)}
    {!many && <Button size="sm" variant="ghost" className="h-7 self-start text-xs" onClick={() => ed.openTable(e.table.doc.path, e.table.inner)}><Table2 />Open its table</Button>}
    <p className="m-0 text-[11px] text-muted-foreground">Zone: {zoneTitle(e.zone.name)}</p>
  </Section>;
}
