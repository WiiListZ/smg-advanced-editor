#include "LuaObject.h"

// Makes the game know the objects of a mod, wherever it looks for an object by its name. The lists are
// written by the editor.
namespace lua {
	struct Maker {
		const char* name;
		CreateActorFunc* create;
	};
	extern "C" const Maker cMakers[];
	extern "C" const s32 cMakerCount;

	// Copies that do everything another object does, and show a model of their own.
	struct Copy {
		const char* name;
		const char* object;
		const char* model;
	};
	extern "C" const Copy cCopies[];
	extern "C" const s32 cCopyCount;

	const Maker* findMaker(const char* pName) {
		for (s32 i = 0; i < cMakerCount; i++)
			if (MR::isEqualString(pName, cMakers[i].name))
				return &cMakers[i];
		return NULL;
	}

	// The two calls at the start of NameObjFactory::getCreator.
	extern "C" bool isKnownObject(const char* pName) { return findMaker(pName) != NULL || PlanetMapCreatorFunction::isRegisteredObj(pName); }
	extern "C" void* creatorOfObject(const char* pName) {
		const Maker* pMaker = findMaker(pName);
		return pMaker != NULL ? (void*)pMaker->create : (void*)PlanetMapCreatorFunction::getPlanetMapCreator(pName);
	}

	// Each object has a few instructions of its own that come here and say which one it is.
	extern "C" NameObj* createScript(const char*, const Script* pScript) { return new Object(pScript->name, *pScript); }
	extern "C" NameObj* createBuilt(const char* pName, const char* pObject) { return build(pObject, pName); }
	extern "C" NameObj* createCopy(const char*, const Copy* pCopy) {
		CreateActorFunc* pCreator = NameObjFactory::getCreator(pCopy->object);
		if (pCreator == NULL)
			return NULL;
		NameObj* pObj = pCreator(pCopy->name);
		pObj->mName = pCopy->name;
		return pObj;
	}
	// In the two places where the shared setup of an object loads its model.
	extern "C" void initCopyModel(LiveActor* pActor, const char* pModel, const char* pAnim, const char* pSettings, bool flag) {
		for (s32 i = 0; i < cCopyCount; i++)
			if (pActor->mName == cCopies[i].name && MR::isEqualStringCase(pModel, cCopies[i].model)) {
				pModel = cCopies[i].name;
				break;
			}
		pActor->initModelManagerWithAnm(pModel, pAnim, pSettings, flag);
	}

	// The editor writes these by itself: a change of their form stops the preparation of the machine here.
	#define SAME(name, what) typedef char name[(what) ? 1 : -1]
	#define AT(type, member) ((u32)&((type*)0)->member)
	SAME(ProtoForm, sizeof(Proto) == 28 && AT(Proto, code) == 4 && AT(Proto, upCount) == 16 && AT(Proto, max) == 18 && AT(Proto, params) == 20 && AT(Proto, dots) == 21 && AT(Proto, quick) == 24);
	// These are where the quick code (web/js/lua/quick.js) looks for them.
	SAME(QuickForm, AT(Quick, starts) == 4 && AT(Vm, mTask) == 0 && AT(Vm, mLeft) == 4 && AT(Vm, mEnded) == 8 && AT(Vm, mStarved) == 9 && AT(Vm, mFuncs) == 12 && AT(Vm, mIndex) == 16 && AT(Task, now) == 8);
	SAME(ValueForm, sizeof(Value) == 16 && AT(Value, z) == 8 && AT(Value, tag) == 12 && NUM == 2 && STR == 3 && VEC == 4 && TAB == 5 && FUNC == 6 && OBJ == 7);
	SAME(FrameForm, sizeof(Frame) == 56 && AT(Frame, func) == 4 && AT(Frame, proto) == 8 && AT(Frame, env) == 12 && AT(Frame, pc) == 16 && AT(Frame, base) == 20 && AT(Frame, ret) == 24 && AT(Frame, want) == 28 && AT(Frame, dots) == 32 && AT(Frame, handler) == 40);
	SAME(ThreadForm, AT(Thread, stack) == 8 && AT(Thread, room) == 12 && AT(Thread, sp) == 16 && AT(Thread, frames) == 20 && AT(Thread, depth) == 24 && AT(Thread, frameRoom) == 28);
	SAME(TableForm, AT(Table, lib) == 8 && AT(Table, type) == 10 && AT(Table, list) == 12 && AT(Table, count) == 16 && AT(Table, room) == 20 && AT(Table, nodes) == 24 && AT(Table, index) == 40 && AT(Table, mask) == 44 && AT(Table, meta) == 48 && sizeof(Node) == 32);
	SAME(FuncForm, AT(Func, proto) == 8 && AT(Func, env) == 12 && AT(Func, native) == 16 && AT(Func, bound) == 24 && AT(Func, ups) == 40 && AT(Cell, v) == 8 && AT(Str, hash) == 12 && AT(Str, length) == 16);
	SAME(EnvForm, AT(Env, consts) == 4 && AT(Env, slots) == 8 && AT(Env, self) == 16 && AT(Env, own) == 44);
	SAME(ProgramForm, sizeof(Program) == 28 && AT(Program, slots) == 16 && AT(Program, globals) == 20);
	SAME(ConstForm, sizeof(Const) == 8 && sizeof(Global) == 8 && sizeof(Symbol) == 8);
	SAME(NativeForm, sizeof(Native) == 20 && AT(Native, kind) == 16 && AT(Native, prop) == 17);
	SAME(ModuleForm, sizeof(Module) == 32 && AT(Module, state) == 8 && AT(Module, value) == 16);
	SAME(ArgForm, sizeof(Arg) == 16 && AT(Arg, yes) == 4 && AT(Arg, usual) == 8);
	SAME(ScriptForm, sizeof(Script) == 108 && AT(Script, solid) == 24 && AT(Script, touch) == 28 && AT(Script, args) == 48 && AT(Script, events) == 56 && AT(Script, uses) == 104);
	SAME(ModForm, sizeof(Mod) == 16 && AT(Mod, events) == 8);
	SAME(LeadForm, sizeof(Lead) == 20);
}
