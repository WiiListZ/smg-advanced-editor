// Writes the pages of the GitHub wiki: the tutorials, the guides to Lua and the reference are those of the editor
// (web/js/data/tutorials, web/js/lua), the others are in docs/wiki. Run it again after changing any of them:
//   bun run scripts/build-wiki.ts <folder of a copy of the wiki's repository>
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isKey, markup, TUTORIALS } from "../web/js/data/tutorials.js";
import * as api from "../web/js/lua/api.js";
import { eventTakes, LIB_DOC } from "../web/js/lua/complete.js";
import { isCode, LESSONS } from "../web/js/lua/lessons.js";
import { SAMPLES } from "../web/js/lua/samples.js";

const root = join(import.meta.dir, ".."), out = process.argv[2]; if (!out) { console.error("bun run scripts/build-wiki.ts <folder>"); process.exit(1); }
const REPO = "https://github.com/WiiListZ/smg-advanced-editor", pages = new Map<string, string>();
/** The name of a page: also its address and its title. */
const nameOf = (title: string) => title.replace(/C\+\+/g, 'Cpp').replace(/\(([^)]*)\)/g, " $1 ").replace(/[^\p{L}\p{N}' .-]/gu, " ").replace(/['.]/g, "").trim().replace(/\s+/g, "-");
const page = (title: string, text: string) => { const n = nameOf(title); if (pages.has(n)) throw new Error(`Two pages are called ${n}`); pages.set(n, `${text.trim()}\n`); return n; };
const link = (title: string, text = title) => `[${text}](${nameOf(title)})`;

// ---- Text -------------------------------------------------------------------------------------------------
const plain = (s: string) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** A text of the editor: `…` is a key or code, **…** something on the screen. */
const text = (s: string) => markup(s).map((m: any) => (m.kind === "label" ? `**${plain(m.text)}**` : m.kind === "key" ? (isKey(m.text) ? m.text.split("+").map((k: string) => `<kbd>${plain(k || "+")}</kbd>`).join("+") : `\`${m.text}\``) : plain(m.text))).join("");
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>"), code = (c: string, lang = "lua") => `\`\`\`${lang}\n${c.trim()}\n\`\`\``;
const table = (head: string[], rows: string[][]) => [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
const numbered = (list: string[][]) => list.map(([what, why, extra], i) => `${i + 1}. ${what}${why ? `\n\n   ${why}` : ""}${extra ? `\n\n${extra.split("\n").map((l) => (l ? `   ${l}` : l)).join("\n")}` : ""}`).join("\n");
const bullets = (list: string[]) => list.map((t) => `- ${t}`).join("\n");

// ---- Tutorials ---------------------------------------------------------------------------------------------
// What is told differently in the two games is told twice; what is only in one of them says so.
const forGame = (s: string, n: string) => (/^@([12]) /.exec(s)?.[1] ?? n) !== n ? "" : s.replace(/^@[12] /, "").replace(/\{([12])\|([^{}]*)\}/g, (_, g, t) => (g === n ? t : "")).trim();
const told = (s: string) => { const one = forGame(s, "1"), two = forGame(s, "2"); return one === two ? text(one) : [two && `*Galaxy 2:* ${text(two)}`, one && `*Galaxy 1:* ${text(one)}`].filter(Boolean).join("<br>"); };
/** In lists there is room for one: that of the game the tutorial is for. */
const only = (s: string, game = "smg2") => forGame(s, game === "smg1" ? "1" : "2");
const titleOf = (id: string) => TUTORIALS.find((t: any) => t.id === id)!.title;
/** Pictures of docs/images (see tests/ui.smoke.ts --shots) at the top of a page. */
const PICTURES: Record<string, [string, string]> = {
  first: ["editor", "A galaxy open in the editor"], around: ["editor", "The list, the 3D view and the Inspector"], changes: ["mod", "Everything that was changed"], mistakes: ["check", "The list of mistakes, beside the 3D view"], galaxy: ["new-galaxy", "What a new galaxy begins with"],
  objects: ["catalogue", "The catalogue of objects"], byname: ["catalogue", "The catalogue, with By name… at the bottom"], paths: ["selected", "The path of an object in the Inspector"], stars: ["stars", "The stars of a galaxy"], travel: ["flight", "Flying the path of a Launch Star"], ghosts: ["ghost-run", "Watching the run of Ghost Luigi"], lights: ["lights", "The lights of a galaxy"],
  collision: ["collision-paint", "The surfaces to paint with"], solid: ["collision", "The collision of one object"], "model-collision": ["collision-editor", "The collision editor of a model"], cameras: ["camera-playing", "A camera of the game, moved in its own picture"], intro: ["cameras", "The intro of a star on its timeline"], textures: ["textures", "Painting on a model and on its picture"], models: ["import-moves", "A model with an animation becomes an object"], animations: ["models", "A model with its animation"],
  dialogue: ["text", "A text, its balloon and the talk it belongs to"], conversation: ["text", "The cards of a talk"], cutscenes: ["cutscene-new", "A scene directed in the picture"], movies: ["movies", "A movie on the timeline"], names: ["galaxy", "The settings of a galaxy"], "galaxy-picture": ["picture-photo", "A photo for the picture of a galaxy"],
  music: ["audio", "A track, with what repeats"], arpeggios: ["arpeggio", "The notes of the Launch Star"], "object-sounds": ["object-sounds", "Sounds on the timeline of an animation"], script: ["syati", "The guides, with a sandbox beside them"], worldmap: ["worldmap", "The map of a world"], gle: ["gle", "The map of a new game"], "gle-hub": ["gle", "The hub and the galaxies it leads to"],
  screens: ["screens", "The counter of star bits and how it moves"], tables: ["tables", "A table of the game"], files: ["files", "Every archive, file by file"], export: ["export", "Exporting a mod"], separate: ["mods", "The list of mods"], othermods: ["mods", "The list of mods, with Import…"],
};
const pictured = new Set<string>(), pictureOf = (id: string) => { const p = PICTURES[id]; if (!p) return ""; if (!existsSync(join(root, "docs/images", `${p[0]}.png`))) throw new Error(`There is no picture ${p[0]}`); pictured.add(id); return `![${p[1]}](https://raw.githubusercontent.com/WiiListZ/smg-advanced-editor/main/docs/images/${p[0]}.png)`; };
function tutorialPage(t: any) {
  const parts = t.parts.map((p: any) => { const steps: string[][] = []; for (const s of p.steps) { if (s?.code) { if (steps.length) steps.at(-1)![2] = code(s.code, s.lang || "lua"); } else steps.push(Array.isArray(s) ? s.map(told) : [told(s)]); } return `${t.parts.length > 1 || p.title ? `## ${told(p.title || "Steps")}\n\n` : ""}${p.text ? `${told(p.text)}\n\n` : ""}${numbered(steps)}`; });
  return page(t.title, [`**${plain(only(t.summary, t.game))}**${t.game ? ` *Super Mario Galaxy${t.game === "smg2" ? " 2" : ""} only.*` : ""}`, pictureOf(t.id), ...parts, t.tips?.length ? `## Good to know\n\n${bullets(t.tips.map(told))}` : "", t.problems?.length ? `## When it does not work\n\n${t.problems.map(([a, b]: string[]) => `**${told(a).replace(/\*\*/g, "").replace(/<br>/g, " / ")}**\n\n${told(b)}`).join("\n\n")}` : "", t.next?.length ? `## Next\n\n${bullets(t.next.map((id: string) => link(titleOf(id))))}` : "", `<sub>Also in the editor, one step at a time beside your work: **Help › Tutorials**.</sub>`].filter(Boolean).join("\n\n"));
}
for (const t of TUTORIALS as any[]) tutorialPage(t);
for (const id of Object.keys(PICTURES)) if (!pictured.has(id)) throw new Error(`A picture for the tutorial ${id}, which does not exist`);

// ---- Guides to Lua -------------------------------------------------------------------------------------------
const lessonName = (l: any) => `Lua ${l.title.charAt(0).toLowerCase() === l.title.charAt(0) ? l.title : l.title}`;
const lessons = LESSONS as any[];
lessons.forEach((l, i) => {
  const body = l.text.map((p: any) => typeof p === "string" ? text(p) : p.heading ? `## ${text(p.heading)}` : p.steps ? numbered(p.steps.map((s: string[]) => s.map(text))) : p.code ? `${p.caption ? `*${text(p.caption).replace(/\*/g, "")}*\n\n` : ""}${code(p.code)}` : p.list ? table(p.list.every(([a]: string[]) => isCode(a)) ? ["Code", "What it does"] : ["", ""], p.list.map(([a, b]: string[]) => [isCode(a) ? `\`${a}\`` : `**${plain(a)}**`, text(b)])) : p.warn ? `> [!WARNING]\n> ${text(p.warn)}` : p.tips ? `## Good to know\n\n${bullets(p.tips.map(text))}` : "");
  const around = [i ? `← ${link(lessonName(lessons[i - 1]), lessons[i - 1].title)}` : "", link("Lua scripting", "All guides"), i < lessons.length - 1 ? `${link(lessonName(lessons[i + 1]), lessons[i + 1].title)} →` : ""].filter(Boolean).join(" · ");
  page(lessonName(l), [`**${plain(l.summary)}**`, `*Guide ${i + 1} of ${lessons.length}. In the editor it is under **Code › Learn**, beside a sandbox that runs its examples.*`, ...body, "---", around].join("\n\n"));
});

// ---- Reference -------------------------------------------------------------------------------------------------
const A = api as any, KINDS: Record<string, string> = { num: "number", str: "text", bool: "true or false", vec: "place or direction", spot: "place or object", func: "function", any: "anything", obj: "object", tab: "table", thread: "task", code: "name or address", "...": "any number of values" };
const kind = (t: string) => t.split(",").map((x) => { const may = x.endsWith("?"); return `${KINDS[x.replace("?", "")] || x.replace("?", "")}${may ? " or nil" : ""}`; }).join(", ");
/** One function or value: how to write it, what it does, what it takes and gives back. */
function entry(lib: string, name: string, x: any) {
  const list = x.t ? [] : A.takes(x.a).filter((p: any) => !p.rest), facts: string[] = [];
  if (x.t) facts.push(`${KINDS[x.t] || x.t}${x.put ? ", can be changed" : ""}`); else {
    for (const p of list) facts.push(`\`${p.name}\`: ${p.words ? p.words.map((w: string) => `\`"${w}"\``).join(", ") : kind(p.type)}${p.def !== undefined ? (p.def === "" ? " (can be left out)" : ` (usually ${p.words || p.type === "str" ? `\`"${p.def}"\`` : `\`${p.def}\``})`) : ""}`);
    if (x.r) facts.push(`gives back: ${kind(x.r)}`); if (x.wait) facts.push("waits until it is done");
  }
  return `### \`${A.signature(lib, name, x)}\`\n\n${plain(x.doc || "")}${facts.length ? `\n\n${bullets(facts)}` : ""}`;
}
const whole = (lib: string, names = Object.keys(A.LIBS[lib])) => names.map((n) => entry(lib, n, A.LIBS[lib][n])).join("\n\n");
const about = (lib: string) => (LIB_DOC as any)?.[lib] ? `${plain((LIB_DOC as any)[lib])}\n\n` : "";
const sections = (libs: [string, string][]) => libs.map(([lib, title]) => `## ${title}\n\n${about(lib)}${whole(lib)}`).join("\n\n");
const REFERENCE: [string, string][] = [];
const reference = (title: string, summary: string, body: string) => { REFERENCE.push([title, summary]); page(title, `**${summary}**\n\n${body}\n\n---\n\n${link("Lua reference", "The whole reference")} · ${link("Lua scripting", "Guides")}`); };
const events = (o: any) => table(["Event", "When"], Object.entries(o).map(([n, d]) => [`\`${n}(${eventTakes?.(n) ?? ""})\``, plain(d as string)]));

reference("Lua reference: objects and events", "What an object is made of, and when its functions are called.", `## object { … }\n\nAt the top of a script. Everything can be left out.\n\n${table(["Option", "Value", "What it does"], Object.entries(A.OPTIONS).map(([n, o]: any) => [`\`${n}\``, o[0] === "args" ? "names and numbers" : `${KINDS[o[0]] || o[0]}${o[1] !== "" && o[1] !== undefined && o[1] !== null ? `, usually \`${o[1]}\`` : ""}`, plain(o[2] || "")]))}\n\n${code('object {\n  model = "KoopaJrLv2Lift",\n  solid = true,\n  touch = 200,\n  args = { speed = 10, back = false },\n}')}\n\n## Events of an object\n\n${events(A.EVENTS)}\n\n## What onHit says\n\n${table(["`how`", "The game's own message"], Object.entries(A.HITS).map(([a, b]) => [`\`"${a}"\``, `\`MR::${b}\``]))}\n\n## Events of a script with mod {}\n\n${events(A.MOD_EVENTS)}\n\n## Tables that are always there\n\n${table(["Table", "How long it lasts"], [["`args`", "The options of `object { args = … }` as they are set on this copy, read with `args.name`."], ["`shared`", "Values of all scripts of the level. Gone when it ends."], ["`kept`", "Values of all scripts, in every level, until the console is turned off."]])}`);
reference("Lua reference: self", "The object the script belongs to: 68 things it knows and can do.".replace("68", String(Object.keys(A.LIBS.self).length)), whole("self"));
reference("Lua reference: player and game", "Mario or Luigi, the level, and its switches.", sections([["player", "player"], ["game", "game"], ["switches", "switches"]]));
reference("Lua reference: objects and world", "Find and make other objects, and ask the level about ground, walls and gravity.", sections([["objects", "objects"], ["world", "world"]]));
reference("Lua reference: camera, cutscenes and screen", "What the player sees.", sections([["camera", "camera"], ["cutscene", "cutscene"], ["screen", "screen"]]));
reference("Lua reference: sound, music and remote", "What the player hears, and the Wii Remote.", sections([["sound", "sound"], ["music", "music"], ["remote", "remote"]]));
reference("Lua reference: waiting, places and basics", "Functions that are always there, and what a vec can do.", `## Everywhere\n\n${Object.entries(A.GLOBALS).map(([n, x]) => entry("", n, x)).join("\n\n")}\n\n## vec\n\nA place, a direction or three angles: \`vec(x, y, z)\`. \`v.x\`, \`v.y\` and \`v.z\` can be read and changed; \`+\`, \`-\`, \`*\` and \`/\` work with two of them or with a number, \`==\` compares.\n\n${Object.entries(A.VECTOR).map(([n, x]) => entry("vector", n, x)).join("\n\n")}`);
reference("Lua reference: math, text and tables", "The standard library of Lua, as far as it makes sense in a game.", sections([["math", "math"], ["string", "string"], ["table", "table"], ["coroutine", "coroutine"], ["utf8", "utf8"], ["os", "os"]]));
reference("Lua reference: kamek", "Change the code of the game: branches, calls, pointers and values.", `${about("kamek")}${whole("kamek")}`);
reference("Lua reference: cpp", "Classes, members and memory of the game, as in C++.", `${about("cpp")}${whole("cpp")}`);
{ // Every function of the game, by the letter it begins with.
  const names = (A.gameFunctionNames() as string[]).slice().sort((a, b) => a.localeCompare(b)), parts: [string, RegExp][] = [["A to G", /^[a-g]/i], ["H to I", /^[hi]/i], ["J to R", /^[j-r]/i], ["S", /^s/i], ["T to Z", /^[t-z]/i]];
  for (const [title, re] of parts) { const list = names.filter((n) => re.test(n)); reference(`Lua reference: MR functions ${title}`, `Functions of the game that begin with ${title}: ${list.length} of ${names.length}.`, `What they are and how to use them: ${link(lessonName(lessons.find((l) => l.id === "engine")), "The game's own functions")}. An \`object\` can be \`self\`.\n\n${table(["Function", "Takes", "Gives back"], list.map((n) => { const { x } = A.gameFunction(n); return [`\`MR.${n}\``, A.takes(x.a).map((p: any) => (p.rest ? "…" : `${p.name}: ${kind(p.type)}`)).join(", "), x.r ? kind(x.r) : ""]; }))}`); }
}

// ---- Ready scripts ---------------------------------------------------------------------------------------------
page("Lua recipes", `**Scripts to take as they are.** Press **New script** in **Code › Scripts** and choose one of the first ${SAMPLES.length}, or copy it from here into an empty script. All of them are run by the tests of the editor.\n\n${(SAMPLES as any[]).map((s) => `## ${s.title}\n\n${plain(s.text)}\n\n${code(s.code)}`).join("\n\n")}\n\n## Whole projects\n\n${bullets(lessons.filter((l) => /projects/i.test(l.chapter)).map((l) => `${link(lessonName(l), l.title)}: ${plain(l.summary)}`))}`);

// ---- Pages written by hand, and the lists that lead to all of them ----------------------------------------------
const groups = [...new Set((TUTORIALS as any[]).map((t) => t.group))], chapters = [...new Set(lessons.map((l) => l.chapter))];
const FILL: Record<string, () => string> = {
  LESSONS: () => chapters.map((c) => `### ${c}\n\n${table(["Guide", "What it is about"], lessons.filter((l) => l.chapter === c).map((l) => [link(lessonName(l), l.title), plain(l.summary)]))}`).join("\n\n"),
  REFERENCE: () => table(["Page", "What is in it"], REFERENCE.map(([t, s]) => [link(t, t.replace("Lua reference: ", "")), plain(s)])),
  TUTORIALS: () => groups.map((g) => `### ${g}\n\n${table(["Tutorial", "What you will do"], (TUTORIALS as any[]).filter((t) => t.group === g).map((t) => [link(t.title) + (t.game ? ` *(Galaxy ${t.game === "smg2" ? 2 : 1})*` : ""), plain(only(t.summary, t.game))]))}`).join("\n\n"),
  SCRIPT_TUTORIALS: () => bullets((TUTORIALS as any[]).filter((t) => t.group === "Scripts").map((t) => `${link(t.title)}: ${plain(only(t.summary, t.game))}`)),
};
for (const f of readdirSync(join(root, "docs/wiki"))) if (f.endsWith(".md")) { const s = readFileSync(join(root, "docs/wiki", f), "utf8").replace(/<!-- ([A-Z_]+) -->/g, (_, n) => FILL[n]()).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, shown) => link(t, shown || t)); pages.set(f.slice(0, -3), `${s.trim()}\n`); }
const fold = (title: string, body: string) => `<details><summary><b>${title}</b></summary>\n\n${body}\n\n</details>`;
pages.set("_Sidebar", `${[`**[Home](Home)**`, `**Lua scripting**\n\n${bullets([link("Lua scripting", "Start here"), link("How a script becomes code"), link("Lua recipes"), link("Lua reference")])}`, ...chapters.map((c) => fold(c, bullets(lessons.filter((l) => l.chapter === c).map((l) => link(lessonName(l), l.title))))), fold("Reference", bullets(REFERENCE.map(([t]) => link(t, t.replace("Lua reference: ", ""))))), `**The editor**\n\n${bullets([link("Using the editor", "Start here"), link("Questions and answers")])}`, ...groups.filter((g) => g !== "World map and new games").map((g) => fold(g === "Scripts" ? "Scripts, step by step" : g, bullets((TUTORIALS as any[]).filter((t) => t.group === g).map((t) => link(t.title))))), `**Galaxy Level Engine**\n\n${bullets([link("Galaxy Level Engine", "Start here"), ...(TUTORIALS as any[]).filter((t) => t.group === "World map and new games").map((t) => link(t.title))])}`].join("\n\n")}\n`);
pages.set("_Footer", `[Download](${REPO}/releases/latest) · [README](${REPO}#readme) · [Discord](https://discord.gg/jwwVKASW2n) · [Report a problem](${REPO}/issues)\n`);

// ---- Links lead somewhere ----------------------------------------------------------------------------------------
let bad = 0; for (const [n, s] of pages) for (const m of s.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) { const [to] = m[1].split("#"); if (to && !/^https?:/.test(to) && !pages.has(to)) { console.error(`${n}: no page ${to}`); bad++; } }
if (bad) process.exit(1);
mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) if (f.endsWith(".md") && !pages.has(f.slice(0, -3))) rmSync(join(out, f));
for (const [n, s] of pages) writeFileSync(join(out, `${n}.md`), s); console.log(`${pages.size} pages, ${Math.round([...pages.values()].reduce((n, s) => n + s.length, 0) / 1024)} KB`);
