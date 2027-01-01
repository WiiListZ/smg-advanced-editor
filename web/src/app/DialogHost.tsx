import * as React from "react";
import { ed } from "./editor";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectBox } from "@/components/ui/select-box";
import { NumberField } from "./number-field";
import { dialogs, useDialogStack, type DialogEntry, type FormOptions } from "./dialogs-store";
import { HelpDialog, AboutDialog } from "@/views/HelpDialog";
import { ReleaseNotesDialog, UpdateOffer } from "./updates";
import { SettingsDialog } from "@/views/SettingsDialog";
import { BackupsDialog } from "@/views/BackupsDialog";
import { NewModDialog } from "@/views/NewModDialog";
import { ImportMod } from "@/views/mods/ImportMod";
import { ModsWindow } from "@/views/mods/ModsWindow";
import { WhichMod } from "@/views/WhichMod";
import { ExportDialog } from "@/views/ExportDialog";
import { ImportModelDialog } from "@/views/ImportModelDialog";
import { AudioImport, PictureCrop, RenameGalaxy } from "@/views/MediaDialogs";
import { SongEditor } from "@/views/audio/SongEditor";
import { GalaxySettings } from "@/views/GalaxySettings";
import { MoviesWindow } from "@/views/movies/MoviesWindow";
import { PickObject } from "@/views/level/PickObject";
import { AddObject } from "@/views/level/Catalogue";
import { AddByName } from "@/views/level/AddByName";
import { ObjectDatabase } from "@/views/level/ObjectDatabase";
import { RiivolutionDialog } from "@/views/RiivolutionDialog";
import { NewGalaxyDialog } from "@/views/NewGalaxy";
import { AddLanguage } from "@/views/AddLanguage";
import { ScreenLanguages } from "@/views/layout/ScreenLanguages";
import { NewWayDialog } from "@/views/gle/NewWay";
import { MissingModels } from "@/views/level/MissingModels";
import { GhostsWindow } from "@/views/level/Ghosts";
import { ObjectCollision } from "@/views/level/ObjectCollision";
import { FromCpp } from "@/views/code/FromCpp";
import { AddToPack, ImportPack, NewPack } from "@/views/code/Packs";
import { ExportScripts, ImportScripts } from "@/views/code/ScriptFiles";
import { NewScript } from "@/views/code/Scripts";
import { CutsceneBuilder } from "@/views/code/CutsceneBuilder";
import { StarsWindow } from "@/views/level/StarsWindow";
import { LightsWindow } from "@/views/level/LightsWindow";
import { SwitchesWindow } from "@/views/level/SwitchesWindow";
import { SkyWindow } from "@/views/level/SkyWindow";
import { AddZoneWindow } from "@/views/level/AddZoneWindow";
import { UniqueObject } from "@/views/models/Unique";
import { CollisionEditor } from "@/views/models/CollisionEditor";
import { TextureEditor } from "@/views/models/TextureEditor";
import { PhotoDialog, PictureEditor } from "@/views/PictureEditor";
import { PictureFile } from "@/views/files/PictureFile";
import { ObjectSoundsDialog } from "@/views/audio/ObjectSounds";
import { SoundPicker } from "@/views/audio/sounds";
import { TextureImport } from "@/views/models/Textures";
import { CameraTypeDialog, NewCameraDialog } from "@/views/level/camera-dials";

// bare: the window has its own button to close it.
const WINDOWS: Record<string, { size: string; bare?: boolean; body: (props: any) => React.ReactNode }> = {
  form: { size: "max-w-[480px]", body: (p) => <FormDialog {...p} /> },
  help: { size: "flex h-[min(860px,94vh)] max-w-[min(1180px,96vw)] flex-col overflow-hidden", body: (p) => <HelpDialog {...p} /> },
  releaseNotes: { size: "flex max-h-[82vh] max-w-2xl flex-col overflow-hidden", body: (p) => <ReleaseNotesDialog {...p} /> },
  updateOffer: { size: "flex max-h-[82vh] max-w-xl flex-col overflow-hidden", body: (p) => <UpdateOffer {...p} /> },
  about: { size: "max-w-[520px]", body: (p) => <AboutDialog {...p} /> },
  settings: { size: "flex max-h-[92vh] max-w-[720px] flex-col overflow-hidden", body: (p) => <SettingsDialog {...p} /> },
  backups: { size: "flex h-[min(760px,92vh)] max-w-[820px] flex-col overflow-hidden", body: (p) => <BackupsDialog {...p} /> },
  newMod: { size: "max-w-[600px]", body: (p) => <NewModDialog {...p} /> },
  mods: { size: "flex h-[min(680px,92vh)] max-w-[860px] flex-col overflow-hidden", body: (p) => <ModsWindow {...p} /> },
  importMod: { size: "max-w-[560px]", body: (p) => <ImportMod {...p} /> },
  whichMod: { size: "max-w-[620px]", body: (p) => <WhichMod {...p} /> },
  export: { size: "max-w-[620px]", body: (p) => <ExportDialog {...p} /> },
  audioImport: { size: "max-w-[640px]", body: (p) => <AudioImport {...p} /> },
  movies: { size: "flex h-[min(940px,95vh)] max-w-[min(1480px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <MoviesWindow {...p} /> },
  pictureCrop: { size: "max-w-[600px]", body: (p) => <PictureCrop {...p} /> },
  galaxySettings: { size: "flex h-[min(720px,92vh)] max-w-[min(1080px,96vw)] flex-col overflow-hidden", body: (p) => <GalaxySettings {...p} /> },
  stars: { size: "flex h-[min(780px,94vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", body: (p) => <StarsWindow {...p} /> },
  sky: { size: "flex h-[min(780px,94vh)] max-w-[min(1160px,96vw)] flex-col overflow-hidden", body: (p) => <SkyWindow {...p} /> },
  addZone: { size: "flex h-[min(700px,92vh)] max-w-[min(1060px,96vw)] flex-col overflow-hidden", body: (p) => <AddZoneWindow {...p} /> },
  lights: { size: "flex h-[min(860px,94vh)] max-w-[min(1200px,96vw)] flex-col overflow-hidden", body: (p) => <LightsWindow {...p} /> },
  switches: { size: "flex h-[min(780px,94vh)] max-w-[min(1080px,96vw)] flex-col overflow-hidden", body: (p) => <SwitchesWindow {...p} /> },
  renameGalaxy: { size: "max-w-[560px]", body: (p) => <RenameGalaxy {...p} /> },
  pickObject: { size: "flex h-[min(860px,93vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", body: (p) => <PickObject {...p} /> },
  addObject: { size: "flex h-[min(860px,93vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", body: (p) => <AddObject {...p} /> },
  addByName: { size: "flex h-[min(620px,92vh)] max-w-[840px] flex-col overflow-hidden", body: (p) => <AddByName {...p} /> },
  newGalaxy: { size: "flex max-h-[92vh] max-w-[min(1080px,96vw)] flex-col overflow-hidden", body: (p) => <NewGalaxyDialog {...p} /> },
  screenLanguages: { size: "max-w-[620px]", body: (p) => <ScreenLanguages {...p} /> },
  addLanguage: { size: "max-w-[560px]", body: (p) => <AddLanguage {...p} /> },
  newWay: { size: "max-w-[600px]", body: (p) => <NewWayDialog {...p} /> },
  ghosts: { size: "flex h-[min(720px,92vh)] max-w-[min(1000px,96vw)] flex-col overflow-hidden", body: (p) => <GhostsWindow {...p} /> },
  missingModels: { size: "max-w-[560px]", body: (p) => <MissingModels {...p} /> },
  riivolution: { size: "flex h-[min(860px,94vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", bare: true, body: (p) => <RiivolutionDialog {...p} /> },
  cameraType: { size: "max-w-[720px]", body: (p) => <CameraTypeDialog {...p} /> },
  newCamera: { size: "max-w-[720px]", body: (p) => <NewCameraDialog {...p} /> },
  textures: { size: "flex h-screen max-w-[min(1760px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <TextureEditor {...p} /> },
  collision: { size: "flex h-screen max-w-[min(1760px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <CollisionEditor {...p} /> },
  galaxyPicture: { size: "flex h-[min(800px,94vh)] max-w-[min(1440px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <PictureEditor {...p} /> },
  pictureFile: { size: "flex h-[min(860px,94vh)] max-w-[min(1440px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <PictureFile {...p} /> },
  song: { size: "flex h-[min(600px,94vh)] max-w-[min(1360px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <SongEditor {...p} /> },
  objectSounds: { size: "flex h-[min(900px,95vh)] max-w-[min(1440px,97vw)] flex-col gap-0 overflow-hidden p-0", bare: true, body: (p) => <ObjectSoundsDialog {...p} /> },
  pickSound: { size: "flex h-[min(760px,92vh)] max-w-[620px] flex-col overflow-hidden", body: (p) => <SoundPicker {...p} /> },
  photo: { size: "max-w-[min(1180px,96vw)]", body: (p) => <PhotoDialog {...p} /> },
  textureImport: { size: "max-w-[560px]", body: (p) => <TextureImport {...p} /> },
  newScript: { size: "flex max-h-[92vh] max-w-[920px] flex-col overflow-hidden", body: (p) => <NewScript {...p} /> },
  cutsceneBuilder: { size: "flex h-[min(860px,94vh)] max-w-[min(1180px,96vw)] flex-col overflow-hidden", body: (p) => <CutsceneBuilder {...p} /> },
  importScripts: { size: "flex max-h-[88vh] max-w-[640px] flex-col overflow-hidden", body: (p) => <ImportScripts {...p} /> },
  newPack: { size: "flex max-h-[88vh] max-w-[600px] flex-col overflow-hidden", body: (p) => <NewPack {...p} /> },
  addToPack: { size: "flex max-h-[88vh] max-w-[520px] flex-col overflow-hidden", body: (p) => <AddToPack {...p} /> },
  importPack: { size: "flex max-h-[90vh] max-w-[680px] flex-col overflow-hidden", body: (p) => <ImportPack {...p} /> },
  exportScripts: { size: "flex max-h-[88vh] max-w-[600px] flex-col overflow-hidden", body: (p) => <ExportScripts {...p} /> },
  fromCpp: { size: "flex h-[min(880px,94vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", body: (p) => <FromCpp {...p} /> },
  uniqueObject: { size: "max-w-[540px]", body: (p) => <UniqueObject {...p} /> },
  objectCollision: { size: "max-w-[600px]", body: (p) => <ObjectCollision {...p} /> },
  objectDatabase: { size: "flex h-[min(880px,94vh)] max-w-[min(1240px,96vw)] flex-col overflow-hidden", body: (p) => <ObjectDatabase {...p} /> },
  importModel: { size: "flex h-[min(860px,94vh)] max-w-[min(1160px,96vw)] flex-col overflow-hidden", body: (p) => <ImportModelDialog {...p} /> },
};
/** Windows that change the game while they are open, as the tools do: leaving one asks about what was changed in it. */
const EDITORS = new Set(["textures", "collision", "galaxyPicture", "pictureFile", "song", "galaxySettings", "stars", "sky", "lights", "ghosts", "objectSounds"]);
export function DialogHost() { return <>{useDialogStack().map((d) => <OneDialog key={d.id} entry={d} />)}</>; }

class Boundary extends React.Component<{ close: () => void; children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error("A window stopped working:", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <><DialogHeader><DialogTitle>This window stopped working</DialogTitle><DialogDescription>The mod is unchanged.</DialogDescription></DialogHeader><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border p-2 font-mono text-[11px]">{this.state.error.message}</pre><DialogFooter><Button onClick={this.props.close}>Close</Button></DialogFooter></>;
  }
}
function OneDialog({ entry }: { entry: DialogEntry }) {
  // A dialog can ask before it closes: it puts a question into `guard`. An editor that closes by itself, to go on somewhere else, gives a value.
  const works = EDITORS.has(entry.kind), mark = React.useRef<any>(null); if (works) mark.current ??= ed.markWork();
  const shut = (v: any = null) => dialogs.close(entry.id, v), p = entry.props, guard = entry.guard, leave = async () => { if (guard.current && !(await guard.current())) return; if (!works || await ed.mayLeaveSince(mark.current)) shut(); }, close = works ? (v?: any) => (v ? shut(v) : void leave()) : shut;
  if (entry.kind === "confirm" || entry.kind === "alert") return (
    <AlertDialog open={!entry.closing} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{p.title}</AlertDialogTitle><AlertDialogDescription className={p.description ? "whitespace-pre-line [overflow-wrap:anywhere]" : "sr-only"}>{p.description || p.title}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          {entry.kind === "confirm" && <AlertDialogCancel onClick={() => close(false)}>{p.cancelLabel || "Cancel"}</AlertDialogCancel>}
          {p.otherLabel && <AlertDialogAction className="bg-secondary text-secondary-foreground hover:bg-secondary/80" onClick={() => close("other")}>{p.otherLabel}</AlertDialogAction>}
          <AlertDialogAction destructive={p.destructive} onClick={() => close(true)}>{p.confirmLabel || "OK"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  const w = WINDOWS[entry.kind]; if (!w) return null;
  return <Dialog open={!entry.closing} onOpenChange={(o) => { if (!o) void leave(); }}><DialogContent className={w.size} hideClose={w.bare} aria-describedby={undefined}><Boundary close={close}>{w.body({ ...p, close, guard })}</Boundary></DialogContent></Dialog>;
}
function FormDialog({ close, ...opts }: FormOptions & { close: (v: any) => void }) {
  const [values, setValues] = React.useState<Record<string, any>>(() => Object.fromEntries(opts.fields.map((f) => [f.key, f.value])));
  const set = (k: string, v: any) => setValues((s) => ({ ...s, [k]: v }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); close(values); }} className="flex flex-col gap-4">
      <DialogHeader><DialogTitle>{opts.title}</DialogTitle>{opts.description && <DialogDescription>{opts.description}</DialogDescription>}</DialogHeader>
      <div className="flex flex-col gap-3">
        {opts.fields.filter((f) => !f.visible || f.visible(values)).map((f) => (
          <div key={f.key} className="grid grid-cols-[1fr_220px] items-center gap-x-4 gap-y-1">
            <Label className="text-[13px] text-foreground">{f.label}</Label>
            {f.type === "switch" ? <Switch checked={!!values[f.key]} onCheckedChange={(v) => set(f.key, v)} className="justify-self-end" />
              : f.type === "select" ? <SelectBox value={String(values[f.key])} onChange={(e) => set(f.key, e.target.value)} className="w-full">{f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox>
              : f.type === "number" ? <NumberField aria-label={f.label} value={Number(values[f.key]) || 0} min={f.min} max={f.max} step={f.step ?? 1} onValue={(n) => set(f.key, n)} />
              : <Input aria-label={f.label} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} />}
            {f.hint && <p className="col-span-2 m-0 text-xs text-muted-foreground">{f.hint}</p>}
          </div>
        ))}
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={() => close(null)}>Cancel</Button><Button type="submit">{opts.confirmLabel || "OK"}</Button></DialogFooter>
    </form>
  );
}
