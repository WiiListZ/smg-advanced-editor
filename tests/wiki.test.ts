// The pages of the Wiki that the editor opens are among those the build writes.
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAllowedUrl } from "../src/dialogs.ts";

test("every page of the Wiki the editor opens is written", () => {
  const root = join(import.meta.dir, ".."), out = mkdtempSync(join(tmpdir(), "smg-wiki-"));
  try {
    const p = Bun.spawnSync(["bun", "run", "scripts/build-wiki.ts", out], { cwd: root }); expect(p.exitCode).toBe(0);
    const list = readFileSync(join(root, "web/src/app/wiki.tsx"), "utf8").match(/WIKI_PAGES = \{([^}]+)\}/)![1], pages = [...list.matchAll(/"([^"]*)"/g)].map((m) => m[1]); expect(pages.length).toBeGreaterThan(4);
    for (const page of pages) expect([page, existsSync(join(out, `${page || "Home"}.md`))]).toEqual([page, true]);
    expect(isAllowedUrl("https://github.com/WiiListZ/smg-advanced-editor/wiki/Lua-scripting")).toBe(true);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
