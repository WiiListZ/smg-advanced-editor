// The screens of the game (menus, counters, title cards): their parts on the left, the screen as the game
// draws it in the middle, the values of a part on the right and the animations below.
import * as React from "react";
import { AppWindow } from "lucide-react";
import { Empty, PanelHead, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { Grip } from "@/app/grip";
import { PANE_VALUES } from "../../../js/editor/layout-edit.js";
import { typing } from "../models/paint-session";
import { pictureTarget } from "../models/Textures";
import { addOwnPicture, copyPart, Parts, removePart } from "./Parts";
import { Picture } from "./Picture";
import { EveryLanguage } from "./ScreenLanguages";
import { base, gesture, useScreen, type Screen } from "./state";
import { dropKey, Timeline, type Chosen } from "./Timeline";
import { Values } from "./Values";

/** inner: the layout or the animation in the archive to begin with; null takes the layout it has. */
export function ScreenEditor({ path, inner, title }: { path: string; inner: string | null; title: string }) {
  useEditor(); const { value: doc, error, busy } = useJob<any>(() => ed.game.archive(path), [ed.game, path]), name = base(path).replace(/\.arc$/i, ""), first = doc && (inner || doc.files.find((f: any) => /\.brlyt$/i.test(f.path))?.path || doc.files.find((f: any) => /\.brlan$/i.test(f.path))?.path); useActivityNote("Editing a screen of the game");
  return (
    <div className="flex h-full min-h-0 flex-col" data-layout-editor={name} data-ready={first ? "" : undefined}>
      <PanelHead icon={AppWindow} title={title} type={name !== title ? <span className="font-mono text-[11px]">{name}</span> : undefined}>{first && <EveryLanguage doc={doc} />}</PanelHead>
      {first ? <Inside key={path} doc={doc} inner={first} /> : error ? <Empty icon={AppWindow} title="This screen could not be opened" text={String((error as any).message || error)} /> : !busy ? <Empty icon={AppWindow} title="There is no screen in this file" /> : <p className="m-0 py-16 text-center text-xs text-muted-foreground">Reading the screen…</p>}
    </div>
  );
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
function Inside({ doc, inner }: { doc: any; inner: string }) {
  const s = useScreen(doc, inner), [chosen, choose] = React.useState<Chosen>(null), now = React.useRef<{ s: Screen; chosen: Chosen }>(null as any), nudge = React.useRef({ key: "", at: 0 }); now.current = { s, chosen };
  React.useEffect(() => { choose(null); }, [s.selected, s.now?.name]);
  React.useEffect(() => { pictureTarget.screens = (image) => void addOwnPicture(now.current.s, image); return () => { pictureTarget.screens = null; }; }, []);
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (ed.workspace !== "screens" || dialogs.stack.some((d) => !d.closing) || typing(e)) return; const { s, chosen } = now.current, k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey, arrow = ARROWS[e.key], inList = (e.target as HTMLElement)?.closest?.("[role=separator],[role=combobox],[role=menu],[role=listbox],[role=radiogroup]"); let go: (() => void) | null = null;
      if (cmd) go = k === "s" ? () => void ed.save() : k === "z" && !e.shiftKey ? () => ed.undo() : k === "y" || k === "z" ? () => ed.redo() : k === "d" ? () => copyPart(s) : null;
      else if (e.altKey || inList) return; else if (e.key === " ") go = s.now ? () => s.clock.play(!s.clock.playing) : null; else if (e.key === "Delete") go = chosen ? () => { dropKey(s, chosen); choose(null); } : s.pane?.parent ? () => void removePart(s) : null;
      else if (arrow && s.pane?.parent) go = () => { const t = performance.now(), n = nudge.current, by = e.shiftKey ? 10 : 1; if (t - n.at > 900) n.key = gesture(); n.at = t; const list = [0, 1].filter((i) => arrow[i]).map((i) => { const v = (PANE_VALUES as any[])[i]; return { v, name: s.selected!, value: s.valueNow(v, s.selected!) + arrow[i] * by }; }); s.setValues(`Move ${s.selected}`, list, n.key); };
      if (go) { e.preventDefault(); e.stopPropagation(); go(); }
    }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, []);
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex min-h-0 flex-1">
      {s.lyt && <><aside className="flex w-[240px] shrink-0 flex-col border-r"><Parts s={s} /></aside><Grip id="layout-parts" min={170} max={38} /></>}
      <div className="relative min-w-0 flex-1"><Picture s={s} /></div>
      {s.lyt && <><Grip id="layout-values" of="after" min={250} max={40} /><aside className="w-[300px] shrink-0 overflow-y-auto border-l p-3"><Values s={s} /></aside></>}
    </div>
    <Grip id="layout-time" of="after" tall min={90} max={65} />
    <div className="h-[230px] shrink-0 border-t"><Timeline s={s} chosen={chosen} choose={choose} /></div>
  </div>;
}
