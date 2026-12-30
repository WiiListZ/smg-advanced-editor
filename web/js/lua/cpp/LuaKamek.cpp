#include "LuaObject.h"

// The code of the game while it runs: reading and changing it, calling any function of it, and putting
// functions of the scripts where the game calls its own.
extern "C" {
	void init__10GameSystemFv(void*);
	void update__10GameSystemFv(void*);
	void start__9GameSceneFv(void*);
	void closeCreatingCameraChunk__14CameraDirectorFv(void*);
	void initAfterStationedResourceLoaded__10GameSystemFv(void*);
}

namespace lua {
	// A place where the game comes into a script. "code" begins the few instructions that lead here.
	struct Entry {
		void (*handler)(Entry* pEntry, Registers* pRegs);
		Vm* vm;
		Host* host;
		Value func;       // for a callback
		Sign* sign;
		s16 self;         // the class of the object that comes first, or -1
		u8 kind;
		s32 id;
		u32 where;        // for a hook: what it changed, and how to put it back
		u32 before;
		u32 original;
		u32 exit;         // where the game goes on after the function, when it is not where it came from
		u32 to;           // code that is no function of a script: the game goes straight there, and there is no lead
		s32 order;
		Entry* next;
		Lead* lead;
	};
}

namespace lua {
namespace {
	enum { CALLBACK, CALL, BRANCH, POINTER };

	// Saves every register in a Registers, calls the handler of the entry in r11, gives them all back and goes on
	// where pc says, which is where lr leads when nobody changes it.
	const u32 cEnter[] = {
		0x9421FE60, 0xBD810040, 0x90010010, 0x90410018, 0x9061001C, 0x90810020, 0x90A10024, 0x90C10028,
		0x90E1002C, 0x91010030, 0x91210034, 0x91410038, 0x9161003C, 0x7C0802A6, 0x900101A4, 0x90010094,
		0x9001009C, 0x7C0902A6, 0x90010098, 0x380101A0, 0x90010014, 0x7C000026, 0x90010090, 0xD80100A0, 0xD82100A8, 0xD84100B0, 0xD86100B8,
		0xD88100C0, 0xD8A100C8, 0xD8C100D0, 0xD8E100D8, 0xD90100E0, 0xD92100E8, 0xD94100F0, 0xD96100F8,
		0xD9810100, 0xD9A10108, 0xD9C10110, 0xD9E10118, 0xDA010120, 0xDA210128, 0xDA410130, 0xDA610138,
		0xDA810140, 0xDAA10148, 0xDAC10150, 0xDAE10158, 0xDB010160, 0xDB210168, 0xDB410170, 0xDB610178,
		0xDB810180, 0xDBA10188, 0xDBC10190, 0xDBE10198, 0x7D635B78, 0x38810010, 0x818B0000, 0x7D8903A6,
		0x4E800421, 0x80010090, 0x7C0FF120, 0x8001009C, 0x7C0903A6, 0x80010094, 0x7C0803A6, 0xC80100A0, 0xC82100A8, 0xC84100B0,
		0xC86100B8, 0xC88100C0, 0xC8A100C8, 0xC8C100D0, 0xC8E100D8, 0xC90100E0, 0xC92100E8, 0xC94100F0,
		0xC96100F8, 0xC9810100, 0xC9A10108, 0xC9C10110, 0xC9E10118, 0xCA010120, 0xCA210128, 0xCA410130,
		0xCA610138, 0xCA810140, 0xCAA10148, 0xCAC10150, 0xCAE10158, 0xCB010160, 0xCB210168, 0xCB410170,
		0xCB610178, 0xCB810180, 0xCBA10188, 0xCBC10190, 0xCBE10198, 0x80010010, 0x8061001C, 0x80810020,
		0x80A10024, 0x80C10028, 0x80E1002C, 0x81010030, 0x81210034, 0x81410038, 0x8161003C, 0xB9810040,
		0x382101A0, 0x4E800420
	};
	// Calls r3 with the registers in r4 and eight more values, in r5, on the stack.
	const u32 cCall[] = {
		0x9421FFB0, 0x7C0802A6, 0x90010054, 0x93E1004C, 0x7C9F2378, 0x7C6903A6, 0x80050000, 0x90010008,
		0x80050004, 0x9001000C, 0x80050008, 0x90010010, 0x8005000C, 0x90010014, 0x80050010, 0x90010018,
		0x80050014, 0x9001001C, 0x80050018, 0x90010020, 0x8005001C, 0x90010024, 0xC83F0098, 0xC85F00A0,
		0xC87F00A8, 0xC89F00B0, 0xC8BF00B8, 0xC8DF00C0, 0xC8FF00C8, 0xC91F00D0, 0x807F000C, 0x809F0010,
		0x80BF0014, 0x80DF0018, 0x80FF001C, 0x811F0020, 0x813F0024, 0x815F0028, 0x4CC63242, 0x4E800421,
		0x907F000C, 0x909F0010, 0xD83F0098, 0x80010054, 0x83E1004C, 0x7C0803A6, 0x38210050, 0x4E800020
	};
	typedef void (*CallFn)(u32 at, Registers* pRegs, const u32* pMore);

	Vm sMod;
	bool sModThere = false;
	Host* sHosts = NULL;
	Entry* sEntries = NULL;
	s32 sEntryCount = 0;
	s32 sOrder = 0;
	OSMutex sMutex;
	bool sMutexReady = false;
	struct Now {
		Entry* entry;
		Registers* regs;
	};
	Now sNow = { NULL, NULL };

	void turnOn() {
		if (!sMutexReady)
			OSInitMutex(&sMutex);
		sMutexReady = true;
		OSLockMutex(&sMutex);
	}

	bool inMemory(u32 at) { return (at >= 0x80000000 && at < 0x81800000) || (at >= 0x90000000 && at < 0x94000000); }

	void ready(u32 at, u32 size) {
		const u32 from = at & ~31;
		size = (at + size - from + 31) & ~31;
		DCStoreRange((void*)from, size);
		ICInvalidateRange((void*)from, size);
	}
	void writeCode(u32 at, u32 instruction) {
		*(u32*)at = instruction;
		ready(at, 4);
	}

	s32 write(Vm& m, Value* a, s32 size) {
		const u32 at = cpp::address(m, a[0]);
		if (at == 0)
			return FAILED;
		if (at & (size - 1))
			return m.fail(size == 4 ? "4 bytes begin at a multiple of 4" : "2 bytes begin at a multiple of 2");
		const u32 value = (u32)cpp::wrap(a[1].n);
		const bool any = a[2].tag != NUM;
		const u32 old = any ? 0 : (u32)cpp::wrap(a[2].n);
		if (size == 4 && (any || *(u32*)at == old))
			*(u32*)at = value;
		else if (size == 2 && (any || *(u16*)at == (u16)old))
			*(u16*)at = (u16)value;
		else if (size == 1 && (any || *(u8*)at == (u8)old))
			*(u8*)at = (u8)value;
		ready(at, size);
		return 0;
	}

	// Where a branch goes. 0: it is not one that can be followed.
	u32 targetOf(u32 at, u32 instruction) {
		if (instruction >> 26 != 18)
			return 0;
		const s32 way = (s32)(instruction << 6) >> 6 & ~3;
		return instruction & 2 ? (u32)way : at + way;
	}
	bool branchTo(u32 from, u32 to, bool link, u32* pInstruction) {
		const s32 way = (s32)(to - from);
		if (way < -0x2000000 || way >= 0x2000000)
			return false;
		*pInstruction = 0x48000000 | (way & 0x03FFFFFC) | (link ? 1 : 0);
		return true;
	}

	bool alive(const Entry& e, const Host& h) { return e.vm->mForever || h.actor == NULL || !MR::isDead((LiveActor*)h.actor); }

	// The function a script has for this place now.
	Value funcOf(const Entry& e, Host** ppHost) {
		if (e.kind == CALLBACK) {
			*ppHost = e.host;
			return e.func;
		}
		for (Host* p = e.vm->mForever ? sHosts : gWorld != NULL && &gWorld->mVm == e.vm ? gWorld->mVm.hosts() : NULL; p != NULL; p = p->next) {
			if (p->hooks.tag != TAB || !alive(e, *p))
				continue;
			const Value f = e.vm->get(p->hooks.t, number(e.id));
			if (f.tag != NIL) {
				*ppHost = p;
				return f;
			}
		}
		return nil();
	}

	void entered(Entry* pEntry, Registers* pRegs) {
		Entry& e = *pEntry;
		turnOn();
		Vm& m = *e.vm;
		Host* pHost = NULL;
		const u32 back = pRegs->pc;
		const Value f = funcOf(e, &pHost);
		bool ok = false;
		if (f.tag != NIL && !m.mEnded) {
			Block* const pBlocks = m.mBlocks;
			const Now before = sNow;
			m.mBlocks = NULL;
			sNow.entry = &e;
			sNow.regs = pRegs;
			Row row;
			row.regs = *pRegs;
			Value values[17];
			Value result = nil();
			s32 count = 0;
			s32 words = 0;
			s32 reals = 0;
			const u32* pMore = (const u32*)(pRegs->r[1] + 8);
			const u32 place = e.sign->byValue ? row.regs.r[3 + words++] : 0;
			if (e.self >= 0)
				values[count++] = cpp::typed(m, (void*)row.regs.r[3 + words++], e.self);
			for (s32 i = 0; i < e.sign->count; i++)
				cpp::read(m, row, words, reals, e.sign->args[i], pMore, &values[count++]);
			ok = m.ask(*pHost, f, values, count, &result);
			if (ok && !cpp::answer(m, *pRegs, *e.sign, result, place)) {
				m.complain();
				ok = false;
			}
			sNow = before;
			cpp::passed(m);
			m.mBlocks = pBlocks;
			if (!ok && e.kind != CALLBACK) // it would fail again each time: the game goes on with its own
				m.set(pHost->hooks.t, number(e.id), nil());
		}
		const u32 original = e.original;
		const u32 exit = e.exit;
		OSUnlockMutex(&sMutex);
		if (ok) {
			if (pRegs->pc == back)
				pRegs->pc = exit != 0 ? exit : pRegs->lr;
			return;
		}
		if (original != 0)
			pRegs->pc = original; // with everything as it was, also in the middle of a function
		else if (e.kind == CALLBACK) {
			pRegs->r[3] = 0;
			pRegs->f[1] = 0.0;
		}
	}

	// The few instructions that lead to an entry: they have to be in the module, since the console runs no code
	// from where the rest of the memory is, and a branch reaches 32 MB.
	bool lead(Entry& e) {
		for (s32 i = 0; i < cLeadCount; i++) {
			Lead& l = cLeads[i];
			if (l.code[0] != 0)
				continue;
			const u32 at = (u32)&e;
			l.code[0] = 0x3D600000 | at >> 16;      // lis r11, high part of the entry
			l.code[1] = 0x616B0000 | (at & 0xFFFF); // ori r11, r11, low part
			branchTo((u32)&l.code[2], (u32)cEnter, false, &l.code[2]);
			ready((u32)l.code, sizeof(l.code));
			e.lead = &l;
			return true;
		}
		return false;
	}

	// Without a sign it is no function of a script, and needs nothing that leads there.
	Entry* newEntry(Vm& m, u8 kind, Sign* pSign, s32 self) {
		Entry* p = (Entry*)m.take(sizeof(Entry));
		if (p == NULL)
			return NULL;
		memset(p, 0, sizeof(Entry));
		p->handler = entered;
		p->vm = &m;
		p->host = m.mTask != NULL ? m.mTask->owner : NULL;
		p->func = nil();
		p->sign = pSign;
		p->self = self;
		p->kind = kind;
		p->id = ++sEntryCount;
		if (pSign != NULL && !lead(*p)) {
			m.fail("too many functions of the scripts are in the hands of the game");
			return NULL;
		}
		p->next = sEntries;
		sEntries = p;
		return p;
	}

	s32 place(Vm& m, Entry& e) {
		if (e.original != 0 || e.before != 0)
			return 0;
		const u32 now = *(u32*)e.where;
		const u32 to = e.lead != NULL ? (u32)e.lead->code : e.to;
		u32* pWay = e.lead != NULL ? e.lead->way : NULL;
		u32 jump = to;
		if (e.kind != POINTER && !branchTo(e.where, to, e.kind == CALL, &jump))
			return m.fail("this place is too far from the module to jump there");
		if (pWay == NULL)
			e.original = 0;
		else if (e.kind == POINTER)
			e.original = now;
		else if (e.kind == CALL) {
			// In the place of anything but a call there is nothing to go back to: it runs instead of that instruction.
			if ((now & 1) != 0)
				e.original = targetOf(e.where, now);
		} else if (now >> 26 == 18 && (now & 1) == 0)
			e.original = targetOf(e.where, now);
		else if (now == 0x4E800020 || (now >> 26 != 16 && now >> 26 != 18 && now >> 26 != 19 && branchTo((u32)&pWay[1], e.where + 4, false, &pWay[1]))) {
			pWay[0] = now;
			ready((u32)pWay, 8);
			e.original = (u32)pWay;
		}
		e.before = now;
		e.order = sOrder++;
		writeCode(e.where, jump);
		return 0;
	}

	s32 hook(Vm& m, Value* a, u8 kind) {
		const u32 at = cpp::address(m, a[0]);
		if (at == 0)
			return FAILED;
		if (at & 3)
			return m.fail("an instruction begins at a multiple of 4");
		// An address in the place of what a function takes: the game goes there by itself.
		const u32 to = a[1].tag != STR ? cpp::address(m, a[1]) : 0;
		Sign* pSign = a[1].tag == STR ? cpp::sign(m, a[1]) : NULL;
		const u32 exit = a[3].tag != NIL ? cpp::address(m, a[3]) : 0;
		if ((to == 0 && pSign == NULL) || (exit == 0 && a[3].tag != NIL))
			return FAILED;
		Entry* p = sEntries;
		while (p != NULL && !(p->vm == &m && p->kind == kind && p->where == at && p->sign == pSign))
			p = p->next;
		if (to != 0) {
			if (p == NULL)
				p = newEntry(m, kind, NULL, -1);
			if (p == NULL)
				return FAILED;
			p->where = at;
			if (p->before != 0 && p->to != to) {
				writeCode(at, p->before);
				p->before = 0;
			}
			p->to = to;
			return place(m, *p);
		}
		if (p == NULL) {
			if (a[2].tag == NIL)
				return 0;
			p = newEntry(m, kind, pSign, -1);
			if (p == NULL)
				return FAILED;
			p->where = at;
		}
		p->exit = exit;
		Host& h = *m.mTask->owner;
		if (h.hooks.tag != TAB)
			h.hooks = table(m.newTable());
		m.set(h.hooks.t, number(p->id), a[2]);
		return a[2].tag == NIL ? 0 : place(m, *p);
	}

	void fireMods(s32 event, const Value* pValues, s32 count) {
		s32 i = 0;
		for (Host* p = sHosts; p != NULL && i < cModCount; p = p->next, i++) {
			const Mod& mod = *cMods[cModCount - 1 - i];
			if (p->env == NULL || mod.events[event] < 0 || sMod.busy(*p, event))
				continue;
			const Value f = p->env->slots[mod.events[event]];
			Task* pTask = f.tag == FUNC ? sMod.begin(*p, f, pValues, count, event) : NULL;
			if (pTask != NULL)
				sMod.run(pTask);
		}
	}
}
}

namespace lua {
	Turn::Turn(bool wait) : mTaken(true) {
		if (wait || !sMutexReady)
			turnOn();
		else
			mTaken = OSTryLockMutex(&sMutex) != 0;
	}
	Turn::~Turn() {
		if (mTaken)
			OSUnlockMutex(&sMutex);
	}

	Away::Away(Vm& m) : mVm(m), mTask(m.mTask), mBlocks(m.mBlocks), mEntry(sNow.entry), mRegs(sNow.regs), mLeft(m.mLeft), mNested(m.mNested), mLocks(sMutex.count) {
		for (s32 i = 0; i < mLocks; i++)
			OSUnlockMutex(&sMutex);
	}
	Away::~Away() {
		for (s32 i = 0; i < mLocks; i++)
			OSLockMutex(&sMutex);
		sNow.entry = (Entry*)mEntry;
		sNow.regs = (Registers*)mRegs;
		mVm.mNested = mNested;
		mVm.mLeft = mLeft;
		mVm.mBlocks = mBlocks;
		mVm.mTask = mTask;
	}

	Vm* modMachine() { return sModThere ? &sMod : NULL; }

	namespace port {
		void call(Vm& m, u32 at, Registers& rRegs, const u32* pMore) {
			Away away(m);
			((CallFn)(u32)cCall)(at, &rRegs, pMore);
		}

		void* raw(u32 size, void* pHeap, s32 align) {
			if (pHeap != NULL)
				return new ((JKRHeap*)pHeap, align) u8[size];
			return align != 0 ? new (align) u8[size] : new u8[size];
		}
		void free(void* p) { delete[] (u8*)p; }
	}

	namespace cpp {
		u32 symbol(Vm& m, const char* pName, u32 length) {
			Text line(m);
			line.add(pName, length);
			line.add('\0');
			for (const Symbol* p = cSymbols; p->name != NULL; p++)
				if (strcmp(p->name, line.mText) == 0) {
					if (p->address == 0)
						m.fail("nobody knows where \"%1\" is in the game of this region", line.mText);
					return p->address;
				}
			m.fail("\"%1\" is not written between quotes in any call of the scripts, and only those names are looked up", line.mText);
			return 0;
		}

		// A name with what is added to it, a number or an object. 0: it is not there, and the script stops.
		u32 address(Vm& m, const Value& v) {
			u32 at = v.tag == OBJ ? (u32)v.p : v.tag == NUM ? (u32)wrap(v.n) : 0;
			if (v.tag == STR) {
				const char* p = v.s->text;
				while (*p != 0 && *p != '+' && *p != '-' && *p != ' ')
					p++;
				at = symbol(m, v.s->text, p - v.s->text);
				if (at == 0)
					return 0;
				while (*p == ' ')
					p++;
				if (*p != 0) {
					const bool less = *p++ == '-';
					f64 more = 0.0;
					m.toNumber(m.string(p), &more);
					at = less ? at - (u32)more : at + (u32)more;
				}
			}
			if (!inMemory(at)) {
				char shown[16];
				snprintf(shown, sizeof(shown), "0x%08X", at);
				m.fail("%1 is not a place in the memory of the game", shown);
				return 0;
			}
			return at;
		}

		u32 callback(Vm& m, const Value& rFunc, Sign* pSign, s32 self) {
			for (const Entry* p = sEntries; p != NULL; p = p->next)
				if (p->vm == &m && p->kind == CALLBACK && p->func.p == rFunc.p && p->sign == pSign && p->self == self)
					return (u32)p->lead->code;
			Entry* p = newEntry(m, CALLBACK, pSign, self);
			if (p == NULL)
				return 0;
			p->func = rFunc;
			hold(m, rFunc);
			return (u32)p->lead->code;
		}

		// A pointer to a function that leads back to a script is that function again.
		Value madeHere(Vm& m, u32 at) {
			for (const Entry* p = sEntries; p != NULL; p = p->next)
				if (p->vm == &m && p->kind == CALLBACK && (u32)p->lead->code == at && p->self < 0)
					return p->func;
			return nil();
		}
	}

	// ---- The level ends: everything goes back as it was --------------------------------------------------

	void levelOver(Vm& m) {
		for (;;) {
			// The last one that was put goes first: two can be in the same place.
			Entry* pLast = NULL;
			for (Entry* p = sEntries; p != NULL; p = p->next)
				if (p->vm == &m && p->before != 0 && (pLast == NULL || p->order > pLast->order))
					pLast = p;
			if (pLast == NULL)
				break;
			writeCode(pLast->where, pLast->before);
			pLast->before = 0;
		}
		Entry** ppEntry = &sEntries;
		while (*ppEntry != NULL) {
			Entry* p = *ppEntry;
			if (p->vm != &m) {
				ppEntry = &p->next;
				continue;
			}
			if (p->lead != NULL)
				p->lead->code[0] = 0;
			*ppEntry = p->next;
		}
	}

	Guard::~Guard() {
		if (gWorld != NULL && &gWorld->mGuard == this) {
			if (sModThere) {
				Turn turn;
				fireMods(MOD_LEVEL_END, NULL, 0);
			}
			levelOver(gWorld->mVm);
			gWorld = NULL;
		}
	}

	// ---- The scripts of the mod --------------------------------------------------------------------------

	void startGame(void* pGame) {
		{
			Turn turn;
			sMod.init(cNatives, cNativeCount, cModules, cModuleCount, OSGetTick(), true);
			sModThere = sMod.mKept != NULL;
			if (sModThere)
				bringBack(sMod);
			for (s32 i = 0; i < cModCount && sModThere; i++) {
				Host* p = (Host*)sMod.take(sizeof(Host));
				if (p == NULL)
					break;
				memset(p, 0, sizeof(Host));
				p->mail = p->hooks = nil();
				p->env = sMod.open(cMods[i]->program, NULL);
				sMod.add(*p);
				sHosts = p;
				if (p->env == NULL)
					break;
				Func* pMain = sMod.newFunc(NULL, nil());
				pMain->proto = cMods[i]->program->protos;
				pMain->env = p->env;
				Task* pTask = sMod.begin(*p, func(pMain), NULL, 0, -1);
				if (pTask != NULL)
					sMod.run(pTask);
			}
		}
		init__10GameSystemFv(pGame);
	}

	void readyGame(void* pGame) {
		initAfterStationedResourceLoaded__10GameSystemFv(pGame);
		Turn turn;
		if (sModThere)
			fireMods(MOD_START, NULL, 0);
	}

	void updateGame(void* pGame) {
		update__10GameSystemFv(pGame);
		if (!sModThere)
			return;
		Turn turn(false); // a level that is loading may be in the machine, and wait for this thread
		if (!turn.mTaken)
			return;
		sMod.frame();
		if (gWorld != NULL && gWorld->mObjects == NULL) // nobody else moves it on
			gWorld->film();
		for (Host* p = sHosts; p != NULL; p = p->next)
			sMod.step(*p);
		const Value seconds = number(1.0 / 60.0);
		fireMods(MOD_UPDATE, &seconds, 1);
	}

	// The last moment of a level for new cameras. An object with a script has asked for its own already: this is
	// for the scripts of the mod, in a level without one.
	void closeCameras(void* pDirector) {
		if (sModThere) {
			Turn turn;
			World::get()->needCamera();
		}
		closeCreatingCameraChunk__14CameraDirectorFv(pDirector);
	}

	void startLevel(void* pScene) {
		start__9GameSceneFv(pScene);
		if (!sModThere)
			return;
		Turn turn;
		World::get();
		const Value name = sMod.string(MR::getCurrentStageName());
		fireMods(MOD_LEVEL_START, &name, 1);
	}

	// An object of the level whose class is in a script.
	NameObj* build(const char* pObject, const char* pName) {
		Turn turn;
		Host* pHost = sHosts;
		if (!sModThere || pHost == NULL)
			return NULL;
		const Value maker = cpp::maker(sMod, pObject);
		if (maker.tag == NIL) {
			OSReport("[Lua] No script has made \"%s\" with cpp.object\n", pObject);
			return NULL;
		}
		Value values[2];
		Value result = nil();
		values[0] = maker;
		values[1] = object(pName);
		static const Native cMake = { "cpp.object", cpp::making, "", "", NORMAL, false };
		Block* const pBlocks = sMod.mBlocks;
		sMod.mBlocks = NULL;
		const bool ok = sMod.ask(*pHost, func(sMod.newFunc(&cMake, nil())), values, 2, &result);
		cpp::passed(sMod);
		sMod.mBlocks = pBlocks;
		return ok && result.tag == OBJ ? (NameObj*)result.p : NULL;
	}

	// The game keeps the pointer for a while: the last ones that were given stay.
	const TVec3f* lasting(const Value& v) {
		static f32 sPlaces[16][3];
		static s32 sNext = 0;
		if (v.tag != VEC)
			return v.tag == OBJ ? (const TVec3f*)v.p : NULL;
		f32* p = sPlaces[sNext++ & 15];
		p[0] = v.xy[0];
		p[1] = v.xy[1];
		p[2] = v.z;
		return (const TVec3f*)p;
	}

	// ---- kamek, for the scripts --------------------------------------------------------------------------

	s32 kamek_write32(Vm& m, Value* a, s32 n) { return write(m, a, 4); }
	s32 kamek_write16(Vm& m, Value* a, s32 n) { return write(m, a, 2); }
	s32 kamek_write8(Vm& m, Value* a, s32 n) { return write(m, a, 1); }
	s32 kamek_writeFloat(Vm& m, Value* a, s32 n) {
		if (m.room(a, 3) == NULL)
			return FAILED;
		union { f32 x; u32 w; } u;
		u.x = (f32)a[1].n;
		a[1] = number(u.w);
		a[2] = nil();
		return write(m, a, 4);
	}
	s32 kamek_nop(Vm& m, Value* a, s32 n) {
		if (m.room(a, 3) == NULL)
			return FAILED;
		a[1] = number(1610612736.0); // 0x60000000
		a[2] = nil();
		return write(m, a, 4);
	}
	s32 kamek_read32(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		a[0] = number(at != 0 ? *(u32*)(at & ~3) : 0);
		return at != 0 ? 1 : FAILED;
	}
	s32 kamek_read16(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		a[0] = number(at != 0 ? *(u16*)(at & ~1) : 0);
		return at != 0 ? 1 : FAILED;
	}
	s32 kamek_read8(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		a[0] = number(at != 0 ? *(u8*)at : 0);
		return at != 0 ? 1 : FAILED;
	}
	s32 kamek_readFloat(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		a[0] = number(at != 0 ? *(f32*)(at & ~3) : 0.0f);
		return at != 0 ? 1 : FAILED;
	}
	s32 kamek_address(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		a[0] = number(at);
		return at != 0 ? 1 : FAILED;
	}
	// Machine code of the script. The editor made it from the text, and it is in the list by that text.
	s32 kamek_code(Vm& m, Value* a, s32 n) {
		for (const Symbol* p = cSymbols; p->name != NULL; p++)
			if (strcmp(p->name, a[0].s->text) == 0) {
				a[0] = number(p->address);
				return 1;
			}
		return m.fail("kamek.code knows only what is written between quotes in the call itself");
	}
	s32 kamek_call(Vm& m, Value* a, s32 n) { return hook(m, a, CALL); }
	s32 kamek_branch(Vm& m, Value* a, s32 n) { return hook(m, a, BRANCH); }
	s32 kamek_pointer(Vm& m, Value* a, s32 n) { return hook(m, a, POINTER); }
	s32 kamek_original(Vm& m, Value* a, s32 n) {
		if (sNow.entry == NULL || sNow.entry->vm != &m || sNow.entry->kind == CALLBACK)
			return m.fail("kamek.original works only inside a function given to kamek.call, kamek.branch or kamek.pointer");
		const Entry& e = *sNow.entry;
		if (e.original == 0 || e.exit != 0)
			return m.fail("the game had no function here");
		if (n > 0)
			return cpp::call(m, a, n, e.original, *e.sign, false);
		// Without values: with those the game gave.
		Registers regs = *sNow.regs;
		port::call(m, e.original, regs, (const u32*)(regs.r[1] + 8));
		Row row;
		row.regs = regs;
		s32 words = 0;
		s32 reals = 0;
		if (e.sign->result == T_VOID)
			return 0;
		if (e.sign->byValue)
			a[0] = cpp::typed(m, (void*)sNow.regs->r[3], e.sign->result);
		else
			cpp::read(m, row, words, reals, e.sign->result, NULL, a);
		return 1;
	}
	s32 kamek_run(Vm& m, Value* a, s32 n) {
		const u32 at = cpp::address(m, a[0]);
		Sign* pSign = at != 0 ? cpp::sign(m, a[1]) : NULL;
		if (pSign == NULL)
			return FAILED;
		const s32 got = cpp::call(m, a + 2, n - 2, at, *pSign, false);
		if (got == 1)
			a[0] = a[2];
		return got;
	}
	s32 kamek_registers(Vm& m, Value* a, s32 n) {
		if (sNow.regs == NULL || sNow.entry->vm != &m)
			return m.fail("kamek.registers works only while the game calls a function of the script");
		a[0] = cpp::registers(m, sNow.regs);
		return 1;
	}
}
