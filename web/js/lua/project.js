// Puts the scripts and the copied objects of a mod together into one Syati module.
import VM_H from "./cpp/LuaVm.h" with { type: "text" };
import VM from "./cpp/LuaVm.cpp" with { type: "text" };
import LIB from "./cpp/LuaLib.cpp" with { type: "text" };
import OBJECT_H from "./cpp/LuaObject.h" with { type: "text" };
import OBJECT from "./cpp/LuaObject.cpp" with { type: "text" };
import CPP_H from "./cpp/LuaCpp.h" with { type: "text" };
import CPP from "./cpp/LuaCpp.cpp" with { type: "text" };
import KAMEK from "./cpp/LuaKamek.cpp" with { type: "text" };
import { nativesFile, nativesOf, programFile } from "./cpp.js";
import { placesFile } from "./kamek.js";
import { giving } from "../core/star-scripts.js";
const str = (s) => `"${s}"`;

/** scripts: [{ name, text, program, uses, kamek, module, mod }], copies: [{ name, object, model }] → { "path in the module": text }
 *  A script with "module" is only required by the others and one with "mod" is there in the whole game: they are not objects.
 *  addresses: { SB4E: { symbol: address } } for the names C++ cannot write (see symbolsOf in kamek.js). */
export function moduleFiles({ title = "Scripts", author = "", scripts = [], copies = [], addresses = {} }) {
  const out = { "ModuleInfo.json": `${JSON.stringify({ Name: title, Author: author, Description: "Made by the editor from the scripts and the objects of a mod. It is written again on every build.", SupportedGames: ["SB4"] }, null, 2)}\n` };
  if (scripts.length) {
    const keys = nativesOf(scripts.map((s) => s.program));
    Object.assign(out, { "include/LuaVm.h": VM_H, "include/LuaCpp.h": CPP_H, "include/LuaObject.h": OBJECT_H, "source/LuaVm.cpp": VM, "source/LuaLib.cpp": LIB, "source/LuaObject.cpp": OBJECT, "source/LuaCpp.cpp": CPP, "source/LuaKamek.cpp": KAMEK, "source/LuaNatives.cpp": nativesFile(keys, scripts.filter((s) => s.module), { mods: scripts.filter((s) => s.mod).map((s) => s.name), leads: leadsOf(scripts), room: roomOf(scripts) }), "source/LuaPlaces.cpp": placesFile(scripts.map((s) => s.kamek), addresses) });
    for (const s of scripts) out[`source/${s.name}.cpp`] = programFile(s.program, keys, s.text, usesOf(scripts, s), s.module ? "module" : s.mod ? "mod" : "object");
  }
  const placed = scripts.filter((s) => !s.module && !s.mod), made = [...new Set(scripts.flatMap((s) => s.kamek.objects))]; if (placed.length || copies.length || made.length) out["source/ModObjects.cpp"] = objects(placed, copies, made);
  return out;
}

/** How many functions of the scripts the game may get to call. The ones that are required are there twice, in the level and in the whole game. */
export const leadsOf = (scripts) => { const l = scripts.filter((s) => s.program.natives.some((k) => /^(kamek|cpp)\./.test(k))), n = (s) => s.program.protos.length * (s.module ? 2 : 1); return l.length ? 32 + l.reduce((sum, s) => sum + n(s), 0) : 0; };
/** Memory to keep for the scripts of the mod: the game leaves no more of it once it has started. What a script needs was measured in the game. */
export const roomOf = (scripts) => (scripts.some((s) => s.mod) ? 0x60000 + (scripts.filter((s) => s.mod || s.module).reduce((n, s) => n + s.program.consts.length * 256 + s.program.protos.length * 384, 0) + 31 & ~31) : 0);

/** What an object of a script gets ready for: all that any script of the mod asks, as each can reach every object. Not the star: it would be hidden wherever an object stands that never gives it. */
export function usesOf(scripts, one) { const all = new Set(scripts.flatMap((s) => [...s.uses])); all.delete('star'); if (giving(scripts).has(one.name)) all.add('star'); return [...all].sort(); }

function objects(scripts, copies, made) {
  const all = [...scripts.map((s) => s.name), ...copies.map((c) => c.name), ...made], l = [scripts.length || made.length ? `#include "LuaObject.h"` : `#include "syati.h"`, "", "// Makes the game know the objects of this mod, wherever it looks for an object by its name.", "extern kmSymbol getCreator__14NameObjFactoryFPCc;"];
  if (copies.length) l.push("extern kmSymbol processInitFunctionWithAnimArc__2MRFP9LiveActorRC12JMapInfoIterPCcPCcPCcb;");
  if (scripts.length) l.push("", "namespace lua {", ...scripts.map((s) => `\textern const Script cScript${s.name};`), "}");
  l.push("", "namespace {");
  if (copies.length) {
    l.push("\t// Copies that do everything another object does, and show a model of their own.", "\tstruct Copy {", "\t\tconst char* mName;", "\t\tconst char* mObject;", "\t\tconst char* mModel;", "\t};", "", "\tconst Copy cCopies[] = {", ...copies.map((c) => `\t\t{ ${str(c.name)}, ${str(c.object)}, ${str(c.model || c.object)} },`), "\t};", `\tconst s32 cCopyCount = ${copies.length};`, "",
      "\tNameObj* createCopy(const Copy& rCopy) {", "\t\tCreateActorFunc* pCreator = NameObjFactory::getCreator(rCopy.mObject);", "\t\tif (pCreator == NULL)", "\t\t\treturn NULL;", "\t\tNameObj* pObj = pCreator(rCopy.mName);", "\t\tpObj->mName = rCopy.mName;", "\t\treturn pObj;", "\t}", "");
    copies.forEach((c, i) => l.push(`\tNameObj* create${c.name}(const char* pName) {`, `\t\treturn createCopy(cCopies[${i}]);`, "\t}", ""));
  }
  for (const s of scripts) l.push(`\tNameObj* create${s.name}(const char* pName) {`, `\t\treturn new lua::Object(${str(s.name)}, lua::cScript${s.name});`, "\t}", "");
  for (const n of made) l.push(`\tNameObj* create${n}(const char* pName) {`, `\t\treturn lua::build(${str(n)}, pName);`, "\t}", "");
  l.push("\tstruct Entry {", "\t\tconst char* mName;", "\t\tCreateActorFunc* mCreator;", "\t};", "", "\tconst Entry cEntries[] = {", ...all.map((n) => `\t\t{ ${str(n)}, create${n} },`), "\t};", `\tconst s32 cEntryCount = ${all.length};`, "",
    "\tconst Entry* findEntry(const char* pName) {", "\t\tfor (s32 i = 0; i < cEntryCount; i++)", "\t\t\tif (MR::isEqualString(pName, cEntries[i].mName))", "\t\t\t\treturn &cEntries[i];", "\t\treturn NULL;", "\t}", "",
    "\tbool isKnown(const char* pName) {", "\t\treturn findEntry(pName) != NULL || PlanetMapCreatorFunction::isRegisteredObj(pName);", "\t}", "",
    "\tvoid* getCreatorOf(const char* pName) {", "\t\tconst Entry* pEntry = findEntry(pName);", "\t\tif (pEntry != NULL)", "\t\t\treturn (void*)pEntry->mCreator;", "\t\treturn PlanetMapCreatorFunction::getPlanetMapCreator(pName);", "\t}", "",
    "\t// The two calls at the start of NameObjFactory::getCreator.", "\tkmCall(&getCreator__14NameObjFactoryFPCc + 0x18, isKnown);", "\tkmCall(&getCreator__14NameObjFactoryFPCc + 0x28, getCreatorOf);");
  if (copies.length) l.push("", "\tvoid initModel(LiveActor* pActor, const char* pModel, const char* pAnim, const char* pSettings, bool flag) {", "\t\tfor (s32 i = 0; i < cCopyCount; i++) {", "\t\t\tif (pActor->mName == cCopies[i].mName && MR::isEqualStringCase(pModel, cCopies[i].mModel)) {", "\t\t\t\tpModel = cCopies[i].mName;", "\t\t\t\tbreak;", "\t\t\t}", "\t\t}", "\t\tpActor->initModelManagerWithAnm(pModel, pAnim, pSettings, flag);", "\t}", "",
    "\t// The two places where the shared setup of an object loads its model.", "\tkmCall(&processInitFunctionWithAnimArc__2MRFP9LiveActorRC12JMapInfoIterPCcPCcPCcb + 0x1AC, initModel);", "\tkmCall(&processInitFunctionWithAnimArc__2MRFP9LiveActorRC12JMapInfoIterPCcPCcPCcb + 0x7D0, initModel);");
  l.push("}", ""); return l.join("\n");
}

/** A short mark of what a set of files says, to know whether the built code is still the same. */
export function stampOf(files) { let a = 0xdeadbeef, b = 0x41c6ce57; for (const [k, v] of Object.entries(files).sort(([x], [y]) => (x < y ? -1 : 1))) for (const s of [k, v]) for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
