#include "LuaObject.h"

// What a script knows of the C++ of the game: the classes with where each member is, pointers, and classes
// of its own that come from those of the game. A pointer is an object with the number of its type in "z".
namespace lua {
namespace {
	struct Known {
		const char* name;
		u8 kind;
		u8 size;
	};
	// In the order of TypeKind. The rest are other names of the same ones.
	const Known cKnown[] = {
		{ "void", T_VOID, 0 }, { "bool", T_BOOL, 1 }, { "s8", T_S8, 1 }, { "u8", T_U8, 1 }, { "s16", T_S16, 2 }, { "u16", T_U16, 2 }, { "s32", T_S32, 4 }, { "u32", T_U32, 4 },
		{ "s64", T_S64, 8 }, { "u64", T_U64, 8 }, { "f32", T_F32, 4 }, { "f64", T_F64, 8 }, { "text", T_TEXT, 4 }, { "wide", T_WIDE, 4 }, { "vec", T_VEC, 12 }, { "object", T_ACTOR, 4 },
		{ "int", T_S32, 4 }, { "float", T_F32, 4 }, { "double", T_F64, 8 }, { "char", T_S8, 1 }, { "address", T_U32, 4 }, { "TVec3f", T_VEC, 12 }, { "Vec", T_VEC, 12 }
	};
	const s32 BASE = 16;
	const s32 KNOWN = sizeof(cKnown) / sizeof(cKnown[0]);
	const u32 MAGIC = 0x4C756156; // "LuaV", before a table of functions made here

	enum { FIELD, METHOD, STATIC, VIRTUAL };

	inline bool isSpace(char c) { return c == ' ' || c == '\t' || c == '\n'; }
	void trim(const char*& rText, u32& rLength) {
		while (rLength > 0 && isSpace(*rText)) {
			rText++;
			rLength--;
		}
		while (rLength > 0 && isSpace(rText[rLength - 1]))
			rLength--;
	}
	u32 readNumber(const char*& rText) {
		u32 n = 0;
		if (rText[0] == '0' && (rText[1] | 32) == 'x') {
			for (rText += 2;; rText++) {
				const char c = *rText | 32;
				if (*rText >= '0' && *rText <= '9')
					n = n * 16 + (*rText - '0');
				else if (c >= 'a' && c <= 'f')
					n = n * 16 + (c - 'a' + 10);
				else
					return n;
			}
		}
		for (; *rText >= '0' && *rText <= '9'; rText++)
			n = n * 10 + (*rText - '0');
		return n;
	}

	Cpp& cppOf(Vm& m) {
		if (m.mCpp != NULL)
			return *m.mCpp;
		static Cpp sNone;
		Cpp* p = (Cpp*)m.take(sizeof(Cpp));
		Type* pTypes = (Type*)m.take(64 * sizeof(Type));
		if (p == NULL || pTypes == NULL) {
			m.mEnded = true;
			memset(&sNone, 0, sizeof(sNone));
			return sNone;
		}
		memset(p, 0, sizeof(Cpp));
		memset(pTypes, 0, 64 * sizeof(Type));
		p->types = pTypes;
		p->room = 64;
		p->count = BASE;
		p->names = m.newTable();
		p->held = m.newTable();
		p->signs = m.newTable();
		p->makers = m.newTable();
		m.mCpp = p;
		for (s32 i = 0; i < KNOWN; i++) {
			if (i < BASE) {
				pTypes[i].name = m.str(cKnown[i].name, strlen(cKnown[i].name));
				pTypes[i].name->kept = 1;
				pTypes[i].kind = cKnown[i].kind;
				pTypes[i].size = cKnown[i].size;
				pTypes[i].of = -1;
			}
			m.set(p->names, cKnown[i].name, number(cKnown[i].kind));
		}
		return *p;
	}
	inline Type& typeAt(Vm& m, s32 id) { return cppOf(m).types[id]; }

	s32 newType(Vm& m, u8 kind, s32 size, s32 of, const char* pName, u32 length) {
		Cpp& c = cppOf(m);
		if (c.count == c.room) {
			Type* pNew = (Type*)m.take(c.room * 2 * sizeof(Type));
			if (pNew == NULL)
				return m.fail("not enough memory");
			memcpy(pNew, c.types, c.room * sizeof(Type));
			memset(pNew + c.room, 0, c.room * sizeof(Type));
			m.back(c.types, c.room * sizeof(Type));
			c.types = pNew;
			c.room *= 2;
		}
		Type& t = c.types[c.count];
		t.kind = kind;
		t.size = size;
		t.of = of;
		t.vtableAt = -1;
		t.name = m.str(pName, length);
		t.name->kept = 1;
		m.set(c.names, text(t.name), number(c.count));
		return c.count++;
	}

	s32 typeOf(Vm& m, const char* pText, u32 length);

	// "(HitSensor*, s32) -> bool", or the same without brackets.
	Sign* signOf(Vm& m, const char* pText, u32 length) {
		trim(pText, length);
		Cpp& c = cppOf(m);
		const Value key = text(m.str(pText, length));
		const Value known = m.get(c.signs, key);
		if (known.tag == OBJ)
			return (Sign*)known.p;
		Sign* s = (Sign*)m.take(sizeof(Sign));
		if (s == NULL) {
			m.fail("not enough memory");
			return NULL;
		}
		memset(s, 0, sizeof(Sign));
		const char* p = pText;
		const char* const pEnd = pText + length;
		const bool bracket = p < pEnd && *p == '(';
		if (bracket)
			p++;
		const char* pFrom = p;
		s32 depth = 0;
		bool over = false;
		while (!over) {
			const bool arrow = p + 1 < pEnd && p[0] == '-' && p[1] == '>';
			over = p >= pEnd || (depth == 0 && (bracket ? *p == ')' : arrow));
			if (over || (depth == 0 && *p == ',')) {
				const char* pArg = pFrom;
				u32 argLength = p - pFrom;
				trim(pArg, argLength);
				if (argLength > 0) {
					const s32 id = typeOf(m, pArg, argLength);
					if (id < 0)
						return NULL;
					if (s->count == 16) {
						m.fail("16 values at most: %1", key.s->text);
						return NULL;
					}
					s->args[s->count++] = id;
				}
				pFrom = p + 1;
			} else if (*p == '(' || *p == '<')
				depth++;
			else if (*p == ')' || (*p == '>' && p[-1] != '-'))
				depth--;
			if (!over)
				p++;
		}
		while (p < pEnd && *p != '>')
			p++;
		if (p < pEnd) {
			const char* pResult = p + 1;
			u32 resultLength = pEnd - pResult;
			trim(pResult, resultLength);
			if (resultLength > 0 && *pResult == '=') {
				s->byValue = true;
				pResult++;
				resultLength--;
			}
			const s32 id = typeOf(m, pResult, resultLength);
			if (id < 0)
				return NULL;
			s->result = id;
		}
		m.set(cppOf(m).signs, key, object(s));
		key.s->kept = 1;
		return s;
	}

	s32 typeOf(Vm& m, const char* pText, u32 length) {
		trim(pText, length);
		if (length > 6 && strncmp(pText, "const ", 6) == 0)
			return typeOf(m, pText + 6, length - 6);
		if (length == 0)
			return m.fail("a type is missing");
		const Value known = m.get(cppOf(m).names, text(m.str(pText, length)));
		if (known.tag == NUM)
			return (s32)known.n;
		const char last = pText[length - 1];
		if (length > 3 && strncmp(pText, "fn ", 3) == 0) {
			Sign* s = signOf(m, pText + 3, length - 3);
			const s32 id = s != NULL ? newType(m, T_FUNC, 4, -1, pText, length) : FAILED;
			if (id >= 0)
				typeAt(m, id).sign = s;
			return id;
		}
		if (last == '*' || last == '&') {
			const s32 of = typeOf(m, pText, length - 1);
			return of < 0 ? of : newType(m, T_POINTER, 4, of, pText, length);
		}
		if (last == ']') {
			// The first pair of brackets counts the outer list.
			u32 from = 0;
			while (from < length && pText[from] != '[')
				from++;
			u32 to = from;
			while (to < length && pText[to] != ']')
				to++;
			char inner[96];
			if (from + (length - to) > sizeof(inner))
				return m.fail("this type is too long: %1", pText);
			memcpy(inner, pText, from);
			memcpy(inner + from, pText + to + 1, length - to - 1);
			const char* pCount = pText + from + 1;
			const s32 count = readNumber(pCount);
			const s32 of = typeOf(m, inner, from + length - to - 1);
			if (of < 0)
				return of;
			const s32 id = newType(m, T_ARRAY, typeAt(m, of).size * count, of, pText, length);
			if (id >= 0)
				typeAt(m, id).count = count;
			return id;
		}
		return newType(m, T_CLASS, 0, -1, pText, length);
	}

	// The type a script names, with a text or with the class itself.
	s32 typeIn(Vm& m, const Value& v) {
		if (v.tag == TAB && v.t->type != 0)
			return v.t->type - 1;
		if (v.tag == STR)
			return typeOf(m, v.s->text, v.s->length);
		return m.fail("a class or the name of a type is needed here");
	}

	s32 wrong(Vm& m, s32 id, const Value& v) {
		Value shown;
		if (m.shown(v, &shown) < 0)
			return FAILED;
		return m.fail("a value of the kind %1 is needed, and this is %2", typeAt(m, id).name->text, shown.s->text);
	}

	// ---- Reading and writing memory

	inline Value pointer(u32 at, s32 type) {
		Value v = object((void*)(size_t)at);
		v.z = (f32)(TYPES + type);
		return v;
	}
	inline s32 typeId(const Value& v) { return (s32)v.z - TYPES; }

	Value load(Vm& m, s32 id, u32 at) {
		const Type& t = typeAt(m, id);
		void* p = (void*)(size_t)at;
		switch (t.kind) {
		case T_BOOL: return boolean(*(u8*)p != 0);
		case T_S8: return number(*(s8*)p);
		case T_U8: return number(*(u8*)p);
		case T_S16: return number(*(s16*)p);
		case T_U16: return number(*(u16*)p);
		case T_S32: return number(*(s32*)p);
		case T_U32: return number(*(u32*)p);
		case T_S64: return number(((s32*)p)[0] * 4294967296.0 + ((u32*)p)[1]);
		case T_U64: return number(((u32*)p)[0] * 4294967296.0 + ((u32*)p)[1]);
		case T_F32: return number(*(f32*)p);
		case T_F64: return number(*(f64*)p);
		case T_TEXT: return m.string(*(const char**)p);
		case T_WIDE: return *(void**)p != NULL ? m.narrow(*(const wchar_t**)p) : nil();
		case T_VEC: return vec(((f32*)p)[0], ((f32*)p)[1], ((f32*)p)[2]);
		case T_ACTOR: return object(*(void**)p);
		case T_POINTER: return pointer(*(u32*)p, t.of);
		case T_ARRAY: return pointer(at, t.of);
		case T_CLASS: return pointer(at, id);
		case T_FUNC: return *(u32*)p != 0 ? cpp::function(m, *(u32*)p, t.sign) : nil();
		}
		return nil();
	}

	// The whole number that fills the same bytes.
	s32 plain(Vm& m, s32 id) {
		const s32 size = typeAt(m, id).size;
		return size == 1 ? T_U8 : size == 2 ? T_U16 : T_U32;
	}

	// A value as the 32 bits of a register. false: it is of another kind.
	bool word(Vm& m, s32 id, const Value& v, u32* pWord) {
		const Type& t = typeAt(m, id);
		switch (t.kind) {
		case T_BOOL:
			*pWord = v.tag == NUM ? v.n != 0.0 : truth(v);
			return true;
		case T_S8: case T_U8: case T_S16: case T_U16: case T_S32: case T_U32:
			if (v.tag == BOOL)
				*pWord = v.b;
			else if (v.tag == NUM)
				*pWord = (u32)cpp::wrap(v.n);
			else if (v.tag == OBJ || v.tag == NIL)
				*pWord = v.tag == OBJ ? (u32)(size_t)v.p : 0;
			else
				return false;
			return true;
		case T_TEXT:
			if (v.tag == STR)
				*pWord = (u32)(size_t)m.keep(v);
			else if (v.tag == OBJ || v.tag == NIL)
				*pWord = v.tag == OBJ ? (u32)(size_t)v.p : 0;
			else
				return false;
			return true;
		case T_WIDE:
			if (v.tag == STR)
				*pWord = (u32)(size_t)cpp::wide(m, v);
			else if (v.tag == OBJ || v.tag == NIL)
				*pWord = v.tag == OBJ ? (u32)(size_t)v.p : 0;
			else
				return false;
			return true;
		case T_ACTOR: case T_POINTER: case T_ARRAY: case T_CLASS:
			if (v.tag == STR)
				*pWord = (u32)(size_t)m.keep(v);
			else if (v.tag == NUM)
				*pWord = (u32)cpp::wrap(v.n);
			else if (v.tag == OBJ || v.tag == NIL)
				*pWord = v.tag == OBJ ? (u32)(size_t)v.p : 0;
			else
				return false;
			return true;
		case T_FUNC:
			if (v.tag == FUNC)
				*pWord = cpp::callback(m, v, t.sign, -1);
			else if (v.tag == NUM || v.tag == NIL)
				*pWord = v.tag == NUM ? (u32)cpp::wrap(v.n) : 0;
			else
				return false;
			return true;
		}
		return false;
	}

	s32 store(Vm& m, s32 id, u32 at, const Value& v) {
		const Type t = typeAt(m, id);
		void* p = (void*)(size_t)at;
		if (v.tag == TAB && (t.kind == T_ARRAY || t.kind == T_CLASS)) {
			// The first members of a list, or members by name.
			Value pair[2];
			pair[0] = nil();
			while (m.after(v.t, pair[0], pair)) {
				if (t.kind == T_ARRAY) {
					if (pair[0].tag != NUM || pair[0].n < 1.0 || pair[0].n > t.count)
						return m.fail("%1 has no place for all of these", t.name->text);
					if (store(m, t.of, at + (s32)(pair[0].n - 1.0) * typeAt(m, t.of).size, pair[1]) < 0)
						return FAILED;
				} else if (cpp::give(m, pointer(at, id), pair[0], pair[1]) <= 0)
					return FAILED;
			}
			return OK;
		}
		u32 w = 0;
		switch (t.kind) {
		case T_F32: case T_F64: {
			f64 n = v.n;
			if (v.tag == BOOL)
				n = v.b;
			else if (v.tag != NUM)
				return wrong(m, id, v);
			if (t.kind == T_F32)
				*(f32*)p = (f32)n;
			else
				*(f64*)p = n;
			return OK;
		}
		case T_S64: case T_U64:
			if (v.tag != NUM)
				return wrong(m, id, v);
			((s32*)p)[0] = (s32)::floor(v.n / 4294967296.0);
			((u32*)p)[1] = (u32)cpp::wrap(v.n);
			return OK;
		case T_VEC:
			if (v.tag == VEC) {
				((f32*)p)[0] = v.xy[0];
				((f32*)p)[1] = v.xy[1];
				((f32*)p)[2] = v.z;
			} else if (v.tag == OBJ)
				memmove(p, v.p, 12);
			else
				return wrong(m, id, v);
			return OK;
		case T_ARRAY: case T_CLASS:
			if (v.tag == STR && t.kind == T_ARRAY && typeAt(m, t.of).size == 1) {
				strncpy((char*)p, v.s->text, t.size);
				return OK;
			}
			if (v.tag != OBJ)
				return wrong(m, id, v);
			memmove(p, v.p, t.size);
			return OK;
		}
		if (!word(m, id, v, &w))
			return wrong(m, id, v);
		if (t.size == 1)
			*(u8*)p = (u8)w;
		else if (t.size == 2)
			*(u16*)p = (u16)w;
		else if (t.size == 4)
			*(u32*)p = w;
		else
			return wrong(m, id, v);
		return OK;
	}

	// ---- Classes

	// "f32 @0x90" · "u8 @0x10:3:1" · "init__9LiveActorFRC12JMapInfoIter (JMapInfoIter*)" · "static name (…)" · "virtual 0xC name (…)"
	Trait* readTrait(Vm& m, const Value& rText) {
		Trait* p = (Trait*)m.take(sizeof(Trait));
		if (p == NULL)
			return NULL;
		memset(p, 0, sizeof(Trait));
		p->direct = p->called = nil();
		const char* s = rText.s->text;
		const u32 length = rText.s->length;
		u32 at = length;
		while (at > 0 && s[at] != '@' && s[at] != '(')
			at--;
		if (s[at] == '@') {
			const s32 type = typeOf(m, s, at);
			if (type < 0)
				return NULL;
			const char* c = s + at + 1;
			p->how = FIELD;
			p->type = type;
			p->at = readNumber(c);
			if (*c == ':') {
				c++;
				p->shift = readNumber(c);
				if (*c == ':')
					c++;
				p->bits = readNumber(c);
			}
			return p;
		}
		p->how = METHOD;
		if (strncmp(s, "static ", 7) == 0) {
			p->how = STATIC;
			s += 7;
		} else if (strncmp(s, "virtual ", 8) == 0) {
			p->how = VIRTUAL;
			s += 8;
			p->at = readNumber(s);
			while (*s == ' ')
				s++;
		}
		const char* pName = s;
		while (*s != 0 && *s != ' ' && *s != '(')
			s++;
		if (s > pName) {
			p->symbol = m.str(pName, s - pName);
			p->symbol->kept = 1;
		}
		p->sign = signOf(m, s, rText.s->text + length - s);
		return p->sign != NULL ? p : NULL;
	}

	// What the game has under a name in a class or in those it comes from.
	Trait* traitOf(Vm& m, s32 id, const Value& rKey, s32* pOwner) {
		for (; id >= 0; id = typeAt(m, id).of) {
			const Type& t = typeAt(m, id);
			if (t.kind != T_CLASS)
				return NULL;
			if (t.traits == NULL)
				continue;
			const Value v = m.get(t.traits, rKey);
			if (v.tag == NIL)
				continue;
			if (pOwner != NULL)
				*pOwner = id;
			if (v.tag == OBJ)
				return (Trait*)v.p;
			if (v.tag != STR)
				continue;
			Trait* p = readTrait(m, v);
			if (p != NULL)
				m.set(typeAt(m, id).traits, rKey, object(p));
			return p;
		}
		return NULL;
	}

	Value methodOf(Vm& m, s32 id, const Value& rKey) {
		for (; id >= 0 && typeAt(m, id).kind == T_CLASS; id = typeAt(m, id).of)
			if (typeAt(m, id).methods != NULL) {
				const Value v = m.get(typeAt(m, id).methods, rKey);
				if (v.tag != NIL)
					return v;
			}
		return nil();
	}

	const Native cForeign = { "a function of the game", cpp::foreign, "", "", NORMAL, false };
	Value functionOf(Vm& m, Trait* p, bool direct) {
		Value& rKept = direct ? p->direct : p->called;
		if (rKept.tag == NIL) {
			if (direct && p->address == 0) {
				if (p->symbol == NULL)
					return nil();
				Value name;
				name.tag = STR;
				name.s = p->symbol;
				p->address = cpp::address(m, name); // it can say how far after a name it is
				if (p->address == 0)
					return nil();
			}
			rKept = func(m.newFunc(&cForeign, object(p, direct ? 1 : 2)));
			cpp::hold(m, rKept);
		}
		return rKept;
	}

	s32 vtableAt(Vm& m, s32 id) {
		s32 at = -1;
		for (; id >= 0 && typeAt(m, id).kind == T_CLASS; id = typeAt(m, id).of)
			if (typeAt(m, id).vtableAt >= 0)
				at = typeAt(m, id).vtableAt;
		return at;
	}

	// The class a script made for an object, looked up in the object itself.
	s32 dynamicType(Vm& m, const Value& o, s32 id) {
		const s32 at = vtableAt(m, id);
		if (at < 0)
			return -1;
		const u32* pTable = *(const u32**)((u8*)o.p + at);
		if (pTable == NULL || ((size_t)pTable & 15) != 0 || pTable[-4] != MAGIC || pTable[-3] != (u32)(size_t)&m)
			return -1;
		return pTable[-2];
	}

	// A virtual function by its name. "__vt" is in the same list, and says where the table is.
	Trait* virtualOf(Vm& m, s32 id, const Value& rKey) {
		if (rKey.tag != STR || strcmp(rKey.s->text, "__vt") == 0)
			return NULL;
		Trait* p = traitOf(m, id, rKey, NULL);
		return p != NULL && p->how == VIRTUAL ? p : NULL;
	}

	// The table of functions of a class made by a script: the one it comes from, with its own in their places.
	u32 vtableOf(Vm& m, s32 id) {
		if (id < 0 || typeAt(m, id).kind != T_CLASS)
			return 0;
		if (typeAt(m, id).vtable != 0)
			return typeAt(m, id).vtable;
		const s32 parent = typeAt(m, id).of;
		const u32 from = vtableOf(m, parent);
		const s32 fromSize = from != 0 ? typeAt(m, parent).vtableSize : 0;
		s32 size = fromSize > 8 ? fromSize : 8;
		Value pair[2];
		if (typeAt(m, id).traits != NULL) {
			// Read first: reading a line puts the answer in the same table.
			Table* t = typeAt(m, id).traits;
			for (s32 i = 0; i < t->used; i++) {
				const Trait* p = virtualOf(m, id, Value(t->nodes[i].key));
				if (p != NULL && p->at + 4 > size)
					size = p->at + 4;
			}
		}
		if (size == 8)
			return 0;
		u32* pBlock = (u32*)m.take(16 + size);
		if (pBlock == NULL)
			return 0;
		memset(pBlock, 0, 16 + size);
		pBlock[0] = MAGIC;
		pBlock[1] = (u32)(size_t)&m;
		pBlock[2] = id;
		u32* pTable = pBlock + 4;
		if (from != 0)
			memcpy(pTable, (void*)(size_t)from, fromSize);
		typeAt(m, id).vtable = (u32)(size_t)pTable;
		typeAt(m, id).vtableSize = size;
		// A class of the game the script describes without its table: the functions with a name are put there.
		for (s32 i = 0; typeAt(m, id).traits != NULL && i < typeAt(m, id).traits->used; i++) {
			Trait* p = virtualOf(m, id, Value(typeAt(m, id).traits->nodes[i].key));
			if (p != NULL && p->symbol != NULL && functionOf(m, p, true).tag != NIL)
				pTable[p->at / 4] = p->address;
		}
		pair[0] = nil();
		while (typeAt(m, id).methods != NULL && m.after(typeAt(m, id).methods, pair[0], pair)) {
			const Trait* p = pair[1].tag == FUNC ? virtualOf(m, id, pair[0]) : NULL;
			if (p != NULL)
				pTable[p->at / 4] = cpp::callback(m, pair[1], p->sign, id);
		}
		return typeAt(m, id).vtable;
	}

	// A function that is written after the first object of its class was made: the tables that are there get it too.
	void addVirtual(Vm& m, s32 id, const Value& rKey, const Value& rFunc) {
		for (s32 i = 0; i < cppOf(m).count; i++) {
			const u32 table = typeAt(m, i).kind == T_CLASS ? typeAt(m, i).vtable : 0;
			if (table == 0 || (table & 15) != 0 || ((u32*)(size_t)table)[-4] != MAGIC)
				continue;
			s32 from = i;
			while (from >= 0 && from != id)
				from = typeAt(m, from).of;
			if (from < 0 || methodOf(m, i, rKey).p != rFunc.p)
				continue;
			const Trait* p = virtualOf(m, i, rKey);
			if (p != NULL && p->at + 4 <= typeAt(m, i).vtableSize)
				((u32*)(size_t)table)[p->at / 4] = cpp::callback(m, rFunc, p->sign, i);
		}
	}

	s32 tie(Vm& m, const Value& o, s32 id) {
		const u32 table = vtableOf(m, id);
		if (table == 0)
			return OK;
		const s32 at = vtableAt(m, id);
		*(u32*)((u8*)o.p + (at < 0 ? 0 : at)) = table;
		return OK;
	}

	enum { HEAP, PASSING, FOREVER };
	// Running a function can move the values somewhere else.
	Value* again(Vm& m, s32 at) { return m.mTask->now->stack + at; }

	// Makes something of a type: cpp.new, cpp.temp and cpp.static.
	s32 create(Vm& m, Value* a, s32 n, s32 where, void* pHeap, s32 align) {
		const s32 id = typeIn(m, a[0]);
		if (id < 0)
			return FAILED;
		const Type t = typeAt(m, id);
		if (t.size <= 0)
			return m.fail("the size of %1 is not known: say it with cpp.class", t.name->text);
		void* p = where == HEAP ? port::raw(t.size, pHeap, align) : where == PASSING ? cpp::passing(m, t.size) : m.take(t.size >= 32 ? t.size + 31 : t.size);
		if (where == FOREVER && p != NULL && t.size >= 32)
			p = cpp::even(p);
		if (p == NULL)
			return m.fail("not enough memory");
		memset(p, 0, t.size);
		const u32 at = (u32)(size_t)p;
		Value o = pointer(at, t.kind == T_ARRAY ? t.of : id);
		if (t.kind == T_CLASS && !(n > 1 && a[1].tag == TAB && a[1].t->type == 0)) {
			const Value name = m.string("construct");
			Value build = methodOf(m, id, name);
			Trait* pTrait = NULL;
			if (build.tag == NIL) {
				pTrait = traitOf(m, id, name, NULL);
				if (pTrait != NULL)
					build = functionOf(m, pTrait, true);
				if (pTrait != NULL && build.tag == NIL)
					return FAILED;
			}
			if (build.tag == NIL)
				tie(m, o, id);
			else {
				Value values[17];
				Value unused;
				if (n > 16)
					return m.fail("16 values at most");
				values[0] = o;
				for (s32 i = 1; i < n; i++)
					values[i] = a[i];
				const s32 where = a - m.mTask->now->stack;
				if (m.invoke(build, values, n, &unused) < 0)
					return FAILED;
				a = again(m, where);
			}
		} else if (n > 1 && a[1].tag != NIL && store(m, id, at, a[1]) < 0)
			return FAILED;
		a[0] = o;
		return 1;
	}

	const char* skipName(const char* p) {
		while (*p != 0 && *p != ' ' && *p != ':')
			p++;
		return p;
	}
}
}

namespace lua {
	namespace cpp {
		s32 wrap(f64 n) {
			if (n - n != 0.0)
				return 0;
			n = n < 0.0 ? ::ceil(n) : ::floor(n);
			if (n >= -2147483648.0 && n < 2147483648.0)
				return (s32)n;
			n -= ::floor(n / 4294967296.0) * 4294967296.0;
			return n >= 2147483648.0 ? (s32)(n - 4294967296.0) : (s32)n;
		}

		void defined(Vm& m, s32 id, const Value& rKey, const Value& rFunc) {
			if (typeAt(m, id).kind == T_CLASS)
				addVirtual(m, id, rKey, rFunc);
		}

		void hold(Vm& m, const Value& v) {
			Table* t = cppOf(m).held;
			m.set(t, number(t->count + 1), v);
		}

		void mark(Vm& m) {
			Cpp* p = m.mCpp;
			if (p == NULL)
				return;
			m.mark(p->names);
			m.mark(p->held);
			m.mark(p->signs);
			m.mark(p->makers);
			for (s32 i = 0; i < p->count; i++) {
				m.mark(p->types[i].methods);
				m.mark(p->types[i].traits);
			}
		}

		// Memory that is given back when the script stops running, as the variables of a function of the game.
		// The disc, the console's own memory and the sound take only what begins at a multiple of 32.
		void* even(void* p) { return (void*)(((u32)p + 31) & ~31); }
		void* passing(Vm& m, u32 size) {
			const u32 all = size + sizeof(Block) + (size >= 32 ? 31 : 0);
			Block* p = (Block*)m.take(all);
			if (p == NULL)
				return NULL;
			memset(p, 0, all);
			p->next = m.mBlocks;
			p->size = all;
			m.mBlocks = p;
			return size >= 32 ? even(p + 1) : p + 1;
		}
		void passed(Vm& m) {
			while (m.mBlocks != NULL) {
				Block* p = m.mBlocks;
				m.mBlocks = p->next;
				m.back(p, p->size);
			}
		}

		const wchar_t* wide(Vm& m, const Value& rText) {
			Table* t = cppOf(m).held;
			const Value known = m.get(t, rText);
			if (known.tag == OBJ)
				return (const wchar_t*)known.p;
			const u32 length = rText.s->length;
			wchar_t* p = (wchar_t*)m.take((length + 1) * sizeof(wchar_t));
			if (p == NULL)
				return NULL;
			for (u32 i = 0; i <= length; i++)
				p[i] = (u8)rText.s->text[i];
			m.set(t, rText, object(p));
			return p;
		}

		bool isActor(Vm& m, const Value& v) {
			if (v.tag != OBJ || v.z == 0.0f)
				return v.tag == OBJ;
			return v.z >= TYPES && typeAt(m, typeId(v)).actor;
		}

		Value function(Vm& m, u32 at, Sign* pSign) {
			const Value own = cpp::madeHere(m, at);
			if (own.tag != NIL)
				return own;
			Trait* p = (Trait*)m.take(sizeof(Trait));
			if (p == NULL)
				return nil();
			memset(p, 0, sizeof(Trait));
			p->direct = p->called = nil();
			p->how = STATIC;
			p->address = at;
			p->sign = pSign;
			return functionOf(m, p, true);
		}

		// Reads a member. 1 there it is, 0 it is not one of the game, -1 a mistake.
		s32 look(Vm& m, const Value& o, const Value& rKey, Value* pResult) {
			const s32 id = typeId(o);
			const Type& t = typeAt(m, id);
			if (rKey.tag == NUM) {
				if (t.size <= 0)
					return m.fail("the size of %1 is not known: say it with cpp.class", t.name->text);
				*pResult = load(m, id, (u32)(size_t)o.p + (s32)rKey.n * t.size);
				return 1;
			}
			if (rKey.tag != STR)
				return 0;
			if (t.kind == T_VEC && rKey.s->length == 1 && rKey.s->text[0] >= 'x' && rKey.s->text[0] <= 'z') {
				*pResult = number(((f32*)o.p)[rKey.s->text[0] - 'x']);
				return 1;
			}
			if (t.kind != T_CLASS)
				return 0;
			s32 owner = -1;
			Trait* p = traitOf(m, id, rKey, &owner);
			if (p != NULL && p->how == FIELD) {
				const u32 at = (u32)(size_t)o.p + p->at;
				if (p->bits == 0) {
					*pResult = load(m, p->type, at);
					return 1;
				}
				const u32 bits = (u32)wrap(load(m, plain(m, p->type), at).n) >> p->shift & ((1 << p->bits) - 1);
				const u8 kind = typeAt(m, p->type).kind;
				if (kind == T_BOOL)
					*pResult = boolean(bits != 0);
				else if ((kind == T_S8 || kind == T_S16 || kind == T_S32) && (bits >> (p->bits - 1)) != 0)
					*pResult = number((s32)bits - (1 << p->bits));
				else
					*pResult = number(bits);
				return 1;
			}
			if (p != NULL && p->how == VIRTUAL) {
				// When it is known to be of a class of the scripts the function is called at once. Seen as something
				// it comes from, it goes through the table, which knows what it really is.
				if (dynamicType(m, o, id) == id) {
					*pResult = methodOf(m, id, rKey);
					if (pResult->tag != NIL)
						return 1;
				}
				*pResult = functionOf(m, p, false);
				return pResult->tag != NIL ? 1 : FAILED;
			}
			*pResult = methodOf(m, id, rKey);
			if (pResult->tag != NIL)
				return 1;
			if (p == NULL)
				return t.actor || t.traits == NULL ? 0 : m.fail("%1 has no \"%2\"", t.name->text, rKey.s->text);
			*pResult = functionOf(m, p, true);
			return pResult->tag != NIL ? 1 : FAILED;
		}

		// A name after a class itself: the function of that class, whatever the object is.
		s32 member(Vm& m, s32 id, const Value& rKey, Value* pResult) {
			*pResult = nil();
			for (; id >= 0 && typeAt(m, id).kind == T_CLASS && rKey.tag == STR; id = typeAt(m, id).of) {
				const Type& t = typeAt(m, id);
				if (t.methods != NULL)
					*pResult = m.get(t.methods, rKey);
				if (pResult->tag != NIL)
					return 1;
				if (t.traits == NULL || m.get(t.traits, rKey).tag == NIL)
					continue;
				Trait* p = traitOf(m, id, rKey, NULL);
				if (p == NULL)
					return FAILED;
				if (p->how == FIELD)
					return 0;
				if (p->how == VIRTUAL && p->symbol == NULL)
					continue;
				*pResult = functionOf(m, p, true);
				return pResult->tag != NIL ? 1 : FAILED;
			}
			return 0;
		}

		s32 give(Vm& m, const Value& o, const Value& rKey, const Value& rValue) {
			const s32 id = typeId(o);
			const Type& t = typeAt(m, id);
			if (rKey.tag == NUM) {
				if (t.size <= 0)
					return m.fail("the size of %1 is not known: say it with cpp.class", t.name->text);
				return store(m, id, (u32)(size_t)o.p + (s32)rKey.n * t.size, rValue) < 0 ? FAILED : 1;
			}
			if (rKey.tag != STR)
				return 0;
			if (t.kind == T_VEC && rKey.s->length == 1 && rKey.s->text[0] >= 'x' && rKey.s->text[0] <= 'z')
				return store(m, T_F32, (u32)(size_t)o.p + (rKey.s->text[0] - 'x') * 4, rValue) < 0 ? FAILED : 1;
			if (t.kind != T_CLASS)
				return m.fail("%1 has no \"%2\"", t.name->text, rKey.s->text);
			Trait* p = traitOf(m, id, rKey, NULL);
			if (p == NULL || p->how != FIELD)
				return p != NULL || !t.actor ? m.fail(p != NULL ? "\"%2\" of %1 is a function: it cannot be changed" : "%1 has no \"%2\"", t.name->text, rKey.s->text) : 0;
			const u32 at = (u32)(size_t)o.p + p->at;
			if (p->bits != 0) {
				const u32 mask = ((1 << p->bits) - 1) << p->shift;
				u32 w = 0;
				if (!word(m, T_U32, rValue, &w))
					return wrong(m, p->type, rValue);
				const u32 old = (u32)wrap(load(m, plain(m, p->type), at).n);
				w = (old & ~mask) | (w << p->shift & mask);
				return store(m, plain(m, p->type), at, number(w)) < 0 ? FAILED : 1;
			}
			return store(m, p->type, at, rValue) < 0 ? FAILED : 1;
		}

		bool math(Vm& m, bool minus, const Value& a, const Value& b, Value* pResult) {
			const Value& o = a.tag == OBJ ? a : b;
			if (o.tag != OBJ || o.z < TYPES)
				return false;
			const s32 size = typeAt(m, typeId(o)).size > 0 ? typeAt(m, typeId(o)).size : 1;
			if (a.tag == OBJ && b.tag == OBJ && minus)
				*pResult = number(((s32)(size_t)a.p - (s32)(size_t)b.p) / size);
			else if (a.tag == OBJ && b.tag == NUM)
				*pResult = pointer((u32)(size_t)a.p + (minus ? -wrap(b.n) : wrap(b.n)) * size, typeId(a));
			else if (a.tag == NUM && b.tag == OBJ && !minus)
				*pResult = pointer((u32)(size_t)b.p + wrap(a.n) * size, typeId(b));
			else
				return false;
			return true;
		}

		void write(Vm& m, Text& rText, const Value& v) {
			char at[16];
			snprintf(at, sizeof(at), ": %08X", (u32)(size_t)v.p);
			rText.add(typeAt(m, typeId(v)).name->text);
			rText.add(at);
		}

		Value fromWord(Vm& m, s32 id, u32 w) {
			const u8 kind = typeAt(m, id).kind;
			switch (kind) {
			case T_VOID: case T_F32: case T_F64: case T_S64: case T_U64: return nil();
			case T_BOOL: return boolean((w & 0xFF) != 0);
			case T_S8: return number((s8)w);
			case T_U8: return number((u8)w);
			case T_S16: return number((s16)w);
			case T_U16: return number((u16)w);
			case T_S32: return number((s32)w);
			case T_U32: return number(w);
			case T_VEC: return w != 0 ? load(m, id, w) : nil();
			case T_CLASS: case T_ARRAY: return w != 0 ? load(m, id, w) : nil();
			}
			return load(m, id, (u32)(size_t)&w);
		}

		// ---- Calling the game: whole numbers and pointers go in one row of registers, the others in another.
		bool enter(Vm& m, Row& rRow, s32 id, const Value& v) {
			const Type t = typeAt(m, id);
			if (t.kind == T_F32 || t.kind == T_F64) {
				if (v.tag != NUM && v.tag != BOOL)
					return wrong(m, id, v) >= 0;
				const f64 n = v.tag == BOOL ? v.b : v.n;
				if (rRow.reals < 8)
					rRow.regs.f[1 + rRow.reals++] = t.kind == T_F32 ? (f64)(f32)n : n;
				return true;
			}
			if (t.kind == T_S64 || t.kind == T_U64) {
				if (v.tag != NUM)
					return wrong(m, id, v) >= 0;
				rRow.words += rRow.words & 1;
				rRow.add((u32)(s32)::floor(v.n / 4294967296.0));
				rRow.add((u32)wrap(v.n));
				return true;
			}
			u32 w = 0;
			if (v.tag == NIL && t.kind != T_CLASS)
				w = 0;
			else if (t.kind == T_VEC || (t.kind == T_CLASS && v.tag == TAB)) {
				void* p = passing(m, t.size);
				if (p == NULL || store(m, id, (u32)(size_t)p, v) < 0)
					return false;
				w = (u32)(size_t)p;
			} else if (t.kind == T_CLASS) {
				// Given by value: the function gets a copy.
				void* p = v.tag == OBJ && t.size > 0 ? passing(m, t.size) : NULL;
				if (p == NULL)
					return wrong(m, id, v) >= 0;
				memcpy(p, v.p, t.size);
				w = (u32)(size_t)p;
			} else if (v.tag == VEC && t.kind == T_POINTER && t.of == T_VEC) {
				void* p = passing(m, 12);
				if (p == NULL || store(m, T_VEC, (u32)(size_t)p, v) < 0)
					return false;
				w = (u32)(size_t)p;
			} else if (!word(m, id, v, &w))
				return wrong(m, id, v) >= 0;
			rRow.add(w);
			return true;
		}

		s32 call(Vm& m, Value* a, s32 n, u32 at, const Sign& s, bool self) {
			Row row;
			void* pResult = NULL;
			if (s.byValue) {
				pResult = passing(m, typeAt(m, s.result).size);
				if (pResult == NULL)
					return m.fail("not enough memory");
				row.add((u32)(size_t)pResult);
			}
			if (self) {
				if (n < 1 || (a[0].tag != OBJ && a[0].tag != NUM))
					return m.fail("write \":\" before the name of a function of an object");
				row.add(a[0].tag == OBJ ? (u32)(size_t)a[0].p : (u32)wrap(a[0].n));
			}
			for (s32 i = 0; i < s.count; i++)
				if (!enter(m, row, s.args[i], i + (self ? 1 : 0) < n ? a[i + (self ? 1 : 0)] : nil()))
					return FAILED;
			port::call(m, at, row.regs, row.more);
			const Type& r = typeAt(m, s.result);
			if (r.kind == T_VOID)
				return 0;
			if (s.byValue)
				a[0] = load(m, s.result, (u32)(size_t)pResult);
			else if (r.kind == T_F32 || r.kind == T_F64)
				a[0] = number(row.regs.f[1]);
			else if (r.kind == T_S64 || r.kind == T_U64)
				a[0] = load(m, s.result, (u32)(size_t)&row.regs.r[3]);
			else
				a[0] = fromWord(m, s.result, row.regs.r[3]);
			return 1;
		}

		// Every function of the game a script has in its hands. What it is comes after its values.
		s32 foreign(Vm& m, Value* a, s32 n) {
			const Value bound = a[n - 1];
			const Trait& t = *(const Trait*)bound.p;
			u32 at = t.address;
			if (bound.z == 2.0f) {
				if (n < 2 || a[0].tag != OBJ)
					return m.fail("write \":\" before the name of a function of an object");
				const s32 where = a[0].z >= TYPES ? vtableAt(m, typeId(a[0])) : 0;
				at = (*(u32**)((u8*)a[0].p + (where < 0 ? 0 : where)))[t.at / 4];
			}
			return call(m, a, n - 1, at, *t.sign, t.how == METHOD || t.how == VIRTUAL);
		}

		bool read(Vm& m, const Row& rRow, s32& rWords, s32& rReals, s32 id, const u32* pMore, Value* pResult) {
			const u8 kind = typeAt(m, id).kind;
			if (kind == T_F32 || kind == T_F64) {
				*pResult = number(rRow.regs.f[1 + (rReals < 8 ? rReals++ : 0)]);
				return true;
			}
			u32 w[2];
			const bool wide = kind == T_S64 || kind == T_U64;
			if (wide)
				rWords += rWords & 1;
			for (s32 i = 0; i < (wide ? 2 : 1); i++, rWords++)
				w[i] = rWords < 8 ? rRow.regs.r[3 + rWords] : pMore[rWords - 8];
			*pResult = wide ? load(m, id, (u32)(size_t)w) : fromWord(m, id, w[0]);
			return true;
		}

		// The answer of a script, where the game looks for it.
		bool answer(Vm& m, Registers& rRegs, const Sign& s, const Value& v, u32 place) {
			const Type t = typeAt(m, s.result);
			if (t.kind == T_VOID)
				return true;
			if (s.byValue)
				return store(m, s.result, place, v) >= 0;
			if (t.kind == T_F32 || t.kind == T_F64) {
				if (v.tag != NUM)
					return wrong(m, s.result, v) >= 0;
				rRegs.f[1] = t.kind == T_F32 ? (f64)(f32)v.n : v.n;
				return true;
			}
			if (t.kind == T_S64 || t.kind == T_U64)
				return store(m, s.result, (u32)(size_t)&rRegs.r[3], v) >= 0;
			if (t.kind == T_VEC) {
				rRegs.r[3] = (u32)(size_t)lasting(v);
				return true;
			}
			if (v.tag == NIL && t.kind != T_BOOL && t.kind != T_CLASS && t.kind != T_POINTER && t.kind != T_ACTOR && t.kind != T_TEXT && t.kind != T_FUNC)
				return wrong(m, s.result, v) >= 0;
			return word(m, s.result, v, &rRegs.r[3]) || wrong(m, s.result, v) >= 0;
		}

		Sign* sign(Vm& m, const Value& rText) { return signOf(m, rText.s->text, rText.s->length); }
		Value typed(Vm& m, const void* p, s32 id) { return pointer((u32)(size_t)p, id); }
		s32 classOf(Vm& m, const char* pName) { return typeOf(m, pName, strlen(pName)); }

		// An object of the level, from its class or from a function, with its name.
		Value maker(Vm& m, const char* pName) { return m.get(cppOf(m).makers, pName); }
		s32 making(Vm& m, Value* a, s32 n) {
			a[1] = m.string((const char*)a[1].p);
			if (a[0].tag != FUNC)
				return create(m, a, 2, HEAP, NULL, 0);
			const Value f = a[0];
			const Value name = a[1];
			const s32 at = a - m.mTask->now->stack;
			Value r;
			if (m.invoke(f, &name, 1, &r) < 0)
				return FAILED;
			again(m, at)[0] = r;
			return 1;
		}

		Value registers(Vm& m, Registers* pRegs) {
			const s32 id = typeOf(m, "Registers", 9);
			if (id < 0)
				return nil();
			if (typeAt(m, id).size == 0) {
				typeAt(m, id).size = sizeof(Registers);
				Table* t = m.newTable();
				typeAt(m, id).traits = t;
				char name[8];
				char where[24];
				for (s32 i = 0; i < 32 + 32; i++) {
					snprintf(name, sizeof(name), i < 32 ? "r%d" : "f%d", i < 32 ? i : i - 32);
					snprintf(where, sizeof(where), "%s @%d", i < 32 ? "u32" : "f64", i < 32 ? i * 4 : 0x90 + (i - 32) * 8);
					m.set(t, name, m.string(where));
				}
				m.set(t, "cr", m.string("u32 @0x80"));
				m.set(t, "lr", m.string("u32 @0x84"));
				m.set(t, "ctr", m.string("u32 @0x88"));
				m.set(t, "pc", m.string("u32 @0x8C"));
			}
			return pointer((u32)(size_t)pRegs, id);
		}
	}

	// ---- cpp, for the scripts --------------------------------------------------------------------------

	s32 cpp_class(Vm& m, Value* a, s32 n) {
		const char* p = a[0].s->text;
		const char* pEnd = skipName(p);
		// A name can have "::" in it: the parent comes after " : ".
		while (*pEnd == ':' && pEnd[1] == ':')
			pEnd = skipName(pEnd + 2);
		const s32 id = typeOf(m, p, pEnd - p);
		if (id < 0)
			return FAILED;
		while (*pEnd == ' ' || *pEnd == ':')
			pEnd++;
		if (*pEnd != 0) {
			const s32 parent = typeOf(m, pEnd, strlen(pEnd));
			if (parent < 0)
				return FAILED;
			typeAt(m, id).of = parent;
			typeAt(m, id).actor = typeAt(m, parent).actor;
			if (typeAt(m, id).size == 0)
				typeAt(m, id).size = typeAt(m, parent).size;
		}
		if (strcmp(typeAt(m, id).name->text, "LiveActor") == 0)
			typeAt(m, id).actor = true;
		if (a[1].tag == NUM)
			typeAt(m, id).size = (s32)a[1].n;
		if (typeAt(m, id).methods == NULL) {
			typeAt(m, id).methods = m.newTable();
			typeAt(m, id).methods->type = id + 1;
		}
		if (a[2].tag == TAB) {
			if (typeAt(m, id).traits == NULL)
				typeAt(m, id).traits = a[2].t;
			else {
				Value pair[2];
				pair[0] = nil();
				while (m.after(a[2].t, pair[0], pair))
					if (m.get(typeAt(m, id).traits, pair[0]).tag == NIL)
						m.set(typeAt(m, id).traits, pair[0], pair[1]);
			}
			// "__vt__9LiveActor 0x64 @0": the table of functions, how long it is and where the object keeps it.
			const Value v = m.get(typeAt(m, id).traits, "__vt");
			if (v.tag == STR) {
				const char* s = v.s->text;
				const char* pName = s;
				while (*s != 0 && *s != ' ')
					s++;
				if (s > pName && *pName != '@') {
					const u32 at = cpp::symbol(m, pName, s - pName);
					if (at == 0)
						return FAILED;
					typeAt(m, id).vtable = at;
				} else
					s = pName;
				while (*s == ' ')
					s++;
				if (*s != '@' && *s != 0)
					typeAt(m, id).vtableSize = readNumber(s);
				while (*s == ' ' || *s == '@')
					s++;
				typeAt(m, id).vtableAt = readNumber(s);
			}
		}
		a[0] = table(typeAt(m, id).methods);
		return 1;
	}

	s32 cpp_object(Vm& m, Value* a, s32 n) {
		m.set(cppOf(m).makers, a[0], a[1]);
		return 0;
	}
	s32 cpp_new(Vm& m, Value* a, s32 n) { return create(m, a, n, HEAP, NULL, 0); }
	s32 cpp_temp(Vm& m, Value* a, s32 n) { return create(m, a, n, PASSING, NULL, 0); }
	s32 cpp_static(Vm& m, Value* a, s32 n) { return create(m, a, n, FOREVER, NULL, 0); }
	s32 cpp_newIn(Vm& m, Value* a, s32 n) {
		void* pHeap = a[0].tag == OBJ ? a[0].p : NULL;
		const s32 align = whole(a[1]);
		for (s32 i = 2; i < n; i++)
			a[i - 2] = a[i];
		return create(m, a, n - 2, HEAP, pHeap, align);
	}
	s32 cpp_delete(Vm& m, Value* a, s32 n) {
		if (a[0].tag != OBJ)
			return 0;
		if (a[0].z >= TYPES) {
			const Trait* p = traitOf(m, typeId(a[0]), m.string("destroy"), NULL);
			if (p != NULL && p->how == VIRTUAL) {
				const s32 at = vtableAt(m, typeId(a[0]));
				Value values[2];
				values[0] = a[0];
				values[1] = number(1.0);
				return cpp::call(m, values, 2, (*(u32**)((u8*)a[0].p + (at < 0 ? 0 : at)))[p->at / 4], *p->sign, true) < 0 ? FAILED : 0;
			}
		}
		port::free(a[0].p);
		return 0;
	}
	s32 cpp_tie(Vm& m, Value* a, s32 n) {
		const s32 id = typeIn(m, a[1]);
		return id < 0 ? FAILED : tie(m, a[0], id) < 0 ? FAILED : 0;
	}
	s32 cpp_cast(Vm& m, Value* a, s32 n) {
		s32 id = typeIn(m, a[0]);
		if (id < 0)
			return FAILED;
		if (typeAt(m, id).kind == T_POINTER && a[0].tag == STR)
			id = typeAt(m, id).of;
		u32 w = 0;
		if (!word(m, T_U32, a[1], &w)) {
			if (a[1].tag != STR)
				return wrong(m, id, a[1]);
			w = (u32)(size_t)m.keep(a[1]);
		}
		a[0] = pointer(w, id);
		return 1;
	}
	s32 cpp_sizeof(Vm& m, Value* a, s32 n) {
		const s32 id = typeIn(m, a[0]);
		if (id < 0)
			return FAILED;
		a[0] = number(typeAt(m, id).size);
		return 1;
	}
	s32 cpp_address(Vm& m, Value* a, s32 n) {
		if (a[0].tag != NUM)
			a[0] = number(a[0].tag == OBJ ? (u32)(size_t)a[0].p : a[0].tag == STR ? (u32)(size_t)m.keep(a[0]) : 0);
		return 1;
	}
	s32 cpp_ref(Vm& m, Value* a, s32 n) {
		if (a[0].z < TYPES)
			return m.fail("cpp.ref needs a pointer whose class is known: use cpp.cast");
		const s32 id = typeId(a[0]);
		const u32 at = (u32)(size_t)a[0].p;
		if (a[1].tag == NUM) {
			a[0] = pointer(at + (s32)a[1].n * typeAt(m, id).size, id);
			return 1;
		}
		if (a[1].tag != STR)
			return m.fail("cpp.ref needs the name of a member");
		if (typeAt(m, id).kind == T_VEC) {
			a[0] = pointer(at + (a[1].s->text[0] - 'x') * 4, T_F32);
			return 1;
		}
		const Trait* p = traitOf(m, id, a[1], NULL);
		if (p == NULL || p->how != FIELD)
			return m.fail("%1 has no member \"%2\" in memory", typeAt(m, id).name->text, a[1].s->text);
		const Type& t = typeAt(m, p->type);
		a[0] = pointer(at + p->at, t.kind == T_ARRAY ? t.of : p->type);
		return 1;
	}
	s32 cpp_copy(Vm& m, Value* a, s32 n) {
		if (a[0].z < TYPES)
			return m.fail("cpp.copy needs a pointer whose type is known: use cpp.cast");
		const s32 id = typeId(a[0]);
		if (a[1].tag != OBJ)
			return store(m, id, (u32)(size_t)a[0].p, a[1]) < 0 ? FAILED : 0;
		memmove(a[0].p, a[1].p, typeAt(m, id).size * whole(a[2]));
		return 0;
	}
	s32 cpp_fill(Vm& m, Value* a, s32 n) {
		memset(a[0].p, whole(a[1]), whole(a[2]));
		return 0;
	}
	s32 cpp_text(Vm& m, Value* a, s32 n) {
		if (a[0].tag == OBJ) {
			const char* p = (const char*)a[0].p;
			u32 length = strlen(p);
			if (a[1].tag == NUM && length > (u32)whole(a[1]))
				length = whole(a[1]);
			a[0] = text(m.str(p, length));
		}
		return 1;
	}
	s32 cpp_chars(Vm& m, Value* a, s32 n) {
		a[0] = a[0].tag == STR ? pointer((u32)(size_t)m.keep(a[0]), T_S8) : a[0].tag == OBJ ? pointer((u32)(size_t)a[0].p, T_S8) : nil();
		return 1;
	}
	s32 cpp_wide(Vm& m, Value* a, s32 n) {
		a[0] = pointer((u32)(size_t)cpp::wide(m, a[0]), T_U16);
		return 1;
	}
	s32 cpp_fn(Vm& m, Value* a, s32 n) {
		Sign* s = signOf(m, a[1].s->text, a[1].s->length);
		const u32 at = s != NULL ? cpp::address(m, a[0]) : 0;
		if (at == 0)
			return FAILED;
		a[0] = cpp::function(m, at, s);
		return 1;
	}
	s32 cpp_callback(Vm& m, Value* a, s32 n) {
		Sign* s = signOf(m, a[1].s->text, a[1].s->length);
		if (s == NULL)
			return FAILED;
		const u32 at = cpp::callback(m, a[0], s, -1);
		if (at == 0)
			return FAILED;
		a[0] = number(at);
		return 1;
	}

	// ---- Whole numbers as C++ has them
	namespace {
		s32 whole32(Vm& m, Value* a, f64 value) {
			a[0] = number(value);
			return 1;
		}
		s32 plain(const Value& v) { return v.tag == BOOL ? v.b : v.tag == NUM ? cpp::wrap(v.n) : v.tag == OBJ ? (s32)(size_t)v.p : 0; }
	}
	s32 cpp_s32(Vm& m, Value* a, s32 n) { return whole32(m, a, plain(a[0])); }
	s32 cpp_u32(Vm& m, Value* a, s32 n) { return whole32(m, a, (u32)plain(a[0])); }
	s32 cpp_s16(Vm& m, Value* a, s32 n) { return whole32(m, a, (s16)plain(a[0])); }
	s32 cpp_u16(Vm& m, Value* a, s32 n) { return whole32(m, a, (u16)plain(a[0])); }
	s32 cpp_s8(Vm& m, Value* a, s32 n) { return whole32(m, a, (s8)plain(a[0])); }
	s32 cpp_u8(Vm& m, Value* a, s32 n) { return whole32(m, a, (u8)plain(a[0])); }
	s32 cpp_f32(Vm& m, Value* a, s32 n) { return whole32(m, a, a[0].tag == NUM ? (f32)a[0].n : plain(a[0])); }
	s32 cpp_div(Vm& m, Value* a, s32 n) {
		const f64 q = a[1].n != 0.0 ? a[0].n / a[1].n : 0.0;
		return whole32(m, a, q < 0.0 ? ::ceil(q) : ::floor(q));
	}
	s32 cpp_mod(Vm& m, Value* a, s32 n) {
		const f64 q = a[1].n != 0.0 ? a[0].n / a[1].n : 0.0;
		return whole32(m, a, a[1].n != 0.0 ? a[0].n - (q < 0.0 ? ::ceil(q) : ::floor(q)) * a[1].n : 0.0);
	}
}
