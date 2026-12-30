// A mark of everything web/lua-machine.bin is made from. The tests compare it with the one inside the file, so
// that a change of the C++ is not forgotten: after one, scripts/build-lua-machine.ts has to run again.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { allNatives, nativeOf } from "../web/js/lua/cpp.js";

export function machineSource() {
  const from = join(import.meta.dir, "../web/js/lua/cpp"), h = createHash("sha256"); for (const f of readdirSync(from).sort()) h.update(f).update(readFileSync(join(from, f), "latin1").replaceAll("\r\n", "\n"));
  for (const k of allNatives()) { const n = nativeOf(k); h.update([k, n.own, n.header, n.body?.("f").join("\n"), n.kind].join("\0")); } return h.digest("hex").slice(0, 16);
}
