// How large the parts of the windows were left. They are in the settings and not in the storage of the page: the
// page comes from another port at every start, so its storage would be empty each time.
import { api } from "../../js/api.js";

let sizes: Record<string, any> = {}, changed: Record<string, any> = {}, timer: any = 0;

/** The sizes as the settings have them. What was changed here and is not written yet stays. */
export const readSizes = (settings: any) => { sizes = { ...(settings?.panels || {}), ...changed }; };
export const sizeOf = (key: string) => sizes[key];

/** undefined: back to the size it had at first. */
export function keepSize(key: string, value: any) {
  if (sizes[key] === value) return; sizes[key] = value; changed[key] = value; clearTimeout(timer); timer = setTimeout(() => void write(), 300);
}
/** Another window may have written its own sizes meanwhile: only those changed here are put over them. */
async function write() {
  const mine = changed; changed = {};
  try { const s = await api.settings(); await api.saveSettings({ panels: { ...s.panels, ...mine } }); } catch { changed = { ...mine, ...changed }; }
}
/** For the groups of panels, which keep all their sizes together as one text. */
export const panelStorage = { getItem: (key: string): string | null => sizes[key] ?? null, setItem: (key: string, value: string) => keepSize(key, value) };
