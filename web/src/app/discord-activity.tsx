// Tells the local server what this window is doing, for the Discord activity.
import * as React from "react";
import { api } from "../../js/api.js";
import { collision } from "./collision";
import { ed, useEditor } from "./editor";
import { useDialogStack } from "./dialogs-store";

// A part of the interface that knows more than the open section (music playing, for example) says it
// with useActivityNote; the newest wins.
const notes = new Map<number, string>(), listeners = new Set<() => void>();
let next = 0, version = 0, status = "connecting";
const emit = () => { version++; for (const f of [...listeners]) f(); }, subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useActivityNote(text: string | null) { React.useEffect(() => { if (!text) return; const id = next++; notes.set(id, text); emit(); return () => { notes.delete(id); emit(); }; }, [text]); }
const DIALOG: Record<string, string> = { addObject: "Choosing an object", pickObject: "Choosing an object", importModel: "Importing a 3D model", objectDatabase: "Describing objects", audioImport: "Changing the music", song: "Editing the beat of the music", pictureCrop: "Changing a galaxy's picture", photo: "Taking a photo of a galaxy", galaxySettings: "Setting up a galaxy", stars: "Editing stars", sky: "Choosing a sky", lights: "Editing lights", switches: "Checking the switches", newGalaxy: "Making a galaxy", mods: "Choosing a mod", importMod: "Importing a mod", newWay: "Joining two galaxies", newCamera: "Adding a camera", objectCollision: "Editing collision", collision: "Editing collision", uniqueObject: "Making an object unique", newScript: "Writing a script", fromCpp: "Turning C++ into Lua", importScripts: "Importing scripts", newPack: "Making a pack of scripts", addToPack: "Making a pack of scripts", importPack: "Importing a pack of scripts", exportScripts: "Exporting scripts", movies: "Editing a movie", help: "Reading the guide", export: "Exporting a mod", newMod: "Starting a mod" };
const SECTION: Record<string, string> = { galaxies: "Choosing a galaxy", models: "Editing models", screens: "Editing the screens of the game", cutscenes: "Editing cutscenes", text: "Editing dialogue", audio: "Editing music and sounds", tables: "Editing tables", files: "Browsing the game files", syati: "Writing Syati code", mod: "Preparing a mod" };
const TAB: Record<string, string> = { cameras: "Editing cameras", check: "Checking the galaxy" };
const LABEL: Record<string, string> = { disabled: "Off", unconfigured: "Discord setup required", connecting: "Connecting…", waiting: "Discord is not open", connected: "Connected", error: "Discord refused it", unavailable: "Not available" };
const windowId = crypto.randomUUID();

export function DiscordActivity() {
  useEditor(); const stack = useDialogStack(); React.useSyncExternalStore(subscribe, () => version);
  const dialog = [...stack].reverse().find((d) => !d.closing && DIALOG[d.kind]), level = ed.workspace === "level" && !!ed.stage;
  const detail = [...notes.values()].at(-1) || (dialog && DIALOG[dialog.kind]) || (level ? (collision.tool ? "Editing collision" : TAB[ed.levelTab] || "Editing a galaxy") : SECTION[ed.workspace] || ""), game = ed.game?.info.name || "", file = !ed.game ? "" : level || (ed.stage && ed.workspace !== "home" && ed.workspace !== "galaxies") ? `${ed.galaxyTitle(ed.stage.name)} · ${ed.game.info.short}` : ed.workspace === "home" ? "" : game, on = ed.settings.discordActivity !== false;
  const now = React.useRef<any>({}); now.current = { mode: file ? "editing" : "home", file, detail };
  const send = React.useCallback(() => { void api.discordActivity({ id: windowId, ...now.current, focused: document.hasFocus() }).then((r: any) => r.status, () => "unavailable").then((s: string) => { if (s !== status) { status = s; emit(); } }); }, []);
  React.useEffect(() => {
    const leave = () => api.closeDiscordActivity(windowId), timer = window.setInterval(send, 10000);
    window.addEventListener("focus", send); window.addEventListener("pagehide", leave); return () => { window.clearInterval(timer); window.removeEventListener("focus", send); window.removeEventListener("pagehide", leave); };
  }, [send]);
  React.useEffect(() => { if (ed.ready) send(); }, [ed.ready, file, detail, on]);
  return null;
}
export function DiscordStatus() { useEditor(); React.useSyncExternalStore(subscribe, () => version); return <span role="status" className="text-[11px] text-muted-foreground">{ed.settings.discordActivity === false ? LABEL.disabled : LABEL[status] || status}</span>; }
