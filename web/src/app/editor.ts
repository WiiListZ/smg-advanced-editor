// The state of the whole editor: the games found on disk, the open mod and galaxy, the selection
// and every action. The interface reads it through useEditor() and calls its methods.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { openLanguages, readMessages, talkName } from "../../js/core/messages.js";
import { api, disk, withBackup } from "../../js/api.js";
import { Game, detectGame, findObjectData, GAMES, REGIONS } from "../../js/core/game.js";
import { DirectOverlay, FolderOverlay, PROGRAM, XmlOverlay } from "../../js/core/overlay.js"; import { patched } from "../../js/core/program.js"; import { knownChanges } from "./program-changes";
import { findMods } from "../../js/core/find-mods.js";
import { arrange, canOpen, FilesOverlay, gameOf, namesOf, OPENED } from "../../js/core/opened-files.js";
import { hashName } from "../../js/formats/bcsv.js";
import { changedFiles, dolPatches, iniPatches } from "../../js/core/import-mod.js";
import type { FoundMod } from "@/views/WhichMod";
import { openStage, listStages, KINDS, defaultRow, nextFree, layerLabel, rowId } from "../../js/core/stage.js";
import { readJapaneseNames } from "../../js/data/camera-words.js";
import { cleanDoc, setEngineDocs, setObjectDocs } from "../../js/data/object-docs.js";
import { isEngineObject, setEngineObjects } from "../../js/data/known-objects.js";
import { findRepairs, stageRepairs } from "../../js/core/repairs.js";
import { engineCode, engineDocs, engineObjects, engineVersion, gleProblems, hasGle, openSystem, registered, zoneTable } from "../../js/core/gle.js";
import { listLanguages, pickLanguage, loadNames, setObjectDatabase, objectInfo, zoneTitle, messageFolder } from "../../js/core/names.js";
import { lettersForTitles } from "../../js/core/big-letters.js";
import { openLighting } from "../../js/core/lights.js";
import { OWN } from "../../js/data/own-objects.js";
import { factoryNames } from "../../js/core/factory.js";
import { ModelLibrary } from "../../js/editor/library.js";
import { Viewport } from "../../js/editor/viewport.js";
import { groupGalaxies, miniatureOf } from "../../js/data/worlds.js";
import { sceneOf, worldMaps } from "../../js/core/make-galaxy.js";
import { worldTitle } from "../../js/core/world-map.js";
import { isSky } from "../../js/data/object-models.js";
import { areaNote } from "../../js/data/object-notes.js";
import { findProblems } from "../../js/core/checks.js";
import { FIRST_WORDS, giveWords, speechless } from "../../js/core/speakers.js";
import { addPath, givePaths, pathTargets, pathless } from "../../js/core/paths.js";
import { Scripts } from "../../js/core/scripts.js";
import { dialogs } from "./dialogs-store";
import { modelNameOf } from "../../js/data/object-models.js";
import { STAR_OBJECT } from "../../js/core/star-look.js";
import { opened } from "./opened";
import { readSizes } from "./sizes";
import { go, inMain, listen, openHome, ready, tell } from "./windows";
import { collision } from "./collision";
import { codeProblems } from "@/views/code/make-code";

export type Workspace = "home" | "galaxies" | "level" | "models" | "screens" | "cutscenes" | "text" | "audio" | "tables" | "files" | "syati" | "mod" | "worldmap" | "gle";
export type GameId = "smg1" | "smg2";
export interface GameFolder { id: GameId; root: string; region: string; code: string }
/** own: what was changed without making a mod. The editor makes this one by itself. */
export interface ModInfo { own?: boolean; name: string; author: string; description: string; game: GameId; region: string; id: string; version: string; created?: string; /** built: mark of the code in the file the game loads. */ syati?: { on: boolean; built?: string; loader?: boolean; modules?: string[] }; /** Galaxy Level Engine: its memory patches, for one region. */ gle?: { version: string; region: string; patches: string }; /** Copies that keep the behaviour of an object with code of its own: new name → object. */ unique?: Record<string, string>; patches?: string; /** What was written about the objects this mod adds (data/object-docs.js). */ objects?: Record<string, ObjectDoc> }
export interface ObjectDoc { title?: string; notes?: string; group?: string; options?: Record<string, { name: string; text?: string; values?: [number, string][] }> }
/** path: the mod's folder, or its Riivolution XML. */
export interface Mod { path: string; info: ModInfo; xml?: boolean; /** Not a mod: files opened by themselves, saved where they are (opened-files.js). */ files?: boolean }
/** Something opened by itself. Without a path it was dropped here, and only its data is known. */
export interface OpenedItem { path?: string; dir?: boolean; files?: { path: string; size: number; time: number }[]; more?: boolean; name?: string; data?: Uint8Array }
/** The steps that were there when an editor was opened, and the last of them. */
export interface WorkMark { steps: Set<any>; top: any }
export interface Entry { key: string; kind: string; row: any; zone: any; layer: string; part: string; table: any; inst: any; zm: any; handle?: number; index?: number; path?: Entry; assets?: any[]; world: any; visible: boolean }
const KIND_FILES: Record<string, string> = { object: "ObjInfo", mappart: "MapPartsInfo", child: "ChildObjInfo", gravity: "PlanetObjInfo", area: "AreaObjInfo", camarea: "CameraCubeInfo", start: "StartInfo", pos: "GeneralPosInfo", demo: "DemoObjInfo", sound: "SoundInfo", zone: "StageObjInfo" };

class Editor {
  version = 0;
  #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  notify = () => { this.version++; for (const fn of [...this.#listeners]) fn(); };

  ready = false;
  info: any = {};
  settings: any = {};
  /** The folder of the game being worked on: one at a time, recognised from its files. */
  base: GameFolder | null = null;
  game: any = null;
  mod: Mod | null = null;
  workspace: Workspace = "home";
  /** This window was opened for one galaxy: Home and the other mods are in the main one. */
  solo = !!opened.stage;
  stages: { galaxies: any[]; zones: any[] } = { galaxies: [], zones: [] };
  names: { galaxies: Map<string, string>; stars: Map<string, string> } = { galaxies: new Map(), stars: new Map() };
  languages: string[] = [];
  language: string | null = null;
  stage: any = null;
  library: any = null;
  viewport: any = null;
  selection: Entry[] = [];
  scenario = 1;
  zone: string | null = null; // zone new things go into
  layer = "Common";
  hover: any = null;
  loadingModels = 0;
  /** Grows when new models can be seen, a moment after they are loaded: pictures made with the 3D view are drawn again. */
  drawable = 0;
  busy: { title: string; detail?: string; value?: number } | null = null;
  /** The window was asked to close while it was busy: it does when that is done. */
  leaving = false;
  playing = true;
  mode = "translate";
  view = "models";
  placing: any = null;
  levelTab = "outline";
  /** Part of the Code section: the scripts, the modules or the build. */
  codeTab: "scripts" | "learn" | "modules" | "build" = "scripts";
  /** What the Cameras tab shows: the intro of the star, the cameras while playing, or every camera file of the game. */
  cameraTab: "intro" | "play" | "files" = "intro";
  /** The 3D view shows the picture of a camera: its edges are drawn over it. */
  /** The Add panel over the 3D view: the group it opens with ("" for all), or null while closed. */
  snap = { move: 0, turn: 0, ground: false };
  // What the Inspector shows when it is not the selection: a camera or a light.
  inspecting: { type: "camera"; zone: string; row: any } | null = null;
  problems: any[] = [];
  tableTarget: { path: string; inner: string } | null = null;
  textTarget: { doc: string; name?: string } | null = null;
  modelTarget: string | null = null; /** The things of the galaxy the model was opened from. */ modelFrom: Entry[] = []; /** The model opens on the same texture and material as the one before (its copy). */ modelKeep = false;
  databaseReady = false;
  /** What the game's own program can put into a level: name to kind. Empty when only the mod's files are there. */
  factory = new Map<string, string>();
  /** Japanese object names of the open game, to its internal names. */
  japanese = new Map<string, string>();
  previewStamp = Date.now().toString(36);
  worlds: Map<string, number> = new Map(); minis: Map<string, string> = new Map();
  /** Galaxy Level Engine, when the mod has it: its tables and the galaxies it knows. */
  gle: { system: any; registered: string[] } | null = null;
  /** The version of Galaxy Level Engine the open mod was made with, 0 without it. Version 1 has other tables: `gle` stays empty. */
  engine = 0;
  /** The folder of the game has code for Syati in it: somebody else's mod, as a whole disc. */
  customCode = false;
  clipboard: { kind: string; values: any; points?: any[] }[] = [];

  // ---- Start --------------------------------------------------------------------------------
  async start() {
    try {
      this.info = await api.info(); this.settings = await api.settings(); readSizes(this.settings);
      this.playing = this.settings.animations !== false; await this.readDatabase(); this.docs = await api.objectDocs().catch(() => ({})); this.#useDocs();
      // Folders chosen before are remembered, but only one game is in use: the last one.
      for (const id of (this.settings.game ? [this.settings.game] : [this.mods.find((m) => m.path === this.settings.lastMod)?.info.game, "smg2", "smg1"]) as GameId[]) if (!this.base) this.base = await this.#remembered(id);
      listen(); if (this.info.open?.length && !opened.stage) { this.ready = true; await this.openPaths(this.info.open, true); } if (!this.game) await this.#goOn();
    } catch (e) { this.fail("The editor could not start", e); }
    this.ready = true; this.notify();
  }
  /** Opens what was being worked on, or the galaxy this window is for. */
  async #goOn() {
    const { stage, project, game, go: place } = opened;
    if (stage) {
      if (game && this.base?.id !== game) await this.#workOn(game as GameId); this.ready = true; if (project) await this.#openAny(project); if (!this.game) await this.browseGame(game as GameId);
      await this.openStage(stage); if (place) await go(place); ready(); return;
    }
    // It starts with the game itself. The last mod is only opened for those who want that, or when a mod is all there is.
    const last = this.mods.find((m) => m.path === this.settings.lastMod && !m.info.own && (this.base ? this.settings.openLast === true && m.info.game === this.base.id : m.xml));
    if (last && await api.exists(last.xml ? last.path : `${last.path}/mod.json`)) await this.#openAny(last.path); if (!this.game && this.base) await this.browseGame(); if (place) setTimeout(() => void go(place), 0);
  }
  #openAny(path: string) { if (path.startsWith("opened:")) return this.#openFiles(path); return /\.xml$/i.test(path) ? this.openXml(path, true) : this.#openProject(path); }
  async saveSettings(patch: any) { this.settings = { ...this.settings, ...patch }; this.notify(); await api.saveSettings(patch); tell({ type: "settings" }); }
  /** moved: the changes to the game went into its files, or out of them. */
  async settingsElsewhere(moved = false) { this.settings = await api.settings(); readSizes(this.settings); this.applyViewSettings(); if (moved) await this.#sameFiles(); this.notify(); }
  async readDatabase() { const db = this.settings.objectNames !== false ? await api.objectDb().catch(() => null) : null; setObjectDatabase(db); this.databaseReady = !!db; this.notify(); }
  /** What the person wrote about the objects of the games. Those of a mod's own objects are in the mod. */
  docs: Record<string, ObjectDoc> = {};
  #useDocs() { setObjectDocs(this.docs, this.mod?.info.objects); }
  /** Writes about some objects (null takes away what was written). ofMod: they belong to the open mod. */
  async describe(changes: Record<string, ObjectDoc | null>, ofMod: (name: string) => boolean) {
    const mine = { ...this.docs }, own = { ...this.mod?.info.objects }; let a = false, b = false;
    for (const [name, doc] of Object.entries(changes)) { const c = cleanDoc(doc) as ObjectDoc | null, inMod = !!this.mod && (ofMod(name) || name in own); if (inMod) { b = true; if (c) own[name] = c; else delete own[name]; } if (!inMod || !c) { a ||= !inMod || name in mine; if (c) mine[name] = c; else delete mine[name]; } }
    if (a) this.docs = mine; try { if (b) await this.updateMod({ objects: Object.keys(own).length ? own : undefined }); this.#useDocs(); this.notify(); if (a) await api.saveObjectDocs(mine); } catch (e) { this.fail("The description could not be saved", e); }
  }
  /** Downloads the community's descriptions of the objects. */
  async syncObjects() {
    try { const db = await api.objectDb(true); setObjectDatabase(db); this.databaseReady = true; this.settings.objectNames = true; void api.saveSettings({ objectNames: true }); this.notify(); toast.success(`Descriptions of ${db.Objects.length} objects`); }
    catch (e) { this.fail("The object descriptions could not be downloaded", e); }
  }
  fail(title: string, e: unknown) { const text = String((e as Error)?.message || e); console.error(title, e); toast.error(title, { description: text, duration: 9000 }); }
  /** failed: what to say when it did not work. */
  async during<T>(title: string, fn: (step: (detail: string, value?: number) => void) => Promise<T>, failed = title): Promise<T | null> {
    this.busy = { title }; this.notify();
    let last = 0;
    try { return await fn((detail, value) => { this.busy = { title, detail, value }; const t = performance.now(); if (t - last > 60) { last = t; this.notify(); } }); }
    catch (e) { this.fail(failed, e); return null; }
    finally { this.busy = null; this.notify(); }
  }

  // ---- Games --------------------------------------------------------------------------------------
  async #remembered(id: GameId): Promise<GameFolder | null> { const g = this.settings.games?.[id]; return g?.root && await api.exists(`${g.root}/files`) ? { id, root: g.root, region: g.region, code: g.code } : null; }
  /** From now on the editor works on this game. Its folder can be missing when only a mod of it is open. */
  async #workOn(id: GameId, folder?: GameFolder) {
    this.base = folder || await this.#remembered(id); const { root, region, code } = this.base || {} as GameFolder;
    await this.saveSettings({ game: id, ...(this.base ? { games: { ...this.settings.games, [id]: { root, region, code } } } : {}) });
  }
  #closeAll() { this.closeStage(); this.game = null; this.gle = null; this.engine = 0; setEngineObjects(null); setEngineDocs(null); this.mod = null; this.workspace = "home"; this.#useDocs(); }
  /** Opens a folder as what it is: the game itself, or a mod, whoever made it. */
  async openFolder(folder?: string | null) {
    if (inMain()) return; folder ??= await api.pickFolder("Open the folder of a game or of a mod", (this.modName ? this.mod!.path.replace(/\/[^/]*$/, "") : this.base?.root) || this.settings.lastGameFolder || ""); if (!folder) return;
    if (!(await api.exists(`${folder}/mod.json`))) {
      const seen = await this.during("Looking at the folder", () => detectGame(disk, folder!) as Promise<any[]>); if (!seen) return;
      // A few loose files are a mod, once the game itself is known.
      if (seen.some((g) => !g.patched && (g.whole || !this.base))) { await this.chooseGameFolder(null, folder, false, true); return; }
    }
    await this.openPaths([folder]);
  }
  /** Asks for the folder of the game and sees which one it is; the editor then opens it. only: the game a mod needs. alone: without the mod that is open. False: nothing chosen. */
  async chooseGameFolder(only: GameId | null = null, folder?: string | null, forMod = false, alone = false): Promise<boolean> {
    if (inMain()) return false; folder ??= await api.pickFolder(only ? `Choose the folder of ${GAMES[only].name}` : "Choose the folder of the game", this.base?.root || this.settings.lastGameFolder || "");
    if (!folder) return false;
    const found = await this.during("Looking for the game", async () => {
      const seen = await detectGame(disk, folder!) as any[], all = seen.filter((g) => !g.patched && (!only || g.id === only)) as GameFolder[]; if (!all.length && seen.some((g) => g.patched)) throw new Error("This is the disc of a mod made with Galaxy Level Engine, not the game itself. Set the folder of the original game, then take this one in with “Import a mod”.");
      if (!all.length) throw new Error(`${only ? GAMES[only].name : "Super Mario Galaxy"} was not found in this folder: it should hold the folders "files" and "sys".`); return all;
    }); if (!found) return false;
    let g = found[0]; const title = (x: GameFolder) => `${GAMES[x.id].name} (${(REGIONS as any)[x.region] || x.region})`;
    if (found.length > 1) { const v = await dialogs.form({ title: "Which game?", description: "This folder holds more than one. The editor works on one at a time.", confirmLabel: "Use it", fields: [{ key: "game", label: "Game", type: "select", value: "0", options: found.map((x, i) => [String(i), `${title(x)}, ${x.root.split("/").slice(-2).join("/")}`]) }] }); if (!v) return false; g = found[Number(v.game)]; }
    const mod = !alone && this.modName && this.mod!.info.game === g.id ? this.mod : null, same = this.base?.root === g.root && this.game?.id === g.id && !(alone && this.modName);
    if (!forMod && !same && !(await this.mayLeave())) return false;
    if (!same) this.#closeAll(); await this.#workOn(g.id, g); await this.saveSettings({ lastGameFolder: folder, ...(alone ? { lastMod: null } : {}) });
    toast.success(title(g), { description: "The editor is set for this game." });
    if (!forMod && !same) { if (mod) await this.openMod(mod.path); else await this.browseGame(g.id); } return true;
  }
  /** Makes sure the editor is set for the game of a mod. */
  async #needGame(id: GameId, name: string) {
    if (!GAMES[id]) { this.fail("This mod cannot be opened", `It is for a game the editor does not know (${id}).`); return false; }
    if (this.base?.id === id) return true; const g = await this.#remembered(id); if (g) { this.#closeAll(); await this.#workOn(id, g); return true; }
    if (!(await dialogs.confirm({ title: `${name} is a mod for ${GAMES[id].name}`, description: "The editor works on one game at a time. To open this mod, choose the folder of that game.", confirmLabel: "Choose the folder…" }))) return false;
    return this.chooseGameFolder(id, null, true);
  }
  async forgetGame() { const id = this.base?.id; if (!id || inMain() || !(await this.mayLeave())) return; this.#closeAll(); this.base = null; const games = { ...this.settings.games }; delete games[id]; await this.saveSettings({ games, game: null }); }
  get mods(): Mod[] { return this.settings.mods || []; }
  /** The folder new mods are made in. */
  get modsFolder(): string { return (this.settings.modsFolder || this.info.modsFolder || "").replaceAll("\\", "/").replace(/\/+$/, ""); }
  /** Are changes saved into the game's own files? The settings can keep them apart from it. */
  get direct() { return this.settings.keepApart !== true; }
  /** Which game the editor is set for: the one that is open, or the one of the folder. */
  get gameId(): GameId | undefined { return this.game?.id || this.base?.id; }
  /** Is the game itself being changed: no mod is open, and nothing is kept apart. */
  get inGame() { return this.direct && !this.modName; }
  /** Are only some files open, and neither a game nor a mod? */
  get filesOnly() { return !!this.mod?.files; }
  /** Something open came without its place on the disk: another window could not read it. */
  get onlyHere() { return this.filesOnly && this.#items.some((x) => !x.path); }
  #overlay(mod: Mod) { return mod.info.own && this.direct && this.base ? new DirectOverlay(disk, mod.path, this.base.root) : new FolderOverlay(disk, mod.path); }
  /** The files changed in the game itself, also while a mod is open; null when nothing is. */
  async changedInGame(): Promise<any> { const g = this.base, own = this.direct && g ? await this.#hasOwn() : null; if (!own) return null; const o = new DirectOverlay(disk, own, g!.root); await o.refresh(); return o.files.size ? o : null; }
  /** The program of the game: as it is, and as it was before the editor changed it. */
  async program(g: GameFolder | null | undefined = this.base, own?: string | null): Promise<{ now: Uint8Array; original: Uint8Array } | null> {
    if (!g) return null; const now = await disk.read(`${g.root}/sys/${PROGRAM}`).catch(() => null); if (!now) return null; const home = own ?? await this.#hasOwn(g); if (!home) return { now, original: now };
    const o = new DirectOverlay(disk, home, g.root); await o.refresh(); const kept = o.original(PROGRAM); return { now, original: (kept && await disk.read(kept).catch(() => null)) || now };
  }
  /** For what only works in a mod (code, Galaxy Level Engine) or is made to be shared: without one, a mod is made first. why: the reason, for the person. */
  async needMod(why: string) { if (this.filesOnly) { toast("Only the opened files are being edited", { description: "Close them from the File menu to work on the game or on a mod." }); return false; } if (!this.inGame) return this.ensureMod(); if (!this.game) { toast("Open a game first"); return false; } if (inMain("home:newMod")) return false; await dialogs.open("newMod", { game: this.game.id, why }); return !!this.modName; }
  /** bring: the changes made to the game until now go into the mod too. fresh: it starts from what is on the disk, and what is not saved yet stays out of it. */
  async createMod(values: { name: string; author: string; description: string; game: GameId; folder: string; bring?: boolean; fresh?: boolean }) {
    const g = this.base; if (g?.id !== values.game) throw new Error("Set the folder of the game first");
    const id = values.name.replace(/[^\w-]+/g, "") || "MyMod", taken = !values.fresh && this.game && !this.mod && this.game.id === values.game;
    const info: ModInfo = { name: values.name, author: values.author, description: values.description, game: values.game, region: g.region, id, version: "1.0", created: new Date().toISOString() };
    const { path } = await withBackup(`Create mod ${values.name}`, async () => {
      const made = await api.createMod(values.folder, info);
      const from = values.bring && this.mod?.info.own ? this.mod : null; if (from) {
        const { name: _n, own: _o, id: _i, created: _c, author: _a, description: _d, ...rest } = from.info, files = ([...this.game.overlay.files.values()] as any[]).filter((f) => f.path !== PROGRAM); let i = 0;
        // What was changed in the program goes along as memory patches.
        const p = this.game.overlay.files.has(PROGRAM) && await this.program(), lines = p ? dolPatches(p.original, p.now) || [] : []; if (lines.length) rest.patches = `${rest.patches || ""}\n${lines.join("\n")}`.trim();
        await this.during("Making the mod", async (step) => {
          await Promise.all(Array.from({ length: 6 }, async () => { while (i < files.length) { const f = files[i++]; step(`Copying ${f.path}`, i / files.length); await api.copy(f.abs, `${made.path}/files/${f.path}`); } }));
          if (await api.exists(`${from.path}/scripts`)) await api.copy(`${from.path}/scripts`, `${made.path}/scripts`); await disk.write(`${made.path}/mod.json`, new TextEncoder().encode(JSON.stringify({ ...rest, ...info }, null, 2)));
        });
      }
      return made;
    });
    const from = values.bring && this.mod?.info.own ? this.mod : null;
    // Everything stays open: what is not saved yet goes into the mod with the next save.
    if (values.fresh) await this.#openProject(path); else if (taken || from) { await this.#adopt(path); await this.readGle(); this.#useDocs(); this.notify(); } else await this.openMod(path);
  }
  // Beside the game itself the editor keeps a folder: with the originals of the files that were changed (or,
  // when changes are kept apart, with the changed files), the scripts and the notes. One for each folder of a game.
  #ownKey(g: GameFolder) { return `${g.id}${g.region}@${g.root.replaceAll("\\", "/").toLowerCase()}`; }
  #ownName(g: GameFolder) { return `${this.modsFolder}/My changes to ${GAMES[g.id].name.replace("Super Mario ", "")} (${(REGIONS as any)[g.region] || g.region})`; }
  async #hasOwn(g = this.base): Promise<string | null> {
    if (!g) return null; const own = (this.settings.own || {}) as Record<string, string>, here = own[this.#ownKey(g)]; if (here) return await api.exists(`${here}/mod.json`) ? here : null;
    // One made before there was a folder for each: it belongs to the first folder of the game that asks.
    const old = own[`${g.id}${g.region}`] || this.#ownName(g), taken = Object.entries(own).some(([k, p]) => k.includes("@") && p.toLowerCase() === old.toLowerCase()); if (taken || !(await api.exists(`${old}/mod.json`))) return null;
    await this.saveSettings({ own: { ...own, [this.#ownKey(g)]: old } }); return old;
  }
  /** Made by the first save, without asking. */
  async #makeOwn() {
    const g = this.base; if (!g) { this.fail("The changes cannot be kept", "Set the folder of the game first."); return; }
    let path = await this.#hasOwn(); if (!path) { const name = this.#ownName(g), short = GAMES[g.id].short; path = name; for (let n = 2; await api.exists(path); n++) path = `${name} ${n}`; await api.createMod(path, { own: true, name: `My ${short}`, author: this.settings.author || "", description: "", game: g.id, region: g.region, id: `My${short.replace(" ", "")}`, version: "1.0", created: new Date().toISOString() }); await this.saveSettings({ own: { ...this.settings.own, [this.#ownKey(g)]: path } }); }
    await this.#adopt(path);
  }
  // Puts what was kept apart into the game; the originals are kept. Changes with code cannot go there: they become a mod. Returns its path.
  async #intoGame(own: string, g: GameFolder, step: (d: string, v?: number) => void) {
    const { info } = await api.openMod(own), p = info.patches ? await this.program(g, own) : null, { known, others: code } = p ? knownChanges(p.now, info.patches) : { known: "", others: info.patches || "" };
    if (!info.gle && !/<memory/i.test(code)) {
      const o = new DirectOverlay(disk, own, g.root); await o.moveIn(step as any); if (!known) return null;
      await o.keep(PROGRAM); await disk.write(o.target(PROGRAM), patched(p!.now, known)); await disk.write(`${own}/mod.json`, new TextEncoder().encode(JSON.stringify({ ...info, patches: code || undefined }, null, 2))); if (this.mod?.path === own) this.mod.info = { ...this.mod.info, patches: code || undefined }; return null;
    }
    const { own: _o, ...rest } = info, mod = { path: own, info: { ...rest, name: `My ${GAMES[g.id].short} mod` } }, { [this.#ownKey(g)]: _k, [`${g.id}${g.region}`]: _l, ...others } = this.settings.own || {}; await disk.write(`${own}/mod.json`, new TextEncoder().encode(JSON.stringify(mod.info, null, 2)));
    await this.saveSettings({ own: others, mods: [mod, ...this.mods.filter((m) => m.path.toLowerCase() !== own.toLowerCase())] }); return own;
  }
  /** Before the game opens: changes that are still kept apart go into it, now that the editor changes the game itself. */
  async #settle(own: string) {
    const g = this.base; if (!this.direct || !g || this.solo) return; const n = (await new DirectOverlay(disk, own, g.root).waiting()).length; if (!n) return; this.ready = true; this.notify();
    const yes = await dialogs.confirm({ title: "Put your changes into the game?", description: `Until now the ${n === 1 ? "file" : `${n} files`} you changed ${n === 1 ? "was" : "were"} kept in a folder apart. The editor now saves into the game's own files: ${g.root}\n\nThe originals are kept, and “Your changes” can put them back.`, confirmLabel: "Put them into the game", cancelLabel: "Keep them apart" });
    if (!yes) { await this.saveSettings({ keepApart: true }); return; }
    const mod = await this.during("Putting your changes into the game", (step) => this.#intoGame(own, g, step)); if (mod) toast("Your changes are a mod now", { description: "They have code, which only a mod can load." }); else toast.success("Your changes are in the game"); return mod;
  }
  /** Saves into the game's own files, or into a folder apart from them. What is changed already goes along; this window and the others stay as they are. */
  async setKeepApart(on: boolean) {
    if (on !== this.direct || inMain()) return; const all: { g: GameFolder; own: string; o: DirectOverlay; n: number }[] = [];
    for (const id of ["smg1", "smg2"] as GameId[]) { const g = this.base?.id === id ? this.base : await this.#remembered(id), own = await this.#hasOwn(g); if (!g || !own) continue; const o = new DirectOverlay(disk, own, g.root); await o.refresh(); all.push({ g, own, o, n: on ? o.files.size : (await o.waiting()).length }); }
    const n = all.reduce((s, x) => s + x.n, 0); if (n && !(await dialogs.confirm(on ? { title: "Take your changes out of the game?", description: `${n} changed ${n === 1 ? "file goes" : "files go"} into a folder apart, and the game gets its originals back. In the editor nothing looks different.`, confirmLabel: "Take them out" } : { title: "Put your changes into the game?", description: `${n} changed ${n === 1 ? "file goes" : "files go"} into the game's own folder. The originals are kept, and “Your changes” can put them back.`, confirmLabel: "Put them into the game" }))) return;
    const mod = await this.during(on ? "Taking your changes out of the game" : "Putting your changes into the game", async (step) => withBackup(on ? "Take changes out of the game" : "Put changes into the game", async () => {
      let made: string | null = null; if (on) { for (const x of all) { const p = x.o.files.has(PROGRAM) && await this.program(x.g, x.own), lines = p ? dolPatches(p.original, p.now) || [] : []; await x.o.moveOut(step as any); if (lines.length) { const { info } = await api.openMod(x.own), patches = `${info.patches || ""}\n${lines.join("\n")}`.trim(); await disk.write(`${x.own}/mod.json`, new TextEncoder().encode(JSON.stringify({ ...info, patches }, null, 2))); if (this.mod?.path === x.own) this.mod.info = { ...this.mod.info, patches }; } } await this.saveSettings({ keepApart: true }); } else { await this.saveSettings({ keepApart: false }); for (const x of all) if (x.n) { const m = await this.#intoGame(x.own, x.g, step); if (m && this.mod?.path === m) made = m; } } return made;
    }));
    if (mod) await this.#openProject(mod); else await this.#sameFiles(); tell({ type: "settings", moved: true }); this.notify();
  }
  /** The same changes in another place: only where they are is looked up again. */
  async #sameFiles() { if (!this.mod?.info.own || !this.game) return; this.game.overlay = this.#overlay(this.mod); await this.game.refreshMod(); }
  // A mod made while the game is open without one takes in what was already changed.
  async #adopt(path: string) {
    const { path: root, info } = await api.openMod(path), mod = { path: root.replaceAll("\\", "/"), info }, game = this.game; game.overlay = this.#overlay(mod); await game.refreshMod(); if (!game.scripts?.list.length) game.scripts = await Scripts.open(game); else await game.scripts.seen();
    this.mod = mod;
    await this.saveSettings({ mods: [this.mod, ...this.mods.filter((m) => m.path.replaceAll("\\", "/").toLowerCase() !== mod.path.toLowerCase())].slice(0, 200), lastMod: mod.path });
  }
  /** For what goes straight into the files: makes the place where changes are kept. False: nothing should be done. */
  async ensureMod() { if (!this.game) { toast("Open a game first"); return false; } if (!this.mod) try { await this.#makeOwn(); } catch (e) { this.fail("The changes cannot be kept", e); } return !!this.mod; }
  /** The name of the open mod; null while the changes are to the game itself. */
  get modName(): string | null { return this.mod && !this.mod.info.own ? this.mod.info.name : null; }
  /** Opens the mod in a folder, whatever made it: a project of this editor, a Riivolution XML with its files, or loose files. */
  async openMod(path?: string | null) {
    if (inMain("home:mods")) return; if (path && /\.xml$/i.test(path)) return this.openXml(path);
    if (!(await this.mayLeave())) return;
    path ??= await api.pickFolder("Choose the folder of a mod");
    if (!path) return; if (await api.exists(`${path}/mod.json`)) return this.#openProject(path);
    const m = await this.#lookFor(path.replaceAll("\\", "/").replace(/\/+$/, "")); if (!m) return;
    if (m.kind === "project") return this.#openProject(m.path); if (m.kind === "xml") return this.openXml(m.path, true); return this.importFiles(m);
  }
  /** Takes in a mod somebody packed: the archive (its path, or its bytes when it was dropped here) is unpacked among the mods and opened. False: nothing was. */
  async importMod(from: { file?: string; name?: string; data?: Uint8Array }) {
    if (inMain("home:import") || !(await this.mayLeave())) return false; const home = this.modsFolder, before = this.mod?.path; if (!home) { this.fail("The mod was not imported", "Choose a folder for your mods first."); return false; }
    const made = await this.during("Unpacking the mod", () => api.unpackMod(from, home) as Promise<{ path: string }>, "The mod was not imported"); if (!made) return false; let kept = false; const path = made.path.replaceAll("\\", "/");
    try {
      const m = await this.#lookFor(path); if (!m) return false; if (m.kind === "files") await this.importFiles({ ...m, packed: true });
      else {
        if (m.kind === "project" && JSON.parse(new TextDecoder().decode((await disk.read(`${m.path}/mod.json`))!)).own) throw new Error("This is the folder the editor keeps beside a game, with the originals of what was changed. It is not a mod.");
        const to = ((await api.unpacked(made.path, true)) as string).replaceAll("\\", "/"), at = to + m.path.slice(path.length); kept = true; if (m.kind === "project") await this.#openProject(at); else await this.openXml(at, true);
      }
    } catch (e) { this.fail("The mod was not imported", e); } finally { if (!kept) await api.unpacked(made.path, false).catch(() => {}); }
    if (!this.mod || this.mod.path === before) return false; if (kept) toast.success(`${this.mod.info.name} is one of your mods now`, { description: this.mod.path.slice(home.length + 1).split("/")[0] === this.mod.info.name ? undefined : `Its folder is “${this.mod.path.slice(home.length + 1).split("/")[0]}”.` }); return true;
  }
  async #lookFor(path: string): Promise<FoundMod | null> {
    const low = (s: string) => s.replaceAll("\\", "/").toLowerCase(), regionOf = (id: GameId | null) => (this.base && (!id || this.base.id === id) ? this.base.region : id ? this.settings.games?.[id]?.region : undefined);
    const found = await this.during("Looking for the mod", async (step) => { step(path); return findMods(disk, path, { region: this.base?.region || null }) as Promise<any[]>; }); if (!found) return null;
    const isGame = (m: any) => m.kind === "files" && Object.values(this.settings.games || {}).some((g: any) => g?.root && low(m.path) === `${low(g.root)}/files`), all = found.filter((m) => !isGame(m) && (m.kind !== "xml" || m.named)).map((m) => ({ ...m, fits: !m.regions.length || !regionOf(m.game) || m.regions.includes(regionOf(m.game)) })) as FoundMod[];
    const good = all.filter((m) => m.fits && (m.kind !== "xml" || m.files)), list = good.length ? good : all;
    if (!list.length) { this.fail("No mod was found", found.some(isGame) ? "This is the folder of the game itself: “Open folder…” opens it. Mods are opened from their own folder." : found.length ? "The Riivolution XML here only changes the code of the game: it has no files to edit." : "A mod is a folder with a Riivolution XML and its files, one made by this editor, or files laid out like the disc (StageData, ObjectData…)."); return null; }
    return list.length === 1 && list[0].fits ? list[0] : dialogs.open("whichMod", { list, from: path }) as Promise<FoundMod | null>;
  }
  /** Makes a mod of what differs from the game in a folder of loose files, or in a whole patched disc. */
  async importFiles(m: FoundMod) {
    const id = (m.game || this.base?.id || "smg2") as GameId; if (!(await this.#needGame(id, m.title)) || !this.base) return; const base = this.base;
    const home = this.modsFolder; let title = m.title.replace(/[<>:"/\\|?*]+/g, " ").trim() || "My mod"; for (let n = 2; home && n < 50 && await api.exists(`${home}/${title}`); n++) title = `${m.title} ${n}`;
    const v = await dialogs.open("newMod", { game: id, from: { ...m, title } }); if (!v?.folder) return; let notes: string[] = [];
    const made = await this.during("Making the mod", async (step) => {
      const files = await changedFiles(disk, m.path, `${base.root}/files`, api.same, (p: string, n: number) => step(`Comparing ${p}`, n)) as { from: string; path: string }[], region = !m.regions.length || m.regions.includes(base.region) ? base.region : m.regions[0];
      // The code: written into the program of the disc, or in the file with the patches for Dolphin.
      const read = (p: string) => disk.read(p).catch(() => null), dol = m.sys && region === base.region ? await read(`${m.sys}/main.dol`) : null, own = dol ? dolPatches((await this.program())?.original, dol) : [], ini = m.ini?.[region] ? iniPatches(new TextDecoder().decode((await read(m.ini[region])) || new Uint8Array())) : null, lines = [...(own || []), ...(ini?.lines || [])];
      if (!own) notes.push("The program of this disc (main.dol) is too different from the game's: its changes were left out."); if (ini?.codes) notes.push("Its Gecko codes stay in Dolphin: turn them on there."); if (region !== base.region) notes.push(`It is made for ${(REGIONS as any)[region] || region}, another region than the game set here.`);
      // What was changed in the game itself: the mod is what differs from the game as it was.
      const mine = await this.changedInGame(), at = files.filter((f) => mine?.original(f.path)), equal = at.length ? await api.same(at.map((f) => [f.from, mine!.original(f.path)])) as boolean[] : []; at.forEach((f, i) => { if (equal[i]) files.splice(files.indexOf(f), 1); });
      for (const f of mine?.files.values() || []) if (!at.some((x) => x.path.toLowerCase() === f.path.toLowerCase()) && await api.exists(`${m.path}/${f.path}`)) files.push({ from: `${m.path}/${f.path}`, path: f.path });
      if (!files.length && !lines.length) throw new Error("Nothing in this folder differs from the game."); const patches = lines.join("\n"), engine = engineCode(null, { patches });
      const { path } = await withBackup(`Import mod ${v.name}`, async () => {
        const res = await api.createMod(v.folder, { name: v.name, author: v.author, description: v.description, game: id, region, id: v.name.replace(/[^\w-]+/g, "") || "MyMod", version: "1.0", created: new Date().toISOString(), ...(engine ? { gle: { version: String(engine), region, patches } } : patches ? { patches } : {}) }); let i = 0;
        await Promise.all(Array.from({ length: 6 }, async () => { while (i < files.length) { const f = files[i++]; step(`Copying ${f.path}`, i / files.length); await api.copy(f.from, `${res.path}/files/${f.path}`); } }));
        // Scripts and modules in C++ that lie beside the files come along: they are not on the disc, and Code shows them.
        const home = m.path.replace(/\/files$/i, ""); if (id === "smg2") { if ((await disk.list(`${home}/scripts`, true).catch(() => [])).some((f: any) => /\.lua$/i.test(f.path))) await api.copy(`${home}/scripts`, `${res.path}/scripts`); for (const x of await api.syati.within([{ path: home, all: false }]).catch(() => [])) await api.copy(x.path.replaceAll("\\", "/"), `${res.path}/modules/${x.folder}`); }
        return res;
      }); return { path, files: files.length, lines: lines.length };
    }); if (!made) return;
    await this.#openProject(made.path); toast.success(`${v.name} is a mod now`, { description: [`${made.files} changed ${made.files === 1 ? "file" : "files"}${made.lines ? " and its code" : ""}.`, ...notes].join(" "), duration: notes.length ? 12000 : 5000 });
  }
  async #openProject(path: string) {
    let read: any; try { read = await api.openMod(path); } catch (e) { this.fail("The mod could not be opened", e); return; }
    if (!(await this.#needGame(read.info.game, read.info.name))) return; if (read.info.own && await this.#settle(path)) read = await api.openMod(path); const made = read.info.region, here = this.base?.region;
    if (!read.info.own && made && here && made !== here) toast(`Made for ${(REGIONS as any)[made] || made}`, { description: `The game set here is of another region (${(REGIONS as any)[here] || here}): texts may be missing, and code does not work with it.`, duration: 9000 });
    await this.during(read.info.own ? "Opening the game" : "Opening the mod", async () => { const mod = { path: read.path.replaceAll("\\", "/"), info: read.info }; await this.#enter(mod, this.#overlay(mod)); });
  }
  /** Opens a mod made with any tool from its Riivolution XML. The game's own folder is not needed for what the mod holds. */
  async openXml(path?: string | null, sure = false) {
    if (!sure && (inMain() || !(await this.mayLeave()))) return;
    path ??= await api.openFile([{ name: "Riivolution XML", extensions: ["xml"] }], "Open a Riivolution XML");
    if (!path) return;
    await this.during("Opening the mod", async (step) => {
      const read = await api.openXml(path!); let overlay = new XmlOverlay(disk, read.path, read.text, { backup: read.backup.replaceAll("\\", "/") });
      const game = (overlay.game || (overlay.mod.game ? null : this.base?.id)) as GameId | null;
      if (!game) throw new Error(overlay.mod.game ? `This XML is for another game (${overlay.mod.game}).` : "The XML does not say which game it is for.");
      if (this.base?.id !== game) { this.#closeAll(); await this.#workOn(game); }
      const base = this.base, regions = overlay.mod.regions as string[]; if (base && regions.length && !regions.includes(base.region)) toast("The XML is for another region", { description: `It names ${regions.join(", ")}; the game set here is ${base.region}. Some files may not match.` });
      overlay = new XmlOverlay(disk, read.path, read.text, { backup: read.backup.replaceAll("\\", "/"), base: base?.root || null }); (overlay as any).region = base?.region || regions[0]; step("Finding its files"); await overlay.refresh();
      if (!overlay.files.size) throw new Error("None of the files this XML names were found beside it. Keep the XML in its \"riivolution\" folder, next to the folder of the mod.");
      await api.openXml(read.path, overlay.places);
      const old = this.mods.find((m) => m.path === overlay.xmlPath), title = overlay.mod.options[0]?.section || overlay.mod.options[0]?.option || overlay.slug;
      await this.#enter({ path: overlay.xmlPath, xml: true, info: { ...(old?.info || { author: "", description: "", version: "1.0" }), name: old?.info.name || title, game, region: base?.region || regions[0] || "E", id: overlay.slug } as ModInfo }, overlay);
      if (!base) toast("Opened without the game's folder", { description: "Only what the mod holds can be seen and changed. Set the game's folder to see everything else." });
    });
  }
  async #enter(mod: Mod, overlay: any) {
    this.closeStage(); this.mod = mod;
    await this.saveSettings({ mods: [mod, ...this.mods.filter((m) => m.path.replaceAll("\\", "/").toLowerCase() !== mod.path.toLowerCase())].slice(0, 200), lastMod: mod.path, hiddenMods: this.hiddenMods.filter((p) => p !== mod.path.toLowerCase()) });
    await this.#useGame(mod.info.game, overlay); this.workspace = "home";
  }
  // ---- Files opened by themselves --------------------------------------------------------------
  #items: OpenedItem[] = []; /** The game that was set before them. */ #baseBefore: GameFolder | null = null;
  /** Opens files and folders from anywhere, each as what it is: a double click in Windows, a drop on the window and the File menu all
   *  come here. What belongs to the game or to a mod opens there; the rest opens on its own, and is saved where it is. */
  async openPaths(list: (string | OpenedItem)[], first = false) {
    if (!list.length || inMain()) return; const slashes = (p: string) => p.replaceAll("\\", "/").replace(/\/+$/, ""), paths = list.filter((x) => typeof x === "string").map((p) => slashes(p as string)), only = list.length === 1 ? paths[0] : null;
    if (only && /\.xml$/i.test(only)) return this.openXml(only); if (only && /\.(zip|7z)$/i.test(only)) { await this.importMod({ file: only }); return; } if (only && /\/mod\.json$/i.test(only)) return this.openMod(only.slice(0, -9));
    const found = paths.length ? await this.during("Opening", () => api.openPaths(paths) as Promise<OpenedItem[]>, "This could not be opened") : []; if (!found) return;
    if (only && found[0].dir) {
      if (await api.exists(`${only}/mod.json`)) return this.openMod(only);
      const what = await this.during("Looking at the folder", async () => ({ games: await detectGame(disk, only) as any[], mods: (await findMods(disk, only, { region: this.base?.region || null }) as any[]).filter((m) => m.kind === "project" || (m.kind === "xml" && m.files)) })); if (!what) return;
      if (what.games.some((g) => g.whole && !g.patched)) { await this.chooseGameFolder(null, only, false, true); return; } if (what.mods.length || what.games.some((g) => g.whole)) return this.openMod(only);
      if (/\/files$/i.test(only) && what.games.length) return this.openMod(only);
    }
    // A file of the game or of a mod is opened with everything around it.
    if (paths.length === list.length && !found.some((x) => x.dir) && await this.#atHome(paths)) return;
    const items = [...found, ...list.filter((x): x is OpenedItem => typeof x !== "string")], usable = items.filter((x) => (x.dir ? x.files!.some((f) => canOpen(f.path) || /(^|\/)jmp\//i.test(f.path)) : canOpen(x.path || x.name || "")));
    if (!usable.length) { toast.error(items.length === 1 ? (items[0].dir ? "This folder has no files of the game" : "This kind of file cannot be opened") : "None of these can be opened", { description: "The editor opens archives (.arc), models, tables, text, collision, textures, animations, music and movies of Super Mario Galaxy 1 and 2." }); return; }
    if (!first && !(await this.mayLeave())) return; const big = usable.find((x) => x.more); await this.#show(usable);
    if (big) toast("This folder is very large", { description: "Only the first 20,000 files in it are shown.", duration: 9000 });
  }
  /** Opens files of the game, or of a mod in the list, where they belong. False: they are of neither. */
  async #atHome(paths: string[]): Promise<boolean> {
    const low = (s: string) => s.replaceAll("\\", "/").toLowerCase(), under = (root: string) => { const r = low(root) + "/files/"; return paths.every((p) => low(p).startsWith(r)) ? paths.map((p) => p.slice(r.length)) : null; };
    const show = (list: string[]) => { this.#closeTools(); this.openFiles(list[0]); return true; };
    if (this.game && this.mod && !this.filesOnly) { const at = [...(this.game.overlay.files.values() as Iterable<any>)], own = paths.map((p) => at.find((f) => low(f.abs) === low(p))?.path); if (own.every(Boolean)) return show(own as string[]); }
    const mod = this.mods.find((m) => !m.xml && !m.info.own && under(m.path)); if (mod) { if (this.mod?.path !== mod.path) { await this.openMod(mod.path); if (this.mod?.path !== mod.path) return true; } return show(under(mod.path)!); }
    for (const id of ["smg1", "smg2"] as GameId[]) { const g = this.base?.id === id ? this.base : await this.#remembered(id), here = g && under(g.root); if (!here) continue; if (!this.game || this.modName || this.game.id !== id) { if (this.modName && !(await this.mayLeave())) return true; if (this.modName) { this.#closeAll(); await this.saveSettings({ lastMod: null }); } await this.browseGame(id); if (!this.game || this.game.id !== id || this.modName) return true; } return show(here); }
    return false;
  }
  #closeTools() { this.#under = []; this.#marks.clear(); }
  /** The same files again: for a window of their own, and after they changed on the disk. */
  async #openFiles(key: string) { const items = this.#items.length ? this.#items : await api.openPaths(key.slice(7).split("|")) as OpenedItem[]; await this.#show(items); }
  async #show(items: OpenedItem[]) {
    await this.during("Opening", async () => {
      const all = items.flatMap((x) => (x.dir ? x.files!.map((f) => f.path) : [x.path || x.name!])), id = gameOf(all, this.base?.id || "smg2") as GameId, g = this.base?.id === id ? this.base : await this.#remembered(id);
      const names = namesOf(g ? await disk.list(`${g.root}/files`, true).catch(() => []) : []), arranged = arrange(items, { id, names, lang: this.settings.language || null }), key = `opened:${items.map((x) => (x.path || x.name!).replaceAll("\\", "/")).join("|")}`;
      const overlay = new FilesOverlay(disk, key, arranged as any, (async (name: string) => api.saveFile(name, [{ name: "Any file", extensions: ["*"] }], `Where should ${name} be saved?`)) as any); if (!this.filesOnly) this.#baseBefore = this.base; this.#closeAll(); this.#items = items; this.base = g;
      this.mod = { path: key, files: true, info: { name: arranged.title, author: "", description: "", version: "", game: id, region: g?.region || "E", id: `Opened${hashName(key).toString(36)}` } }; await this.#useGame(id, overlay);
      const one = items.length === 1 && !items[0].dir ? arranged.tree.find((t: any) => t.path === arranged.title) : null; this.filesTarget = one ? `${one.to}${one.inner ? `|${one.inner}` : ""}` : null; this.#closeTools(); this.workspace = "files";
    }, "This could not be opened");
  }
  /** Asks which files to open. */
  async pickFiles() { if (inMain()) return; const list = await api.openFiles([{ name: "Files of the game", extensions: [...OPENED, "xml", "zip", "7z"] }], "Open files"); if (list?.length) await this.openPaths(list); }
  /** The XML of the open mod was changed by the Riivolution window: its files are found again. */
  async xmlChanged() {
    const o = this.game?.overlay; if (!o || !this.mod?.xml) return; const read = await api.openXml(this.mod.path); o.setText(read.text); await this.game.refreshMod(); await api.openXml(this.mod.path, o.places); this.notify();
  }
  /** Leaves the open mod and goes back to the game with the person's own changes. */
  async closeMod() { if (inMain() || !(await this.mayLeave())) return; if (this.filesOnly) { this.#closeAll(); this.#items = []; this.base = this.#baseBefore; await this.#goOn(); this.notify(); return; } this.#closeAll(); await this.saveSettings({ lastMod: null }); await this.browseGame(); this.setWorkspace("home"); }
  /** Takes a mod off the list. Its folder stays, and is not put back into the list by itself. */
  async forgetMod(path: string) { await this.saveSettings({ mods: this.mods.filter((m) => m.path !== path), hiddenMods: [...new Set([...this.hiddenMods, path.toLowerCase()])] }); }
  get hiddenMods(): string[] { return this.settings.hiddenMods || []; }
  async updateMod(patch: Partial<ModInfo>) {
    if (!this.mod) return;
    // Another window may have written about the same mod.
    if (this.mod.files) return; if (!this.mod.xml) { const now = await disk.read(`${this.mod.path}/mod.json`).then((d: any) => (d ? JSON.parse(new TextDecoder().decode(d)) : null)).catch(() => null); if (now) this.mod.info = now; }
    this.mod = { ...this.mod, info: { ...this.mod.info, ...patch } }; this.notify();
    if (!this.mod.xml) await disk.write(`${this.mod.path}/mod.json`, new TextEncoder().encode(JSON.stringify(this.mod.info, null, 2)));
    await this.saveSettings({ mods: this.mods.map((m) => (m.path === this.mod!.path ? this.mod : m)) });
  }
  /** Opens a game without a mod, with what was changed in it before. */
  async browseGame(id: GameId | undefined = this.base?.id) {
    if (!id || (this.game && inMain()) || !(await this.mayLeave())) return; if (this.base?.id !== id && !(await this.#remembered(id))) { await this.chooseGameFolder(id); return; }
    if (this.base?.id !== id) await this.#workOn(id); const own = await this.#hasOwn(); if (own) { await this.#openProject(own); if (this.mod) return; }
    await this.during("Opening the game", async () => { this.closeStage(); this.mod = null; await this.#useGame(id); });
  }
  async #useGame(id: GameId, overlay: any = null) {
    const alone = this.filesOnly; if (this.base?.id !== id && !alone) await this.#workOn(id); const g = this.base;
    const spare = this.spareOf(id); this.game = new Game({ id, region: g?.region || this.mod?.info.region || "E", root: (!alone && g?.root) || null, behind: (alone && g?.root) || null, overlay, spare: spare && await api.exists(spare) ? spare : null, disk, onChange: () => this.#changed() } as any);
    this.#useDocs(); await this.game.refreshMod(); this.game.scripts = await Scripts.open(this.game);
    await this.readGle(); this.customCode = !!g && await api.exists(`${g.root}/files/CustomCode`);
    this.library?.dispose(); this.library = new ModelLibrary(this.game); this.factory = new Map(); void this.#readFactory(this.game);
    this.stages = await listStages(this.game);
    this.languages = await listLanguages(this.game); this.language = pickLanguage(alone && !this.languages.length ? await listLanguages({ id, list: (d: string) => this.game.listBehind(d) }) : this.languages, this.settings.language);
    this.japanese = await readJapaneseNames(this.game).catch(() => new Map());
    this.names = await loadNames(this.game, this.language!).catch(() => ({ galaxies: new Map(), stars: new Map() }));
    this.tableTarget = null; this.textTarget = null; this.modelTarget = null; this.filesTarget = null; this.screenTarget = null; this.audioTarget = null; this.worlds = new Map(); this.minis = new Map(); void this.#readWorlds(this.game);
  }
  /** Sees whether the mod has Galaxy Level Engine, and what it knows. Also after its files changed. */
  async readGle() {
    const g = this.game, version = (await engineVersion(g, this.mod?.info).catch(() => 0)) as number, on = await hasGle(g).catch(() => false), next = on ? { system: await openSystem(g), registered: await registered(g) } : null; if (this.game !== g) return;
    if (version !== this.engine || !version) { setEngineObjects(version ? engineObjects(version) as any : null); setEngineDocs(version ? engineDocs(version) : null); } this.gle = next; this.engine = version; if (g.engine !== !!next) { g.engine = !!next; if (this.viewport?.stage) this.viewport.sync(); } this.notify();
  }
  // ---- Models from another folder: for a mod or a game folder that does not hold every object.
  spareOf(id: GameId | undefined): string | null { return (id && this.settings.objectData?.[id]) || null; }
  /** Sets the folder that missing models are read from. Without one it is asked for; "" takes it away. Returns how many models it has, or null. */
  async setObjectData(folder?: string | null): Promise<number | null> {
    const id = (this.game?.id || this.base?.id) as GameId | undefined; let models = 0;
    folder ??= await api.pickFolder("Choose an ObjectData folder", this.spareOf(id) || ""); if (folder == null) return null;
    let of = id; if (folder) {
      const found = await this.during("Looking for models", async () => { const all = await findObjectData(disk, folder!), mine = all.filter((x: any) => !id || x.id === id).sort((a: any, b: any) => b.models - a.models); if (!mine.length) throw new Error(all.length ? `The models in this folder are of ${GAMES[all[0].id as GameId].name}, and ${GAMES[id!].name} is open.` : "No models were found here. Choose the folder named ObjectData, or one that holds it."); return mine[0]; });
      if (!found) return null; folder = found.dir as string; of = found.id as GameId; models = found.models;
    }
    if (!of) return null; await this.saveSettings({ objectData: { ...this.settings.objectData, [of]: folder || undefined } }); if (this.game?.id === of) await this.#respare(folder || null); return models;
  }
  // The same galaxy, with its models read again.
  async #respare(spare: string | null) {
    // What was only read from the old folder is forgotten; what was changed stays.
    const g = this.game; g.spare = spare; g.listing.clear(); for (const [k, d] of [...g.docs]) if (k.startsWith("objectdata/") && !d.dirty && !d.created && !g.modFiles.has(k)) g.docs.delete(k);
    this.library?.dispose(); this.library = new ModelLibrary(this.game);
    const v = this.viewport; if (v?.stage) { const chosen = v.selected(); collision.stop(); v.setLighting(null); v.setStage(this.stage, this.library); v.setLighting(this.lighting); v.select(chosen.map((e: Entry) => e.key)); }
    if (this.factory.size) await this.library.lists(); await (await import("./previews")).redrawPreviews(); this.checkSoon(); this.notify();
  }
  /** The kinds of objects of the open galaxy whose model the game has, but this folder and mod do not. */
  async missingModels(): Promise<{ missing: string[]; all: number }> { const names = new Set<string>(this.stage ? this.stage.items().filter((i: any) => ["object", "mappart", "child"].includes(i.kind)).map((i: any) => i.row.name) : []); return { missing: await this.library.missing(names), all: names.size }; }
  #asked = new Set<string>();
  async #askForModels() {
    const stage = this.stage, key = this.mod?.path || this.base?.root || "", { missing, all } = await this.missingModels(); if (!missing.length || this.stage !== stage || this.settings.askObjectData === false || this.#asked.has(key)) return; this.#asked.add(key);
    if (this.game.spare) toast(`${missing.length} ${missing.length === 1 ? "object has" : "objects have"} no model here`, { description: "The folder for missing models does not have them either. Another one can be chosen in Settings.", action: { label: "Settings", onClick: () => void dialogs.open("settings") }, duration: 9000 });
    else await dialogs.open("missingModels", { missing, all });
  }
  // Which world each galaxy belongs to (Galaxy 2 writes it in the galaxy's own archive).
  async #readWorlds(game: any) {
    if (game.id !== "smg2") return;
    await Promise.all(this.stages.galaxies.map(async (s: any) => { const a = await game.peek(`StageData/${s.name}/${s.name}Scenario.arc`).catch(() => null), f = a?.files.find((x: any) => /galaxyinfo/i.test(x.path)); if (f) this.worlds.set(s.name, a.table(f.path).rows[0]?.WorldNo || 0); }));
    for (const m of (await worldMaps(game).catch(() => new Map())).values()) for (const g of m.galaxies) this.minis.set(g.StageName, g.MiniatureName);
    if (this.game === game) this.notify();
  }
  async #readFactory(game: any) {
    const dol = game.root || game.behind ? await disk.read(`${game.root || game.behind}/sys/main.dol`).catch(() => null) : null; if (!dol || this.game !== game) return;
    this.factory = new Map(factoryNames(dol).map((x: any) => [x.name, x.kind])); await this.library.lists(); if (this.game === game) this.notify();
  }
  /** What the open game knows of a name: it can make the object, only has a model called so, or nothing. */
  async knows(name: string): Promise<"object" | "model" | null> {
    await this.library.lists(); if (this.factory.has(name) || this.library.planets.has(name) || this.library.products.has(name) || OWN.has(name) || isEngineObject(name)) return "object";
    return (await this.game.exists(`ObjectData/${name}.arc`)) ? "model" : null;
  }
  async setLanguage(l: string) { this.language = l; this.names = await loadNames(this.game, l); await this.saveSettings({ language: l }); }
  /** The languages may have become more or fewer. */
  async readLanguages() { this.languages = await listLanguages(this.game); if (!this.languages.includes(this.language!)) { this.language = pickLanguage(this.languages, this.settings.language); await this.reloadNames(); } }
  async reloadNames() { this.names = await loadNames(this.game, this.language!).catch(() => this.names); this.notify(); }
  /** The galaxy opened last since the editor started, here or in a window of its own. It is not kept: the editor always starts without one. */
  recent = "";
  get lastGalaxy(): string { const n = this.stage?.name || this.recent; return this.game && this.stages?.galaxies.some((s: any) => s.name === n) ? n : ""; }
  galaxyTitle(name: string) { return this.names.galaxies.get(name) || zoneTitle(name); }
  /** rows: the stars of a galaxy that is not open. The green stars of Galaxy 2 have names in common. */
  starTitle(galaxy: string, no: number, rows: any[] | null = this.stage?.name === galaxy ? this.stage.scenarios?.rows : null) { const own = this.names.stars.get(`${galaxy}${no}`); if (own || !rows) return own || `Star ${no}`; const key = sceneOf(this.game, galaxy, rows, [], !!this.gle).stars.find((s) => s.no === no)?.key.replace("ScenarioName_", ""); return this.names.stars.get(key!) || `Star ${no}`; }
  /** The model that stands for a galaxy on its map. */
  miniature(name: string): string { return this.minis.get(name) || miniatureOf(name); }
  worldName(no: number): string { return this.names.galaxies.get(`WorldMap0${no}Galaxy`) || worldTitle(no); }
  /** After files were written straight to the disk: lists, names and worlds are read again. */
  async reread(names = false) { this.stages = await listStages(this.game); await this.readLanguages(); if (names) await this.reloadNames(); await this.#readWorlds(this.game); await this.readGle(); this.previewStamp = Date.now().toString(36); this.checkSoon(); }
  objectTitle(name: string) { return objectInfo(name, this.game?.id).title; }

  /** Galaxies in the order of the game's worlds. */
  galaxyOrder(): string[] { return this.galaxyGroups().flatMap((g: any) => g.galaxies); }
  galaxyGroups(): { id: string; name: string; icon: string | null; galaxies: string[] }[] { const all = this.stages.galaxies.map((s: any) => s.name) as string[]; return this.gle ? this.#pages(all) : groupGalaxies(this.game.id, all, (n: string) => this.worlds.get(n) || 0, (no: number) => this.worldName(no)); }
  // With Galaxy Level Engine the pages of its star list take the place of the worlds.
  #pages(all: string[]) {
    const { system, registered } = this.gle!, known = new Set(registered.map((n) => n.toLowerCase())), rows = [...(system.GalaxyOrderList?.rows || [])] as any[], out: { id: string; name: string; icon: string | null; galaxies: string[] }[] = [], used = new Set<string>(), put = (name: string, galaxies: string[]) => { if (galaxies.length) out.push({ id: name, name, icon: null, galaxies }); };
    for (const p of [...new Set(rows.map((r) => r.PageNumber))].sort((a, b) => a - b)) { const list = [...new Set(rows.filter((r) => r.PageNumber === p).sort((a, b) => String(a.GalaxyPane).localeCompare(String(b.GalaxyPane))).map((r) => all.find((n) => n.toLowerCase() === String(r.GalaxyName).toLowerCase())).filter(Boolean))] as string[]; for (const n of list) used.add(n); put(`Page ${p}`, list); }
    put("Not in the star list", all.filter((n) => known.has(n.toLowerCase()) && !used.has(n))); put("Not in the mod's game", all.filter((n) => !known.has(n.toLowerCase()) && !used.has(n))); return out;
  }
  // Changes stay in memory when another galaxy opens (they belong to the mod, not to the galaxy).
  async mayLeaveStage() { this.viewport?.stopPlacing(); return true; }

  // ---- Galaxy ------------------------------------------------------------------------------------------
  /** Opens a galaxy in this window. The person opens them with openGalaxy (windows.ts). */
  async openStage(name: string, stay = false) {
    if (!this.game) return; const place = this.workspace;
    await this.during(`Opening ${this.galaxyTitle(name)}`, async (step) => {
      const stage = await openStage(this.game, name, (n: string, i: number, all: number) => step(zoneTitle(n), i / all));
      this.stage = stage; this.scenario = stage.scenarios?.rows.length ? stage.scenarios.rows[0].ScenarioNo || 1 : 0; this.zone = name; this.layer = "Common"; this.selection = [];
      this.workspace = stay ? place : "level";
      this.inspecting = null; this.problems = [];
      await this.loadLights();
      this.#attach(); this.checkSoon();
      void this.#askForModels().catch((e) => console.error("Missing models", e));
    });
  }
  /** Puts mistakes right. Some give the galaxy other zones: then it is opened again. */
  async mend(list: any[]) {
    for (const p of list) await p.fix.run(); if (this.stage && list.some((p) => p.fix.reopens)) await this.openStage(this.stage.name, true);
  }
  closeStage() { collision.stop(); this.stage = null; this.selection = []; this.viewport?.stopPlacing(); if (this.viewport) { this.viewport.stage = null; } }
  lighting: any = null;
  async loadLights() { this.lighting = await openLighting(this.game, this.stage); this.viewport?.setLighting(this.lighting); }
  /** Shows everything in one light set, or (null) each thing in its own. */
  tryLight(index: number | null) { this.viewport?.setLighting(this.lighting, index); this.notify(); }
  attachViewport(container: HTMLElement) {
    const v = new Viewport(container) as any; this.viewport = v; (window as any).viewport = v;
    v.on("selection", (list: Entry[]) => { this.selection = list; if (list.length) this.inspecting = null; this.notify(); });
    // With the cameras open, a click on what calls one opens that camera; the area stays selected, to be moved.
    v.on("clicked", (e: Entry) => { if (this.levelTab !== "cameras" || this.cameraTab !== "play" || !e || (e.kind !== "camarea" && e.kind !== "start")) return; const id = this.cameraIdOf(e), row = id && e.zone.cameras?.rows.find((r: any) => String(r.id) === id); if (row) { this.inspecting = { type: "camera", zone: e.zone.name, row }; this.notify(); } });
    v.on("hover", (h: any) => { this.hover = h; for (const fn of [...this.#hoverers]) fn(); }); // only the status bar shows it
    v.on("fly-speed", (speed: number) => { this.settings.flySpeed = Math.round(speed * 100) / 100; toast(`Camera speed ×${speed.toFixed(2)}`, { id: "fly-speed", duration: 1200 }); clearTimeout(this.#speedTimer); this.#speedTimer = setTimeout(() => void this.saveSettings({ flySpeed: this.settings.flySpeed }), 400); });
    v.on("loading", (n: number) => { this.loadingModels = n; this.notify(); });
    v.on("drawable", () => { this.drawable++; this.notify(); });
    v.on("playing", (p: boolean) => { this.playing = p; this.notify(); });
    v.on("placing", (p: any) => { this.placing = p; this.notify(); });
    v.on("change", ({ label, changes }: any) => this.setValues(changes, label));
    v.on("context", (at: any) => { this.menuAt = at; this.notify(); });
    v.setPlaying(this.playing); v.setMode(this.mode); v.setView(this.view); v.setSnap(this.snap.move, this.snap.turn); v.groundSnap = this.snap.ground; this.applyViewSettings();
    this.#attach(); collision.attached();
    return () => { collision.detached(); v.dispose(); if (this.viewport === v) this.viewport = null; };
  }
  #attach() {
    const v = this.viewport; if (!v || !this.stage || v.stage === this.stage) return;
    v.scenario = this.scenario; v.isolated = null; Object.assign(v.show, this.settings.show || {});
    v.setLighting(null); v.setStage(this.stage, this.library); v.setLighting(this.lighting); v.frameAll();
  }
  // Called after every edit, undo and redo.
  #syncQueued = false;
  #changed() {
    this.checkSoon();
    if (!this.#syncQueued) { this.#syncQueued = true; queueMicrotask(() => { this.#syncQueued = false; void this.library?.refresh().then((names: string[]) => { if (names.length) { this.viewport?.reload(names); this.notify(); } void collision.refresh(); }); if (this.viewport?.stage) { this.viewport.sync(); this.selection = this.viewport.selected(); this.#zonesStay(); } this.notify(); }); }
    this.notify();
  }

  #zoneNames = { stage: null as any, names: "" };
  /** A zone was added, taken out or undone: the lights are read again, and nothing stays open on one that is gone. */
  #zonesStay() {
    const stage = this.stage, names = stage ? [...stage.zones.keys()].join() : "", was = this.#zoneNames; if (!stage || (was.stage === stage && was.names === names)) return; this.#zoneNames = { stage, names };
    if (this.zone && !stage.zones.has(this.zone)) this.zone = stage.name; if (this.viewport.isolated && !stage.zones.has(this.viewport.isolated)) this.editZone(null);
    if (was.stage === stage) void this.loadLights();
  }
  menuAt: { x: number; y: number; spot: any } | null = null;
  applyViewSettings() { const v = this.viewport, s = this.settings; if (!v) return; v.fly.speed = s.flySpeed || 1; v.fly.sensitivity = s.lookSpeed || 1; v.dragOnSurface = s.dragToMove !== false; v.alignToSurface = s.alignToSurface === true; v.fly.hideCursor = s.hideCursor !== false; v.setLineWidth(s.lineWidth || 3); v.setGravityArrows(s.gravityArrows !== false); v.setHoleAreas(s.holeAreas !== false); v.setPathHandles(s.pathHandles !== false); v.setShowGizmo(s.showGizmo !== false); v.setHighlights(s.highlightSelected !== false, s.highlightHover !== false, s.highlightLines !== false, s.highlightFill === true); v.camera.fov = s.fov || 50; v.camera.updateProjectionMatrix(); v.dirty = true; }
  #checkTimer: any = 0;
  /** Looks for mistakes a moment after the last change. */
  checkSoon() { clearTimeout(this.#checkTimer); this.#checkTimer = setTimeout(() => void this.check(), 600); }
  async check() { const stage = this.stage; if (!stage) return; const list = await findProblems(this.game, stage, { exists: (n: string) => this.library.exists(n), engine: !!this.gle } as any).catch((e: any) => { console.error("Checks", e); return []; }); const engine = this.gle ? await gleProblems(this.game, stage, (n: string) => this.galaxyTitle(n), this.engine).catch((e: any) => { console.error("Checks", e); return []; }) : [], mend: any[] = await stageRepairs(this.game, stage, { ...this.#titles, engine: !!this.gle, scenes: await this.#sceneRules() }).catch((e: any) => { console.error("Checks", e); return []; }); if (this.stage === stage) { this.problems = [...codeProblems(stage), ...mend, ...engine, ...list]; this.notify(); } }
  #titles = { titleOf: (n: string) => this.galaxyTitle(n), objectTitle: (n: string) => this.objectTitle(n) };
  /** What the editor can put right by itself before the game is started. */
  async repairs(): Promise<any[]> { return findRepairs(this.game, { ...this.#titles, galaxies: this.stages.galaxies.map((s: any) => s.name), engine: !!this.gle, version: this.engine || 3, scenes: await this.#sceneRules(), stage: this.stage }); }
  async #sceneRules() { return (await import("./scene-help")).sceneRules(); }

  // ---- View ------------------------------------------------------------------------------------------------
  #under: Workspace[] = [];
  /** What stays open behind the tool on the screen, the lowest first: the 3D view, the world map, or both. */
  get under(): Workspace[] { return this.workspace === "home" || this.workspace === "level" ? [] : this.#under.filter((w) => w !== "level" || !!this.stage); }
  /** A tool opened from the 3D editor or from the world map is a large window over it; from Home it takes the whole page. */
  get inWindow() { return this.under.length > 0; }
  /** Shows another part of the editor at once. What a person does to leave one goes through goTo(), which asks first.
   *  again: back to a tool that was left for a moment, to do something in the 3D view: it is still the same work. */
  setWorkspace(w: Workspace, { again = false } = {}) {
    if (w === "home" && this.solo) { void openHome(); return; } const at = this.workspace, under = this.under;
    if (w !== at) {
      const back = under.indexOf(w), stays = at === "worldmap" || (at === "level" && !!this.stage), was = this.#marks.get(at); this.#under = back >= 0 ? under.slice(0, back) : stays ? [...under, at] : under; this.workspace = w;
      if (w === "home") this.#marks.clear(); else { if (back >= 0 && was) this.#left = [at, was]; if (back < 0) this.#marks.set(w, again && this.#left?.[0] === w ? this.#left[1] : (!stays && at !== "home" && was) || this.markWork()); } // a tool in the place of another one: what was done there still counts
    } this.notify();
  }
  /** Closes the window of the tool on the screen, and shows what is behind it. */
  closeTool() { const back = this.under.at(-1); if (back) void this.goTo(back); }

  // ---- Leaving an editor: what was changed since it was opened can be saved, or taken back
  #marks = new Map<Workspace, WorkMark>(); #left: [Workspace, WorkMark] | null = null;
  /** Remembers where the work is now. */
  markWork(): WorkMark { const h = this.game?.history; h?.endMerge(); return { steps: new Set(h?.undoStack || []), top: h?.top || null }; }
  /** Leaves for another part of the editor, when what was changed in the ones that close may go or is saved. */
  async goTo(w: Workspace) {
    const at = this.workspace, under = this.under; if (w === at) return; const back = under.indexOf(w);
    const closing = at === "home" || (w === "home" && this.solo) ? [] : w === "home" ? [...under, at] : back >= 0 ? [...under.slice(back + 1), at] : at === "worldmap" || (at === "level" && this.stage) ? [] : [at];
    if (!closing.length || await this.mayLeaveSince(this.#marks.get(closing[0]) || { steps: new Set(), top: undefined })) this.setWorkspace(w);
  }
  /** Asks about the changes made since a mark that are not saved yet. False: stay. */
  async mayLeaveSince(mark: WorkMark) {
    this.game?.scripts?.flush(); const h = this.game?.history; if (this.settings.askOnLeave === false || !h?.dirty || h.top === mark.top) return true;
    const steps = h.undoStack.slice(h.undoStack.lastIndexOf(h.saved) + 1).filter((s: any) => !mark.steps.has(s)); if (!steps.length && !h.redoStack.length) return true;
    const names: string[] = [...new Set<string>(steps.map((s: any) => String(s.label)))], more = names.length > 4 ? names.length - 3 : 0, some = more ? names.slice(-3).reverse() : names.reverse();
    const a = await dialogs.choose({ title: "Save the changes?", description: names.length ? `Not saved yet: ${some.join(", ")}${more ? ` and ${more} more` : ""}.` : "Something was taken back here, and that is not saved yet.", confirmLabel: "Save", otherLabel: "Do not save", cancelLabel: "Go on editing" });
    if (a === "confirm") return this.save(); if (a !== "other") return false;
    const done = h.backTo(mark); this.#starStays(); if (done > 0) { const top = h.top, next = h.redoStack.at(-1); toast("The changes were taken back", { id: "undo", duration: 6000, action: { label: "Put them back", onClick: () => { if (this.game?.history === h && h.top === top && h.redoStack.at(-1) === next) for (let n = 0; n < done; n++) h.redo(); this.#starStays(); } } }); }
    return true;
  }
  setScenario(n: number) { this.scenario = n; this.viewport?.setScenario(n); this.notify(); }
  setSnap(patch: Partial<{ move: number; turn: number; ground: boolean }>) { this.snap = { ...this.snap, ...patch }; const v = this.viewport; if (v) { v.setSnap(this.snap.move, this.snap.turn); v.groundSnap = this.snap.ground; } this.notify(); }
  #speedTimer: any = 0; #hoverers = new Set<() => void>();
  subscribeHover = (fn: () => void) => { this.#hoverers.add(fn); return () => { this.#hoverers.delete(fn); }; };
  setLevelTab(id: string) {
    if (["stars", "sky", "lights", "switches"].includes(id)) return this.openLevelWindow(id);
    if (this.levelTab === id) return; this.levelTab = id;
    collision.stop();
    this.notify();
  }
  /** What belongs to the galaxy as a whole opens in a window over the 3D view. */
  openLevelWindow(id: string) { if (!this.stage || dialogs.stack.some((d) => !d.closing && d.kind === id)) return; collision.stop(); void dialogs.open(id); }
  /** The window with every object; what is chosen there is placed with the next click. */
  /** An object that is in no list, by the name the game knows it by. */
  async openAddByName(name = "", kind?: string) { if (!this.stage) return; this.setWorkspace("level"); const o = await dialogs.open("addByName", { name, kind }); if (o) void this.startPlacing(o.kind, o.name, o.values); }
  async openAdd(group?: string) { if (!this.stage) return; this.setWorkspace("level"); const o = await dialogs.open("addObject", { group }); if (o) void this.startPlacing(o.kind, o.name, o.values); }
  inspect(what: Editor["inspecting"]) { collision.stop(); this.viewport?.select([]); this.inspecting = what; if (this.workspace !== "level" && this.stage) this.workspace = "level"; this.notify(); }
  setMode(m: string) { this.mode = m; this.viewport?.setMode(m); this.notify(); }
  setView(v: string) { this.view = v; this.viewport?.setView(v); this.notify(); }
  setPlaying(on: boolean) { this.playing = on; this.viewport?.setPlaying(on); this.notify(); }
  setShow(kind: string, on: boolean) { this.viewport?.setShow(kind, on); void this.saveSettings({ show: { ...this.viewport.show } }); }
  setIsolated(zone: string | null) { this.viewport?.setIsolated(zone); if (zone) this.zone = zone; this.notify(); }
  #before: { stage: any; p: any; q: any; star: number; zone: string | null } | null = null;
  /** One zone alone, at its own origin; null: the whole galaxy again, seen from where it was left. */
  editZone(zone: string | null) {
    const v = this.viewport; if (!v || (v.isolated || null) === zone) return; collision.stop();
    if (zone && !v.isolated) this.#before = { stage: this.stage, p: v.camera.position.clone(), q: v.camera.quaternion.clone(), star: this.scenario, zone: this.zone };
    v.select([]);
    // When the star leaves the zone out, or most of what it holds, all its layers are shown.
    if (zone && this.scenario) { const no = this.stage.playedIn(this.scenario), all = this.stage.zones.get(zone)?.items() || []; if (!this.stage.zoneIn(zone, no) || all.filter((i: any) => this.stage.layerOn(zone, i.layer, no)).length * 2 < all.length) this.setScenario(0); }
    this.setIsolated(zone); if (zone) { v.frameAll(); return; }
    const b = this.#before; this.#before = null; if (b?.stage !== this.stage) { v.frameAll(); return; }
    v.camera.position.copy(b.p); v.camera.quaternion.copy(b.q); v.dirty = true; this.zone = b.zone; if (!this.scenario && b.star) this.setScenario(b.star); else this.notify();
  }
  select(rows: any[], { focus = false } = {}) {
    const v = this.viewport; if (!v) return; if (collision.tool) collision.stop();
    const need = new Set<string>(); for (const it of rows) if (it.kind && v.show[it.kind] === false) need.add(it.kind);
    for (const k of need) v.show[k] = true; if (need.size) v.sync();
    v.select(rows.map((it) => it.key || v.keyOfRow(it.row || it))); if (focus) v.focus();
  }

  // ---- Changing things ---------------------------------------------------------------------------------------
  edit(label: string, targets: any[], fn: () => any, merge?: string) { return this.game.edit(label, targets, fn, merge); }
  setValues(changes: { entry: Entry; values: any }[], label = "Change", merge?: string) {
    if (!changes.length) return;
    this.edit(changes.length > 1 ? `${label} ${changes.length} items` : label, changes.map((c) => c.entry.table), () => { for (const c of changes) for (const [k, v] of Object.entries(c.values)) if (c.entry.table.has(k)) c.entry.row[k] = v; }, merge);
  }
  undo() { const e = this.game?.history.undo(); if (e) toast(`Undone: ${e.label}`, { id: "undo", duration: 1500 }); this.#starStays(); }
  redo() { const e = this.game?.history.redo(); if (e) toast(`Redone: ${e.label}`, { id: "undo", duration: 1500 }); this.#starStays(); }
  /** The star that is looked at may be gone after a step back: then it is the one before it. */
  #starStays() { const nos = (this.stage?.scenarios?.rows || []).map((r: any) => r.ScenarioNo); if (this.scenario && nos.length && !nos.includes(this.scenario)) this.setScenario(Math.max(...nos.filter((n: number) => n < this.scenario), Math.min(...nos))); }
  async save() {
    if (!this.game) return false; this.game.scripts?.flush();
    if (!this.game.touched.size) { toast("Nothing to save"); return true; }
    const first = !this.mod; if (!(await this.ensureMod())) return false;
    // The font of the largest words only has the letters that the game's own texts need: new words may need more.
    for (const l of this.languages) if ([...this.game.touched].some((d: any) => new RegExp(`^LocalizeData/${l}/MessageData/(Layout|System)Message\\.arc$`, "i").test(d.path))) await lettersForTitles(this.game, l).catch((e) => console.error("Letters of the titles", e));
    const done = await this.during<string[]>("Saving", (step) => withBackup(`Save ${this.stage ? this.galaxyTitle(this.stage.name) : this.modName || this.game.info.name}`, () => this.game.save((p: string, i: number, n: number) => step(p, i / n))));
    if (done) {
      toast.success(this.filesOnly && done.length === 1 ? `Saved ${done[0]}` : `Saved ${done.length} ${done.length === 1 ? "file" : "files"}${this.modName && !this.filesOnly ? ` into ${this.modName}` : ""}`, { id: "saved", ...(first ? { description: this.direct ? "They are in the game's own folder. The originals are kept, and “Your changes” can put them back." : "Your changes are kept in a folder apart: the files of the game stay as they are. F5 plays with them.", action: { label: "Show", onClick: () => this.setWorkspace("mod") }, duration: 9000 } : { description: undefined, action: undefined, duration: 4000 }) });
      this.told(done); this.stages = await listStages(this.game); this.previewStamp = Date.now().toString(36); this.notify();
    }
    return !!done;
  }
  /** Reads everything again after files were taken out, and stays where it is. */
  async reopen() { const at = this.workspace, under = this.under, stage = this.stage?.name; if (!this.mod) return; await this.#openAny(this.mod.path); if (stage) await this.openStage(stage); this.#under = under; this.workspace = at; this.notify(); }
  /** Reloads everything from disk after a backup was restored, here and in every other open window. */
  async restoredFiles(broadcast = true) {
    this.docs = await api.objectDocs().catch(() => this.docs); this.#useDocs();
    const at = this.workspace, under = this.under, stage = this.stage?.name;
    if (this.mod) {
      const exists = this.mod.files || this.mod.xml ? await api.exists(this.mod.path) : await api.exists(`${this.mod.path}/mod.json`);
      if (exists) await this.reopen();
      else { this.#closeAll(); await this.saveSettings({ lastMod: null }); if (this.base) await this.browseGame(); this.setWorkspace("home"); }
    } else if (this.game) {
      const id = this.game.id; this.closeStage(); await this.#useGame(id); if (stage) await this.openStage(stage); this.#under = under; this.workspace = at;
    }
    this.previewStamp = Date.now().toString(36); this.notify();
    if (broadcast) tell({ type: "restored" });
  }
  /** Lets the other windows know which files changed. */
  told(paths: string[]) { if (this.mod) tell({ type: "saved", game: this.game.id, project: this.mod.path, own: !!this.mod.info.own, region: this.base?.region, paths }); }
  /** Another window saved some files: what was read of them here is read again. */
  async savedElsewhere(m: { game: string; project: string; own: boolean; region?: string; paths: string[] }) {
    const g = this.game, low = (s: string) => s.replaceAll("\\", "/").toLowerCase(); if (!g || m.game !== g.id) return;
    if (!this.mod) { if (!m.own || m.region !== this.base?.region) return; await this.#adopt(m.project); } else if (low(this.mod.path) !== low(m.project)) return;
    await g.refreshMod(); if (m.paths.some((p) => p.startsWith("scripts/")) && g.scripts) await g.scripts.catchUp();
    const keys = new Set(m.paths.map(low)), shown = new Set<any>(this.stage ? [...this.stage.zones.values()].flatMap((z: any) => Object.values(z.archives)) : []), both: string[] = []; let reopen = false;
    for (const k of keys) { const d = await g.docs.get(k); if (!d) continue; if (d.dirty) { both.push(d.path); continue; } g.docs.delete(k); g.history.drop(d); if (shown.has(d)) reopen = true; }
    const names = (await this.library?.forget(keys)) || []; if (names.length) this.viewport?.reload(names); if (reopen) await this.#reopenStage(); this.stages = await listStages(g); if (m.paths.some((p) => /^localizedata\//i.test(p))) await this.readLanguages(); this.previewStamp = Date.now().toString(36); if (this.gle) await this.readGle(); this.notify();
    if (both.length) toast.warning(both.length === 1 ? "The same file was changed in another window" : "The same files were changed in another window", { description: `${both.slice(0, 4).join(", ")}. Saving here replaces what the other window saved.`, duration: 15000 });
  }
  /** The open galaxy read again from its files, seen from the same place. */
  async #reopenStage() {
    const v = this.viewport, name = this.stage.name, at = v && { p: v.camera.position.clone(), q: v.camera.quaternion.clone() }, star = this.scenario; await this.openStage(name, true); if (star !== this.scenario) this.setScenario(star);
    if (at) { v.camera.position.copy(at.p); v.camera.quaternion.copy(at.q); v.dirty = true; }
  }
  async mayLeave() {
    this.game?.scripts?.flush();
    if (!this.game?.dirty) return true;
    const a = await dialogs.choose({ title: "Save the changes?", description: "There are changes that are not saved yet.", confirmLabel: "Save", otherLabel: "Do not save", cancelLabel: "Go on editing" });
    if (a === "confirm") return this.save(); return a === "other";
  }

  openCameraOf(e: Entry) {
    const id = this.cameraIdOf(e); if (!id) { toast("It has no camera of its own"); return; }
    const row = e.zone.cameras?.rows.find((r: any) => String(r.id) === id);
    this.levelTab = "cameras"; this.cameraTab = "play"; if (row) this.inspect({ type: "camera", zone: e.zone.name, row }); else if (e.zone.cameras) void import("./play-camera").then((m) => { m.playCamera.add(e.zone, id); }); else toast.error("This zone has no table of cameras");
  }
  /** Name of the camera something uses, as the zone's camera table writes it. */
  cameraIdOf(e: Entry): string | null {
    const hex = (n: number) => n.toString(16).padStart(4, "0");
    if (e.kind === "camarea") return e.row.Obj_arg0 >= 0 ? `c:${hex(e.row.Obj_arg0)}` : null; if (e.kind === "start") return e.row.Camera_id >= 0 ? `s:${hex(e.row.Camera_id)}` : null;
    return e.row.CameraSetId >= 0 ? e.zone.cameras?.rows.find((r: any) => String(r.id).startsWith("e:") && String(r.id).includes(e.row.name) && String(r.id).endsWith(String(e.row.CameraSetId).padStart(3, "0")))?.id ?? e.zone.cameras?.rows.find((r: any) => String(r.id).startsWith("e:") && String(r.id).includes(e.row.name))?.id ?? null : null;
  }
  async openMessageOf(e: Entry) { const m = await this.messageOf(e); if (!m) { toast("It says nothing"); return; } this.openText(m.doc.path, m.found[0]?.name || m.name); }
  selectSame(by: "name" | "kind") { const e = this.selection[0], v = this.viewport; if (!e) return; v.select([...v.entries.values()].filter((x: any) => x.kind === e.kind && x.visible && (by === "kind" || x.row.name === e.row.name) && (x.kind !== "point" || (!x.handle && x.path === e.path))).map((x: any) => x.key)); }
  reversePath(e: Entry) {
    const t = e.zone.pointsOf(e.row);
    this.edit("Turn the path around", [t, e.table], () => { t.rows.reverse(); for (const r of t.rows) for (const a of ["x", "y", "z"]) { const k = r[`pnt1_${a}`]; r[`pnt1_${a}`] = r[`pnt2_${a}`]; r[`pnt2_${a}`] = k; } this.fixPath(e); });
  }
  /** The next click adds a point after the chosen one; Shift keeps adding. */
  addPoint() {
    const e = this.selection[0], path = e?.kind === "point" ? e.path! : e?.kind === "path" ? e : null; if (!path) return;
    const t = path.zone.pointsOf(path.row); let after = e.kind === "point" ? t.rows.indexOf(e.row) : t.rows.length - 1;
    this.viewport.startPlacing({ kind: "point", name: "", assets: [], keep: false, onPlace: (spot: any) => {
      const p = spot.point.clone().addScaledVector(spot.normal, 100).applyMatrix4(path.zm.clone().invert()), like = t.rows[after] || {}, at = Object.fromEntries([0, 1, 2].flatMap((n) => [[`pnt${n}_x`, Math.round(p.x)], [`pnt${n}_y`, Math.round(p.y)], [`pnt${n}_z`, Math.round(p.z)]])); let row: any;
      this.edit("Add a path point", [t, path.table], () => { row = { ...defaultRow(t, "point", like), ...at }; t.rows.splice(++after, 0, row); this.fixPath(path); });
      this.viewport.sync(); this.viewport.select([this.viewport.keyOfRow(row)]);
    } });
  }

  // The list of a zone for a kind of item, made when the zone does not have it yet.
  listFor(zoneName: string, kind: string, layer: string) {
    const zone = this.stage.zones.get(zoneName), have = zone.list(kind, layer); if (have) return have;
    const map = zone.archives.Map, v2 = this.game.id === "smg2", dir = kind === "start" ? "Start" : ["gravity", "object", "area", "camarea", "demo", "zone"].includes(kind) ? "Placement" : kind === "mappart" ? "MapParts" : kind === "child" ? "ChildObj" : kind === "pos" ? "GeneralPos" : kind === "sound" ? "Sound" : kind === "path" ? "Path" : "Placement";
    const like = [...this.stage.zones.values()].flatMap((z: any) => z.lists).find((l: any) => l.kind === kind); if (!like) throw new Error(`This galaxy has no list of ${KINDS[kind as keyof typeof KINDS].many.toLowerCase()} to copy the fields from`);
    let inner = kind === "path" ? `jmp/Path/CommonPathInfo` : `jmp/${dir}/${layer}/${KIND_FILES[kind]}`; if (!v2) inner = inner.toLowerCase();
    return { zone, kind, layer, inner, create: true, like, doc: map };
  }
  /** Adds rows; items: [{ kind, name, values, points }]. Returns the new rows. */
  addItems(items: { kind: string; values: any; points?: any[]; zone?: string; layer?: string }[], label: string, also: { targets: any[]; fn: () => any } | null = null) {
    const job = this.prepareItems(items); return this.edit(label, [...job.targets, ...(also?.targets || [])], () => { also?.fn(); return job.fn(); }) as any[];
  }
  /** What adding these would change, to be done together with something else in one step. */
  prepareItems(items: { kind: string; values: any; points?: any[]; zone?: string; layer?: string }[]): { targets: any[]; fn: () => any[]; rows: any[] } {
    const targets: any[] = [], jobs = items.map((it) => { const zoneName = it.zone || this.zone!, layer = it.kind === "path" ? "Common" : it.layer || this.layer, zone = this.stage.zones.get(zoneName); if (it.kind === "path") targets.push(...pathTargets(zone)); else { const list: any = this.listFor(zoneName, it.kind, layer); targets.push(list.create ? list.doc : list.table); } return { ...it, zoneName, layer, zone }; });
    const rows: any[] = [];
    return { targets, rows, fn: () => {
      for (const j of jobs) {
        if (j.kind === "path") { rows.push(addPath(j.zone, j.points || [], j.values)); continue; }
        let list: any = this.listFor(j.zoneName, j.kind, j.layer);
        if (list.create) { this.#createList(list); list = j.zone.list(j.kind, j.layer); }
        const t = list.table, row = defaultRow(t, j.kind, j.values);
        if (t.has("l_id") && (j.values.l_id === undefined || t.rows.some((r: any) => r.l_id === row.l_id))) row.l_id = nextFree(j.zone.items(j.kind).map((i: any) => i.row.l_id));
        if (j.kind === "start" && t.has("MarioNo") && j.values.MarioNo === undefined) row.MarioNo = nextFree(j.zone.items("start").map((i: any) => i.row.MarioNo));
        t.rows.push(row); rows.push(row);
      }
      return rows;
    } };
  }
  #createList({ doc, inner, like, zone }: any) {
    const dir = inner.split("/").slice(0, -1).join("/"); if (!doc.arc.folders.some((f: any) => String(f.path || f).toLowerCase() === dir.toLowerCase())) doc.arc.folders.push(typeof doc.arc.folders[0] === "object" ? { path: dir } : dir);
    const source = like.table.doc.file(like.table.inner);
    doc.setFile(inner, source.data.slice()); const t = doc.table(inner); t.rows = []; t.touch(); zone.scan();
  }
  /** Keeps ids and the point count of a path right after its points changed. */
  fixPath(path: Entry) { const t = path.zone.pointsOf(path.row); t.rows.forEach((r: any, i: number) => { if ("id" in r) r.id = i; }); for (const f of path.table.fields) if (/num_pnt|88C159FD/i.test(f.name)) path.row[f.name] = t.rows.length; }
  removeSelected() {
    const list = this.selection; if (!list.length) return;
    const points = list.filter((e) => e.kind === "point" && e.handle === 0), rows = list.filter((e) => e.kind !== "point");
    if (!points.length && !rows.length) return;
    this.edit(`Delete ${list.length === 1 ? this.titleOf(list[0]) : `${list.length} items`}`, [...rows.map((e) => e.table), ...points.flatMap((e) => [e.table, e.path!.table])], () => {
      for (const e of rows) { const i = e.table.rows.indexOf(e.row); if (i >= 0) e.table.rows.splice(i, 1); }
      for (const e of points) { const i = e.table.rows.indexOf(e.row); if (i >= 0) e.table.rows.splice(i, 1); }
      for (const p of new Set(points.map((e) => e.path!))) this.fixPath(p);
    });
    this.viewport.select([]);
  }
  copy() { const out = this.selection.filter((e) => e.kind !== "point").map((e) => ({ kind: e.kind, values: { ...e.row }, points: e.kind === "path" ? e.zone.pointsOf(e.row)?.rows.map((r: any) => ({ ...r })) : undefined, zone: e.zone.name, layer: e.layer })); if (out.length) { this.clipboard = out; toast(`Copied ${out.length} ${out.length === 1 ? "item" : "items"}`, { duration: 1500 }); } }
  paste() { if (!this.clipboard.length || !this.stage) return; const rows = this.addItems(this.clipboard.map(({ kind, values, points, ...rest }: any) => ({ kind, values, points, zone: this.stage.zones.has(rest.zone) ? rest.zone : undefined, layer: rest.layer })), `Paste ${this.clipboard.length} items`); this.#selectRows(rows); }
  duplicate() { if (!this.selection.length) return; const only = this.selection.length === 1 && this.selection[0]; if (only && only.kind === "zone" && this.stage.zoneList) { void dialogs.open("addZone", { way: "copy", zone: only.row.name }); return; } /* a zone stands in one place of a star: its copy has files of its own */ const keep = this.clipboard; const items = this.selection.filter((e) => e.kind !== "point").map((e) => ({ kind: e.kind, values: { ...e.row, l_id: undefined }, points: e.kind === "path" ? e.zone.pointsOf(e.row)?.rows.map((r: any) => ({ ...r })) : undefined, zone: e.zone.name, layer: e.layer })); this.clipboard = keep; if (items.length) this.#selectRows(this.addItems(items, `Duplicate ${items.length === 1 ? "" : items.length}`.trim())); }
  #selectRows(rows: any[]) { this.viewport.sync(); this.viewport.select(rows.map((r) => this.viewport.keyOfRow(r))); }
  selectAll() { const v = this.viewport; if (v) v.select([...v.entries.values()].filter((e: any) => e.visible && e.kind !== "point" && e.kind !== "path" && !isSky(e.row.name)).map((e: any) => e.key)); }
  drop() { const c = this.viewport?.dropToGround(); if (c?.length) this.setValues(c, "Drop to the ground"); else toast("There is no ground below"); }
  titleOf(e: Entry) {
    if (e.kind === "point") return `Point ${(e.index ?? 0) + 1}`;
    if (e.kind === "path") return `Path ${e.row.l_id}`; if (e.kind === "start") return `Start point ${e.row.MarioNo ?? 0}`; if (e.kind === "zone") return zoneTitle(e.row.name); if (e.kind === "pos") return e.row.PosName || e.row.name; if (e.kind === "demo") return e.row.DemoName || e.row.name;
    if (this.gle && e.kind === "area" && e.row.name === "SceneChangeArea") { const to = zoneTable(e.zone, "ChangeSceneListInfo")?.rows[e.row.Obj_arg0]?.GalaxyName; return !to ? "Way to nowhere yet" : `Way to ${to === "FileSelect" ? "the title screen" : this.galaxyTitle(to)}`; }
    if (e.kind === "area" || e.kind === "camarea") return areaNote(e.row.name)?.[0] || this.objectTitle(e.row.name);
    return this.objectTitle(e.row.name);
  }
  // Moves the selection to another layer: the row changes list.
  moveToLayer(layer: string) {
    const list = this.selection.filter((e) => e.kind !== "point" && e.kind !== "path" && e.layer !== layer); if (!list.length) return;
    const target = list.map((e) => this.listFor(e.zone.name, e.kind, layer) as any);
    this.edit(`Move to ${layerLabel(layer)}`, [...list.map((e) => e.table), ...target.map((t) => (t.create ? t.doc : t.table))], () => { for (const e of list) { let t = this.listFor(e.zone.name, e.kind, layer) as any; if (t.create) { this.#createList(t); t = e.zone.list(e.kind, layer); } e.table.rows.splice(e.table.rows.indexOf(e.row), 1); const row = defaultRow(t.table, e.kind, e.row); Object.assign(e.row, row); t.table.rows.push(e.row); } });
  }

  // ---- Placing -----------------------------------------------------------------------------------------------------
  /** Follows the pointer with a new object until a click puts it down. */
  /** hint: what to say while a place is chosen. then: runs with the new rows after it was placed. put: places it in another way. */
  async startPlacing(kind: string, name: string, values: any = {}, dragged = false, { hint, then, put }: { hint?: string; then?: (rows: any[]) => any; put?: (spot: any) => any } = {}) {
    if (!this.stage || !this.viewport) return;
    const zone = this.stage.zones.get(this.zone || this.stage.name), zm = zone?.instances[0] ? this.viewport.instanceMatrix(zone.instances[0]) : undefined;
    if (dragged) this.viewport.startPlacing({ kind, name, assets: [], dragged, zm, onPlace: () => {} });
    const assets = kind === "object" || kind === "mappart" || kind === "start" ? await this.library.get(kind === "start" ? "Mario" : name, kind === "start" ? 0 : this.viewport.lookOf({ name, ...values, ...this.starNumber(name) })).catch(() => []) : [];
    if (dragged && this.viewport.placing?.name !== name) return; // already dropped
    this.viewport.startPlacing({ kind, name, assets, dragged, hint, zm, ...(then || put ? { keep: false } : {}), onPlace: (spot: any, ev: PointerEvent) => { if (put) { put(spot); return; } const rows = this.placeAt(kind, name, spot, values, !then && ev?.shiftKey); if (rows && then) setTimeout(() => void then(rows)); } });
  }
  /** The option of a new star: the star that is shown, or the first green one that has no object yet. */
  starNumber(name: string): { Obj_arg0?: number } {
    const s = this.stage, rows = (s?.scenarios?.rows || []) as any[]; if (!rows.length || !STAR_OBJECT.test(name) || name === "PowerStarAppearPoint") return {};
    const now = s.playedIn(this.scenario || 1); if (name !== "GreenStar") return { Obj_arg0: now };
    const placed = new Set(s.items("object").filter((i: any) => STAR_OBJECT.test(i.row.name)).map((i: any) => i.row.Obj_arg0)), green = rows.map((r) => r.ScenarioNo).filter((n) => s.starColor(n) === 2).sort((a, b) => a - b);
    return { Obj_arg0: green.find((n) => !placed.has(n)) ?? green[0] ?? now };
  }
  placeAt(kind: string, name: string, spot: any, values: any = {}, keep = false) {
    const v = this.viewport, zoneName = this.zone || this.stage.name, zone = this.stage.zones.get(zoneName), inst = zone.instances[0], zm = v.instanceMatrix(inst), where = v.placeValues(spot.point, spot.normal, zm);
    if (kind === "path") { const p = spot.point.clone().applyMatrix4(zm.clone().invert()), make = (dx: number) => { const q = p.clone(); q.x += dx; return Object.fromEntries([0, 1, 2].flatMap((n) => [[`pnt${n}_x`, Math.round(q.x)], [`pnt${n}_y`, Math.round(q.y + 100)], [`pnt${n}_z`, Math.round(q.z)]])); }; const rows = this.addItems([{ kind, values, points: [make(-500), make(500)] }], "Add a path"); this.#selectRows(rows); return; }
    try {
      const before = this.game.history.top, label = `Add ${this.objectTitle(name)}`, h = this.game.history, rows = h.join(() => { const rows = this.addItems([{ kind, values: { name, ...where, ...values, ...this.starNumber(name) } }], label); this.firstPaths(rows, label); return rows; }); void this.firstWords(rows, before); v.sync(); if (!v.show[kind]) v.setShow(kind, true); if (!keep) v.select(rows.map((r) => v.keyOfRow(r))); return rows; } catch (e) { this.fail("It could not be added", e); }
  }

  /** What always follows a path gets one as it is added: some of these stop the game without. */
  firstPaths(rows: any[], label: string) {
    const mine = new Set(rows), items = pathless(this.game.id, this.stage.items()).filter((i: any) => mine.has(i.row)); if (!items.length) return; givePaths(this.game, items, label);
    if (!this.viewport.show.path) this.setShow("path", true); toast(`${items.length === 1 ? this.titleOf(items[0]) : `${items.length} things`} got a path`, { id: "first-path", description: "It cannot be without one. Move the points where it should go: Path in the Inspector shows them." });
  }
  /** Characters that cannot be without words get their first ones as they are added, in the same step to undo. before: the last step before that one. */
  async firstWords(rows: any[], before: any) {
    const game = this.game, mine = new Set(rows), items = this.stage ? speechless(game.id, this.stage.items("object")).filter((i: any) => mine.has(i.row)) : []; if (!items.length) return;
    try { if ((await giveWords(game, this.language, items, FIRST_WORDS, { since: before })).length) toast(`${items.length === 1 ? this.titleOf(items[0]) : `${items.length} characters`}: “${FIRST_WORDS}”`, { id: "first-words", description: "The game stops when this character has nothing to say. Its words are in the Inspector." }); } catch (e) { console.error("First words", e); }
  }
  /** Several things on one place, lifted off the ground, in one step. */
  placeTogether(spot: any, items: { kind: string; values: any }[], up: number, label: string) {
    const v = this.viewport, zm = v.instanceMatrix(this.stage.zones.get(this.zone || this.stage.name).instances[0]), where = v.placeValues(spot.point, spot.normal, zm, up);
    try { const rows = this.addItems(items.map((i) => ({ kind: i.kind, values: { ...where, ...i.values } })), label); v.sync(); for (const { kind } of items) if (!v.show[kind]) v.setShow(kind, true); v.select(rows.map((r) => v.keyOfRow(r))); return rows; } catch (e) { this.fail("It could not be added", e); }
  }

  // ---- Text of the open galaxy --------------------------------------------------------------------------------------
  /** Archive with what a zone's characters say. */
  async textOf(zone: string) { if (!this.language) return null; const f = messageFolder(this.game, this.language); return this.game.id === "smg2" ? this.game.archive(`${f}/${zone}.arc`).catch(() => null) : this.game.archive(`${f}/Message.arc`).catch(() => null); }
  async messageOf(e: Entry) {
    if (!(e.row.MessageId >= 0)) return null; const v2 = this.game.id === "smg2", zone = e.zone.name;
    let doc = await this.textOf(zone), name = talkName(this.game, zone, e.row.name, e.row.MessageId); const seek = () => (doc ? readMessages(doc).filter((m: any) => m.name === name || m.name.startsWith(`${name}_`)) : []); let found = seek();
    // Characters found everywhere say the same thing in every galaxy.
    if (!found.length) { const own = doc; if (v2) doc = await this.game.archive(`${messageFolder(this.game, this.language!)}/SceneCommonMessage.arc`).catch(() => null); else name = talkName(this.game, "Common", e.row.name, e.row.MessageId); found = seek(); if (!found.length) { doc = own; name = talkName(this.game, zone, e.row.name, e.row.MessageId); } }
    if (!doc) return null; await openLanguages(this.game, this.language, doc);
    return { doc, name, found, inner: found[0]?.inner || doc.files.find((f: any) => (v2 ? new RegExp(`^${zone}\\.msbt$`, "i") : /\.bmg$/i).test(f.path))?.path };
  }
  openTable(path: string, inner: string) { this.tableTarget = { path, inner }; this.setWorkspace("tables"); }
  openText(doc: string, name?: string) { this.textTarget = { doc, name }; this.setWorkspace("text"); }
  cutsceneTarget: { zone: string; name?: string } | null = null;
  openCutscene(zone: string, name?: string) { this.cutsceneTarget = { zone, name }; this.setWorkspace("cutscenes"); }
  filesTarget: string | null = null;
  audioTarget: string | null = null;
  /** Shows the track, or the sound, that an audio file of the game is for. */
  openAudio(path: string) { this.audioTarget = path; this.setWorkspace("audio"); }
  /** The arpeggio an object plays over the music. */
  openArpeggio(name: string) { this.openAudio(name); }
  /** Shows an archive (and a file in it) in the Files section. */
  /** A screen of the game: its archive, and the layout or animation in it to begin with. */
  screenTarget: { path: string; inner: string | null } | null = null;
  openScreen(path: string, inner: string | null = null) { this.screenTarget = { path, inner }; this.setWorkspace("screens"); }
  openFiles(path: string) { this.filesTarget = path; this.setWorkspace("files"); }
  /** The texture editor, a window over whatever is open. from: the things of the galaxy it is opened from. */
  openTextures(name: string, from: Entry[] = [], texture = 0, path?: string) { void dialogs.open("textures", { name: modelNameOf(name) || name, from, texture, path }); }
  openSounds(name: string, from: Entry[] = []) { void dialogs.open("objectSounds", { name: modelNameOf(name) || name, entries: from }); }
  /** The collision editor, over whatever is open. from: the objects of the galaxy it was opened from. */
  openCollision(name: string, from: Entry[] = [], file?: string) { void dialogs.open("collision", { name: modelNameOf(name) || name, from, file }); }
  openModel(name: string, from: Entry[] = []) { this.modelTarget = name; this.modelFrom = from.filter((e) => e.row.name === name); this.setWorkspace("models"); }
  windowAction(action: string, arg?: string) { return (window as any).__winctl?.(action, arg); }
}
export const ed = new Editor();
Object.assign(globalThis, { ed, dialogs, api });
export function useEditor() { useSyncExternalStore(ed.subscribe, () => ed.version); return ed; }
/** What is under the pointer in the 3D view. */
export function useHover() { return useSyncExternalStore(ed.subscribeHover, () => ed.hover); }
export { KINDS, rowId };
