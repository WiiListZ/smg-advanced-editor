#include "LuaCpp.h"

namespace {
	// The same list, in the same order, as in the editor.
	enum Op {
		O_NIL, O_TRUE, O_FALSE, O_K, O_INT, O_POP, O_TOP, O_LGET, O_LSET, O_CNEW, O_CGET, O_CSET, O_UGET, O_UCGET, O_UCSET, O_EGET, O_ESET, O_SELF, O_LIB, O_CLOS,
		O_TABLE, O_GETF, O_GETI, O_SETF, O_SETI, O_KEEPF, O_KEEPI, O_KEEPA, O_KEEPL, O_PUTC, O_ADD, O_SUB, O_MUL, O_DIV, O_MOD, O_IDIV, O_POW, O_BAND, O_BOR, O_BXOR,
		O_SHL, O_SHR, O_UNM, O_BNOT, O_NOT, O_LEN, O_CAT, O_EQ, O_NE, O_LT, O_LE, O_GT, O_GE, O_JMP, O_JF, O_JT, O_JFK, O_JTK, O_CALL, O_NCALL, O_SELFM, O_TAIL, O_RET,
		O_DOTS, O_FPREP, O_FLOOP, O_GCALL, O_GTEST, O_CLOSE
	};
	enum FrameKind { F_LUA, F_PCALL, F_FAILED, F_TRUTH, F_NEGATE, F_TEXT, F_MODULE, F_HOST, F_PLAIN };

	const s32 BUDGET = 300000;  // jumps back and calls in one go, before a script is stopped
	const s32 DEEP = 200;       // functions inside one another
	const s32 TALL = 60000;     // values of one stack
	const u32 CHUNK = 0x8000;
	const s32 SPARE = 6; // the list of mBig with pieces of that size

	const char* const cEvents[] = { "__add", "__sub", "__mul", "__div", "__mod", "__idiv", "__pow", "__band", "__bor", "__bxor", "__shl", "__shr", "__unm", "__bnot", "__index", "__newindex", "__call", "__eq", "__lt", "__le", "__len", "__concat", "__tostring", "__name", "__pairs", "__metatable", "__close" };
	const char* const cSigns[] = { "+", "-", "*", "/", "%", "//", "^", "&", "|", "~", "<<", ">>", "-", "~" };

	const char* said(const lua::Value& v) {
		switch (v.tag) {
		case lua::NIL: return "nothing (nil)";
		case lua::BOOL: return "true or false";
		case lua::NUM: return "a number";
		case lua::STR: return "a text";
		case lua::VEC: return "a vec";
		case lua::TAB: return "a table";
		case lua::FUNC: return "a function";
		case lua::THREAD: return "a coroutine";
		}
		return "an object";
	}

	bool same(const lua::Value& a, const lua::Value& b) {
		if (a.tag != b.tag)
			return false;
		switch (a.tag) {
		case lua::NIL: return true;
		case lua::BOOL: return a.b == b.b;
		case lua::NUM: return a.n == b.n;
		case lua::VEC: return a.xy[0] == b.xy[0] && a.xy[1] == b.xy[1] && a.z == b.z;
		}
		return a.p == b.p;
	}

	s32 compareText(const lua::Str* a, const lua::Str* b) {
		const u32 n = a->length < b->length ? a->length : b->length;
		const s32 d = memcmp(a->text, b->text, n);
		return d != 0 ? d : a->length < b->length ? -1 : a->length > b->length ? 1 : 0;
	}

	bool isWhole(f64 n) {
		return n == ::floor(n) && n - n == 0.0;
	}

	// Whole numbers have 64 bits. They are worked on in two halves.
	struct Bits {
		u32 hi;
		u32 lo;
	};
	u32 half(f64 n) {
		return n >= 2147483648.0 ? (u32)(s32)(n - 2147483648.0) + 0x80000000 : (u32)(s32)n;
	}
	Bits negated(Bits b) {
		b.lo = ~b.lo + 1;
		b.hi = ~b.hi + (b.lo == 0 ? 1 : 0);
		return b;
	}
	Bits toBits(f64 n) {
		const bool below = n < 0.0;
		f64 size = below ? -n : n;
		Bits b;
		if (size >= 18446744073709551616.0)
			size = ::fmod(size, 18446744073709551616.0);
		b.hi = half(::floor(size / 4294967296.0));
		b.lo = half(size - (f64)b.hi * 4294967296.0);
		return below ? negated(b) : b;
	}
	f64 fromBits(Bits b) {
		const bool below = (b.hi & 0x80000000) != 0;
		if (below)
			b = negated(b);
		const f64 n = (f64)b.hi * 4294967296.0 + (f64)b.lo;
		return below ? -n : n;
	}
	Bits shifted(Bits b, f64 by) { // to the left; to the right when negative
		Bits r;
		r.hi = r.lo = 0;
		if (by <= -64.0 || by >= 64.0)
			return r;
		const s32 n = (s32)by;
		if (n == 0)
			return b;
		if (n >= 32)
			r.hi = b.lo << (n - 32);
		else if (n > 0) {
			r.hi = b.hi << n | b.lo >> (32 - n);
			r.lo = b.lo << n;
		} else if (n <= -32)
			r.lo = b.hi >> (-n - 32);
		else {
			r.lo = b.lo >> -n | b.hi << (32 + n);
			r.hi = b.hi >> -n;
		}
		return r;
	}

	f64 arithmetic(s32 op, f64 a, f64 b) {
		switch (op) {
		case lua::Vm::ADD: return a + b;
		case lua::Vm::SUB: return a - b;
		case lua::Vm::MUL: return a * b;
		case lua::Vm::DIV: return a / b;
		case lua::Vm::MOD: {
			if (a - a == 0.0 && b != 0.0 && b - b != 0.0 && b == b) // by something without end
				return (a >= 0.0) == (b > 0.0) || a == 0.0 ? a : b;
			if (b == 0.0)
				return (a - a) / b;
			const f64 r = ::fmod(a, b);
			return r != 0.0 && (r < 0.0) != (b < 0.0) ? r + b : r;
		}
		case lua::Vm::IDIV: return ::floor(a / b);
		}
		return ::pow(a, b);
	}

	u32 hashOf(const char* pText, u32 length) {
		u32 h = 0x811C9DC5 ^ length;
		for (u32 i = 0; i < length; i++)
			h = (h ^ (u8)pText[i]) * 0x01000193;
		return h;
	}

	// One value of "place:vec, how:smooth|steady=smooth".
	struct Part {
		const char* name;
		u32 nameLength;
		const char* kind;
		u32 kindLength;
		const char* usual; // NULL when it cannot be missing
		u32 usualLength;
	};
	bool part(const char* p, s32 which, Part* pPart) {
		for (s32 i = 0; *p != 0; i++) {
			const char* pEnd = p;
			while (*pEnd != 0 && !(pEnd[0] == ',' && pEnd[1] == ' '))
				pEnd++;
			if (i == which) {
				const char* c = p;
				while (c < pEnd && *c != ':')
					c++;
				pPart->name = p;
				pPart->nameLength = c - p;
				if (c < pEnd)
					c++;
				pPart->kind = c;
				while (c < pEnd && *c != '=')
					c++;
				pPart->kindLength = c - pPart->kind;
				pPart->usual = c < pEnd ? c + 1 : NULL;
				pPart->usualLength = c < pEnd ? pEnd - c - 1 : 0;
				return true;
			}
			p = *pEnd != 0 ? pEnd + 2 : pEnd;
		}
		return false;
	}
	s32 wordIn(const Part& rPart, const char* pWord, u32 length) {
		const char* p = rPart.kind;
		const char* const pEnd = p + rPart.kindLength;
		for (s32 i = 0; p <= pEnd; i++) {
			const char* q = p;
			while (q < pEnd && *q != '|')
				q++;
			if ((u32)(q - p) == length && memcmp(p, pWord, length) == 0)
				return i;
			p = q + 1;
		}
		return -1;
	}
}

namespace lua {
	// ---- Memory ----------------------------------------------------------------------------------------

	void* Vm::take(u32 size) {
		void** ppList;
		if (size <= 256) {
			const u32 which = size == 0 ? 1 : (size + 15) >> 4;
			size = which << 4;
			ppList = &mFree[which];
		} else {
			u32 which = 0;
			u32 room = 512;
			while (room < size) {
				room <<= 1;
				which++;
			}
			if (which >= 20)
				return NULL;
			size = room;
			ppList = &mBig[which];
		}
		if (*ppList != NULL) {
			void* p = *ppList;
			*ppList = *(void**)p;
			mUsed += size;
			return p;
		}
		if (size > CHUNK / 4) {
			void* p = port::memory(*this, size);
			if (p == NULL)
				mStarved = mFull = true;
			else {
				mUsed += size;
				mTaken += size;
			}
			return p;
		}
		if (mChunkLeft < size) {
			u8* p = (u8*)port::memory(*this, CHUNK);
			if (p == NULL) {
				mStarved = mFull = true;
				p = mSpare;
				mSpare = NULL;
				if (p == NULL)
					return NULL;
			} else
				mTaken += CHUNK;
			// What is left of the old piece still serves for small things.
			while (mChunkLeft >= 16) {
				u32 rest = mChunkLeft > 256 ? 256 : mChunkLeft & ~15;
				void** pRest = (void**)mChunk;
				*pRest = mFree[rest >> 4];
				mFree[rest >> 4] = pRest;
				mChunk += rest;
				mChunkLeft -= rest;
			}
			mChunk = p;
			mChunkLeft = CHUNK;
		}
		void* p = mChunk;
		mChunk += size;
		mChunkLeft -= size;
		mUsed += size;
		return p;
	}

	void Vm::back(void* p, u32 size) {
		if (p == NULL)
			return;
		void** ppList;
		if (size <= 256) {
			const u32 which = size == 0 ? 1 : (size + 15) >> 4;
			size = which << 4;
			ppList = &mFree[which];
		} else {
			u32 which = 0;
			u32 room = 512;
			while (room < size) {
				room <<= 1;
				which++;
			}
			size = room;
			ppList = &mBig[which];
		}
		*(void**)p = *ppList;
		*ppList = p;
		mUsed -= size;
	}

	void* Vm::fresh(u32 size, u8 kind) {
		Thing* p = (Thing*)take(size);
		if (p == NULL) {
			// Nothing at all is left. The scripts end at the next step; until then these places serve everything.
			static f64 cLast[CELL + 1][16];
			mEnded = true;
			memset(cLast[kind], 0, sizeof(cLast[kind]));
			p = (Thing*)cLast[kind];
			p->kind = kind;
			return p;
		}
		memset(p, 0, size);
		p->kind = kind;
		if (kind != STR) {
			p->next = mThings;
			mThings = p;
		}
		return p;
	}

	Str* Vm::str(const char* pText, u32 length) {
		const u32 hash = hashOf(pText, length);
		for (Str* s = mStrings[hash & mStringMask]; s != NULL; s = s->chain)
			if (s->hash == hash && s->length == length && memcmp(s->text, pText, length) == 0)
				return s;
		if (sizeof(Str) + length > 0x40000)
			length = 0;
		Str* s = (Str*)fresh(sizeof(Str) + length, STR);
		if (mEnded)
			return s;
		s->hash = hash;
		s->length = length;
		memcpy(s->text, pText, length);
		s->text[length] = 0;
		if (mStringCount > mStringMask) {
			const u32 count = (mStringMask + 1) * 2;
			Str** ppNew = (Str**)take(count * sizeof(Str*));
			if (ppNew != NULL) {
				memset(ppNew, 0, count * sizeof(Str*));
				for (u32 i = 0; i <= mStringMask; i++)
					for (Str* p = mStrings[i]; p != NULL;) {
						Str* pNext = p->chain;
						p->chain = ppNew[p->hash & (count - 1)];
						ppNew[p->hash & (count - 1)] = p;
						p = pNext;
					}
				back(mStrings, (mStringMask + 1) * sizeof(Str*));
				mStrings = ppNew;
				mStringMask = count - 1;
			}
		}
		s->chain = mStrings[hash & mStringMask];
		mStrings[hash & mStringMask] = s;
		mStringCount++;
		return s;
	}

	Value Vm::string(const char* pText) { return pText != NULL ? text(str(pText, strlen(pText))) : nil(); }

	const char* Vm::keep(const Value& rText) {
		if (rText.tag != STR)
			return NULL;
		rText.s->kept = 1;
		return rText.s->text;
	}

	Table* Vm::newTable() { return (Table*)fresh(sizeof(Table), TAB); }

	Func* Vm::newFunc(const Native* pNative, const Value& rBound) {
		Func* f = (Func*)fresh(sizeof(Func), FUNC);
		f->native = pNative;
		f->bound = rBound;
		return f;
	}

	Thread* Vm::newThread() {
		Thread* t = (Thread*)fresh(sizeof(Thread), THREAD);
		t->room = 64;
		t->stack = (Value*)take(t->room * sizeof(Value));
		t->frameRoom = 4;
		t->frames = (Frame*)take(t->frameRoom * sizeof(Frame));
		if (t->stack == NULL || t->frames == NULL) {
			mEnded = true;
			t->room = t->frameRoom = 0;
		}
		t->status = SUSPENDED;
		return t;
	}

	// Events begin and end all the time: the threads they leave are used again, until the next cleaning.
	Thread* Vm::idle() {
		Thread* t = mIdle;
		if (t == NULL)
			return newThread();
		mIdle = t->parent;
		t->parent = NULL;
		return t;
	}

	void Vm::rest(Thread* t) {
		t->task = NULL;
		t->status = DEAD;
		if (t->shown || t->room == 0 || t->room > 256)
			return;
		memset(t->stack, 0, t->room * sizeof(Value));
		t->sp = t->depth = t->at = t->want = t->hosts = 0;
		t->pending = t->wrapped = false;
		t->parent = mIdle;
		mIdle = t;
	}

	bool Vm::grow(Thread* t, s32 top) {
		if (top <= t->room)
			return true;
		s32 room = t->room;
		while (room < top)
			room *= 2;
		Value* pNew = room <= TALL ? (Value*)take(room * sizeof(Value)) : NULL;
		if (pNew == NULL) {
			fail(room > TALL ? "too many values at once" : "not enough memory");
			return false;
		}
		memcpy(pNew, t->stack, t->sp * sizeof(Value));
		memset(pNew + t->sp, 0, (room - t->sp) * sizeof(Value));
		back(t->stack, t->room * sizeof(Value));
		t->stack = pNew;
		t->room = room;
		return true;
	}

	Value* Vm::room(Value*& rA, s32 count) {
		Thread* t = mTask->now;
		const s32 at = rA - t->stack;
		if (at >= 0 && at < t->room) {
			const s32 sp = t->sp;
			if (at + count + 8 > t->room) {
				t->sp = t->room;
				const bool ok = grow(t, at + count + 8);
				t->sp = sp;
				if (!ok)
					return NULL;
			}
			rA = t->stack + at;
		}
		return rA;
	}

	void Vm::mark(Thing* p) {
		if (p == NULL || p->marked)
			return;
		p->marked = 1;
		if (p->kind == STR)
			return;
		if (mGrayCount == mGrayRoom) {
			const s32 room = mGrayRoom * 2;
			Thing** ppNew = (Thing**)take(room * sizeof(Thing*));
			if (ppNew == NULL) {
				mGrayLost = true;
				return;
			}
			memcpy(ppNew, mGray, mGrayCount * sizeof(Thing*));
			back(mGray, mGrayRoom * sizeof(Thing*));
			mGray = ppNew;
			mGrayRoom = room;
		}
		mGray[mGrayCount++] = p;
	}

	void Vm::mark(const Value& v) {
		if (v.tag == STR || v.tag == TAB || v.tag == FUNC || v.tag == THREAD || v.tag == CELL)
			mark((Thing*)v.p);
	}

	void Vm::trace(Thing* p) {
		switch (p->kind) {
		case TAB: {
			Table* t = (Table*)p;
			for (s32 i = 0; i < t->count; i++)
				mark(t->list[i]);
			for (s32 i = 0; i < t->used; i++) {
				mark(t->nodes[i].key);
				mark(t->nodes[i].value);
			}
			mark(t->meta);
			break;
		}
		case FUNC: {
			Func* f = (Func*)p;
			mark(f->bound);
			if (f->proto != NULL)
				for (s32 i = 0; i < f->proto->upCount; i++)
					mark(f->ups[i]);
			break;
		}
		case CELL:
			mark(((Cell*)p)->v);
			break;
		case THREAD: {
			Thread* t = (Thread*)p;
			for (s32 i = 0; i < t->sp; i++)
				mark(t->stack[i]);
			for (s32 i = 0; i < t->depth; i++) {
				mark(t->frames[i].func);
				if (t->frames[i].kind != F_HOST && t->frames[i].kind != F_MODULE)
					mark(t->frames[i].handler);
			}
			mark(t->parent);
			break;
		}
		}
	}

	void Vm::release(Thing* p) {
		switch (p->kind) {
		case TAB: {
			Table* t = (Table*)p;
			back(t->list, t->room * sizeof(Value));
			back(t->nodes, t->nodeRoom * sizeof(Node));
			back(t->index, (t->mask + 1) * sizeof(u32));
			back(t, sizeof(Table));
			break;
		}
		case FUNC: {
			Func* f = (Func*)p;
			back(f, sizeof(Func) + (f->proto != NULL && f->proto->upCount > 1 ? (f->proto->upCount - 1) * sizeof(Value) : 0));
			break;
		}
		case CELL:
			back(p, sizeof(Cell));
			break;
		case THREAD: {
			Thread* t = (Thread*)p;
			back(t->stack, t->room * sizeof(Value));
			back(t->frames, t->frameRoom * sizeof(Frame));
			back(t, sizeof(Thread));
			break;
		}
		}
	}

	void Vm::sweep() {
		Thing** ppThing = &mThings;
		while (*ppThing != NULL) {
			Thing* p = *ppThing;
			if (p->marked) {
				p->marked = 0;
				ppThing = &p->next;
			} else {
				*ppThing = p->next;
				release(p);
			}
		}
		for (u32 i = 0; i <= mStringMask; i++) {
			Str** ppStr = &mStrings[i];
			while (*ppStr != NULL) {
				Str* s = *ppStr;
				if (s->marked || s->kept) {
					s->marked = 0;
					ppStr = &s->chain;
				} else {
					*ppStr = s->chain;
					mStringCount--;
					back(s, sizeof(Str) + s->length);
				}
			}
		}
	}

	// Everything that can still be reached stays. Between two frames only, when no script is running.
	void Vm::clean() {
		mGrayCount = 0;
		mGrayLost = false;
		mIdle = NULL;
		mark(mShared);
		mark(mKept);
		mark(mFields);
		mark(mError);
		cpp::mark(*this);
		for (s32 i = 0; i < mLibCount; i++)
			mark(mLibs[i]);
		for (s32 i = 0; i < mNativeCount; i++)
			mark(mFuncs[i]);
		for (s32 i = 0; i < mModuleCount; i++)
			mark(mModules[i].value);
		for (Linked* p = mLinked; p != NULL; p = p->next)
			for (s32 i = 0; i < p->program->constCount; i++)
				mark(p->consts[i]);
		for (Env* p = mEnvs; p != NULL; p = p->next) {
			for (s32 i = 0; i < p->program->slots; i++)
				mark(p->slots[i]);
			mark(p->args);
			mark(p->globals);
		}
		for (Host* p = mHosts; p != NULL; p = p->next) {
			mark(p->mail);
			mark(p->hooks);
			for (Task* q = p->tasks; q != NULL; q = q->next) {
				mark(q->main);
				mark(q->now);
				mark(q->wait.test);
			}
		}
		for (;;) {
			while (mGrayCount > 0)
				trace(mGray[--mGrayCount]);
			if (!mGrayLost)
				break;
			mGrayLost = false;
			for (Thing* p = mThings; p != NULL; p = p->next)
				if (p->marked)
					trace(p);
		}
		sweep();
		if (mSpare == NULL)
			mSpare = (u8*)port::memory(*this, CHUNK);
		if (mSpare == NULL && mBig[SPARE] != NULL) {
			mSpare = (u8*)mBig[SPARE];
			mBig[SPARE] = *(void**)mSpare;
		}
		mStarved = false;
		mNext = mUsed + (mUsed < 0x10000 ? 0x10000 : mUsed);
		// With nothing more to come from the level, what is here has to do: it is cleaned before it is over.
		if (mFull && mNext > mTaken - mTaken / 4)
			mNext = mTaken - mTaken / 4 > mUsed + 0x1000 ? mTaken - mTaken / 4 : mUsed + 0x1000;
		// The scripts of the mod know from the start how much they have: they never come to the end of it.
		const u32 room = port::room(*this);
		if (room != 0 && mNext > (mUsed + room) / 2)
			mNext = (mUsed + room) / 2;
	}

	void Vm::frame() {
		mFrame++;
		if (mInside == 0 && (mUsed >= mNext || mStarved))
			clean();
	}

	// ---- Tables ----------------------------------------------------------------------------------------

	u32 Vm::slot(Table* t, const Value& rKey) {
		u32 h;
		switch (rKey.tag) {
		case STR: h = rKey.s->hash; break;
		case NUM: {
			union { f64 n; u32 w[2]; } u;
			u.n = rKey.n;
			h = u.w[0] * 31 + u.w[1];
			break;
		}
		case VEC: {
			union { f32 f[3]; u32 w[3]; } u;
			u.f[0] = rKey.xy[0] + 0.0f;
			u.f[1] = rKey.xy[1] + 0.0f;
			u.f[2] = rKey.z + 0.0f;
			h = u.w[0] * 31 + u.w[1] * 17 + u.w[2];
			break;
		}
		case BOOL: h = rKey.b; break;
		default: h = (u32)(size_t)rKey.p >> 4; break;
		}
		h *= 0x9E3779B1;
		u32 i = (h ^ h >> 15) & t->mask;
		while (t->index[i] != 0 && !same(t->nodes[t->index[i] - 1].key, rKey))
			i = (i + 1) & t->mask;
		return i;
	}

	Value Vm::get(Table* t, const Value& rKey) {
		if (rKey.tag == NUM && rKey.n >= 1.0 && rKey.n <= (f64)t->count) {
			const s32 i = (s32)rKey.n;
			if ((f64)i == rKey.n)
				return t->list[i - 1];
		}
		if (t->index == NULL)
			return nil();
		const u32 at = t->index[slot(t, rKey)];
		return at != 0 ? t->nodes[at - 1].value : nil();
	}
	Value Vm::get(Table* t, const char* pKey) { return get(t, string(pKey)); }

	void Vm::rebuild(Table* t) {
		const s32 wanted = t->live * 2 > t->used ? t->nodeRoom * 2 : t->nodeRoom;
		const s32 room = wanted < 4 ? 4 : wanted;
		const u32 slots = room * 2;
		Node* pNew = (Node*)take(room * sizeof(Node));
		u32* pIndex = (u32*)take(slots * sizeof(u32));
		if (pNew == NULL || pIndex == NULL) {
			back(pNew, room * sizeof(Node));
			back(pIndex, slots * sizeof(u32));
			mStarved = true;
			return;
		}
		s32 n = 0;
		for (s32 i = 0; i < t->used; i++)
			if (t->nodes[i].value.tag != NIL)
				pNew[n++] = t->nodes[i];
		back(t->nodes, t->nodeRoom * sizeof(Node));
		back(t->index, (t->mask + 1) * sizeof(u32));
		memset(pIndex, 0, slots * sizeof(u32));
		t->nodes = pNew;
		t->nodeRoom = room;
		t->index = pIndex;
		t->mask = slots - 1;
		t->used = n;
		for (s32 i = 0; i < n; i++)
			t->index[slot(t, t->nodes[i].key)] = i + 1;
	}

	void Vm::put(Table* t, const Value& rKey, const Value& rValue) {
		Value key = rKey;
		if (key.tag == NUM)
			key.n = key.n + 0.0;
		if (t->index != NULL) {
			const u32 at = t->index[slot(t, key)];
			if (at != 0) {
				Node& rNode = t->nodes[at - 1];
				if ((rNode.value.tag == NIL) != (rValue.tag == NIL))
					t->live += rValue.tag == NIL ? -1 : 1;
				rNode.value = rValue;
				return;
			}
		}
		if (rValue.tag == NIL)
			return;
		if (t->used >= t->nodeRoom) {
			rebuild(t);
			if (t->used >= t->nodeRoom)
				return;
		}
		t->index[slot(t, key)] = t->used + 1;
		t->nodes[t->used].key = key;
		t->nodes[t->used].value = rValue;
		t->used++;
		t->live++;
	}

	void Vm::set(Table* t, const Value& rKey, const Value& rValue) {
		if (rKey.tag == NUM && rKey.n >= 1.0 && rKey.n <= (f64)(t->count + 1)) {
			const s32 i = (s32)rKey.n;
			if ((f64)i == rKey.n) {
				if (i <= t->count) {
					t->list[i - 1] = rValue;
					if (rValue.tag == NIL && i == t->count)
						while (t->count > 0 && t->list[t->count - 1].tag == NIL)
							t->count--;
					return;
				}
				if (rValue.tag == NIL) {
					put(t, rKey, rValue);
					return;
				}
				const Value value = rValue;
				if (t->count == t->room) {
					const s32 room = t->room < 4 ? 4 : t->room * 2;
					Value* pNew = (Value*)take(room * sizeof(Value));
					if (pNew == NULL)
						return;
					memcpy(pNew, t->list, t->count * sizeof(Value));
					back(t->list, t->room * sizeof(Value));
					t->list = pNew;
					t->room = room;
				}
				t->list[t->count++] = value;
				if (t->index != NULL && t->live > 0) {
					put(t, rKey, nil());
					// What came before its turn joins the list now.
					for (;;) {
						const u32 at = t->index[slot(t, number(t->count + 1))];
						if (at == 0 || t->nodes[at - 1].value.tag == NIL || t->count == t->room)
							break;
						t->list[t->count++] = t->nodes[at - 1].value;
						t->nodes[at - 1].value = nil();
						t->live--;
					}
				}
				return;
			}
		}
		put(t, rKey, rValue);
		if (t->type != 0 && rValue.tag == FUNC)
			cpp::defined(*this, t->type - 1, rKey, rValue);
	}
	void Vm::set(Table* t, const char* pKey, const Value& rValue) { set(t, string(pKey), rValue); }

	bool Vm::after(Table* t, const Value& rKey, Value* pPair) {
		s32 i = 0;
		if (rKey.tag != NIL) {
			if (rKey.tag == NUM && rKey.n >= 1.0 && rKey.n <= (f64)t->count && isWhole(rKey.n))
				i = (s32)rKey.n;
			else {
				const u32 at = t->index != NULL ? t->index[slot(t, rKey)] : 0;
				i = at != 0 ? t->count + (s32)at : t->count;
			}
		}
		for (; i < t->count; i++)
			if (t->list[i].tag != NIL) {
				pPair[0] = number(i + 1);
				pPair[1] = t->list[i];
				return true;
			}
		for (s32 n = i - t->count; n < t->used; n++)
			if (t->nodes[n].value.tag != NIL) {
				pPair[0] = t->nodes[n].key;
				pPair[1] = t->nodes[n].value;
				return true;
			}
		return false;
	}

	Table* Vm::fields(void* pObject) {
		const Value key = object(pObject);
		Value v = get(mFields, key);
		if (v.tag != TAB) {
			v = table(newTable());
			set(mFields, key, v);
		}
		return v.t;
	}

	// ---- Texts -----------------------------------------------------------------------------------------

	Text::Text(Vm& rVm) : mText(mShort), mLength(0), mRoom(sizeof(mShort)), mVm(rVm) {
	}
	Text::~Text() {
		if (mText != mShort)
			mVm.back(mText, mRoom);
	}
	void Text::add(const char* pText, u32 length) {
		if (mLength + length > mRoom) {
			u32 room = mRoom * 2;
			while (room < mLength + length)
				room *= 2;
			char* pNew = (char*)mVm.take(room);
			if (pNew == NULL)
				return;
			memcpy(pNew, mText, mLength);
			if (mText != mShort)
				mVm.back(mText, mRoom);
			mText = pNew;
			mRoom = room;
		}
		memcpy(mText + mLength, pText, length);
		mLength += length;
	}
	void Text::add(const char* pText) { add(pText, strlen(pText)); }
	void Text::add(const Value& rValue) { mVm.write(*this, rValue); }
	Value Text::done() { return text(mVm.str(mText, mLength)); }

	void Vm::write(Text& rText, const Value& v) {
		char buffer[64];
		switch (v.tag) {
		case NIL: rText.add("nil"); return;
		case BOOL: rText.add(v.b ? "true" : "false"); return;
		case STR: rText.add(v.s->text, v.s->length); return;
		case NUM:
			if (v.n != v.n)
				rText.add("nan");
			else if (v.n - v.n != 0.0)
				rText.add(v.n > 0.0 ? "inf" : "-inf");
			else {
				if (v.n < 2147483648.0 && v.n > -2147483648.0 && (f64)(s32)v.n == v.n) {
					// Most of them: without the game's own way of writing numbers, which is slow.
					const s32 n = (s32)v.n;
					u32 left = n < 0 ? -(u32)n : n;
					char* p = buffer + sizeof(buffer);
					do {
						const u32 next = left / 10;
						*--p = '0' + (left - next * 10);
						left = next;
					} while (left);
					if (n < 0)
						*--p = '-';
					rText.add(p, buffer + sizeof(buffer) - p);
					return;
				}
				if (isWhole(v.n) && v.n < 1e15 && v.n > -1e15)
					snprintf(buffer, sizeof(buffer), "%.0f", v.n + 0.0);
				else
					snprintf(buffer, sizeof(buffer), "%.7g", v.n);
				rText.add(buffer);
			}
			return;
		case VEC:
			rText.add('(');
			write(rText, number(v.xy[0]));
			rText.add(", ");
			write(rText, number(v.xy[1]));
			rText.add(", ");
			write(rText, number(v.z));
			rText.add(')');
			return;
		case OBJ:
			if (v.z >= TYPES)
				cpp::write(*this, rText, v);
			else
				write(rText, look(v, string("name"), &mError, NULL) == OK && mError.tag == STR ? mError : string("object"));
			return;
		case FUNC:
			rText.add("function: ");
			rText.add(v.f->proto != NULL ? v.f->proto->name : v.f->native->key);
			return;
		}
		snprintf(buffer, sizeof(buffer), "%s: %08X", v.tag == TAB ? "table" : "thread", (u32)(size_t)v.p);
		rText.add(buffer);
	}

	s32 Vm::shown(const Value& v, Value* pText) {
		Value f = meta(v, mEvents[TOTEXT]);
		if (f.tag != NIL) {
			if (invoke(f, &v, 1, pText) < 0)
				return FAILED;
			return pText->tag == STR ? OK : fail("__tostring must give back a text");
		}
		Text line(*this);
		const Value name = meta(v, mEvents[NAME]);
		if (name.tag == STR) {
			char buffer[16];
			snprintf(buffer, sizeof(buffer), ": %08X", (u32)(size_t)v.p);
			line.add(name);
			line.add(buffer);
		} else
			write(line, v);
		*pText = line.done();
		return OK;
	}

	bool Vm::toNumber(const Value& v, f64* pNumber) {
		if (v.tag == NUM) {
			*pNumber = v.n;
			return true;
		}
		if (v.tag != STR)
			return false;
		const char* p = v.s->text;
		const char* pEnd = p + v.s->length;
		while (p < pEnd && (*p == ' ' || (*p >= 9 && *p <= 13)))
			p++;
		while (pEnd > p && (pEnd[-1] == ' ' || (pEnd[-1] >= 9 && pEnd[-1] <= 13)))
			pEnd--;
		const bool below = p < pEnd && *p == '-';
		if (p < pEnd && (*p == '-' || *p == '+'))
			p++;
		f64 n = 0.0;
		s32 digits = 0;
		s32 power = 0;
		const bool hex = pEnd - p > 1 && p[0] == '0' && (p[1] == 'x' || p[1] == 'X');
		if (hex)
			p += 2;
		const f64 base = hex ? 16.0 : 10.0;
		for (bool dot = false; p < pEnd; p++) {
			const char c = *p;
			s32 d;
			if (c == '.') {
				if (dot)
					return false;
				dot = true;
				continue;
			}
			if (c >= '0' && c <= '9')
				d = c - '0';
			else if (hex && ((c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')))
				d = (c | 32) - 'a' + 10;
			else
				break;
			if (n < 1e17) {
				n = n * base + d;
				if (dot)
					power--;
			} else if (!dot)
				power++;
			digits++;
		}
		if (digits == 0)
			return false;
		s32 two = hex ? power * 4 : 0;
		if (p < pEnd && (hex ? (*p | 32) == 'p' : (*p | 32) == 'e')) {
			p++;
			const bool less = p < pEnd && *p == '-';
			if (p < pEnd && (*p == '-' || *p == '+'))
				p++;
			if (p == pEnd)
				return false;
			s32 e = 0;
			for (; p < pEnd && *p >= '0' && *p <= '9'; p++)
				if (e < 100000)
					e = e * 10 + *p - '0';
			if (hex)
				two += less ? -e : e;
			else
				power += less ? -e : e;
		}
		if (p != pEnd)
			return false;
		if (hex)
			n = ::ldexp(n, two);
		else if (power < 0) {
			if (power < -300) {
				n /= 1e300;
				power += 300;
			}
			n /= ::pow(10.0, -power);
		} else if (power > 0)
			n *= ::pow(10.0, power);
		*pNumber = below ? -n : n;
		return true;
	}

	const wchar_t* Vm::wide(const Value& rText) {
		if (rText.tag != STR)
			return NULL;
		wchar_t* pWide = (wchar_t*)take((rText.s->length + 1) * sizeof(wchar_t));
		if (pWide == NULL)
			return NULL;
		u32 n = 0;
		for (const u8* p = (const u8*)rText.s->text; *p != 0;) {
			if (*p < 0x80)
				pWide[n++] = *p++;
			else if (*p < 0xE0 && p[1] != 0) {
				pWide[n++] = (wchar_t)((p[0] & 31) << 6 | (p[1] & 63));
				p += 2;
			} else if (*p < 0xF0 && p[1] != 0 && p[2] != 0) {
				pWide[n++] = (wchar_t)((p[0] & 15) << 12 | (p[1] & 63) << 6 | (p[2] & 63));
				p += 3;
			} else
				p++;
		}
		pWide[n] = 0;
		return pWide;
	}

	Value Vm::narrow(const wchar_t* pText) {
		if (pText == NULL)
			return nil();
		Text line(*this);
		for (; *pText != 0; pText++) {
			const u32 c = (u16)*pText;
			if (c < 0x80)
				line.add((char)c);
			else if (c < 0x800) {
				line.add((char)(0xC0 | c >> 6));
				line.add((char)(0x80 | (c & 63)));
			} else {
				line.add((char)(0xE0 | c >> 12));
				line.add((char)(0x80 | (c >> 6 & 63)));
				line.add((char)(0x80 | (c & 63)));
			}
		}
		return line.done();
	}

	// ---- Mistakes --------------------------------------------------------------------------------------

	// "Name:12: ", the place in the script that is running.
	s32 Vm::where(Text& rText) {
		if (mTask == NULL)
			return 0;
		for (Thread* t = mTask->now; t != NULL; t = t->parent)
			for (s32 i = t->depth - 1; i >= 0; i--) {
				const Frame& f = t->frames[i];
				if (f.kind != F_LUA)
					continue;
				const s32 at = f.pc - f.proto->code - 1;
				rText.add(f.env->program->name);
				rText.add(':');
				write(rText, number(f.proto->lines[at < 0 ? 0 : at]));
				rText.add(": ");
				return 1;
			}
		return 0;
	}

	s32 Vm::fail(const char* pText, const char* pA, const char* pB, const char* pC) {
		Text line(*this);
		where(line);
		for (; *pText != 0; pText++) {
			if (pText[0] == '%' && pText[1] >= '1' && pText[1] <= '3') {
				line.add(pText[1] == '1' ? pA : pText[1] == '2' ? pB : pC);
				pText++;
			} else
				line.add(*pText);
		}
		mError = line.done();
		return FAILED;
	}

	// ---- Reading and writing ---------------------------------------------------------------------------

	Value Vm::meta(const Value& v, Str* pEvent) { return v.tag == TAB && v.t->meta != NULL ? get(v.t->meta, text(pEvent)) : nil(); }

	Func* Vm::native(s32 index) {
		if (mFuncs[index] == NULL)
			mFuncs[index] = newFunc(&mNatives[index], nil());
		return mFuncs[index];
	}

	Table* Vm::lib(const Value& rName, Env* pEnv) {
		const u8 which = rName.s->lib;
		if (which == LIB_ARGS)
			return pEnv->args;
		if (which == LIB_SHARED)
			return mShared;
		if (which == LIB_KEPT)
			return mKept;
		if (which == LIB_G) {
			if (pEnv->globals == NULL) {
				pEnv->globals = newTable();
				pEnv->globals->lib = LIB_G;
				pEnv->globals->env = pEnv;
			}
			return pEnv->globals;
		}
		if (mLibs[which] == NULL) {
			mLibs[which] = newTable();
			mLibs[which]->lib = which;
		}
		return mLibs[which];
	}

	Value Vm::member(Table* t, const Value& rKey, bool* pFound) {
		*pFound = false;
		if (rKey.tag != STR)
			return nil();
		u8 which = t->lib;
		if (which == LIB_G) {
			const Program* p = t->env->program;
			for (s32 i = 0; i < p->globalCount; i++)
				if (strcmp(p->globals[i].name, rKey.s->text) == 0) {
					*pFound = true;
					return t->env->slots[p->globals[i].slot];
				}
			if (strcmp(rKey.s->text, "self") == 0)
				return t->env->self;
			if (rKey.s->lib > LIB_GLOBAL && rKey.s->lib != LIB_SELF && rKey.s->lib != LIB_VEC)
				return table(lib(rKey, t->env));
			which = LIB_GLOBAL;
		}
		for (Member* p = rKey.s->members; p != NULL; p = p->next)
			if (p->lib == which && !p->put) {
				*pFound = true;
				if (!mNatives[p->native].prop)
					return func(native(p->native));
				Value a[4];
				a[0] = nil();
				mNatives[p->native].fn(*this, a, 0);
				return a[0];
			}
		return nil();
	}

	// The value under a key. When a function of the script must answer, pCall gets it and who it belongs to.
	s32 Vm::look(const Value& rFrom, const Value& rKey, Value* pResult, Value* pCall) {
		Value o = rFrom;
		if (pCall != NULL)
			pCall[0] = nil();
		for (s32 n = 0; n < 100; n++) {
			switch (o.tag) {
			case TAB: {
				Value v = get(o.t, rKey);
				if (v.tag == NIL && o.t->lib != LIB_NONE) {
					bool found;
					v = member(o.t, rKey, &found);
				}
				if (v.tag == NIL && o.t->type != 0 && cpp::member(*this, o.t->type - 1, rKey, &v) < 0)
					return FAILED;
				if (v.tag != NIL || o.t->meta == NULL) {
					*pResult = v;
					return OK;
				}
				const Value h = meta(o, mEvents[INDEX]);
				if (h.tag == NIL) {
					*pResult = h;
					return OK;
				}
				if (h.tag == FUNC) {
					if (pCall == NULL) {
						Value a[2];
						a[0] = o;
						a[1] = rKey;
						return invoke(h, a, 2, pResult);
					}
					pCall[0] = h;
					pCall[1] = o;
					return OK;
				}
				o = h;
				continue;
			}
			case STR:
			case VEC: {
				if (o.tag == VEC && rKey.tag == STR && rKey.s->length == 1) {
					const char c = rKey.s->text[0];
					if (c >= 'x' && c <= 'z') {
						*pResult = number(c == 'x' ? o.xy[0] : c == 'y' ? o.xy[1] : o.z);
						return OK;
					}
				}
				if (rKey.tag == STR)
					for (Member* p = rKey.s->members; p != NULL; p = p->next)
						if (p->lib == (o.tag == STR ? LIB_STRING : LIB_VEC)) {
							*pResult = func(native(p->native));
							return OK;
						}
				*pResult = nil();
				if (o.tag == VEC) {
					Value name;
					return shown(rKey, &name) < 0 ? FAILED : fail("a vec has x, y and z, not \"%1\"", name.s->text);
				}
				return OK;
			}
			case OBJ:
				if (o.z >= TYPES) {
					const s32 found = cpp::look(*this, o, rKey, pResult);
					if (found != 0)
						return found < 0 ? FAILED : OK;
					if (cpp::isActor(*this, o))
						o.z = 0.0f;
				}
				if (rKey.tag == STR && isActor(o))
					for (Member* p = rKey.s->members; p != NULL; p = p->next)
						if (p->lib == LIB_SELF && !p->put) {
							if (!mNatives[p->native].prop) {
								*pResult = func(native(p->native));
								return OK;
							}
							Value a[4];
							a[0] = o;
							a[1] = nil();
							if (mNatives[p->native].fn(*this, a, 1) < 0)
								return FAILED;
							*pResult = a[0];
							return OK;
						}
				*pResult = get(mFields, o);
				if (pResult->tag == TAB)
					*pResult = get(pResult->t, rKey);
				return OK;
			}
			Value name;
			if (shown(rKey, &name) < 0)
				return FAILED;
			return fail(rKey.tag == STR ? "this is %1: it has no \"%2\"" : "this is %1: it has no [%2]", said(o), name.s->text);
		}
		return fail("__index goes around in circles");
	}

	s32 Vm::now(const Value& rFrom, const Value& rKey, Value* pResult) { return look(rFrom, rKey, pResult, NULL); }

	s32 Vm::give(const Value& rTo, const Value& rKey, const Value& rValue, Value* pCall) {
		Value o = rTo;
		pCall[0] = nil();
		for (s32 n = 0; n < 100; n++) {
			if (o.tag == TAB) {
				Table* t = o.t;
				if (rKey.tag == NIL || (rKey.tag == NUM && rKey.n != rKey.n))
					return fail("nothing can be kept under %1", rKey.tag == NIL ? "nil" : "nan");
				if (t->lib == LIB_G) {
					const Program* p = t->env->program;
					for (s32 i = 0; rKey.tag == STR && i < p->globalCount; i++)
						if (strcmp(p->globals[i].name, rKey.s->text) == 0) {
							t->env->slots[p->globals[i].slot] = rValue;
							return OK;
						}
				} else if (t->lib == LIB_KEPT) {
					if (rKey.tag != STR)
						return fail("kept has names only, such as kept.coins");
					if (rValue.tag != NIL && rValue.tag != NUM && rValue.tag != STR && rValue.tag != BOOL && rValue.tag != VEC)
						return fail("kept can hold numbers, texts, true or false and vecs, not %1", said(rValue));
					if (mChanged != NULL)
						mChanged(*this, rKey.s, rValue);
				} else if (t->lib != LIB_NONE)
					return fail("what the game gives cannot be changed");
				if (t->meta != NULL && get(t, rKey).tag == NIL) {
					const Value h = meta(o, mEvents[NEWINDEX]);
					if (h.tag == FUNC) {
						pCall[0] = h;
						pCall[1] = o;
						return OK;
					}
					if (h.tag != NIL) {
						o = h;
						continue;
					}
				}
				set(t, rKey, rValue);
				return OK;
			}
			if (o.tag == OBJ) {
				bool known = false;
				if (o.z >= TYPES) {
					const s32 found = cpp::give(*this, o, rKey, rValue);
					if (found != 0)
						return found < 0 ? FAILED : OK;
					o.z = 0.0f;
				}
				if (rKey.tag == STR && isActor(o))
					for (Member* p = rKey.s->members; p != NULL; p = p->next)
						if (p->lib == LIB_SELF) {
							known = true;
							if (p->put) {
								Value a[4];
								a[0] = o;
								a[1] = rValue;
								a[2] = nil();
								s32 count = 2;
								return fit(mNatives[p->native], a, &count) < 0 || mNatives[p->native].fn(*this, a, 2) < 0 ? FAILED : OK;
							}
						}
				if (known)
					return fail("\"self.%1\" can be read but not changed", rKey.s->text);
				if (rKey.tag == NIL)
					return fail("nothing can be kept under nil");
				set(fields(o.p), rKey, rValue);
				return OK;
			}
			return o.tag == VEC ? fail("this vec is not kept anywhere: put it in a name first") : fail("this is %1: nothing can be kept in it", said(o));
		}
		return fail("__newindex goes around in circles");
	}

	s32 Vm::less(const Value& a, const Value& b, bool* pResult) {
		if (a.tag == NUM && b.tag == NUM) {
			*pResult = a.n < b.n;
			return OK;
		}
		if (a.tag == STR && b.tag == STR) {
			*pResult = compareText(a.s, b.s) < 0;
			return OK;
		}
		if (a.tag == OBJ && b.tag == OBJ && a.z >= TYPES) {
			*pResult = (size_t)a.p < (size_t)b.p;
			return OK;
		}
		Value h = meta(a, mEvents[LT]);
		if (h.tag == NIL)
			h = meta(b, mEvents[LT]);
		if (h.tag == NIL)
			return fail("\"<\" compares two numbers or two texts, not %1 and %2", said(a), said(b));
		Value values[2];
		values[0] = a;
		values[1] = b;
		Value r;
		if (invoke(h, values, 2, &r) < 0)
			return FAILED;
		*pResult = truth(r);
		return OK;
	}

	// ---- Calls -----------------------------------------------------------------------------------------

	// Makes the values of a call be what a function of the game takes.
	s32 Vm::fit(const Native& rNative, Value* a, s32* pCount) {
		const char* pKey = rNative.key;
		const bool ofVec = pKey[0] == ':';
		const bool ofSelf = strncmp(pKey, "self.", 5) == 0;
		const s32 skip = ofVec || ofSelf ? 1 : 0;
		char title[64];
		s32 n = 0;
		if (ofSelf && *pCount > 0 && a[0].tag == OBJ && a[0].z >= TYPES && cpp::isActor(*this, a[0]))
			a[0].z = 0.0f;
		if (skip && (*pCount < 1 || (ofVec ? a[0].tag != VEC : !isActor(a[0]))))
			return fail("write \":\" before %1, with %2 on its left", pKey + (ofVec ? 1 : 5), ofVec ? "a vec" : "an object");
		for (const char* p = rNative.signs; *p != 0; p++, n++) {
			Value& v = a[n + skip];
			const char sign = *p | 32;
			if (n + skip >= *pCount)
				v = nil();
			Part info;
			if (v.tag == NIL && *p < 'a') {
				if (sign == 'b')
					v = boolean(false);
				else if (part(rNative.spec, n, &info) && (info.usualLength > 0)) {
					if (sign == 'w')
						v = number(wordIn(info, info.usual, info.usualLength));
					else {
						v = text(str(info.usual, info.usualLength));
						f64 x;
						if (sign == 'n' && toNumber(v, &x))
							v = number(x);
					}
				}
				continue;
			}
			bool ok = true;
			const char* pWant = "";
			switch (sign) {
			case 'n':
				pWant = "a number";
				if (v.tag != NUM) {
					f64 x = 0.0;
					ok = toNumber(v, &x);
					if (ok)
						v = number(x);
				}
				break;
			case 's':
				pWant = "a text";
				if (v.tag == NUM) {
					Text line(*this);
					write(line, v);
					v = line.done();
				} else
					ok = v.tag == STR;
				break;
			case 'b': v = boolean(truth(v)); break;
			case 'v': pWant = "a vec"; ok = v.tag == VEC; break;
			case 't': pWant = "a table"; ok = v.tag == TAB; break;
			case 'f': pWant = "a function"; ok = v.tag == FUNC || meta(v, mEvents[CALL]).tag != NIL; break;
			case 'o': pWant = "an object"; ok = v.tag == OBJ; break;
			case 'p': pWant = "a place or an object"; ok = v.tag == VEC || isActor(v); break;
			case 'c': pWant = "a name of the game or an address"; ok = v.tag == STR || v.tag == NUM || v.tag == OBJ; break;
			case 'h': pWant = "a coroutine"; ok = v.tag == THREAD; break;
			}
			if (ok && sign != 'w')
				continue;
			// The name as it is written in a script.
			u32 length = 0;
			for (const char* c = pKey; *c != 0 && *c != '#' && *c != '=' && length < sizeof(title) - 1; c++)
				title[length++] = ofSelf && c == pKey + 4 && !rNative.prop && strchr(pKey, '=') == NULL ? ':' : *c;
			title[length] = 0;
			if (sign == 'w') {
				part(rNative.spec, n, &info);
				const s32 which = v.tag == STR ? wordIn(info, v.s->text, v.s->length) : -1;
				if (which < 0) {
					Text words(*this);
					for (u32 i = 0; i < info.kindLength; i++)
						if (info.kind[i] == '|')
							words.add(", ");
						else
							words.add(info.kind[i]);
					words.add('\0');
					Text word(*this);
					if (v.tag == STR) {
						word.add('"');
						word.add(v);
						word.add('"');
					} else
						word.add(said(v));
					word.add('\0');
					return fail("%1: %2 is not one of these: %3", title, word.mText, words.mText);
				}
				v = number(which);
				continue;
			}
			Text name(*this);
			if (part(rNative.spec, n, &info))
				name.add(info.name, info.nameLength);
			name.add('\0');
			Text what(*this);
			what.add(pWant);
			what.add(" for \"");
			what.add(name.mText);
			what.add('"');
			what.add('\0');
			return fail("%1 needs %2, and this is %3", title, what.mText, said(v));
		}
		if (n + skip > *pCount)
			*pCount = *pCount; // the values that are missing are there now, but were not given
		return OK;
	}

	s32 Vm::guard(Thread* t, u8 kind, s32 at, s32 want, const Value& rHandler) {
		if (t->depth >= DEEP)
			return fail("too many functions inside one another");
		if (t->depth == t->frameRoom) {
			Frame* pNew = (Frame*)take(t->frameRoom * 2 * sizeof(Frame));
			if (pNew == NULL)
				return fail("not enough memory");
			memcpy(pNew, t->frames, t->depth * sizeof(Frame));
			back(t->frames, t->frameRoom * sizeof(Frame));
			t->frames = pNew;
			t->frameRoom *= 2;
		}
		Frame& f = t->frames[t->depth++];
		f.kind = kind;
		f.func = NULL;
		f.proto = NULL;
		f.env = NULL;
		f.pc = NULL;
		f.base = at;
		f.ret = at;
		f.want = want;
		f.dots = 0;
		f.handler = rHandler;
		return OK;
	}

	// Calls what is at "at" of the stack, with the values after it up to the top.
	s32 Vm::enter(Thread* t, s32 at, s32 want) {
		if (!grow(t, t->sp + 32))
			return FAILED;
		for (s32 n = 0; t->stack[at].tag != FUNC; n++) {
			const Value h = meta(t->stack[at], mEvents[CALL]);
			if (h.tag == NIL || n > 20)
				return fail("this is %1: only a function can be called", said(t->stack[at]));
			memmove(t->stack + at + 1, t->stack + at, (t->sp - at) * sizeof(Value));
			t->stack[at] = h;
			t->sp++;
		}
		if (mStarved || mEnded)
			return fail("not enough memory");
		if (!beat())
			return fail("this repeats without end: put wait() inside");
		Func* f = t->stack[at].f;
		if (f->native != NULL) {
			const Value bound = f->bound;
			t->sp--;
			memmove(t->stack + at, t->stack + at + 1, (t->sp - at) * sizeof(Value));
			return callNative(t, *f->native, at, want, bound);
		}
		const Proto* p = f->proto;
		const s32 n = t->sp - at - 1;
		s32 base = at + 1;
		if (p->dots)
			base += n;
		if (!grow(t, base + p->max + p->params + 32) || guard(t, F_LUA, at, want, nil()) < 0)
			return FAILED;
		Value* S = t->stack;
		if (p->dots)
			for (s32 i = 0; i < p->params; i++)
				S[base + i] = i < n ? S[at + 1 + i] : nil();
		else
			for (s32 i = n; i < p->params; i++)
				S[base + i] = nil();
		Frame& r = t->frames[t->depth - 1];
		r.func = f;
		r.proto = p;
		r.env = f->env;
		r.pc = p->code;
		r.base = base;
		r.dots = p->dots && n > p->params ? n - p->params : 0;
		t->sp = base + p->params;
		return OK;
	}

	// n values from "from" are what the call at "at" gives back.
	s32 Vm::settle(Thread* t, s32 from, s32 n, s32 at, s32 want) {
		for (;;) {
			const s32 all = want < 0 ? n : want;
			if (!grow(t, at + all + 8))
				return FAILED;
			Value* S = t->stack;
			if (from != at && n > 0 && all > 0)
				memmove(S + at, S + from, (n < all ? n : all) * sizeof(Value));
			for (s32 i = n; i < all; i++)
				S[at + i] = nil();
			t->sp = at + all;
			if (t->depth == 0 || t->frames[t->depth - 1].kind == F_LUA)
				return OK;
			const Frame g = t->frames[--t->depth];
			from = at;
			n = all;
			at = g.ret;
			want = g.want;
			switch (g.kind) {
			case F_PCALL:
			case F_FAILED:
				memmove(S + from + 1, S + from, n * sizeof(Value));
				S[from] = boolean(g.kind == F_PCALL);
				n++;
				break;
			case F_TRUTH:
			case F_NEGATE:
				S[from] = boolean((n > 0 && truth(S[from])) != (g.kind == F_NEGATE));
				n = 1;
				break;
			case F_TEXT:
				if (n < 1 || S[from].tag != STR)
					return fail("__tostring must give back a text");
				n = 1;
				break;
			case F_MODULE: {
				Module* pModule = (Module*)g.handler.p;
				pModule->value = n > 0 && S[from].tag != NIL ? S[from] : boolean(true);
				pModule->state = 2;
				S[from] = pModule->value;
				n = 1;
				break;
			}
			case F_HOST: {
				HostCall* pHost = (HostCall*)g.handler.p;
				t->hosts--;
				pHost->result = n > 0 ? S[from] : nil();
				pHost->done = true;
				t->sp = at;
				return OK;
			}
			}
		}
	}

	// Values for a coroutine that begins or carries on.
	s32 Vm::start(Thread* co, Thread* pFrom, s32 from, s32 n) {
		const s32 at = co->pending ? co->at : 1;
		if (!grow(co, at + n + 16))
			return FAILED;
		memcpy(co->stack + at, pFrom->stack + from, n * sizeof(Value));
		if (co->pending) {
			co->pending = false;
			return settle(co, at, n, at, co->want);
		}
		co->sp = 1 + n;
		return enter(co, 0, -1);
	}

	// Values from a coroutine that stops go to the one that resumed it.
	s32 Vm::back(Thread* co, bool ok, s32 from, s32 n) {
		Thread* p = co->parent;
		co->parent = NULL;
		p->status = RUNNING;
		p->pending = false;
		p->task->now = p;
		if (p->wrapped && !ok) {
			mError = co->stack[from];
			return FAILED;
		}
		const s32 at = p->at;
		const s32 first = p->wrapped ? 0 : 1;
		if (!grow(p, at + n + 16))
			return FAILED;
		memcpy(p->stack + at + first, co->stack + from, n * sizeof(Value));
		if (first)
			p->stack[at] = boolean(ok);
		return settle(p, at, n + first, at, p->want);
	}

	s32 Vm::require(Thread* t, s32 at, s32 want, s32 n) {
		const Value name = n > 0 ? t->stack[at] : nil();
		for (s32 i = 0; i < mModuleCount; i++) {
			Module& m = mModules[i];
			if (name.tag != STR || strcmp(m.name, name.s->text) != 0)
				continue;
			if (m.state == 2) {
				t->stack[at] = m.value;
				return settle(t, at, 1, at, want);
			}
			if (m.state == 1)
				return fail("\"%1\" and another script need each other", m.name);
			m.state = 1;
			Func* f = newFunc(NULL, nil());
			f->proto = &m.program->protos[0];
			f->env = open(m.program, NULL);
			Value handler = nil();
			handler.p = &m;
			if (guard(t, F_MODULE, at, want, handler) < 0)
				return FAILED;
			t->stack[at] = func(f);
			t->sp = at + 1;
			return enter(t, at, 1);
		}
		Text line(*this);
		write(line, name);
		line.add('\0');
		return fail("there is no script \"%1\" that gives something back with \"return\"", line.mText);
	}

	s32 Vm::callNative(Thread* t, const Native& rNative, s32 at, s32 want, const Value& rBound) {
		s32 n = t->sp - at;
		if (!grow(t, t->sp + 32))
			return FAILED;
		Value* S = t->stack;
		switch (rNative.kind) {
		case PCALL:
			if (n == 0) {
				S[at] = nil();
				t->sp++;
			}
			return guard(t, F_PCALL, at, want, nil()) < 0 ? FAILED : enter(t, at, -1);
		case XPCALL: {
			if (n < 2 || S[at + 1].tag != FUNC)
				return fail("xpcall needs a function for \"handler\", and this is %1", said(n < 2 ? nil() : S[at + 1]));
			const Value h = S[at + 1];
			t->sp--;
			memmove(S + at + 1, S + at + 2, (t->sp - at - 1) * sizeof(Value));
			return guard(t, F_PCALL, at, want, h) < 0 ? FAILED : enter(t, at, -1);
		}
		case RESUME:
		case WRAPPED: {
			const bool wrapped = rNative.kind == WRAPPED;
			const Value c = wrapped ? rBound : n > 0 ? S[at] : nil();
			const s32 from = wrapped ? at : at + 1;
			if (c.tag != THREAD)
				return fail("coroutine.resume needs a coroutine, and this is %1", said(c));
			Thread* co = c.h;
			if (co->status != SUSPENDED || co->task != NULL && co->task->main == co) {
				const char* pText = co->status == DEAD ? "a dead coroutine cannot be resumed" : "a running coroutine cannot be resumed";
				if (wrapped)
					return fail(pText);
				S[at] = boolean(false);
				S[at + 1] = string(pText);
				return settle(t, at, 2, at, want);
			}
			co->parent = t;
			co->task = t->task;
			co->status = RUNNING;
			t->status = WOKEN;
			t->pending = true;
			t->wrapped = wrapped;
			t->at = at;
			t->want = want;
			t->task->now = co;
			return start(co, t, from, t->sp - from);
		}
		case YIELD:
			if (t->parent == NULL)
				return fail("coroutine.yield works inside a coroutine only: use wait()");
			if (t->hosts > 0)
				return fail("nothing can stop here");
			t->pending = true;
			t->at = at;
			t->want = want;
			t->status = SUSPENDED;
			return back(t, true, at, n);
		case SPAWN: {
			if (n < 1 || S[at].tag != FUNC)
				return fail("start needs a function, and this is %1", said(n < 1 ? nil() : S[at]));
			Task* pTask = begin(*mTask->owner, S[at], S + at + 1, n - 1, -1);
			if (pTask == NULL)
				return fail("not enough memory");
			pTask->main->shown = true;
			t->stack[at] = thread(pTask->main);
			return settle(t, at, 1, at, want);
		}
		case REQUIRE:
			return require(t, at, want, n);
		case PAIRS: {
			const Value o = n > 0 ? S[at] : nil();
			const Value h = meta(o, mEvents[PAIRSOF]);
			if (h.tag != NIL) {
				S[at] = h;
				S[at + 1] = o;
				t->sp = at + 2;
				return guard(t, F_PLAIN, at, want, nil()) < 0 ? FAILED : enter(t, at, 3);
			}
			if (o.tag != TAB && o.tag != OBJ)
				return fail("pairs needs a table, and this is %1", said(o));
			S[at] = look(table(lib(string(""), NULL)), string("next"), &S[at], NULL) == OK ? S[at] : nil();
			S[at + 1] = o.tag == OBJ ? table(fields(o.p)) : o;
			S[at + 2] = nil();
			return settle(t, at, 3, at, want);
		}
		case TOSTRING: {
			const Value o = n > 0 ? S[at] : nil();
			const Value h = meta(o, mEvents[TOTEXT]);
			if (h.tag != NIL) {
				S[at] = h;
				S[at + 1] = o;
				t->sp = at + 2;
				return guard(t, F_TEXT, at, want, nil()) < 0 ? FAILED : enter(t, at, 1);
			}
			Value r;
			if (shown(o, &r) < 0)
				return FAILED;
			t->stack[at] = r;
			return settle(t, at, 1, at, want);
		}
		case WAITS:
			if (mNested > 0 || t->hosts > 0) {
				Text name(*this);
				for (const char* c = rNative.key; *c != 0; c++)
					name.add(*c == '.' && strncmp(rNative.key, "self.", 5) == 0 ? ':' : *c);
				name.add('\0');
				return fail("nothing can wait here: %1 takes time", name.mText);
			}
			break;
		}
		if (mForever && !port::allowed(*this, rNative.key))
			return fail("there is no level now: %1 has nothing to work on", rNative.key);
		s32 count = n;
		if (fit(rNative, S + at, &count) < 0)
			return FAILED;
		mWaiting = false;
		// A function made by another one finds what it belongs to after its values.
		if (rBound.tag != NIL) {
			S[at + n] = rBound;
			n++;
		}
		const s32 sp = t->sp;
		t->sp = at + n + 16 < t->room ? at + n + 16 : t->room;
		for (s32 i = sp; i < t->sp; i++)
			if (i >= at + n + 8)
				S[i] = nil();
		const s32 got = rNative.fn(*this, S + at, n);
		if (got < 0)
			return FAILED;
		if (settle(t, at, got, at, want) < 0)
			return FAILED;
		if (rNative.kind == WAITS && mWaiting) {
			mWaiting = false;
			t->task->wait = mWait;
			t->task->wait.slot = want != 0 ? at : -1;
			return WAITING;
		}
		return rNative.kind == STOPS && t->task->over ? OVER : OK;
	}

	// Runs a function at once, for the functions of the machine that need one. It cannot wait.
	s32 Vm::invoke(const Value& rFunc, const Value* pValues, s32 count, Value* pResult) {
		Thread* t = mTask->now;
		const s32 at = t->sp + 1;
		if (mNested > 16)
			return fail("too many functions inside one another");
		if (!grow(t, at + count + 32))
			return FAILED;
		t->stack[at - 1] = nil();
		t->stack[at] = rFunc;
		for (s32 i = 0; i < count; i++)
			t->stack[at + 1 + i] = pValues[i];
		HostCall host;
		host.done = false;
		host.result = nil();
		Value handler = nil();
		handler.p = &host;
		if (guard(t, F_HOST, at - 1, -1, handler) < 0)
			return FAILED;
		t->sp = at + 1 + count;
		t->hosts++;
		mNested++;
		s32 r = enter(t, at, -1);
		while (!host.done) {
			if (r >= 0)
				r = loop(mTask, &host);
			if (r < 0 && !host.done) {
				r = unwind(mTask, &host);
				if (r < 0)
					break;
			}
		}
		mNested--;
		*pResult = host.result;
		return host.done ? OK : FAILED;
	}

	// Goes back to the nearest pcall. FAILED: nothing catches the mistake.
	s32 Vm::unwind(Task* pTask, HostCall* pHost) {
		for (;;) {
			Thread* t = pTask->now;
			for (s32 i = t->depth - 1; i >= 0; i--) {
				const Frame g = t->frames[i];
				if (g.kind == F_HOST) {
					if (g.handler.p == pHost && pHost != NULL)
						return FAILED;
					t->hosts--;
					continue;
				}
				if (g.kind != F_PCALL)
					continue;
				t->depth = i;
				mLeft += 1000;
				Value* S = t->stack;
				if (g.handler.tag != NIL) {
					S[g.ret] = g.handler;
					S[g.ret + 1] = mError;
					t->sp = g.ret + 2;
					if (guard(t, F_FAILED, g.ret, g.want, nil()) < 0 || enter(t, g.ret, -1) < 0) {
						i = t->depth;
						continue;
					}
					return OK;
				}
				S[g.ret] = boolean(false);
				S[g.ret + 1] = mError;
				if (settle(t, g.ret, 2, g.ret, g.want) >= 0)
					return OK;
				i = t->depth;
			}
			if (t->parent == NULL)
				return FAILED;
			t->status = DEAD;
			t->depth = 0;
			t->stack[0] = mError;
			t->sp = 1;
			if (back(t, false, 0, 1) >= 0)
				return OK;
		}
	}

	// ---- The instructions ------------------------------------------------------------------------------

	bool Vm::mixed(s32 op, const Value& a, const Value& b, Value* pResult) {
		if (a.tag == VEC && b.tag == VEC) {
			if (op == ADD)
				*pResult = vec(a.xy[0] + b.xy[0], a.xy[1] + b.xy[1], a.z + b.z);
			else if (op == SUB)
				*pResult = vec(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1], a.z - b.z);
			else
				return false;
			return true;
		}
		if (a.tag == VEC && b.tag == NUM && (op == MUL || op == DIV)) {
			const f32 k = (f32)b.n;
			*pResult = op == MUL ? vec(a.xy[0] * k, a.xy[1] * k, a.z * k) : vec(a.xy[0] / k, a.xy[1] / k, a.z / k);
			return true;
		}
		if (b.tag == VEC && a.tag == NUM && op == MUL) {
			const f32 k = (f32)a.n;
			*pResult = vec(b.xy[0] * k, b.xy[1] * k, b.z * k);
			return true;
		}
		if ((a.tag == OBJ || b.tag == OBJ) && (op == ADD || op == SUB))
			return cpp::math(*this, op == SUB, a, b, pResult);
		f64 x;
		f64 y;
		if (!toNumber(a, &x) || !toNumber(b, &y))
			return false;
		*pResult = number(arithmetic(op, x, y));
		return true;
	}

	// The two values on top go to a function of their metatables.
	s32 Vm::event(Thread* t, s32 which, s32 op) {
		Value* S = t->stack + t->sp - 2;
		const Value a = S[0];
		const Value b = S[1];
		Value h = meta(a, mEvents[which]);
		if (h.tag == NIL)
			h = meta(b, mEvents[which]);
		if (h.tag != NIL) {
			S[0] = h;
			S[1] = a;
			S[2] = b;
			t->sp++;
			return enter(t, t->sp - 3, 1);
		}
		if (which == UNM)
			return fail("\"-\" works on numbers and vecs, and this is %1", said(a));
		if (op >= BAND) {
			f64 x;
			const bool first = !toNumber(a, &x);
			if (first || !toNumber(b, &x))
				return fail("this works on whole numbers, and this is %1", said(first ? a : b));
			return fail("this works on whole numbers only");
		}
		if (a.tag == VEC || b.tag == VEC) {
			const Value& rOther = a.tag == VEC ? b : a;
			if (rOther.tag == VEC || rOther.tag == NUM)
				return fail("\"%1\" cannot join %2 and %3", cSigns[op], said(a), said(b));
		}
		f64 x;
		return fail("\"%1\" works on numbers, and this is %2", cSigns[op], said(!toNumber(a, &x) && a.tag != VEC ? a : b));
	}

	s32 Vm::compare(Thread* t, const Value& rFunc, bool swap, bool negate) {
		Value* S = t->stack + t->sp - 2;
		const Value a = S[0];
		const Value b = S[1];
		S[0] = rFunc;
		S[1] = swap ? b : a;
		S[2] = swap ? a : b;
		t->sp++;
		const s32 at = t->sp - 3;
		return guard(t, negate ? F_NEGATE : F_TRUTH, at, 1, nil()) < 0 ? FAILED : enter(t, at, 1);
	}

	// The next step of "for ... in": the values of pairs and ipairs come without a call.
	s32 Vm::each(Thread* t, s32 at, s32 want) {
		Value* a = t->stack + at;
		if (a[0].tag == FUNC && a[0].f->native != NULL && a[1].tag == TAB && want >= 0) {
			const NativeFn fn = a[0].f->native->fn;
			bool there = false;
			bool known = true;
			if (fn == lua::next)
				there = after(a[1].t, a[2], a + 3);
			else if (fn == nextInList && a[1].t->meta == NULL) {
				const Value key = number(a[2].n + 1.0);
				const Value v = get(a[1].t, key);
				there = v.tag != NIL;
				a[3] = key;
				a[4] = v;
			} else
				known = false;
			if (known) {
				if (!beat()) {
					t->sp = at + 3;
					return fail(mStarved ? "not enough memory" : "this repeats without end: put wait() inside");
				}
				if (!there)
					a[3] = nil();
				for (s32 i = there ? 2 : 1; i < want; i++)
					a[3 + i] = nil();
				t->sp = at + 3 + want;
				return HERE;
			}
		}
		a[3] = a[0];
		a[4] = a[1];
		a[5] = a[2];
		t->sp = at + 6;
		return enter(t, at + 3, want);
	}

	// once: a single instruction, for the quick code.
	s32 Vm::loop(Task* pTask, HostCall* pHost, bool once) {
		const bool never = false;
		for (;;) {
			Thread* t = pTask->now;
			if (pHost != NULL && pHost->done)
				return OK;
			if (t->depth == 0) {
				t->status = DEAD;
				if (t->parent == NULL) {
					pTask->over = true;
					return OVER;
				}
				if (back(t, true, 0, t->sp) < 0)
					return FAILED;
				continue;
			}
			const s32 frame = t->depth - 1;
			Frame* f = &t->frames[frame];
			if (!once && f->proto->quick != NULL) {
				const s32 r = cQuick(*this, t, pHost != NULL ? &pHost->done : &never);
				if (r != OK)
					return r;
				continue;
			}
			const s32 base = f->base;
			const u32* pc = f->pc;
			Env* const pEnv = f->env;
			const Value* const K = pEnv->consts;
			Value* S = t->stack;
			Value* sp = S + t->sp;
			s32 r = OK;

// The place reached so far, for whoever is called now; and everything again after it.
#define LEAVE() (t->frames[frame].pc = pc, t->sp = sp - S)
#define AGAIN() (S = t->stack, sp = S + t->sp)
			// After what the quick code left: until a place where it can begin again.
			const u32* const pCode = f->proto->code;
			const u16* const pStarts = once ? f->proto->quick->starts : NULL;
			for (bool first = true;; first = false) {
				if (pStarts != NULL && !first && pStarts[pc - pCode] != 0) {
					LEAVE();
					return OK;
				}
				const u32 word = *pc++;
				const s32 A = (s32)word >> 8;
				switch (word & 255) {
				case O_NIL:
					for (s32 i = 0; i < A; i++)
						*sp++ = nil();
					continue;
				case O_TRUE: *sp++ = boolean(true); continue;
				case O_FALSE: *sp++ = boolean(false); continue;
				case O_K: *sp++ = K[A]; continue;
				case O_INT: *sp++ = number((f64)A); continue;
				case O_POP: sp -= A; continue;
				case O_TOP: sp = S + base + A; continue;
				case O_LGET: *sp++ = S[base + A]; continue;
				case O_LSET: S[base + A] = *--sp; continue;
				case O_CNEW: {
					Cell* c = (Cell*)fresh(sizeof(Cell), CELL);
					c->v = S[base + A];
					S[base + A].tag = CELL;
					S[base + A].c = c;
					continue;
				}
				case O_CGET: *sp++ = S[base + A].c->v; continue;
				case O_CSET: S[base + A].c->v = *--sp; continue;
				case O_UGET: *sp++ = t->frames[frame].func->ups[A]; continue;
				case O_UCGET: *sp++ = t->frames[frame].func->ups[A].c->v; continue;
				case O_UCSET: t->frames[frame].func->ups[A].c->v = *--sp; continue;
				case O_EGET: *sp++ = pEnv->slots[A]; continue;
				case O_ESET: pEnv->slots[A] = *--sp; continue;
				case O_SELF: *sp++ = pEnv->self; continue;
				case O_LIB: *sp++ = table(lib(K[A], pEnv)); continue;
				case O_CLOS: {
					const Proto* p = &pEnv->program->protos[A];
					Func* n = (Func*)fresh(sizeof(Func) + (p->upCount > 1 ? (p->upCount - 1) * sizeof(Value) : 0), FUNC);
					if (mEnded) {
						LEAVE();
						fail("not enough memory");
						goto failed;
					}
					n->proto = p;
					n->env = pEnv;
					n->bound = nil();
					for (s32 i = 0; i < p->upCount; i++) {
						const s32 u = p->ups[i];
						n->ups[i] = u >= 0 ? S[base + u] : u == -1 ? func(n) : t->frames[frame].func->ups[-2 - u];
					}
					*sp++ = func(n);
					continue;
				}
				case O_TABLE: {
					Table* p = newTable();
					if (A > 0 && !mEnded) {
						p->list = (Value*)take(A * sizeof(Value));
						p->room = p->list != NULL ? A : 0;
					}
					*sp++ = table(p);
					continue;
				}
				case O_GETF:
				case O_GETI: {
					const bool named = (word & 255) == O_GETF;
					const Value key = named ? K[A] : *--sp;
					// The most common case first: a table that has it.
					if (sp[-1].tag == TAB) {
						const Value v = get(sp[-1].t, key);
						if (v.tag != NIL) {
							sp[-1] = v;
							continue;
						}
					}
					Value call[2];
					Value v = nil();
					LEAVE();
					if (look(sp[-1], key, &v, call) < 0)
						goto failed;
					AGAIN();
					if (call[0].tag == NIL) {
						sp[-1] = v;
						continue;
					}
					sp[-1] = call[0];
					sp[0] = call[1];
					sp[1] = key;
					sp += 2;
					LEAVE();
					r = enter(t, t->sp - 3, 1);
					goto called;
				}
				case O_SETF:
				case O_SETI: {
					const s32 count = (word & 255) == O_SETF ? 2 : 3;
					const Value v = sp[-1];
					const Value key = count == 2 ? K[A] : sp[-2];
					Value call[2];
					LEAVE();
					if (give(sp[-count], key, v, call) < 0)
						goto failed;
					AGAIN();
					sp -= count;
					if (call[0].tag == NIL)
						continue;
					sp[0] = call[0];
					sp[1] = call[1];
					sp[2] = key;
					sp[3] = v;
					sp += 4;
					LEAVE();
					r = enter(t, t->sp - 4, 0);
					goto called;
				}
				case O_KEEPF:
					set(sp[-2].t, K[A], sp[-1]);
					sp--;
					continue;
				case O_KEEPI:
					if (sp[-2].tag == NIL || (sp[-2].tag == NUM && sp[-2].n != sp[-2].n)) {
						LEAVE();
						fail("nothing can be kept under nil");
						goto failed;
					}
					set(sp[-3].t, sp[-2], sp[-1]);
					sp -= 2;
					continue;
				case O_KEEPA:
					set(sp[-2].t, number((f64)A), sp[-1]);
					sp--;
					continue;
				case O_KEEPL: {
					const s32 first = (s32)*pc++;
					Value* p = S + base + A;
					for (Value* v = p + 1; v < sp; v++)
						set(p->t, number((f64)(first + (v - p) - 1)), *v);
					sp = p + 1;
					continue;
				}
				case O_PUTC: {
					const s32 off = (s32)*pc++;
					const Value key = K[A];
					if (sp[-2].tag == VEC) {
						f64 n;
						if (!toNumber(sp[-1], &n)) {
							LEAVE();
							fail("\"%1\" of a vec is a number, and this is %2", key.s->text, said(sp[-1]));
							goto failed;
						}
						const char c = key.s->text[0];
						if (c == 'z')
							sp[-2].z = (f32)n;
						else
							sp[-2].xy[c - 'x'] = (f32)n;
						sp--;
						continue;
					}
					const Value v = sp[-1];
					Value call[2];
					LEAVE();
					if (give(sp[-2], key, v, call) < 0)
						goto failed;
					AGAIN();
					pc += off;
					sp -= 2;
					if (call[0].tag == NIL)
						continue;
					sp[0] = call[0];
					sp[1] = call[1];
					sp[2] = key;
					sp[3] = v;
					sp += 4;
					LEAVE();
					r = enter(t, t->sp - 4, 0);
					goto called;
				}
				case O_ADD:
					if (sp[-2].tag == NUM && sp[-1].tag == NUM) {
						sp[-2].n += sp[-1].n;
						sp--;
						continue;
					}
					goto arith;
				case O_SUB:
					if (sp[-2].tag == NUM && sp[-1].tag == NUM) {
						sp[-2].n -= sp[-1].n;
						sp--;
						continue;
					}
					goto arith;
				case O_MUL:
					if (sp[-2].tag == NUM && sp[-1].tag == NUM) {
						sp[-2].n *= sp[-1].n;
						sp--;
						continue;
					}
					goto arith;
				case O_DIV:
				case O_MOD:
				case O_IDIV:
				case O_POW:
				arith: {
					const s32 op = (s32)(word & 255) - O_ADD;
					Value v;
					if (sp[-2].tag == NUM && sp[-1].tag == NUM)
						v = number(arithmetic(op, sp[-2].n, sp[-1].n));
					else if (!mixed(op, sp[-2], sp[-1], &v)) {
						LEAVE();
						r = event(t, op, op);
						goto called;
					}
					sp[-2] = v;
					sp--;
					continue;
				}
				case O_BAND:
				case O_BOR:
				case O_BXOR:
				case O_SHL:
				case O_SHR: {
					const s32 op = (s32)(word & 255) - O_ADD;
					f64 x;
					f64 y;
					if (sp[-2].tag == TAB || sp[-1].tag == TAB || !toNumber(sp[-2], &x) || !toNumber(sp[-1], &y) || !isWhole(x) || !isWhole(y)) {
						LEAVE();
						r = event(t, op, op);
						goto called;
					}
					Bits a = toBits(x);
					const Bits b = toBits(y);
					if (op == BAND) {
						a.hi &= b.hi;
						a.lo &= b.lo;
					} else if (op == BOR) {
						a.hi |= b.hi;
						a.lo |= b.lo;
					} else if (op == BXOR) {
						a.hi ^= b.hi;
						a.lo ^= b.lo;
					} else
						a = shifted(a, op == SHL ? y : -y);
					sp[-2] = number(fromBits(a));
					sp--;
					continue;
				}
				case O_UNM: {
					f64 x;
					if (sp[-1].tag == NUM)
						sp[-1].n = -sp[-1].n;
					else if (sp[-1].tag == VEC)
						sp[-1] = vec(-sp[-1].xy[0], -sp[-1].xy[1], -sp[-1].z);
					else if (toNumber(sp[-1], &x))
						sp[-1] = number(-x);
					else {
						sp[0] = sp[-1];
						sp++;
						LEAVE();
						r = event(t, UNM, UNM);
						goto called;
					}
					continue;
				}
				case O_BNOT: {
					f64 x;
					if (sp[-1].tag == TAB || !toNumber(sp[-1], &x) || !isWhole(x)) {
						sp[0] = sp[-1];
						sp++;
						LEAVE();
						r = event(t, BNOT, BNOT);
						goto called;
					}
					Bits a = toBits(x);
					a.hi = ~a.hi;
					a.lo = ~a.lo;
					sp[-1] = number(fromBits(a));
					continue;
				}
				case O_NOT: sp[-1] = boolean(!truth(sp[-1])); continue;
				case O_LEN: {
					const Value v = sp[-1];
					if (v.tag == STR) {
						sp[-1] = number((f64)v.s->length);
						continue;
					}
					if (v.tag != TAB) {
						LEAVE();
						fail("\"#\" counts a table or a text, and this is %1", said(v));
						goto failed;
					}
					const Value h = meta(v, mEvents[LEN]);
					if (h.tag == NIL) {
						sp[-1] = number((f64)v.t->count);
						continue;
					}
					sp[-1] = h;
					*sp++ = v;
					LEAVE();
					r = enter(t, t->sp - 2, 1);
					goto called;
				}
				case O_CAT: {
					Value* const pFirst = S + base + A;
					bool called = false;
					while (sp - pFirst > 1) {
						// As many texts as there are together, from the end.
						Value* p = sp;
						while (p > pFirst && (p[-1].tag == STR || p[-1].tag == NUM || p[-1].tag == VEC || p[-1].tag == BOOL))
							p--;
						if (sp - p >= 2) {
							Text line(*this);
							for (Value* v = p; v < sp; v++)
								write(line, *v);
							*p = line.done();
							sp = p + 1;
							if (sp - pFirst == 1)
								break;
						}
						const Value a = sp[-2];
						const Value b = sp[-1];
						Value h = meta(a, mEvents[CONCAT]);
						if (h.tag == NIL)
							h = meta(b, mEvents[CONCAT]);
						if (h.tag == NIL) {
							LEAVE();
							fail("\"..\" joins texts and numbers, and this is %1", said(b.tag == STR || b.tag == NUM || b.tag == VEC || b.tag == BOOL ? a : b));
							goto failed;
						}
						sp[-2] = h;
						sp[-1] = a;
						*sp++ = b;
						pc--;
						LEAVE();
						r = enter(t, t->sp - 3, 1);
						called = true;
						break;
					}
					if (called)
						goto called;
					continue;
				}
				case O_EQ:
				case O_NE: {
					const bool want = (word & 255) == O_EQ;
					const Value a = sp[-2];
					const Value b = sp[-1];
					const bool equal = same(a, b);
					if (!equal && a.tag == TAB && b.tag == TAB) {
						Value h = meta(a, mEvents[EQ]);
						if (h.tag == NIL)
							h = meta(b, mEvents[EQ]);
						if (h.tag != NIL) {
							LEAVE();
							r = compare(t, h, false, !want);
							goto called;
						}
					}
					sp[-2] = boolean(equal == want);
					sp--;
					continue;
				}
				case O_LT:
				case O_LE:
				case O_GT:
				case O_GE: {
					const u32 op = word & 255;
					const Value& a = sp[-2];
					const Value& b = sp[-1];
					bool yes;
					if (a.tag == NUM && b.tag == NUM)
						yes = op == O_LT ? a.n < b.n : op == O_LE ? a.n <= b.n : op == O_GT ? a.n > b.n : a.n >= b.n;
					else if (a.tag == STR && b.tag == STR) {
						const s32 d = compareText(a.s, b.s);
						yes = op == O_LT ? d < 0 : op == O_LE ? d <= 0 : op == O_GT ? d > 0 : d >= 0;
					} else {
						Str* pEvent = mEvents[op == O_LT || op == O_GT ? LT : LE];
						Value h = meta(a, pEvent);
						if (h.tag == NIL)
							h = meta(b, pEvent);
						LEAVE();
						if (h.tag == NIL) {
							fail("\"%1\" compares two numbers or two texts, not %2 and %3", op == O_LT ? "<" : op == O_LE ? "<=" : op == O_GT ? ">" : ">=", said(a), said(b));
							goto failed;
						}
						r = compare(t, h, op == O_GT || op == O_GE, false);
						goto called;
					}
					sp[-2] = boolean(yes);
					sp--;
					continue;
				}
				case O_JMP:
					pc += A;
					if (A < 0 && !beat())
						goto endless;
					continue;
				case O_JF:
					if (!truth(*--sp))
						pc += A;
					continue;
				case O_JT:
					if (truth(*--sp)) {
						pc += A;
						if (A < 0 && !beat())
							goto endless;
					}
					continue;
				case O_JFK:
					if (!truth(sp[-1]))
						pc += A;
					else
						sp--;
					continue;
				case O_JTK:
					if (truth(sp[-1]))
						pc += A;
					else
						sp--;
					continue;
				case O_CALL:
					LEAVE();
					r = enter(t, base + (A & 0xFFF), (A >> 12 & 0xFFF) - 1);
					goto called;
				case O_NCALL: {
					const Native& rNative = mNatives[*pc++];
					LEAVE();
					r = callNative(t, rNative, base + (A & 0xFFF), (A >> 12 & 0xFFF) - 1, nil());
					if (r != OK || rNative.kind != NORMAL)
						goto called;
					AGAIN();
					continue;
				}
				case O_SELFM: {
					const Value o = sp[-1];
					Value v = nil();
					LEAVE();
					if (look(o, K[A], &v, NULL) < 0)
						goto failed;
					AGAIN();
					if (v.tag == NIL) {
						fail("there is no \"%1\" to call here", K[A].s->text);
						goto failed;
					}
					sp[-1] = v;
					*sp++ = o;
					continue;
				}
				case O_TAIL: {
					const s32 at = base + (A & 0xFFF);
					LEAVE();
					if (S[at].tag != FUNC || S[at].f->native != NULL) {
						r = enter(t, at, -1);
						goto called;
					}
					const s32 ret = t->frames[frame].ret;
					const s32 want = t->frames[frame].want;
					t->depth--;
					memmove(S + ret, S + at, (t->sp - at) * sizeof(Value));
					t->sp = ret + t->sp - at;
					r = enter(t, ret, want);
					goto called;
				}
				case O_RET: {
					LEAVE();
					const Frame& g = t->frames[--t->depth];
					const s32 from = base + A;
					r = settle(t, from, t->sp - from, g.ret, g.want);
					goto called;
				}
				case O_DOTS: {
					const s32 have = t->frames[frame].dots;
					const s32 want = A - 1 < 0 ? have : A - 1;
					LEAVE();
					if (!grow(t, t->sp + want + 32))
						goto failed;
					AGAIN();
					const Value* p = S + base - have;
					for (s32 i = 0; i < want; i++)
						*sp++ = i < have ? p[i] : nil();
					continue;
				}
				case O_FPREP: {
					const s32 off = (s32)*pc++;
					Value* p = S + base + A;
					for (s32 i = 0; i < 3; i++) {
						f64 n;
						if (!toNumber(p[i], &n)) {
							LEAVE();
							fail("\"for\" counts with numbers, and this is %1", said(p[i]));
							goto failed;
						}
						p[i] = number(n);
					}
					if (p[2].n == 0.0) {
						LEAVE();
						fail("a step of 0 never ends");
						goto failed;
					}
					if (p[2].n > 0.0 ? !(p[0].n <= p[1].n) : !(p[0].n >= p[1].n))
						pc += off;
					continue;
				}
				case O_FLOOP: {
					const s32 off = (s32)*pc++;
					Value* p = S + base + A;
					p[0].n += p[2].n;
					if (p[2].n > 0.0 ? p[0].n <= p[1].n : p[0].n >= p[1].n) {
						pc += off;
						if (!beat())
							goto endless;
					}
					continue;
				}
				case O_GCALL:
					LEAVE();
					r = each(t, base + (A & 0xFFF), (A >> 12 & 0xFFF) - 1);
					if (r != HERE)
						goto called;
					r = OK;
					AGAIN();
					continue;
				case O_GTEST: {
					const s32 off = (s32)*pc++;
					Value* p = S + base + A;
					if (p[3].tag == NIL)
						sp = p + 3;
					else {
						p[2] = p[3];
						pc += off;
					}
					continue;
				}
				case O_CLOSE: {
					const Value v = S[base + A].tag == CELL ? S[base + A].c->v : S[base + A];
					if (!truth(v))
						continue;
					const Value h = meta(v, mEvents[CLOSE]);
					if (h.tag == NIL) {
						LEAVE();
						fail("a <close> value needs __close in its metatable");
						goto failed;
					}
					sp[0] = h;
					sp[1] = v;
					sp[2] = nil();
					sp += 3;
					LEAVE();
					r = enter(t, t->sp - 3, 0);
					goto called;
				}
				}
				LEAVE();
				fail("this script was made by another version of the editor");
				goto failed;
			endless:
				LEAVE();
				fail(mStarved ? "not enough memory" : "this repeats without end: put wait() inside");
				goto failed;
			}
		called:
			if (r == WAITING || r == OVER || (once && r >= 0))
				return r;
			if (r >= 0)
				continue;
		failed:
			return FAILED;
#undef LEAVE
#undef AGAIN
		}
	}

	// ---- For the quick code ----------------------------------------------------------------------------

	struct Hurry {
		static s32 step(Vm& m) { return m.loop(m.mTask, NULL, true); }
		static s32 enter(Vm& m, Thread* t, s32 at, s32 want) { return m.enter(t, at, want); }
		static s32 native(Vm& m, Thread* t, const Native& rNative, s32 at, s32 want) { return m.callNative(t, rNative, at, want, nil()); }
		static s32 leave(Vm& m, Thread* t, s32 from, s32 n) {
			const Frame& g = t->frames[--t->depth];
			return m.settle(t, from, n, g.ret, g.want);
		}
		static s32 each(Vm& m, Thread* t, s32 at, s32 want) { return m.each(t, at, want); }
		// What the script keeps in its object is where the quick code can find it.
		static void own(Vm& m, const Value& o) {
			const Thread* t = m.mTask->now;
			Env* pEnv = t->frames[t->depth - 1].env;
			if (pEnv->own != NULL || pEnv->self.tag != OBJ || pEnv->self.p != o.p || o.z != 0.0f)
				return;
			const Value v = m.get(m.mFields, o);
			if (v.tag == TAB)
				pEnv->own = v.t;
		}
		static s32 join(Vm& m, Value* p, s32 count) {
			for (s32 i = 0; i < count; i++)
				if (p[i].tag < BOOL || p[i].tag > VEC)
					return 1;
			Text line(m);
			for (s32 i = 0; i < count; i++)
				m.write(line, p[i]);
			*p = line.done();
			return m.mEnded ? m.fail("not enough memory") : OK;
		}
		static s32 function(Vm& m, const Value* pBase, s32 which, Value* pTo) {
			const Thread* t = m.mTask->now;
			const Frame& f = t->frames[t->depth - 1];
			const Proto* p = &f.env->program->protos[which];
			Func* n = (Func*)m.fresh(sizeof(Func) + (p->upCount > 1 ? (p->upCount - 1) * sizeof(Value) : 0), FUNC);
			if (m.mEnded)
				return m.fail("not enough memory");
			n->proto = p;
			n->env = f.env;
			n->bound = nil();
			for (s32 i = 0; i < p->upCount; i++) {
				const s32 u = p->ups[i];
				n->ups[i] = u >= 0 ? pBase[u] : u == -1 ? func(n) : f.func->ups[-2 - u];
			}
			*pTo = func(n);
			return OK;
		}
		static void cell(Vm& m, Value* pSlot) {
			Cell* c = (Cell*)m.fresh(sizeof(Cell), CELL);
			c->v = *pSlot;
			pSlot->tag = CELL;
			pSlot->c = c;
		}
	};
	extern "C" {
		s32 quickStep(Vm& m) { return Hurry::step(m); }
		s32 quickEnter(Vm& m, Thread* t, s32 at, s32 want) { return Hurry::enter(m, t, at, want); }
		s32 quickNative(Vm& m, Thread* t, const Native* pNative, s32 at, s32 want) { return Hurry::native(m, t, *pNative, at, want); }
		s32 quickLeave(Vm& m, Thread* t, s32 from, s32 n) { return Hurry::leave(m, t, from, n); }
		s32 quickEach(Vm& m, Thread* t, s32 at, s32 want) { return Hurry::each(m, t, at, want); }
		f64 quickMath(f64 a, f64 b, s32 op) { return arithmetic(op, a, b); }
		// 1: a function of the script has to answer, so it is done by the instruction itself.
		s32 quickGet(Vm& m, const Value& rFrom, const Value& rKey, Value* pTo) {
			Value call[2];
			Value v = nil();
			const bool typed = rFrom.tag == OBJ && rFrom.z >= TYPES;
			if (typed) {
				// Something of the game with a class or a kind of its own: nothing else is in the way.
				const s32 found = cpp::look(m, rFrom, rKey, &v);
				if (found < 0)
					return FAILED;
				if (found > 0) {
					*pTo = v;
					return OK;
				}
			}
			if (m.look(rFrom, rKey, &v, call) < 0)
				return FAILED;
			if (call[0].tag != NIL)
				return 1;
			if (rFrom.tag == OBJ && !typed)
				Hurry::own(m, rFrom);
			*pTo = v;
			return OK;
		}
		s32 quickGive(Vm& m, const Value& rTo, const Value& rKey, const Value& rValue) {
			Value call[2];
			if (rTo.tag == OBJ && rTo.z >= TYPES) {
				const s32 found = cpp::give(m, rTo, rKey, rValue);
				if (found != 0)
					return found < 0 ? FAILED : OK;
			}
			if (m.give(rTo, rKey, rValue, call) < 0)
				return FAILED;
			if (rTo.tag == OBJ)
				Hurry::own(m, rTo);
			return call[0].tag != NIL ? 1 : OK;
		}
		// thing:name(…): the function and the thing it is called for.
		s32 quickMethod(Vm& m, Value* pAt, const Value& rKey) {
			const Thread* t = m.mTask->now;
			const s32 at = pAt - t->stack;
			const Value o = *pAt;
			Value v = nil();
			if (m.look(o, rKey, &v, NULL) < 0)
				return FAILED;
			if (v.tag == NIL)
				return m.fail("there is no \"%1\" to call here", rKey.s->text);
			t->stack[at] = v;
			t->stack[at + 1] = o;
			return OK;
		}
		// Joins values that are written as they are. 1: one of them is something else.
		s32 quickJoin(Vm& m, Value* pFirst, s32 count) { return Hurry::join(m, pFirst, count); }
		// A function of the script, with what it takes from the one that makes it.
		s32 quickFunction(Vm& m, const Value* pBase, s32 which, Value* pTo) { return Hurry::function(m, pBase, which, pTo); }
		// A local that a function inside takes with it.
		void quickCell(Vm& m, Value* pSlot) { Hurry::cell(m, pSlot); }
		void quickKeep(Vm& m, Table* t, const Value& rKey, const Value& rValue) { m.set(t, rKey, rValue); }
		void quickKeepAt(Vm& m, Table* t, s32 at, const Value& rValue) { m.set(t, number((f64)at), rValue); }
		Table* quickTable(Vm& m, s32 room) {
			Table* p = m.newTable();
			if (room > 0 && !m.mEnded) {
				p->list = (Value*)m.take(room * sizeof(Value));
				p->room = p->list != NULL ? room : 0;
			}
			return p;
		}
	}

	// ---- What is going on ------------------------------------------------------------------------------

	Env* Vm::open(const Program* pProgram, void* pSelf) {
		Linked* pLinked = mLinked;
		while (pLinked != NULL && pLinked->program != pProgram)
			pLinked = pLinked->next;
		if (pLinked == NULL) {
			pLinked = (Linked*)take(sizeof(Linked));
			Value* pConsts = (Value*)take((pProgram->constCount + 1) * sizeof(Value));
			if (pLinked == NULL || pConsts == NULL)
				return NULL;
			for (s32 i = 0; i < pProgram->constCount; i++) {
				const Const& c = pProgram->consts[i];
				if (c.length >= 0)
					pConsts[i] = text(str((const char*)c.data, c.length));
				else if (c.length == -1)
					pConsts[i] = number(*(const f64*)c.data);
				else {
					const f32* p = (const f32*)c.data;
					pConsts[i] = vec(p[0], p[1], p[2]);
				}
			}
			pLinked->program = pProgram;
			pLinked->consts = pConsts;
			pLinked->next = mLinked;
			mLinked = pLinked;
		}
		Env* p = (Env*)take(sizeof(Env));
		Value* pSlots = (Value*)take((pProgram->slots + 1) * sizeof(Value));
		if (p == NULL || pSlots == NULL)
			return NULL;
		for (s32 i = 0; i < pProgram->slots; i++)
			pSlots[i] = nil();
		p->program = pProgram;
		p->consts = pLinked->consts;
		p->slots = pSlots;
		p->self = object(pSelf);
		p->args = newTable();
		p->globals = NULL;
		p->own = NULL;
		p->next = mEnvs;
		mEnvs = p;
		return p;
	}

	void Vm::add(Host& rHost) {
		rHost.tasks = NULL;
		rHost.next = mHosts;
		mHosts = &rHost;
	}

	// Something new begins in an object. It runs at the next step(), or with run().
	Task* Vm::begin(Host& rHost, const Value& rFunc, const Value* pValues, s32 count, s32 event) {
		const Value f = rFunc;
		Value values[8];
		Value* pCopy = values;
		if (count > 8)
			pCopy = (Value*)take(count * sizeof(Value));
		if (pCopy == NULL)
			return NULL;
		for (s32 i = 0; i < count; i++)
			pCopy[i] = pValues[i];
		Task* p = (Task*)take(sizeof(Task));
		if (p != NULL) {
			memset(p, 0, sizeof(Task));
			Thread* t = idle();
			p->owner = &rHost;
			p->main = p->now = t;
			p->event = event;
			p->fresh = true;
			p->wait.test = nil();
			t->task = p;
			t->status = RUNNING;
			if (!mEnded && grow(t, count + 16)) {
				t->stack[0] = f;
				for (s32 i = 0; i < count; i++)
					t->stack[1 + i] = pCopy[i];
				t->sp = 1 + count;
			} else
				p->over = true;
			Task** ppLast = &rHost.tasks;
			while (*ppLast != NULL)
				ppLast = &(*ppLast)->next;
			*ppLast = p;
		}
		if (pCopy != values)
			back(pCopy, count * sizeof(Value));
		return p;
	}

	void Vm::complain() {
		if (mEnded) {
			if (!mSaid)
				port::print("[Lua] There is no memory left in this level: its scripts stop here");
			mSaid = true;
			return;
		}
		Text line(*this);
		line.add("[Lua] ");
		write(line, mError);
		line.add('\0');
		port::print(line.mText);
	}

	// Carries on with a task until it is over or has to wait.
	s32 Vm::run(Task* pTask) {
		if (pTask->over)
			return OVER;
		Task* const pBefore = mTask;
		Block* const pBlocks = mBlocks;
		mBlocks = NULL;
		mInside++;
		mTask = pTask;
		mLeft = BUDGET;
		s32 r = OK;
		if (pTask->fresh) {
			pTask->fresh = false;
			r = enter(pTask->main, 0, 0);
		}
		while (r == OK || r == FAILED) {
			if (r == OK)
				r = loop(pTask, NULL);
			if (r != FAILED)
				break;
			if (mEnded || unwind(pTask, NULL) < 0) {
				pTask->over = true;
				break;
			}
			r = OK;
		}
		if (r == FAILED)
			complain();
		mTask = pBefore;
		cpp::passed(*this);
		mBlocks = pBlocks;
		mInside--;
		return r;
	}

	// The game asks a script something: the answer comes at once, in the middle of whatever is running.
	bool Vm::ask(Host& rHost, const Value& rFunc, const Value* pValues, s32 count, Value* pResult) {
		if (mEnded || mNested > 16)
			return false;
		mInside++;
		Task task;
		memset(&task, 0, sizeof(task));
		Thread* t = idle();
		task.owner = &rHost;
		task.main = task.now = t;
		task.event = -1;
		task.wait.test = nil();
		t->task = &task;
		t->status = RUNNING;
		Task* const pBefore = mTask;
		const s32 left = mLeft;
		mTask = &task;
		mLeft = BUDGET;
		const bool ok = !mEnded && invoke(rFunc, pValues, count, pResult) >= 0;
		if (!ok)
			complain();
		mTask = pBefore;
		mLeft = left;
		rest(t);
		mInside--;
		return ok;
	}

	// One frame of waiting. true: it can carry on.
	bool Vm::ready(Task* pTask) {
		Wait& w = pTask->wait;
		Value result = nil();
		switch (w.kind) {
		case Wait::NONE:
			return true;
		case Wait::TIMER:
		case Wait::GLIDE:
			w.timer++;
			if (w.kind == Wait::GLIDE) {
				f32 part = (f32)w.timer / (f32)w.length;
				if (w.timer >= w.length)
					part = 1.0f;
				else if (w.smooth)
					part = part * part * (3.0f - 2.0f * part);
				for (s32 i = 0; i < 3; i++)
					w.target[i] = w.timer >= w.length ? w.to[i] : w.from[i] + (w.to[i] - w.from[i]) * part;
			}
			if (w.timer < w.length)
				return false;
			break;
		case Wait::ASK: {
			Task* const pBefore = mTask;
			mTask = pTask;
			const s32 r = w.ask(*this, w.who, w.x, &result);
			mTask = pBefore;
			if (r == 1)
				return false;
			break;
		}
		case Wait::TEST: {
			Task* const pBefore = mTask;
			mTask = pTask;
			mLeft = BUDGET;
			const s32 r = invoke(w.test, NULL, 0, &result);
			if (r < 0) {
				pTask->wait.kind = Wait::NONE;
				if (mEnded || unwind(pTask, NULL) < 0) {
					complain();
					pTask->over = true;
				}
				mTask = pBefore;
				return !pTask->over;
			}
			mTask = pBefore;
			if (!truth(result))
				return false;
			result = nil();
			break;
		}
		}
		if (w.slot >= 0 && result.tag != NIL)
			pTask->now->stack[w.slot] = result;
		w.kind = Wait::NONE;
		w.test = nil();
		return true;
	}

	// One frame of everything that is going on in an object.
	void Vm::step(Host& rHost) {
		for (Task* p = rHost.tasks; p != NULL; p = p->next)
			if (!p->over && !p->fresh && p->wait.kind != Wait::NONE && ready(p))
				run(p);
		for (Task* p = rHost.tasks; p != NULL; p = p->next)
			if (!p->over && p->fresh)
				run(p);
		Task** ppTask = &rHost.tasks;
		while (*ppTask != NULL) {
			Task* p = *ppTask;
			if (p->over) {
				*ppTask = p->next;
				rest(p->main);
				back(p, sizeof(Task));
			} else
				ppTask = &p->next;
		}
	}

	bool Vm::busy(Host& rHost, s32 event) {
		for (Task* p = rHost.tasks; p != NULL; p = p->next)
			if (p->event == event && !p->over)
				return true;
		return false;
	}

	void Vm::halt(Host& rHost, s32 event) {
		for (Task* p = rHost.tasks; p != NULL; p = p->next)
			if (p->event == event)
				p->over = true;
	}

	void Vm::drop(Host& rHost) {
		for (Task* p = rHost.tasks; p != NULL; p = p->next)
			p->over = true;
	}

	s32 Vm::halt(const Value& rThread) {
		if (rThread.tag == THREAD && rThread.h->task != NULL && rThread.h->task->main == rThread.h)
			rThread.h->task->over = true;
		return 0;
	}

	// ---- Waiting ---------------------------------------------------------------------------------------

	void Vm::sleep(f64 seconds) {
		mWait.kind = Wait::TIMER;
		mWait.timer = 0;
		mWait.length = frames(seconds) > 1 ? frames(seconds) : 1;
		mWait.test = nil();
		mWaiting = true;
	}

	void Vm::glide(void* pTarget, const f32* pTo, f64 seconds, bool smooth) {
		sleep(seconds);
		mWait.kind = Wait::GLIDE;
		mWait.smooth = smooth;
		mWait.target = (f32*)pTarget;
		for (s32 i = 0; i < 3; i++) {
			mWait.from[i] = mWait.target[i];
			mWait.to[i] = pTo[i];
		}
	}

	void Vm::until(AskFn ask, void* pWho, f32 x) {
		mWait.kind = Wait::ASK;
		mWait.ask = ask;
		mWait.who = pWho;
		mWait.x = x;
		mWait.test = nil();
		mWaiting = true;
	}

	void Vm::until(const Value& rTest) {
		mWait.kind = Wait::TEST;
		mWait.test = rTest;
		mWaiting = true;
	}

	bool Vm::every(f64 seconds) {
		const s32 n = frames(seconds);
		return n <= 1 || (mFrame > 0 && mFrame % n == 0);
	}

	f64 Vm::random() {
		mSeed = mSeed * 1664525 + 1013904223;
		return (f64)(mSeed >> 8) / 16777216.0;
	}

	// ---- The beginning ---------------------------------------------------------------------------------

	void Vm::init(const Native* pNatives, s32 nativeCount, const Module* pModules, s32 moduleCount, u32 seed, bool forever) {
		memset(this, 0, sizeof(Vm));
		mForever = forever;
		mNatives = pNatives;
		mNativeCount = nativeCount;
		mSeed = seed;
		mError = nil();
		mSpare = (u8*)port::memory(*this, CHUNK);
		mStringMask = 255;
		mStrings = (Str**)take(256 * sizeof(Str*));
		mGrayRoom = 256;
		mGray = (Thing**)take(mGrayRoom * sizeof(Thing*));
		mFuncs = (Func**)take((nativeCount + 1) * sizeof(Func*));
		if (mSpare == NULL || mStrings == NULL || mGray == NULL || mFuncs == NULL) {
			mEnded = true;
			return;
		}
		mModules = (Module*)take((moduleCount + 1) * sizeof(Module));
		if (mModules == NULL) {
			mEnded = true;
			return;
		}
		mModuleCount = moduleCount;
		for (s32 i = 0; i < moduleCount; i++) {
			mModules[i] = pModules[i];
			mModules[i].value = nil();
		}
		memset(mStrings, 0, 256 * sizeof(Str*));
		memset(mFuncs, 0, (nativeCount + 1) * sizeof(Func*));
		for (s32 i = 0; i < EVENT_COUNT; i++) {
			mEvents[i] = str(cEvents[i], strlen(cEvents[i]));
			mEvents[i]->kept = 1;
			if (i == INDEX)
				mIndex = mEvents[i];
		}
		static const char* const cLibs[] = { NULL, "", "self", ":", "string", "_G", "kept", "shared", "args" };
		for (s32 i = 1; i < LIB_FREE; i++) {
			Str* s = str(cLibs[i], strlen(cLibs[i]));
			s->lib = (u8)i;
			s->kept = 1;
		}
		mLibCount = LIB_FREE;
		for (s32 i = 0; i < nativeCount; i++) {
			// "player.jump", ":unit", "wait", "self.position="
			const char* pKey = pNatives[i].key;
			if (strncmp(pKey, "MR.", 3) == 0)
				continue;
			const char* pName = pKey[0] == ':' ? pKey + 1 : strchr(pKey, '.');
			Str* pLib;
			if (pKey[0] == ':')
				pLib = str(":", 1);
			else if (pName == NULL) {
				pLib = str("", 0);
				pName = pKey;
			} else {
				pLib = str(pKey, pName - pKey);
				pName++;
			}
			if (pLib->lib == LIB_NONE && mLibCount < LIB_MAX) {
				pLib->lib = (u8)mLibCount++;
				pLib->kept = 1;
			}
			u32 length = strlen(pName);
			const bool put = pName[length - 1] == '=';
			Str* s = str(pName, put ? length - 1 : length);
			s->kept = 1;
			Member* p = (Member*)take(sizeof(Member));
			if (p == NULL)
				return;
			p->lib = pLib->lib;
			p->put = put;
			p->native = (u16)i;
			p->next = s->members;
			s->members = p;
		}
		mShared = newTable();
		mKept = newTable();
		mKept->lib = LIB_KEPT;
		mFields = newTable();
		mNext = 0x20000;
		if (forever && mNext > port::room(*this) / 2)
			mNext = port::room(*this) / 2;
	}
}
