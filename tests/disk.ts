// A game in memory, for the tests.
import { DirectOverlay } from "../web/js/core/overlay.js";
import { Game } from "../web/js/core/game.js";

/** files: what the game has, by its path. A disk in memory, as blind to capitals as the one of Windows. */
export function disk(files: Record<string, Uint8Array>) {
  const all = new Map(Object.entries(files).map(([path, data]) => [`C:/g/files/${path}`.toLowerCase(), { path: `C:/g/files/${path}`, data }])), get = (p: string) => all.get(p.toLowerCase());
  return {
    has: (p: string) => !!get(`C:/g/files/${p}`), read: async (p: string) => get(p)?.data || null, write: async (p: string, data: Uint8Array) => { all.set(p.toLowerCase(), { path: get(p)?.path || p, data }); }, remove: async (p: string) => { all.delete(p.toLowerCase()); },
    copy: async (from: string, to: string) => { all.set(to.toLowerCase(), { path: get(to)?.path || to, data: get(from)!.data }); }, same: async (pairs: [string, string][]) => pairs.map(([a, b]) => String(get(a)?.data) === String(get(b)?.data)),
    list: async (dir: string, deep = false) => { const out = new Map<string, any>(), at = `${dir}/`.toLowerCase(); for (const f of all.values()) if (f.path.toLowerCase().startsWith(at)) { const rest = f.path.slice(at.length), first = rest.split("/")[0]; if (deep) out.set(rest, { path: rest, dir: false, size: f.data.length, time: 1 }); else out.set(first, { path: first, dir: first !== rest, size: f.data.length, time: 1 }); } return [...out.values()]; },
  } as any;
}
export const open = async (d: any, id = "smg2") => { const g = new Game({ id, region: "E", root: "C:/g", overlay: new DirectOverlay(d, "C:/own", "C:/g"), disk: d } as any) as any; await g.refreshMod(); return g; };
