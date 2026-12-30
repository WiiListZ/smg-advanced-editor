#include "LuaObject.h"

// Runs a script away from the game: the tests of the editor do it with a copy of the console's processor
// (tests/console.ts). No mod has this inside.
namespace lua {
	namespace {
		Vm sTried;
		Host sHost;
	}

	extern "C" s32 tryScript(const Program* pProgram, void* pActor, s32 event, s32 frames) {
		if (pProgram != NULL) {
			sTried.init(cNatives, cNativeCount, cModules, cModuleCount, 1);
			memset(&sHost, 0, sizeof(sHost));
			sHost.actor = pActor;
			sHost.env = sTried.open(pProgram, pActor);
			sHost.mail = nil();
			sHost.hooks = nil();
			sTried.add(sHost);
			Func* f = sTried.newFunc(NULL, nil());
			f->proto = &pProgram->protos[0];
			f->env = sHost.env;
			sTried.run(sTried.begin(sHost, func(f), NULL, 0, -1));
		}
		if (event >= 0) {
			const Value f = sHost.env->slots[event];
			sTried.begin(sHost, f, NULL, 0, event);
		}
		for (s32 i = 0; i < frames; i++) {
			sTried.frame();
			sTried.step(sHost);
		}
		return sHost.tasks != NULL;
	}
}
