// Help center: how to start, a tutorial for every kind of work, what the parts of a galaxy are, the
// collision types and the shortcuts. Also the About window.
import * as React from "react";
import { BrickWall, Code, GraduationCap, Keyboard, Package, Puzzle, Rocket } from "lucide-react";
import { WIKI_URL, WikiButton } from "@/app/wiki";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { ed } from "@/app/editor";
import { KIND_ICON } from "@/app/common";
import { APP_VERSION, REPO_URL, UpdateControls } from "@/app/updates";
import { DISCORD_URL, DiscordIcon, openDiscord } from "@/app/discord-server";
import { openLessons } from "@/views/code/Learn";
import { Marked, Tutorials } from "@/views/help/Tutorials";
import { api } from "../../js/api.js";
import { colorOf } from "../../js/data/colors.js";
import { KIND_HELP } from "../../js/data/help.js";
import { filterShortcuts } from "../../js/data/shortcuts.js";
import { SURFACES } from "../../js/editor/collision-colors.js";
import { codesIn } from "../../js/formats/pa.js";

function Shortcuts() {
  const [query, setQuery] = React.useState(""), groups = filterShortcuts(query, ed.gameId);
  return (
    <div className="flex flex-col gap-4">
      <Input type="search" placeholder="Search a key or an action…" aria-label="Search the shortcuts" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 shrink-0" autoFocus />
      {!groups.length && <p className="m-0 text-muted-foreground">No shortcut matches “{query}”.</p>}
      {groups.map((g: any) => <section key={g.title} className="flex flex-col gap-1.5" data-shortcut-group={g.title}>
        <h3 className="m-0 text-[13px] font-semibold">{g.title}</h3>
        {g.note && <p className="m-0 text-xs text-muted-foreground">{g.note}</p>}
        <div className="flex flex-col divide-y rounded-lg border">{g.items.map((x: any, k: number) => <div key={k} className="grid grid-cols-[minmax(0,250px)_1fr] items-center gap-4 px-3 py-1.5">
          <span className="flex flex-wrap items-center gap-1">{x.keys.split(" / ").map((key: string, n: number) => <React.Fragment key={n}>{n > 0 && <span className="text-[11px] text-muted-foreground">or</span>}<Kbd className="h-6 px-1.5 text-[11px] text-foreground">{key}</Kbd></React.Fragment>)}</span>
          <span className="text-muted-foreground">{x.action}</span>
        </div>)}</div>
      </section>)}
    </div>
  );
}
const START: [string, string][] = [
  ["Choose the game", "On **Home** choose the folder of the game. One is enough: the editor sees by itself whether it is Galaxy 1 or 2."],
  ["Open a galaxy", "It opens in a window of its own, with its real models, areas, gravity and paths. Look around with the right button held, and fly with `W` `A` `S` `D`."],
  ["Select", "Click something in the 3D view or in the list. The Inspector shows everything about it and explains each value."],
  ["Move, rotate, scale", "Drag things with the pointer, use the arrows with `W` `E` `R`, or type the numbers."],
  ["Add", "**Add** › **Object…** opens the list of objects with 3D previews. The same menu has gravity, areas, cameras and paths."],
  ["Check", "**Check** lists what can break the galaxy, and corrects many problems with one click."],
  ["Save and play", "`Ctrl+S` saves into the game, without asking anything. The originals are kept, and **Your changes** can put them back. `F5` starts the game in Dolphin."],
];
const TABS: [string, any, string][] = [["start", Rocket, "Getting started"], ["tutorials", GraduationCap, "Tutorials"], ["parts", Puzzle, "Parts of a galaxy"], ["collision", BrickWall, "Collision types"], ["shortcuts", Keyboard, "Keyboard and mouse"]];

export function HelpDialog({ tab = "start", tutorial, close }: { tab?: string; tutorial?: string; close: (v?: any) => void }) {
  const [now, setNow] = React.useState(tab), room = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { room.current?.scrollTo(0, 0); }, [now]);
  return <>
    <DialogHeader><DialogTitle>Help center</DialogTitle></DialogHeader>
    <Tabs value={now} onValueChange={setNow} orientation="vertical" className="grid min-h-0 flex-1 grid-cols-[180px_1fr] gap-5">
      <TabsList className="h-auto flex-col items-stretch justify-start gap-1 bg-transparent p-0">{TABS.map(([id, Icon, label]) => <TabsTrigger key={id} value={id} className="flex-none justify-start px-3 py-2 data-[state=active]:bg-accent data-[state=active]:shadow-none"><Icon />{label}</TabsTrigger>)}</TabsList>
      <div ref={room} className={`min-h-0 text-[13px] leading-relaxed ${now === "tutorials" ? "overflow-hidden" : "overflow-y-auto pr-2"}`}>
        <TabsContent value="start" className="mt-0 flex flex-col gap-4">
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5">{START.map(([a, b]) => <li key={a}><b>{a}.</b> <span className="text-muted-foreground"><Marked text={b} /></span></li>)}</ol>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setNow("tutorials")}><GraduationCap />Tutorials</Button>
            {ed.gameId !== "smg1" && <Button size="sm" variant="outline" onClick={() => { close(); openLessons(); }}><Code />Learn scripting</Button>}
            <WikiButton />
            <Button size="sm" variant="ghost" onClick={openDiscord}><DiscordIcon />Ask on Discord</Button>
          </div>
        </TabsContent>
        <TabsContent value="tutorials" className="mt-0 h-full"><Tutorials initial={tutorial} close={() => close()} /></TabsContent>
        <TabsContent value="parts" className="mt-0 flex flex-col divide-y rounded-lg border">{Object.entries(KIND_HELP).map(([k, [title, text, tips]]: any) => { const Icon = KIND_ICON[k] || Package; return (
          <div key={k} className="flex gap-3 p-3"><Icon className="mt-0.5 size-4 shrink-0" style={{ color: colorOf(k, {}) }} /><div className="min-w-0"><b>{title}</b><p className="m-0 text-muted-foreground">{text}</p>{tips.length > 0 && <ul className="m-0 mt-1.5 list-disc pl-4 text-xs text-muted-foreground">{tips.map((t: string, i: number) => <li key={i}>{t}</li>)}</ul>}</div></div>); })}</TabsContent>
        <TabsContent value="collision" className="mt-0 flex flex-col gap-3">
          <p className="m-0 text-muted-foreground">Every triangle that can be touched has a type. The colours are those of the 3D view.</p>
          {([["Floor_code", "Ground"], ["Wall_code", "Walls"]] as const).map(([part, head]) => <section key={part} className="flex flex-col gap-1.5"><h3 className="m-0 text-[13px] font-semibold">{head}</h3><div className="flex flex-col divide-y rounded-lg border">{codesIn(SURFACES, ed.gameId || "smg2").filter((s: any) => s.part === part).map((s: any) => (
            <div key={s.key} className="flex items-start gap-3 px-3 py-2" data-surface={s.key}><span className="mt-0.5 size-4 shrink-0 rounded-sm border border-black/30" style={{ background: s.color }} /><div className="min-w-0"><b>{s.title}</b><div className="text-xs text-muted-foreground">{s.text}</div></div></div>))}</div></section>)}
        </TabsContent>
        <TabsContent value="shortcuts" className="mt-0"><Shortcuts /></TabsContent>
      </div>
    </Tabs>
  </>;
}

const SOURCES: [string, string, string][] = [
  ["Petari", "https://github.com/SMGCommunity/Petari", "how the first game works inside"],
  ["Galaxy database", "https://github.com/SMGCommunity/galaxydatabase", "names and descriptions of the objects, when downloaded"],
  ["Syati", "https://github.com/SMGCommunity/Syati", "code for Super Mario Galaxy 2"],
];
export function AboutDialog(_: any) {
  const link = (label: string, url: string) => <button type="button" className="cursor-pointer text-primary underline-offset-4 hover:underline" title={url.replace("https://", "")} onClick={() => void api.openUrl(url)}>{label}</button>;
  return <>
    <DialogHeader><div className="flex items-center gap-3"><img src="icon.png" className="size-10 select-none" alt="" draggable={false} /><div><DialogTitle>SMG Advanced Editor {ed.info.version || APP_VERSION}</DialogTitle><DialogDescription className="mt-1">Level and mod editor for Super Mario Galaxy 1 and 2.</DialogDescription></div></div></DialogHeader>
    <UpdateControls />
    <div className="flex flex-col gap-1.5 text-[13px]"><b>Thanks to the work of the community</b><ul className="m-0 list-disc pl-5 text-muted-foreground">{SOURCES.map(([n, u, t]) => <li key={n}>{link(n, u)}: {t}</li>)}</ul></div>
    <p className="m-0 text-[13px]">Help, questions and news: {link("the editor's Discord server", DISCORD_URL)}. Guide: {link("the Wiki", WIKI_URL)}. Source code: {link("GitHub", REPO_URL)}</p>
    <p className="m-0 text-[13px] text-muted-foreground">Built with Bun, React, shadcn/ui, Three.js and WebView2. Not affiliated with Nintendo.</p>
  </>;
}
