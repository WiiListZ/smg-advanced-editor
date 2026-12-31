// C++ to Lua. The headers are a few lines written here, not the ones of Syati.
import { expect, test } from "bun:test";
import { compile } from "../web/js/lua/compile.js";
import { convertModule, headersOf, modulesOf, nameFor, symbolsIn } from "../web/js/lua/convert/index.js";
import { infoOf, nameOfJob, plan } from "../web/js/lua/convert/plan.js";

const headers = headersOf({
  "syati.h": `#pragma once
#include "revolution/types.h"
#include "Game/LiveActor.h"
#include "kamek/hooks.h"`,
  "revolution/types.h": "#pragma once\ntypedef signed long s32; typedef unsigned long u32; typedef unsigned char u8; typedef float f32;\n",
  "Game/LiveActor.h": `#pragma once
class JMapInfoIter;
class NameObj { public: NameObj(const char* pName); virtual ~NameObj(); virtual void init(const JMapInfoIter& rIter); const char* mName; };
class LiveActor : public NameObj { public: LiveActor(const char* pName); virtual ~LiveActor(); virtual void init(const JMapInfoIter& rIter); virtual void control(); void kill(); s32 mLife; f32 mSize; };
namespace MR { s32 getCoinNum(); void incCoin(s32 count, LiveActor* pActor); bool isDead(const LiveActor* pActor); }`,
  "kamek/hooks.h": `#pragma once
#define kmIdentifier(key, counter) _k##key##counter
#define kmHookInt(name) __declspec(section ".kamek") static const u32 kmIdentifier(name, __COUNTER__)[]
#define kmBranch(addr, ptr) kmBranch__(addr, ptr)
#define kmCall(addr, ptr) kmCall__(addr, ptr)
#define kmPatchExitPoint(a, b) kmPatchExitPoint__(a, b)
#define kmBranchDefCpp(addr, exitPoint, returnType, ...) kmBranchDef__(addr, exitPoint, returnType, __VA_ARGS__)
`,
});
const symbols = symbolsIn("getCoinNum__2MRFv = 0x80012340\nincCoin__2MRFlP9LiveActor = 0x80012380\nisDead__2MRFPC9LiveActor = 0x800123C0\nkill__9LiveActorFv = 0x80012400\n__ct__9LiveActorFPCc = 0x80012440\n__dt__9LiveActorFv = 0x80012480\ninit__7NameObjFRC12JMapInfoIter = 0x800124C0\ninit__9LiveActorFRC12JMapInfoIter = 0x80012500\ncontrol__9LiveActorFv = 0x80012540\n__vt__9LiveActor = 0x80600000\n__vt__7NameObj = 0x80600040\n");
const modules = (files: Record<string, string>, info: any = {}) => modulesOf([{ folder: "Test", path: "C:/m/Test", files: { "ModuleInfo.json": JSON.stringify({ Name: "Count Coins 2", Author: "Someone", Description: "Counts.", ...info }), ...files } }]);
const one = (code: string, info: any = {}) => { const [m] = modules({ "source/Main.cpp": code }, info); return convertModule(m, { headers, symbols } as any); };

test("a function with a loop, an if and a call of the game", () => {
  const r = one(`#include "syati.h"\n// Adds coins until there are enough.\ns32 fill(LiveActor* pActor, s32 most) {\n\ts32 given = 0;\n\tfor (s32 i = MR::getCoinNum(); i < most; i++) {\n\t\tif (MR::isDead(pActor))\n\t\t\tbreak;\n\t\tMR::incCoin(1, pActor);\n\t\tgiven += 2;\n\t}\n\treturn given;\n}\n`);
  expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.functions).toBe(1);
  expect(r.text).toContain("mod {}"); expect(r.text).toContain("-- By Someone."); expect(r.text).toContain("-- Adds coins until there are enough."); expect(r.text).toContain("getCoinNum__2MRFv"); expect(r.text).toContain("isDead");
});
test("a class of the module becomes an object of the levels", () => {
  const r = one(`#include "syati.h"\nclass Counter : public LiveActor {\npublic:\n\tCounter(const char* pName) : LiveActor(pName) { mCount = 3; }\n\tvirtual void init(const JMapInfoIter& rIter) { mCount++; }\n\tvirtual void control() { if (--mCount <= 0) kill(); }\n\ts32 mCount;\n};\n`, { ModuleData: [{ NameObjFactory: [{ Name: "Counter", Function: "createExtActor<Counter>", Include: "" }] }] });
  expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.objects).toEqual(["Counter"]); expect(r.text).toMatch(/cpp\.class\("Counter : LiveActor", 0x\w+/); expect(r.text).toContain('cpp.object("Counter", Counter)'); expect(r.text).toMatch(/mCount = "s32 @0x\w+"/);
  expect(compile("Counter", r.text, {}).kamek.objects).toEqual(["Counter"]);
});
test("whole numbers divide as in C++", () => { const r = one(`#include "syati.h"\ns32 half(s32 a) { return a / 2; }\nf32 part(f32 a) { return a / 2; }\n`); expect(r.errors).toEqual([]); expect(r.text).not.toMatch(/return a \/ 2\n[^]*return a \/ 2\n/); });
test("what is not known is said, with its line", () => { const r = one(`#include "syati.h"\nvoid f() {\n\tMR::notThere();\n}\n`); expect(r.problems.length).toBeGreaterThan(0); expect(r.problems[0].file).toBe("source/Main.cpp"); expect(r.problems[0].line).toBe(3); });
test("a module that needs one that is not here says so", () => { const [m] = modules({ "source/Main.cpp": '#include "syati.h"\n' }, { RequiredAPIs: ["Other_Thing"] }); expect(convertModule(m, { headers, symbols } as any).missing).toEqual([{ needs: "Other_Thing", data: false }]); });
test("a ModuleInfo.json that cannot be read is a message, not a stop", () => { const [m] = modulesOf([{ folder: "Bad", path: "C:/m/Bad", files: { "ModuleInfo.json": "{ nope" } }]); expect(convertModule(m, { headers, symbols } as any).problems[0].file).toBe("ModuleInfo.json"); });
test("names of scripts are free and valid", () => { const [m] = modules({}); expect(nameFor(m)).toBe("CountCoins2"); expect(nameFor(m, ((n: string) => (n === "CountCoins2" ? "taken" : "")) as any)).toBe("CountCoins22"); });
test("the hooks of Kamek that have their function under them, and where the game goes on afterwards", () => {
  const r = one(`#include "syati.h"\nkmBranchDefCpp(0x80012544, 0x8001254C, void, LiveActor* pActor) { pActor->mLife = 5; }\nkmCallDefCpp(0x80012548, s32, s32 a, s32 b) { return a + b; }\nvoid after() { MR::incCoin(1, 0); }\nkmBranch(0x80012550, after);\nkmPatchExitPoint(after, 0x80012554);\nkmCall(0x80012558, MR::getCoinNum);\n`);
  expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.hooks).toBe(4);
  expect(r.text).toMatch(/function hook1\(pActor\)\n  pActor\.mLife = 5\nend/); expect(r.text).toContain('kamek.branch("control__9LiveActorFv+0x4", "(LiveActor*)", hook1, "control__9LiveActorFv+0xC")'); expect(r.text).toMatch(/kamek\.call\("control__9LiveActorFv\+0x8", "\(s32, s32\) -> s32", hook2\)/); expect(r.text).toContain('kamek.branch("control__9LiveActorFv+0x10", "()", after, "control__9LiveActorFv+0x14")'); expect(r.text).toContain('kamek.call("control__9LiveActorFv+0x18", kamek.address("getCoinNum__2MRFv"))');
});
test("assembly becomes Lua when it can, and stays assembly when it cannot", () => {
  const r = one(`#include "syati.h"\nkmBranchDefAsm(0x80012544, 0x80012548) { nofralloc\n  li r3, 5\n  cmpwi r31, 0\n  beq skip\n  li r3, 6\nskip:\n  blr }\nasm u32 swap(register u32* p) { nofralloc\n  lwbrx r3, 0, p\n  blr }\nu32 go(u32* p) { return swap(p); }\nkmCallDefAsm(0x80012550) { nofralloc\n  lmw r27, 8(r1)\n  beq cr1, @1\n  b 0x80012410\n@1:\n  blr }\n`);
  expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.text).toContain("local r = kamek.registers()"); expect(r.text).toContain("if r.r31 ~= 0 then"); expect(r.text).toMatch(/kamek\.run\(kamek\.code\(\[\[\n\s+lwbrx r3, 0, r3\n\s+blr\n\s*\]\]\), "\(u32\*\) -> u32", p\)/);
  expect(r.text).toMatch(/hook2 = kamek\.code\(\[\[\n  lmw r27, 8\(r1\)\n  beq cr1, @1\n  b kill__9LiveActorFv\+0x10\n@1:\n  blr\n\]\]\)/); expect(r.text).toContain('kamek.call("control__9LiveActorFv+0x10", hook2)');
});
test("an instruction that moves its pointer moves it, and a loop that counts down counts", () => {
  const r = one(`#include "syati.h"\nasm void clear(register u32* p, register u32 n) { nofralloc\n  mtctr n\n  li r0, 0\nagain:\n  stwu r0, 4(p)\n  bdnz again\n  blr }\nvoid go(u32* p) { clear(p, 4); }\n`); expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.text).toMatch(/::again::\n\s+p = .*\+ 4\)\n\s+p\[0\] = r0\n\s+ctr = cpp\.u32\(ctr - 1\)\n\s+if ctr ~= 0 then goto again end/);
});
test("names that are words of Lua, and lists that ask where to begin", () => { const r = one(`#include "syati.h"\nstatic u8 sBuffer[64] __attribute__((aligned(32)));\ns32 go(s32 n) { if (n > 3) goto end; n++; sBuffer[n] = 1;\nend:\n return n; }\n`); expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.text).toContain("::end_::"); expect(r.text).toContain('cpp.static("u8[64]")'); });
test("modules with one library in them become one script, also when one of them is here already", () => {
  const actor = (n: string) => ({ folder: n, path: `C:/m/${n}`, files: { "ModuleInfo.json": JSON.stringify({ Name: `${n} thing`, Author: "Jos\u00c3\u00a9, Ann", Description: `Makes ${n}.\nMore.`, RequiredAPIs: ["Lib_API"], ModuleData: [{ NameObjFactory: [{ Name: n, Function: `createExtActor<${n}>`, Include: "" }] }] }), "source/Main.cpp": `#include "syati.h"\n#include "Lib.h"\nclass ${n} : public LiveActor {\npublic:\n\t${n}(const char* pName) : LiveActor(pName) { }\n\tvirtual void control() { Lib::count(); }\n};\n` } });
  const list = modulesOf([actor("Door"), actor("Lift"), { folder: "Lib", path: "C:/m/Lib", files: { "ModuleInfo.json": JSON.stringify({ Name: "Lib", APIId: "Lib_API" }), "include/Lib.h": "#pragma once\nnamespace Lib { s32 count(); }\n", "source/Lib.cpp": '#include "syati.h"\n#include "Lib.h"\nstatic s32 sCount = 0;\nnamespace Lib { s32 count() { return ++sCount; } }\ns32 more() { return Lib::count(); }\nextern "C" void isDead__2MRFPC9LiveActor();\nkmCall(&isDead__2MRFPC9LiveActor, more);\n' } }]) as any[];
  const o = { all: list, headers, symbols, region: "E" } as any, get = (n: string) => { const m = list.find((x) => x.folder === n); return { m, r: convertModule(m, o) as any }; }, [door, lift, lib] = ["Door", "Lift", "Lib"].map(get), kept = (name: string, r: any, more = "") => ({ name, text: r.text + more, kamek: r.kamek });
  expect(door.r.errors).toEqual([]); expect(door.r.with).toEqual(["Lib"]); expect(door.r.kamek.touches).toHaveLength(1); expect(infoOf([door.m])).toEqual({ version: "", author: "José, Ann", description: "Makes Door.\nMore." }); expect(infoOf([door.m, lift.m]).description).toBe("Door thing: Makes Door.\nLift thing: Makes Lift.");
  const see = (p: any) => p.jobs.map((j: any) => [j.modules.map((m: any) => m.folder).join("+"), j.into, j.again, j.against, j.r.objects.join()]);
  const all = plan([door, lift, lib], o) as any; expect(see(all)).toEqual([["Door+Lift", null, false, [], "Door,Lift"]]); expect(all.inside).toEqual([lib.m]); expect(all.jobs[0].r.kamek.touches).toHaveLength(1); expect(all.jobs[0].r.errors).toEqual([]); expect(nameOfJob(all.jobs[0].modules)).toBe("Door thing and Lift thing");
  expect(see(plan([lift], { ...o, kept: [kept("Mine", door.r)] }))).toEqual([["Door+Lift", "Mine", false, [], "Door,Lift"]]); expect(see(plan([lift], { ...o, kept: [kept("Mine", door.r, "\nlocal own = 1\n")] }))).toEqual([["Lift", null, false, ["Mine"], "Lift"]]);
  expect(see(plan([door], { ...o, kept: [kept("Mine", door.r, "\nlocal own = 1\n")] }))).toEqual([["Door", "Mine", true, [], "Door"]]); expect(see(plan([lift], { ...o, kept: [{ name: "Other", text: "object {}\n", kamek: { touches: [], objects: [] }, objects: ["Lift"] }] }))).toEqual([["Lift", null, false, ["Other"], "Lift"]]);
});
test("a library that is only named among what is to be installed, or not at all, is found by the function that is missing", () => {
  const code = '#include "syati.h"\nnamespace pt { s32 twice(s32 a); }\ns32 four(s32 a) { return pt::twice(pt::twice(a)); }\n', lib = (folder: string, info: any = {}) => ({ folder, path: `C:/m/${folder}`, files: { "ModuleInfo.json": JSON.stringify({ Name: folder, ...info }), "source/U.cpp": '#include "syati.h"\nnamespace pt { s32 twice(s32 a) { return a * 2; } }\n' } }), of = (info: any, others: any[]) => { const l = modulesOf([{ folder: "Four", path: "C:/m/Four", files: { "ModuleInfo.json": JSON.stringify({ Name: "Four", ...info }), "source/Main.cpp": code } }, ...others]); return convertModule(l.find((m: any) => m.name === "Four"), { all: l, headers, symbols } as any); };
  for (const r of [of({ InstallDependencies: ["Syati_Init", "Tools"] }, [lib("Tools-main", { Name: "My tools" })]), of({}, [lib("Whatever")])]) { expect(r.problems).toEqual([]); expect(r.missing).toEqual([]); expect(r.with.length).toBe(1); expect(r.text).toContain("return a * 2"); }
  expect(of({ InstallDependencies: ["Syati_Init", "Tools"] }, []).missing).toEqual([{ needs: "Tools", data: false }, { needs: "PTUtils", data: false }]); expect(of({ InstallDependencies: ["Syati_Init", "PTUtils"] }, []).missing).toEqual([{ needs: "PTUtils", data: false }]);
  const [m] = modules({ "source/Main.cpp": '#include "syati.h"\n' }, { InstallDependencies: ["Tools"] }); expect(convertModule(m, { headers, symbols } as any).missing).toEqual([]); // nothing of it is used
});
test("a header that points to a class it does not name keeps its members where they are", () => {
  const h = headersOf({ "syati.h": '#include "revolution/types.h"\n#include "Box.h"\n', "revolution/types.h": "#pragma once\ntypedef signed long s32;\n", "Box.h": "#pragma once\nclass Box { public: s32 mA; Lid* mLid; const Lid& mOther; s32 mLast; };\n" }), [m] = modules({ "source/Main.cpp": '#include "syati.h"\ns32 last(Box* p) { return p->mLast; }\n' }), r = convertModule(m, { headers: h, symbols } as any); expect(r.text).toMatch(/mLast = "s32 @0xC"/); expect(r.text).toMatch(/cpp\.class\("Box", 0x10/);
});
test("what makes the objects may only be named in ModuleInfo.json: a header, or a function of the game", () => {
  const h = headersOf({ "syati.h": "#pragma once\nclass NameObj { public: NameObj(const char*); virtual ~NameObj(); };\n", "Game/NameObj/NameObjFactory.h": '#pragma once\n#include "syati.h"\nclass NameObjFactory { public: template<typename T> static NameObj* createNameObj(const char* pName); };\n', "Rock.h": '#pragma once\n#include "syati.h"\nclass Rock;\n' }), s = symbolsIn("createNameObj<4Rock>__14NameObjFactoryFPCc_P7NameObj = 0x80340000\n");
  const [m] = modules({}, { ModuleData: [{ NameObjFactory: [{ Name: "OldRock", Function: "NameObjFactory::createNameObj<Rock>", Include: "Rock.h" }] }] }), r = convertModule(m, { headers: h, symbols: s } as any); expect(r.problems).toEqual([]); expect(r.errors).toEqual([]); expect(r.text).toContain('cpp.object("OldRock", function(name) return NameObjFactory.createNameObj(name) end)');
});
