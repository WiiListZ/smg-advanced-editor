#include "LuaVm.h"

// The library of Lua: numbers, texts, lists, coroutines. The values of a call are in a, the results go
// back to the same place, and the number given back is how many there are.
namespace lua {
	namespace {
		const f64 cPi = 3.141592653589793;
		const f64 cE = 2.718281828459045;
		const s32 MANY = 4000;

		inline s32 one(Value* a, f64 n) { a[0] = number(n); return 1; }
		inline s32 one(Value* a, bool b) { a[0] = boolean(b); return 1; }
		inline s32 one(Value* a, const Value& v) { a[0] = v; return 1; }
		f64 cut(f64 x) { return x < 0.0 ? ::ceil(x) : ::floor(x); }
		bool isWhole(f64 x) { return x == ::floor(x) && x - x == 0.0; }
		bool letter(u8 c) { return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'); }
		bool digit(u8 c) { return c >= '0' && c <= '9'; }

		const char* kindOf(const Value& v) {
			static const char* const cKinds[] = { "nothing (nil)", "true or false", "a number", "a text", "a vec", "a table", "a function", "an object", "a coroutine" };
			return cKinds[v.tag];
		}

		// Lua counts from 1, and from the end with negative numbers.
		s32 place(const Value& v, u32 length) {
			const s32 i = whole(v);
			return i >= 0 ? i : (s32)length + i + 1 > 0 ? (s32)length + i + 1 : 0;
		}

		Value* again(Vm& m, s32 at) { return m.mTask->now->stack + at; }
		s32 placeOf(Vm& m, const Value* a) { return a - m.mTask->now->stack; }

		f32 length(const Value& v) { return (f32)::sqrt((f64)v.xy[0] * v.xy[0] + (f64)v.xy[1] * v.xy[1] + (f64)v.z * v.z); }
		f32 dot(const Value& a, const Value& b) { return a.xy[0] * b.xy[0] + a.xy[1] * b.xy[1] + a.z * b.z; }
		Value unit(const Value& v) {
			const f32 n = length(v);
			return n > 0.0001f ? vec(v.xy[0] / n, v.xy[1] / n, v.z / n) : vec(0.0f, 0.0f, 0.0f);
		}
		Value cross(const Value& a, const Value& b) { return vec(a.xy[1] * b.z - a.z * b.xy[1], a.z * b.xy[0] - a.xy[0] * b.z, a.xy[0] * b.xy[1] - a.xy[1] * b.xy[0]); }
		Value between(const Value& a, const Value& b, f64 t) { return vec((f32)(a.xy[0] + (b.xy[0] - a.xy[0]) * t), (f32)(a.xy[1] + (b.xy[1] - a.xy[1]) * t), (f32)(a.z + (b.z - a.z) * t)); }
	}

	// ---- Numbers ---------------------------------------------------------------------------------------

	s32 math_abs(Vm& m, Value* a, s32 n) { return one(a, a[0].n < 0.0 ? -a[0].n : a[0].n); }
	s32 math_floor(Vm& m, Value* a, s32 n) { return one(a, ::floor(a[0].n)); }
	s32 math_ceil(Vm& m, Value* a, s32 n) { return one(a, ::ceil(a[0].n) + 0.0); }
	s32 math_round(Vm& m, Value* a, s32 n) { return one(a, ::floor(a[0].n + 0.5)); }
	s32 math_sign(Vm& m, Value* a, s32 n) { return one(a, a[0].n > 0.0 ? 1.0 : a[0].n < 0.0 ? -1.0 : 0.0); }
	s32 math_sqrt(Vm& m, Value* a, s32 n) { return one(a, ::sqrt(a[0].n)); }
	s32 math_sin(Vm& m, Value* a, s32 n) { return one(a, ::sin(a[0].n)); }
	s32 math_cos(Vm& m, Value* a, s32 n) { return one(a, ::cos(a[0].n)); }
	s32 math_tan(Vm& m, Value* a, s32 n) { return one(a, ::tan(a[0].n)); }
	s32 math_asin(Vm& m, Value* a, s32 n) { return one(a, ::asin(a[0].n)); }
	s32 math_acos(Vm& m, Value* a, s32 n) { return one(a, ::acos(a[0].n)); }
	s32 math_atan(Vm& m, Value* a, s32 n) { return one(a, ::atan2(a[0].n, a[1].n)); }
	s32 math_exp(Vm& m, Value* a, s32 n) { return one(a, ::pow(cE, a[0].n)); }
	s32 math_log(Vm& m, Value* a, s32 n) {
		const f64 x = ::log10(a[0].n);
		return one(a, a[1].tag == NIL ? x * 2.302585092994046 : a[1].n == 10.0 ? x : a[1].n == 2.0 ? x / 0.3010299956639812 : x / ::log10(a[1].n));
	}
	s32 math_rad(Vm& m, Value* a, s32 n) { return one(a, a[0].n * (cPi / 180.0)); }
	s32 math_deg(Vm& m, Value* a, s32 n) { return one(a, a[0].n * (180.0 / cPi)); }
	s32 math_fmod(Vm& m, Value* a, s32 n) { return one(a, ::fmod(a[0].n, a[1].n)); }
	s32 math_modf(Vm& m, Value* a, s32 n) {
		const f64 x = a[0].n;
		a[0] = number(cut(x) + 0.0);
		a[1] = number(x - x == 0.0 ? x - cut(x) : 0.0);
		return 2;
	}
	namespace {
		s32 best(Vm& m, Value* a, s32 n, bool most) {
			f64 r = a[0].n;
			for (s32 i = 1; i < n; i++) {
				f64 x;
				if (!m.toNumber(a[i], &x))
					return m.fail("%1 needs numbers, and this is %2", most ? "math.max" : "math.min", kindOf(a[i]));
				if (most ? x > r : x < r)
					r = x;
			}
			return one(a, r);
		}
	}
	s32 math_min(Vm& m, Value* a, s32 n) { return best(m, a, n, false); }
	s32 math_max(Vm& m, Value* a, s32 n) { return best(m, a, n, true); }
	s32 math_random(Vm& m, Value* a, s32 n) {
		const f64 r = m.random();
		if (a[0].tag == NIL)
			return one(a, r);
		const f64 low = a[1].tag == NIL ? 1.0 : ::ceil(a[0].n);
		const f64 high = ::floor(a[1].tag == NIL ? a[0].n : a[1].n);
		if (low > high)
			return m.fail("math.random: there is no whole number between these two");
		return one(a, low + ::floor(r * (high - low + 1.0)));
	}
	s32 math_seed(Vm& m, Value* a, s32 n) {
		f64 x = a[0].tag == NIL ? 1.0 : cut(::fmod(a[0].n, 4294967296.0));
		if (x < 0.0)
			x += 4294967296.0;
		m.mSeed = x >= 2147483648.0 ? (u32)(s32)(x - 2147483648.0) + 0x80000000 : (u32)(s32)x;
		return 0;
	}
	s32 math_type(Vm& m, Value* a, s32 n) { return one(a, a[0].tag != NUM ? nil() : m.string(isWhole(a[0].n) ? "integer" : "float")); }
	s32 math_tointeger(Vm& m, Value* a, s32 n) {
		f64 x;
		return one(a, m.toNumber(a[0], &x) && isWhole(x) ? number(x) : nil());
	}
	s32 math_ult(Vm& m, Value* a, s32 n) {
		const f64 x = a[0].n < 0.0 ? a[0].n + 18446744073709551616.0 : a[0].n;
		const f64 y = a[1].n < 0.0 ? a[1].n + 18446744073709551616.0 : a[1].n;
		return one(a, x < y);
	}
	s32 clamp(Vm& m, Value* a, s32 n) { return one(a, a[0].n < a[1].n ? a[1].n : a[0].n > a[2].n ? a[2].n : a[0].n); }
	s32 lerp(Vm& m, Value* a, s32 n) {
		if (a[0].tag == VEC && a[1].tag == VEC)
			return one(a, between(a[0], a[1], a[2].n));
		f64 x;
		f64 y;
		if (!m.toNumber(a[0], &x) || !m.toNumber(a[1], &y))
			return m.fail("lerp needs two numbers or two vecs, not %1 and %2", kindOf(a[0]), kindOf(a[1]));
		return one(a, x + (y - x) * a[2].n);
	}

	// ---- Places and directions -------------------------------------------------------------------------

	s32 vec_make(Vm& m, Value* a, s32 n) { return one(a, vec((f32)a[0].n, (f32)a[1].n, (f32)a[2].n)); }
	s32 vec_length(Vm& m, Value* a, s32 n) { return one(a, (f64)length(a[0])); }
	s32 vec_unit(Vm& m, Value* a, s32 n) { return one(a, unit(a[0])); }
	s32 vec_dot(Vm& m, Value* a, s32 n) { return one(a, (f64)dot(a[0], a[1])); }
	s32 vec_cross(Vm& m, Value* a, s32 n) { return one(a, cross(a[0], a[1])); }
	s32 vec_distance(Vm& m, Value* a, s32 n) { return one(a, (f64)length(vec(a[0].xy[0] - a[1].xy[0], a[0].xy[1] - a[1].xy[1], a[0].z - a[1].z))); }
	s32 vec_lerp(Vm& m, Value* a, s32 n) { return one(a, between(a[0], a[1], a[2].n)); }
	s32 vec_angle(Vm& m, Value* a, s32 n) {
		const f64 size = (f64)length(a[0]) * length(a[1]);
		if (size <= 0.0001)
			return one(a, 0.0);
		const f64 c = dot(a[0], a[1]) / size;
		return one(a, ::acos(c < -1.0 ? -1.0 : c > 1.0 ? 1.0 : c) * 180.0 / cPi);
	}
	s32 vec_turn(Vm& m, Value* a, s32 n) {
		const Value k = unit(a[1]);
		const Value x = cross(k, a[0]);
		const f64 t = a[2].n * cPi / 180.0;
		const f64 c = ::cos(t);
		const f64 s = ::sin(t);
		const f64 d = dot(k, a[0]) * (1.0 - c);
		return one(a, vec((f32)(a[0].xy[0] * c + x.xy[0] * s + k.xy[0] * d), (f32)(a[0].xy[1] * c + x.xy[1] * s + k.xy[1] * d), (f32)(a[0].z * c + x.z * s + k.z * d)));
	}

	// ---- Patterns --------------------------------------------------------------------------------------

	namespace {
		bool inClass(u8 c, u8 cl) {
			bool r;
			switch (cl | 32) {
			case 'a': r = letter(c); break;
			case 'd': r = digit(c); break;
			case 'l': r = c >= 'a' && c <= 'z'; break;
			case 'u': r = c >= 'A' && c <= 'Z'; break;
			case 's': r = c == ' ' || (c >= 9 && c <= 13); break;
			case 'w': r = letter(c) || digit(c); break;
			case 'x': r = digit(c) || ((c | 32) >= 'a' && (c | 32) <= 'f'); break;
			case 'p': r = c > 32 && c < 127 && !letter(c) && !digit(c); break;
			case 'c': r = c < 32 || c == 127; break;
			case 'g': r = c > 32 && c < 127; break;
			default: return cl == c;
			}
			if (!letter(cl))
				return cl == c;
			return (cl & 32) != 0 ? r : !r;
		}

		class Match {
		public:
			Match(Vm& rVm, const Str* pText, const Str* pPattern) : m(rVm), s(pText->text), sEnd(pText->text + pText->length), p(pPattern->text), pEnd(pPattern->text + pPattern->length), mCount(0), mBad(false), mDepth(0) {
			}

			// Where the match ends, or NULL. mBad: the pattern itself is wrong.
			const char* start(const char* pAt, const char* pFrom) {
				mCount = 0;
				mDepth = 0;
				return go(pAt, pFrom);
			}
			s32 captures(const char* pFrom, const char* pTo, bool own) const { return mCount == 0 && own ? 1 : mCount; }
			bool capture(s32 which, const char* pFrom, const char* pTo, Value* pValue) {
				if (which >= mCount) {
					*pValue = text(m.str(pFrom, pTo - pFrom));
					return true;
				}
				if (mCaptures[which].length == -1) {
					bad("a ( is never closed");
					return false;
				}
				*pValue = mCaptures[which].length == -2 ? number(mCaptures[which].at - s + 1) : text(m.str(mCaptures[which].at, mCaptures[which].length));
				return true;
			}
			s32 all(Value*& a, const char* pFrom, const char* pTo, bool own, s32 first) {
				const s32 n = captures(pFrom, pTo, own);
				if (m.room(a, first + n) == NULL)
					return FAILED;
				for (s32 i = 0; i < n; i++)
					if (!capture(i, pFrom, pTo, &a[first + i]))
						return FAILED;
				return first + n;
			}

			Vm& m;
			const char* s;
			const char* sEnd;
			const char* p;
			const char* pEnd;
			s32 mCount;
			bool mBad;

		private:
			const char* bad(const char* pText) {
				if (!mBad)
					m.fail("this pattern is wrong: %1", pText);
				mBad = true;
				return NULL;
			}
			const char* end(const char* i) {
				if (i >= pEnd)
					return bad("it ends too soon");
				const char c = *i++;
				if (c == '%')
					return i >= pEnd ? bad("it ends with %") : i + 1;
				if (c == '[') {
					if (i < pEnd && *i == '^')
						i++;
					do {
						if (i >= pEnd)
							return bad("a [ is never closed");
						if (*i++ == '%')
							i++;
					} while (i >= pEnd || *i != ']');
					return i + 1;
				}
				return i;
			}
			bool set(u8 c, const char* i, const char* e) {
				bool yes = true;
				if (i[1] == '^') {
					yes = false;
					i++;
				}
				while (++i < e) {
					if (*i == '%') {
						i++;
						if (inClass(c, *i))
							return yes;
					} else if (i[1] == '-' && i + 2 < e) {
						i += 2;
						if ((u8)i[-2] <= c && c <= (u8)*i)
							return yes;
					} else if ((u8)*i == c)
						return yes;
				}
				return !yes;
			}
			bool single(const char* at, const char* i, const char* e) {
				if (at >= sEnd)
					return false;
				const u8 c = *at;
				switch (*i) {
				case '.': return true;
				case '%': return inClass(c, i[1]);
				case '[': return set(c, i, e - 1);
				}
				return (u8)*i == c;
			}
			const char* go(const char* at, const char* i) {
				if (++mDepth > 180)
					return bad("it is too complicated");
				const char* const r = walk(at, i);
				mDepth--;
				return r;
			}
			const char* walk(const char* at, const char* i) {
				for (;;) {
					if (mBad)
						return NULL;
					if (i >= pEnd)
						return at;
					switch (*i) {
					case '(': {
						const bool here = i + 1 < pEnd && i[1] == ')';
						if (mCount >= 32)
							return bad("too many ( )");
						mCaptures[mCount].at = at;
						mCaptures[mCount].length = here ? -2 : -1;
						mCount++;
						const char* const r = go(at, i + (here ? 2 : 1));
						if (r == NULL)
							mCount--;
						return r;
					}
					case ')': {
						s32 l = mCount - 1;
						while (l >= 0 && mCaptures[l].length != -1)
							l--;
						if (l < 0)
							return bad("a ) has no (");
						mCaptures[l].length = at - mCaptures[l].at;
						const char* const r = go(at, i + 1);
						if (r == NULL)
							mCaptures[l].length = -1;
						return r;
					}
					case '$':
						if (i + 1 == pEnd)
							return at == sEnd ? at : NULL;
						break;
					case '%':
						if (i + 1 < pEnd && i[1] == 'b') {
							if (i + 3 >= pEnd)
								return bad("%b needs two characters");
							if (at >= sEnd || *at != i[2])
								return NULL;
							s32 depth = 1;
							const char* k = at + 1;
							for (; k < sEnd; k++) {
								if (*k == i[3]) {
									if (--depth == 0)
										break;
								} else if (*k == i[2])
									depth++;
							}
							if (k >= sEnd)
								return NULL;
							at = k + 1;
							i += 4;
							continue;
						}
						if (i + 1 < pEnd && i[1] == 'f') {
							i += 2;
							if (i >= pEnd || *i != '[')
								return bad("%f needs a [ ]");
							const char* const e = end(i);
							if (e == NULL)
								return NULL;
							if (!set(at == s ? 0 : (u8)at[-1], i, e - 1) && set(at < sEnd ? (u8)*at : 0, i, e - 1)) {
								i = e;
								continue;
							}
							return NULL;
						}
						if (i + 1 < pEnd && digit(i[1])) {
							const s32 l = i[1] - '1';
							if (l < 0 || l >= mCount || mCaptures[l].length < 0)
								return bad("% and a number has no ( ) yet");
							const s32 n = mCaptures[l].length;
							if (sEnd - at < n || memcmp(mCaptures[l].at, at, n) != 0)
								return NULL;
							at += n;
							i += 2;
							continue;
						}
						break;
					}
					const char* const e = end(i);
					if (e == NULL)
						return NULL;
					const char c = e < pEnd ? *e : 0;
					if (c == '?') {
						if (single(at, i, e)) {
							const char* const r = go(at + 1, e + 1);
							if (r != NULL)
								return r;
						}
						i = e + 1;
						continue;
					}
					if (c == '*' || c == '+') {
						s32 n = 0;
						while (single(at + n, i, e))
							n++;
						for (; n >= (c == '+' ? 1 : 0); n--) {
							const char* const r = go(at + n, e + 1);
							if (r != NULL || mBad)
								return r;
						}
						return NULL;
					}
					if (c == '-') {
						for (;;) {
							const char* const r = go(at, e + 1);
							if (r != NULL || mBad)
								return r;
							if (!single(at, i, e))
								return NULL;
							at++;
						}
					}
					if (!single(at, i, e))
						return NULL;
					at++;
					i = e;
				}
			}

			struct Capture {
				const char* at;
				s32 length;
			};
			Capture mCaptures[32];
			s32 mDepth;
		};

		s32 search(Vm& m, Value* a, bool find) {
			const Str* s = a[0].s;
			const Str* p = a[1].s;
			s32 from = place(a[2], s->length);
			from = from < 1 ? 0 : from - 1;
			if (from > (s32)s->length)
				return one(a, nil());
			bool plain = find && truth(a[3]);
			if (find && !plain) {
				plain = true;
				for (u32 i = 0; i < p->length && plain; i++)
					if (p->text[i] != 0 && strchr("^$*+?.()[]%-", p->text[i]) != NULL)
						plain = false;
			}
			if (plain) {
				for (s32 i = from; i + p->length <= s->length; i++)
					if (memcmp(s->text + i, p->text, p->length) == 0) {
						a[0] = number(i + 1);
						a[1] = number(i + p->length);
						return 2;
					}
				return one(a, nil());
			}
			Match match(m, s, p);
			const bool tied = p->length > 0 && p->text[0] == '^';
			for (const char* at = s->text + from; at <= match.sEnd; at++) {
				const char* const e = match.start(at, match.p + (tied ? 1 : 0));
				if (match.mBad)
					return FAILED;
				if (e != NULL) {
					if (!find)
						return match.all(a, at, e, true, 0);
					a[0] = number(at - s->text + 1);
					a[1] = number(e - s->text);
					return match.all(a, at, e, false, 2);
				}
				if (tied)
					break;
			}
			return one(a, nil());
		}
	}

	// ---- Texts -----------------------------------------------------------------------------------------

	s32 str_len(Vm& m, Value* a, s32 n) { return one(a, (f64)a[0].s->length); }
	s32 str_sub(Vm& m, Value* a, s32 n) {
		const s32 length = a[0].s->length;
		s32 i = place(a[1], length);
		s32 j = place(a[2], length);
		if (i < 1)
			i = 1;
		if (j > length)
			j = length;
		return one(a, i > j ? text(m.str("", 0)) : text(m.str(a[0].s->text + i - 1, j - i + 1)));
	}
	namespace {
		s32 changed(Vm& m, Value* a, s32 how) {
			const Str* s = a[0].s;
			Text line(m);
			for (u32 i = 0; i < s->length; i++) {
				const char c = s->text[how == 2 ? s->length - 1 - i : i];
				line.add(how == 0 && c >= 'a' && c <= 'z' ? (char)(c - 32) : how == 1 && c >= 'A' && c <= 'Z' ? (char)(c + 32) : c);
			}
			return one(a, line.done());
		}
	}
	s32 str_upper(Vm& m, Value* a, s32 n) { return changed(m, a, 0); }
	s32 str_lower(Vm& m, Value* a, s32 n) { return changed(m, a, 1); }
	s32 str_reverse(Vm& m, Value* a, s32 n) { return changed(m, a, 2); }
	s32 str_rep(Vm& m, Value* a, s32 n) {
		const f64 times = cut(a[1].n);
		if (((f64)a[0].s->length + (a[2].tag == STR ? a[2].s->length : 0)) * times > 60000.0)
			return m.fail("string.rep would make a text that is too long");
		Text line(m);
		for (s32 i = 0; i < (s32)times; i++) {
			if (i > 0 && a[2].tag == STR)
				line.add(a[2]);
			line.add(a[0]);
		}
		return one(a, line.done());
	}
	s32 str_byte(Vm& m, Value* a, s32 n) {
		const Str* s = a[0].s;
		s32 i = place(a[1], s->length);
		s32 j = place(a[2].tag == NIL ? a[1] : a[2], s->length);
		if (i < 1)
			i = 1;
		if (j > (s32)s->length)
			j = s->length;
		if (i > j)
			return 0;
		if (j - i >= MANY)
			return m.fail("too many values at once");
		if (m.room(a, j - i + 1) == NULL)
			return FAILED;
		for (s32 k = i; k <= j; k++)
			a[k - i] = number((u8)s->text[k - 1]);
		return j - i + 1;
	}
	s32 str_char(Vm& m, Value* a, s32 n) {
		Text line(m);
		for (s32 i = 0; i < n; i++) {
			f64 x;
			if (!m.toNumber(a[i], &x) || x < 0.0 || x > 255.0)
				return m.fail("string.char needs numbers from 0 to 255");
			line.add((char)(s32)x);
		}
		return one(a, line.done());
	}
	s32 str_find(Vm& m, Value* a, s32 n) { return search(m, a, true); }
	s32 str_match(Vm& m, Value* a, s32 n) { return search(m, a, false); }

	namespace {
		// What gmatch gives: its state is a list with the text, the pattern, where it is and where the last match ended.
		s32 nextMatch(Vm& m, Value* a, s32 n) {
			Table* t = a[n - 1].t;
			const Str* s = t->list[0].s;
			Match match(m, s, t->list[1].s);
			const s32 last = whole(t->list[3]);
			for (const char* at = s->text + whole(t->list[2]); at <= match.sEnd; at++) {
				const char* const e = match.start(at, match.p);
				if (match.mBad)
					return FAILED;
				if (e != NULL && e - s->text != last) {
					t->list[2] = number(e - s->text);
					t->list[3] = number(e - s->text);
					return match.all(a, at, e, true, 0);
				}
			}
			t->list[2] = number(s->length + 1);
			return one(a, nil());
		}
		const Native cNextMatch = { "gmatch", nextMatch, "", "", NORMAL, false };
	}
	s32 str_gmatch(Vm& m, Value* a, s32 n) {
		Table* t = m.newTable();
		m.set(t, number(1.0), a[0]);
		m.set(t, number(2.0), a[1]);
		m.set(t, number(3.0), number(0.0));
		m.set(t, number(4.0), number(-1.0));
		return one(a, func(m.newFunc(&cNextMatch, table(t))));
	}
	s32 str_gsub(Vm& m, Value* a, s32 n) {
		const s32 where = placeOf(m, a);
		const Str* s = a[0].s;
		const Value by = a[2].tag == NUM ? nil() : a[2];
		Text shownBy(m);
		if (a[2].tag == NUM)
			m.write(shownBy, a[2]);
		else if (by.tag == STR)
			shownBy.add(by);
		else if (by.tag != TAB && by.tag != FUNC)
			return m.fail("string.gsub replaces with a text, a table or a function, not %1", kindOf(by));
		Match match(m, s, a[1].s);
		const bool tied = a[1].s->length > 0 && a[1].s->text[0] == '^';
		const f64 most = a[3].tag == NIL ? (f64)s->length + 1.0 : a[3].n;
		Text line(m);
		s32 count = 0;
		const char* at = s->text;
		const char* last = NULL;
		while ((f64)count < most) {
			const char* const e = match.start(at, match.p + (tied ? 1 : 0));
			if (match.mBad)
				return FAILED;
			if (e != NULL && e != last) {
				count++;
				Value v = nil();
				if (by.tag == TAB || by.tag == FUNC) {
					Value values[32];
					const s32 have = match.captures(at, e, true);
					for (s32 i = 0; i < have; i++)
						if (!match.capture(i, at, e, &values[i]))
							return FAILED;
					if ((by.tag == TAB ? m.now(by, values[0], &v) : m.invoke(by, values, have, &v)) < 0)
						return FAILED;
					if (!truth(v))
						line.add(at, e - at);
					else if (v.tag != STR && v.tag != NUM)
						return m.fail("string.gsub needs a text to put there, and this is %1", kindOf(v));
					else
						line.add(v);
				} else {
					for (u32 i = 0; i < shownBy.mLength; i++) {
						const char c = shownBy.mText[i];
						if (c != '%') {
							line.add(c);
							continue;
						}
						const char d = ++i < shownBy.mLength ? shownBy.mText[i] : 0;
						if (d == '%')
							line.add('%');
						else if (d == '0')
							line.add(at, e - at);
						else if (d >= '1' && d <= '9') {
							if (d - '1' >= match.captures(at, e, true))
								return m.fail("the new text has % and a number, and the pattern has fewer ( )");
							if (!match.capture(d - '1', at, e, &v))
								return FAILED;
							line.add(v);
						} else
							return m.fail("in the new text, \"%\" must be followed by a number or by another \"%\"");
					}
				}
				at = last = e;
			} else if (at < match.sEnd)
				line.add(*at++);
			else
				break;
			if (tied)
				break;
		}
		if (at < match.sEnd)
			line.add(at, match.sEnd - at);
		a = again(m, where);
		a[0] = line.done();
		a[1] = number(count);
		return 2;
	}

	namespace {
		// A number of 64 bits as digits, the last ones first.
		s32 digits(f64 x, s32 base, bool capital, char* pDigits) {
			u32 part[4];
			const bool below = x < 0.0;
			f64 size = below ? -x : x;
			f64 high = ::floor(size / 4294967296.0);
			size -= high * 4294967296.0;
			u32 lo = size >= 2147483648.0 ? (u32)(s32)(size - 2147483648.0) + 0x80000000 : (u32)(s32)size;
			u32 hi = high >= 2147483648.0 ? (u32)(s32)(high - 2147483648.0) + 0x80000000 : (u32)(s32)high;
			if (below && base != 10) {
				lo = ~lo + 1;
				hi = ~hi + (lo == 0 ? 1 : 0);
			}
			part[0] = hi >> 16;
			part[1] = hi & 0xFFFF;
			part[2] = lo >> 16;
			part[3] = lo & 0xFFFF;
			s32 n = 0;
			do {
				u32 rest = 0;
				for (s32 i = 0; i < 4; i++) {
					const u32 v = rest << 16 | part[i];
					part[i] = v / base;
					rest = v % base;
				}
				pDigits[n++] = rest < 10 ? (char)('0' + rest) : (char)((capital ? 'A' : 'a') + rest - 10);
			} while (part[0] != 0 || part[1] != 0 || part[2] != 0 || part[3] != 0);
			return n;
		}
	}
	s32 str_format(Vm& m, Value* a, s32 n) {
		const s32 where = placeOf(m, a);
		const char* f = a[0].s->text;
		const char* const fEnd = f + a[0].s->length;
		Text line(m);
		s32 next = 0;
		while (f < fEnd) {
			if (*f != '%') {
				line.add(*f++);
				continue;
			}
			if (f[1] == '%') {
				line.add('%');
				f += 2;
				continue;
			}
			const char* const from = f++;
			bool left = false;
			bool zero = false;
			bool sharp = false;
			char plus = 0;
			for (; *f != 0 && strchr("-+ #0", *f) != NULL; f++) {
				if (*f == '-')
					left = true;
				else if (*f == '0')
					zero = true;
				else if (*f == '#')
					sharp = true;
				else if (*f == '+' || plus == 0)
					plus = *f;
			}
			s32 width = 0;
			for (s32 i = 0; i < 2 && digit(*f); i++)
				width = width * 10 + *f++ - '0';
			s32 precision = -1;
			if (*f == '.') {
				f++;
				precision = 0;
				for (s32 i = 0; i < 2 && digit(*f); i++)
					precision = precision * 10 + *f++ - '0';
			}
			const char c = *f++;
			if (c == 0 || strchr("diucxXoeEfFgGsq", c) == NULL) {
				Text what(m);
				what.add(from, (f > fEnd ? fEnd : f) - from);
				what.add('\0');
				return m.fail("string.format does not know \"%1\"", what.mText);
			}
			next++;
			const Value v = next < n ? a[next] : nil();
			char kind[3];
			kind[0] = '%';
			kind[1] = c;
			kind[2] = 0;
			Text body(m);
			const char* pSign = "";
			if (c == 's' || c == 'q') {
				Value shown;
				if (c == 'q' && v.tag == STR) {
					line.add('"');
					for (u32 i = 0; i < v.s->length; i++) {
						const char d = v.s->text[i];
						if (d == '"' || d == '\\' || d == '\n')
							line.add('\\');
						if (d == '\r')
							line.add("\\r");
						else if (d == 0)
							line.add("\\0");
						else
							line.add(d);
					}
					line.add('"');
					continue;
				}
				if (m.shown(v, &shown) < 0)
					return FAILED;
				a = again(m, where);
				if (c == 'q') {
					line.add(shown);
					continue;
				}
				body.add(shown.s->text, precision >= 0 && precision < (s32)shown.s->length ? precision : shown.s->length);
			} else {
				f64 x;
				if (!m.toNumber(v, &x))
					return m.fail("string.format: %1 needs a number, and this is %2", kind, kindOf(v));
				if (c == 'c')
					body.add((char)(s32)x);
				else if (strchr("diuxXo", c) != NULL) {
					if (!isWhole(x))
						return m.fail("string.format: %1 needs a whole number", kind);
					char buffer[72];
					s32 count = digits(x, c == 'x' || c == 'X' ? 16 : c == 'o' ? 8 : 10, c == 'X', buffer);
					for (s32 i = count; i < precision; i++)
						body.add('0');
					while (count > 0)
						body.add(buffer[--count]);
					if (c == 'd' || c == 'i')
						pSign = x < 0.0 ? "-" : plus == '+' ? "+" : plus == ' ' ? " " : "";
					else if (sharp && x != 0.0)
						pSign = c == 'x' ? "0x" : c == 'X' ? "0X" : c == 'o' ? "0" : "";
				} else {
					char pattern[8];
					char buffer[400];
					const bool below = x < 0.0 || (x == 0.0 && 1.0 / x < 0.0);
					if (x - x != 0.0) {
						const bool capital = c == 'E' || c == 'G';
						body.add(x != x ? (capital ? "NAN" : "nan") : capital ? "INF" : "inf");
						if (x == x)
							pSign = below ? "-" : plus == '+' ? "+" : plus == ' ' ? " " : "";
					} else {
						s32 i = 0;
						pattern[i++] = '%';
						if (sharp)
							pattern[i++] = '#';
						pattern[i++] = '.';
						pattern[i++] = '*';
						pattern[i++] = c == 'F' ? 'f' : c;
						pattern[i] = 0;
						snprintf(buffer, sizeof(buffer), pattern, precision < 0 ? 6 : precision, below ? -x : x);
						body.add(buffer);
						pSign = below ? "-" : plus == '+' ? "+" : plus == ' ' ? " " : "";
					}
				}
			}
			const s32 pad = width - (s32)body.mLength - (s32)strlen(pSign);
			const bool zeros = zero && !left && c != 's' && c != 'c';
			if (!left && !zeros)
				for (s32 i = 0; i < pad; i++)
					line.add(' ');
			line.add(pSign);
			if (zeros)
				for (s32 i = 0; i < pad; i++)
					line.add('0');
			line.add(body.mText, body.mLength);
			if (left)
				for (s32 i = 0; i < pad; i++)
					line.add(' ');
		}
		return one(a, line.done());
	}

	// ---- Lists -----------------------------------------------------------------------------------------

	s32 tab_insert(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		if (n < 3) {
			m.set(t, number(t->count + 1), a[1]);
			return 0;
		}
		f64 at;
		if (!m.toNumber(a[1], &at) || !isWhole(at) || at < 1.0 || at > t->count + 1.0) {
			Text place(m);
			place.add(a[1]);
			place.add('\0');
			Text count(m);
			count.add(number(t->count));
			count.add('\0');
			return m.fail("table.insert: there is no place %1 in a list of %2", place.mText, count.mText);
		}
		for (s32 i = t->count; i >= (s32)at; i--)
			m.set(t, number(i + 1), t->list[i - 1]);
		m.set(t, number(at), a[2]);
		return 0;
	}
	s32 tab_remove(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		const s32 count = t->count;
		const s32 at = a[1].tag == NIL ? count : whole(a[1]);
		if (a[1].tag != NIL && at != count + 1 && (at < 1 || at > count) && !(count == 0 && at == 0)) {
			Text place(m);
			place.add(number(at));
			place.add('\0');
			Text size(m);
			size.add(number(count));
			size.add('\0');
			return m.fail("table.remove: there is no place %1 in a list of %2", place.mText, size.mText);
		}
		const Value v = m.get(t, number(at));
		for (s32 i = at; i < count; i++)
			t->list[i - 1] = t->list[i];
		if (at >= 1 && at <= count)
			m.set(t, number(count), nil());
		return one(a, v);
	}
	s32 tab_concat(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		const s32 last = a[3].tag == NIL ? t->count : whole(a[3]);
		Text line(m);
		for (s32 i = whole(a[2]); i <= last; i++) {
			const Value v = m.get(t, number(i));
			if (v.tag != STR && v.tag != NUM) {
				Text place(m);
				place.add(number(i));
				place.add('\0');
				return m.fail("table.concat joins texts and numbers, and number %1 is %2", place.mText, kindOf(v));
			}
			line.add(v);
			if (i < last && a[1].tag == STR)
				line.add(a[1]);
		}
		return one(a, line.done());
	}
	s32 tab_unpack(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		const s32 from = whole(a[1]);
		const s32 to = a[2].tag == NIL ? t->count : whole(a[2]);
		if (from > to)
			return 0;
		if (to - from >= MANY)
			return m.fail("too many values at once");
		if (m.room(a, to - from + 1) == NULL)
			return FAILED;
		for (s32 i = from; i <= to; i++)
			a[i - from] = m.get(t, number(i));
		return to - from + 1;
	}
	s32 tab_pack(Vm& m, Value* a, s32 n) {
		Table* t = m.newTable();
		for (s32 i = 0; i < n; i++)
			if (a[i].tag != NIL)
				m.set(t, number(i + 1), a[i]);
		m.set(t, "n", number(n));
		return one(a, table(t));
	}
	s32 tab_move(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		Table* to = a[4].tag == TAB ? a[4].t : t;
		const s32 from = whole(a[1]);
		const s32 last = whole(a[2]);
		const s32 at = whole(a[3]);
		if (at > from && at <= last && to == t)
			for (s32 i = last - from; i >= 0; i--)
				m.set(to, number(at + i), m.get(t, number(from + i)));
		else
			for (s32 i = 0; i <= last - from; i++)
				m.set(to, number(at + i), m.get(t, number(from + i)));
		return one(a, table(to));
	}
	// By merging: equal values keep their order, and a wrong function cannot break it.
	s32 tab_sort(Vm& m, Value* a, s32 n) {
		Table* t = a[0].t;
		const Value f = a[1];
		const s32 count = t->count;
		if (count < 2)
			return 0;
		Value* pBoth = (Value*)m.take(count * 2 * sizeof(Value));
		if (pBoth == NULL)
			return m.fail("not enough memory");
		Value* x = pBoth;
		Value* y = pBoth + count;
		memcpy(x, t->list, count * sizeof(Value));
		s32 r = OK;
		for (s32 w = 1; w < count && r == OK; w *= 2) {
			for (s32 i = 0; i < count && r == OK; i += 2 * w) {
				const s32 middle = i + w < count ? i + w : count;
				const s32 end = i + 2 * w < count ? i + 2 * w : count;
				s32 p = i;
				s32 q = middle;
				for (s32 k = i; k < end; k++) {
					bool second = p >= middle;
					if (!second && q < end) {
						if (f.tag == NIL)
							r = m.less(x[q], x[p], &second);
						else {
							Value values[2];
							Value answer;
							values[0] = x[q];
							values[1] = x[p];
							r = m.invoke(f, values, 2, &answer);
							second = r == OK && truth(answer);
						}
						if (r != OK)
							break;
					}
					y[k] = second ? x[q++] : x[p++];
				}
			}
			Value* z = x;
			x = y;
			y = z;
		}
		if (r == OK)
			for (s32 i = 0; i < count; i++)
				m.set(t, number(i + 1), x[i]);
		m.back(pBoth, count * 2 * sizeof(Value));
		return r == OK ? 0 : FAILED;
	}

	// ---- Coroutines ------------------------------------------------------------------------------------

	namespace {
		const Native cWrapped = { "coroutine.wrap", NULL, "", "", WRAPPED, false };
		Value newCo(Vm& m, const Value& rFunc) {
			Thread* t = m.newThread();
			t->stack[0] = rFunc;
			t->sp = 1;
			return thread(t);
		}
	}
	s32 co_create(Vm& m, Value* a, s32 n) { return one(a, newCo(m, a[0])); }
	s32 co_wrap(Vm& m, Value* a, s32 n) { return one(a, func(m.newFunc(&cWrapped, newCo(m, a[0])))); }
	s32 co_status(Vm& m, Value* a, s32 n) {
		static const char* const cStatus[] = { "suspended", "running", "normal", "dead" };
		return one(a, m.string(cStatus[a[0].h->status]));
	}
	s32 co_running(Vm& m, Value* a, s32 n) {
		m.mTask->now->shown = true;
		a[0] = thread(m.mTask->now);
		a[1] = boolean(m.mTask->now->parent == NULL);
		return 2;
	}
	s32 co_isyieldable(Vm& m, Value* a, s32 n) { return one(a, m.mTask->now->parent != NULL && m.mTask->now->hosts == 0); }
	s32 co_close(Vm& m, Value* a, s32 n) {
		Thread* t = a[0].h;
		if (t->status != SUSPENDED && t->status != DEAD)
			return m.fail("a running coroutine cannot be closed");
		t->status = DEAD;
		t->depth = 0;
		t->sp = 0;
		return one(a, true);
	}

	// ---- Letters ---------------------------------------------------------------------------------------

	namespace {
		// The letter at a place: how many bytes it takes, 0 when it is not UTF-8.
		s32 letterAt(const Str* s, u32 i, u32* pCode) {
			const u8 c = s->text[i];
			if (c < 0x80) {
				*pCode = c;
				return 1;
			}
			const s32 n = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 0;
			if (n == 0 || i + n > s->length)
				return 0;
			u32 v = c & 0x7F >> n;
			for (s32 k = 1; k < n; k++) {
				const u8 d = s->text[i + k];
				if ((d & 0xC0) != 0x80)
					return 0;
				v = v << 6 | (d & 63);
			}
			*pCode = v;
			return n;
		}
		s32 nextLetter(Vm& m, Value* a, s32 n) {
			const Str* s = a[0].s;
			u32 k = whole(a[1]);
			u32 code;
			if (k > 0) {
				k--;
				const s32 size = letterAt(s, k, &code);
				k += size > 0 ? size : 1;
			}
			if (k >= s->length)
				return one(a, nil());
			if (letterAt(s, k, &code) == 0)
				return m.fail("this text is not UTF-8");
			a[0] = number(k + 1);
			a[1] = number(code);
			return 2;
		}
		const Native cNextLetter = { "utf8.codes", nextLetter, "sn", "text:str, place:num", NORMAL, false };
	}
	s32 utf_char(Vm& m, Value* a, s32 n) {
		Text line(m);
		for (s32 i = 0; i < n; i++) {
			f64 x;
			if (!m.toNumber(a[i], &x) || x < 0.0 || x > 1114111.0)
				return m.fail("utf8.char needs numbers from 0 to 1114111");
			const u32 c = (u32)(s32)x;
			if (c < 0x80)
				line.add((char)c);
			else {
				if (c < 0x800)
					line.add((char)(0xC0 | c >> 6));
				else {
					if (c < 0x10000)
						line.add((char)(0xE0 | c >> 12));
					else {
						line.add((char)(0xF0 | c >> 18));
						line.add((char)(0x80 | (c >> 12 & 63)));
					}
					line.add((char)(0x80 | (c >> 6 & 63)));
				}
				line.add((char)(0x80 | (c & 63)));
			}
		}
		return one(a, line.done());
	}
	s32 utf_len(Vm& m, Value* a, s32 n) {
		const Str* s = a[0].s;
		s32 count = 0;
		for (u32 i = 0; i < s->length; count++) {
			u32 code;
			const s32 size = letterAt(s, i, &code);
			if (size == 0) {
				a[0] = nil();
				a[1] = number(i + 1);
				return 2;
			}
			i += size;
		}
		return one(a, (f64)count);
	}
	s32 utf_codepoint(Vm& m, Value* a, s32 n) {
		const Str* s = a[0].s;
		s32 k = place(a[1], s->length) - 1;
		const s32 e = place(a[2].tag == NIL ? a[1] : a[2], s->length);
		if (k < 0 || e > (s32)s->length)
			return m.fail("utf8.codepoint: this place is outside the text");
		if (e - k > MANY)
			return m.fail("too many values at once");
		if (e > k && m.room(a, e - k) == NULL)
			return FAILED;
		s32 count = 0;
		while (k < e) {
			u32 code;
			const s32 size = letterAt(s, k, &code);
			if (size == 0)
				return m.fail("this text is not UTF-8");
			a[count++] = number(code);
			k += size;
		}
		return count;
	}
	s32 utf_offset(Vm& m, Value* a, s32 n) {
		const Str* s = a[0].s;
		s32 which = whole(a[1]);
		s32 count = 1;
		for (u32 i = 0; i < s->length; i++)
			if ((s->text[i] & 0xC0) != 0x80)
				count++;
		if (which < 0)
			which = count + which;
		if (which < 1 || which > count)
			return one(a, nil());
		for (u32 i = 0; i < s->length; i++)
			if ((s->text[i] & 0xC0) != 0x80 && --which == 0)
				return one(a, i + 1.0);
		return one(a, s->length + 1.0);
	}
	s32 utf_codes(Vm& m, Value* a, s32 n) {
		a[1] = a[0];
		a[0] = func(m.newFunc(&cNextLetter, nil()));
		a[2] = number(0.0);
		return 3;
	}

	// ---- The rest --------------------------------------------------------------------------------------

	s32 type(Vm& m, Value* a, s32 n) {
		static const char* const cTypes[] = { "nil", "boolean", "number", "string", "vec", "table", "function", "object", "thread" };
		return n < 1 ? m.fail("type needs a value") : one(a, m.string(cTypes[a[0].tag]));
	}
	s32 tonumber(Vm& m, Value* a, s32 n) {
		f64 x;
		if (a[1].tag == NIL)
			return one(a, m.toNumber(a[0], &x) ? number(x) : nil());
		if (a[0].tag != STR)
			return one(a, nil());
		const char* p = a[0].s->text;
		while (*p == ' ' || (*p >= 9 && *p <= 13))
			p++;
		const bool below = *p == '-';
		if (below)
			p++;
		x = 0.0;
		s32 count = 0;
		for (; letter(*p) || digit(*p); p++, count++) {
			const s32 d = digit(*p) ? *p - '0' : (*p | 32) - 'a' + 10;
			if (d >= whole(a[1]))
				return one(a, nil());
			x = x * a[1].n + d;
		}
		while (*p == ' ' || (*p >= 9 && *p <= 13))
			p++;
		return one(a, count == 0 || *p != 0 ? nil() : number(below ? -x : x));
	}
	s32 next(Vm& m, Value* a, s32 n) {
		Value pair[2];
		if (!m.after(a[0].t, a[1], pair))
			return one(a, nil());
		a[0] = pair[0];
		a[1] = pair[1];
		return 2;
	}
	s32 select(Vm& m, Value* a, s32 n) {
		f64 x;
		if (a[0].tag == STR && a[0].s->text[0] == '#')
			return one(a, n - 1.0);
		if (!m.toNumber(a[0], &x) || x == 0.0)
			return m.fail("select needs a number from 1, or \"#\"");
		s32 from = x < 0.0 ? n + (s32)x : x >= n ? n : (s32)x;
		if (from < 1)
			from = 1;
		for (s32 i = from; i < n; i++)
			a[i - from] = a[i];
		return n - from;
	}
	s32 nextInList(Vm& m, Value* a, s32 n) {
		const Value at = number(a[1].n + 1.0);
		Value v = nil();
		if (a[0].tag == TAB)
			v = m.get(a[0].t, at);
		if (v.tag == NIL && a[0].tag == TAB && a[0].t->meta != NULL) {
			const s32 where = placeOf(m, a);
			if (m.now(a[0], at, &v) < 0)
				return FAILED;
			a = again(m, where);
		}
		if (v.tag == NIL)
			return one(a, nil());
		a[0] = at;
		a[1] = v;
		return 2;
	}
	namespace {
		const Native cNextInList = { "ipairs", nextInList, "", "", NORMAL, false };
	}
	s32 ipairs(Vm& m, Value* a, s32 n) {
		if (a[0].tag != TAB)
			return m.fail("ipairs needs a list, and this is %1", kindOf(a[0]));
		a[1] = a[0];
		Value mark = nil();
		mark.b = 1; // so that the quick code knows it
		a[0] = func(m.newFunc(&cNextInList, mark));
		a[2] = number(0.0);
		return 3;
	}
	s32 error(Vm& m, Value* a, s32 n) {
		const Thread* t = m.mTask->now;
		if (a[0].tag == STR && a[1].n != 0.0 && t->depth > 0 && t->frames[t->depth - 1].proto != NULL)
			return m.fail("%1", a[0].s->text);
		m.mError = a[0];
		return FAILED;
	}
	s32 assert(Vm& m, Value* a, s32 n) {
		if (truth(a[0]))
			return n;
		if (n < 2)
			return m.fail("assert: this is not true");
		m.mError = a[1];
		return FAILED;
	}
	s32 print(Vm& m, Value* a, s32 n) {
		const s32 where = placeOf(m, a);
		Text line(m);
		for (s32 i = 0; i < n; i++) {
			Value shown;
			if (m.shown(a[i], &shown) < 0)
				return FAILED;
			a = again(m, where);
			if (i > 0)
				line.add('\t');
			line.add(shown);
		}
		line.add('\0');
		port::print(line.mText);
		return 0;
	}
	s32 setmetatable(Vm& m, Value* a, s32 n) {
		if (a[1].tag != NIL && a[1].tag != TAB)
			return m.fail("setmetatable needs a table or nil, and this is %1", kindOf(a[1]));
		if (a[0].t->lib != Vm::LIB_NONE)
			return m.fail("this table belongs to the game");
		if (m.meta(a[0], m.mEvents[Vm::METATABLE]).tag != NIL)
			return m.fail("this metatable is locked");
		a[0].t->meta = a[1].tag == TAB ? a[1].t : NULL;
		return 1;
	}
	s32 getmetatable(Vm& m, Value* a, s32 n) {
		if (a[0].tag != TAB || a[0].t->meta == NULL)
			return one(a, nil());
		const Value v = m.meta(a[0], m.mEvents[Vm::METATABLE]);
		return one(a, v.tag != NIL ? v : table(a[0].t->meta));
	}
	s32 rawget(Vm& m, Value* a, s32 n) { return one(a, m.get(a[0].t, a[1])); }
	s32 rawset(Vm& m, Value* a, s32 n) {
		if (a[1].tag == NIL || (a[1].tag == NUM && a[1].n != a[1].n))
			return m.fail("nothing can be kept under nil");
		m.set(a[0].t, a[1], a[2]);
		return 1;
	}
	s32 rawequal(Vm& m, Value* a, s32 n) {
		if (a[0].tag != a[1].tag)
			return one(a, false);
		if (a[0].tag == NUM)
			return one(a, a[0].n == a[1].n);
		if (a[0].tag == VEC)
			return one(a, a[0].xy[0] == a[1].xy[0] && a[0].xy[1] == a[1].xy[1] && a[0].z == a[1].z);
		return one(a, a[0].tag == NIL || (a[0].tag == BOOL ? a[0].b == a[1].b : a[0].p == a[1].p));
	}
	s32 rawlen(Vm& m, Value* a, s32 n) {
		if (a[0].tag != TAB && a[0].tag != STR)
			return m.fail("rawlen needs a table or a text, and this is %1", kindOf(a[0]));
		return one(a, a[0].tag == TAB ? (f64)a[0].t->count : (f64)a[0].s->length);
	}
	s32 collectgarbage(Vm& m, Value* a, s32 n) { return one(a, strcmp(a[0].s->text, "count") == 0 ? m.used() / 1024.0 : 0.0); }

	// ---- The time of the console -----------------------------------------------------------------------

	namespace {
		const char* const cDays[] = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" };
		const char* const cMonths[] = { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };
		bool addDate(Text& rText, const char* f, const s32* d) {
			for (; *f != 0; f++) {
				if (*f != '%') {
					rText.add(*f);
					continue;
				}
				char buffer[24];
				buffer[0] = 0;
				switch (*++f) {
				case 'Y': snprintf(buffer, sizeof(buffer), "%d", d[5]); break;
				case 'y': snprintf(buffer, sizeof(buffer), "%02d", d[5] % 100); break;
				case 'm': snprintf(buffer, sizeof(buffer), "%02d", d[4] + 1); break;
				case 'd': snprintf(buffer, sizeof(buffer), "%02d", d[3]); break;
				case 'H': snprintf(buffer, sizeof(buffer), "%02d", d[2]); break;
				case 'I': snprintf(buffer, sizeof(buffer), "%02d", d[2] % 12 == 0 ? 12 : d[2] % 12); break;
				case 'M': snprintf(buffer, sizeof(buffer), "%02d", d[1]); break;
				case 'S': snprintf(buffer, sizeof(buffer), "%02d", d[0]); break;
				case 'j': snprintf(buffer, sizeof(buffer), "%03d", d[7] + 1); break;
				case 'w': snprintf(buffer, sizeof(buffer), "%d", d[6]); break;
				case 'p': rText.add(d[2] < 12 ? "AM" : "PM"); break;
				case 'A': rText.add(cDays[d[6]]); break;
				case 'a': rText.add(cDays[d[6]], 3); break;
				case 'B': rText.add(cMonths[d[4]]); break;
				case 'b': rText.add(cMonths[d[4]], 3); break;
				case 'c': addDate(rText, "%a %b %d %H:%M:%S %Y", d); break;
				case 'x': case 'D': addDate(rText, "%m/%d/%y", d); break;
				case 'X': case 'T': addDate(rText, "%H:%M:%S", d); break;
				case 'F': addDate(rText, "%Y-%m-%d", d); break;
				case 'R': addDate(rText, "%H:%M", d); break;
				case '%': rText.add('%'); break;
				default: return false;
				}
				rText.add(buffer);
			}
			return true;
		}
	}
	s32 os_date(Vm& m, Value* a, s32 n) {
		s32 d[8];
		port::date(d);
		const char* f = a[0].s->text;
		if (*f == '!')
			f++;
		if (f[0] == '*' && f[1] == 't') {
			static const char* const cParts[] = { "sec", "min", "hour", "day", "month", "year", "wday", "yday" };
			Table* t = m.newTable();
			for (s32 i = 0; i < 8; i++)
				m.set(t, cParts[i], number(d[i] + (i == 4 || i > 5 ? 1 : 0)));
			m.set(t, "isdst", boolean(false));
			return one(a, table(t));
		}
		Text line(m);
		return addDate(line, f, d) ? one(a, line.done()) : m.fail("os.date does not know a letter after %");
	}
	s32 os_difftime(Vm& m, Value* a, s32 n) { return one(a, a[0].n - a[1].n); }
}
