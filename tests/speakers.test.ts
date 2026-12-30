// Characters that stop the game when they have nothing to say: found, given a text, undone in one step.
import { expect, test } from "bun:test";
import { buildRARC } from "../web/js/formats/rarc.js";
import { buildBCSV, createTable, newRow, registerNames, T_INT, T_STRING } from "../web/js/formats/bcsv.js";
import { buildMSBT } from "../web/js/formats/text.js";
import { giveWords, mustSpeak, speakerProblems, speechless } from "../web/js/core/speakers.js";
import { readMessages } from "../web/js/core/messages.js";
import { findRepairs } from "../web/js/core/repairs.js";
import { openStage } from "../web/js/core/stage.js";
import { disk, open } from "./disk";

const S = T_STRING, I = T_INT, table = (fields: [string, number][], rows: any[] = []) => { const t: any = createTable(fields); for (const r of rows) t.rows.push(newRow(t, r)); return buildBCSV(t); };
const arc = (root: string, files: Record<string, Uint8Array>) => buildRARC({ root, compressed: false, keepSync: false, folders: [], files: Object.entries(files).map(([path, data]) => ({ path, data, flags: 0x11, id: 0 })) } as any);
registerNames(["name", "l_id", "MessageId", "ScenarioNo", "ZoneName", "OneGalaxy"]);
const header = new Uint8Array(0x20); header.set(new TextEncoder().encode("MsgStdBn")); header[0x0f] = 2;
const msbt = (words: Record<string, string>) => buildMSBT({ header, groups: 101, sections: ["LBL1", "TXT2"].map((magic) => ({ magic, bytes: new Uint8Array(0), head: new Uint8Array(8) })), messages: Object.entries(words).map(([name, text]) => ({ name, text })) } as any);
const L = (lang: string, zone: string) => `LocalizeData/${lang}/MessageData/${zone}.arc`;
const game = async (rows: any[], texts = true) => { const g = await open(disk({
  "StageData/OneGalaxy/OneGalaxyScenario.arc": arc("Scenario", { "ScenarioData.bcsv": table([["ScenarioNo", I]], [{ ScenarioNo: 1 }]), "ZoneList.bcsv": table([["ZoneName", S]], [{ ZoneName: "OneGalaxy" }]) }),
  "StageData/OneGalaxy/OneGalaxyMap.arc": arc("Stage", { "jmp/Placement/Common/ObjInfo": table([["name", S], ["l_id", I], ["MessageId", I]], rows) }),
  ...Object.fromEntries(["UsEnglish", "UsFrench"].flatMap((l) => [[L(l, "OtherZone"), arc("OtherZone", { "OtherZone.msbt": msbt({ Penguin000: "Hi" }) })], ...(texts ? [[L(l, "OneGalaxy"), arc("OneGalaxy", { "OneGalaxy.msbt": msbt({ HoneyBee000: "Buzz", HoneyBee001_Flow000: "Buzz again" }) })]] : [])])),
})); return { g, stage: await openStage(g, "OneGalaxy") as any }; };
const words = async (g: any, lang: string) => Object.fromEntries(readMessages(await g.archive(L(lang, "OneGalaxy"))).map((m: any) => [m.name, m.message.text]));

test("only characters that the game always gives words to are looked at", async () => {
  const { g, stage } = await game([{ name: "HoneyBee", l_id: 1, MessageId: -1 }, { name: "HoneyBee", l_id: 2, MessageId: 0 }, { name: "Kinopio", l_id: 3, MessageId: -1 }, { name: "Coin", l_id: 4, MessageId: -1 }]);
  expect(speechless("smg2", stage.items("object")).map((i: any) => i.row.l_id)).toEqual([1]); expect(mustSpeak("smg1", "Kinopio")).toBe(true); expect(mustSpeak("smg2", "Kinopio")).toBe(false);
  const [p] = speakerProblems(g, stage) as any[]; expect(p.title).toBe("HoneyBee has nothing to say"); expect(p.stops).toBe(true); expect(p.items).toHaveLength(1);
});

test("the text takes a free number, is there in every language and goes away in one step", async () => {
  const { g, stage } = await game([{ name: "HoneyBee", l_id: 1, MessageId: 0 }]), t = stage.items("object")[0].table;
  const before = g.history.top; let row: any; g.edit("Add HoneyBee", [t], () => { row = newRow(t, { name: "HoneyBee", l_id: 2, MessageId: -1 }); t.rows.push(row); });
  const out = await giveWords(g, "UsEnglish", speechless("smg2", stage.items("object")), "Hello!", { since: before });
  expect(out).toEqual([{ path: L("UsEnglish", "OneGalaxy"), name: "HoneyBee002" }]); expect(row.MessageId).toBe(2); for (const l of ["UsEnglish", "UsFrench"]) expect((await words(g, l)).HoneyBee002).toBe("Hello!");
  expect(g.history.undoStack.map((s: any) => s.label)).toEqual(["Add HoneyBee"]); g.history.undo(); expect(t.rows).toHaveLength(1); expect((await words(g, "UsFrench")).HoneyBee002).toBeUndefined();
  g.history.redo(); expect(t.rows[1].MessageId).toBe(2); expect((await words(g, "UsFrench")).HoneyBee002).toBe("Hello!");
});

test("a zone without texts gets its own, and the repairs before playing find the character", async () => {
  const { g } = await game([{ name: "Penguin", l_id: 1, MessageId: -1 }, { name: "SignBoard", l_id: 2, MessageId: -1 }], false); await g.put("StageData/OneGalaxy/OneGalaxyMap.arc", await g.read("StageData/OneGalaxy/OneGalaxyMap.arc"));
  const look = () => findRepairs(g, { galaxies: ["OneGalaxy"], titleOf: () => "One", objectTitle: (n: string) => n }).then((l: any[]) => l.filter((p) => /nothing to say/.test(p.title)));
  const list = await look(); expect(list.map((p) => p.title)).toEqual(["One: 2 characters have nothing to say"]); await list[0].fix.run(); expect(await words(g, "UsEnglish")).toEqual({ Penguin000: "Hello!", SignBoard000: "Hello!" }); expect(await look()).toEqual([]);
});

test("nothing is written for a character that is already gone", async () => {
  const { g, stage } = await game([{ name: "HoneyBee", l_id: 1, MessageId: -1 }]), items = speechless("smg2", stage.items("object")), t = items[0].table, job = giveWords(g, "UsEnglish", items); g.edit("Delete", [t], () => { t.rows = []; });
  expect(await job).toEqual([]); expect(await words(g, "UsEnglish")).toEqual({ HoneyBee000: "Buzz", HoneyBee001_Flow000: "Buzz again" });
});
