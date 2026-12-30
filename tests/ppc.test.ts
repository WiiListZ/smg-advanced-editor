// The assembler of kamek.code, checked against words that are in the game, and what comes of the hooks in the
// middle of a function: from the C++ of Kamek to the script, and from the script to the file the game loads.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { assemble, isInstruction, LINK } from "../web/js/lua/ppc.js";
import { compile } from "../web/js/lua/compile.js";
import { link, openMachine } from "../web/js/lua/link.js";
const words = (text: string) => { const r = assemble(text); expect(r.errors).toEqual([]); return r.words.map((w) => (w >>> 0).toString(16).padStart(8, "0")); }, wrong = (text: string) => assemble(text).errors.map((e) => `${e.line}: ${e.message}`);

test("instructions become the words the game has", () => {
  expect(words("stwu r1, -0x10(r1); mflr r0; stw r0, 0x14(r1); lis r31, -0x7f96; addi r31, r31, -0x1d18; mr r30, r3; lbz r0, 0xd5(r3); cmpwi r0, 0; lwz r12, 0x34(r12); mtctr r12; bctrl; li r0, 0; mtlr r0; blr")).toEqual(["9421fff0", "7c0802a6", "90010014", "3fe0806a", "3bffe2e8", "7c7e1b78", "880300d5", "2c000000", "818c0034", "7d8903a6", "4e800421", "38000000", "7c0803a6", "4e800020"]);
  expect(words("clrlwi. r0, r0, 0x1f; cntlzw r0, r0; srwi r3, r0, 5; slwi r3, r3, 2; rlwinm r4, r5, 3, 4, 28; extsb. r3, r3; subf. r3, r4, r5; divwu r3, r4, r5; mulhw r3, r4, r5; mfspr r3, GQR1; mtcrf 0xff, r12; crset cr1eq; sync; isync; dcbf r0, r3; blr")).toEqual(["540007ff", "7c000034", "5403d97e", "5463103a", "54a41938", "7c630775", "7c642851", "7c642b96", "7c642896", "7c71e2a6", "7d8ff120", "4cc63242", "7c0004ac", "4c00012c", "7c0018ac", "4e800020"]);
  expect(words("fsubs f0, f3, f2; fmuls f0, f1, f0; fadds f1, f2, f0; fmadds f1, f2, f3, f4; fcmpo cr0, f1, f2; frsp f1, f1; fctiwz f0, f1; fsel f1, f2, f3, f4; blr")).toEqual(["ec031028", "ec010032", "ec22002a", "ec2220fa", "fc011040", "fc200818", "fc00081e", "fc2220ee", "4e800020"]);
});
test("two numbers at once", () => { expect(words("psq_l f0, 0(r3), 0, qr0; psq_st f0, 8(r4), 1, 0; ps_merge10 f8, f5, f4; ps_madds0 f1, f2, f3, f4; ps_sum0 f1, f2, f3, f4; blr")).toEqual(["e0030000", "f0048008", "110524a0", "102220dc", "102220d4", "4e800020"]); });

test("labels, names of the game and places in memory", () => {
  const r = assemble("  cmpwi r3, 0\n  beq out        # nothing to do\nagain:\n  lwzu r0, 4(r6)\n  bdnz again\n  lis r4, kill__9LiveActorFv+0x8@ha\n  addi r4, r4, kill__9LiveActorFv+0x8@l\n  bl kill__9LiveActorFv\n  bgt control__9LiveActorFv\nout: b control__9LiveActorFv+0x10\n.long 5, kill__9LiveActorFv\n.float 0.5");
  expect(r.errors).toEqual([]); expect(r.words[1] >>> 0).toBe(0x41820024); expect(r.words[3] >>> 0).toBe(0x4200fffc); expect(r.names.sort()).toEqual(["control__9LiveActorFv", "kill__9LiveActorFv"]);
  expect(r.links.map(([at, kind, p]: any) => [at, kind, p.offset])).toEqual([[18, LINK.HA, 8], [22, LINK.LO, 8], [24, LINK.REL24, 0], [36, LINK.REL24, 0], [40, LINK.REL24, 16], [48, LINK.ADDR32, 0]]);
  expect(r.words.slice(7, 10).map((w) => w >>> 0)).toEqual([0x41810008, 0x48000008, 0x48000000]); expect(r.words.at(-1)).toBe(0x3f000000); // a jump with a condition cannot reach far: it jumps over one that can
  expect(isInstruction("bdnz+") && isInstruction("ps_madds0") && isInstruction("rlwinm.")).toBe(true); expect(isInstruction("goto")).toBe(false);
});
test("mistakes say where they are", () => {
  expect(wrong("li r3, 1\nlii r3, 1\nblr")).toEqual(['1: There is no instruction "lii"']); expect(wrong("li r3, 0x12345; blr")).toEqual(["0: 0x12345 does not fit in 16 bits"]); expect(wrong("add r3, r4; blr")[0]).toContain("takes 3 values"); expect(wrong("lwz r3, 4; blr")[0]).toContain("0x10(r31)"); expect(wrong("fadds f1, r2, f3; blr")[0]).toContain("a register for decimals"); expect(wrong("li r3, 1")[0]).toContain('end with "blr"'); expect(wrong("")).toEqual(["0: There is no code here"]);
  const c: any = compile("Mine", "mod {}\nlocal a = kamek.code([[\n  li r3, 1\n  what r3\n  blr\n]])"); expect(c.errors.map((e: any) => [e.line, e.message])).toEqual([[4, 'There is no instruction "what"']]);
  expect((compile("Mine", 'mod {}\nlocal t = "blr"\nprint(kamek.code(t))') as any).errors[0].message).toContain("between quotes");
});

const machine: any = openMachine(new Uint8Array(readFileSync("web/lua-machine.bin")));
test("the code is in the file the game loads, and leads where it says", () => {
  const text = 'mod {}\nkamek.branch("control__9LiveActorFv+0x4", kamek.code("li r3, 1; b control__9LiveActorFv+0x8"))\nkamek.branch("control__9LiveActorFv", "()", function() end, "control__9LiveActorFv+0x10")', c: any = compile("Code", text); expect(c.errors).toEqual([]); expect(c.kamek.codes.length).toBe(1); expect(c.kamek.symbols).toEqual(["control__9LiveActorFv"]);
  const out = link(machine, { region: "SB4E", scripts: [{ name: "Code", text, program: c.program, uses: c.uses, kamek: c.kamek, module: false, mod: true }] as any, copies: [], addresses: { SB4E: { control__9LiveActorFv: 0x80123450 } } }), d = new DataView(out.data.buffer); let at = -1; for (let i = 32; i < 32 + out.code; i += 4) if (d.getUint32(i) === 0x38600001 && d.getUint32(i + 4) === 0x48000000) at = i - 32 + 4;
  expect(at).toBeGreaterThan(0); let found = 0; for (let i = 32 + out.code; i + 8 <= out.data.length; i += 4) if (d.getUint32(i) === ((LINK.REL24 << 24) | at) >>> 0) found = d.getUint32(i + 4); expect(found >>> 0).toBe(0x80123458);
});
