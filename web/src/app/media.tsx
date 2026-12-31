// The picture, the names and the music of each galaxy, as the game's own files hold them, with the
// menus that change them. Used by "Worlds and galaxies" and by the galaxy's settings.
import * as React from "react";
import { Camera, ChevronDown, Copy, FileAudio, FileImage, Headphones, Image as ImageIcon, ImageDown, ListMusic, Mountain, Music as MusicIcon, Paintbrush, RotateCcw, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { api, disk } from "../../js/api.js";
import { Music, trackTitle } from "../../js/core/music.js";
import * as info from "../../js/core/galaxy-info.js";
import { parseRARC } from "../../js/formats/rarc.js";
import { parseBCSV } from "../../js/formats/bcsv.js";
import { ed, useEditor } from "./editor";
import { dialogs } from "./dialogs-store";
import { usePreview } from "./previews";
import { player, usePlayer } from "./player";
import { songText } from "./songs";

type Media = { game: any; pictures: any; music: any; original: { rows: any[]; stages: any[] } | null };
let media: Media | null = null, loading: Promise<void> | null = null; const listeners = new Set<() => void>(); let version = 0;
const emit = () => { version++; for (const f of [...listeners]) f(); };
async function load(game: any) {
  const pictures = await game.archive(info.PICTURES).catch(() => null), music = await new Music(game).load().catch((e: any) => { console.warn("Music", e); return null; }); await music?.beside.load();
  let original = null; if (music?.scenario) { const raw = await game.readOriginal("AudioRes/Info/StageBgmInfo.arc"), files = raw ? parseRARC(raw).files : [], rows = (n: string) => { const f = files.find((x: any) => x.path.toLowerCase() === n); return f ? parseBCSV(f.data).rows : []; }; original = { rows: rows("scenariobgminfo.bcsv"), stages: rows("stagebgminfo.bcsv") }; }
  media = { game, pictures, music, original }; loading = null; emit();
}
/** The pictures and the music of the open game, or null while they are being read. */
export function useMedia(): Media | null {
  useEditor(); React.useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version);
  const game = ed.game; React.useEffect(() => { if (game && media?.game !== game && !loading) loading = load(game); });
  return media?.game === game ? media : null;
}

// ---- Pictures
const urls = new WeakMap<Uint8Array, string>();
export function toCanvas(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0); return c; }
function officialUrl(m: Media | null, name: string): string | null {
  if (!m?.pictures) return null; const f = m.pictures.files.find((x: any) => x.path.split("/").pop().toLowerCase() === `${name.toLowerCase()}.bti`); if (!f) return null;
  if (!urls.has(f.data)) { const p = info.readPicture(m.pictures, name)!; urls.set(f.data, toCanvas(p.rgba, p.width, p.height).toDataURL()); } return urls.get(f.data)!;
}
export const officialPicture = (name: string) => officialUrl(media, name);
/** The game's own picture of a galaxy; scenes without one get a picture of the real place. */
export function useGalaxyPicture(name: string | null): { url: string | null; official: boolean } {
  const m = useMedia(), own = name ? officialUrl(m, name) : null, drawn = usePreview("galaxy", name && m && !own ? name : null);
  return { url: own || drawn, official: !!own };
}
/** The picture of a galaxy behind a row, fading out towards the text. */
export function Backdrop({ name }: { name: string }) {
  const { url } = useGalaxyPicture(name);
  return <div className="pointer-events-none absolute inset-0" style={{ maskImage: "linear-gradient(to right, transparent 15%, rgb(0 0 0 / 35%) 45%, rgb(0 0 0 / 95%))" }}>{url && <img src={url} alt="" draggable={false} data-official-picture={name} className="size-full object-cover" />}</div>;
}
export async function pickImage(): Promise<ImageBitmap | null> {
  const p = await api.openFile([{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }], "Choose a picture"); if (!p) return null;
  const d = await disk.read(p); if (!d) return null; return createImageBitmap(new Blob([d]));
}
/** Anything can be changed as soon as a game is open: a mod is asked for when it is time to save. */
export const needMod = () => { if (ed.game) return true; toast("Open a game first"); return false; };
export async function replacePicture(name: string, image?: ImageBitmap | HTMLCanvasElement | null) {
  if (!needMod() || !media?.pictures) return; try { image ??= await pickImage(); } catch { toast.error("This picture cannot be read"); return; } if (!image) return;
  const c = await dialogs.open<HTMLCanvasElement>("pictureCrop", { image, name }); if (!c) return;
  info.setPicture(ed.game, media.pictures, name, new Uint8Array(c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data)); toast.success(`New picture for ${ed.galaxyTitle(name)}`, { description: "Save to keep it." });
}
export async function savePicture(name: string) { const p = info.readPicture(media!.pictures, name); if (!p) return; const path = await api.saveFile(`${name}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save the picture"); if (!path) return; const b = await new Promise<Blob | null>((r) => toCanvas(p.rgba, p.width, p.height).toBlob(r, "image/png")); if (b) { await disk.write(path, new Uint8Array(await b.arrayBuffer())); toast.success("Picture saved"); } }
/** The window where the picture of a galaxy is painted. */
export const editPicture = (name: string) => { if (needMod()) void dialogs.open("galaxyPicture", { name }); };
const menuButton = "h-7 max-w-full justify-start gap-1.5 bg-background/75 px-2 text-xs font-normal";
export function PictureMenu({ name, className }: { name: string; className?: string }) {
  const m = useMedia(), has = !!m?.pictures && info.hasPicture(m.pictures, name), changed = useChanges(name).picture;
  return (
    <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" className={cn(menuButton, className)} data-picture-menu={name} disabled={!m?.pictures}><ImageIcon className="text-sky-300" /><span className="truncate">{changed ? "Picture: changed" : has ? "Picture: original" : "No picture in the game"}</span><ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuItem data-edit-picture onSelect={() => editPicture(name)}><Paintbrush />Edit the picture…</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void replacePicture(name)}><FileImage />Picture file…</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void import("@/views/PictureEditor").then((x) => x.takePhoto(name))}><Camera />Take a photo of the galaxy…</DropdownMenuItem>
        <DropdownMenuItem disabled={ed.stage?.name !== name || !ed.viewport} onSelect={() => void replacePicture(name, ed.viewport.screenshot(1024, 288))}><Mountain />What the 3D view shows{ed.stage?.name !== name ? " (open it first)" : ""}</DropdownMenuItem>
        <DropdownMenuSub><DropdownMenuSubTrigger><Copy />Picture of another galaxy</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] overflow-y-auto">{ed.galaxyOrder().filter((n) => n !== name && m?.pictures && info.hasPicture(m.pictures, n)).map((n) => <DropdownMenuItem key={n} onSelect={() => { if (!needMod()) return; const p = info.readPicture(m!.pictures, n)!; info.setPicture(ed.game, m!.pictures, name, p.rgba); }}><img src={officialUrl(m, n)!} alt="" className="h-5 w-[71px] rounded-sm object-cover" />{ed.galaxyTitle(n)}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!has} onSelect={() => void savePicture(name)}><ImageDown />Save as PNG…</DropdownMenuItem>
        <DropdownMenuItem disabled={!changed} onSelect={() => void info.restorePicture(ed.game, m!.pictures, name)}><RotateCcw />Original picture</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>
  );
}

// ---- Music
/** star 0: the whole galaxy, but for the stars in except. extra: the place of a track that something inside the galaxy starts. */
export interface Place { stage: string; star?: number; except?: number[]; extra?: number }
/** Where a track is heard: first where it is the music of a whole galaxy. Galaxies that are only named in the tables are left out. */
export function placesOf(m: Media | null, id: string | null): Place[] {
  if (!id || !m?.music) return []; const known = new Set([...ed.stages.galaxies, ...ed.stages.zones].map((s) => s.name)), order = ed.galaxyOrder(), at = (n: string) => { const i = order.indexOf(n); return i < 0 ? 999 : i; }, kind = (p: Place) => (p.extra !== undefined ? 2 : p.star ? 1 : 0);
  return (m.music.placesOf(id) as Place[]).filter((p) => known.has(p.stage) || ed.game.docs.has(`stagedata/${p.stage}/${p.stage}scenario.arc`.toLowerCase())).sort((a, b) => kind(a) - kind(b) || at(a.stage) - at(b.stage));
}
/** Which galaxies play a track, in a few words; all: every one of them. */
export function trackNote(m: Media | null, id: string | null, all = false) {
  if (!id || !m?.music) return ""; const seen = new Map<string, Place>(); for (const p of placesOf(m, id)) if (!seen.has(p.stage)) seen.set(p.stage, p);
  const u = [...seen.values()].map((p) => `${ed.galaxyTitle(p.stage)}${p.extra !== undefined ? " (extra track)" : p.star ? ` (star ${p.star})` : ""}`); return u.length ? u.slice(0, all ? undefined : 2).join(", ") + (u.length > 2 && !all ? ` +${u.length - 2}` : "") : "not used by any galaxy";
}
export async function listen(id: string) {
  const m = media?.music, key = `track:${m?.streamOf(id)?.name || id}`; if (player.id === key) { player.toggle(); return; }
  try { const f = await m?.file(id); if (!f) { toast("This track has no audio file", { description: "The game plays it note by note with its own instruments." }); return; } player.openAST(key, trackTitle(id), f.data); player.play(); } catch (e) { ed.fail("The track cannot be played", e); }
}
const AUDIO_FILES = [{ name: "Audio", extensions: ["wav", "mp3", "ogg", "flac", "m4a", "aac", "opus", "aiff", "aif", "ast", "brstm"] }];
/** song: its beat and its chords, when they were asked for and found. */
export interface MadeTrack { data: Uint8Array; title: string; song?: any }
/** Asks for an audio file and how it repeats, and gives it back in the form of the game, without writing anything. track: the one it will take the place of. */
export async function pickTrack(about: string, track?: string): Promise<MadeTrack | null> { const path = await api.openFile(AUDIO_FILES, "Choose the music"); return path ? ((await dialogs.open<MadeTrack>("audioImport", { path, track, pick: { about } })) ?? null) : null; }
/** Adds a track of one's own to Galaxy 2. to: the galaxy and the star that play it. Returns its name in the game. */
export async function addTrack(made: MadeTrack, to: [string, number] | null, music = media?.music): Promise<string | null> {
  if (!music) return null; music.engine = !!ed.gle; if (ed.gle) { const { giveRoom } = await import("./gle"); await giveRoom(); }
  if (!music.room) { toast(`The game has room for ${music.most} tracks, and they are all taken`, { description: "Delete one of your own first, or replace the audio of a track." }); return null; } const id = music.addTrack(music.freeName(made.title), made.data, { to, song: made.song || null }); emit(); return id;
}
export async function newTrack(to: [string, number] | null, about = "It is added after the tracks of the game, which stay as they are.") { if (!needMod()) return null; const made = await pickTrack(about), id = made && (await addTrack(made, to).catch((e) => { ed.fail("The track could not be added", e); return null; })); if (id) toast.success(`${trackTitle(id)} is a track of the game`, { description: `${made!.song ? `${songText(made!.song)}. ` : ""}Save to keep it.` }); return id || null; }
export async function deleteTrack(id: string) {
  const m = media?.music, users: string[] = m?.usersOf(id) || []; if (!m?.isOwn(id) || !(await dialogs.confirm({ title: `Delete ${trackTitle(id)}?`, description: users.length ? `${users.slice(0, 3).map((n) => ed.galaxyTitle(n)).join(", ")}${users.length > 3 ? ` and ${users.length - 3} more` : ""} will have no music.` : "No galaxy plays it.", confirmLabel: "Delete", destructive: true }))) return false;
  player.stop(); await m.removeTrack(id); emit(); return true;
}
export async function replaceAudio(id: string) {
  const m = media?.music, s = m?.streamOf(id); if (!needMod()) return; if (!s?.path) { toast("This track has no audio file to replace"); return; }
  const path = await api.openFile(AUDIO_FILES, "Choose the new music"); if (!path) return;
  await dialogs.open("audioImport", { path, track: id }); emit();
}
export async function restoreAudio(id: string) {
  const p = media?.music?.streamOf(id)?.path; if (!p) return; const old = await ed.game.readOriginal(p), f = await ed.game.loose(p); if (!old || !f) return;
  const beside = media!.music.beside; ed.game.history.join(() => { beside.remove(id); ed.edit("Original audio", [f], () => { f.data = ed.game.modFiles.has(p.toLowerCase()) ? old : f.first || old; }); }); toast.success("The original audio is back");
}
/** The track of a galaxy (star 0) or of one star, with everything that can be done to it. */
export function MusicMenu({ name, star = 0, extra, className }: { name: string; star?: number; extra?: number; className?: string }) {
  const m = useMedia(), p = usePlayer(), music = m?.music, isExtra = extra !== undefined;
  const now = isExtra ? { id: music?.extrasOf(name)[extra] || null, own: true } : music?.trackOf(name, star) || { id: null, own: false }, id = now.id as string | null, stream = id ? music?.streamOf(id) : null, playing = p.playing && p.id === `track:${stream?.name}`;
  const choose = (x: string | null) => { if (!needMod()) return; if (isExtra) music.chooseExtra(name, extra, x); else music.choose(name, star, x); }, replaced = id && music?.isReplaced(id);
  const label = !music ? "Reading the music…" : id ? `${trackTitle(id)}${replaced && !music.isOwn(id) ? " (changed)" : ""}` : isExtra ? "None" : "No track in the table";
  const groups = ed.galaxyGroups();
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      <Button size="icon" variant="outline" className="size-7 shrink-0 bg-background/75" aria-label={playing ? "Stop" : "Listen"} title={playing ? "Stop" : "Listen"} disabled={!stream?.path} onClick={() => void listen(id!)}>{playing ? <Square className="!size-3 fill-current" /> : <Headphones />}</Button>
      <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" className={cn(menuButton, "min-w-0")} disabled={!music} data-music-menu={isExtra ? `${name}+${extra}` : star ? `${name}:${star}` : name}><MusicIcon className="text-violet-300" /><span className="truncate">{label}</span>{star > 0 && !now.own && id && <span className="shrink-0 text-[10px] text-muted-foreground">same as the galaxy</span>}<ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          {id && <DropdownMenuLabel className="font-normal normal-case tracking-normal text-muted-foreground"><span className="block text-xs text-foreground">{trackTitle(id)}</span><span className="block truncate text-[11px]">{trackNote(m, id)}</span></DropdownMenuLabel>}
          {music?.canChoose && <DropdownMenuItem data-new-track onSelect={() => void newTrack(isExtra ? null : [name, star], `Only ${ed.galaxyTitle(name)} will play it. The tracks of the game stay as they are.`).then((x) => { if (x && isExtra) choose(x); })}><ListMusic />Your own track, only here…</DropdownMenuItem>}
          <DropdownMenuItem disabled={!stream?.path} onSelect={() => void replaceAudio(id!)}><FileAudio />{music?.canChoose ? "Replace the audio of this track…" : "Audio file…"}</DropdownMenuItem>
          {music?.isOwn(id) ? <DropdownMenuItem onSelect={() => void deleteTrack(id!)}><Trash2 />Delete this track…</DropdownMenuItem> : <DropdownMenuItem disabled={!replaced} onSelect={() => void restoreAudio(id!)}><RotateCcw />Original audio</DropdownMenuItem>}
          <DropdownMenuSeparator />
          {!music?.canChoose ? <p className="m-0 px-2 py-1.5 text-[11px] leading-relaxed text-muted-foreground">Galaxy 1 keeps which track plays where in its program, so only the audio can change. A new file is heard wherever the track plays.</p> : <>
            <DropdownMenuSub><DropdownMenuSubTrigger><MusicIcon />Music of another galaxy</DropdownMenuSubTrigger><DropdownMenuSubContent>{groups.map((g) => <DropdownMenuSub key={g.id}><DropdownMenuSubTrigger>{g.name}</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] overflow-y-auto">{g.galaxies.map((n) => { const t = music.trackOf(n).id; return t ? <DropdownMenuItem key={n} onSelect={() => choose(t)}><span className="flex-1">{ed.galaxyTitle(n)}</span><span className="text-[10px] text-muted-foreground">{trackTitle(t)}</span></DropdownMenuItem> : null; })}</DropdownMenuSubContent></DropdownMenuSub>)}</DropdownMenuSubContent></DropdownMenuSub>
            <DropdownMenuSub><DropdownMenuSubTrigger><MusicIcon />Any track</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] w-72 overflow-y-auto">{music.list().map((t: any) => <DropdownMenuCheckboxItem key={t.id} checked={t.id === id} onSelect={() => choose(t.id)}><span className="flex-1 truncate">{trackTitle(t.id)}</span><span className="max-w-32 truncate text-[10px] text-muted-foreground">{trackNote(m, t.id)}</span></DropdownMenuCheckboxItem>)}</DropdownMenuSubContent></DropdownMenuSub>
            {(star > 0 || isExtra) && <DropdownMenuItem disabled={!now.own || !id} onSelect={() => choose(null)}><RotateCcw />{isExtra ? "No track" : "Same as the galaxy"}</DropdownMenuItem>}
          </>}
        </DropdownMenuContent></DropdownMenu>
    </span>
  );
}

// ---- What changed
const rowsOf = (list: any[], stage: string) => JSON.stringify(list.filter((r) => r.StageName === stage).map((r) => Object.values(r)));
export function useChanges(name: string): { picture: boolean; music: boolean; audio: boolean; any: boolean } {
  const m = useMedia(), [picture, setPicture] = React.useState(false), rev = m?.pictures?.revision;
  React.useEffect(() => { let live = true; if (m?.pictures) void info.pictureChanged(ed.game, m.pictures, name).then((x) => live && setPicture(x)); return () => { live = false; }; }, [m, rev, name]);
  const t = m?.music, music = !!t?.scenario && !!m?.original && (rowsOf(t.scenario.rows, name) !== rowsOf(m.original.rows, name) || rowsOf(t.stage?.rows || [], name) !== rowsOf(m.original.stages, name)), id = t?.trackOf(name).id, audio = !!id && t.isReplaced(id);
  return { picture, music, audio, any: picture || music || audio };
}
/** The pictures and the music of the open game are read. */
export async function whenMedia() { for (let i = 0; i < 3 && media?.game !== ed.game; i++) { loading ??= load(ed.game); await loading; } }
/** Files behind the music or the pictures were written from outside: they are read again. */
export function dropMedia() { media = null; emit(); }
/** The music of the open game, or null when its tables cannot be read. */
export async function readMedia() { await whenMedia(); return media?.music || null; }
/** Puts the picture and the choice of music of a galaxy back as they were on the disc. */
export async function restoreGalaxy(name: string) {
  const m = media!; if (await info.pictureChanged(ed.game, m.pictures, name)) await info.restorePicture(ed.game, m.pictures, name);
  const t = m.music, put = (table: any, rows: any[]) => { const at = table.rows.findIndex((r: any) => r.StageName === name), kept = table.rows.filter((r: any) => r.StageName !== name); kept.splice(at < 0 ? kept.length : at, 0, ...rows.filter((r) => r.StageName === name).map((r) => ({ ...r }))); table.rows = kept; };
  if (t?.scenario && m.original) ed.edit(`Original music of ${ed.galaxyTitle(name)}`, [t.scenario, t.stage], () => { put(t.scenario, m.original!.rows); put(t.stage, m.original!.stages); });
}
export const renameGalaxy = (name: string) => { if (needMod()) void dialogs.open("renameGalaxy", { name }); };
