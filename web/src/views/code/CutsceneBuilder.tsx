// Visual Lua cutscene builder for Super Mario Galaxy 2: assemble camera shots captured from the
// 3D view, waits, fades, messages, sounds, music, switches and animations into a clean .lua script.
import * as React from "react";
import { ArrowDown, ArrowUp, Camera, CheckCircle2, CircleAlert, Clapperboard, Clock, Copy, Eye, Film, MapPinPlus, MessageSquareText, Music, Plus, Sparkles, ToggleRight, Trash2, Video, Volume2, Waves, Zap } from "lucide-react";
import { toast } from "sonner";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { Grip } from "@/app/grip";
import { NumberField } from "@/app/number-field";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { readCurrentShot, shotCapture, type CapturedShot } from "@/app/shot-capture";
import { scene } from "@/app/cutscene";
import { openScript, placeScript } from "./Scripts";
import { known } from "./ScriptFiles";
import { highlight } from "../../../js/core/highlight.js";
import { compile } from "../../../js/lua/compile.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { STEP_KINDS, TRIGGER_KINDS, buildCutsceneLua, createStep, defaultCutsceneSpec, normalizeCutsceneSpec, parseCutsceneBuilder } from "../../../js/lua/cutscene-builder.js";

const STEP_ICON: Record<string, any> = {
  look: Camera,
  move: Video,
  wait: Clock,
  shake: Waves,
  fade: Sparkles,
  message: MessageSquareText,
  sound: Volume2,
  music: Music,
  switch: ToggleRight,
  anim: Zap,
  sheet: Film,
};

export interface CutsceneBuilderDraft {
  name: string;
  spec: any;
  editing?: string;
}

/** Opens the visual Lua Cutscene Builder dialog (optionally editing an existing script). */
export async function openCutsceneBuilder(opts: { editName?: string; draft?: CutsceneBuilderDraft } = {}) {
  if (ed.game?.id !== "smg2") {
    toast("Scripted Lua cutscenes are for Galaxy 2", { description: "Switch to a Super Mario Galaxy 2 game or mod to build Lua cutscenes." });
    return null;
  }
  return dialogs.open("cutsceneBuilder", opts);
}

function suggestName(base = "MyCutscene") {
  const s = ed.game?.scripts;
  if (!s) return base;
  const taken = known();
  if (!s.problem(base, taken)) return base;
  for (let n = 2; n < 200; n++) {
    const candidate = `${base}${n}`;
    if (!s.problem(candidate, taken)) return candidate;
  }
  return `${base}Script`;
}

export function CutsceneBuilder({ close, editName, draft }: { close: (v?: any) => void; editName?: string; draft?: CutsceneBuilderDraft }) {
  const editing = draft?.editing ?? editName ?? "";
  const taken = React.useMemo(known, []);
  const [name, setName] = React.useState<string>(() => {
    if (draft?.name) return draft.name;
    if (editing) return editing;
    const g = ed.stage?.name ? ed.stage.name.replace(/Galaxy$/i, "") : "";
    return suggestName(g ? `${g}Cutscene` : "MyCutscene");
  });
  const [spec, setSpec] = React.useState<any>(() => {
    if (draft?.spec) return normalizeCutsceneSpec(draft.spec);
    if (editing) {
      const existing = ed.game?.scripts?.get(editing);
      const parsed = existing && parseCutsceneBuilder(existing.text);
      if (parsed) return parsed;
    }
    const shot = readCurrentShot();
    return defaultCutsceneSpec({ galaxy: ed.stage?.name || "", shot: shot || undefined });
  });
  const [openCoords, setOpenCoords] = React.useState<Record<string, boolean>>({});

  const code = React.useMemo(() => buildCutsceneLua(spec), [spec]);
  const html = React.useMemo(() => highlight(code, "lua").join("\n"), [code]);
  const check = React.useMemo(() => compile(name || "Cutscene", code, { modules: ed.game?.scripts?.modules || [] }), [name, code]);
  const nameProblem = editing ? "" : (ed.game?.scripts?.problem(name, taken) || "");
  const isMod = spec.trigger.kind === "level";
  const hasModel = !isMod && !!(spec.trigger.model || spec.trigger.kind === "spin");
  const canPlace = !isMod;

  const setTrigger = (patch: any) => setSpec((s: any) => ({ ...s, trigger: { ...s.trigger, ...patch } }));
  const updateStep = (id: string, patch: any) => setSpec((s: any) => ({ ...s, steps: s.steps.map((x: any) => (x.id === id ? { ...x, ...patch } : x)) }));
  const addStep = (kind: string) => {
    const initial: any = {};
    if (kind === "look" || kind === "move") {
      const shot = readCurrentShot();
      if (shot) { initial.eye = shot.eye; initial.target = shot.target; initial.fov = shot.fov; }
      else {
        const lastCam = [...spec.steps].reverse().find((x: any) => x.kind === "look" || x.kind === "move");
        if (lastCam) { initial.eye = [...lastCam.eye]; initial.target = [...lastCam.target]; initial.fov = lastCam.fov; }
      }
    }
    const step = createStep(kind, initial);
    setSpec((s: any) => ({ ...s, steps: [...s.steps, step] }));
  };
  const moveStep = (idx: number, dir: -1 | 1) => setSpec((s: any) => {
    const to = idx + dir;
    if (to < 0 || to >= s.steps.length) return s;
    const steps = [...s.steps];
    const [item] = steps.splice(idx, 1);
    steps.splice(to, 0, item);
    return { ...s, steps };
  });
  const duplicateStep = (idx: number) => setSpec((s: any) => {
    const src = s.steps[idx]; if (!src) return s;
    const copy = createStep(src.kind, { ...src, id: undefined });
    const steps = [...s.steps];
    steps.splice(idx + 1, 0, copy);
    return { ...s, steps };
  });
  const removeStep = (id: string) => setSpec((s: any) => ({ ...s, steps: s.steps.filter((x: any) => x.id !== id) }));

  const captureStepFrom3D = (stepId: string, label: string) => {
    if (!ed.stage) {
      toast("Open a galaxy first to capture a 3D camera angle", {
        action: { label: "Galaxies", onClick: () => { close(); ed.setWorkspace("galaxies"); } },
      });
      return;
    }
    const savedName = name;
    const savedSpec = spec;
    close();
    shotCapture.start({
      label,
      onCapture: (shot: CapturedShot) => {
        const updated = {
          ...savedSpec,
          steps: savedSpec.steps.map((x: any) => (x.id === stepId ? { ...x, eye: shot.eye, target: shot.target, fov: shot.fov } : x)),
        };
        void openCutsceneBuilder({ draft: { name: savedName, spec: updated, editing: editing || undefined } });
      },
      onCancel: () => {
        void openCutsceneBuilder({ draft: { name: savedName, spec: savedSpec, editing: editing || undefined } });
      },
    });
  };

  const previewShotIn3D = (step: any) => {
    if (!ed.viewport) return;
    ed.viewport.fly.lookFrom(
      new THREE.Vector3(step.eye[0], step.eye[1], step.eye[2]),
      new THREE.Vector3(step.target[0], step.target[1], step.target[2]),
      new THREE.Vector3(0, 1, 0),
    );
    toast("Moved 3D camera to this shot", { duration: 1500 });
  };

  const pickModel = async () => {
    const o = await dialogs.open<any>("pickObject", {
      title: "Choose a model",
      text: "Optional model for the object that triggers this cutscene. Leave empty for an invisible trigger.",
      kinds: ["object", "mappart"],
      current: spec.trigger.model || "SignBoard",
      action: "Use this model",
    });
    if (!o) return;
    const m = modelNameOf(o.name);
    if (!m) { toast("That object has no model of its own"); return; }
    setTrigger({ model: m });
  };

  const pickSound = async (stepId: string, current: string) => {
    const picked = await dialogs.open<string>("pickSound", { now: current || null });
    if (picked) updateStep(stepId, { name: picked });
  };

  const saveScript = async (andPlace: boolean) => {
    if (!name || nameProblem) return;
    if (check.errors.length) {
      toast.error("Fix the error shown in the preview first");
      return;
    }
    const scripts = ed.game.scripts;
    if (editing && scripts.get(editing)) {
      scripts.write(editing, code);
    } else {
      scripts.create(name, code);
    }
    const saved = editing || name;
    close(saved);
    if (andPlace && canPlace) {
      await placeScript(saved);
      toast.success(`${saved}.lua saved`, { description: "Click in the 3D galaxy to place the cutscene trigger." });
    } else {
      openScript(saved);
      toast.success(`${saved}.lua saved`);
    }
  };

  const triggerMeta = TRIGGER_KINDS.find((t) => t.id === spec.trigger.kind);
  const sheetNames = React.useMemo(() => [...new Set((scene.list || []).map((c: any) => String(c.sheet)))].sort(), [scene.list]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-cutscene-builder>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Clapperboard className="size-4 text-[#ff8fa3]" />{editing ? `Edit scripted cutscene: ${editing}.lua` : "Scripted cutscene (Lua)"}</DialogTitle>
        <DialogDescription>Assemble camera shots captured directly from the 3D view, fades, text, sounds and animations. Generates a clean Galaxy 2 Lua script you can also edit by hand anytime.</DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        {/* Left: visual builder */}
        <div className="flex min-h-0 w-[57%] shrink-0 flex-col gap-3.5 overflow-y-auto pr-1">
          {/* Basic setup */}
          <div className="flex flex-col gap-2.5 rounded-md border bg-muted/15 p-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="cb-name" className="text-xs">Script name</Label>
                <Input id="cb-name" value={name} disabled={!!editing} onChange={(e) => setName(e.target.value.replace(/\s+/g, ""))} placeholder="MyCutscene" className="h-8 font-mono text-xs" />
                {nameProblem && <span className="text-[11px] text-red-400">{nameProblem}</span>}
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs">When it starts</Label>
                <SelectBox className="h-8 w-full text-xs" aria-label="Trigger" value={spec.trigger.kind} onChange={(e) => setTrigger({ kind: e.target.value })}>
                  {TRIGGER_KINDS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </SelectBox>
              </div>
            </div>
            {triggerMeta && <p className="m-0 text-[11px] leading-snug text-muted-foreground">{triggerMeta.text}</p>}

            <div className="grid grid-cols-2 gap-3">
              {(spec.trigger.kind === "area" || spec.trigger.kind === "spin") && (
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">Trigger radius (units)</Label>
                  <NumberField aria-label="Trigger radius" value={spec.trigger.radius} min={40} max={5000} step={25} onValue={(v) => setTrigger({ radius: Math.round(v) })} />
                </div>
              )}
              {!isMod && (
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">Model {spec.trigger.kind === "spin" ? "" : "(optional)"}</Label>
                  <div className="flex gap-1">
                    <Input value={spec.trigger.model} onChange={(e) => setTrigger({ model: e.target.value.replace(/[^\w]/g, "") })} placeholder={spec.trigger.kind === "spin" ? "SignBoard" : "Invisible"} className="h-8 font-mono text-xs" />
                    <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 px-2 text-xs" onClick={() => void pickModel()}>Choose…</Button>
                  </div>
                </div>
              )}
              {isMod && (
                <div className="col-span-2 flex flex-col gap-1">
                  <Label className="text-xs">Only in galaxy (optional internal name)</Label>
                  <div className="flex gap-1">
                    <Input value={spec.trigger.galaxy} onChange={(e) => setTrigger({ galaxy: e.target.value.trim() })} placeholder="Every galaxy" className="h-8 font-mono text-xs" />
                    {ed.stage && spec.trigger.galaxy !== ed.stage.name && (
                      <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 px-2 text-xs" onClick={() => setTrigger({ galaxy: ed.stage.name })}>Use open galaxy</Button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Frame</span>
                <SelectBox className="h-7 text-xs" aria-label="Cinema bars" value={spec.bars} onChange={(e) => setSpec((s: any) => ({ ...s, bars: e.target.value }))}>
                  <option value="bars">Black cinema bars</option>
                  <option value="full">Full screen</option>
                </SelectBox>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Return camera (s)</span>
                <div className="w-16"><NumberField aria-label="Return camera seconds" value={spec.returnSeconds} min={0} max={10} step={0.25} onValue={(v) => setSpec((s: any) => ({ ...s, returnSeconds: v }))} /></div>
              </div>
              <label className="ml-auto flex cursor-pointer items-center gap-2 text-muted-foreground">
                <Switch checked={spec.trigger.once} onCheckedChange={(v) => setTrigger({ once: v })} />
                Play once
              </label>
            </div>
          </div>

          {/* Steps list */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold">Steps <span className="font-normal text-muted-foreground">({spec.steps.length})</span></span>
            <span className="flex-1" />
            <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => addStep("look")}><Camera />Camera shot</Button>
            <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => addStep("move")}><Video />Camera glide</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs"><Plus />More steps</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {STEP_KINDS.map((k) => {
                  const Icon = STEP_ICON[k.id] || Plus;
                  return (
                    <DropdownMenuItem key={k.id} onSelect={() => addStep(k.id)}>
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span>{k.label}</span>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {!spec.steps.length ? (
            <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
              No steps yet. Add a Camera shot, Camera glide, Wait, Fade, Message, or Sound above.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {spec.steps.map((step: any, idx: number) => {
                const Icon = STEP_ICON[step.kind] || Clapperboard;
                const meta = STEP_KINDS.find((k) => k.id === step.kind);
                const coordsOpen = !!openCoords[step.id];
                const stepTitle = step.label || `${meta?.label || step.kind} ${idx + 1}`;
                return (
                  <div key={step.id} className="flex flex-col gap-2 rounded-md border bg-card/40 p-2.5 text-xs" data-builder-step={step.kind}>
                    <div className="flex items-center gap-1.5">
                      <span className="w-4 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{idx + 1}.</span>
                      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="font-medium">{meta?.label || step.kind}</span>
                      {(step.kind === "look" || step.kind === "move") && (
                        <Input
                          value={step.label || ""}
                          onChange={(e) => updateStep(step.id, { label: e.target.value })}
                          placeholder="Optional note…"
                          className="ml-1 h-6 max-w-[180px] border-transparent bg-transparent px-1.5 text-[11px] text-muted-foreground hover:border-border focus:border-border focus:bg-background focus:text-foreground"
                        />
                      )}
                      <span className="flex-1" />
                      <Button type="button" size="icon-sm" variant="ghost" className="size-6" disabled={idx === 0} title="Move up" onClick={() => moveStep(idx, -1)}><ArrowUp className="size-3.5" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" className="size-6" disabled={idx === spec.steps.length - 1} title="Move down" onClick={() => moveStep(idx, 1)}><ArrowDown className="size-3.5" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" className="size-6" title="Duplicate step" onClick={() => duplicateStep(idx)}><Copy className="size-3.5" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" className="size-6 text-muted-foreground hover:text-destructive" title="Delete step" onClick={() => removeStep(step.id)}><Trash2 className="size-3.5" /></Button>
                    </div>

                    {(step.kind === "look" || step.kind === "move") && (
                      <div className="flex flex-col gap-2 pl-5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" data-capture-step onClick={() => captureStepFrom3D(step.id, stepTitle)}>
                            <Video />Capture from 3D
                          </Button>
                          {ed.viewport && (
                            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => previewShotIn3D(step)}>
                              <Eye />Go there
                            </Button>
                          )}
                          <span className="ml-1 truncate font-mono text-[10.5px] text-muted-foreground">
                            ({step.eye.join(", ")}) → ({step.target.join(", ")})
                          </span>
                          <button
                            type="button"
                            className="ml-auto cursor-pointer text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                            onClick={() => setOpenCoords((m) => ({ ...m, [step.id]: !m[step.id] }))}
                          >
                            {coordsOpen ? "Hide numbers" : "Edit numbers"}
                          </button>
                        </div>

                        {coordsOpen && (
                          <div className="grid grid-cols-2 gap-2 rounded border bg-background/40 p-2">
                            <div className="flex flex-col gap-1">
                              <span className="text-[10.5px] text-muted-foreground">Camera position (X, Y, Z)</span>
                              <div className="grid grid-cols-3 gap-1">
                                {[0, 1, 2].map((axis) => (
                                  <NumberField key={axis} value={step.eye[axis]} step={50} onValue={(v) => { const eye = [...step.eye]; eye[axis] = Math.round(v); updateStep(step.id, { eye }); }} />
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[10.5px] text-muted-foreground">Looks at (X, Y, Z)</span>
                              <div className="grid grid-cols-3 gap-1">
                                {[0, 1, 2].map((axis) => (
                                  <NumberField key={axis} value={step.target[axis]} step={50} onValue={(v) => { const target = [...step.target]; target[axis] = Math.round(v); updateStep(step.id, { target }); }} />
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-1.5 text-muted-foreground">
                            <span>{step.kind === "look" ? "Blend (s)" : "Glide (s)"}</span>
                            <div className="w-16"><NumberField value={step.seconds} min={step.kind === "move" ? 0.1 : 0} max={60} step={0.25} onValue={(v) => updateStep(step.id, { seconds: v })} /></div>
                          </label>
                          {step.kind === "move" && (
                            <SelectBox className="h-7 text-xs" aria-label="Easing" value={step.how} onChange={(e) => updateStep(step.id, { how: e.target.value })}>
                              <option value="smooth">Smooth</option>
                              <option value="steady">Steady speed</option>
                            </SelectBox>
                          )}
                          <label className="flex items-center gap-1.5 text-muted-foreground">
                            <span>Hold (s)</span>
                            <div className="w-16"><NumberField value={step.hold} min={0} max={60} step={0.25} onValue={(v) => updateStep(step.id, { hold: v })} /></div>
                          </label>
                          <label className="flex items-center gap-1.5 text-muted-foreground">
                            <span>Zoom (°)</span>
                            <div className="w-16"><NumberField value={step.fov} min={10} max={110} step={1} onValue={(v) => updateStep(step.id, { fov: v })} /></div>
                          </label>
                        </div>
                      </div>
                    )}

                    {step.kind === "wait" && (
                      <div className="flex items-center gap-2 pl-5">
                        <span className="text-muted-foreground">Seconds</span>
                        <div className="w-20"><NumberField value={step.seconds} min={0.05} max={60} step={0.25} onValue={(v) => updateStep(step.id, { seconds: v })} /></div>
                      </div>
                    )}

                    {step.kind === "shake" && (
                      <div className="flex items-center gap-2 pl-5">
                        <span className="text-muted-foreground">Strength</span>
                        <SelectBox className="h-7 text-xs" value={step.how} onChange={(e) => updateStep(step.id, { how: e.target.value })}>
                          <option value="weak">Weak</option>
                          <option value="normal">Normal</option>
                          <option value="strong">Strong</option>
                        </SelectBox>
                      </div>
                    )}

                    {step.kind === "fade" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <SelectBox className="h-7 text-xs" value={step.action} onChange={(e) => updateStep(step.id, { action: e.target.value })}>
                          <option value="close">Close screen</option>
                          <option value="open">Open screen</option>
                        </SelectBox>
                        <SelectBox className="h-7 text-xs" value={step.how} onChange={(e) => updateStep(step.id, { how: e.target.value })}>
                          <option value="fade">Black fade</option>
                          <option value="circle">Circle wipe</option>
                          <option value="white">White fade</option>
                        </SelectBox>
                        <span className="text-muted-foreground">in</span>
                        <div className="w-16"><NumberField value={step.seconds} min={0.1} max={10} step={0.1} onValue={(v) => updateStep(step.id, { seconds: v })} /></div>
                        <span className="text-muted-foreground">s</span>
                      </div>
                    )}

                    {step.kind === "message" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <Input value={step.text} onChange={(e) => updateStep(step.id, { text: e.target.value })} placeholder="Message text…" className="h-7 min-w-[180px] flex-1 text-xs" />
                        <span className="text-muted-foreground">for</span>
                        <div className="w-16"><NumberField value={step.seconds} min={0.2} max={30} step={0.25} onValue={(v) => updateStep(step.id, { seconds: v })} /></div>
                        <span className="text-muted-foreground">s</span>
                      </div>
                    )}

                    {step.kind === "sound" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <SelectBox className="h-7 text-xs" value={step.mode} onChange={(e) => updateStep(step.id, { mode: e.target.value })}>
                          <option value="se">Sound effect</option>
                          <option value="me">Arpeggio (ME)</option>
                        </SelectBox>
                        <Input value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} placeholder={step.mode === "me" ? "ME_MAGIC_L" : "SE_SY_READ_RIDDLE_S"} className="h-7 min-w-[140px] flex-1 font-mono text-xs" />
                        {step.mode === "se" && <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => void pickSound(step.id, step.name)}>Pick…</Button>}
                      </div>
                    )}

                    {step.kind === "music" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <SelectBox className="h-7 text-xs" value={step.mode} onChange={(e) => updateStep(step.id, { mode: e.target.value })}>
                          <option value="play">Play music</option>
                          <option value="stop">Fade out</option>
                          <option value="back">Return to level music</option>
                        </SelectBox>
                        {step.mode === "play" && <Input value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} placeholder="STM_SMG2_BOSS_01A" className="h-7 min-w-[140px] flex-1 font-mono text-xs" />}
                        {step.mode === "stop" && <>
                          <span className="text-muted-foreground">over</span>
                          <div className="w-16"><NumberField value={step.seconds} min={0.1} max={10} step={0.25} onValue={(v) => updateStep(step.id, { seconds: v })} /></div>
                          <span className="text-muted-foreground">s</span>
                        </>}
                      </div>
                    )}

                    {step.kind === "switch" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <SelectBox className="h-7 text-xs" value={step.on ? "on" : "off"} onChange={(e) => updateStep(step.id, { on: e.target.value === "on" })}>
                          <option value="on">Turn on</option>
                          <option value="off">Turn off</option>
                        </SelectBox>
                        <span className="text-muted-foreground">switch</span>
                        <div className="w-20"><NumberField value={step.number} min={0} max={2000} step={1} onValue={(v) => updateStep(step.id, { number: Math.max(0, Math.round(v)) })} /></div>
                      </div>
                    )}

                    {step.kind === "anim" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <SelectBox className="h-7 text-xs" value={hasModel ? step.who : "player"} onChange={(e) => updateStep(step.id, { who: e.target.value })}>
                          <option value="player">Mario</option>
                          {hasModel && <option value="self">This object</option>}
                        </SelectBox>
                        <Input value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} placeholder="Wait" className="h-7 min-w-[140px] flex-1 font-mono text-xs" />
                      </div>
                    )}

                    {step.kind === "sheet" && (
                      <div className="flex flex-wrap items-center gap-2 pl-5">
                        <span className="text-muted-foreground">Sheet name</span>
                        <Input list="cb-sheets" value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} placeholder="DemoSheetName" className="h-7 min-w-[160px] flex-1 font-mono text-xs" />
                        {sheetNames.length > 0 && (
                          <datalist id="cb-sheets">{sheetNames.map((n) => <option key={n} value={n} />)}</datalist>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Grip id="cutscene-builder" gap={4} min={440} max={75} />
        {/* Right: live Lua preview */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border bg-[#17181b]">
          <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 text-[11px]">
            <span className="truncate font-mono text-foreground/90">{name || "Cutscene"}.lua</span>
            <div className="flex items-center gap-2">
              {check.errors.length > 0 ? (
                <span className="flex items-center gap-1 text-red-400"><CircleAlert className="size-3" />{check.errors.length} error</span>
              ) : (
                <span className="flex items-center gap-1 text-muted-foreground"><CheckCircle2 className="size-3 text-emerald-400" />Valid Lua</span>
              )}
              <button
                type="button"
                className="cursor-pointer rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => void navigator.clipboard.writeText(code).then(() => toast("Copied Lua", { duration: 1200 }))}
              >
                Copy
              </button>
            </div>
          </div>
          <div className="code-box min-h-0 flex-1 overflow-auto px-3 py-2.5">
            <pre className="m-0 font-mono text-[11.5px] leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
          {check.errors.length > 0 && (
            <div className="border-t border-border/60 px-3 py-2 text-[11px] text-red-300">
              Line {check.errors[0].line}: {check.errors[0].message}
            </div>
          )}
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button>
        <Button type="button" variant={canPlace && ed.stage ? "secondary" : "default"} disabled={!name || !!nameProblem || check.errors.length > 0} onClick={() => void saveScript(false)}>
          {editing ? "Update script" : "Save & open in Code"}
        </Button>
        {canPlace && ed.stage && (
          <Button type="button" disabled={!name || !!nameProblem || check.errors.length > 0} onClick={() => void saveScript(true)}>
            <MapPinPlus />{editing ? "Update & place in galaxy" : "Save & place in galaxy"}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}
