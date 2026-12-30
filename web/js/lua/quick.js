// Bytecode → instructions of the console. Each function of a script becomes a piece of machine code that does the
// common things at once: numbers stay in the registers, a list or a field is read without a call. What is not
// common (a text in the place of a number, a metatable, a mistake) is left to the machine: Vm::loop does that one
// instruction and the quick code goes on from the next place where it can begin. So the bytecode is always the
// one that says what a script does, and everything can stop and carry on in the middle: wait(), coroutines, errors.
//
// How values are kept: a local or a value being worked on has its place in the stack of the thread, as for the
// machine. In between it can be in a register only (slot.mem is false). Before a jump, a call or anything that is
// left to the machine it goes to its place.
import { NATIVE, gameNative, takes } from "./api.js";
import { OP, OPS, WIDE } from "./code.js";
import { assemble } from "./ppc.js";

// ---- Registers. r14 to r16 are free, r0 r3-r5 r10-r12 f0 f13 are for one instruction only.
const VM = 31, THREAD = 30, S = 29, K = 28, FRAME = 27, CODE = 26, FUNC = 25, SLOTS = 24, ENV = 23, TWO = 22, BASE = 20, LEFT = 17, POOL = [6, 7, 8, 9], REALS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], PINS = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27], ONE = 28, HALFWAY = 29, UP = 30, MAGIC = 31; // 1, 2^51, 2^52, 2^52 + 2^51
const TAG = { nil: 0, bool: 1, num: 2, whole: 2, str: 3, vec: 4, tab: 5, func: 6, obj: 7 };

/** What every function shares, written by hand. The labels are the places the rest calls. */
const SHARED = `
run:  # the machine, the thread, whether the one who asked has its answer
  stwu r1, -0x1b0(r1)
  mflr r0
  stw r0, 0x1b4(r1)
  stmw r14, 0x20(r1)
${Array.from({ length: 18 }, (_, i) => `  stfd f${14 + i}, ${0x70 + i * 16}(r1)\n  psq_st f${14 + i}, ${0x78 + i * 16}(r1), 0, 0`).join("\n")}
  mr r31, r3
  mr r30, r4
  mr r21, r5
  li r22, 2
  lis r0, 0x4330
  stw r0, 0x10(r1)
  li r3, 0
  stw r3, 0x14(r1)
  lfd f30, 0x10(r1)
  lis r3, 0x4338
  stw r3, 8(r1)
  li r3, 0
  stw r3, 12(r1)
  lfd f31, 8(r1)
  lis r3, 0x4320
  stw r3, 8(r1)
  lfd f29, 8(r1)
  lis r3, 0x3ff0
  stw r3, 8(r1)
  lfd f28, 8(r1)
  b resume

failed:  # a function of the game says there is a mistake
  li r3, -1
stop:
  stw r17, 4(r31)
out:
${Array.from({ length: 18 }, (_, i) => `  psq_l f${14 + i}, ${0x78 + i * 16}(r1), 0, 0\n  lfd f${14 + i}, ${0x70 + i * 16}(r1)`).join("\n")}
  lmw r14, 0x20(r1)
  lwz r0, 0x1b4(r1)
  mtlr r0
  addi r1, r1, 0x1b0
  blr

stepAt:  # r3 which instruction, r4 how many values there are
  slwi r3, r3, 2
  add r3, r26, r3
  stw r3, 16(r27)
  add r4, r4, r20
  stw r4, 16(r30)
stepOn:
  stw r17, 4(r31)
step:
  mr r3, r31
  bl quickStep
check:  # r3 what came out of it
  cmpwi r3, 0
  bne out
resume:  # begins where the function on top is, whichever it is
  lbz r0, 0(r21)
  cmpwi r0, 0
  bne nothing
  lwz r3, 0(r31)
  lwz r17, 4(r31)
  lwz r30, 8(r3)
  lwz r4, 24(r30)
  cmpwi r4, 0
  beq nothing
  lwz r5, 20(r30)
  mulli r4, r4, 56
  addi r19, r4, -56
  add r27, r5, r19
  lwz r6, 8(r27)
  lwz r25, 4(r27)
  lwz r23, 12(r27)
  lwz r28, 4(r23)
  lwz r24, 8(r23)
onward:  # r6 the function to go on with, r27 its frame
  lwz r20, 20(r27)
  lwz r9, 8(r30)
  slwi r8, r20, 4
  add r29, r9, r8
  lwz r7, 24(r6)
  cmpwi r7, 0
  beq leave
  lwz r26, 4(r6)
  lwz r10, 16(r27)
  subf r10, r26, r10
  srwi r10, r10, 1
  add r10, r10, r7
  lhz r10, 4(r10)
  cmpwi r10, 0
  beq stepOn
  lwz r11, 0(r7)
  slwi r10, r10, 2
  add r11, r11, r10
  mtctr r11
  bctr
leave:
  stw r17, 4(r31)
nothing:
  li r3, 0
  b out

again:  # the stack and the frames can have moved
  lwz r8, 8(r30)
  lwz r9, 20(r30)
  slwi r0, r20, 4
  add r29, r8, r0
  add r27, r9, r19
  blr

native:  # r3 the next instruction, r4 the top or -1, r5 which function of the game, r6 from which value, r7 how many wanted
  mflr r18
  slwi r3, r3, 2
  add r3, r26, r3
  stw r3, 16(r27)
  cmpwi r4, 0
  blt native1
  add r4, r4, r20
  stw r4, 16(r30)
native1:
  stw r17, 4(r31)
  add r6, r6, r20
  mr r3, r31
  mr r4, r30
  bl quickNative
  lwz r17, 4(r31)
  cmpwi r3, 0
  bne out
  mtlr r18
  b again

nativeEnd:  # the same for those that can stop the script
  slwi r3, r3, 2
  add r3, r26, r3
  stw r3, 16(r27)
  cmpwi r4, 0
  blt native2
  add r4, r4, r20
  stw r4, 16(r30)
native2:
  stw r17, 4(r31)
  add r6, r6, r20
  mr r3, r31
  mr r4, r30
  bl quickNative
  b check

each:  # r3 the next instruction, r6 from which value, r7 how many wanted
  slwi r8, r6, 4
  add r8, r29, r8
  lwz r0, 12(r8)
  cmpwi r0, 6
  bne eachSlow
  lwz r9, 0(r8)
  lwz r0, 24(r9)
  cmpwi r0, 1
  bne eachSlow
  lwz r0, 28(r8)
  cmpwi r0, 5
  bne eachSlow
  lwz r4, 16(r8)
  lwz r0, 48(r4)
  cmpwi r0, 0
  bne eachSlow
  cmpwi r7, 2
  bne eachSlow
  cmpwi r17, 0
  ble eachSlow
  lfd f0, 32(r8)
  fadd f0, f0, f28
  fctiwz f13, f0
  stfd f13, 8(r1)
  lwz r11, 12(r1)
  lwz r5, 16(r4)
  addi r9, r11, -1
  cmplw r9, r5
  bge eachSlow
  lwz r10, 12(r4)
  slwi r11, r9, 4
  add r11, r10, r11
  lwz r0, 12(r11)
  cmpwi r0, 0
  beq eachSlow
  addi r17, r17, -1
  stfd f0, 48(r8)
  stw r22, 60(r8)
  lfd f0, 0(r11)
  lfd f13, 8(r11)
  stfd f0, 64(r8)
  stfd f13, 72(r8)
  blr
eachSlow:
  mflr r18
  slwi r3, r3, 2
  add r3, r26, r3
  stw r3, 16(r27)
  stw r17, 4(r31)
  mr r3, r31
  mr r4, r30
  add r5, r6, r20
  mr r6, r7
  bl quickEach
  cmpwi r3, 3
  bne check
  lwz r17, 4(r31)
  mtlr r18
  blr

call:  # r3 the next instruction, r4 the top or -1, r6 where the function is, r7 how many values wanted
  slwi r3, r3, 2
  add r3, r26, r3
  stw r3, 16(r27)
  cmpwi r4, 0
  blt call1
  add r4, r4, r20
  stw r4, 16(r30)
  b call2
call1:
  lwz r4, 16(r30)
call2:
  add r6, r6, r20
  lwz r9, 8(r30)
  slwi r8, r6, 4
  add r8, r9, r8
  lwz r0, 12(r8)
  cmpwi r0, 6
  bne callSlow
  lwz r5, 0(r8)
  lwz r0, 16(r5)
  cmpwi r0, 0
  bne callSlow
  lwz r10, 8(r5)
  lbz r0, 21(r10)
  cmpwi r0, 0
  bne callSlow
  lwz r3, 24(r30)
  cmpwi r3, 200
  bge callSlow
  lwz r0, 28(r30)
  cmpw r3, r0
  bge callSlow
  lhz r11, 18(r10)
  lbz r12, 20(r10)
  add r11, r11, r12
  add r11, r11, r6
  addi r11, r11, 33
  lwz r0, 12(r30)
  cmpw r11, r0
  bgt callSlow
  lhz r0, 8(r31)
  cmpwi r0, 0
  bne callSlow
  cmpwi r17, 0
  ble callSlow
  addi r17, r17, -1
  addi r3, r3, 1
  stw r3, 24(r30)
  subf r3, r6, r4
  addi r3, r3, -1
  subf. r0, r3, r12
  ble call3
  mtctr r0
  slwi r3, r4, 4
  add r3, r9, r3
  li r0, 0
callNil:
  stw r0, 12(r3)
  addi r3, r3, 16
  bdnz callNil
call3:
  li r0, 0
  addi r19, r19, 56
  addi r27, r27, 56
  lwz r11, 12(r5)
  lwz r26, 4(r10)
  addi r20, r6, 1
  stb r0, 0(r27)
  stw r5, 4(r27)
  stw r10, 8(r27)
  stw r11, 12(r27)
  stw r26, 16(r27)
  stw r20, 20(r27)
  stw r6, 24(r27)
  stw r7, 28(r27)
  stw r0, 32(r27)
  stw r0, 52(r27)
  add r12, r12, r20
  stw r12, 16(r30)
  addi r29, r8, 16
  mr r25, r5
  cmpw r11, r23
  beq call4
  mr r23, r11
  lwz r28, 4(r23)
  lwz r24, 8(r23)
call4:
  lwz r7, 24(r10)
  cmpwi r7, 0
  beq leave
  lhz r10, 4(r7)
  lwz r11, 0(r7)
  slwi r10, r10, 2
  add r11, r11, r10
  mtctr r11
  bctr
callSlow:
  stw r17, 4(r31)
  mr r3, r31
  mr r4, r30
  mr r5, r6
  mr r6, r7
  bl quickEnter
  b check

leaving:  # r4 the first value it gives back, r5 how many or -1
  cmpwi r5, 0
  bge leave1
  lwz r5, 16(r30)
  subf r5, r20, r5
  subf r5, r4, r5
leave1:
  lwz r3, 24(r30)
  lwz r7, 28(r27)
  addic. r3, r3, -1
  lwz r6, 24(r27)
  beq leaveSlow
  lbz r0, -56(r27)
  cmpwi r0, 0
  bne leaveSlow
  stw r3, 24(r30)
  slwi r8, r4, 4
  lwz r10, 8(r30)
  add r8, r29, r8
  slwi r11, r6, 4
  add r11, r10, r11
  cmpwi r7, 0
  bge leave2
  mr r7, r5
leave2:
  add r0, r6, r7
  stw r0, 16(r30)
  subf r12, r5, r7
  cmpw r5, r7
  ble leave3
  mr r5, r7
leave3:
  cmpwi r5, 0
  ble leave5
  mtctr r5
leave4:
  lfd f0, 0(r8)
  lfd f13, 8(r8)
  addi r8, r8, 16
  stfd f0, 0(r11)
  stfd f13, 8(r11)
  addi r11, r11, 16
  bdnz leave4
leave5:
  cmpwi r12, 0
  ble back
  mtctr r12
  li r0, 0
leave6:
  stw r0, 12(r11)
  addi r11, r11, 16
  bdnz leave6
back:  # to the function around
  addi r27, r27, -56
  addi r19, r19, -56
  lwz r6, 8(r27)
  lwz r25, 4(r27)
  lwz r11, 12(r27)
  cmpw r11, r23
  beq onward
  mr r23, r11
  lwz r28, 4(r23)
  lwz r24, 8(r23)
  b onward
leaveSlow:
  stw r17, 4(r31)
  mr r6, r5
  add r5, r4, r20
  mr r3, r31
  mr r4, r30
  bl quickLeave
  b check
leavingOne:  # f1 the only value it gives back, a number
  lwz r3, 24(r30)
  lwz r7, 28(r27)
  addic. r3, r3, -1
  beq oneSlow
  lbz r0, -56(r27)
  cmpwi r7, 1
  bne oneSlow
  cmpwi r0, 0
  bne oneSlow
  stw r3, 24(r30)
  lwz r6, 24(r27)
  lwz r10, 8(r30)
  slwi r11, r6, 4
  addi r0, r6, 1
  add r11, r10, r11
  stw r0, 16(r30)
  stfd f1, 0(r11)
  stw r22, 12(r11)
  b back
oneSlow:  # through its place
  slwi r8, r4, 4
  add r8, r29, r8
  stfd f1, 0(r8)
  stw r22, 12(r8)
  li r5, 1
  b leaving

find:  # r4 the table, r12 a text, r0 its number → r11 where its value is, or eq when there is none
  lwz r3, 40(r4)
  lwz r5, 44(r4)
  cmpwi r3, 0
  beqlr
  lwz r4, 24(r4)
find1:
  and r10, r0, r5
  slwi r11, r10, 2
  addi r0, r10, 1
  lwzx r11, r3, r11
  cmpwi r11, 0
  beqlr
  slwi r11, r11, 5
  add r11, r4, r11
  lwz r10, -32(r11)
  cmpw r10, r12
  bne find1
  lwz r10, -20(r11)
  cmpwi r10, 3
  bne find1
  lwz r10, -4(r11)
  addi r11, r11, -16
  cmpwi r10, 0
  blr

walk:  # the same, also in the tables that __index of its metatable names
  mtctr r4
  lwz r3, 40(r4)
  lwz r5, 44(r4)
  cmpwi r3, 0
  beq walk2
  lwz r4, 24(r4)
walk1:
  and r10, r0, r5
  slwi r11, r10, 2
  addi r0, r10, 1
  lwzx r11, r3, r11
  cmpwi r11, 0
  beq walk2
  slwi r11, r11, 5
  add r11, r4, r11
  lwz r10, -32(r11)
  cmpw r10, r12
  bne walk1
  lwz r10, -20(r11)
  cmpwi r10, 3
  bne walk1
  lwz r10, -4(r11)
  addi r11, r11, -16
  cmpwi r10, 0
  bnelr
walk2:
  mfctr r4
  lwz r0, 8(r4)
  lwz r4, 48(r4)
  cmpwi r0, 0
  bne none
  cmpwi r4, 0
  beqlr
  addic. r17, r17, -1
  blt walk3
  stw r12, 0x18(r1)
  lwz r12, 16(r31)
  mflr r10
  stw r10, 0x1c(r1)
  lis r0, INDEX_HIGH
  ori r0, r0, INDEX_LOW
  bl find
  lwz r5, 0x1c(r1)
  mtlr r5
  beqlr
  cmpwi r10, 5
  bne none
  lwz r4, 0(r11)
  lwz r12, 0x18(r1)
  lwz r0, 12(r12)
  lis r11, 0x9e37
  ori r11, r11, 0x79b1
  mullw r0, r0, r11
  srwi r11, r0, 15
  xor r0, r0, r11
  b walk
walk3:
  li r17, 0
  b none

hashed:  # r12 a text → r0 its number for "find" and "walk"
  lwz r0, 12(r12)
  lis r11, 0x9e37
  ori r11, r11, 0x79b1
  mullw r0, r0, r11
  srwi r11, r0, 15
  xor r0, r0, r11
  blr

place:  # r4 the table, f0 a number → r11 where that value of the list is, or eq when there is none
  fadd f13, f0, f31
  fsub f13, f13, f31
  fcmpu cr0, f13, f0
  bne none
placeWhole:
  fctiwz f13, f0
  stfd f13, 8(r1)
  lwz r5, 16(r4)
  lwz r10, 12(r4)
  lwz r11, 12(r1)
  addi r0, r11, -1
  cmplw r0, r5
  bge none
  slwi r11, r0, 4
  add r11, r10, r11
  lwz r10, 12(r11)
  cmpwi r10, 0
  blr
none:
  cmpw r0, r0
  blr

room:  # the same to write there: also the first place after the last one
  fadd f13, f0, f31
  fsub f13, f13, f31
  fcmpu cr0, f13, f0
  bne none
roomWhole:
  fctiwz f13, f0
  stfd f13, 8(r1)
  lwz r3, 8(r4)
  lwz r5, 48(r4)
  or. r3, r3, r5
  bne none
  lwz r5, 16(r4)
  lwz r10, 12(r4)
  lwz r11, 12(r1)
  addi r0, r11, -1
  slwi r11, r0, 4
  cmplw r0, r5
  add r11, r10, r11
  bltlr
  bne none
  lwz r3, 20(r4)
  lwz r10, 40(r4)
  cmpw r0, r3
  bge none
  cmpwi r10, 0
  bne none
  addi r5, r5, 1
  stw r5, 16(r4)
  cmpwi r5, 0
  blr

same:  # r3 and r4 two values → eq when they are the same; cr1 eq when a metatable could say something else
  lwz r0, 12(r3)
  lwz r5, 12(r4)
  crclr 6
  cmpw r0, r5
  bnelr
  cmpwi r0, 2
  beq same2
  cmpwi r0, 4
  beq same4
  cmpwi r0, 0
  beqlr
  lwz r3, 0(r3)
  lwz r4, 0(r4)
  cmpw r3, r4
  beqlr
  cmpwi cr1, r0, 5
  blr
same2:
  lfd f0, 0(r3)
  lfd f13, 0(r4)
  fcmpu cr0, f0, f13
  blr
same4:
  lfs f0, 0(r3)
  lfs f13, 0(r4)
  fcmpu cr0, f0, f13
  bnelr
  lfs f0, 4(r3)
  lfs f13, 4(r4)
  fcmpu cr0, f0, f13
  bnelr
  lfs f0, 8(r3)
  lfs f13, 8(r4)
  fcmpu cr0, f0, f13
  blr
`;
let shared = null;
/** The shared part: { words, links: [[byte, kind, name]], places } */
export function sharedCode() { if (!shared) { if (/addi r\d+, r0,/.test(SHARED)) throw new Error("r0 is 0 there"); const h = mixed("__index"), r = assemble(SHARED.replace("INDEX_HIGH", h >>> 16).replace("INDEX_LOW", h & 0xffff)); if (r.errors.length) throw new Error(r.errors.map((e) => `${e.line}: ${e.message}`).join("\n")); shared = { words: r.words, links: r.links.map(([off, kind, p]) => [off, kind, p.name]), places: r.places }; } return shared; }

// ---- What is known about a value: its kind, or the number itself
// "any:vec" is a guess: the script only ever puts vecs there, as far as can be seen. "func:12" is that function of the script.
const base = (t) => (typeof t === "number" ? (Number.isInteger(t) ? "whole" : "num") : t === "any" || t === "num" ? t : t.startsWith("any:") ? "any" : t.startsWith("func:") ? "func" : t), guess = (t) => (typeof t === "number" ? "num" : t === "whole" ? "num" : t === "any" || t === "nil" ? "" : t.startsWith("any:") ? t.slice(4) : t), maybe = (g) => (g ? `any:${g}` : "any"), kindOf = (t) => guess(t).split(":")[0], real = (t) => { const b = base(t); return b === "num" || b === "whole"; }, join = (a, b) => (Object.is(a, b) ? a : base(a) === base(b) && base(a) !== "any" ? base(a) : real(a) && real(b) ? "num" : guess(a) && guess(a) === guess(b) ? maybe(guess(a)) : "any");
const ARITH = [OP.ADD, OP.SUB, OP.MUL, OP.DIV, OP.MOD, OP.IDIV, OP.POW], WHOLE = new Set([OP.ADD, OP.SUB, OP.MUL, OP.MOD, OP.IDIV]);
function outcome(o, a, b) {
  if (real(a) && real(b)) return base(a) === "whole" && base(b) === "whole" && WHOLE.has(o) ? "whole" : "num";
  if (base(a) === "vec" && base(b) === "vec" && (o === OP.ADD || o === OP.SUB)) return "vec"; if (base(a) === "vec" && real(b) && (o === OP.MUL || o === OP.DIV)) return "vec"; if (real(a) && base(b) === "vec" && o === OP.MUL) return "vec";
  const x = kindOf(a), y = kindOf(b); if (x === "num" && y === "num") return "any:num"; if (o === OP.ADD || o === OP.SUB) return x === "vec" || y === "vec" ? "any:vec" : "any"; return (x === "vec" && y !== "vec" && (o === OP.MUL || o === OP.DIV)) || (y === "vec" && x !== "vec" && o === OP.MUL) ? "any:vec" : "any";
}
/** Functions of LuaLib.cpp that always give back one value of this kind, and those that can do nothing else: no mistakes, no other calls. */
const SURE = { vec_make: "vec", vec_length: "num", vec_unit: "vec", vec_dot: "num", vec_cross: "vec", vec_distance: "num", vec_lerp: "vec", vec_angle: "num", vec_turn: "vec", math_abs: "num", math_floor: "num", math_ceil: "num", math_round: "num", math_sign: "whole", math_sqrt: "num", math_sin: "num", math_cos: "num", math_tan: "num", math_asin: "num", math_acos: "num", math_atan: "num", math_exp: "num", math_log: "num", math_rad: "num", math_deg: "num", math_fmod: "num", math_min: "num", math_max: "num", math_random: "num", clamp: "num" }, CALM = (fn) => fn in SURE && !/^math_(min|max|random)$/.test(fn);
const GIVES = { num: "num", bool: "bool", vec: "vec" }, GAME = { n: "num", i: "whole", b: "bool", v: "vec" };
/** What a function of the game takes and gives, as far as it is sure. { signs, skip, own, kind, results, type } */
const facts = new Map();
function factsOf(key, about) {
  if (facts.has(key)) return facts.get(key); const x = key.startsWith("MR.") ? gameNative(key) : NATIVE(key), f = about(key), put = key.endsWith("="), made = !f.own; let results = -1, type = "any";
  if (made && x.game) { results = (x.game.result === "-" ? 0 : 1) + x.game.args.filter((a) => "VNIBXYZW".includes(a.code)).length; type = GAME[x.game.result] || "any"; } else if (made) { const r = put ? "" : (x.t || x.r || "").split(",")[0]; results = r ? 1 : 0; type = GIVES[r] || "any"; } else if (!put && f.own in SURE) { results = 1; type = SURE[f.own]; }
  const r = { signs: f.signs, spec: put ? [] : takes(x.a), skip: key[0] === ":" ? "vec" : key.startsWith("self.") ? "obj" : null, own: !!f.own && !CALM(f.own), fails: !!f.own && !CALM(f.own), kind: f.kind, results, type, put, calm: !!f.own && CALM(f.own) }; facts.set(key, r); return r;
}

// ---- What each instruction leaves behind
/** What becomes text as it is when it is joined. */
const PLAIN = new Set(["num", "whole", "str", "bool", "vec"]);
class Unfit extends Error {}
function read(p) { const list = new Map(); for (let i = 0; i < p.code.length;) { const w = p.code[i] >>> 0, op = w & 255, wide = WIDE.has(op); list.set(i, { at: i, op, A: w >> 8 | 0, W: wide ? p.code[i + 1] | 0 : 0, next: i + (wide ? 2 : 1) }); i += wide ? 2 : 1; } return list; }
/** kinds: of the values there are before the instruction; many: how many are on top is known only then. → [[where it goes on, { kinds, many }]] */
function follow(i, { kinds, many }, program, about, hints = NOTHING) {
  const k = kinds.slice(), { op, A, W, next } = i, on = (to, l = k, m = false) => [to, { kinds: l, many: m }], call = (type) => { const at = A & 0xfff, want = (A >>> 12 & 0xfff) - 1; k.length = Math.min(k.length, at); while (k.length < at) k.push("any"); for (let n = 0; n < want; n++) k.push(n ? "any" : type || "any"); return [on(next, k, want < 0)]; };
  if (many && ![OP.CALL, OP.NCALL, OP.TAIL, OP.RET, OP.KEEPL, OP.CLOSE].includes(op)) throw new Unfit("values nobody counted");
  switch (op) {
    case OP.NIL: for (let n = 0; n < A; n++) k.push("nil"); break; case OP.TRUE: case OP.FALSE: k.push("bool"); break; case OP.K: { const c = program.consts[A]; k.push(typeof c === "number" ? c : typeof c === "string" ? "str" : "vec"); break; } case OP.INT: k.push(A); break;
    case OP.POP: k.length -= A; break; case OP.TOP: while (k.length < A) k.push("any"); k.length = A; break; case OP.LGET: k.push(k[A]); break; case OP.LSET: { const v = k.pop(); k[A] = v; break; } case OP.CNEW: k[A] = "cell"; break; case OP.CGET: case OP.UGET: case OP.UCGET: case OP.EGET: k.push(hints.from(op, A)); break; case OP.SELF: k.push("any"); break; case OP.CSET: case OP.UCSET: case OP.ESET: k.pop(); break;
    case OP.LIB: case OP.TABLE: k.push("tab"); break; case OP.CLOS: k.push(`func:${A}`); break; case OP.GETF: { const o = k.pop(); k.push(base(o) === "vec" && /^[xyz]$/.test(program.consts[A]) ? "num" : hints.from(op, program.consts[A])); break; } case OP.GETI: k.pop(); k.pop(); k.push("any"); break; case OP.SETF: k.length -= 2; break; case OP.SETI: k.length -= 3; break; case OP.KEEPF: case OP.KEEPA: k.pop(); break; case OP.KEEPI: k.length -= 2; break; case OP.KEEPL: k.length = A + 1; break;
    case OP.PUTC: { k.pop(); const was = k.pop(), rest = k.slice(); k.push("vec"); return base(was) === "vec" ? [on(next)] : [on(next), on(next + W, rest)]; }
    case OP.ADD: case OP.SUB: case OP.MUL: case OP.DIV: case OP.MOD: case OP.IDIV: case OP.POW: { const b = k.pop(), a = k.pop(); k.push(outcome(op, a, b)); break; } case OP.BAND: case OP.BOR: case OP.BXOR: case OP.SHL: case OP.SHR: { const b = k.pop(), a = k.pop(); k.push(real(a) && real(b) ? "whole" : "any"); break; }
    case OP.UNM: { const a = k.pop(); k.push(typeof a === "number" ? -a : real(a) || a === "vec" ? a : "any"); break; } case OP.BNOT: { const a = k.pop(); k.push(real(a) ? "whole" : "any"); break; } case OP.NOT: k.pop(); k.push("bool"); break; case OP.LEN: { const a = k.pop(); k.push(a === "str" ? "whole" : "any"); break; } case OP.CAT: { const sure = k.slice(A).every((t) => PLAIN.has(base(t))); k.length = A; k.push(sure ? "str" : "any"); break; }
    case OP.EQ: case OP.NE: case OP.LT: case OP.LE: case OP.GT: case OP.GE: k.length -= 2; k.push("bool"); break; case OP.JMP: return [on(next + A)]; case OP.JF: case OP.JT: k.pop(); return [on(next), on(next + A)]; case OP.JFK: case OP.JTK: { const all = k.slice(); k.pop(); return [on(next), on(next + A, all)]; }
    case OP.CALL: return call(hints.gives(k[A & 0xfff])); case OP.NCALL: return call(factsOf(program.natives[W], about).type); case OP.SELFM: { const o = k.pop(); k.push(hints.from(OP.GETF, program.consts[A]), o); break; } case OP.TAIL: k.length = Math.min(k.length, A & 0xfff); return [on(next, k, true)]; case OP.RET: return []; case OP.DOTS: for (let n = 0; n < A - 1; n++) k.push("any"); return [on(next, k, A < 1)];
    case OP.FPREP: { for (let n = 0; n < 3; n++) if (!real(k[A + n])) k[A + n] = "num"; return [on(next), on(next + W)]; } case OP.FLOOP: k[A] = outcome(OP.ADD, k[A], k[A + 2]); return [on(next), on(next + W)]; case OP.GCALL: { const at = (A & 0xfff) + 3, want = (A >>> 12 & 0xfff) - 1; k.length = Math.min(k.length, at); for (let n = 0; n < want; n++) k.push("any"); break; } case OP.GTEST: { const l = k.slice(); l[A + 2] = "any"; k.length = A + 3; return [on(next), on(next + W, l)]; } case OP.CLOSE: return [on(next, k, many)];
    default: throw new Unfit(OPS[op]);
  }
  return [on(next)];
}
const NOTHING = { from: () => "any", gives: () => "any" };
/** What a script puts in its names, and what its functions get and give back, as far as can be seen: only to choose what to try first. */
class Hints {
  constructor(program) { this.program = program; this.now = new Map(); this.next = new Map(); this.above = new Map(); program.protos.forEach((p, n) => { for (const i of read(p).values()) if (i.op === OP.CLOS && !this.above.has(i.A)) this.above.set(i.A, n); }); }
  /** The name of what a function takes from the one around it. */
  taken(n, u) { for (let turn = 0; turn < 50; turn++) { const up = this.above.get(n), at = this.program.protos[n].ups?.[u]; if (up === undefined || at === undefined || at === -1) return ""; if (at >= 0) return `${up}.${at}`; n = up; u = -2 - at; } return ""; }
  key(op, a) { return op === OP.EGET || op === OP.ESET ? `e${a}` : op === OP.UGET || op === OP.UCGET || op === OP.UCSET ? `c${this.taken(this.at, a)}` : op === OP.CGET || op === OP.CSET ? `c${this.at}.${a}` : `f${a}`; }
  from(op, a) { return maybe(this.now.get(this.key(op, a))); } gives(t) { const g = guess(t || "any"); return g.startsWith("func:") ? maybe(this.now.get(`r${g.slice(5)}`)) : "any"; } first(n, k) { return maybe(this.now.get(`a${n}.${k}`)); }
  note(key, t) { const g = guess(t); if (!g) return; const was = this.next.get(key); this.next.set(key, was === undefined || was === g ? g : was.split(":")[0] === g.split(":")[0] ? g.split(":")[0] : ""); }
  look() {
    for (let turn = 0; turn < 5; turn++) {
      this.next = new Map(); this.program.protos.forEach((p, n) => { this.at = n; const list = read(p); let seen; try { seen = study(p, list, this.program, this.about, this); } catch (e) { if (e instanceof Unfit) return; throw e; }
        for (const [at, { kinds: k, many }] of seen) { const i = list.get(at), top = k.at(-1); switch (i.op) {
          case OP.ESET: case OP.CSET: case OP.UCSET: this.note(this.key(i.op, i.A), top); break; case OP.CNEW: this.note(`c${n}.${i.A}`, k[i.A]); break; case OP.SETF: case OP.KEEPF: this.note(`f${this.program.consts[i.A]}`, top); break;
          case OP.CLOS: for (const u of this.program.protos[i.A].ups || []) if (u >= 0 && k[u] !== "cell") this.note(`c${n}.${u}`, k[u]); break; case OP.RET: if (!many && k.length > i.A) this.note(`r${n}`, k[i.A]); break;
          case OP.CALL: { const to = i.A & 0xfff, g = guess(k[to] || "any"); if (g.startsWith("func:")) for (let a = to + 1; a < k.length; a++) this.note(`a${g.slice(5)}.${a - to - 1}`, k[a]); break; }
        } } }); const same = this.next.size === this.now.size && [...this.next].every(([a, b]) => this.now.get(a) === b); this.now = this.next; if (same) return this;
    } return this;
  }
}
/** What is known before every instruction, whichever way it was reached. */
function study(p, list, program, about, hints = NOTHING) {
  const which = program.protos.indexOf(p), seen = new Map([[0, { kinds: Array.from({ length: p.params }, (_, k) => (hints.first ? hints.first(which, k) : "any")), many: false }]]), todo = [0];
  while (todo.length) { const at = todo.pop(), i = list.get(at); if (!i) throw new Unfit("it goes on after its end"); for (const [to, s] of follow(i, seen.get(at), program, about, hints)) {
    const was = seen.get(to); if (!was) { seen.set(to, s); todo.push(to); continue; } if (was.kinds.length !== s.kinds.length || was.many !== s.many) throw new Unfit(`${to} is reached with ${was.kinds.length} and ${s.kinds.length} values`); const kinds = was.kinds.map((k, n) => join(k, s.kinds[n])); if (kinds.some((k, n) => !Object.is(k, was.kinds[n]))) { seen.set(to, { kinds, many: s.many }); todo.push(to); }
  } }
  return seen;
}

// ---- Writing instructions
const form = (o, d, a, v) => ((o << 26) | (d << 21) | (a << 16) | (v & 0xffff)) >>> 0, wide = (d, a, b, x, dot = 0) => ((31 << 26) | (d << 21) | (a << 16) | (b << 11) | (x << 1) | dot) >>> 0, decimal = (o, d, a, b, c, x) => ((o << 26) | (d << 21) | (a << 16) | (b << 11) | (c << 6) | (x << 1)) >>> 0;
const I = {
  li: (d, v) => form(14, d, 0, v), lis: (d, v) => form(15, d, 0, v), addi: (d, a, v) => form(14, d, a, v), ori: (d, a, v) => form(24, a, d, v), addicDot: (d, a, v) => form(13, d, a, v), cmpwi: (a, v, cr = 0) => form(11, cr << 2, a, v), cmplwi: (a, v, cr = 0) => form(10, cr << 2, a, v), xori: (d, a, v) => form(26, a, d, v),
  lwz: (d, o, a) => form(32, d, a, o), stw: (d, o, a) => form(36, d, a, o), lfs: (d, o, a) => form(48, d, a, o), lfd: (d, o, a) => form(50, d, a, o), stfs: (d, o, a) => form(52, d, a, o), stfd: (d, o, a) => form(54, d, a, o), pairIn: (d, o, a) => ((56 << 26) | (d << 21) | (a << 16) | (o & 0xfff)) >>> 0, pairOut: (d, o, a) => ((60 << 26) | (d << 21) | (a << 16) | (o & 0xfff)) >>> 0,
  mr: (d, a) => wide(a, d, a, 444), add: (d, a, b) => wide(d, a, b, 266), cmpw: (a, b, cr = 0) => wide(cr << 2, a, b, 0), mfcr: (d) => wide(d, 0, 0, 19), rlwinm: (d, a, s, m, e) => ((21 << 26) | (a << 21) | (d << 16) | (s << 11) | (m << 6) | (e << 1)) >>> 0, cror: (d, a, b) => ((19 << 26) | (d << 21) | (a << 16) | (b << 11) | (449 << 1)) >>> 0, crand: (d, a, b) => ((19 << 26) | (d << 21) | (a << 16) | (b << 11) | (257 << 1)) >>> 0,
  fmr: (d, b) => decimal(63, d, 0, b, 0, 72), fneg: (d, b) => decimal(63, d, 0, b, 0, 40), fabs: (d, b) => decimal(63, d, 0, b, 0, 264) , frsp: (d, b) => decimal(63, d, 0, b, 0, 12), fadd: (d, a, b) => decimal(63, d, a, b, 0, 21), fsub: (d, a, b) => decimal(63, d, a, b, 0, 20), fmul: (d, a, c) => decimal(63, d, a, 0, c, 25), fdiv: (d, a, b) => decimal(63, d, a, b, 0, 18), fsel: (d, a, c, b) => decimal(63, d, a, b, c, 23), fnmsub: (d, a, c, b) => decimal(63, d, a, b, c, 30), fmadd: (d, a, c, b) => decimal(63, d, a, b, c, 29), fcmpu: (a, b, cr = 0) => decimal(63, cr << 2, a, b, 0, 0),
  fadds: (d, a, b) => decimal(59, d, a, b, 0, 21), fsubs: (d, a, b) => decimal(59, d, a, b, 0, 20), fmuls: (d, a, c) => decimal(59, d, a, 0, c, 25), fdivs: (d, a, b) => decimal(59, d, a, b, 0, 18), padd: (d, a, b) => decimal(4, d, a, b, 0, 21), psub: (d, a, b) => decimal(4, d, a, b, 0, 20), pdiv: (d, a, b) => decimal(4, d, a, b, 0, 18), pscale: (d, a, c) => decimal(4, d, a, 0, c, 12), pneg: (d, b) => decimal(4, d, 0, b, 0, 40), merge: (d, a, b, how) => decimal(4, d, a, b, 0, 528 + how * 32),
};
/** Bits of the first field of the conditions. */
const LT = 0, GT = 1, EQ = 2;
const mixed = (text) => { let h = 0x811c9dc5 ^ new TextEncoder().encode(text).length; for (const c of text) h = Math.imul(h ^ (c.charCodeAt(0) & 255), 0x01000193); h = Math.imul(h, 0x9e3779b1); return (h ^ (h >>> 15)) >>> 0; };
const twoPower = (n) => { if (!Number.isFinite(n) || n === 0) return false; const m = Math.abs(n), l = Math.log2(m); return Number.isInteger(l) && 2 ** l === m && Math.abs(l) < 1000; };

/** One function of a script. */
class Writer {
  words = []; links = []; jumps = []; stubs = []; labels = []; fresh = 0; locked = new Set(); starts = new Map(); slots = []; region = null; many = false; dead = true;
  constructor(p, program, tools) { this.p = p; this.program = program; this.tools = tools; this.list = read(p); this.seen = study(p, this.list, program, tools.about, tools.hints.of(p)); this.loops = this.regions(); }
  put(...w) { for (const x of w) this.words.push(x >>> 0); }
  label() { return this.labels.push(-1) - 1; } here(l) { this.labels[l] = this.words.length; }
  jump(l) { this.jumps.push([this.words.length, l]); this.put(0x48000000); } when(bit, yes, l) { this.jumps.push([this.words.length, l]); this.put((16 << 26) | ((yes ? 12 : 4) << 21) | (bit << 16)); }
  call(place) { this.links.push([this.words.length * 4, "shared", place]); this.put(0x48000001); } go(place) { this.links.push([this.words.length * 4, "shared", place]); this.put(0x48000000); }
  far(what, name) { this.links.push([this.words.length * 4, what, name]); this.put(0x48000001); }
  /** A number that does not fit in an instruction. */
  number(r, v) { v |= 0; if (v >= -0x8000 && v < 0x8000) this.put(I.li(r, v)); else { this.put(I.lis(r, v >>> 16)); if (v & 0xffff) this.put(I.ori(r, r, v & 0xffff)); } }

  // ---- Loops: numbers that are there all the time stay in a register
  regions() {
    const loops = []; for (const i of this.list.values()) { if (!this.seen.has(i.at)) continue; const to = i.op === OP.JMP || i.op === OP.JT || i.op === OP.JF ? i.next + i.A : i.op === OP.FLOOP || i.op === OP.GTEST ? i.next + i.W : -1; if (to >= 0 && to <= i.at) loops.push({ from: to, to: i.next }); }
    const inner = loops.filter((l) => !loops.some((o) => o !== l && o.from >= l.from && o.to <= l.to && (o.from !== l.from || o.to !== l.to))).filter((l, n, all) => all.findIndex((o) => o.from === l.from && o.to === l.to) === n).filter((l, _n, all) => !all.some((o) => o !== l && o.from < l.to && l.from < o.to && o.to - o.from > l.to - l.from)); // one inside the other: the inner one
    for (const l of inner) {
      const inside = [...this.list.values()].filter((i) => i.at >= l.from && i.at < l.to && this.seen.has(i.at)), depth = Math.min(...inside.map((i) => this.seen.get(i.at).kinds.length)), uses = new Map(), numbers = new Map(), more = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
      for (const i of inside) { if (i.op === OP.LGET || i.op === OP.LSET) more(uses, i.A); else if (i.op === OP.FLOOP) { more(uses, i.A, 3); more(uses, i.A + 1, 2); const s = this.seen.get(i.at).kinds[i.A + 2]; if (typeof s === "number") more(numbers, s, 2); else more(uses, i.A + 2, 2); } else if (i.op === OP.INT) more(numbers, i.A); else if (i.op === OP.K && typeof this.program.consts[i.A] === "number") more(numbers, this.program.consts[i.A]); }
      l.pins = new Map(); l.numbers = new Map(); const free = [...PINS]; for (const [n] of [...uses].filter(([n]) => n < depth && inside.every((i) => real(this.seen.get(i.at).kinds[n]))).sort((a, b) => b[1] - a[1]).slice(0, 10)) l.pins.set(n, free.shift()); for (const [n] of [...numbers].filter(([n]) => !Object.is(n, -0)).sort((a, b) => b[1] - a[1]).slice(0, 4)) l.numbers.set(n, free.shift());
    }
    return inner.filter((l) => l.pins.size || l.numbers.size);
  }
  regionOf(at) { return this.loops.find((l) => at >= l.from && at < l.to) || null; }
  load(l, depth) { for (const [n, r] of l.pins) if (n < depth) this.put(I.lfd(r, n * 16, S)); for (const [v, r] of l.numbers) this.constant(r, v); }
  constant(r, v) { if (v === 1) { this.put(I.fmr(r, ONE)); return; } const at = this.tools.konst(v) * 16; if (at < 0x8000) this.put(I.lfd(r, at, K)); else { this.put(I.lis(10, (at + 0x8000) >> 16), I.add(10, 10, K), I.lfd(r, at & 0xffff, 10)); } }

  // ---- Registers
  used(real) { const u = new Set(this.locked); for (const s of this.slots) { const v = s.v; if (!v) continue; if (real) { if (v.k === "f") u.add(v.r); else if (v.k === "a" || v.k === "v") { u.add(v.p); u.add(v.q); } } else if (v.k === "m" || v.k === "r" || v.k === "p") u.add(`r${v.k === "m" ? v.b : v.r}`); } return u; }
  real() { for (let turn = 0; ; turn++) { const u = this.used(true), r = REALS.find((x) => !u.has(x)); if (r) { this.locked.add(r); return r; } if (turn || this.saving) throw new Unfit("too many numbers at once"); this.save(); this.forget((v) => v.k !== "m"); } }
  whole() { for (let turn = 0; ; turn++) { const u = this.used(false), r = POOL.find((x) => !u.has(`r${x}`)); if (r) { this.locked.add(`r${r}`); return r; } if (turn) throw new Unfit("too many values at once"); this.save(); this.forget((v) => (v.k === "m" && POOL.includes(v.b)) || v.k === "r" || v.k === "p"); } }
  /** After their value is in its place, what registers had does not matter. */
  forget(which) { for (const s of this.slots) if (s.v && s.mem && which(s.v) && !(s.v.k === "f" && s.v.r > 13)) s.v = null; }

  // ---- Places of values
  push(kind, v, mem = false) { this.slots.push({ t: kind, v, mem, tag: null, ...(mem ? { tag: real(kind) ? 2 : null } : {}) }); const s = this.slots.at(-1), old = this.tags[this.slots.length - 1]; if (!mem && old !== undefined) s.tag = old; }
  pop() { const s = this.slots.pop(); this.tags[this.slots.length] = s.tag; return s; }
  /** Where a value is in memory, or null when it is in registers only. */
  place(n) { const s = this.slots[n]; return s.v?.k === "m" ? s.v : s.mem ? { k: "m", b: S, o: n * 16 } : null; }
  /** The value into registers, before the place it is in changes. */
  lift(n) { const s = this.slots[n], at = s.v; if (at?.k !== "m") return; if (real(s.t)) { const r = this.real(); if (s.v !== at) return; this.put(I.lfd(r, at.o, at.b)); s.v = { k: "f", r }; } else { const p = this.real(), q = this.real(); if (s.v !== at) return; this.put(I.lfd(p, at.o, at.b), I.lfd(q, at.o + 8, at.b)); s.v = { k: "a", p, q }; } }
  liftAll(which) { for (let n = 0; n < this.slots.length; n++) if (this.slots[n].v?.k === "m" && which(this.slots[n].v)) this.lift(n); }
  /** Writes a value somewhere. tag: the kind that is written there already. */
  write(s, b, o, tag = null) {
    const v = s.v, mark = (t) => { if (tag !== t) { if (t !== TAG.num) this.put(I.li(0, t)); this.put(I.stw(t === TAG.num ? TWO : 0, o + 12, b)); } return t; };
    switch (v.k) {
      case "f": this.put(I.stfd(v.r, o, b)); return mark(2); case "c": this.constant(0, v.n); this.put(I.stfd(0, o, b)); return mark(2);
      case "m": if (real(s.t)) { this.put(I.lfd(0, v.o, v.b), I.stfd(0, o, b)); return mark(2); } this.put(I.lfd(0, v.o, v.b), I.lfd(13, v.o + 8, v.b), I.stfd(0, o, b), I.stfd(13, o + 8, b)); return null; case "a": this.put(I.stfd(v.p, o, b), I.stfd(v.q, o + 8, b)); return null;
      case "v": if (o < 2048) this.put(I.pairOut(v.p, o, b)); else this.put(I.addi(11, b, o), I.pairOut(v.p, 0, 11)); this.put(I.stfs(v.q, o + 8, b)); return mark(4); case "n": return mark(0); case "b": this.put(I.li(0, v.v ? 1 : 0), I.stw(0, o, b)); if (!v.v) this.put(I.li(0, 1)); this.put(I.stw(0, o + 12, b)); return 1; case "r": this.put(I.stw(v.r, o, b)); return mark(1); case "p": this.put(I.stw(v.r, o, b)); return mark(6);
    }
    throw new Error(v.k);
  }
  /** Every value from "from" on goes to its place. */
  save(from = 0) { const was = this.saving; this.saving = true; this.saveAll(from); this.saving = was; }
  saveAll(from) {
    for (;;) {
      const left = []; for (let n = from; n < this.slots.length; n++) if (!this.slots[n].mem) left.push(n); if (!left.length) return;
      const free = left.filter((n) => !this.slots.some((s, k) => k !== n && s.v?.k === "m" && s.v.b === S && s.v.o === n * 16)); if (!free.length) { const other = this.slots.findIndex((s, k) => k !== left[0] && s.v?.k === "m" && s.v.b === S && s.v.o === left[0] * 16); this.lift(other); continue; }
      for (const n of free) { const s = this.slots[n]; if (s.v.k === "m" && s.v.b === S && s.v.o === n * 16) { s.v = null; s.mem = true; continue; } s.tag = this.write(s, S, n * 16, s.tag); s.mem = true; if (s.v.k === "m" || s.v.k === "a") s.v = null; }
    }
  }
  /** What the slow way has to write first, without changing what is known here. */
  slow(at) {
    const copy = this.slots.map((s) => ({ ...s })), key = `${at} ${copy.map((s, n) => (s.mem ? "" : `${n}${JSON.stringify(s.v)}${s.tag}`)).join()} ${this.tags.join()}`; let l = this.slowly.get(key); if (l === undefined) { l = this.label(); this.slowly.set(key, l); const locked = new Set([...this.locked, ...[...this.used(true)], ...this.used(false)]), tags = [...this.tags];
      this.stubs.push(() => { this.here(l); const keep = [this.slots, this.locked, this.tags]; this.slots = copy; this.locked = locked; this.tags = tags; const depth = copy.length; this.save(); this.stepAt(at, depth); [this.slots, this.locked, this.tags] = keep; }); } return l;
  }
  stepAt(at, depth) { this.number(3, at); this.number(4, depth); this.go("stepAt"); }
  /** This instruction is left to the machine. */
  step(i) { if (this.many) { this.number(3, i.at); this.put(I.rlwinm(3, 3, 2, 0, 29), I.add(3, CODE, 3), I.stw(3, 16, FRAME)); this.go("stepOn"); } else { this.save(); this.stepAt(i.at, this.slots.length); } this.enterAt(i.next); this.dead = true; }
  enterAt(at) { if (!this.tools.begins.has(at)) { this.tools.begins.add(at); this.tools.again = true; } }

  /** The number in a slot, in a register. Another kind of value goes the slow way of the instruction "at". */
  num(n, at) {
    const s = this.slots[n], v = s.v; if (v?.k === "f") { this.locked.add(v.r); return v.r; }
    if (v?.k === "c") { const held = v.n === 1 ? ONE : this.region?.numbers.get(v.n); if (held !== undefined) return held; const r = this.real(); this.constant(r, v.n); s.v = { k: "f", r }; return r; }
    if (v?.k === "a") { this.save(); return this.num(n, at); } const where = this.place(n); if (!where) return -1;
    if (!real(s.t)) { if (base(s.t) !== "any") return -1; this.put(I.lwz(0, where.o + 12, where.b), I.cmpw(0, TWO)); this.when(EQ, false, this.slow(at)); } const r = this.real(); if (s.v !== v) return this.num(n, at); this.put(I.lfd(r, where.o, where.b)); s.v = { k: "f", r }; if (!real(s.t)) { s.t = "num"; if (s.mem) s.tag = 2; } return r;
  }
  /** A vec in two registers, the second one for z. */
  pair(n) { const s = this.slots[n]; if (s.v?.k === "v") { this.locked.add(s.v.p); this.locked.add(s.v.q); return s.v; } if (s.v?.k === "a") this.save(); const p = this.real(), q = this.real(), at = this.place(n); this.pairAt(p, at); this.put(I.lfs(q, at.o + 8, at.b)); s.v = { k: "v", p, q }; return s.v; }
  pairAt(p, at) { if (at.o < 2048) this.put(I.pairIn(p, at.o, at.b)); else this.put(I.addi(11, at.b, at.o), I.pairIn(p, 0, 11)); }
  /** Sure that a value is of a kind, or on the slow way. */
  must(n, tag, at) { const s = this.slots[n]; if (TAG[base(s.t)] === tag) return true; if (base(s.t) !== "any") return false; if (!this.place(n)) this.save(); const p = this.place(n); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, tag)); this.when(EQ, false, this.slow(at)); return true; }
  /** Before a helper is called at the side: a value that is still in the place of another one, or above the stack, goes to registers, because that place can be written there. */
  still() { this.slots.forEach((s, n) => { if (s.v?.k === "m" && !s.mem && POOL.includes(s.v.b)) s.tag = null; /* after the helper it is read from its own place */ const k = s.v?.k === "m" && s.v.b === S ? s.v.o >> 4 : n; if (k !== n && !this.slots[k]?.mem) this.lift(n); }); }
  /** Nothing else is read from the place of a value any more, and nothing is known about what is written there. */
  alone(n) { this.still(); const o = n * 16; this.slots.forEach((s, k) => { if (k !== n && s.v?.k === "m" && s.v.b === S && s.v.o === o) this.lift(k); }); if (!this.slots[n].mem) this.slots[n].tag = null; }
  /** At "odd" a helper in LuaVm.cpp does what a few instructions cannot, and all goes on at "done" as if they had: with the same things in the registers, and the same kinds written in the stack.
   *  args: writes what the helper takes. after(bad): takes what came out. gone: how many values on top are not needed after it. */
  aside(i, odd, done, name, args, after, gone) {
    const was = this.slots.map((s) => ({ ...s, v: s.v ? { ...s.v } : null })), tags = [...this.tags], locked = new Set([...this.locked, ...this.used(true), ...this.used(false)]), depth = was.length;
    this.stubs.push(() => {
      const keep = [this.slots, this.locked, this.tags]; this.slots = was.map((s) => ({ ...s, v: s.v ? { ...s.v } : null })); this.locked = locked; this.tags = [...tags]; this.here(odd); this.save(); this.setPlace(i.next); this.setTop(depth + 1); args(); this.far("machine", name); this.put(I.cmpwi(3, 0)); const bad = this.label(), again = this.label(); this.when(EQ, false, bad); this.call("again"); after(again);
      was.forEach((s, n) => { const o = n * 16, v = s.v; if (!v || n >= depth - gone) return; if (v.k === "f") { if (v.r < 14) this.put(I.lfd(v.r, o, S)); } else if (v.k === "a") this.put(I.lfd(v.p, o, S), I.lfd(v.q, o + 8, S)); else if (v.k === "v") { this.pairAt(v.p, { o, b: S }); this.put(I.lfs(v.q, o + 8, S)); } else if (v.k === "r" || v.k === "p") this.put(I.lwz(v.r, o, S)); else if (v.k === "m" && POOL.includes(v.b)) this.put(I.addi(v.b, S, o - v.o)); });
      was.forEach((s, n) => { if (!s.mem && s.tag !== null && s.tag !== TAG[base(s.t)]) this.put(I.li(0, s.tag), I.stw(0, n * 16 + 12, S)); });
      if (tags[depth] !== undefined && tags[depth] !== null) this.put(I.li(0, tags[depth]), I.stw(0, depth * 16 + 12, S)); this.jump(done);
      this.here(bad); this.when(LT, true, this.failed()); this.here(again); this.stepAt(i.at, depth); [this.slots, this.locked, this.tags] = keep;
    });
  }
  /** The pointer a value is, in a register. */
  pointer(n, r) { if (!this.place(n)) this.save(); const p = this.place(n); this.put(I.lwz(r, p.o, p.b)); }

  /** Before going on in the same loop: its registers have the values of their places. */
  settle(l, depth) {
    if (!l) return; const moves = []; for (const [n, r] of l.pins) { if (n >= depth) continue; const s = this.slots[n], v = s.v; if (v?.k === "f" && v.r === r) continue; moves.push([r, v?.k === "f" ? v.r : -1, n]); }
    const swap = moves.filter((m) => m[1] >= 0), rest = moves.filter((m) => m[1] < 0), over = new Set(moves.map((m) => m[0])), mine = new Set(moves.map((m) => m[2])); this.slots.forEach((s, n) => { if (s.v?.k === "f" && over.has(s.v.r) && !mine.has(n)) s.v = null; });
    while (swap.length) { let k = swap.findIndex((m) => !swap.some((o) => o !== m && o[1] === m[0])); if (k < 0) { this.put(I.fmr(0, swap[0][0])); for (const m of swap) if (m[1] === swap[0][0]) m[1] = 0; k = 0; if (swap.some((o) => o !== swap[0] && o[1] === swap[0][0])) throw new Unfit("numbers that change places"); } const [r, from, n] = swap.splice(k, 1)[0]; this.put(I.fmr(r, from)); this.slots[n].v = { k: "f", r }; }
    for (const [r, , n] of rest) { const v = this.slots[n].v; if (v?.k === "c") this.constant(r, v.n); else this.put(I.lfd(r, n * 16, S)); this.slots[n].v = { k: "f", r }; }
  }
  /** Where a jump from here to there goes: outside of the loop, first through the place that loads its registers. */
  aim(to, from) { const l = this.regionOf(to); return l && l === this.regionOf(from) ? this.inside(to) : this.outside(to); }
  inside(to) { if (!this.inner.has(to)) this.inner.set(to, this.label()); return this.inner.get(to); }
  outside(to) { if (!this.regionOf(to)) return this.inside(to); if (!this.outer.has(to)) this.outer.set(to, this.label()); return this.outer.get(to); }
  /** Everything in its place for a jump from "at" to "to". */
  ready(at, to) { this.save(); const l = this.regionOf(to); if (l && l === this.regionOf(at)) this.settle(l, this.slots.length); }

  // ---- The whole function
  run() {
    this.inner = new Map(); this.outer = new Map(); this.slowly = new Map(); this.tags = []; const heads = new Set([0, ...this.tools.begins]), every = this.tools.begins; for (const at of this.seen.keys()) { const i = this.list.get(at); if ((i.A === 0 && [OP.JMP, OP.JF, OP.JT, OP.JFK, OP.JTK].includes(i.op)) || (i.W === 0 && [OP.FPREP, OP.FLOOP, OP.GTEST, OP.PUTC].includes(i.op))) heads.add(i.next); } for (const [at] of this.seen) for (const [to] of follow(this.list.get(at), this.seen.get(at), this.program, this.tools.about, this.tools.hints)) if (to !== this.list.get(at).next) { heads.add(to); every.add(to); }
    this.heads = heads; this.put(0x60000000); let before = -1; this.skip = -1; // the first place cannot be 0
    for (const i of this.list.values()) {
      const s = this.seen.get(i.at); if (!s) continue; if (i.at === this.skip) { this.skip = -1; continue; } this.region = this.regionOf(i.at); this.locked.clear();
      if (heads.has(i.at) || this.dead) {
        if (!this.dead) { this.ready(before, i.at); if (this.region && this.region !== this.regionOf(before)) this.load(this.region, this.slots.length); }
        this.here(this.inside(i.at)); this.tags = []; this.slots = s.kinds.map((t, n) => { const pin = this.region?.pins.get(n); return { t, mem: true, v: pin !== undefined ? { k: "f", r: pin } : null, tag: real(t) ? 2 : null }; }); this.dead = false;
      }
      this.locked.clear(); this.many = s.many; if (!s.many && this.slots.length !== s.kinds.length) throw new Error(`${this.p.name} ${i.at} ${OPS[i.op]}: ${this.slots.length} values, not ${s.kinds.length}`); this.write1(i); before = i.at; const after = this.dead || this.skip >= 0 ? null : this.seen.get(i.next); if (after && after.kinds.length === this.slots.length) this.slots.forEach((s, n) => { if (s.t === "any" && base(after.kinds[n]) === "any") s.t = after.kinds[n]; });
    }
    if (this.tools.again) return null; // with the new places to begin at
    const begins = [0, ...this.tools.begins].filter((at) => this.seen.has(at)); for (const at of begins) this.outside(at); for (const [to, l] of this.outer) { this.here(l); this.load(this.regionOf(to), this.seen.get(to).kinds.length); this.jump(this.inside(to)); }
    for (let s; (s = this.stubs.shift()); ) s(); for (const at of begins) this.starts.set(at, this.labels[this.outside(at)]);
    for (const [at, l] of this.jumps) { const by = (this.labels[l] - at) * 4; if (this.labels[l] < 0) throw new Error(`${this.p.name}: a jump leads nowhere`); if (this.words[at] >>> 26 === 18) this.words[at] |= by & 0x3fffffc; else { if (by < -0x8000 || by >= 0x8000) throw new Unfit("too long"); this.words[at] |= by & 0xfffc; } this.words[at] >>>= 0; }
    if (this.words.length > 0xfff0) throw new Unfit("too long"); return { words: this.words, links: this.links, starts: this.starts };
  }
  clobber() { for (const s of this.slots) if (s.v && !(s.v.k === "f" && s.v.r > 13) && !"cnb".includes(s.v.k)) s.v = null; this.tags = []; }
  setPlace(at) { if (at * 4 < 0x8000) this.put(I.addi(0, CODE, at * 4)); else { this.number(0, at * 4); this.put(I.add(0, 0, CODE)); } this.put(I.stw(0, 16, FRAME)); } setTop(n) { this.put(I.addi(0, BASE, n), I.stw(0, 16, THREAD)); }
  konstAt(r, n) { const at = n * 16; if (at < 0x8000) this.put(I.addi(r, K, at)); else { this.number(r, at); this.put(I.add(r, r, K)); } }
  /** r12 the text, r0 its number, for "find" */
  textAt(n) { const at = n * 16; if (at < 0x8000) this.put(I.lwz(12, at, K)); else { this.konstAt(12, n); this.put(I.lwz(12, 0, 12)); } this.number(0, mixed(this.program.consts[n])); }

  // ---- Questions: a bit of the conditions, or what is already known
  /** After a comparison: a jump right after it uses it, or it becomes a value. drop: how many values it took. */
  answer(i, bit, yes, drop) {
    for (let n = 0; n < drop; n++) this.pop(); const j = this.list.get(i.next);
    if (j && (j.op === OP.JF || j.op === OP.JT) && !this.heads.has(j.at)) { this.skip = j.at; const to = j.next + j.A; if (to <= j.at) { this.push("bool", this.fromBit(bit, yes)); this.skip = -1; return; } this.ready(j.at, to); this.when(bit, j.op === OP.JT ? yes : !yes, this.aim(to, j.at)); return; }
    this.push("bool", this.fromBit(bit, yes));
  }
  fromBit(bit, yes) { const r = this.whole(); this.put(I.mfcr(r), I.rlwinm(r, r, bit + 1, 31, 31)); if (!yes) this.put(I.xori(r, r, 1)); return { k: "r", r }; }
  known(i, v, drop) { for (let n = 0; n < drop; n++) this.pop(); this.push("bool", { k: "b", v }); }
  /** Whether a value counts as true, when it is certain. */
  certain(s) { const t = base(s.t); return s.v?.k === "b" ? s.v.v : t === "nil" ? false : t === "bool" || t === "any" ? null : true; }
  /** Jumps when the value on top is as said. keep: it stays there for who jumps. */
  decide(i, when, keep) {
    const to = i.next + i.A, n = this.slots.length - 1, s = this.slots[n], sure = this.certain(s), back = to <= i.at; if (back) this.turn(i.at);
    if (sure !== null) { if (sure === when) { if (!keep) this.pop(); this.ready(i.at, to); this.jump(this.aim(to, i.at)); this.dead = true; } else this.pop(); return; }
    if (base(s.t) === "bool") { let r = 3; if (s.v?.k === "r") { r = s.v.r; this.locked.add(`r${r}`); } else this.pointer(n, 3); if (!keep) this.pop(); this.ready(i.at, to); this.put(I.cmpwi(r, 0)); this.when(EQ, !when, this.aim(to, i.at)); }
    else { if (!this.place(n)) this.save(); const p = this.place(n); this.put(I.lwz(3, p.o + 12, p.b), I.lwz(4, p.o, p.b)); if (!keep) this.pop(); this.ready(i.at, to); const over = this.label(), goal = this.aim(to, i.at); this.put(I.cmplwi(3, 1)); if (when) { this.when(GT, true, goal); this.when(LT, true, over); } else { this.when(GT, true, over); this.when(LT, true, goal); } this.put(I.cmpwi(4, 0)); this.when(EQ, !when, goal); this.here(over); }
    if (keep) this.pop();
  }
  /** One more turn of a loop: a script that never ends is stopped. */
  turn(at) { this.put(I.addicDot(LEFT, LEFT, -1)); this.when(LT, true, this.slow(at)); }
  /** Where a new number goes: when the next thing is keeping it in a register of the loop, there. */
  goal(i, taken) { const j = this.list.get(i.next); if (j?.op === OP.LSET && !this.heads.has(j.at) && this.regionOf(j.at) === this.region) { const r = this.region?.pins.get(j.A); if (r !== undefined && !this.slots.some((s, n) => s.v?.k === "f" && s.v.r === r && n !== j.A && n < this.slots.length - taken)) return r; } return this.real(); }

  equal(i, yes) {
    const n = this.slots.length - 1, a = this.slots[n - 1], b = this.slots[n], ta = base(a.t), tb = base(b.t), fixed = (s) => s.v?.k === "c" || s.v?.k === "b" || s.v?.k === "n" || s.v?.text !== undefined, what = (s) => (s.v.k === "c" ? s.v.n : s.v.k === "b" ? s.v.v : s.v.k === "n" ? null : s.v.text);
    if (fixed(a) && fixed(b)) return this.known(i, (what(a) === what(b)) === yes, 2); if (ta !== "any" && tb !== "any" && TAG[ta] !== TAG[tb]) return this.known(i, !yes, 2);
    if (real(ta) || real(tb)) { const x = this.num(n - 1, i.at), y = this.num(n, i.at); this.put(I.fcmpu(x, y)); return this.answer(i, EQ, yes, 2); }
    if (!this.place(n - 1) && !fixed(a)) this.save(); if (!this.place(n) && !fixed(b)) this.save(); const one = fixed(b) || ta === "any" ? n - 1 : n, other = one === n ? n - 1 : n, s = this.slots[one], o = this.slots[other], p = this.place(one), t = TAG[base(o.t)];
    if (base(o.t) === "nil") { if (base(s.t) !== "any") return this.known(i, !yes, 2); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 0)); return this.answer(i, EQ, yes, 2); }
    if (o.v?.k === "b") { this.put(I.lwz(3, p.o, p.b), I.lwz(0, p.o + 12, p.b), I.cmpwi(3, o.v.v ? 1 : 0, 1), I.cmpwi(0, 1), I.crand(2, 2, 6)); return this.answer(i, EQ, yes, 2); }
    if (p && this.place(other) && (t === TAG.str || t === TAG.bool || t === TAG.func)) { const q = this.place(other); this.put(I.lwz(3, p.o, p.b), I.lwz(4, q.o, q.b)); if (base(s.t) === "any") this.put(I.lwz(0, p.o + 12, p.b), I.cmpw(3, 4, 1), I.cmpwi(0, t), I.crand(2, 2, 6)); else this.put(I.cmpw(3, 4)); return this.answer(i, EQ, yes, 2); }
    this.save(); this.put(I.addi(3, S, (n - 1) * 16), I.addi(4, S, n * 16)); this.call("same"); this.when(4 + EQ, true, this.slow(i.at)); return this.answer(i, EQ, yes, 2);
  }
  arith(i) {
    const n = this.slots.length - 1, a = this.slots[n - 1], b = this.slots[n], ta = base(a.t), tb = base(b.t), o = i.op, at = i.at, give = (t, v) => { this.pop(); this.pop(); this.push(t, v); };
    if (typeof a.t === "number" && typeof b.t === "number" && a.v?.k === "c" && b.v?.k === "c" && o <= OP.DIV && o >= OP.ADD) { const v = o === OP.ADD ? a.t + b.t : o === OP.SUB ? a.t - b.t : o === OP.MUL ? a.t * b.t : a.t / b.t; if (Number.isFinite(v)) { give(v, { k: "c", n: v }); return; } }
    const vec = (t) => t.t === "vec" || (kindOf(t.t) === "vec" && base(t.t) === "any"), va = vec(a), vb = vec(b); if (va || vb) {
      if ((o === OP.ADD || o === OP.SUB) && (ta === "vec" || ta === "any") && (tb === "vec" || tb === "any")) { this.must(n - 1, 4, at); this.must(n, 4, at); const x = { ...this.pair(n - 1) }, y = { ...this.pair(n) }, p = this.real(), q = this.real(); this.put((o === OP.ADD ? I.padd : I.psub)(p, x.p, y.p), (o === OP.ADD ? I.fadds : I.fsubs)(q, x.q, y.q)); give("vec", { k: "v", p, q }); return; }
      const v = va ? n - 1 : n, k = va ? n : n - 1; if (!(o === OP.MUL || (o === OP.DIV && va)) || (va && vb) || (!real(this.slots[k].t) && base(this.slots[k].t) !== "any")) return this.step(i); this.must(v, 4, at);
      const by = this.slots[k].v, flat = o === OP.DIV && by?.k === "c" && twoPower(by.n), m = flat ? this.real() : this.num(k, at); if (flat) this.constant(m, 1 / by.n); const x = { ...this.pair(v) }, p = this.real(), q = this.real(); this.put(I.frsp(13, m)); if (o === OP.MUL || flat) this.put(I.pscale(p, x.p, 13), I.fmuls(q, x.q, 13)); else this.put(I.merge(0, 13, 13, 0), I.pdiv(p, x.p, 0), I.fdivs(q, x.q, 13)); give("vec", { k: "v", p, q }); return;
    }
    if ((!real(ta) && ta !== "any") || (!real(tb) && tb !== "any")) return this.step(i); const divisor = b.v?.k === "c" ? b.v.n : null;
    if (o === OP.DIV && divisor !== null && twoPower(divisor)) { const x = this.num(n - 1, at), m = this.real(); this.constant(m, 1 / divisor); const r = this.goal(i, 2); this.put(I.fmul(r, x, m)); give("num", { k: "f", r }); return; }
    if (o === OP.POW && divisor === 2) { const x = this.num(n - 1, at), r = this.goal(i, 2); this.put(I.fmul(r, x, x)); give("num", { k: "f", r }); return; }
    const x = this.num(n - 1, at), y = this.num(n, at), kind = outcome(o, this.slots[n - 1].t, this.slots[n].t);
    if (o === OP.ADD || o === OP.SUB || o === OP.MUL || o === OP.DIV) { const r = this.goal(i, 2); this.put((o === OP.ADD ? I.fadd : o === OP.SUB ? I.fsub : o === OP.MUL ? I.fmul : I.fdiv)(r, x, y)); give(kind, { k: "f", r }); return; }
    if (o === OP.IDIV || (o === OP.MOD && divisor !== null && Number.isInteger(divisor) && divisor !== 0 && Math.abs(divisor) < 2 ** 31)) {
      const slow = this.slow(at), q = this.real(); if (o === OP.MOD) { if (base(this.slots[n - 1].t) !== "whole") { this.put(I.fadd(0, x, MAGIC), I.fsub(0, 0, MAGIC), I.fcmpu(0, x)); this.when(EQ, false, slow); } this.put(I.fabs(0, x), I.fcmpu(0, HALFWAY)); this.when(LT, false, slow); if (twoPower(divisor)) { this.constant(q, 1 / divisor); this.put(I.fmul(q, x, q)); } else this.put(I.fdiv(q, x, y)); } else this.put(I.fdiv(q, x, y));
      this.floor(q, q, slow); if (o === OP.IDIV) { give(kind === "whole" ? "whole" : "num", { k: "f", r: q }); return; } this.put(I.fnmsub(q, q, y, x), I.fsub(13, ONE, ONE), I.fmadd(q, x, 13, q)); give(real(this.slots[n - 1].t) ? "whole" : "num", { k: "f", r: q }); return;
    }
    this.save(); this.put(I.fmr(0, y), I.fmr(1, x), I.fmr(2, 0), I.li(3, o - OP.ADD)); this.far("machine", "quickMath"); this.pop(); this.pop(); this.clobber(); this.push(kind, { k: "f", r: 1 });
  }
  /** Rounds down. Numbers too big for it go the slow way. */
  floor(r, x, slow) { const t = this.real(); this.put(I.fabs(0, x), I.fcmpu(0, HALFWAY)); this.when(LT, false, slow); this.put(I.fadd(0, x, MAGIC), I.fnmsub(0, MAGIC, ONE, 0), I.fsub(13, ONE, ONE), I.fmadd(0, x, 13, 0), I.fsub(13, x, 0), I.fsub(t, 0, ONE), I.fsel(r, 13, 0, t)); this.locked.delete(t); }

  // ---- Calls
  results(first, want, kind) { this.slots.length = first; this.tags = []; for (let n = 0; n < want; n++) this.push(n ? "any" : kind, null, true); }
  /** A function of the game, called at once when its values are what it takes. from: its first value, count: how many. to: where what it gives back goes. */
  native(i, key, from, count, want, to = from) {
    const f = factsOf(key, this.tools.about), kind = f.type, generic = () => { this.number(3, i.next); if (this.many) this.put(I.li(4, -1)); else this.number(4, from + count); this.nativeAt(5, key); this.number(6, from); this.number(7, want); };
    if (f.kind !== "NORMAL") { if (!this.many) this.save(); generic(); this.go("nativeEnd"); this.enterAt(i.next); this.dead = true; return true; }
    const plain = () => { if (!this.many) this.save(); generic(); this.call("native"); this.clobber(); this.results(from, want, kind); return true; };
    if (this.many || this.tools.limited(key) || want > 1 && f.results < 0) return to === from ? plain() : false;
    const skip = f.skip ? 1 : 0, checks = [], more = []; if (skip && !count) return to === from ? plain() : false;
    if (f.skip === "vec") { const t = base(this.slots[from].t); if (t === "any") checks.push([from, 4]); else if (t !== "vec") return to === from ? plain() : false; } else if (f.skip && !(this.slots[from].v?.self && this.tools.object)) checks.push([from, "actor"]);
    for (let k = 0; k < f.signs.length; k++) {
      const n = from + skip + k, sign = f.signs[k].toLowerCase(), part = f.put ? null : f.spec[k]; let ok = true;
      if (n >= from + count || base(this.slots[n].t) === "nil") { if (f.signs[k] === sign) { ok = false; } else if (sign === "b") more.push([n, false]); else if (part?.def) { if (sign === "w") more.push([n, part.words.indexOf(part.def)]); else if (sign === "n" && Number.isFinite(+part.def)) more.push([n, +part.def]); else ok = false; } else if (n >= from + count) more.push([n, null]); if (!ok) return to === from ? plain() : false; continue; }
      const s = this.slots[n], t = base(s.t); if (sign === "w") { const w = s.v?.text === undefined ? -1 : part.words.indexOf(s.v.text); if (w < 0) return to === from ? plain() : false; more.push([n, w]); continue; } if (sign === "a") continue;
      const need = { n: ["num", "whole"], s: ["str"], b: ["bool"], v: ["vec"], t: ["tab"], f: ["func"], o: [], p: ["vec"], c: ["str", "num", "whole"], h: [] }[sign]; if (need?.includes(t)) continue; if (t !== "any" || !need || sign === "c" || sign === "h") return to === from ? plain() : false; checks.push([n, sign === "p" ? "place" : { n: 2, s: 3, b: 1, v: 4, t: 5, f: 6, o: 7 }[sign]]);
    }
    if (this.instant(i, key, from, count, want, to)) return true; this.save(); const odd = this.label(), done = this.label(); let strange = false;
    for (const [n, tag] of checks) { strange = true; this.put(I.lwz(0, n * 16 + 12, S)); if (tag === "actor") { this.put(I.cmpwi(0, 7)); this.when(EQ, false, odd); this.put(I.lwz(0, n * 16 + 8, S), I.cmpwi(0, 0)); this.when(EQ, false, odd); } else if (tag === "place") { const fine = this.label(); this.put(I.cmpwi(0, 4)); this.when(EQ, true, fine); this.put(I.cmpwi(0, 7)); this.when(EQ, false, odd); this.put(I.lwz(0, n * 16 + 8, S), I.cmpwi(0, 0)); this.when(EQ, false, odd); this.here(fine); } else { this.put(I.cmpwi(0, tag)); this.when(EQ, false, odd); } }
    for (const [n, v] of more) this.write(v === null ? { t: "nil", v: { k: "n" } } : typeof v === "boolean" ? { t: "bool", v: { k: "b", v } } : { t: v, v: { k: "c", n: v } }, S, n * 16);
    { if (f.own || !f.calm) this.setPlace(i.next); if (f.own) this.setTop(from + count + 16); this.put(I.mr(3, VM), I.addi(4, S, from * 16), I.li(5, count)); this.far("native", key); if (f.own) { this.put(I.cmpwi(3, 0)); const bad = this.failed(); this.when(LT, true, bad); if (want < 0) this.put(I.mr(12, 3)); else if (want === 1) this.put(I.mr(12, 3)); this.call("again"); }
      if (f.own && f.results < 0 && want === 1) { const fine = this.label(); this.put(I.cmpwi(12, 0)); this.when(GT, true, fine); this.put(I.li(0, 0), I.stw(0, from * 16 + 12, S)); this.here(fine); } else if (f.results < 0 && want < 0) this.put(I.add(12, 12, BASE), I.addi(12, 12, from), I.stw(12, 16, THREAD)); else if (f.results >= 0 && want < 0) this.setTop(from + f.results); else if (f.results >= 0) for (let k = f.results; k < want; k++) this.put(I.li(0, 0), I.stw(0, (from + k) * 16 + 12, S)); }
    this.here(done); this.clobber(); if (strange) this.stubs.push(() => { this.here(odd); this.many = false; const n = this.slots; generic(); this.call("native"); this.slots = n; this.jump(done); });
    if (to !== from) { if (want === 1) this.put(I.lfd(0, from * 16, S), I.lfd(13, from * 16 + 8, S), I.stfd(0, to * 16, S), I.stfd(13, to * 16 + 8, S)); } this.results(to, want, kind); return true;
  }
  /** Functions of the library that are a few instructions, without any call. */
  instant(i, key, from, count, want, to) {
    const now = { vec: 3, "math.floor": 1, "math.abs": 1, "math.max": 2, "math.min": 2 }[key]; if (now !== count || want !== 1 || to !== from) return false; for (let n = 0; n < count; n++) { const t = base(this.slots[from + n].t); if (!real(t) && t !== "any") return false; }
    const v = []; for (let n = 0; n < count; n++) v.push(this.num(from + n, i.at)); const slow = key === "math.floor" ? this.slow(i.at) : null; let r, out;
    if (key === "vec") { const p = this.real(), q = this.real(); this.put(I.frsp(p, v[0]), I.frsp(13, v[1]), I.merge(p, p, 13, 0), I.frsp(q, v[2])); out = ["vec", { k: "v", p, q }]; } else { r = this.real(); if (key === "math.floor") this.floor(r, v[0], slow); else if (key === "math.abs") this.put(I.fabs(r, v[0])); else { this.put(key === "math.max" ? I.fsub(0, v[1], v[0]) : I.fsub(0, v[0], v[1]), I.fsel(r, 0, v[1], v[0])); } out = [key === "math.floor" || v.every((_x, n) => base(this.slots[from + n].t) === "whole") ? "whole" : "num", { k: "f", r }]; }
    while (this.slots.length > from) this.pop(); this.push(...out); return true;
  }
  failed() { if (this.badly === undefined) { this.badly = this.label(); this.stubs.push(() => { this.here(this.badly); this.go("failed"); }); } return this.badly; }
  /** r: the record of a function of the game */
  nativeAt(r, key) { this.links.push([this.words.length * 4 + 2, "recordHigh", key]); this.put(I.lis(r, 0)); this.links.push([this.words.length * 4 + 2, "recordLow", key]); this.put(I.addi(r, r, 0)); }
  /** One of the helpers in LuaVm.cpp that can fail or say (1) that the instruction itself has to do it. */
  helper(i, name) { this.far("machine", name); this.put(I.cmpwi(3, 0)); const odd = this.label(), depth = this.slots.length; this.when(EQ, false, odd); this.stubs.push(() => { this.here(odd); this.when(LT, true, this.failed()); this.stepAt(i.at, depth); }); this.call("again"); this.clobber(); }

  write1(i) {
    const { op, A, W, at, next } = i, top = this.slots.length - 1, consts = this.program.consts, far = A * 16 >= 0x7ff0;
    switch (op) {
      case OP.NIL: for (let n = 0; n < A; n++) this.push("nil", { k: "n" }); return; case OP.TRUE: case OP.FALSE: this.push("bool", { k: "b", v: op === OP.TRUE }); return; case OP.INT: this.push(A, { k: "c", n: A }); return;
      case OP.K: { const c = consts[A]; if (typeof c === "number") this.push(c, { k: "c", n: c }); else if (far) this.step(i); else this.push(typeof c === "string" ? "str" : "vec", { k: "m", b: K, o: A * 16, ...(typeof c === "string" ? { text: c } : {}) }); return; }
      case OP.POP: for (let n = 0; n < A; n++) this.pop(); return; case OP.TOP: while (this.slots.length > A) this.pop(); while (this.slots.length < A) this.push("any", null, true); return;
      case OP.LGET: { const s = this.slots[A]; this.push(s.t, s.v ? { ...s.v } : { k: "m", b: S, o: A * 16 }); return; }
      case OP.LSET: { const s = this.pop(), v = s.v || { k: "m", b: S, o: top * 16 }, was = this.slots[A]; if (v.k === "m" && v.b === S && v.o === A * 16) this.slots[A] = { t: s.t, v: null, mem: true, tag: real(s.t) ? 2 : was.tag }; else this.slots[A] = { t: s.t, v, mem: false, tag: was.tag }; return; }
      case OP.CGET: { const r = this.whole(); this.put(I.lwz(r, A * 16, S)); this.push("any", { k: "m", b: r, o: 8 }); return; } case OP.UCGET: { const r = this.whole(); this.put(I.lwz(r, 40 + A * 16, FUNC)); this.push("any", { k: "m", b: r, o: 8 }); return; }
      case OP.CSET: case OP.UCSET: this.liftAll((v) => POOL.includes(v.b)); this.put(op === OP.CSET ? I.lwz(5, A * 16, S) : I.lwz(5, 40 + A * 16, FUNC)); this.give(5, 8); this.pop(); return;
      case OP.UGET: this.push("any", { k: "m", b: FUNC, o: 40 + A * 16 }); return; case OP.EGET: if (far) this.step(i); else this.push("any", { k: "m", b: SLOTS, o: A * 16 }); return; case OP.SELF: this.push("any", { k: "m", b: ENV, o: 16, self: true }); return;
      case OP.ESET: if (far) { this.step(i); return; } this.liftAll((v) => v.b === SLOTS && v.o === A * 16); this.give(SLOTS, A * 16); this.pop(); return;
      case OP.TABLE: this.save(); this.put(I.mr(3, VM)); this.number(4, A); this.far("machine", "quickTable"); this.clobber(); this.put(I.stw(3, (top + 1) * 16, S), I.li(0, 5), I.stw(0, (top + 1) * 16 + 12, S)); this.push("tab", null, true); return;
      case OP.KEEPF: this.save(); this.put(I.mr(3, VM), I.lwz(4, (top - 1) * 16, S), I.addi(6, S, top * 16)); this.konstAt(5, A); this.far("machine", "quickKeep"); this.clobber(); this.pop(); return; case OP.KEEPA: this.save(); this.put(I.mr(3, VM), I.lwz(4, (top - 1) * 16, S), I.addi(6, S, top * 16)); this.number(5, A); this.far("machine", "quickKeepAt"); this.clobber(); this.pop(); return;
      case OP.KEEPI: { const t = base(this.slots[top - 1].t); if (t !== "whole" && t !== "str") { this.step(i); return; } this.save(); this.put(I.mr(3, VM), I.lwz(4, (top - 2) * 16, S), I.addi(5, S, (top - 1) * 16), I.addi(6, S, top * 16)); this.far("machine", "quickKeep"); this.clobber(); this.pop(); this.pop(); return; }
      case OP.GETF: this.field(i); return; case OP.GETI: this.item(i); return; case OP.SETF: this.setField(i); return; case OP.SETI: this.setItem(i); return;
      case OP.PUTC: {
        const t = base(this.slots[top - 1].t), u = base(this.slots[top].t), to = next + W; if (t !== "vec" && u !== "nil" && (t === "tab" || (t === "any" && !real(u) && u !== "any"))) { this.must(top - 1, 5, at); this.fieldTo(i); this.ready(at, to); this.jump(this.aim(to, at)); this.dead = true; if (t === "any") this.enterAt(next); return; }
        if ((t !== "vec" && t !== "any") || (!real(u) && u !== "any")) { this.step(i); this.enterAt(to); return; }
        if (t === "any") { if (!this.place(top - 1)) this.save(); const p = this.place(top - 1), other = this.label(), copy = this.slots.map((s) => ({ ...s })), tags = [...this.tags], l = this.region; this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 4)); this.when(EQ, false, other); const goal = this.aim(to, at); this.stubs.push(() => { const keep = [this.slots, this.tags, this.region]; [this.slots, this.tags, this.region] = [copy, tags, l]; this.locked.clear(); this.here(other); this.must(top - 1, 5, at); this.fieldTo(i); this.ready(at, to); this.jump(goal); [this.slots, this.tags, this.region] = keep; }); this.slots[top - 1].t = "vec"; } const v = this.num(top, at), x = { ...this.pair(top - 1) }, c = consts[A]; let { p, q } = x; if (c === "z") { q = this.real(); this.put(I.frsp(q, v)); } else { p = this.real(); this.put(I.frsp(13, v), c === "x" ? I.merge(p, 13, x.p, 1) : I.merge(p, x.p, 13, 0)); }
        this.pop(); this.pop(); this.push("vec", { k: "v", p, q }); return;
      }
      case OP.ADD: case OP.SUB: case OP.MUL: case OP.DIV: case OP.MOD: case OP.IDIV: case OP.POW: this.arith(i); return;
      case OP.UNM: { const s = this.slots[top], t = base(s.t); if (s.v?.k === "c") { this.pop(); this.push(-s.v.n, { k: "c", n: -s.v.n }); } else if (t === "vec") { const x = { ...this.pair(top) }, p = this.real(), q = this.real(); this.put(I.pneg(p, x.p), I.fneg(q, x.q)); this.pop(); this.push("vec", { k: "v", p, q }); } else if (real(t) || t === "any") { const x = this.num(top, at), k = base(this.slots[top].t), r = this.goal(i, 1); this.put(I.fneg(r, x)); this.pop(); this.push(k, { k: "f", r }); } else this.step(i); return; }
      case OP.NOT: { const s = this.slots[top], sure = this.certain(s); if (sure !== null) { this.known(i, !sure, 1); return; } const r = this.whole(); if (base(s.t) === "bool") { if (s.v?.k === "r") this.put(I.xori(r, s.v.r, 1)); else { this.pointer(top, r); this.put(I.xori(r, r, 1)); } } else { if (!this.place(top)) this.save(); const p = this.place(top), done = this.label(), zero = this.label(); this.put(I.lwz(3, p.o + 12, p.b), I.lwz(4, p.o, p.b), I.li(r, 1), I.cmplwi(3, 1)); this.when(LT, true, done); this.when(GT, true, zero); this.put(I.cmpwi(4, 0)); this.when(EQ, true, done); this.here(zero); this.put(I.li(r, 0)); this.here(done); } this.pop(); this.push("bool", { k: "r", r }); return; }
      case OP.CAT: {
        const sure = this.slots.slice(A).every((s) => PLAIN.has(base(s.t))), count = this.slots.length - A; if (this.slots.slice(A).some((s) => !PLAIN.has(base(s.t)) && base(s.t) !== "any")) { this.step(i); return; }
        this.save(); this.setPlace(next); this.setTop(top + 1); this.put(I.mr(3, VM), I.addi(4, S, A * 16), I.li(5, count)); if (sure) { this.far("machine", "quickJoin"); this.put(I.cmpwi(3, 0)); this.when(LT, true, this.failed()); this.clobber(); } else this.helper(i, "quickJoin"); while (this.slots.length > A) this.pop(); this.push(sure ? "str" : "any", null, true); if (sure) this.slots.at(-1).tag = 3; return;
      }
      case OP.LEN: {
        const t = base(this.slots[top].t); if (t !== "str" && t !== "tab" && t !== "any") { this.step(i); return; } const r = this.real(); if (t === "any" && !this.place(top)) this.save(); const slow = t === "str" ? 0 : this.slow(at); this.pointer(top, 4);
        if (t === "any") { const p = this.place(top), done = this.label(); this.put(I.lwz(5, p.o + 12, p.b), I.cmpwi(5, 3)); this.when(EQ, true, done); this.put(I.cmpwi(5, 5)); this.when(EQ, false, slow); this.put(I.lwz(0, 48, 4), I.cmpwi(0, 0)); this.when(EQ, false, slow); this.here(done); } else if (t === "tab") { this.put(I.lwz(0, 48, 4), I.cmpwi(0, 0)); this.when(EQ, false, slow); } this.put(I.lwz(0, 16, 4), I.stw(0, 0x14, 1), I.lfd(r, 0x10, 1), I.fsub(r, r, UP)); this.pop(); this.push("whole", { k: "f", r }); return; }
      case OP.EQ: case OP.NE: this.equal(i, op === OP.EQ); return;
      case OP.LT: case OP.LE: case OP.GT: case OP.GE: {
        const ta = base(this.slots[top - 1].t), tb = base(this.slots[top].t); if ((!real(ta) && ta !== "any") || (!real(tb) && tb !== "any")) { this.step(i); return; } const x = this.num(top - 1, at), y = this.num(top, at); this.put(I.fcmpu(x, y)); if (op === OP.LE) this.put(I.cror(EQ, LT, EQ)); else if (op === OP.GE) this.put(I.cror(EQ, GT, EQ)); this.answer(i, op === OP.LT ? LT : op === OP.GT ? GT : EQ, true, 2); return;
      }
      case OP.JMP: { const to = next + A; if (A < 0) this.turn(at); this.ready(at, to); this.jump(this.aim(to, at)); this.dead = true; return; } case OP.JF: this.decide(i, false, false); return; case OP.JT: this.decide(i, true, false); return; case OP.JFK: this.decide(i, false, true); return; case OP.JTK: this.decide(i, true, true); return;
      case OP.CALL: {
        const slot = A & 0xfff, want = (A >>> 12 & 0xfff) - 1, key = this.many ? null : this.slots[slot]?.known; if (key && want >= 0 && want < 2 && this.native(i, key, slot + 1, this.slots.length - slot - 1, want, slot)) return;
        if (!this.many) this.save(); this.number(3, next); if (this.many) this.put(I.li(4, -1)); else this.number(4, this.slots.length); this.number(6, slot); this.number(7, want); this.go("call"); this.enterAt(next); this.dead = true; return;
      }
      case OP.NCALL: { const slot = A & 0xfff, want = (A >>> 12 & 0xfff) - 1; this.native(i, this.program.natives[W], slot, this.slots.length - slot, want); return; }
      case OP.SELFM: {
        const s = this.slots[top], t = base(s.t), key = t === "vec" ? `:${consts[A]}` : t === "str" ? `string.${consts[A]}` : null;
        if (key && this.tools.has(key)) { const r = this.whole(); this.put(I.lwz(3, 12, VM)); this.links.push([this.words.length * 4 + 2, "index", key]); this.put(I.lwz(r, 0, 3), I.cmpwi(r, 0)); this.when(EQ, true, this.slow(at)); const o = this.pop(), v = o.v || { k: "m", b: S, o: top * 16 }; this.push("func", { k: "p", r }); this.slots.at(-1).known = key; this.push(o.t, v); return; }
        if (key || (t !== "any" && t !== "tab")) { this.step(i); return; } const mine = s.v?.self && this.tools.object && !NATIVE(`self.${consts[A]}`); this.save();
        if (mine || t === "tab" || !s.v?.self) {
          const odd = this.label(), done = this.label(); if (mine) { this.put(I.lwz(4, 44, ENV), I.cmpwi(4, 0)); this.when(EQ, true, odd); } else { if (t === "any") { this.put(I.lwz(0, top * 16 + 12, S), I.cmpwi(0, 5)); this.when(EQ, false, odd); } this.put(I.lwz(4, top * 16, S)); }
          this.textAt(A); this.call(mine ? "find" : "walk"); this.when(EQ, true, odd); this.put(I.lfd(0, top * 16, S), I.lfd(13, top * 16 + 8, S), I.stfd(0, (top + 1) * 16, S), I.stfd(13, (top + 1) * 16 + 8, S), I.lfd(0, 0, 11), I.lfd(13, 8, 11), I.stfd(0, top * 16, S), I.stfd(13, top * 16 + 8, S)); this.here(done);
          this.stubs.push(() => { this.here(odd); this.setPlace(next); this.setTop(top + 1); this.put(I.mr(3, VM), I.addi(4, S, top * 16)); this.konstAt(5, A); this.far("machine", "quickMethod"); this.put(I.cmpwi(3, 0)); this.when(LT, true, this.failed()); this.call("again"); this.jump(done); });
          this.clobber(); this.slots[top] = { t: "any", v: null, mem: true, tag: null }; this.push(t, null, true); return;
        } this.setPlace(next); this.setTop(top + 1); this.put(I.mr(3, VM), I.addi(4, S, top * 16)); this.konstAt(5, A); this.helper(i, "quickMethod"); this.slots[top] = { t: "any", v: null, mem: true, tag: null }; this.push(t, null, true); return;
      }
      case OP.RET: {
        const n = this.slots.length - A; if (this.many) { this.number(4, A); this.put(I.li(5, -1)); this.go("leaving"); } else if (n === 1 && this.slots[A].v?.k === "f") { this.number(4, A); if (this.slots[A].v.r !== 1) this.put(I.fmr(1, this.slots[A].v.r)); this.go("leavingOne"); } else { this.save(A); this.number(4, A); this.number(5, n); this.go("leaving"); } this.dead = true; return;
      }
      case OP.FPREP: {
        const by = this.slots[A + 2].t, to = next + W; if (typeof by !== "number" || by === 0 || [0, 1].some((n) => !real(this.slots[A + n].t) && base(this.slots[A + n].t) !== "any")) { this.step(i); this.enterAt(to); return; } const x = this.num(A, at), y = this.num(A + 1, at); this.put(I.fcmpu(x, y), I.cror(EQ, by > 0 ? LT : GT, EQ)); this.ready(at, to); this.when(EQ, false, this.aim(to, at)); return;
      }
      case OP.FLOOP: {
        const to = next + W, by = this.slots[A + 2].t, fixed = typeof by === "number"; this.turn(at); const x = this.num(A, at), y = this.num(A + 1, at), z = this.num(A + 2, at), pin = this.region?.pins.get(A), r = pin !== undefined && !this.slots.some((s, n) => n !== A && s.v?.k === "f" && s.v.r === pin) ? pin : this.real();
        this.put(I.fadd(r, x, z)); this.slots[A] = { t: outcome(OP.ADD, this.slots[A].t, by), v: { k: "f", r }, mem: false, tag: 2 }; if (fixed) this.put(I.fcmpu(r, y)); else this.put(I.fsub(0, y, r), I.fmul(0, 0, z), I.fsub(13, z, z), I.fcmpu(0, 13)); this.ready(at, to); this.when(fixed && by > 0 ? GT : LT, false, this.aim(to, at)); return;
      }
      case OP.GCALL: { const slot = A & 0xfff, want = (A >>> 12 & 0xfff) - 1; this.save(); this.number(3, next); this.number(6, slot); this.number(7, want); this.call("each"); this.enterAt(next); this.clobber(); this.results(slot + 3, want, "any"); return; }
      case OP.GTEST: {
        const to = next + W; this.save(); this.put(I.lwz(3, (A + 3) * 16 + 12, S), I.cmpwi(3, 0)); const end = this.label(), after = this.slots.slice(0, A + 3).map((s) => ({ ...s })); this.when(EQ, true, end); this.put(I.lfd(0, (A + 3) * 16, S), I.lfd(13, (A + 3) * 16 + 8, S), I.stfd(0, (A + 2) * 16, S), I.stfd(13, (A + 2) * 16 + 8, S)); this.slots[A + 2] = { t: "any", v: null, mem: true, tag: null }; this.ready(at, to); this.jump(this.aim(to, at)); this.here(end); this.slots = after; this.tags = []; return;
      }
      case OP.CLOS: this.save(); this.setPlace(next); this.put(I.mr(3, VM), I.mr(4, S), I.addi(6, S, (top + 1) * 16)); this.number(5, A); this.far("machine", "quickFunction"); this.put(I.cmpwi(3, 0)); this.when(LT, true, this.failed()); this.clobber(); this.push("func", null, true); return;
      case OP.CNEW: this.save(); this.put(I.mr(3, VM), I.addi(4, S, A * 16)); this.far("machine", "quickCell"); this.clobber(); this.slots[A] = { t: "cell", v: null, mem: true, tag: null }; return;
      default: this.step(i);
    }
  }
  field(i) {
    const n = this.slots.length - 1, s = this.slots[n], t = base(s.t), name = this.program.consts[i.A], part = "xyz".indexOf(name), single = name.length === 1 && part >= 0;
    if (t === "vec" && single) { if (s.v?.k === "v") { const { p, q } = s.v; this.locked.add(p).add(q); let r = part === 0 ? p : q; if (part === 1) { r = this.real(); this.put(I.merge(r, p, p, 3)); } this.pop(); this.push("num", { k: "f", r }); return; } const r = this.real(), p = this.place(n); this.put(I.lfs(r, p.o + part * 4, p.b)); this.pop(); this.push("num", { k: "f", r }); return; }
    if (s.v?.self) {
      const mine = this.tools.object && !NATIVE(`self.${name}`); this.pop(); if (mine) { // what the script keeps in self is a table
        this.push("any", { k: "m", b: ENV, o: 16, self: true }); this.alone(n); const r = this.whole(), odd = this.label(), done = this.label(); this.put(I.lwz(4, 44, ENV), I.cmpwi(4, 0)); this.when(EQ, true, odd); this.textAt(i.A); this.call("find"); this.when(EQ, true, odd); this.put(I.mr(r, 11)); this.here(done); this.fetch(i, odd, done, r, () => this.konstAt(5, i.A), 1); this.pop(); this.push("any", { k: "m", b: r, o: 0 }); return;
      }
      this.save(); this.setPlace(i.next); this.setTop(n + 1); this.put(I.mr(3, VM), I.addi(4, ENV, 16), I.addi(6, S, n * 16)); this.konstAt(5, i.A); this.push("any", null, true); this.selfish(i, "quickGet", n, () => this.push("any", { k: "m", b: ENV, o: 16, self: true })); return;
    }
    if (t !== "any" && t !== "tab") { this.step(i); return; } this.alone(n); const r = t === "any" && single ? this.real() : this.whole(); if (!this.place(n)) this.save(); const odd = this.label(), done = this.label(); // whatever changes what is known here comes before the first way out
    if (t === "any" && single) {
      const p = this.place(n), other = this.label(); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 4)); this.when(EQ, false, other); this.put(I.lfs(r, p.o + part * 4, p.b)); this.here(done);
      this.stubs.push(() => { this.here(other); this.put(I.cmpwi(0, 5)); this.when(EQ, false, odd); this.put(I.lwz(4, p.o, p.b)); this.textAt(i.A); this.call("walk"); this.when(EQ, true, odd); this.put(I.cmpw(10, TWO)); this.when(EQ, false, odd); this.put(I.lfd(r, 0, 11)); this.jump(done); });
      this.aside(i, odd, done, "quickGet", () => { this.put(I.mr(3, VM), I.addi(4, S, n * 16), I.addi(6, S, (n + 1) * 16)); this.konstAt(5, i.A); }, (bad) => { this.put(I.lwz(0, (n + 1) * 16 + 12, S), I.cmpwi(0, 2)); this.when(EQ, false, bad); this.put(I.lfd(r, (n + 1) * 16, S)); }, 1); this.pop(); this.push("num", { k: "f", r }); return;
    }
    if (t === "any") { const p = this.place(n); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 5)); this.when(EQ, false, odd); } this.pointer(n, 4); this.textAt(i.A); this.call("walk"); this.when(EQ, true, odd); this.put(I.mr(r, 11)); this.here(done); this.fetch(i, odd, done, r, () => this.konstAt(5, i.A), 1); this.pop(); this.push("any", { k: "m", b: r, o: 0 });
  }
  /** The value that something has under a name or a number, from the helper: it stays in the place of that something, and r says where. */
  fetch(i, odd, done, r, key, gone) { const n = this.slots.length - gone; this.aside(i, odd, done, "quickGet", () => { this.put(I.mr(3, VM), I.addi(4, S, n * 16), I.addi(6, S, n * 16)); key(); }, () => this.put(I.addi(r, S, n * 16)), gone); }
  /** A helper for something of the object itself: its value is not in the stack until the slow way needs it. */
  selfish(i, name, n, again) { this.far("machine", name); this.put(I.cmpwi(3, 0)); const odd = this.label(); this.when(EQ, false, odd); const under = this.slots.slice(0, n).map((s) => ({ ...s })); this.stubs.push(() => { this.here(odd); this.when(LT, true, this.failed()); const keep = [this.slots, this.tags]; this.slots = under; this.tags = []; again(); const depth = this.slots.length; this.save(); this.stepAt(i.at, depth); [this.slots, this.tags] = keep; }); this.call("again"); this.clobber(); }
  item(i) {
    const n = this.slots.length - 1, o = base(this.slots[n - 1].t), t = base(this.slots[n].t); if ((o !== "any" && o !== "tab") || (!real(t) && t !== "any" && t !== "str")) { this.step(i); return; }
    this.alone(n - 1); const number = real(t), k = number ? this.num(n, i.at) : null, r = this.whole(); if (!this.place(n - 1) || (!number && !this.place(n))) this.save(); const odd = this.label(), done = this.label(); if (o === "any") { const p = this.place(n - 1); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 5)); this.when(EQ, false, odd); }
    if (t === "any") { const p = this.place(n); this.put(I.lwz(0, p.o + 12, p.b), I.cmpw(0, TWO)); this.when(EQ, false, odd); }
    if (t !== "str") this.pointer(n - 1, 4);
    if (t === "whole") { this.put(decimal(63, 13, 0, k, 0, 15), I.stfd(13, 8, 1), I.lwz(5, 16, 4), I.lwz(10, 12, 4), I.lwz(11, 12, 1), I.addi(0, 11, -1), wide(0, 0, 5, 32)); this.when(LT, false, odd); this.put(I.rlwinm(11, 0, 4, 0, 27), I.add(r, 10, 11), I.lwz(0, 12, r), I.cmpwi(0, 0)); this.when(EQ, true, odd); }
    else if (t === "str") { this.pointer(n, 12); this.pointer(n - 1, 4); this.call("hashed"); this.call("walk"); this.when(EQ, true, odd); this.put(I.mr(r, 11)); }
    else { if (number) this.put(I.fmr(0, k)); else { const p = this.place(n); this.put(I.lfd(0, p.o, p.b)); } this.call("place"); this.when(EQ, true, odd); this.put(I.mr(r, 11)); }
    this.here(done); this.fetch(i, odd, done, r, () => this.put(I.addi(5, S, n * 16)), 2); this.pop(); this.pop(); this.push("any", { k: "m", b: r, o: 0 });
  }
  /** Before a value is kept in a table: the value on top and what is under it (from "from" on) can be read from their places, and nothing else is read from a table. */
  steady(from) { this.still(); this.liftAll((v) => POOL.includes(v.b)); const n = this.slots.length - 1; for (let k = from; k < n; k++) if (!this.place(k) && !(this.slots[k].v?.k === "f" && real(this.slots[k].t))) { this.save(); break; } if (base(this.slots[n].t) === "any" && !this.place(n)) this.save(); }
  /** Goes aside when the value on top is nothing: that takes a name away. */
  something(odd) { const n = this.slots.length - 1; if (base(this.slots[n].t) !== "any") return; const p = this.place(n); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 0)); this.when(EQ, true, odd); }
  setField(i) {
    const n = this.slots.length - 1, s = this.slots[n - 1], t = base(s.t); if (s.v?.self && !(this.tools.object && !NATIVE(`self.${this.program.consts[i.A]}`))) { this.save(); this.setPlace(i.next); this.setTop(n + 1); this.put(I.mr(3, VM), I.addi(4, ENV, 16), I.addi(6, S, n * 16)); this.konstAt(5, i.A); this.helper(i, "quickGive"); this.pop(); this.pop(); return; }
    if (t !== "any" && t !== "tab") { this.step(i); return; } this.fieldTo(i);
  }
  /** The value on top goes to a name of the table under it. */
  fieldTo(i) {
    const n = this.slots.length - 1, s = this.slots[n - 1], self = s.v?.self, t = base(s.t), odd = this.label(), done = this.label(); if (base(this.slots[n].t) === "nil") { this.still(); this.jump(odd); }
    else {
      this.steady(self ? n : n - 1); if (t === "any" && !self) { const p = this.place(n - 1); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 5)); this.when(EQ, false, odd); } this.something(odd); if (!self) this.pointer(n - 1, 4);
      if (self) { this.put(I.lwz(4, 44, ENV), I.cmpwi(4, 0)); this.when(EQ, true, odd); } else { this.put(I.lwz(0, 8, 4), I.cmpwi(0, 0)); this.when(EQ, false, odd); } this.textAt(i.A); this.call("find"); this.when(EQ, true, odd); this.give(11, 0);
    }
    this.here(done); this.aside(i, odd, done, "quickGive", () => { this.put(I.mr(3, VM), I.addi(4, S, (n - 1) * 16), I.addi(6, S, n * 16)); this.konstAt(5, i.A); }, () => {}, 2); this.pop(); this.pop();
  }
  /** The value on top into another place. */
  give(b, o) { const n = this.slots.length - 1, s = this.slots[n]; this.write(s.v ? s : { ...s, v: { k: "m", b: S, o: n * 16 } }, b, o); }
  setItem(i) {
    const n = this.slots.length - 1, o = base(this.slots[n - 2].t), t = base(this.slots[n - 1].t); if ((o !== "any" && o !== "tab") || (!real(t) && t !== "any" && t !== "str")) { this.step(i); return; } const odd = this.label(), done = this.label();
    if (base(this.slots[n].t) === "nil") { this.still(); this.jump(odd); }
    else {
      let k = real(t) ? this.num(n - 1, i.at) : null; this.steady(n - 2); if (k !== null) k = this.num(n - 1, i.at); if (!this.place(n - 2)) this.save();
      if (o === "any") { const p = this.place(n - 2); this.put(I.lwz(0, p.o + 12, p.b), I.cmpwi(0, 5)); this.when(EQ, false, odd); } if (t === "any") { const p = this.place(n - 1); this.put(I.lwz(0, p.o + 12, p.b), I.cmpw(0, TWO)); this.when(EQ, false, odd); } this.something(odd);
      if (t === "str") { this.pointer(n - 1, 12); this.pointer(n - 2, 4); this.put(I.lwz(0, 8, 4), I.cmpwi(0, 0)); this.when(EQ, false, odd); this.call("hashed"); this.call("find"); this.when(EQ, true, odd); }
      else { this.pointer(n - 2, 4); if (k !== null) this.put(I.fmr(0, k)); else { const p = this.place(n - 1); this.put(I.lfd(0, p.o, p.b)); } this.call(t === "whole" ? "roomWhole" : "room"); this.when(EQ, true, odd); }
      this.give(11, 0);
    }
    this.here(done); this.aside(i, odd, done, "quickGive", () => this.put(I.mr(3, VM), I.addi(4, S, (n - 2) * 16), I.addi(5, S, (n - 1) * 16), I.addi(6, S, n * 16)), () => {}, 3); this.pop(); this.pop(); this.pop();
  }
}

/** Quick code for the functions of a script. mod: it can run where there is no level. object: it always belongs to an object. index: the numbers of the functions of the game.
 *  about(key): what cpp.js knows about one. → { consts: with the numbers the code needs, protos: [{ words, links, starts: { instruction: word } } or null, with why] } */
export function quicken(program, { mod = false, object = false, index = new Map(), about }) {
  const consts = [...program.consts], at = new Map(); consts.forEach((c, i) => { if (typeof c === "number") at.set(Object.is(c, -0) ? "-0" : c, i); }); const konst = (v) => { const key = Object.is(v, -0) ? "-0" : v; if (!at.has(key)) { at.set(key, consts.length); consts.push(v); } return at.get(key); };
  const hints = new Hints(program); hints.about = about; hints.look(); hints.of = (p) => { hints.at = program.protos.indexOf(p); return hints; };
  const protos = program.protos.map((p, n) => {
    if (n === 0 && !p.code.some((w, k) => (w & 255) === OP.FLOOP || (w & 255) === OP.GTEST || ((w & 255) === OP.JMP && w >> 8 < 0 && !WIDE.has(p.code[k - 1] & 255)))) return { why: "it runs once" };
    const tools = { about, konst, hints, begins: new Set(), again: false, object, has: (k) => index.has(k), limited: (k) => mod && /^(camera\.|objects\.|world\.|self\.|switches\.|tell|send)/.test(k) };
    try { for (let turn = 0; turn < 50; turn++) { tools.again = false; const r = new Writer(p, program, tools).run(); if (!tools.again) return r; } return { why: "it never settles" }; } catch (e) { if (!(e instanceof Unfit)) throw e; return { why: e.message }; }
  });
  return { consts, protos };
}
