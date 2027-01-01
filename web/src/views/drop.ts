// Files dropped on the window go where they make sense: those of the game and folders open like with a double
// click, a 3D model becomes an object, a sound replaces the one that is open, a picture the texture that is
// open, Lua scripts and packed mods are imported.
import { toast } from "sonner";
import { unzipSync } from "fflate";
import { ed, type OpenedItem } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { needMod } from "@/app/media";
import { api } from "../../js/api.js";
import { canOpen } from "../../js/core/opened-files.js";
import { isScriptFile } from "../../js/core/script-files.js";
import { MODEL_FILES } from "../../js/editor/model-import.js";
import { dropped } from "./audio/Recording";
import { importScripts } from "./code/ScriptFiles";
import { pictureTarget } from "./models/Textures";
import { takeIn } from "./mods/ImportMod";

const SOUND = /\.(wav|mp3|ogg|flac|m4a|aac|opus|aiff?|ast|brstm)$/i, PICTURE = /\.(png|jpe?g|webp|bmp|gif)$/i;
/** An archive with scripts, packs of them or modules in C++, and nothing of a mod. */
function onlyScripts(zip: Uint8Array) { const names: string[] = []; try { unzipSync(zip, { filter: (f) => { names.push(f.name); return false; } }); } catch { return false; } if (names.some((n) => /(^|\/)(mod\.json$|riivolution\/)/i.test(n))) return false; return names.some((n) => /(^|\/)(pack|ModuleInfo)\.json$/i.test(n)) || (names.some((n) => /\.lua$/i.test(n)) && !names.some((n) => /\.arc$/i.test(n))); }
/** What was dropped is opened from where it is. The page is not told where that is: the server looks for it, and only what has the same
 *  content counts. A file that is not found still opens, and asks for its place when it is saved. */
async function openDropped(files: File[], folders: FileSystemDirectoryEntry[]) {
  const names = (d: FileSystemDirectoryEntry) => new Promise<string[]>((done) => { const r = d.createReader(), all: string[] = [], more = () => r.readEntries((l) => { if (!l.length) done(all); else { all.push(...l.map((x) => x.name)); more(); } }, () => done(all)); more(); });
  const list = await ed.during<(string | OpenedItem | null)[]>("Opening", async () => {
    const read = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer()))), hash = async (d: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", d as BufferSource))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const at = await api.findDropped([...await Promise.all(files.map(async (f, i) => ({ name: f.name, size: f.size, hash: await hash(read[i]) }))), ...await Promise.all(folders.map(async (d) => ({ name: d.name, dir: true, children: await names(d) })))]) as (string | null)[];
    return at.map((p, i) => p || (i < files.length ? { name: files[i].name, data: read[i] } : null));
  }, "This could not be opened"); if (!list) return;
  for (let i = files.length; i < list.length; i++) if (!list[i]) { const name = folders[i - files.length].name; if (await dialogs.confirm({ title: `Where is ${name}?`, description: "Windows did not say where this folder is. Choose it, so that what you change can be saved in it.", confirmLabel: "Choose the folder…" })) list[i] = await api.pickFolder(`Choose ${name}`); }
  const lost = list.find((x): x is OpenedItem => !!x && typeof x !== "string" && !canOpen(x.name!)); if (lost) { toast.error(`${lost.name} was not found on the disk`, { description: "Windows did not say where it is. Open it from the File menu." }); return; }
  await ed.openPaths(list.filter(Boolean) as (string | OpenedItem)[]);
}
export function onDropFiles(e: DragEvent) {
  const dropsIn = [...(e.dataTransfer?.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[], folders = dropsIn.filter((x) => x.isDirectory) as FileSystemDirectoryEntry[];
  const files = [...(e.dataTransfer?.files || [])].filter((f) => !folders.some((d) => d.name === f.name)); if (!files.length && !folders.length) return; e.preventDefault();
  const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer()), model = files.find((f) => MODEL_FILES.includes(f.name.split(".").pop()!.toLowerCase())), sound = files.find((f) => SOUND.test(f.name)), picture = files.find((f) => PICTURE.test(f.name));
  void (async () => {
    const top = dialogs.stack.filter((d) => !d.closing).at(-1); if (top && !(["textures", "galaxyPicture"].includes(top.kind) && picture) && !(top.kind === "objectSounds" && sound)) return;
    const game = files.filter((f) => canOpen(f.name) || /\.xml$/i.test(f.name) || f.name.toLowerCase() === "mod.json"); if (folders.length || (game.length && !(sound && dropped.audio && files.length === 1))) { await openDropped(game, folders); return; }
    const mod = files.find((f) => /\.(zip|7z)$/i.test(f.name)); if (mod && !model && !(ed.game && onlyScripts(await bytes(mod)))) { await takeIn(mod); return; }
    if (!ed.game) { toast.error("Open a game first"); return; }
    const lua = files.filter((f) => isScriptFile(f.name));
    if (lua.length && !model) await importScripts(await Promise.all(lua.map(async (f) => ({ name: f.name, data: await bytes(f) }))));
    else if (model) { if (!needMod()) return; const data = await bytes(model); void dialogs.open("importModel", { file: { name: model.name, data, beside: async (n: string) => { const f = files.find((x) => x.name.toLowerCase() === n.toLowerCase()); return f ? bytes(f) : null; } } }); }
    else if (sound) { if (dropped.audio) dropped.audio(await bytes(sound)); else toast.error("Choose what this sound replaces", { description: "Open a track or a sound in Audio, then drop the file there." }); }
    else if (picture) { const put = top ? pictureTarget.window : ed.workspace === "models" ? pictureTarget.models : ed.workspace === "screens" ? pictureTarget.screens : null; if (put) { try { put(await createImageBitmap(picture)); } catch (x) { ed.fail("This picture could not be opened", x); } } else toast.error("Choose what this picture replaces", { description: "Open the texture editor of an object, then drop the picture on one of its textures." }); }
    else toast.error("This kind of file cannot be dropped here", { description: "Drop a 3D model (.glb, .obj, .fbx, .dae, .stl), a sound, a picture, a script (.lua), a packed mod (.zip, .7z), or files and folders of the game." });
  })();
}
