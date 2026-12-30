// Generates and parses visual Lua cutscene scripts for Super Mario Galaxy 2.
// Scripts created with the visual Cutscene Builder are plain, idiomatic SMG2 Lua with a single
// `-- @cutscene-builder {...}` footer comment so they can be reopened and edited visually at any time.

const MARKER = "-- @cutscene-builder ";

export const TRIGGER_KINDS = [
  { id: "area", label: "When Mario walks into an area", text: "Places an invisible touch sphere in the galaxy. Plays when Mario enters it." },
  { id: "switch", label: "When Switch A turns on", text: "Connect Switch A (SW_A) on this object to any button, enemy, or SwitchArea." },
  { id: "start", label: "When the galaxy starts", text: "Runs automatically when this object spawns in the galaxy." },
  { id: "spin", label: "When Mario spins this object", text: "Plays when Mario spins next to a visible object model." },
  { id: "level", label: "Whole-game script (on level start)", text: "Runs automatically via mod {} without placing an object in the galaxy." },
];

export const STEP_KINDS = [
  { id: "look", label: "Camera shot", text: "Jump or blend the camera to a framed 3D shot." },
  { id: "move", label: "Camera glide", text: "Glide the camera smoothly to a new 3D shot." },
  { id: "wait", label: "Wait", text: "Hold the cutscene for a number of seconds." },
  { id: "shake", label: "Camera shake", text: "Shake the camera (weak, normal, or strong)." },
  { id: "fade", label: "Screen fade", text: "Fade or iris-wipe to black/white, or open back up." },
  { id: "message", label: "Screen message", text: "Show text in the middle of the screen, then clear it." },
  { id: "sound", label: "Sound / Arpeggio", text: "Play a sound effect (SE_) or musical effect (ME_)." },
  { id: "music", label: "Music", text: "Change, fade out, or restore the stage music." },
  { id: "switch", label: "Switch", text: "Turn a galaxy or zone switch on or off." },
  { id: "anim", label: "Animation", text: "Play an animation on Mario or on this object." },
  { id: "sheet", label: "Play timeline cutscene", text: "Trigger a BCSV cutscene sheet by name." },
];

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const tidy = (v, digits = 2) => {
  const k = 10 ** digits;
  const r = Math.round(num(v) * k) / k;
  return Object.is(r, -0) ? 0 : r;
};
const vec3 = (arr, fallback = [0, 300, 1000]) => {
  const src = Array.isArray(arr) && arr.length >= 3 ? arr : fallback;
  return [Math.round(num(src[0], fallback[0])), Math.round(num(src[1], fallback[1])), Math.round(num(src[2], fallback[2]))];
};
const luaStr = (s) => JSON.stringify(String(s ?? ""));
const luaVec = (v) => `vec(${v[0]}, ${v[1]}, ${v[2]})`;

let nextId = 1;
const uid = () => `s${Date.now().toString(36)}_${nextId++}`;

/** Creates a default step object for the given step kind. */
export function createStep(kind, initial = {}) {
  const id = initial.id || uid();
  switch (kind) {
    case "look":
      return { id, kind: "look", label: initial.label || "", eye: vec3(initial.eye, [0, 400, 1200]), target: vec3(initial.target, [0, 150, 0]), seconds: Math.max(0, tidy(initial.seconds ?? 1)), fov: Math.max(10, Math.min(110, tidy(initial.fov ?? 45, 1))), hold: Math.max(0, tidy(initial.hold ?? 1.5)) };
    case "move":
      return { id, kind: "move", label: initial.label || "", eye: vec3(initial.eye, [800, 500, 1000]), target: vec3(initial.target, [0, 150, 0]), seconds: Math.max(0.1, tidy(initial.seconds ?? 2.5)), how: initial.how === "steady" ? "steady" : "smooth", fov: Math.max(10, Math.min(110, tidy(initial.fov ?? 45, 1))), hold: Math.max(0, tidy(initial.hold ?? 0.5)) };
    case "wait":
      return { id, kind: "wait", seconds: Math.max(0.05, tidy(initial.seconds ?? 1)) };
    case "shake":
      return { id, kind: "shake", how: ["weak", "normal", "strong"].includes(initial.how) ? initial.how : "normal" };
    case "fade":
      return { id, kind: "fade", action: initial.action === "open" ? "open" : "close", seconds: Math.max(0.1, tidy(initial.seconds ?? 0.5)), how: ["fade", "circle", "white"].includes(initial.how) ? initial.how : "fade" };
    case "message":
      return { id, kind: "message", text: String(initial.text ?? "Look ahead!"), seconds: Math.max(0.2, tidy(initial.seconds ?? 2.5)) };
    case "sound":
      return { id, kind: "sound", mode: initial.mode === "me" ? "me" : "se", name: String(initial.name ?? "SE_SY_READ_RIDDLE_S") };
    case "music":
      return { id, kind: "music", mode: ["play", "stop", "back"].includes(initial.mode) ? initial.mode : "play", name: String(initial.name ?? "STM_SMG2_BOSS_01A"), seconds: Math.max(0.1, tidy(initial.seconds ?? 1)) };
    case "switch":
      return { id, kind: "switch", number: Math.max(0, Math.round(num(initial.number, 0))), on: initial.on !== false };
    case "anim":
      return { id, kind: "anim", who: initial.who === "self" ? "self" : "player", name: String(initial.name ?? "Wait") };
    case "sheet":
      return { id, kind: "sheet", name: String(initial.name ?? "") };
    default:
      return { id, kind: "wait", seconds: 1 };
  }
}

/** Creates a default visual cutscene builder specification. */
export function defaultCutsceneSpec(opts = {}) {
  const shot = opts.shot || { eye: [0, 400, 1200], target: [0, 150, 0], fov: 45 };
  return {
    v: 1,
    description: opts.description || "Scripted cutscene built in SMG Advanced Editor.",
    trigger: {
      kind: opts.triggerKind || "area",
      radius: 300,
      model: opts.model || "",
      galaxy: opts.galaxy || "",
      once: true,
    },
    bars: "bars",
    returnSeconds: 1,
    steps: opts.steps || [
      createStep("look", { label: "Opening shot", eye: shot.eye, target: shot.target, fov: shot.fov, seconds: 1, hold: 1.5 }),
    ],
  };
}

/** Normalizes any parsed/partial spec into a clean, valid CutsceneBuilder spec. */
export function normalizeCutsceneSpec(raw = {}) {
  const t = raw.trigger || {};
  const triggerKind = TRIGGER_KINDS.some((x) => x.id === t.kind) ? t.kind : "area";
  const steps = Array.isArray(raw.steps) ? raw.steps.map((s) => createStep(s?.kind || "wait", s || {})) : [];
  return {
    v: 1,
    description: String(raw.description || "Scripted cutscene built in SMG Advanced Editor.").replace(/\r?\n/g, " ").trim(),
    trigger: {
      kind: triggerKind,
      radius: Math.max(20, Math.round(num(t.radius, 300))),
      model: String(t.model || "").replace(/[^\w]/g, ""),
      galaxy: String(t.galaxy || "").trim(),
      once: t.once !== false,
    },
    bars: raw.bars === "full" ? "full" : "bars",
    returnSeconds: Math.max(0, tidy(raw.returnSeconds ?? 1)),
    steps,
  };
}

/** Formats a single camera.look / camera.move snippet from a captured 3D shot. */
export function formatCameraSnippet(shot, kind = "look", seconds = 1) {
  const eye = vec3(shot?.eye), target = vec3(shot?.target);
  const fov = Math.round(num(shot?.fov, 45) * 10) / 10;
  const lines = [];
  if (kind === "move") {
    if (Math.abs(fov - 45) > 0.5) lines.push(`camera.zoom(${fov})`);
    lines.push(`camera.move(${luaVec(eye)}, ${luaVec(target)}, ${tidy(seconds)}, "smooth")`);
  } else {
    lines.push(`camera.look(${luaVec(eye)}, ${luaVec(target)}, ${tidy(seconds)})`);
    if (Math.abs(fov - 45) > 0.5) lines.push(`camera.zoom(${fov})`);
  }
  return lines.join("\n");
}

/** Generates idiomatic, compiler-clean SMG2 Lua code from a visual cutscene specification. */
export function buildCutsceneLua(rawSpec) {
  const spec = normalizeCutsceneSpec(rawSpec);
  const lines = [];
  if (spec.description) lines.push(`-- ${spec.description}`);

  const isMod = spec.trigger.kind === "level";
  const model = !isMod ? (spec.trigger.model || (spec.trigger.kind === "spin" ? "SignBoard" : "")) : "";
  const hasModel = !!model;
  if (isMod) {
    lines.push("mod {}");
  } else {
    const opts = [];
    if (model) opts.push(`  model = ${luaStr(model)},`);
    if (spec.trigger.kind === "area" || spec.trigger.kind === "spin") {
      opts.push(`  touch = ${spec.trigger.radius},`);
    }
    if (opts.length) {
      lines.push("object {");
      lines.push(...opts);
      lines.push("}");
    } else {
      lines.push("object {}");
    }
  }
  lines.push("");

  if (spec.trigger.once) {
    lines.push("local done = false");
    lines.push("");
  }

  const eventHeader = {
    area: "function onTouch()",
    switch: "function onSwitchOn()",
    start: "function onStart()",
    spin: "function onSpin()",
    level: spec.trigger.galaxy ? "function onLevelStart(galaxy)" : "function onLevelStart()",
  }[spec.trigger.kind];

  lines.push(eventHeader);
  if (isMod && spec.trigger.galaxy) {
    lines.push(`  if galaxy ~= ${luaStr(spec.trigger.galaxy)} then return end`);
  }
  if (spec.trigger.once) {
    lines.push("  if done then return end");
    lines.push("  done = true");
  }

  // Only acquire cutscene.start() if there are direct scripted steps before/outside a sheet call.
  const hasDirectSteps = spec.steps.some((s) => s.kind !== "sheet");
  let inCutscene = false;
  let cameraActive = false;
  let currentFov = 45;

  const openCutscene = () => {
    if (inCutscene) return;
    lines.push(`  while not cutscene.start(${luaStr(spec.bars)}) do wait() end`);
    inCutscene = true;
  };
  const closeCamera = () => {
    if (!cameraActive) return;
    if (Math.abs(currentFov - 45) > 0.1) {
      lines.push("  camera.zoom(45)");
      currentFov = 45;
    }
    lines.push(`  camera.back(${spec.returnSeconds})`);
    cameraActive = false;
  };
  const closeCutscene = () => {
    closeCamera();
    if (!inCutscene) return;
    lines.push("  cutscene.stop()");
    inCutscene = false;
  };

  if (hasDirectSteps && spec.steps[0]?.kind !== "sheet") {
    openCutscene();
  }

  for (const step of spec.steps) {
    switch (step.kind) {
      case "look": {
        openCutscene();
        if (step.label) lines.push(`  -- ${step.label.replace(/\r?\n/g, " ")}`);
        lines.push(`  camera.look(${luaVec(step.eye)}, ${luaVec(step.target)}, ${step.seconds})`);
        cameraActive = true;
        if (Math.abs(step.fov - currentFov) > 0.1) {
          lines.push(`  camera.zoom(${step.fov})`);
          currentFov = step.fov;
        }
        if (step.hold > 0) lines.push(`  wait(${step.hold})`);
        break;
      }
      case "move": {
        openCutscene();
        if (step.label) lines.push(`  -- ${step.label.replace(/\r?\n/g, " ")}`);
        if (!cameraActive) {
          lines.push("  camera.look(camera.position, camera.position + camera.front * 1000, 0)");
          cameraActive = true;
        }
        if (Math.abs(step.fov - currentFov) > 0.1) {
          lines.push(`  camera.zoom(${step.fov})`);
          currentFov = step.fov;
        }
        lines.push(`  camera.move(${luaVec(step.eye)}, ${luaVec(step.target)}, ${step.seconds}, ${luaStr(step.how)})`);
        if (step.hold > 0) lines.push(`  wait(${step.hold})`);
        break;
      }
      case "wait":
        openCutscene();
        lines.push(`  wait(${step.seconds})`);
        break;
      case "shake":
        openCutscene();
        lines.push(`  camera.shake(${luaStr(step.how)})`);
        break;
      case "fade":
        openCutscene();
        lines.push(`  screen.${step.action}(${step.seconds}, ${luaStr(step.how)})`);
        break;
      case "message":
        openCutscene();
        lines.push(`  screen.message(${luaStr(step.text)})`);
        lines.push(`  wait(${step.seconds})`);
        lines.push("  screen.clear()");
        break;
      case "sound":
        openCutscene();
        if (step.name) {
          lines.push(step.mode === "me" ? `  sound.arpeggio(${luaStr(step.name)})` : `  sound.play(${luaStr(step.name)})`);
        }
        break;
      case "music":
        openCutscene();
        if (step.mode === "play" && step.name) lines.push(`  music.play(${luaStr(step.name)})`);
        else if (step.mode === "stop") lines.push(`  music.stop(${step.seconds})`);
        else if (step.mode === "back") lines.push("  music.back()");
        break;
      case "switch":
        openCutscene();
        lines.push(step.on ? `  switches.turnOn(${step.number})` : `  switches.turnOff(${step.number})`);
        break;
      case "anim":
        openCutscene();
        if (step.name) {
          if (step.who === "self" && hasModel) lines.push(`  self:play(${luaStr(step.name)})`);
          else lines.push(`  player.play(${luaStr(step.name)})`);
        }
        break;
      case "sheet":
        if (step.name) {
          closeCutscene();
          lines.push(`  cutscene.play(${luaStr(step.name)})`);
        }
        break;
    }
  }

  closeCutscene();
  lines.push("end");
  lines.push("");

  // Persist compact metadata for lossless visual re-editing (strip volatile UI-only ids).
  const serialized = {
    ...spec,
    steps: spec.steps.map(({ id: _id, ...rest }) => rest),
  };
  lines.push(`${MARKER}${JSON.stringify(serialized)}`);
  lines.push("");
  return lines.join("\n");
}

/** Fast check whether a Lua script was built with the visual Cutscene Builder. */
export function isCutsceneBuilderScript(text) {
  return typeof text === "string" && text.includes(MARKER);
}

/** Extracts and normalizes the visual Cutscene Builder specification from a Lua script, or null. */
export function parseCutsceneBuilder(text) {
  if (typeof text !== "string") return null;
  const idx = text.lastIndexOf(MARKER);
  if (idx < 0) return null;
  const lineEnd = text.indexOf("\n", idx);
  const rawJson = text.slice(idx + MARKER.length, lineEnd < 0 ? undefined : lineEnd).trim();
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeCutsceneSpec(parsed);
  } catch {
    return null;
  }
}
