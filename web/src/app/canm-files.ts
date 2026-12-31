// Camera files (.canm) on the computer: one of the game is saved as a file, or a file takes its place.
import { toast } from "sonner";
import { api, disk } from "../../js/api.js";
import { ed } from "./editor";
import { readKeys } from "./intro";

const KIND = [{ name: "Camera file (CANM)", extensions: ["canm"] }];
export async function saveCanm(name: string, data: Uint8Array) {
  const to = await api.saveFile(name, KIND, "Save the camera file"); if (!to) return;
  try { await disk.write(to, data); toast.success("Camera file saved", { description: to }); } catch (e) { ed.fail("The camera file was not saved", e); }
}
/** Bytes of a camera file that is chosen, or null. */
export async function pickCanm(): Promise<Uint8Array | null> {
  const p = await api.openFile(KIND, "Choose a camera file"); if (!p) return null;
  try { const data = (await disk.read(p)) as Uint8Array; if (!data || !readKeys(data)) throw new Error("It is not a camera file (.canm) of Super Mario Galaxy."); return data; } catch (e) { ed.fail("This file cannot be used", e); return null; }
}
