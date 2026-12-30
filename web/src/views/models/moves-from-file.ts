// Animations of a 3D file (.glb, .fbx, .dae) for a model of the game that has the same bones.
import { toast } from "sonner";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { disk } from "../../../js/api.js";
import { fileName } from "../../../js/data/animation-names.js";
import { parseAnim } from "../../../js/formats/j3danim.js";
import type { OpenModel } from "./state";

export const FILES_3D = ["glb", "gltf", "fbx", "dae"];
export const is3D = (path: string) => FILES_3D.includes(path.split(".").pop()!.toLowerCase());
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ""), ALL = "*";

/** old: the animation of the model that one of the file takes the place of; without it they are added. */
export async function movesFrom(m: OpenModel, path: string, old?: any) {
  try {
    const dir = path.replace(/[^\\/]+$/, ""), { readMoves } = await import("../../../js/editor/model-import.js"), { clips, bck } = await readMoves(path.split(/[\\/]/).pop()!, await disk.read(path), (n: string) => disk.read(dir + n).catch(() => null), m.asset.model);
    const seconds = (c: any) => `${c.name} (${(c.frames / 60).toFixed(1)} s)`, like = old && clips.find((c: any) => [bare(old.path.split("/").pop().replace(/\.\w+$/, "")), bare(String(fileName(old.path)))].includes(bare(c.name)));
    const v = clips.length === 1 ? { clip: clips[0].name } : await dialogs.form({ title: old ? "Which animation takes its place?" : "Which animation?", description: old ? `It plays instead of ${fileName(old.path)}.` : "The ones that have the name of an animation of this model take its place.", confirmLabel: old ? "Use it" : "Add", fields: [{ key: "clip", label: "Animation", type: "select", value: like?.name || (old ? clips[0].name : ALL), options: [...(old ? [] : [[ALL, `All ${clips.length} of them`]]), ...clips.map((c: any) => [c.name, seconds(c)])] }] } as any); if (!v) return;
    const chosen = v.clip === ALL ? clips : clips.filter((c: any) => c.name === v.clip), pathOf = (c: any) => { if (old) return old.path; const n = c.name.replace(/[^\w]/g, "") || "Move"; return m.doc.files.find((f: any) => /\.bck$/i.test(f.path) && bare(f.path.split("/").pop().replace(/\.\w+$/, "")) === bare(n))?.path || `${ed.game.id === "smg1" ? n.toLowerCase() : n}.bck`; };
    const made = chosen.map((c: any) => { const to = pathOf(c), was = m.doc.file(to), loop = was ? parseAnim(was.data).loop === 2 : c.loop; return { to, data: bck(c, loop) }; }), one = made.length === 1;
    if (!m.changeFile(old ? `Replace ${old.path}` : one ? `Add ${made[0].to}` : `Add ${made.length} animations`, (d) => { for (const x of made) d.setFile(x.to, x.data); })) return; setTimeout(() => m.play("bck", made[0].to), 400); toast.success(old ? "Animation replaced" : one ? "Animation added" : `${made.length} animations added`);
  } catch (e) { ed.fail("This animation could not be used", e); }
}
