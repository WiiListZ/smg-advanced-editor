// The windows that go with a galaxy's picture, names and music.
import * as React from "react";
import { Pause, Play } from "lucide-react";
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
import { clock, decodeAudioFile, player, usePlayer } from "@/app/player";
import { disk } from "../../js/api.js";
import { buildAST, parseAST } from "../../js/formats/ast.js";
import { hear, songText } from "@/app/songs";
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
/** The shape of the sound, with the part that repeats; the two edges can be dragged. */
export function Wave({ pcm, rate, loop, onLoop, position, onSeek, height = 96 }: { pcm: Int16Array[]; rate: number; loop: [number, number] | null; onLoop?: (l: [number, number]) => void; position?: number; onSeek?: (t: number) => void; height?: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null), n = pcm[0].length, grab = React.useRef<0 | 1 | null>(null);
  React.useEffect(() => {
    const c = ref.current!, w = c.width = c.clientWidth * devicePixelRatio, h = c.height = height * devicePixelRatio, g = c.getContext("2d")!; g.fillStyle = "#4b5563"; const x = pcm[0], step = Math.max(1, Math.floor(n / w));
    for (let i = 0; i < w; i++) { let lo = 0, hi = 0; for (let k = i * step, e = Math.min(n, k + step), s = Math.max(1, step >> 6); k < e; k += s) { if (x[k] < lo) lo = x[k]; if (x[k] > hi) hi = x[k]; } g.fillRect(i, h / 2 - hi / 32768 * h / 2, 1, Math.max(1, (hi - lo) / 32768 * h / 2)); }
  }, [pcm, height]);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  return (
    <div className="relative select-none overflow-hidden rounded-md border bg-black/20" style={{ height }} onPointerDown={(e) => { const p = at(e), w = ref.current!.clientWidth; e.currentTarget.setPointerCapture(e.pointerId); if (loop && onLoop) for (const i of [0, 1] as const) if (Math.abs(loop[i] / n - p) * w < 7) { grab.current = i; return; } onSeek?.(p * n / rate); }} onPointerMove={(e) => { const i = grab.current; if (i === null || !loop) return; const l: [number, number] = [...loop]; l[i] = Math.round(at(e) * n); if (l[1] - l[0] > rate / 10) onLoop!(l); }} onPointerUp={() => { grab.current = null; }}>
      <canvas ref={ref} className="absolute inset-0 size-full" />
      {loop && <div className="pointer-events-none absolute inset-y-0 border-x-2 border-sky-400 bg-sky-400/10" style={{ left: `${loop[0] / n * 100}%`, right: `${(1 - loop[1] / n) * 100}%` }} />}
      {position !== undefined && <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: `${position * rate / n * 100}%` }} />}
    </div>
  );
}
/** New audio for a track of the music, or for one recording of a sound effect (`sound`). pick: the track is not in the game yet, or not changed yet: gives { data, title } back. */
export function AudioImport({ path, data, track, sound, pick, close }: { path?: string; data?: Uint8Array; track?: string; sound?: { sounds: any; wave: any; title: string }; pick?: { about: string }; close: (v?: any) => void }) {
  const m = useMedia(), p = usePlayer(), stream = track ? m?.music?.streamOf(track) : null, users = (track && m?.music?.usersOf(track)) || [], [called, setCalled] = React.useState(() => audioTitle(path || "")), title = sound ? sound.title : track ? trackTitle(track) : called.trim() || "My track";
  const job = useJob(async () => {
    const d = data || (await disk.read(path!)); if (!d) throw new Error("The file cannot be read"); const a = await decodeAudioFile(d, sound ? sound.wave.rate : 32000);
    if (sound) { if (a.pcm.length > 1) a.pcm = [a.pcm[0].map((v, i) => (v + a.pcm[1][i]) >> 1)]; return { ...a, channels: 1 }; }
    if (!stream) return { ...a, channels: 2 }; const old = await ed.game.loose(stream.path); return { ...a, channels: old ? parseAST(old.data).channels : 2 };
  }, [path, !!stream]), a = job.value;
  const [loop, setLoop] = React.useState<[number, number] | null>(null), [gain, setGain] = React.useState(100), [layers, setLayers] = React.useState("first"), [busy, setBusy] = React.useState(""), [follow, setFollow] = React.useState(true), beside = m?.music?.beside, canFollow = !sound && (pick && ed.game?.id === "smg2" ? !!beside : !!track && !!beside?.can(track)), key = `import:${path || "drop"}`;
  React.useEffect(() => { if (a) setLoop(a.loop || (sound && !sound.wave.loop ? null : [0, a.pcm[0].length])); }, [a]);
  React.useEffect(() => () => { if (player.id === key) player.stop(); }, []);
  if (job.error) return <><DialogHeader><DialogTitle>New audio</DialogTitle><DialogDescription>{job.error}</DialogDescription></DialogHeader><DialogFooter><Button onClick={() => close()}>Close</Button></DialogFooter></>;
  const mine = p.id === key, setBoth = (l: [number, number] | null) => { setLoop(l); if (mine) player.setLoop(l); }, louder = () => { const k = gain / 100; return a!.pcm.map((c) => { if (k === 1) return c; const o = new Int16Array(c.length); for (let i = 0; i < c.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(c[i] * k))); return o; }); };
  const open = () => { if (!mine) player.open(key, "New audio", a!.pcm, a!.rate, loop); };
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
  const about = pick ? pick.about : sound ? `The old one lasts ${(sound.wave.samples / sound.wave.rate).toFixed(2)} seconds. Sounds are kept in the console's memory: about the same length is safest.` : users.length > 1 ? `This track plays in ${users.length} galaxies: ${users.slice(0, 4).map((n: string) => ed.galaxyTitle(n)).join(", ")}${users.length > 4 ? "…" : ""}. All of them will play the new audio.` : users.length ? `Only ${ed.galaxyTitle(users[0])} plays this track.` : "No galaxy has this track in its table; the game may still start it by itself.";
  return <>
    <DialogHeader><DialogTitle>{track || sound ? `New audio for ${title}` : "New track"}</DialogTitle><DialogDescription>{about}</DialogDescription></DialogHeader>
    {!a ? <p className="m-0 py-10 text-center text-xs text-muted-foreground">Reading the audio…</p> : <div className="flex flex-col gap-3">
      <Wave pcm={a.pcm} rate={a.rate} loop={loop} onLoop={setBoth} position={mine ? p.position : 0} onSeek={(t) => { open(); player.seek(t); }} />
      <div className="flex items-center gap-2"><Button size="sm" variant="secondary" onClick={() => { if (mine) player.toggle(); else { open(); player.play(); } }}>{mine && p.playing ? <Pause /> : <Play />}{mine && p.playing ? "Pause" : "Listen"}</Button><Button size="sm" variant="outline" disabled={!loop} onClick={() => { open(); player.play(Math.max(0, loop![1] / a.rate - 3)); }}>Hear the join</Button><span className="text-xs tabular-nums text-muted-foreground">{clock(mine ? p.position : 0)} / {clock(a.pcm[0].length / a.rate)}</span></div>
      {!track && !sound && <Row label="Name" text="What it is called in the lists of the editor and in the files of the game."><Input value={called} onChange={(e) => setCalled(e.target.value)} aria-label="Name of the track" className="h-8 text-xs" /></Row>}
      <Row label="Repeats" text={`Audio that repeats goes back to the start of the blue part when it reaches its end.${sound ? "" : " What comes after it is left out."}`}><Checkbox checked={!!loop} onCheckedChange={(x) => setBoth(x === true ? a.loop || [0, a.pcm[0].length] : null)} aria-label="Repeats" /></Row>
      {loop && <><Row label="Repeat from (seconds)"><NumberField value={loop[0] / a.rate} min={0} max={loop[1] / a.rate - 0.1} step={0.01} onValue={(s) => setBoth([Math.round(s * a.rate), loop[1]])} aria-label="Repeat from" /></Row><Row label="Repeat to (seconds)"><NumberField value={loop[1] / a.rate} min={loop[0] / a.rate + 0.1} max={a.pcm[0].length / a.rate} step={0.01} onValue={(s) => setBoth([loop[0], Math.round(s * a.rate)])} aria-label="Repeat to" /></Row></>}
      {canFollow && <Row label="Beat and chords" text="Listens to the music, so that the notes of Launch Stars, coins and the other musical effects go with it. What is found can be corrected afterwards."><label className="flex cursor-pointer items-center gap-1.5 text-xs"><Checkbox checked={follow} onCheckedChange={(x) => setFollow(x === true)} aria-label="Find the beat and the chords" data-follow />Find them</label></Row>}
      <Row label="Volume" text="Percent of the file's own volume."><NumberField value={gain} min={10} max={300} step={5} onValue={setGain} aria-label="Volume" /></Row>
      {a.channels > 2 && <Row label="Layers" text={`This track has several layers that the game fades in and out${ed.game?.id === "smg1" ? "" : ", for instance with Yoshi's drums"}.`}><SelectBox value={layers} onChange={(e) => setLayers(e.target.value)} className="w-full" aria-label="Layers"><option value="first">Music on the first, the others silent</option><option value="all">The same music on all</option></SelectBox></Row>}
    </div>}
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button disabled={!a || !!busy} onClick={() => void save()}>{busy || "Use this audio"}</Button></DialogFooter>
  </>;
}
