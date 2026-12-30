#pragma once

#include "LuaVm.h"

// The C++ of the game, as the scripts reach it: "cpp" is in LuaCpp.cpp, "kamek" in LuaKamek.cpp.
namespace lua {
	enum TypeKind { T_VOID, T_BOOL, T_S8, T_U8, T_S16, T_U16, T_S32, T_U32, T_S64, T_U64, T_F32, T_F64, T_TEXT, T_WIDE, T_VEC, T_ACTOR, T_CLASS, T_POINTER, T_ARRAY, T_FUNC };

	// What a function takes and gives back.
	struct Sign {
		s16 result;
		bool byValue; // the result is a whole struct, not a pointer to one
		s16 count;
		s16 args[16];
	};
	struct Type {
		Str* name;
		u8 kind;
		bool actor;
		s32 size;
		s32 of; // what it points to or is made of; of a class, the one it comes from
		s32 count;
		Table* methods; // what the scripts put in it
		Table* traits;  // what the game has in it
		u32 vtable;
		s32 vtableSize;
		s32 vtableAt;
		Sign* sign;
	};
	struct Trait {
		u8 how;
		u8 shift;
		u8 bits;
		s16 type;
		s32 at;
		u32 address;
		Sign* sign;
		Str* symbol;
		Value direct;
		Value called;
	};
	struct Cpp {
		Type* types;
		s32 count;
		s32 room;
		Table* names;
		Table* held;
		Table* signs;
		Table* makers; // the objects of the level a script makes
	};
	struct Block {
		Block* next;
		u32 size;
		u32 pad[2];
	};

	// All the registers, as the few instructions in LuaKamek.cpp save them.
	struct Registers {
		u32 r[32];
		u32 cr;
		u32 lr;
		u32 ctr;
		u32 pc; // where the game goes on
		f64 f[32];
	};
	struct Row {
		Row() : words(0), reals(0) {
			memset(&regs, 0, sizeof(regs));
			memset(more, 0, sizeof(more));
		}
		void add(u32 w) {
			if (words < 8)
				regs.r[3 + words] = w;
			else if (words < 16)
				more[words - 8] = w;
			words++;
		}
		Registers regs;
		u32 more[8];
		s32 words;
		s32 reals;
	};

	const TVec3f* lasting(const Value& v);

	namespace cpp {
		s32 look(Vm& m, const Value& o, const Value& rKey, Value* pResult);
		s32 give(Vm& m, const Value& o, const Value& rKey, const Value& rValue);
		s32 member(Vm& m, s32 id, const Value& rKey, Value* pResult);
		bool math(Vm& m, bool minus, const Value& a, const Value& b, Value* pResult);
		bool isActor(Vm& m, const Value& v);
		void write(Vm& m, Text& rText, const Value& v);
		void mark(Vm& m);
		void defined(Vm& m, s32 id, const Value& rKey, const Value& rFunc);
		void hold(Vm& m, const Value& v);
		void* even(void* p);
		void* passing(Vm& m, u32 size);
		void passed(Vm& m);
		s32 wrap(f64 n);
		const wchar_t* wide(Vm& m, const Value& rText);

		Sign* sign(Vm& m, const Value& rText);
		Value typed(Vm& m, const void* p, s32 id);
		s32 classOf(Vm& m, const char* pName);
		Value function(Vm& m, u32 at, Sign* pSign);
		s32 foreign(Vm& m, Value* a, s32 n);
		s32 call(Vm& m, Value* a, s32 n, u32 at, const Sign& s, bool self);
		bool read(Vm& m, const Row& rRow, s32& rWords, s32& rReals, s32 id, const u32* pMore, Value* pResult);
		bool answer(Vm& m, Registers& rRegs, const Sign& s, const Value& v, u32 place);
		s32 making(Vm& m, Value* a, s32 n);
		Value maker(Vm& m, const char* pName);
		Value registers(Vm& m, Registers* pRegs);

		// In LuaKamek.cpp
		u32 symbol(Vm& m, const char* pName, u32 length);
		u32 address(Vm& m, const Value& v);
		u32 callback(Vm& m, const Value& rFunc, Sign* pSign, s32 self);
		Value madeHere(Vm& m, u32 at);
	}

	namespace port {
		void call(Vm& m, u32 at, Registers& rRegs, const u32* pMore);
		void* raw(u32 size, void* pHeap, s32 align); // as "new" in the game
		void free(void* p);
	}
}
