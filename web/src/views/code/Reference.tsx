// Everything a script can use, with category filters and click-to-insert into the active Lua editor.
import * as React from "react";
import { ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { EVENTS, GLOBALS, LIBS, MOD_EVENTS, OPTIONS, VECTOR, gameFunction, signature, takes } from "../../../js/lua/api.js";
import { eventTakes, gameEntries, LIB_DOC } from "../../../js/lua/complete.js";

interface Entry { sign: string; doc: string; words: string; insert: string; back: number }
interface Group { id: string; cat: string; title: string; text: string; list: Entry[] }

const WORDS: Record<string, string> = { self: "This object", player: "The player", game: "The level", switches: "Switches of the level", objects: "Other objects", world: "Ground, gravity and areas", camera: "Camera", cutscene: "Cutscenes", screen: "Fades and texts", music: "Music", sound: "Sounds", remote: "Wii Remote", math: "Numbers", string: "Texts", table: "Lists and tables", coroutine: "Functions that stop halfway", utf8: "Letters of every language", os: "Time", kamek: "Kamek: changing the game's code", cpp: "Classes and functions of the game" };
const CAT_OF: Record<string, string> = { self: "object", player: "player", game: "world", switches: "world", objects: "world", world: "world", camera: "fx", cutscene: "fx", screen: "fx", music: "audio", sound: "audio", remote: "input", math: "lua", string: "lua", table: "lua", coroutine: "lua", utf8: "lua", os: "lua", kamek: "game", cpp: "game" };
const CATS: [string, string][] = [
  ["all", "All"],
  ["events", "Events"],
  ["object", "Object"],
  ["player", "Player"],
  ["world", "World"],
  ["fx", "Camera & FX"],
  ["audio", "Audio"],
  ["input", "Remote"],
  ["lua", "Lua"],
  ["game", "MR & Kamek"],
];

const make = (lib: string, name: string, x: any): Entry => { const sign = signature(lib, name, x), p = x.t ? [] : takes(x.a), words = p.filter((q: any) => q.words).map((q: any) => `${q.name}: ${q.words.join(", ")}`).join(" · "), head = sign.replace(/\(.*$/, ""); return { sign, doc: x.doc || "", words, insert: x.t ? head.replace(/^place:/, "") : `${head.replace(/^place:/, ":")}()`, back: p.length ? 1 : 0 }; };
const events = (list: Record<string, string>): Entry[] => Object.entries(list).map(([n, doc]) => { const f = `function ${n}(${eventTakes(n)})`; return { sign: f, doc, words: "", insert: `${f}\n  \nend\n`, back: 5 }; });

const GROUPS: Group[] = [
  { id: "events", cat: "events", title: "When something happens", text: "Functions the game calls. Write the ones you need.", list: events(EVENTS) },
  { id: "options", cat: "object", title: "Options of the object", text: "They go inside object { … } at the top.", list: Object.entries(OPTIONS).map(([n, [, , doc]]: any) => ({ sign: n, doc, words: "", insert: n, back: 0 })) },
  { id: "mod-events", cat: "events", title: "In a script of the whole mod", text: "A script that begins with mod {} is in no object: it is there from when the game starts, with these moments of its own.", list: events(MOD_EVENTS) },
  { id: "globals", cat: "lua", title: "Everywhere", text: "Global helpers available in every script.", list: Object.entries(GLOBALS).map(([n, x]) => make("", n, x)) },
  { id: "kept", cat: "world", title: "Kept by the scripts", text: "Tables to put things in, with a name of your choice.", list: ["args", "shared", "kept"].map((n) => ({ sign: `${n}.name`, doc: (LIB_DOC as any)[n], words: "", insert: `${n}.`, back: 0 })) },
  ...Object.entries(LIBS).filter(([, list]) => Object.keys(list).length).map(([lib, list]) => ({ id: lib, cat: CAT_OF[lib] || "lua", title: WORDS[lib] || lib, text: (LIB_DOC as any)[lib] || "", list: Object.entries(list as any).map(([n, x]) => make(lib, n, x)) })),
  { id: "vector", cat: "lua", title: "Places and directions", text: "What vec(x, y, z), self.position and the others can do.", list: Object.entries(VECTOR).map(([n, x]) => make("vector", n, x)) },
];

/** The functions of the game itself: found by a part of their name. */
const ofGame = (words: string[]) => (gameEntries() as any[]).filter((e) => words.every((w) => e.name.toLowerCase().includes(w))), SHOWN = 80;
const game = (e: any): Entry => make("MR", e.name, gameFunction(e.name)!.x);

export function Reference({ onInsert }: { onInsert: (text: string, back: number) => void }) {
  const [q, setQ] = React.useState(""), [cat, setCat] = React.useState("all"), [closed, setClosed] = React.useState<Set<string>>(() => new Set(["math", "string", "table", "coroutine", "utf8", "os", "kamek", "cpp", "mr"]));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found: Group[] = GROUPS
    .filter((g) => cat === "all" || g.cat === cat)
    .map((g) => ({ ...g, list: words.length ? g.list.filter((e) => words.every((w) => `${e.sign} ${e.doc} ${e.words} ${g.title}`.toLowerCase().includes(w))) : g.list }))
    .filter((g) => g.list.length);
  const named = React.useMemo(() => ofGame(words.map((w) => w.replace(/^mr\./, "")).filter(Boolean)), [q]);
  if (named.length && (cat === "all" || cat === "game")) {
    found.push({ id: "mr", cat: "game", title: `Functions of the game (${named.length})`, text: named.length > SHOWN ? `${LIB_DOC.MR} These are the first ${SHOWN}: write a part of a name above to find the others.` : LIB_DOC.MR, list: named.slice(0, SHOWN).map(game) });
  }
  const toggle = (id: string) => setClosed((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const forceOpen = words.length > 0 || cat !== "all";
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-1.5 border-b p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find (e.g. jump, coins, wait)" className="h-7 pl-8 text-xs" aria-label="Find in the script reference" />
        </div>
        <SelectBox value={cat} onChange={(e) => setCat(e.target.value)} className="h-7 text-xs" aria-label="Reference category">
          {CATS.map(([id, label]) => <option key={id} value={id}>{id === "all" ? "All categories" : label}</option>)}
        </SelectBox>
        <div className="text-[10.5px] text-muted-foreground">Click any item to insert it at the cursor.</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4 text-xs">
        {found.map((g) => {
          const open = forceOpen || !closed.has(g.id);
          return (
            <section key={g.id} className="mt-2.5 first:mt-2">
              <button type="button" onClick={() => !forceOpen && toggle(g.id)} className="flex w-full cursor-pointer items-center gap-1.5 rounded px-1 py-1 text-left hover:bg-accent/60">
                {open ? <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold">{g.title}</span>
                <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">{g.list.length}</span>
              </button>
              {open && (
                <div className="mt-0.5 pl-1">
                  {g.text && <p className="m-0 mb-1.5 px-1 text-[11px] leading-relaxed text-muted-foreground">{g.text}</p>}
                  {g.list.map((e) => (
                    <button key={e.sign} type="button" data-ref={e.sign} onMouseDown={(x) => x.preventDefault()} onClick={() => onInsert(e.insert, e.back)} className="group block w-full cursor-pointer rounded px-1.5 py-1.5 text-left hover:bg-accent">
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 break-words font-mono text-[11.5px] text-sky-200">{e.sign}</span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"><Plus className="size-3" />Insert</span>
                      </span>
                      <span className="mt-0.5 block leading-snug text-muted-foreground">{e.doc}{e.words && <span className="block text-[10.5px] text-foreground/70">{e.words}</span>}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {!found.length && <p className="py-6 text-center text-muted-foreground">Nothing with these words.</p>}
      </div>
    </div>
  );
}
