// A script at work without starting the game: its model in a small 3D view, driven frame by frame by
// the script, with buttons for everything that can happen to it.
import * as React from "react";
import * as THREE from "three";
import { Pause, Play, RotateCcw, Target, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { Hint, InfoTip } from "@/app/common";
import { NumberField } from "@/app/number-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { StageButton, useModelView } from "@/app/model-stage";
import { modelNameOf } from "../../../js/data/object-models.js";
import { HITS as WAYS } from "../../../js/lua/api.js";
import { Trial } from "../../../js/lua/run.js";
import { parseAnim } from "../../../js/formats/j3danim.js";

const DEG = Math.PI / 180, HITS: [string, string, string][] = [["onSpin", "Spin", "The player hits it with a spin."], ["onStomp", "Jump on it", "The player lands on it."], ["onGroundPound", "Ground pound", "The player ground-pounds it."], ["onStarBit", "Star Bit", "A Star Bit hits it."]], OTHER = Object.keys(WAYS).filter((w) => !["spin", "stomp", "pound", "star bit"].includes(w));
/** The scripts of the mod that others use with require. */
const modules = () => Object.fromEntries([...(ed.game?.scripts?.list || []), ...(ed.game?.scripts?.active || [])].filter((f: any) => f.gives && f.result.program).map((f: any) => [f.name, f.result.program]));
const BOX = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(100, 100, 100).translate(0, 50, 0)), new THREE.LineBasicMaterial({ color: 0x9aa3b2 }));
/** The objects the script puts in the level, where they are now. s: what the view keeps between frames. */
function showOthers(view: any, s: any, others: any[]) {
  s.bodies ||= new Map(); s.models ||= new Map();
  for (const [b, list] of s.bodies) if (!others.includes(b)) { list.forEach((g: any) => view.around.remove(g)); s.bodies.delete(b); }
  for (const b of others) {
    if (!s.models.has(b.name)) { s.models.set(b.name, []); if (ed.library) void ed.library.copies(modelNameOf(b.name) || b.name).then((l: any[]) => { if (view.dead) { l.forEach((a) => a.dispose()); return; } view.extras.push(...l); s.models.set(b.name, l.filter((a) => a.draws.length)); for (const [x, list] of s.bodies) if (x.name === b.name) { list.forEach((g: any) => view.around.remove(g)); s.bodies.delete(x); } }).catch(() => {}); }
    let list = s.bodies.get(b); if (!list) { const l = s.models.get(b.name); list = l.length ? l.map((a: any) => a.toGroup()) : [new THREE.Group().add(BOX.clone())]; list.forEach((g: any) => view.around.add(g)); s.bodies.set(b, list); }
    for (const g of list) { g.visible = !b.removed && b.visible; g.position.set(b.position.x, b.position.y, b.position.z); g.rotation.set(b.rotation.x * DEG, b.rotation.y * DEG, b.rotation.z * DEG, "ZYX"); g.scale.set(b.scale.x || 1e-6, b.scale.y || 1e-6, b.scale.z || 1e-6); }
  }
}
type Shot = { from: THREE.Vector3; at: THREE.Vector3; fov: number };
const shotOf = (view: any): Shot => ({ from: view.camera.position.clone(), at: view.controls.target.clone(), fov: view.camera.fov }), putShot = (view: any, k: Shot) => { view.camera.position.copy(k.from); view.controls.target.copy(k.at); if (view.camera.fov !== k.fov) { view.camera.fov = k.fov; view.camera.updateProjectionMatrix(); } };
/** While the script has the camera the picture is its own, and it gets there as in the game; afterwards it is as it was.
 *  outside: the picture stays with the person, and what the camera of the script sees is in the corner. Returns whether the script has it. */
function showCamera(view: any, s: any, t: any, outside: boolean) {
  const c = t.camera, mine: Shot = s.eye || shotOf(view); if (s.trial !== t) { s.trial = t; s.turn = c.turn; s.was = null; } t.lookFrom(mine.from, mine.at);
  if (s.turn !== c.turn) { s.turn = c.turn; s.was = s.shown || mine; } const way = t.cameraWay, has = c.on || (!!s.was && way < 1); let now = mine;
  if (has) { const to: Shot = c.on ? { from: new THREE.Vector3(c.from.x, c.from.y, c.from.z), at: new THREE.Vector3(c.at.x, c.at.y, c.at.z), fov: c.fovy } : mine, k = way * way * (3 - 2 * way), from = s.was || to; now = { from: from.from.clone().lerp(to.from, k), at: from.at.clone().lerp(to.at, k), fov: from.fov + (to.fov - from.fov) * k }; }
  s.shown = has ? now : null; const through = has && !outside;
  if (through) { s.eye ||= mine; view.controls.enabled = false; putShot(view, now); } else if (s.eye) { putShot(view, s.eye); view.controls.enabled = true; s.eye = null; }
  if (has && outside) {
    if (!s.other) { s.other = new THREE.PerspectiveCamera(45, 16 / 9, 1, 1e6); s.other.matrixAutoUpdate = true; s.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd23f })); s.lines.frustumCulled = false; view.scene.add(s.lines); }
    const o = s.other; o.position.copy(now.from); o.up.set(0, 1, 0); o.lookAt(now.at); o.fov = now.fov; o.updateProjectionMatrix(); o.projectionMatrix.elements[9] = -t.shakeNow; o.updateMatrixWorld();
    const far = Math.max(100, now.from.distanceTo(now.at) * 0.3), h = far * Math.tan(now.fov * DEG / 2), w = h * 16 / 9, p = (x: number, y: number) => o.localToWorld(new THREE.Vector3(x, y, -far)), q = [p(-w, h), p(w, h), p(w, -h), p(-w, -h)], top = p(0, h * 1.35), e = now.from;
    s.lines.geometry.setFromPoints([...q.flatMap((a, i) => [e, a, a, q[(i + 1) % 4]]), q[0], top, top, q[1]]); s.lines.visible = true; view.setInset(o, [s.lines, s.ring].filter(Boolean));
  } else { if (s.lines) s.lines.visible = false; view.setInset(null); }
  view.setShake(has && outside ? 0 : t.shakeNow); return has;
}
/** A square to follow when the script wants a path. */
const SIDE = 1000, ROUND = { length: SIDE * 4, loop: true, at: (d: number) => { const k = ((d % (SIDE * 4)) + SIDE * 4) % (SIDE * 4), s = Math.floor(k / SIDE), t = k - s * SIDE; return [{ x: t, y: 0, z: 0 }, { x: SIDE, y: 0, z: t }, { x: SIDE - t, y: 0, z: SIDE }, { x: 0, y: 0, z: SIDE - t }][s]; } };
const sphereLines = () => { const pts: THREE.Vector3[] = [], n = 48; for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) for (let i = 0; i < n; i++) for (const k of [i, i + 1]) { const p = [0, 0, 0]; p[a] = Math.cos(k / n * Math.PI * 2); p[b] = Math.sin(k / n * Math.PI * 2); pts.push(new THREE.Vector3(...p)); } return new THREE.BufferGeometry().setFromPoints(pts); };
const fmt = (v: number) => (Math.abs(v) < 0.05 ? "0" : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)), place = (p: any) => `${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}`;

/** result: the last version of the script that works. wrong: the one being written does not. */
export function TryOut({ result, wrong, text, className }: { result: any; wrong: boolean; text: string; className?: string }) {
  const { box, view } = useModelView(), [playing, setPlaying] = React.useState(true), [args, setArgs] = React.useState<Record<string, any>>({}), [distance, setDistance] = React.useState(400), [area, setArea] = React.useState(false), [outside, setOutside] = React.useState(false), [, tick] = React.useState(0), trial = React.useRef<any>(null), stage = React.useRef<any>({}), log = React.useRef<HTMLDivElement>(null);
  const live = React.useRef({ playing, distance, area, outside }); live.current = { playing, distance, area, outside };
  const script = result?.program ? result : null, ofMod = !!script?.info.mod, module = !!script?.info.module, model = result?.info?.options?.model || null, uses = (re: RegExp) => re.test(text), events: string[] = script?.info.events || [], path = uses(/followPath|hasPath/);
  const start = React.useCallback(() => {
    const v = view, s = stage.current; if (!script) return;
    trial.current = new Trial(script, { args, path: path ? ROUND : null, modules: modules(), kept: s.kept || null, onPlay: (n: string) => { const main = v?.assets[0], f = main?.files.find((x: any) => /\.bck$/i.test(x.path) && x.path.split("/").pop().slice(0, -4).toLowerCase() === n.toLowerCase()); if (!f) return 0; main.play("bck", f); v.time = 0; s.playing = n; try { return Math.max(1, parseAnim(f.data).duration); } catch { return 1; } } } as any);
    s.kept = trial.current.vm.kept; if (v?.assets[0]) v.assets[0].playIdle(); tick((n) => n + 1);
  }, [script, view, JSON.stringify(args), path]);
  // The model the script shows, with Mario beside it for size.
  React.useEffect(() => {
    if (!view) return; let off = false;
    void (async () => {
      const [assets, mario] = await Promise.all([model && ed.library ? ed.library.copies(model) : [], stage.current.mario || !ed.library ? null : ed.library.copies("Mario")]); if (off) { [...assets, ...(mario || [])].forEach((a: any) => a.dispose()); return; }
      if (!stage.current.floor) { const g = new THREE.GridHelper(6000, 60, 0x4a4e57, 0x2f3239); (g.material as any).transparent = true; view.scene.add(g); stage.current.floor = g; const r = new THREE.LineSegments(sphereLines(), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8, depthTest: false })); r.renderOrder = 5000; view.scene.add(r); stage.current.ring = r; }
      view.setAssets(assets, { keepView: true }); const b = assets[0]?.bounds, away0 = b && !b.isEmpty() ? Math.max(400, Math.round((Math.max(b.max.z, -b.min.z, b.max.x, -b.min.x) + 200) / 50) * 50) : 400; setDistance(away0); if (mario) { stage.current.mario = true; view.setFriends(mario); } view.beside.position.set(0, 0, away0); start();
      view.setLines(path ? [[Array.from({ length: 4 }, (_, i) => [ROUND.at(i * SIDE), ROUND.at(((i + 1) % 4) * SIDE)].flatMap((p) => [p.x, p.y, p.z])).flat(), 0xf5c542]] : []); view.frame(false); const away = view.camera.position.clone().sub(view.controls.target); view.camera.position.copy(view.controls.target).addScaledVector(away, 1.5); view.controls.update();
    })();
    return () => { off = true; };
  }, [view, model, path]);
  React.useEffect(() => { start(); }, [start]);
  React.useEffect(() => {
    if (!view) return; let raf = 0, last = performance.now(), left = 0, shown = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const t = trial.current, l = live.current; left = Math.min(6, left + (now - last) * 0.06); last = now;
      if (t && l.playing && !document.hidden) for (; left >= 1; left--) { t.step(); }
      else left = 0;
      if (t) {
        const g = view.body; g.position.set(t.position.x, t.position.y, t.position.z); g.rotation.set(t.rotation.x * DEG, t.rotation.y * DEG, t.rotation.z * DEG, "ZYX"); g.scale.set(t.scale.x || 1e-6, t.scale.y || 1e-6, t.scale.z || 1e-6); g.visible = t.visible && !t.removed;
        const v0 = view.assets[0]?.bounds, p = t.player.position, d = new THREE.Vector3(t.position.x - p.x, 0, t.position.z - p.z); const top = now < (stage.current.onTop || 0) || t.touching ? Math.max(0, (v0?.max.y || 0) * t.scale.y) : 0; if (top) view.beside.position.set(t.position.x, t.position.y + top + Math.max(0, p.y), t.position.z); else view.beside.position.set(p.x, p.y, p.z); if (d.lengthSq() > 1) view.beside.rotation.y = Math.atan2(d.x, d.z); view.beside.visible = t.player.visible;
        showOthers(view, stage.current, t.others); showCamera(view, stage.current, t, l.outside);
        const o = script?.info.options || {}, ring = stage.current.ring; if (ring) { ring.visible = live.current.area && !t.removed; ring.scale.setScalar(t.reach ?? o.touch ?? 100); ring.position.set(0, o.touchHeight || 0, 0).applyEuler(new THREE.Euler(t.rotation.x * DEG, t.rotation.y * DEG, t.rotation.z * DEG, "ZYX")).add(g.position); ring.material.color.set(t.touching ? 0x7ee787 : 0x79c0ff); }
      }
      if (now - shown > 120) { shown = now; tick((n) => n + 1); }
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [view, script]);
  React.useEffect(() => { view?.setPlaying(playing); }, [view, playing]);
  React.useEffect(() => { const t = trial.current; if (t) { t.player.position = { x: t.start.position.x, y: t.player.position.y, z: t.start.position.z + distance }; } }, [distance, script, args]);
  const t = trial.current, count = t?.log.length || 0; React.useEffect(() => { const e = log.current; if (e) e.scrollTop = e.scrollHeight; }, [count]);
  const hits = HITS.filter(([id]) => events.includes(id)), touches = events.includes("onTouch") || events.includes("onLeave") || uses(/self\.touched/), switches = (["A", "B"] as const).filter((s) => events.some((e) => e === `onSwitch${s === "A" ? "" : "B"}On` || e === `onSwitch${s === "A" ? "" : "B"}Off`) || uses(new RegExp(`self\\.switch${s}`))), stick = uses(/remote\.stick[XY]/), shake = uses(/remote\.shaken|player\.spinning/), ways = events.includes("onHit"), mail = events.includes("onMessage"), keeps = uses(/\bkept\b/), remote = uses(/remote\.(held|pressed)/) ? [...new Set([...text.matchAll(/remote\.(?:held|pressed)\s*\(?\s*["'](\w+)["']/g)].map((m) => m[1]))] : [], near = !ofMod && !module && uses(/distanceToPlayer|isNearPlayer|facePlayer|canTalk|player\.(position|center)/), [message, setMessage] = React.useState(""), kept: [any, any][] = keeps && t ? t.vm.kept.keys.map((k: any, i: number) => [k, t.vm.kept.values[i]]).filter(([, v]: any) => v !== undefined) : [];
  const both = ways ? [...HITS, ...OTHER.map((w) => [w, w[0].toUpperCase() + w.slice(1), `What onHit calls "${w}" hits it.`] as [string, string, string])] : hits, said = [...new Set([...text.matchAll(/(?:name|what|message|msg)\s*==\s*["']([^"']+)["']/g)].map((m) => m[1]))];
  const send = (name: string) => { if (name) t?.mail.push([name, undefined, undefined]); }, pull = (e: React.PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, n = Math.max(1, Math.hypot(x, y)); if (t) t.stick = [x / n, y / n]; };
  const press = (n: string, on: boolean) => { if (!t) return; if (on) { if (!t.buttons.has(n)) t.pressed.add(n); t.buttons.add(n); } else t.buttons.delete(n); };
  const Btn = ({ children, ...p }: React.ComponentProps<"button"> & { on?: boolean }) => { const { on, ...rest } = p; return <button type="button" {...rest} className={cn("h-7 cursor-pointer rounded-md border px-2.5 text-xs hover:bg-accent disabled:cursor-default disabled:opacity-50", on && "border-primary/70 bg-accent")}>{children}</button>; };
  return (
    <div className={cn("flex min-h-0 flex-col", className)} data-try={t ? "ready" : "none"}>
      <div className="relative min-h-[180px] flex-1 bg-[#1d1f23]"><div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
        {wrong && <div className="absolute inset-x-0 top-0 bg-black/60 px-3 py-1.5 text-[11px] text-white/80">{script ? "The script has mistakes: this is how it was before." : "The script has mistakes to correct first."}</div>}
        <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1">
          <StageButton label={playing ? "Stop" : "Go on"} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</StageButton><StageButton label="Start again" text="As if the galaxy had just opened." onClick={() => { start(); setPlaying(true); }}><RotateCcw /></StageButton>{(hits.length > 0 || touches) && <StageButton label="Touch area" text="Where a touch, a spin or a jump counts: touch and touchHeight in the script." on={area} onClick={() => setArea(!area)}><Target /></StageButton>}{uses(/camera\.(look|move)\b/) && <StageButton label="Camera from outside" text="The view stays yours, with the camera of the script drawn in yellow and what it sees in the corner." on={outside} onClick={() => setOutside(!outside)}><Video /></StageButton>}
          <span className="ml-1 rounded bg-black/45 px-1.5 py-0.5 text-[11px] tabular-nums text-white/75">{t ? `${t.time.toFixed(1)} s` : ""}{!ed.library ? " · set the folder of Galaxy 2 to see the models" : ""}{t?.removed ? " · removed" : ""}{t?.animation ? ` · ${t.animation}` : ""}</span>
        </div>
      </div>
      <div className="flex max-h-[58%] shrink-0 flex-col gap-2.5 overflow-y-auto border-t p-3 text-xs">
        {module && <p className="m-0 leading-relaxed text-muted-foreground">This script is not an object: the others use what it gives back with <span className="font-mono">require("{script.program.name}")</span>. Here only what it does by itself is seen.</p>}
        {ofMod && <div className="flex flex-wrap items-center gap-2"><label className="flex cursor-pointer items-center gap-1.5"><Checkbox data-in-level checked={!!t?.inLevel} onCheckedChange={(x) => { if (t) t.inLevel = x === true; tick((n) => n + 1); }} aria-label="In a level" />In a level</label><span className="text-muted-foreground">This script is in no object: it is there from when the game starts.</span></div>}
        {(both.length > 0 || touches || switches.length > 0) && <div className="flex flex-wrap items-center gap-1.5">
          {touches && <Hint title="Touch it" text="The player stands on it or against it, until you press again."><span><Btn data-touch on={t?.touching} aria-pressed={!!t?.touching} onClick={() => { if (t) t.touching = !t.touching; tick((n) => n + 1); }}>Touch it</Btn></span></Hint>}
          {both.map(([id, label, help]) => <Hint key={id} title={label} text={help}><span><Btn data-hit={id} onClick={() => { t?.hits.add(id); if (id === "onStomp" || id === "onGroundPound") stage.current.onTop = performance.now() + 1500; }}>{label}</Btn></span></Hint>)}
          {switches.map((s) => <label key={s} className="ml-1 flex cursor-pointer items-center gap-1.5"><Checkbox checked={!!t?.[`switch${s}`]} onCheckedChange={(x) => { if (t) t[`switch${s}`] = x === true; tick((n) => n + 1); }} aria-label={`Switch ${s}`} />Switch {s}</label>)}
        </div>}
        {(remote.length > 0 || shake || stick) && <div className="flex flex-wrap items-center gap-1.5"><span className="text-muted-foreground">Remote</span>{remote.map((b) => <Btn key={b} onPointerDown={() => press(b, true)} onPointerUp={() => press(b, false)} onPointerLeave={() => press(b, false)}>{b}</Btn>)}
          {shake && <Btn onPointerDown={() => { if (t) t.player.spinning = true; }} onPointerUp={() => { if (t) t.player.spinning = false; }} onPointerLeave={() => { if (t) t.player.spinning = false; }}>Shake</Btn>}
          {stick && <Hint title="Stick" text="Drag inside the circle, as you would with the stick."><div data-stick role="application" aria-label="Stick" className="relative size-14 cursor-pointer touch-none rounded-full border bg-black/20" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pull(e); }} onPointerMove={(e) => { if (e.buttons) pull(e); }} onPointerUp={() => { if (t) t.stick = [0, 0]; }} onPointerCancel={() => { if (t) t.stick = [0, 0]; }}><span className="pointer-events-none absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ marginLeft: (t?.stick[0] || 0) * 22, marginTop: -(t?.stick[1] || 0) * 22 }} /></div></Hint>}</div>}
        {mail && <form className="flex flex-wrap items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); send(message.trim()); }}><span className="text-muted-foreground">Message</span>{said.map((s) => <Btn key={s} data-message={s} onClick={() => send(s)}>{s}</Btn>)}<Input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="another one" className="h-7 w-28 text-xs" aria-label="Message to send" /><Btn type="submit" disabled={!message.trim()}>Send</Btn></form>}
        {near && <div className="grid grid-cols-[88px_1fr_52px] items-center gap-2"><span className="text-muted-foreground">Player is at</span><Slider value={[distance]} min={0} max={3000} step={10} onValueChange={([v]) => setDistance(v)} aria-label="Distance of the player" /><span className="text-right tabular-nums">{distance}</span></div>}
        {script?.info.args.map((a: any) => <div key={a.name} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2"><span className="truncate text-muted-foreground" title={a.name}>{a.name}</span>{typeof a.value === "boolean" ? <Checkbox checked={args[a.name] ?? a.value} onCheckedChange={(x) => setArgs({ ...args, [a.name]: x === true })} aria-label={a.name} /> : <NumberField value={args[a.name] ?? a.value} step={1} onValue={(v) => setArgs({ ...args, [a.name]: v })} aria-label={a.name} />}</div>)}
        {keeps && <div className="flex items-start gap-2 text-[11px]"><span className="text-muted-foreground">Kept</span><span className="min-w-0 flex-1 break-words font-mono" data-kept>{kept.length ? kept.map(([k, v]) => `${k} = ${t.vm.text(v)}`).join(", ") : "nothing yet"}</span>{kept.length > 0 && <Btn onClick={() => { stage.current.kept = null; start(); }}>Forget</Btn>}</div>}
        {t && !ofMod && !module && <dl className="m-0 grid grid-cols-[70px_1fr] gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground"><dt>Place</dt><dd className="m-0 tabular-nums text-foreground">{place(t.position)}</dd><dt>Angles</dt><dd className="m-0 tabular-nums text-foreground">{place(t.rotation)}</dd></dl>}
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">What it does<InfoTip title="What it does" text="Things that cannot be seen here, such as sounds and coins, are written down as they happen. The ground is flat and the player stands still." /></div>
          <div ref={log} data-log className="h-[92px] overflow-y-auto rounded border bg-black/20 p-1.5 font-mono text-[11px] leading-relaxed">{t?.log.length ? t.log.map((l: any, i: number) => <div key={i}><span className="mr-2 text-muted-foreground">{l.time.toFixed(1)}</span>{l.text}</div>) : <span className="text-muted-foreground">Nothing yet.</span>}</div>
        </div>
      </div>
    </div>
  );
}
