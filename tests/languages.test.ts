// Adding a language to Galaxy 2: its folder, its texts in a table, and what makes the game speak it. The texts are made up here.
import { expect, test } from "bun:test";
import { buildRARC, parseRARC } from "../web/js/formats/rarc.js";
import { buildMSBT, parseText } from "../web/js/formats/text.js";
import { Game } from "../web/js/core/game.js";
import { DirectOverlay } from "../web/js/core/overlay.js";
import { buildModXml } from "../web/js/core/riivolution-mod.js";
import { addLanguage, consoleNumber, isAdded, languagePatch, languagesIn, missingLanguages, readCSV, removeLanguage, sourceLanguage, strangeWords, textsFromCSV, textsToCSV, toSpeak } from "../web/js/core/languages.js";

const header = new Uint8Array(0x20); header.set(new TextEncoder().encode("MsgStdBn")); header[0x0f] = 2;
const msbt = (words: Record<string, string>) => buildMSBT({ header, groups: 101, sections: ["LBL1", "TXT2"].map((magic) => ({ magic, bytes: new Uint8Array(0), head: new Uint8Array(8) })), messages: Object.entries(words).map(([name, text]) => ({ name, text })) });
const arc = (words: Record<string, string>, name = "SystemMessage") => buildRARC({ root: name, compressed: true, keepSync: true, folders: [], files: [{ path: `${name}.msbt`, data: msbt(words), flags: 0x11, id: 0 }] } as any);
/** A disk in memory, as blind to capitals as the one of Windows. */
function disk(files: Record<string, Uint8Array>) {
  const all = new Map(Object.entries(files).map(([path, data]) => [path.toLowerCase(), { path, data }])), get = (p: string) => all.get(p.toLowerCase());
  return {
    paths: () => [...all.values()].map((f) => f.path), read: async (p: string) => get(p)?.data || null, write: async (p: string, data: Uint8Array) => { all.set(p.toLowerCase(), { path: get(p)?.path || p, data }); }, remove: async (p: string) => { all.delete(p.toLowerCase()); },
    copy: async (from: string, to: string) => { all.set(to.toLowerCase(), { path: get(to)?.path || to, data: get(from)!.data }); }, same: async (pairs: [string, string][]) => pairs.map(([a, b]) => String(get(a)?.data) === String(get(b)?.data)),
    list: async (dir: string, deep = false) => { const out = new Map<string, any>(), at = `${dir}/`.toLowerCase(); for (const f of all.values()) if (f.path.toLowerCase().startsWith(at)) { const rest = f.path.slice(at.length), first = rest.split("/")[0]; if (deep) out.set(rest, { path: rest, dir: false, size: f.data.length, time: 1 }); else out.set(first, { path: first, dir: first !== rest, size: first === rest ? f.data.length : 0, time: 1 }); } return [...out.values()]; },
  } as any;
}
const WORDS = { Hello: "Hello, Mario!", Coins: "You need {000600030002000a} coins", Dots: "..." }, L = "C:/g/files/LocalizeData", IT = "LocalizeData/EuItalian/MessageData/SystemMessage.arc";
const start = async (more: Record<string, Uint8Array> = {}) => {
  const d = disk({ [`${L}/UsEnglish/MessageData/SystemMessage.arc`]: arc(WORDS), [`${L}/UsEnglish/LayoutData/Font.arc`]: Uint8Array.of(1, 2, 3), [`${L}/UsFrench/MessageData/SystemMessage.arc`]: arc({ ...WORDS, Hello: "Salut, Mario !" }), ...more });
  const game = new Game({ id: "smg2", region: "E", root: "C:/g", overlay: new DirectOverlay(d, "C:/own", "C:/g"), disk: d } as any) as any; await game.refreshMod(); return { d, game };
};
const wordsOf = async (game: any, path = IT) => Object.fromEntries(parseText(parseRARC(await game.read(path)).files[0].data).messages.map((m: any) => [m.name, m.text]));

test("each region is offered what its disc does not have", () => {
  const usa = { id: "smg2", region: "E" }, have = ["UsEnglish", "UsFrench", "UsSpanish"]; expect(missingLanguages(usa, have)).toEqual(["EuGerman", "EuItalian", "EuDutch"]); expect(missingLanguages(usa, have, true)).toContain("KrKorean");
  expect(missingLanguages({ id: "smg2", region: "P" }, ["EuEnglish", "EuFrench", "EuGerman", "EuItalian", "EuSpanish", "EuDutch"])).toEqual([]); expect(missingLanguages({ id: "smg1", region: "P" }, [])).toEqual([]);
  expect([isAdded(usa, "EuItalian"), isAdded(usa, "UsFrench"), isAdded(null, "EuItalian")]).toEqual([true, false, false]); expect(sourceLanguage(usa, ["EuItalian", ...have], "EuItalian")).toBe("UsEnglish");
});
test("the game is told to speak it only when it would not by itself", () => {
  const usa = { id: "smg2", region: "E" }; expect(consoleNumber("E", "EuItalian")).toBe(5); expect(toSpeak(usa, "UsEnglish")).toBeNull(); expect(toSpeak(usa, "UsFrench")).toEqual({ number: 3 }); expect(toSpeak({ id: "smg2", region: "P" }, "EuItalian")).toBeNull();
  const lines = (toSpeak(usa, "EuItalian") as any).patches.split("\n"); expect(lines.length).toBe(3); for (const l of lines) { const [, value, original] = l.match(/^<memory offset="0x80[\dA-F]{6}" value="([\dA-F]+)" original="([\dA-F]+)" \/>$/); expect(value.length).toBe(original.length); }
  expect(lines[0]).toContain(`value="${"05".repeat(10)}"`); expect(languagePatch("E", "UsFrench").split("\n").length).toBe(1); expect(languagePatch("P", "EuItalian")).toBe("");
});
test("a mod with languages has an option for them, each with all its lines", () => {
  const xml = buildModXml({ name: "Tutto", id: "Tutto", game: "smg2", regions: ["E"], root: "/Tutto", folders: ["LocalizeData"], speak: 2, languages: [{ name: "English", patch: languagePatch("E", "UsEnglish") }, { name: "Italian", patch: languagePatch("E", "EuItalian") }] } as any);
  expect(xml).toContain('<option name="Language" default="2">'); expect(xml).toContain('<patch id="Tutto_italian"/>'); const patch = xml.split('<patch id="Tutto_italian">')[1].split("</patch>")[0].split("\n").filter((l) => l.trim()); expect(patch.length).toBe(3); expect(patch.every((l) => /^\t\t<memory /.test(l))).toBe(true);
  expect(buildModXml({ name: "A", id: "A", game: "smg2", root: "/A" } as any)).not.toContain("Language");
});
test("a language begins with the words of another one, and goes away without a trace", async () => {
  const { d, game } = await start(), before = d.paths().length, r = await addLanguage(game, { lang: "EuItalian", from: "UsEnglish" }); expect([r.files.length, r.missing]).toEqual([2, 2]); expect(await wordsOf(game)).toEqual(WORDS);
  expect(addLanguage(game, { lang: "EuItalian", from: "UsEnglish" })).rejects.toThrow("already"); expect((await removeLanguage(game, "EuItalian")).length).toBe(2); expect(await game.exists(IT)).toBe(false); expect(d.paths().filter((p: string) => p.startsWith(L)).length).toBe(before);
});
test("words come from another copy of the game, except what was changed here", async () => {
  const other = "D:/mod/files/LocalizeData/EuItalian", { d, game } = await start({ [`${other}/MessageData/SystemMessage.arc`]: arc({ Hello: "Ciao, Mario!", Coins: "Servono {000600030002000a} monete" }) }); expect([...(await languagesIn(d, "D:/mod"))]).toEqual([["EuItalian", other]]);
  await game.put("LocalizeData/UsEnglish/MessageData/SystemMessage.arc", arc({ ...WORDS, Hello: "Welcome to my mod!", Extra: "Only in my mod" }));
  const r = await addLanguage(game, { lang: "EuItalian", from: "UsEnglish", other }); expect(r.missing).toBe(2); expect(await wordsOf(game)).toEqual({ Hello: "Welcome to my mod!", Coins: "Servono {000600030002000a} monete", Dots: "...", Extra: "Only in my mod" });
});
test("texts go to a table and come back in one step", async () => {
  const { game } = await start(); await addLanguage(game, { lang: "EuItalian", from: "UsEnglish" }); const csv = await textsToCSV(game, "EuItalian", "UsEnglish", ["English", "Italian"]), rows = readCSV(csv);
  expect(rows[0]).toEqual(["File", "Text", "English", "Italian"]); expect(rows.length).toBe(4); expect(rows[1]).toEqual(["SystemMessage", "Hello", "Hello, Mario!", "Hello, Mario!"]); expect((await textsFromCSV(game, "EuItalian", csv, "Italian")).changed).toBe(0);
  const mine = ["File;Text;Italian", 'SystemMessage;Hello;"Ciao; ""Mario""!\r\nCome va?"', "SystemMessage;Coins;", "SystemMessage;Dots;[nothing]", "SystemMessage;Nobody;x"].join("\r\n"), r = await textsFromCSV(game, "EuItalian", mine, "Italian"); expect(r).toEqual({ changed: 2, unknown: ["Nobody"], strange: ["Dots"] });
  const words = async () => Object.fromEntries((await game.archive(IT)).text("SystemMessage.msbt").messages.map((m: any) => [m.name, m.text])); expect(await words()).toEqual({ ...WORDS, Hello: 'Ciao; "Mario"!\nCome va?', Dots: "[nothing]" }); game.history.undo(); expect(await words()).toEqual(WORDS);
  expect(textsFromCSV(game, "EuItalian", "File,Text,German\nSystemMessage,Hello,Hallo", "Italian")).rejects.toThrow("no column called Italian"); expect(textsFromCSV(game, "EuItalian", "a,b\n1,2", "Italian")).rejects.toThrow("not a table"); expect(strangeWords("[[ok] [zzz]", "msbt")).toEqual(["[zzz]"]);
});
