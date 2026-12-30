#pragma once

#include "syati.h"

// The machine that runs the scripts of the editor. A script comes as small instructions, written by the
// editor in the source file with its name. All of Lua 5.4 is here: tables, metatables, coroutines, texts.
// Memory comes from the heap of the level and is cleaned between one frame and the next.
namespace lua {
	enum Tag { NIL, BOOL, NUM, STR, VEC, TAB, FUNC, OBJ, THREAD, CELL };

	class Vm;
	struct Str;
	struct Table;
	struct Func;
	struct Cell;
	struct Thread;
	struct Task;
	struct Env;
	struct Cpp;
	struct Block;

	struct Value {
		union {
			f64 n;
			f32 xy[2];
			s32 b;
			void* p;
			Str* s;
			Table* t;
			Func* f;
			Cell* c;
			Thread* h;
		};
		f32 z;
		u32 tag;
	};

	// What the memory cleaner needs to know about each thing it looks after.
	struct Thing {
		Thing* next;
		u8 kind;
		u8 marked;
	};

	// A library member the game gives: what a name means in "player", "self" and so on.
	struct Member {
		u8 lib;
		bool put;
		u16 native;
		Member* next;
	};

	// Texts are kept once each, so that comparing two of them is comparing two pointers.
	struct Str : public Thing {
		u8 lib;
		u8 kept;
		u32 hash;
		u32 length;
		Str* chain;
		Member* members;
		char text[4];
	};

	struct Node {
		Value key;
		Value value;
	};

	// A list for 1, 2, 3... and pairs, in the order they came, for the rest.
	struct Table : public Thing {
		u8 lib;
		s16 type; // of the class it holds the functions of, from 1
		Value* list;
		s32 count;
		s32 room;
		Node* nodes;
		s32 used;
		s32 nodeRoom;
		s32 live;
		u32* index;
		u32 mask;
		Table* meta;
		Env* env;
	};

	struct Cell : public Thing {
		Value v;
	};

	// ---- What the editor writes
	// The same function as instructions of the console, which do the common things at once and leave the rest
	// to Vm::loop. starts: for each instruction of the script, where it begins in there; 0, it cannot be the first.
	struct Quick {
		const u32* code;
		u16 starts[2];
	};
	struct Proto {
		const char* name;
		const u32* code;
		const u16* lines;
		const s16* ups; // 0 and up: a slot of the function around · -1 itself · -2 and down: one it took itself
		u16 upCount;
		u16 max;
		u8 params;
		u8 dots;
		const Quick* quick; // NULL: there is none
	};
	struct Const {
		s32 length; // of a text · -1 a number · -2 a vec
		const void* data;
	};
	struct Global {
		const char* name;
		s32 slot;
	};
	struct Program {
		const char* name;
		const Proto* protos;
		const Const* consts;
		s32 constCount;
		s32 slots;
		const Global* globals;
		s32 globalCount;
	};

	typedef s32 (*NativeFn)(Vm& m, Value* a, s32 n);
	enum Kind { NORMAL, WAITS, STOPS, PCALL, XPCALL, RESUME, WRAPPED, YIELD, SPAWN, REQUIRE, PAIRS, TOSTRING };
	struct Native {
		const char* key;
		NativeFn fn;
		const char* signs; // one letter for each value; a capital one may be missing
		const char* spec;  // the same with names: "place:vec, how:smooth|steady=smooth"
		u8 kind;
		bool prop;         // read without calling it
	};

	struct Func : public Thing {
		const Proto* proto;
		Env* env;
		const Native* native;
		Value bound;
		Value ups[1];
	};

	struct Frame {
		u8 kind;
		Func* func;
		const Proto* proto;
		Env* env;
		const u32* pc;
		s32 base;
		s32 ret;
		s32 want;
		s32 dots;
		Value handler;
	};

	enum Status { SUSPENDED, RUNNING, WOKEN, DEAD };
	struct Thread : public Thing {
		Value* stack;
		s32 room;
		s32 sp;
		Frame* frames;
		s32 depth;
		s32 frameRoom;
		u8 status;
		bool pending;
		bool wrapped;
		bool shown; // a script may hold it: it is not used again
		s32 at;
		s32 want;
		s32 hosts;
		Thread* parent;
		Task* task;
	};

	typedef s32 (*AskFn)(Vm& m, void* who, f32 x, Value* result); // 1 still waiting, 0 over, -1 a mistake
	struct Wait {
		enum { NONE, TIMER, GLIDE, ASK, TEST };
		u8 kind;
		bool smooth;
		s32 timer;
		s32 length;
		s32 slot;
		f32* target;
		f32 from[3];
		f32 to[3];
		AskFn ask;
		void* who;
		f32 x;
		Value test;
	};

	// The object whose script runs, with everything going on in it.
	struct Host {
		void* actor;
		Env* env;
		Task* tasks;
		Host* next;
		Value mail;  // what other scripts sent it
		Value hooks; // its functions in the place of those of the game
	};
	struct Task {
		Host* owner;
		Thread* main;
		Thread* now;
		s32 event;
		Wait wait;
		bool over;
		bool fresh;
		Task* next;
	};

	// One script in one object: its own names and settings.
	struct Linked {
		const Program* program;
		Value* consts;
		Linked* next;
	};
	struct Env {
		const Program* program;
		Value* consts;
		Value* slots;
		Value self;
		Table* args;
		Table* globals;
		Env* next;
		Table* own;      // what the script keeps in self, once there is something
	};
	struct Module {
		const char* name;
		const Program* program;
		u8 state;
		Value value;
	};

	struct HostCall {
		Value result;
		bool done;
	};

	enum Result { FAILED = -1, OK, WAITING, OVER, HERE }; // HERE: all done, without leaving the function

	// ---- Values
	inline Value nil() { Value v; v.n = 0.0; v.z = 0.0f; v.tag = NIL; return v; }
	inline Value number(f64 n) { Value v; v.n = n; v.tag = NUM; return v; }
	inline bool isActor(const Value& v) { return v.tag == OBJ && v.z == 0.0f; }
	inline Value boolean(bool b) { Value v; v.n = 0.0; v.b = b ? 1 : 0; v.tag = BOOL; return v; }
	inline Value vec(f32 x, f32 y, f32 z) { Value v; v.xy[0] = x; v.xy[1] = y; v.z = z; v.tag = VEC; return v; }
	// Something of the level. A screen or a sensor of the game has a mark: it is not an object with a place.
	// From TYPES on it is a pointer to something of a type known to "cpp".
	enum { ACTOR, SCREEN, SENSOR, TYPES = 16 };
	inline Value object(const void* p, s32 mark = ACTOR) { Value v; v.n = 0.0; v.p = (void*)p; v.z = (f32)mark; v.tag = p != NULL ? OBJ : NIL; return v; }
	inline Value text(Str* s) { Value v; v.n = 0.0; v.s = s; v.tag = STR; return v; }
	inline Value table(Table* t) { Value v; v.n = 0.0; v.t = t; v.tag = TAB; return v; }
	inline Value func(Func* f) { Value v; v.n = 0.0; v.f = f; v.tag = FUNC; return v; }
	inline Value thread(Thread* h) { Value v; v.n = 0.0; v.h = h; v.tag = THREAD; return v; }
	inline bool truth(const Value& v) { return v.tag != NIL && (v.tag != BOOL || v.b != 0); }
	inline s32 whole(const Value& v) { return v.n >= 2147483647.0 ? 2147483647 : v.n <= -2147483647.0 ? -2147483647 : (s32)v.n; }
	inline s32 frames(f64 seconds) { return seconds > 0.0 ? (s32)((f32)seconds * 60.0f + 0.5f) : 0; }

	// A text that is being put together.
	class Text {
	public:
		Text(Vm& rVm);
		~Text();
		void add(const char* pText, u32 length);
		void add(const char* pText);
		void add(char c) { add(&c, 1); }
		void add(const Value& rValue);
		Value done();
		char* mText;
		u32 mLength;
		u32 mRoom;
	private:
		Vm& mVm;
		char mShort[128];
	};

	class Vm {
	public:
		void init(const Native* pNatives, s32 nativeCount, const Module* pModules, s32 moduleCount, u32 seed, bool forever = false);

		// ---- Running
		Env* open(const Program* pProgram, void* pSelf);
		void add(Host& rHost);
		Task* begin(Host& rHost, const Value& rFunc, const Value* pValues, s32 count, s32 event);
		s32 run(Task* pTask);
		bool ask(Host& rHost, const Value& rFunc, const Value* pValues, s32 count, Value* pResult);
		bool ready(Task* pTask);
		void drop(Host& rHost);
		void step(Host& rHost);
		bool busy(Host& rHost, s32 event);
		void halt(Host& rHost, s32 event);
		void frame();
		void complain();
		Host* hosts() const { return mHosts; }
		void mark(const Value& rValue);
		void mark(Thing* pThing);

		// ---- For the functions of the game
		s32 fail(const char* pText, const char* pA = "", const char* pB = "", const char* pC = "");
		void sleep(f64 seconds);
		void glide(void* pTarget, const f32* pTo, f64 seconds, bool smooth);
		void until(AskFn ask, void* pWho, f32 x = 0.0f);
		void until(const Value& rTest);
		s32 halt(const Value& rThread);
		bool every(f64 seconds);
		f64 seconds() const { return mFrame / 60.0; }
		void* host() const { return mTask != NULL ? mTask->owner->actor : NULL; }
		Value* room(Value*& rA, s32 count);
		s32 invoke(const Value& rFunc, const Value* pValues, s32 count, Value* pResult);

		// ---- Values
		Str* str(const char* pText, u32 length);
		Value string(const char* pText);
		const char* keep(const Value& rText);
		const wchar_t* wide(const Value& rText);
		Value narrow(const wchar_t* pText);
		Table* newTable();
		Func* newFunc(const Native* pNative, const Value& rBound);
		Thread* newThread();
		Value get(Table* pTable, const Value& rKey);
		Value get(Table* pTable, const char* pKey);
		void set(Table* pTable, const Value& rKey, const Value& rValue);
		void set(Table* pTable, const char* pKey, const Value& rValue);
		bool after(Table* pTable, const Value& rKey, Value* pPair);
		bool toNumber(const Value& rValue, f64* pNumber);
		void write(Text& rText, const Value& rValue);
		s32 shown(const Value& rValue, Value* pText);
		s32 look(const Value& rFrom, const Value& rKey, Value* pResult, Value* pCall);
		s32 give(const Value& rTo, const Value& rKey, const Value& rValue, Value* pCall);
		s32 now(const Value& rFrom, const Value& rKey, Value* pResult);
		s32 less(const Value& rA, const Value& rB, bool* pResult);
		Value meta(const Value& rValue, Str* pEvent);
		Table* fields(void* pObject);
		f64 random();
		void* take(u32 size);
		void back(void* p, u32 size);
		u32 used() const { return mUsed; }

		// The quick code reads the first four by itself.
		Task* mTask;
		s32 mLeft;       // jumps back and calls until a script is stopped
		bool mEnded;
		bool mStarved;
		Func** mFuncs;
		Str* mIndex;     // "__index"
		s32 mFrame;
		u32 mSeed;
		Table* mShared;
		Table* mKept;
		Value mError;
		const Native* mNatives;
		s32 mNativeCount;
		Cpp* mCpp;
		Block* mBlocks;  // what lasts until the script that runs now stops
		s32 mInside;     // how many are running, one inside the other
		bool mForever;   // the machine of the whole mod, not of a level
		s32 mNested;
		void (*mChanged)(Vm& m, Str* pName, const Value& rValue); // something new in "kept"

		enum { LIB_NONE, LIB_GLOBAL, LIB_SELF, LIB_VEC, LIB_STRING, LIB_G, LIB_KEPT, LIB_SHARED, LIB_ARGS, LIB_FREE, LIB_MAX = 48 };
		enum { ADD, SUB, MUL, DIV, MOD, IDIV, POW, BAND, BOR, BXOR, SHL, SHR, UNM, BNOT, INDEX, NEWINDEX, CALL, EQ, LT, LE, LEN, CONCAT, TOTEXT, NAME, PAIRSOF, METATABLE, CLOSE, EVENT_COUNT };
		Str* mEvents[EVENT_COUNT];

	private:
		friend struct Hurry;
		// ---- Memory
		void* fresh(u32 size, u8 kind);
		void clean();
		void trace(Thing* pThing);
		void sweep();
		void release(Thing* pThing);
		bool grow(Thread* pThread, s32 top);
		void rebuild(Table* pTable);
		u32 slot(Table* pTable, const Value& rKey);
		void put(Table* pTable, const Value& rKey, const Value& rValue);

		// ---- Calls
		Table* lib(const Value& rName, Env* pEnv);
		Func* native(s32 index);
		Value member(Table* pTable, const Value& rKey, bool* pFound);
		s32 fit(const Native& rNative, Value* a, s32* pCount);
		s32 enter(Thread* t, s32 at, s32 want);
		s32 callNative(Thread* t, const Native& rNative, s32 at, s32 want, const Value& rBound);
		s32 guard(Thread* t, u8 kind, s32 at, s32 want, const Value& rHandler);
		s32 settle(Thread* t, s32 from, s32 n, s32 at, s32 want);
		s32 back(Thread* co, bool ok, s32 from, s32 n);
		s32 loop(Task* pTask, HostCall* pHost, bool once = false);
		s32 each(Thread* t, s32 at, s32 want);
		s32 unwind(Task* pTask, HostCall* pHost);
		s32 start(Thread* co, Thread* pFrom, s32 from, s32 n);
		s32 require(Thread* t, s32 at, s32 want, s32 n);
		s32 event(Thread* t, s32 which, s32 op);
		s32 compare(Thread* t, const Value& rFunc, bool swap, bool negate);
		bool mixed(s32 op, const Value& a, const Value& b, Value* pResult);
		s32 where(Text& rText);
		Thread* idle();
		void rest(Thread* pThread);
		bool beat() { return --mLeft >= 0 && !mStarved; }

		Str** mStrings;
		u32 mStringMask;
		u32 mStringCount;
		Table* mLibs[LIB_MAX];
		s32 mLibCount;
		Module* mModules;
		s32 mModuleCount;
		Table* mFields;
		Env* mEnvs;
		Linked* mLinked;
		Host* mHosts;
		Thread* mIdle;
		Wait mWait;
		bool mWaiting;
		bool mFull;
		bool mSaid;

		void* mFree[17];
		void* mBig[20];
		u8* mChunk;
		u32 mChunkLeft;
		u8* mSpare;
		Thing* mThings;
		Thing** mGray;
		s32 mGrayCount;
		s32 mGrayRoom;
		bool mGrayLost;
		u32 mUsed;
		u32 mTaken;
		u32 mNext;
		friend class Text;
	};

	// ---- What the game gives to the machine
	namespace port {
		void* memory(const Vm& m, u32 size); // NULL when there is no more
		u32 room(const Vm& m); // how much there is in all, 0 when nobody knows
		bool allowed(const Vm& m, const char* pKey); // some functions need a level
		void print(const char* pText);
		void date(s32* pParts); // second, minute, hour, day, month from 0, year, day of the week, day of the year
	}

	// Goes on with the quick code of a script for as long as there is some. Written by the editor too.
	extern "C" s32 cQuick(Vm& m, Thread* t, const bool* pDone);
	s32 next(Vm& m, Value* a, s32 n);
	s32 nextInList(Vm& m, Value* a, s32 n);

	// The functions every script can use, in LuaLib.cpp. The rest is in LuaObject.cpp and LuaNatives.cpp.
	extern const Native cNatives[];
	extern const s32 cNativeCount;
	extern const Module cModules[];
	extern const s32 cModuleCount;
}
