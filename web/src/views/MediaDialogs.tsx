// The windows that go with a galaxy's picture, names and music.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { LanguageBox } from "@/app/language-box";
import { Slider } from "@/components/ui/slider";
import { NumberField } from "@/app/number-field";
import { ed } from "@/app/editor";
import { Row, useJob } from "@/app/common";
import { useMedia } from "@/app/media";
import { decodeAudioFile, player } from "@/app/player";
import { disk } from "../../js/api.js";
import { buildAST, parseAST } from "../../js/formats/ast.js";
import { hear, songText } from "@/app/songs";
import { LEAST, RepeatRows, Transport } from "@/views/audio/Transport";
import { PICTURE_SIZE, nameMessages, setTexts } from "../../js/core/galaxy-info.js";
import { addLetters } from "../../js/core/big-letters.js";
import { trackTitle } from "../../js/core/music.js";

/** Chooses the part of a picture that fits the game's 256 × 72 frame. */
export function PictureCrop({ image, name, title, close }: { image: ImageBitmap | HTMLCanvasElement; name?: string; title?: string; close: (v?: any) => void }) {
  const [W, H] = PICTURE_SIZE, ref = React.useRef<HTMLCanvasElement>(null), [zoom, setZoom] = React.useState(1), [at, setAt] = React.useState({ x: 0.5, y: 0.5 }), drag = React.useRef<any>(null);
  const draw = (c: HTMLCanvasElement) => { const k = Math.max(W / image.width, H / image.height) * zoom, w = W / k, h = H / k, x = (image.width - w) * at.x, y = (image.height - h) * at.y, g = c.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.clearRect(0, 0, W, H); g.drawImage(image, x, y, w, h, 0, 0, W, H); return { w, h }; };
  React.useEffect(() => { if (ref.current) draw(ref.current); }, [zoom, at]);
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const k = Math.max(W / image.width, H / image.height) * zoom, s = W / ref.current!.clientWidth, clamp = (v: number) => Math.max(0, Math.min(1, v)), fx = image.width - W / k, fy = image.height - H / k; setAt({ x: fx > 0 ? clamp(d.at.x - (e.clientX - d.x) * s / k / fx) : 0.5, y: fy > 0 ? clamp(d.at.y - (e.clientY - d.y) * s / k / fy) : 0.5 }); };
  return <>
    <DialogHeader><DialogTitle>{title || `Picture of ${ed.galaxyTitle(name!)}`}</DialogTitle><DialogDescription>Drag the picture to choose the part shown. The game's pictures are {W} × {H}.</DialogDescription></DialogHeader>
    <canvas ref={ref} width={W} height={H} className="w-full cursor-move rounded-md border" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, at }; }} onPointerMove={move} onPointerUp={() => { drag.current = null; }} />
    <Row label="Zoom"><Slider value={[zoom]} min={1} max={4} step={0.01} onValueChange={([v]) => setZoom(v)} aria-label="Zoom" /></Row>
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button onClick={() => close(ref.current)}>Use this picture</Button></DialogFooter>
  </>;
}

/** The names shown by the game: the galaxy and each of its stars, in one language or in all of them. */
export function RenameGalaxy({ name, close }: { name: string; close: (v?: any) => void }) {
  const [lang, setLang] = React.useState(ed.language!), [all, setAll] = React.useState(false), [edits, setEdits] = React.useState<Record<string, string>>({});
  const job = useJob(() => nameMessages(ed.game, lang, name), [lang, name]), v = job.value, world = /^WorldMap0\d/.test(name);
  React.useEffect(() => setEdits({}), [lang]);
  const lines = v ? [...(v.galaxy ? [{ key: "g", label: world ? "World" : "Galaxy", found: v.galaxy }] : []), ...[...v.stars].sort((a: any, b: any) => a[0] - b[0]).map(([no, m]: any) => ({ key: String(no), label: `Star ${no}`, found: m }))] : [];
  const save = async () => {
    const items: any[] = [];
    for (const l of all ? ed.languages : [lang]) { const m = l === lang ? v : await nameMessages(ed.game, l, name); if (!m) continue; for (const [k, text] of Object.entries(edits)) { const found = k === "g" ? m.galaxy : m.stars.get(Number(k)); if (found) items.push({ found, text }); } }
    if (items.length) { setTexts(ed.game, `Rename ${ed.galaxyTitle(name)}`, items); if (world) await addLetters(ed.game, items.map((i) => i.text).join("")).catch((e) => ed.fail("The letters of the title could not be added", e)); await ed.reloadNames(); } close(true);
  };
  return (
    <form className="flex min-h-0 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <DialogHeader><DialogTitle>Names of {ed.galaxyTitle(name)}</DialogTitle><DialogDescription>{world ? "As the game shows it on the map. Letters that the font of its titles does not have are added to it." : "As the game shows them when a galaxy or a star is chosen."}</DialogDescription></DialogHeader>
      <div className="flex items-center gap-3"><LanguageBox value={lang} onChange={setLang} /><label className="flex cursor-pointer items-center gap-1.5 text-xs"><Checkbox checked={all} onCheckedChange={(x) => setAll(x === true)} />Same text in all of them</label></div>
      <div className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto pr-1">
        {lines.map((l) => <Row key={l.key} label={l.label}><Input aria-label={l.label} value={edits[l.key] ?? l.found.message.text} onChange={(e) => setEdits((s) => ({ ...s, [l.key]: e.target.value }))} className="h-8 text-xs" /></Row>)}
        {!job.busy && !lines.length && <p className="m-0 text-xs text-muted-foreground">The game has no name for this scene in this language.</p>}
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!Object.keys(edits).length}>Rename</Button></DialogFooter>
    </form>
  );
}

/** "C:/Music/my_song 01.mp3" → "My song 01" */
const audioTitle = (path: string) => { const s = path.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, "").replace(/[_\s]+/g, " ").trim(); return s ? s[0].toUpperCase() + s.slice(1) : "My track"; };
/** New audio for a track of the music, or for one recording of a sound effect (`sound`). pick: the track is not in the game yet, or not changed yet: gives { data, title } back. */
export function AudioImport({ path, data, track, sound, pick, close }: { path?: string; data?: Uint8Array; track?: string; sound?: { sounds: any; wave: any; title: string }; pick?: { about: string }; close: (v?: any) => void }) {
  const m = useMedia(), stream = track ? m?.music?.streamOf(track) : null, users = (track && m?.music?.usersOf(track)) || [], [called, setCalled] = React.useState(() => audioTitle(path || "")), title = sound ? sound.title : track ? trackTitle(track) : called.trim() || "My track";
  const job = useJob(async () => {
    const d = data || (await disk.read(path!)); if (!d) throw new Error("The file cannot be read"); const a = await decodeAudioFile(d, sound ? sound.wave.rate : 32000);
    if (sound) { if (a.pcm.length > 1) a.pcm = [a.pcm[0].map((v, i) => (v + a.pcm[1][i]) >> 1)]; return { ...a, channels: 1 }; }
    if (!stream) return { ...a, channels: 2 }; const old = await ed.game.loose(stream.path); return { ...a, channels: old ? parseAST(old.data).channels : 2 };
  }, [path, !!stream]), a = job.value;
  const [loop, setLoop] = React.useState<[number, number] | null>(null), [gain, setGain] = React.useState(100), [layers, setLayers] = React.useState("first"), [busy, setBusy] = React.useState(""), [follow, setFollow] = React.useState(true), beside = m?.music?.beside, canFollow = !sound && (pick && ed.game?.id === "smg2" ? !!beside : !!track && !!beside?.can(track)), key = `import:${path || "drop"}`;
  React.useEffect(() => { if (a) setLoop(a.loop || (sound && !sound.wave.loop ? null : [0, a.pcm[0].length])); }, [a]);
  React.useEffect(() => () => { if (player.id === key) player.stop(); }, []);
  if (job.error) return <><DialogHeader><DialogTitle>New audio</DialogTitle><DialogDescription>{job.error}</DialogDescription></DialogHeader><DialogFooter><Button onClick={() => close()}>Close</Button></DialogFooter></>;
  const louder = () => { const k = gain / 100; return a!.pcm.map((c) => { if (k === 1) return c; const o = new Int16Array(c.length); for (let i = 0; i < c.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(c[i] * k))); return o; }); };
  const save = async () => {
    setBusy("Working…"); await new Promise((r) => setTimeout(r, 30)); const scaled = louder();
    try {
      if (canFollow && follow) setBusy("Listening to the music…"); const song = canFollow && follow ? await hear({ pcm: a!.pcm, rate: a!.rate, loop }) : null;
      if (sound) await sound.sounds.replace(`Sound: ${title}`, sound.wave, { pcm: scaled, rate: a!.rate, loop });
      else {
        // A track with layers keeps as many channels as before: the game turns each pair on and off.
        const f = pick ? null : await ed.game.loose(stream.path), pcm = Array.from({ length: Math.max(2, a!.channels) }, (_, i) => (i < 2 || layers === "all" ? scaled[i % scaled.length] : new Int16Array(scaled[0].length)));
        const out = buildAST({ pcm, rate: a!.rate, loop: !!loop, loopStart: loop?.[0] || 0, loopEnd: loop?.[1] || pcm[0].length, format: 1 } as any); if (pick) { close({ data: out, title, song }); return; }
        ed.game.history.join(() => { if (song) beside!.write(track, song); else if (canFollow) beside!.remove(track); ed.edit(`Audio of ${title}`, [f], () => { f.data = out; }); });
      }
      toast.success(`New audio for ${title}`, { description: `${song ? `${songText(song)}. ` : canFollow && follow ? "No beat was found in it. " : ""}Save to keep it.` }); close(true);
    } catch (e) { setBusy(""); ed.fail("The audio could not be changed", e); }
  };
  const least = a ? (sound ? LEAST.sound() : LEAST.music(a.rate)) : 0, about = pick ? pick.about : sound ? `The old one lasts ${(sound.wave.samples / sound.wave.rate).toFixed(2)} seconds. Sounds are kept in the console's memory: about the same length is safest.` : users.length > 1 ? `This track plays in ${users.length} galaxies: ${users.slice(0, 4).map((n: string) => ed.galaxyTitle(n)).join(", ")}${users.length > 4 ? "…" : ""}. All of them will play the new audio.` : users.length ? `Only ${ed.galaxyTitle(users[0])} plays this track.` : "No galaxy has this track in its table; the game may still start it by itself.";
  return <>
    <DialogHeader><DialogTitle>{track || sound ? `New audio for ${title}` : "New track"}</DialogTitle><DialogDescription>{about}</DialogDescription></DialogHeader>
    {!a ? <p className="m-0 py-10 text-center text-xs text-muted-foreground">Reading the audio…</p> : <div className="flex flex-col gap-3">
      <Transport id={key} title="New audio" pcm={a.pcm} rate={a.rate} loop={loop} onLoop={setLoop} least={least} height={96} volume={false} />
      {!track && !sound && <Row label="Name" text="What it is called in the lists of the editor and in the files of the game."><Input value={called} onChange={(e) => setCalled(e.target.value)} aria-label="Name of the track" className="h-8 text-xs" /></Row>}
      <RepeatRows loop={loop} length={a.pcm[0].length} rate={a.rate} onLoop={setLoop} least={least} first={a.loop} text={`Audio that repeats goes back to the start of the blue part when it reaches its end.${sound ? "" : " What comes after it is left out."}`} />
      {canFollow && <Row label="Beat and chords" text="Listens to the music, so that the notes of Launch Stars, coins and the other musical effects go with it. What is found can be corrected afterwards."><label className="flex cursor-pointer items-center gap-1.5 text-xs"><Checkbox checked={follow} onCheckedChange={(x) => setFollow(x === true)} aria-label="Find the beat and the chords" data-follow />Find them</label></Row>}
      <Row label="Volume" text="Percent of the file's own volume."><NumberField value={gain} min={10} max={300} step={5} onValue={setGain} aria-label="Volume" /></Row>
      {a.channels > 2 && <Row label="Layers" text={`This track has several layers that the game fades in and out${ed.game?.id === "smg1" ? "" : ", for instance with Yoshi's drums"}.`}><SelectBox value={layers} onChange={(e) => setLayers(e.target.value)} className="w-full" aria-label="Layers"><option value="first">Music on the first, the others silent</option><option value="all">The same music on all</option></SelectBox></Row>}
    </div>}
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button disabled={!a || !!busy} onClick={() => void save()}>{busy || "Use this audio"}</Button></DialogFooter>
  </>;
}
