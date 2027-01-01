// Every option of the editor, explained beside its control. A change counts at once.
import * as React from "react";
import { FolderOpen, History, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LanguageBox } from "@/app/language-box";
import { Switch } from "@/components/ui/switch";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { SectionTitle } from "@/app/common";
import { NumberField } from "@/app/number-field";
import { DiscordStatus } from "@/app/discord-activity";
import { FileTypes } from "@/app/file-types";
import { APP_VERSION, UpdateControls } from "@/app/updates";
import { api } from "../../js/api.js";
import { DEFAULTS, SETTINGS_HELP } from "../../js/data/help.js";

const GROUPS = [...new Set(Object.values(SETTINGS_HELP).map((x) => x[0]))];
export function SettingsDialog({ close }: { close: (v?: any) => void }) {
  useEditor(); const get = (k: string) => ed.settings[k] ?? (DEFAULTS as any)[k], set = (patch: any) => { void ed.saveSettings(patch); ed.applyViewSettings(); };
  const toggle = (k: string) => <Switch aria-label={(SETTINGS_HELP as any)[k][1]} data-setting={k} checked={get(k) !== false} onCheckedChange={async (on) => {
    if (k === "keepBackups" && !on && !(await dialogs.confirm({ title: "Turn off automatic backups?", description: "Future saves and edits will overwrite or delete files without making a backup first. Existing backups stay in place.", confirmLabel: "Turn off backups" }))) return;
    set({ [k]: on }); if (k === "animations") ed.setPlaying(on); if (k === "objectNames") void ed.readDatabase();
  }} />;
  const number = (k: string, min: number, max: number, step: number) => <NumberField aria-label={(SETTINGS_HELP as any)[k][1]} value={Number(get(k))} min={min} max={max} step={step} onValue={(v) => set({ [k]: v })} />;
  const CONTROL: Record<string, () => React.ReactNode> = {
    objectDetails: () => toggle("objectDetails"), showDescriptions: () => toggle("showDescriptions"), askUnique: () => toggle("askUnique"), dragToMove: () => toggle("dragToMove"), alignToSurface: () => toggle("alignToSurface"), hideCursor: () => toggle("hideCursor"), animations: () => toggle("animations"), viewHints: () => toggle("viewHints"), gravityArrows: () => toggle("gravityArrows"), holeAreas: () => toggle("holeAreas"), pathHandles: () => toggle("pathHandles"), showGizmo: () => toggle("showGizmo"), highlightSelected: () => toggle("highlightSelected"), highlightHover: () => toggle("highlightHover"), highlightLines: () => toggle("highlightLines"), highlightFill: () => toggle("highlightFill"), previews: () => toggle("previews"), objectNames: () => toggle("objectNames"),
    discordActivity: () => <span className="flex items-center gap-2.5"><DiscordStatus />{toggle("discordActivity")}</span>,
    lineWidth: () => number("lineWidth", 1, 8, 0.5), fov: () => number("fov", 20, 100, 5), flySpeed: () => number("flySpeed", 0.1, 10, 0.1), lookSpeed: () => number("lookSpeed", 0.1, 4, 0.1),
    language: () => (ed.languages.length ? <LanguageBox className="w-full" aria-label="Language of the game text" value={ed.language || ""} onChange={(l) => void ed.setLanguage(l)} /> : <span className="text-xs text-muted-foreground">Open a game first</span>),
    keepApart: () => <Switch aria-label={SETTINGS_HELP.keepApart[1]} data-setting="keepApart" checked={!ed.direct} disabled={ed.solo} onCheckedChange={(on) => void ed.setKeepApart(on)} />,
    fileTypes: () => <FileTypes />,
    keepBackups: () => <span className="flex items-center gap-2.5"><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void dialogs.open("backups")}><History /> Backups…</Button>{toggle("keepBackups")}</span>,
    backupsKept: () => number("backupsKept", 1, 1000, 5),
    backupsMaxMb: () => number("backupsMaxMb", 100, 100000, 256),
    askObjectData: () => toggle("askObjectData"), newWindows: () => toggle("newWindows"), askOnLeave: () => toggle("askOnLeave"), openLast: () => toggle("openLast"),
    objectData: () => { const id = ed.game?.id || ed.base?.id, at = ed.spareOf(id); return <span className="flex w-full min-w-0 items-center gap-1"><Button variant="secondary" data-object-data className="min-w-0 flex-1 justify-start" title={at || undefined} onClick={async () => { const n = await ed.setObjectData(); if (n) toast.success(`${n.toLocaleString("en")} models found`); }}><FolderOpen /><span className="truncate">{at ? at.split(/[\\/]/).slice(-2).join("/") : "Choose…"}</span></Button>{at && <Button size="icon" variant="ghost" aria-label="Do not use this folder" title="Do not use this folder" onClick={() => void ed.setObjectData("")}><X /></Button>}</span>; },
    dolphin: () => <span className="flex w-full min-w-0 items-center gap-1"><Button variant="secondary" className="min-w-0 flex-1 justify-start" title={get("dolphin") || undefined} onClick={async () => { const p = await api.openFile([{ name: "Dolphin", extensions: ["exe"] }], "Choose Dolphin"); if (p) set({ dolphin: p }); }}><FolderOpen /><span className="truncate">{get("dolphin") ? get("dolphin").split(/[\\/]/).slice(-2).join("/") : "Choose…"}</span></Button>{get("dolphin") && <Button size="icon" variant="ghost" aria-label="Look for it automatically" onClick={() => set({ dolphin: "" })}><X /></Button>}</span>,
  };
  return <>
    <DialogHeader><DialogTitle>Settings</DialogTitle><DialogDescription>Changes are saved at once.</DialogDescription></DialogHeader>
    <div className="flex min-h-0 flex-col gap-2 overflow-y-auto pr-1">
      <SectionTitle>Version</SectionTitle>
      <div className="space-y-2 rounded-lg border bg-muted/20 px-4 py-3" data-settings-version>
        <div className="text-[13px] font-medium">SMG Advanced Editor {ed.info.version || APP_VERSION}</div>
        <UpdateControls />
      </div>
      {GROUPS.map((g) => <React.Fragment key={g}><SectionTitle>{g}</SectionTitle>
        {Object.entries(SETTINGS_HELP).filter(([, x]) => x[0] === g).map(([k, [, label, text]]) => (
          <div key={k} className="grid grid-cols-[1fr_210px] items-center gap-6 rounded-lg border bg-muted/20 px-4 py-3"><div><div className="text-[13px] font-medium">{label}</div><p className="m-0 mt-0.5 text-xs leading-relaxed text-muted-foreground">{text}</p></div><div className="flex min-w-0 justify-end">{CONTROL[k]()}</div></div>
        ))}</React.Fragment>)}
    </div>
    <DialogFooter><Button variant="ghost" className="mr-auto" onClick={async () => { await ed.setKeepApart(false); const { keepApart: _, ...rest } = DEFAULTS; set(rest); ed.setPlaying(true); void ed.readDatabase(); }}>Reset to defaults</Button><Button onClick={() => close(true)}>Close</Button></DialogFooter>
  </>;
}
