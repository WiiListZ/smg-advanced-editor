// C++ to Lua. The headers are a few lines written here, not the ones of Syati.
import { expect, test } from "bun:test";
import { compile } from "../web/js/lua/compile.js";
import { convertModule, headersOf, modulesOf, nameFor, symbolsIn } from "../web/js/lua/convert/index.js";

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
