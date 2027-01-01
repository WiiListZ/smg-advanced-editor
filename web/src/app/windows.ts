// Every galaxy opens in a window of its own; the main window has Home and everything else. All of
// them work on the same files: what one saves is read again by the others.
import { toast } from "sonner";
import { ed } from "./editor";
import { dialogs } from "./dialogs-store";
import { opened } from "./opened";
import { api } from "../../js/api.js";

const id = crypto.randomUUID(), native = () => typeof (window as any).__nativeEditorWindow === "function";
let socket: WebSocket | null = null, said = "";
const waiting = new Map<string, (ok: boolean) => void>();

export const tell = (m: any) => { if (socket?.readyState === 1) socket.send(JSON.stringify({ ...m, from: id })); };
/** Which galaxy and mod this window has now: the same one is not opened twice. */
function here(again = false) { const m = JSON.stringify({ type: "here", home: !ed.solo, stage: ed.stage?.name || opened.stage || "", project: ed.mod?.path || opened.project || "" }); if (!again && m === said) return; said = m; if (socket?.readyState === 1) socket.send(m); }
/** The name in the taskbar: the galaxy, with a mark while something is not saved. */
let title = "";
function entitle() { const t = `${ed.game?.dirty ? "• " : ""}${ed.stage ? `${ed.galaxyTitle(ed.stage.name)} - ` : ""}${ed.modName ? `${ed.modName} - ` : ""}SMG Advanced Editor`; if (t === title) return; title = document.title = t; if (native()) ed.windowAction("title", t); }
let watched = false;
export function listen() {
  if (!watched) { watched = true; ed.subscribe(() => { here(); entitle(); }); }
  const s = api.socket(id); socket = s; s.onopen = () => here(true); s.onclose = () => { socket = null; setTimeout(listen, 1500); };
  s.onmessage = (e: MessageEvent) => void heard(JSON.parse(e.data)).catch((x) => console.error("News of another window", x));
}
async function heard(m: any) {
  if (m.type === "front") { if (native()) ed.windowAction("front"); else window.focus(); if (m.go) await go(m.go); return; }
  if (m.type === "ready" || m.type === "gone") { waiting.get(m.launch)?.(m.type === "ready"); return; }
  if (m.type === "settings") return ed.settingsElsewhere(!!m.moved); if (m.type === "saved") return ed.savedElsewhere(m); if (m.type === "restored") return ed.restoredFiles(false);
}
/** Goes to a part of the editor: "level:check", "gle:stars", "home:mods"… */
export async function go(place: string) {
  if (place.startsWith("way:")) { const [job, what] = JSON.parse(place.slice(4)), gle = await import("./gle") as any; if (["makeWay", "placeWay", "showWay"].includes(job)) { for (let i = 0; i < 100 && !ed.viewport; i++) await new Promise((r) => setTimeout(r, 100)); await gle[job](what); } return; }
  if (place.startsWith("movie:")) { const [, n, ...title] = place.split(":"); await (await import("./movie-place")).placeMovie(Number(n), title.join(":")); return; }
  if (place.startsWith("canm:")) { const [path, inner] = JSON.parse(place.slice(5)); for (let i = 0; i < 300 && (!ed.viewport || !ed.stage || ed.viewport.pending); i++) await new Promise((r) => setTimeout(r, 100)); await (await import("./canm-list")).openCameraFile(path, inner); return; }
  const [view, tab] = place.split(":");
  if (view === "home") { if (!ed.solo) ed.setWorkspace("home"); if (tab === "newMod") void dialogs.open("newMod", { game: ed.game?.id }); else if (tab === "mods") void dialogs.open("mods"); else if (tab === "import") void dialogs.open("importMod"); return; }
  if (view === "level") { ed.setWorkspace("level"); if (tab) ed.setLevelTab(tab); return; }
  ed.setWorkspace(view as any); if (view === "gle" && tab) (await import("@/views/GleView")).go(tab as any);
}
async function open(o: { stage?: string; project?: string; game?: string; go?: string }) {
  // A browser only lets a click open a window, so its page is made before anything is awaited.
  const own = native(), popup = own ? null : window.open("about:blank", "_blank", "popup,width=1600,height=950"); if (!own && !popup) throw new Error("The browser did not let the editor open a window: allow pop-ups for this page.");
  try {
    if (own) ed.windowAction("allow-front"); const r = await api.openWindow({ ...o, id });
    if (r.there) { popup?.close(); return; } if (popup) popup.location.replace(r.url);
    await new Promise<void>((done, fail) => { const t = setTimeout(done, 60000), gone = setInterval(() => { if (popup?.closed) end(false); }, 500), end = (ok: boolean) => { clearTimeout(t); clearInterval(gone); waiting.delete(r.launch); if (ok) done(); else fail(new Error("Its window was closed before the galaxy was ready.")); }; waiting.set(r.launch, end); });
  } catch (e) { popup?.close(); throw e; }
}
/** Opens a galaxy in its own window. place: what to show there, as for go(). */
export async function openGalaxy(name: string, place = "") {
  if (!ed.game) return; ed.recent = name; if (ed.stage?.name === name && (ed.solo || ed.workspace === "level" || ed.under.includes("level"))) { ed.setWorkspace("level"); if (place) await go(place); return; }
  if (ed.settings.newWindows === false || ed.onlyHere) { await ed.openStage(name); if (place) await go(place); return; }
  if (ed.game.dirty) { const a = await dialogs.choose({ title: "Save first?", description: "The galaxy opens in a window of its own, and that window reads what is saved. What you changed here is not saved yet.", confirmLabel: "Save and open", otherLabel: "Open without saving", cancelLabel: "Cancel" }); if (!a || (a === "confirm" && !(await ed.save()))) return; }
  await ed.during(`Opening ${ed.galaxyTitle(name)}`, async (step) => { step("In a window of its own"); await open({ stage: name, project: ed.mod?.path, game: ed.game.id, go: place }); });
}
/** Brings the main window to the front, and opens it again if it was closed. */
export async function openHome(place = "") { try { await open({ go: place }); } catch (e) { ed.fail("The main window could not be opened", e); } }
/** The window that asked for this one stops waiting. */
export const ready = () => { if (opened.launch) tell({ type: "ready", launch: opened.launch }); };
/** For what belongs to the main window: goes there. */
export function inMain(place = "") { if (!ed.solo) return false; toast("This is done in the main window", { duration: 2500 }); void openHome(place); return true; }
