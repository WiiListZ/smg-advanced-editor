// Code for Galaxy 2: the mod's own scripts, interactive Lua course, Syati modules, and the build that puts them in the game.
import * as React from "react";
import { BookOpen, FileCode2, GraduationCap, Hammer, Package } from "lucide-react";
import { WikiButton } from "@/app/wiki";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { Build } from "./code/Build";
import { codeState } from "./code/make-code";
import { useOutsideChanges } from "./code/ide";
import { Learn } from "./code/Learn";
import { Modules } from "./code/Modules";
import { Scripts } from "./code/Scripts";

export function SyatiView() {
  useEditor();
  const tab = ed.codeTab, go = (t: any) => { ed.game?.scripts?.flush(); ed.codeTab = t; ed.notify(); };
  const smg2 = ed.game?.id === "smg2" && !!ed.game.scripts, state = smg2 ? codeState() : "none";
  const scriptCount = smg2 ? ed.game.scripts.list.length : 0;
  const needsBuild = state === "missing" || state === "old";
  useActivityNote(tab === "scripts" ? "Writing a script" : tab === "learn" ? "Reading scripting guides" : tab === "modules" ? "Looking after code modules" : "Building the code");
  useOutsideChanges();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b px-2.5">
        <Tabs value={tab} onValueChange={go}>
          <TabsList>
            <TabsTrigger value="scripts">
              <FileCode2 className="mr-1.5 size-3.5 text-sky-300" />Scripts
              {scriptCount > 0 && <span className="ml-1.5 text-[11px] tabular-nums text-muted-foreground">{scriptCount}</span>}
            </TabsTrigger>
            <TabsTrigger value="learn"><GraduationCap className="mr-1.5 size-3.5 text-violet-300" />Learn</TabsTrigger>
            <TabsTrigger value="modules"><Package className="mr-1.5 size-3.5 text-amber-300" />Modules</TabsTrigger>
            <TabsTrigger value="build">
              <Hammer className="mr-1.5 size-3.5 text-emerald-300" />Build
              {needsBuild && <span className="ml-1.5 size-1.5 rounded-full bg-amber-300" title="Code needs building" />}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {tab === "scripts" ? "Write custom objects, global rules, and modules in Lua, then test them live."
            : tab === "learn" ? "Detailed guides to SMG2's Lua scripting system with a live sandbox. Nothing here changes your mod."
            : tab === "modules" ? "C++ Syati modules for Galaxy 2, yours or installed from the library."
            : "Turns Lua scripts and C++ modules into the code binary loaded by the game."}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <WikiButton page={tab === "modules" ? "modules" : tab === "build" ? "build" : "scripts"} label="Documentation (Wiki)" className="h-7 text-xs text-muted-foreground hover:text-foreground [&_svg]:size-3.5" />
          {tab !== "learn" && <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={() => void dialogs.open("help", { tab: "tutorials", tutorial: "script" })}><BookOpen className="size-3.5" />Guides</Button>}
          {tab !== "build" && needsBuild && <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={() => go("build")}><Hammer className="size-3.5 text-amber-300" />{state === "missing" ? "Not built yet" : "Changes not built"}</Button>}
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="absolute inset-0">{tab === "scripts" ? <Scripts onBuild={() => go("build")} /> : tab === "learn" ? <Learn /> : tab === "modules" ? <Modules /> : <Build />}</div>
      </div>
    </div>
  );
}
