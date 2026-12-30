// Runs scripts with the code the game gets, on the copy of the console's processor in tests/console.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "../../web/js/lua/compile.js";
import { link, openMachine } from "../../web/js/lua/link.js";
import { Console } from "../console.ts";

export const machine = openMachine(new Uint8Array(readFileSync(join(import.meta.dir, "../../web/lua-machine.bin"))));
export const script = (name: string, text: string, modules: string[] = []): any => { const c: any = compile(name, text, { modules } as any); if (c.errors.length) throw new Error(`${name}: ${c.errors.map((e: any) => `${e.line}: ${e.message}`).join(", ")}`); return { name, text, program: c.program, uses: c.uses, kamek: c.kamek, module: c.info.module, mod: !!c.info.mod }; };
const ACTOR = 0x80000400 | 0;
/** Starts a script, and lets it go on for some frames. → the console, with what was printed in log */
export function start(text: string, { frames = 0, on = "onStart", more = [] as any[], region = "SB4E", quick = undefined as any, options = {} as any, prepare = null as null | ((c: Console, made: any) => void) } = {}) {
  const c = new Console(machine, region), one = script("Test", text, more.map((m) => m.name)), base = c.take(32), made: any = link(machine, { region, scripts: [one, ...more], trial: "Test", base, ...(quick === undefined ? {} : { quick }), ...options } as any); c.top = base; c.load(made.memory, made.size); prepare?.(c, made); c.cycles = c.count = 0;
  const event = one.program.events[on] ?? -1; c.call(made.start, [made.program, ACTOR, event, frames]); return Object.assign(c, { size: made.size, script: one });
}
