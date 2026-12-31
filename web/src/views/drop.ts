// Files dropped on the window go where they make sense: a 3D model becomes an object, a sound replaces
// the one that is open, a picture the texture that is open, Lua scripts and packed mods are imported.
import { toast } from "sonner";
import { unzipSync } from "fflate";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { needMod } from "@/app/media";
import { isScriptFile } from "../../js/core/script-files.js";
import { MODEL_FILES } from "../../js/editor/model-import.js";
import { dropped } from "./audio/Recording";
import { importScripts } from "./code/ScriptFiles";
import { pictureTarget } from "./models/Textures";
import { takeIn } from "./mods/ImportMod";

const SOUND = /\.(wav|mp3|ogg|flac|m4a|aac|opus|aiff?|ast|brstm)$/i, PICTURE = /\.(png|jpe?g|webp|bmp|gif)$/i;
/** An archive with scripts, packs of them or modules in C++, and nothing of a mod. */
function onlyScripts(zip: Uint8Array) { const names: string[] = []; try { unzipSync(zip, { filter: (f) => { names.push(f.name); return false; } }); } catch { return false; } if (names.some((n) => /(^|\/)(mod\.json$|riivolution\/)/i.test(n))) return false; return names.some((n) => /(^|\/)(pack|ModuleInfo)\.json$/i.test(n)) || (names.some((n) => /\.lua$/i.test(n)) && !names.some((n) => /\.arc$/i.test(n))); }
export function onDropFiles(e: DragEvent) {
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return; e.preventDefault();
  const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer()), model = files.find((f) => MODEL_FILES.includes(f.name.split(".").pop()!.toLowerCase())), sound = files.find((f) => SOUND.test(f.name)), picture = files.find((f) => PICTURE.test(f.name));
  void (async () => {
    const top = dialogs.stack.filter((d) => !d.closing).at(-1); if (top && !(["textures", "galaxyPicture"].includes(top.kind) && picture) && !(top.kind === "objectSounds" && sound)) return;
    const mod = files.find((f) => /\.(zip|7z)$/i.test(f.name)); if (mod && !model && !(ed.game && onlyScripts(await bytes(mod)))) { await takeIn(mod); return; }
    if (!ed.game) { toast.error("Open a game first"); return; }
    const lua = files.filter((f) => isScriptFile(f.name));
    if (lua.length && !model) await importScripts(await Promise.all(lua.map(async (f) => ({ name: f.name, data: await bytes(f) }))));
    else if (model) { if (!needMod()) return; const data = await bytes(model); void dialogs.open("importModel", { file: { name: model.name, data, beside: async (n: string) => { const f = files.find((x) => x.name.toLowerCase() === n.toLowerCase()); return f ? bytes(f) : null; } } }); }
    else if (sound) { if (dropped.audio) dropped.audio(await bytes(sound)); else toast.error("Choose what this sound replaces", { description: "Open a track or a sound in Audio, then drop the file there." }); }
    else if (picture) { const put = top ? pictureTarget.window : ed.workspace === "models" ? pictureTarget.models : null; if (put) { try { put(await createImageBitmap(picture)); } catch (x) { ed.fail("This picture could not be opened", x); } } else toast.error("Choose what this picture replaces", { description: "Open the texture editor of an object, then drop the picture on one of its textures." }); }
    else toast.error("This kind of file cannot be dropped here", { description: "Drop a 3D model (.glb, .obj, .fbx, .dae, .stl), a sound, a picture, a script (.lua) or a packed mod (.zip, .7z)." });
  })();
}
