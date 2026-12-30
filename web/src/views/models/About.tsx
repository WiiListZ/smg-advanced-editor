// What a model is made of, its size, and what can be done with the whole of it.
import * as React from "react";
import { Copy, FileDown, FolderOpen, Ruler } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Row, SectionTitle, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { NumberField } from "@/app/number-field";
import { resizeModel, versionsOf } from "../../../js/core/resize-model.js";
import { api, disk } from "../../../js/api.js";
import { makeUnique } from "./Unique";
import type { OpenModel } from "./state";

const size = (n: number) => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export function About({ m }: { m: OpenModel }) {
  const M = m.asset.model, tris = m.asset.draws.reduce((n: number, d: any) => n + d.shape.count / 3, 0), S = m.view.size || [0, 0, 0], [factor, setFactor] = React.useState(2), [busy, setBusy] = React.useState(false), others = useJob(() => versionsOf(ed.game, m.name), [m.name]).value || [], round = (v: number) => (v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString("en"));
  const scale = async () => { if (!needMod() || !(factor > 0) || factor === 1) return; setBusy(true); try { const names = await resizeModel(ed.game, m.name, factor); setTimeout(() => { m.view.touched = false; m.view.frame(false); }, 500); toast.success(`${factor} times as big`, { description: names.length > 1 ? `Also changed: ${names.slice(1).join(", ")}` : undefined }); } catch (e) { ed.fail("The size could not be changed", e); } setBusy(false); };
  const saveOne = async (f: any) => { const name = f.path.split("/").pop(), p = await api.saveFile(name, [{ name: "File", extensions: [name.split(".").pop()] }], "Save the file"); if (p) { await disk.write(p, f.data); toast.success("File saved"); } };
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      <div><SectionTitle>Size</SectionTitle>
        <Row label="Width, height, depth" text="In the units of the game. Mario is about 160 tall."><span className="text-xs tabular-nums">{S.map(round).join(" × ")}</span></Row>
        <Row label="Make it bigger" text="2 is twice as big, 0.5 is half. The collision, the animations and the far-away versions follow. It changes this object everywhere; to change one copy, use Scale in the galaxy."><div className="flex gap-1.5"><NumberField value={factor} min={0.01} max={100} step={0.1} onValue={setFactor} aria-label="Times" /><Button size="sm" variant="outline" className="h-8" data-resize disabled={busy} onClick={() => void scale()}><Ruler />Apply</Button></div></Row>
      </div>
      <div><SectionTitle>Made of</SectionTitle>
        <Row label="Triangles"><span className="text-xs tabular-nums">{Math.round(tris).toLocaleString("en")}</span></Row><Row label="Parts and materials"><span className="text-xs tabular-nums">{m.asset.draws.length} and {M.materials.length}</span></Row><Row label="Joints"><span className="text-xs tabular-nums">{M.joints.length}</span></Row><Row label="Collision"><span className="text-xs tabular-nums">{m.asset.kcl ? `${m.asset.kcl.count.toLocaleString("en")} triangles` : "none"}</span></Row>
      </div>
      {others.length > 0 && <div><SectionTitle>Belongs with</SectionTitle><div className="flex flex-col gap-1">{others.map(([n, text]: any) => <button key={n} type="button" onClick={() => ed.openModel(n)} className="flex cursor-pointer items-baseline gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent"><span className="min-w-0 flex-1 truncate">{n}</span><span className="text-[11px] text-muted-foreground">{text}</span></button>)}</div></div>}
      <div><SectionTitle>A new object from it</SectionTitle><p className="m-0 mb-2 text-[11px] leading-relaxed text-muted-foreground">Makes a copy with another name, that can be changed without touching this one.</p><Button size="sm" variant="outline" data-duplicate onClick={() => void makeUnique(m.name, ed.modelFrom)}><Copy />Copy as a new object…</Button></div>
      <div><SectionTitle action={<Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => ed.openFiles(`ObjectData/${m.name}.arc`)}><FolderOpen />Open in Files</Button>}>Files inside</SectionTitle><div className="flex flex-col">{m.doc.files.map((f: any) => <div key={f.path} className="flex h-7 items-center gap-2 text-xs"><span className="min-w-0 flex-1 truncate" title={f.path}>{f.path}</span><span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{size(f.data.length)}</span><Button size="icon" variant="ghost" className="size-6" aria-label={`Save ${f.path}`} title="Save this file" onClick={() => void saveOne(f)}><FileDown /></Button></div>)}</div></div>
    </div>
  );
}
