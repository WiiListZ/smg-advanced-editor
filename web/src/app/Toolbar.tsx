// The row of tools under the menus: history, moving, adding, what is shown, files.
import * as React from "react";
import { ArrowDownToLine, BrickWall, Camera, ChevronDown, CircleHelp, Compass, Flag, Gamepad2, Layers, Layers3, Magnet, Maximize2, MousePointer2, Mountain, Move, MoveDown, Orbit, Pause, Play, Plus, Redo2, RotateCw, Save, Scale3d, ScanSearch, Settings, Star, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { TOOL_HELP } from "../../js/data/help.js";
import { zoneTitle } from "../../js/core/names.js";
import { AddMenuItems } from "./TitleBar";
import { ed, useEditor, KINDS } from "./editor";
import { starTint } from "./stars";
import { HOLE_COLOR } from "../../js/data/colors.js";
import { Hint, KIND_ICON } from "./common";
import { dialogs } from "./dialogs-store";
import { copyCameraCoords, playInDolphin } from "./commands";

const tip = (key: string) => { const [title, text, shortcut] = (TOOL_HELP as any)[key]; return { title, text, shortcut }; };
const MOVE_STEPS = [0, 10, 50, 100, 500, 1000];
const ROT_STEPS = [0, 5, 15, 45, 90];

// A rounded container that groups related controls, like the toolbars of most editors.
function Cluster({ children, id, className }: { children: React.ReactNode; id?: string; className?: string }) {
  return <div data-group={id} className={cn("flex items-center gap-0.5 rounded-lg border bg-muted/40 p-0.5", className)}>{children}</div>;
}
function IconButton({ tipKey, onClick, disabled, children, text }: { tipKey: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; text?: string }) {
  return <Hint {...tip(tipKey)} {...(text ? { text } : {})}><Button variant="ghost" size="icon" aria-label={tip(tipKey).title} className="size-8 text-muted-foreground hover:text-foreground" disabled={disabled} onClick={onClick}>{children}</Button></Hint>;
}
const small = "size-7 text-muted-foreground hover:text-foreground";
const pickButton = "h-7 min-w-14 max-w-32 shrink gap-1.5 px-2 text-xs data-[state=open]:bg-background data-[state=open]:shadow-sm @[1500px]:max-w-44 @[1750px]:max-w-56";

export function Toolbar() {
  useEditor();
  const v = ed.viewport, h = ed.game.history, stage = ed.stage, stars = stage.scenarios?.rows || [], s = ed.snap, snapping = s.move > 0 || s.turn > 0 || s.ground;
  const star = stars.find((r: any) => r.ScenarioNo === ed.scenario);
  return (
    <div className="@container shrink-0 border-b bg-sidebar"><div className="flex h-12 items-center gap-1.5 overflow-x-auto px-2 @[1500px]:gap-2" data-toolbar>
      <div className="flex items-center" data-group="history">
        <IconButton tipKey="undo" disabled={!h.undoStack.length} onClick={() => ed.undo()} text={h.undoStack.length ? `Undo "${h.top.label}".` : "Nothing to undo yet."}><Undo2 /></IconButton>
        <IconButton tipKey="redo" disabled={!h.redoStack.length} onClick={() => ed.redo()} text={h.redoStack.length ? `Redo "${h.redoStack.at(-1).label}".` : "Nothing to redo."}><Redo2 /></IconButton>
      </div>
      <Separator orientation="vertical" className="h-6" />

      <Cluster id="transform">
        <ToggleGroup type="single" value={ed.mode} onValueChange={(m) => m && ed.setMode(m)} className="gap-0.5 bg-transparent p-0">
          {([["select", MousePointer2, "Select"], ["translate", Move, "Move"], ["rotate", RotateCw, "Rotate"], ["scale", Scale3d, "Scale"]] as const).map(([m, Icon, label]) => (
            <Hint key={m} wrap {...tip(m)}><ToggleGroupItem value={m} aria-label={label} className="h-7 gap-1.5 px-2 text-xs @[1500px]:px-2.5"><Icon /> <span className="hidden @[1080px]:inline">{label}</span></ToggleGroupItem></Hint>
          ))}
        </ToggleGroup>
        <Separator orientation="vertical" className="mx-0.5 h-5" />
        <DropdownMenu>
          <Hint wrap title="Snapping" text="Move and rotate in exact steps, and keep things on the ground while moving them.">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Snapping" className={cn("h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground", snapping && "bg-background text-foreground shadow-sm")}>
                <Magnet className={cn(snapping && "text-sky-400")} />
                {snapping ? [s.move && `${s.move}`, s.turn && `${s.turn}°`, s.ground && "ground"].filter(Boolean).join(" · ") : "Snap"}
                <ChevronDown className="!size-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Move step</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={String(s.move)} onValueChange={(x) => ed.setSnap({ move: Number(x) })}>{MOVE_STEPS.map((x) => <DropdownMenuRadioItem key={x} value={String(x)}>{x ? `${x} units` : "Free"}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Rotation step</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={String(s.turn)} onValueChange={(x) => ed.setSnap({ turn: Number(x) })}>{ROT_STEPS.map((x) => <DropdownMenuRadioItem key={x} value={String(x)}>{x ? `${x}°` : "Free"}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={s.ground} onCheckedChange={(x) => ed.setSnap({ ground: !!x })}><ArrowDownToLine /> Stick to ground</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={v?.space === "world"} onCheckedChange={(x) => { v?.setSpace(x ? "world" : "local"); ed.notify(); }}><Compass /> Arrows along the galaxy's axes</DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Cluster>

      <div className="flex items-center gap-1" data-group="create">
        <DropdownMenu>
          <Hint wrap {...tip("add")}>
            <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" data-add className="h-8 gap-1.5 border border-border/70 bg-muted/40 pl-2 pr-1.5 text-xs font-medium hover:bg-accent data-[state=open]:bg-accent"><Plus className="text-primary" /> Add <ChevronDown className="!size-3 text-muted-foreground" /></Button></DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="start" className="w-60"><AddMenuItems Item={DropdownMenuItem} Separator={DropdownMenuSeparator} Shortcut={DropdownMenuShortcut} /></DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex-1" />

      {/* Which star and which zone are shown */}
      <Cluster id="shown" className="min-w-0 shrink">
        {stars.length > 0 && <DropdownMenu>
          <Hint wrap title="Star shown" text="Every star switches layers of the galaxy on and off. This shows the galaxy as it is in one of them.">
            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" data-star className={pickButton}><Star style={{ color: starTint(star?.ScenarioNo || 0) }} /><span className="truncate">{star ? ed.starTitle(stage.name, star.ScenarioNo) : "All layers"}</span><ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto"><DropdownMenuRadioGroup value={String(ed.scenario)} onValueChange={(x) => ed.setScenario(Number(x))}>
            {stars.map((r: any) => <DropdownMenuRadioItem key={r.ScenarioNo} value={String(r.ScenarioNo)}><Star className="fill-current" style={{ color: starTint(r.ScenarioNo) }} />{r.ScenarioNo}. {ed.starTitle(stage.name, r.ScenarioNo)}</DropdownMenuRadioItem>)}
            <DropdownMenuSeparator /><DropdownMenuRadioItem value="0">All layers at once</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup></DropdownMenuContent>
        </DropdownMenu>}
        {stage.zones.size > 1 && <DropdownMenu>
          <Hint wrap title="Zone shown" text="The whole galaxy, or one zone alone. New things go into the zone shown alone.">
            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className={cn(pickButton, v?.isolated && "bg-background shadow-sm")}><Layers3 /><span className="truncate">{v?.isolated ? zoneTitle(v.isolated) : "Whole galaxy"}</span><ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto"><DropdownMenuRadioGroup value={v?.isolated || ""} onValueChange={(x) => ed.editZone(x || null)}>
            <DropdownMenuRadioItem value="">Whole galaxy</DropdownMenuRadioItem><DropdownMenuSeparator /><DropdownMenuLabel>Only one zone</DropdownMenuLabel>{[...stage.zones.keys()].map((z: string) => <DropdownMenuRadioItem key={z} value={z}>{zoneTitle(z)}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup></DropdownMenuContent>
        </DropdownMenu>}
        <DropdownMenu>
          <Hint wrap title="Kinds shown" text="Which kinds of things are drawn in the view."><DropdownMenuTrigger asChild><Button variant="ghost" size="sm" data-show className={cn(pickButton, "shrink-0")}>Show <ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger></Hint>
          <DropdownMenuContent align="end" className="w-56">{Object.entries(KINDS).map(([k, info]) => { const Icon = KIND_ICON[k]; return <DropdownMenuCheckboxItem key={k} checked={!!v?.show[k]} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => ed.setShow(k, !!on)}><Icon style={{ color: info.color }} /> {info.many}</DropdownMenuCheckboxItem>; })}<DropdownMenuSeparator /><DropdownMenuCheckboxItem data-gravity-arrows checked={ed.settings.gravityArrows !== false} disabled={!v?.show.gravity} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => { void ed.saveSettings({ gravityArrows: !!on }); ed.applyViewSettings(); }}><MoveDown style={{ color: KINDS.gravity.color }} /> Gravity arrows</DropdownMenuCheckboxItem><DropdownMenuCheckboxItem data-hole-areas checked={ed.settings.holeAreas !== false} disabled={!v?.show.object} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => { void ed.saveSettings({ holeAreas: !!on }); ed.applyViewSettings(); }}><Orbit style={{ color: HOLE_COLOR }} /> Reach of black holes</DropdownMenuCheckboxItem>
            <DropdownMenuSeparator /><DropdownMenuCheckboxItem checked={!!v?.showSky} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => { v.showSky = !!on; v.layout(); ed.notify(); }}>Sky</DropdownMenuCheckboxItem><DropdownMenuCheckboxItem checked={!!v?.showGrid} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => { v.showGrid = !!on; v.dirty = true; ed.notify(); }}>Grid</DropdownMenuCheckboxItem></DropdownMenuContent>
        </DropdownMenu>
      </Cluster>

      <Cluster id="view">
        <Hint wrap {...tip("display")}>
          <ToggleGroup type="single" value={ed.view} onValueChange={(x) => x && ed.setView(x)} className="gap-0.5 bg-transparent p-0">
            {([["models", Mountain, "Model"], ["collision", BrickWall, "Collision"], ["both", Layers, "Both"]] as const).map(([x, Icon, label]) => <ToggleGroupItem key={x} value={x} aria-label={label} className="h-7 gap-1.5 px-2 text-xs"><Icon /> <span className="hidden @[1680px]:inline">{label}</span></ToggleGroupItem>)}
          </ToggleGroup>
        </Hint>
        <Separator orientation="vertical" className="mx-0.5 h-5" />
        <Hint wrap {...tip("anim")} text={`${ed.playing ? "Playing" : "Paused"}. ${TOOL_HELP.anim[1]}`}>
          <Toggle size="sm" pressed={ed.playing} onPressedChange={(on) => ed.setPlaying(on)} aria-label="Animations" className="h-7 px-2 data-[state=on]:bg-background data-[state=on]:text-emerald-400 data-[state=on]:shadow-sm">{ed.playing ? <Pause /> : <Play />}</Toggle>
        </Hint>
        <Hint {...tip("top")}><Button variant="ghost" size="icon" aria-label="Top view" className={small} onClick={() => v?.topView()}><ScanSearch /></Button></Hint>
        <Hint {...tip("frame")}><Button variant="ghost" size="icon" aria-label="Go to the start" className={small} onClick={() => v?.frameAll()}><Maximize2 /></Button></Hint>
        <Hint title="Copy camera coordinates" text="Copies the current 3D camera position vec(x, y, z) to the clipboard."><Button variant="ghost" size="icon" aria-label="Copy camera coordinates" data-copy-camera className={small} disabled={!v} onClick={() => void copyCameraCoords("vec")}><Camera /></Button></Hint>
        <Hint {...tip("play")}><Button variant="ghost" size="icon" aria-label="Play in Dolphin" className={small} onClick={() => void playInDolphin()}><Gamepad2 /></Button></Hint>
      </Cluster>

      <Separator orientation="vertical" className="h-6" />

      <div className="flex items-center gap-1" data-group="file">
        <Hint title="Galaxy settings" text="Preview picture, names and music of this galaxy.">
          <Button variant="ghost" size="sm" onClick={() => void dialogs.open("galaxySettings")} aria-label="Galaxy settings" id="galaxy-settings-button" className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"><Flag /> <span className="hidden @[1320px]:inline">Galaxy settings</span>{stars.length > 0 && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-foreground">{stars.length} {stars.length === 1 ? "star" : "stars"}</span>}</Button>
        </Hint>
        <IconButton tipKey="help" onClick={() => void dialogs.open("help")}><CircleHelp /></IconButton>
        <Hint title="Settings" text="3D view, camera, language and game file options. Changes are saved automatically." shortcut="Ctrl+,"><Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-foreground" onClick={() => void dialogs.open("settings")} aria-label="Settings"><Settings /></Button></Hint>
        <Hint {...tip("save")}><Button size="sm" variant="secondary" className="relative h-8 gap-1.5 px-3" onClick={() => void ed.save()}><Save /> Save{ed.game.dirty && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-sky-400 ring-2 ring-sidebar" />}</Button></Hint>
      </div>
    </div></div>
  );
}
