// A script from text to what runs it: syntax tree, checks, bytecode. The game and the try-out both run
// the bytecode, so a script does the same thing in both.
import { parse, LuaError } from "./parse.js";
import { check } from "./check.js";
import { writeCode } from "./code.js";
export { goodName } from "./check.js";

/** modules: names of the scripts that end with "return", for require. → { errors, warnings, tree, info, program, uses, requires, kamek }. program is null when there are errors. */
export function compile(name, text, { modules = null } = {}) {
  const none = { tree: null, info: { options: {}, args: [], events: [], module: false, mod: false }, program: null, uses: [], requires: [], kamek: { symbols: [], patches: [], objects: [], codes: [], touches: [] } };
  try {
    const tree = parse(text), c = check(name, tree, { modules }), order = (l) => l.sort((a, b) => a.line - b.line || a.col - b.col);
    return { errors: order(c.errors), warnings: order(c.warnings), tree, info: c.info, uses: c.uses, requires: c.requires, kamek: c.kamek, program: c.errors.length ? null : writeCode(tree, c) };
  } catch (e) { if (!(e instanceof LuaError)) throw e; return { ...none, errors: [{ message: e.message, line: e.line, col: e.col, end: e.end || e.col + 1 }], warnings: [] }; }
}
/** Whether a script gives something to others with "return" at its end. */
export function isModule(text) { try { const last = parse(text).body.at(-1); return last?.k === "return" && last.values.length > 0; } catch { return false; } }
