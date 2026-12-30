// Tests for the automatic backup system: snapshots, grouping, single-file and full restore,
// safety copies before restore, pruning by count and size, and folder snapshots.
import { describe, expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Backups } from "../src/backups.ts";

async function tempDir() {
  return mkdtemp(join(tmpdir(), "smg-backups-"));
}

const localIo = {
  write: async (path: string, from: string) => { await mkdir(dirname(path), { recursive: true }); await copyFile(from, path); },
  remove: async (path: string) => { await rm(path, { force: true }); },
};

describe("Backups", () => {
  test("groups files of one action, preserves pre-action bytes, and removes newly created files on restore", async () => {
    const dir = await tempDir();
    try {
      const backups = new Backups(join(dir, "settings"));
      const existing = join(dir, "work", "a.bin"), created = join(dir, "work", "b.bin");
      await mkdir(dirname(existing), { recursive: true });
      await writeFile(existing, "original-a");

      // Two writes inside one action, plus a second write to the same file: the first state wins.
      await backups.keep([existing], { id: "save-1", label: "Save Good Egg Galaxy" });
      await writeFile(existing, "mid-a");
      await backups.keep([existing, created], { id: "save-1", label: "Save Good Egg Galaxy" });
      await writeFile(existing, "final-a");
      await writeFile(created, "new-b");

      const list = await backups.list();
      expect(list.length).toBe(1);
      expect(list[0].label).toBe("Save Good Egg Galaxy");
      expect(list[0].files.length).toBe(2);
      expect(list[0].files.find((f) => f.path === existing)?.existed).toBe(true);
      expect(list[0].files.find((f) => f.path === created)?.existed).toBe(false);

      // Restore puts back the original file, removes the newly created one, and keeps a safety copy first.
      const res = await backups.restore(list[0].id, null, localIo);
      expect(res.restored).toBe(1);
      expect(res.removed).toBe(1);
      expect(res.before).toBeTruthy();
      expect(await readFile(existing, "utf8")).toBe("original-a");
      expect(existsSync(created)).toBe(false);

      // Undoing the restore via the safety copy puts back final-a and new-b.
      const afterList = await backups.list();
      expect(afterList.length).toBe(2);
      expect(afterList[0].restoring).toBe(list[0].id);
      await backups.restore(res.before!, null, localIo);
      expect(await readFile(existing, "utf8")).toBe("final-a");
      expect(await readFile(created, "utf8")).toBe("new-b");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("restores a single file out of a multi-file backup and works even with kept=1 or backups disabled", async () => {
    const dir = await tempDir();
    try {
      const backups = new Backups(join(dir, "settings"), { enabled: true, kept: 1, space: 10 * 1024 * 1024 });
      const a = join(dir, "work", "a.txt"), b = join(dir, "work", "b.txt");
      await mkdir(dirname(a), { recursive: true });
      await writeFile(a, "old-a");
      await writeFile(b, "old-b");

      const snap = (await backups.keep([a, b], { id: "op-1", label: "Edit both" }))!;
      await writeFile(a, "new-a");
      await writeFile(b, "new-b");

      // Even when disabled and kept=1, restoring one file succeeds without deleting the backup being restored.
      backups.policy.enabled = false;
      const res = await backups.restore(snap.id, [a], localIo);
      expect(res.restored).toBe(1);
      expect(res.removed).toBe(0);
      expect(await readFile(a, "utf8")).toBe("old-a");
      expect(await readFile(b, "utf8")).toBe("new-b");
      expect(res.before).toBeTruthy();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("backs up whole folders recursively and prunes by count and space", async () => {
    const dir = await tempDir();
    try {
      const backups = new Backups(join(dir, "settings"), { enabled: true, kept: 2, space: 1024 * 1024 });
      const modDir = join(dir, "mod");
      await mkdir(join(modDir, "files"), { recursive: true });
      await writeFile(join(modDir, "mod.json"), '{"name":"Test"}');
      await writeFile(join(modDir, "files", "stage.arc"), "stage-bytes");

      const first = (await backups.keep([modDir], { id: "del-mod", label: "Delete mod Test" }))!;
      expect(first.files.length).toBe(2);

      // Delete the whole mod folder, then restore it from backup.
      await rm(modDir, { recursive: true, force: true });
      expect(existsSync(modDir)).toBe(false);
      await backups.restore(first.id, null, localIo);
      expect(await readFile(join(modDir, "mod.json"), "utf8")).toBe('{"name":"Test"}');
      expect(await readFile(join(modDir, "files", "stage.arc"), "utf8")).toBe("stage-bytes");

      // Adding more backups prunes down to kept=2.
      const f = join(dir, "mod", "mod.json");
      await backups.keep([f], { id: "op-2", label: "Change 2" });
      await backups.keep([f], { id: "op-3", label: "Change 3" });
      expect((await backups.list()).length).toBe(2);

      await backups.clear();
      expect((await backups.list()).length).toBe(0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("server automatically backs up writes, copies and deletes and restores them via HTTP", async () => {
    const dir = await tempDir(), settingsDir = join(dir, "settings"), work = join(dir, "work"), token = "test-token";
    await mkdir(work, { recursive: true });
    const worker = new Worker(new URL("../src/server.ts", import.meta.url).href);
    try {
      const port = await new Promise<number>((resolve, reject) => {
        worker.onmessage = (e) => {
          if (e.data?.type === "ready") resolve(e.data.port);
          else if (e.data?.type === "error") reject(new Error(e.data.message));
        };
        worker.postMessage({ type: "start", token, settingsDir, writable: [work] });
      });
      const url = (route: string) => `http://127.0.0.1:${port}/api/${route}`;
      const call = async (route: string, init: RequestInit = {}) => {
        const res = await fetch(url(route), { ...init, headers: { "x-token": token, ...(init.headers || {}) } });
        if (!res.ok) throw new Error(await res.text());
        return res.json();
      };

      const fileA = join(work, "Stage.arc"), fileB = join(work, "Copy.arc");
      await writeFile(fileA, "v1");

      // Grouped write + copy under one action id.
      const opHeaders = { "x-backup-id": "save-op", "x-backup-label": encodeURIComponent("Save test stage") };
      await call(`write?path=${encodeURIComponent(fileA)}`, { method: "POST", headers: opHeaders, body: new TextEncoder().encode("v2") });
      await call("copy", { method: "POST", headers: { ...opHeaders, "content-type": "application/json" }, body: JSON.stringify({ from: fileA, to: fileB }) });
      expect(await readFile(fileA, "utf8")).toBe("v2");
      expect(await readFile(fileB, "utf8")).toBe("v2");

      const listed = await call("backups");
      expect(listed.backups.length).toBe(1);
      expect(listed.backups[0].label).toBe("Save test stage");
      expect(listed.backups[0].files.length).toBe(2);

      // Delete fileA, then restore the first backup -> fileA goes back to v1 and newly created fileB is removed.
      await call(`delete?path=${encodeURIComponent(fileA)}`, { method: "POST", headers: { "x-backup-id": "del-op", "x-backup-label": "Delete Stage" } });
      expect(existsSync(fileA)).toBe(false);

      const restored = await call("backup-restore", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: listed.backups[0].id }) });
      expect(restored.restored).toBe(1);
      expect(restored.removed).toBe(1);
      expect(await readFile(fileA, "utf8")).toBe("v1");
      expect(existsSync(fileB)).toBe(false);

      // Clearing backups empties the list without touching work files.
      await call("backups-clear", { method: "POST" });
      expect((await call("backups")).backups.length).toBe(0);
      expect(await readFile(fileA, "utf8")).toBe("v1");
    } finally {
      worker.postMessage({ type: "stop" });
      worker.terminate();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
