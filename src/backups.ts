// Backups of whatever the editor writes over or deletes. Before a file of the game, of a mod or any other
// file is replaced or removed, what was there is copied into <settings>/snapshots/<id>/, beside a
// manifest.json: { id, created, updated, label, files: [{ path, copy, existed, size }], size }.
// Everything one action writes (a save, a mod made, originals put back…) goes into one backup. A file that
// did not exist before the action is removed again when its backup is restored. The oldest backups go
// when there are more than the settings allow, or when together they take more space.
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";

export type BackupFile = { path: string; copy: string; existed: boolean; size: number };
export type Backup = { id: string; created: string; updated: string; label: string; auto?: boolean; restoring?: string; files: BackupFile[]; size: number };
/** enabled: new backups are made. kept: how many stay at most. space: bytes they may take together. */
export type BackupPolicy = { enabled: boolean; kept: number; space: number };
/** What the files belong to: one id for one action of the person, with its name. */
export type BackupOp = { id?: string | null; label?: string | null; restoring?: string | null; protect?: string | null };

export const DEFAULT_POLICY: BackupPolicy = { enabled: true, kept: 100, space: 4 * 1024 ** 3 };
/** Files written without a name for the action join the same backup while they come this close together. */
const LOOSE_MS = 5000;
const validId = (id: string) => /^[0-9A-Za-z_-]{1,80}$/.test(id);
const key = (p: string) => resolve(p).toLowerCase();

type Open = { backup: Backup; folder: string; seen: Set<string>; last: number };

export class Backups {
  #open = new Map<string, Open>();
  #queue: Promise<unknown> = Promise.resolve();
  constructor(public root: string, public policy: BackupPolicy = { ...DEFAULT_POLICY }) {}
  get folder() { return join(this.root, "snapshots"); }
  #folderOf(id: string) { if (!validId(id)) throw new Error("Invalid backup"); return join(this.folder, id); }
  /** One change to the backups at a time: several files of the same save arrive together. */
  #serial<T>(fn: () => Promise<T>): Promise<T> { const run = this.#queue.then(fn, fn); this.#queue = run.catch(() => {}); return run; }
  #inside(path: string) { const p = key(path), r = key(this.folder); return p === r || p.startsWith(r + sep); }

  /** Before these files (or every file in these folders) are written over or deleted. force: even with backups turned off. */
  keep(paths: string[], op: BackupOp = {}, force = false): Promise<Backup | null> {
    return this.#serial(async () => {
      if ((!this.policy.enabled && !force) || !paths.length) return null;
      const files: string[] = [];
      for (const p of paths) {
        if (!p || this.#inside(p)) continue; const s = await stat(p).catch(() => null);
        if (s?.isDirectory()) { for (const e of await readdir(p, { recursive: true, withFileTypes: true })) if (e.isFile()) files.push(join(e.parentPath, e.name)); }
        else files.push(resolve(p));
      }
      if (!files.length) return null;
      const now = Date.now(), name = op.id && validId(op.id) ? op.id : "", slot = name || "loose";
      for (const [k, o] of this.#open) if (now - o.last > 3600_000) this.#open.delete(k);
      let open = this.#open.get(slot);
      if (open && ((!name && now - open.last > LOOSE_MS) || !existsSync(join(open.folder, "manifest.json")))) open = undefined;
      const fresh = !open;
      if (!open) {
        let id = new Date(now).toISOString().replace(/[-:.TZ]/g, "").slice(0, 17) + "-" + Math.random().toString(36).slice(2, 6);
        while (existsSync(this.#folderOf(id))) id += Math.random().toString(36).slice(2, 3);
        const created = new Date(now).toISOString();
        open = { backup: { id, created, updated: created, label: String(op.label || "").trim().slice(0, 300), auto: !op.label, ...(op.restoring ? { restoring: op.restoring } : {}), files: [], size: 0 }, folder: this.#folderOf(id), seen: new Set(), last: now };
        await mkdir(open.folder, { recursive: true }); this.#open.set(slot, open);
      }
      open.last = now; const b = open.backup; let added = 0;
      try {
        for (const path of files) {
          if (open.seen.has(key(path))) continue; open.seen.add(key(path));
          const s = await stat(path).catch(() => null), copy = s?.isFile() ? `${String(b.files.length).padStart(4, "0")}_${basename(path)}` : "";
          if (copy) await copyFile(path, join(open.folder, copy));
          b.files.push({ path, copy, existed: !!copy, size: copy ? s!.size : 0 }); added++;
        }
      } finally {
        // Written even when a copy failed: what was copied before can still be put back.
        if (added) { b.size = b.files.reduce((n, f) => n + f.size, 0); b.updated = new Date().toISOString(); if (b.auto) b.label = describe(b.files); await this.#manifest(open.folder, b); }
      }
      if (fresh) await this.#prune(new Set([b.id, ...(op.protect ? [op.protect] : [])]));
      return b;
    });
  }
  async #manifest(folder: string, b: Backup) { const to = join(folder, "manifest.json"), part = `${to}.${Math.random().toString(36).slice(2, 8)}.tmp`; await writeFile(part, JSON.stringify(b, null, 1)); await rename(part, to); }

  /** Every backup, newest first. */
  async list(): Promise<Backup[]> {
    const out: Backup[] = [];
    for (const id of await readdir(this.folder).catch(() => [] as string[])) {
      if (!validId(id)) continue;
      try { out.push(JSON.parse(await readFile(join(this.folder, id, "manifest.json"), "utf8"))); } catch { /* being written, or not one of ours */ }
    }
    return out.sort((a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id));
  }
  async read(id: string): Promise<Backup> { return JSON.parse(await readFile(join(this.#folderOf(id), "manifest.json"), "utf8")); }

  /** Puts files back as they were before the action of this backup: all of them, or only those in `only`.
   *  What they hold now goes into a new backup first, so that this can be undone too. */
  async restore(id: string, only: string[] | null, io: { check?: (path: string) => void; write: (path: string, from: string) => Promise<void>; remove: (path: string) => Promise<void> }) {
    const b = await this.read(id), folder = this.#folderOf(id), wanted = only?.length ? new Set(only.map(key)) : null;
    const files = b.files.filter((f) => !wanted || wanted.has(key(f.path)));
    if (!files.length) throw new Error("This backup has none of these files");
    // Every copy and target path has to be valid before anything is overwritten.
    for (const f of files) {
      io.check?.(f.path);
      if (f.existed && !existsSync(join(folder, f.copy))) throw new Error(`The backup is incomplete: ${f.copy} is missing`);
    }
    const before = await this.keep(files.map((f) => f.path), { id: `restore-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, label: `Before going back to: ${b.label}`, restoring: b.id, protect: b.id }, true);
    let restored = 0, removed = 0;
    for (const f of files) {
      if (f.existed) { await io.write(f.path, join(folder, f.copy)); restored++; }
      else if (existsSync(f.path) && (await stat(f.path)).isFile()) { await io.remove(f.path); removed++; }
    }
    return { restored, removed, files: files.map((f) => f.path), before: before?.id || null };
  }

  async remove(id: string) {
    const folder = this.#folderOf(id);
    return this.#serial(async () => { for (const [k, o] of this.#open) if (o.backup.id === id) this.#open.delete(k); await rm(folder, { recursive: true, force: true }); return { ok: true }; });
  }
  async clear() {
    return this.#serial(async () => { this.#open.clear(); let n = 0; for (const b of await this.list()) { await rm(this.#folderOf(b.id), { recursive: true, force: true }); n++; } return { removed: n }; });
  }
  /** The oldest go: beyond the number kept, or when all together take more space. The newest always stays. */
  prune() { return this.#serial(() => this.#prune(new Set())); }
  async #prune(keep: Set<string>) {
    const all = await this.list(); let total = 0, n = 0;
    for (const [i, b] of all.entries()) {
      total += b.size || 0; if (i === 0 || keep.has(b.id)) { n++; continue; }
      if (n >= Math.max(1, this.policy.kept) || total > this.policy.space) { await rm(this.#folderOf(b.id), { recursive: true, force: true }); for (const [k, o] of this.#open) if (o.backup.id === b.id) this.#open.delete(k); total -= b.size || 0; }
      else n++;
    }
  }
}

/** The name of a backup made without one: what it holds. */
function describe(files: BackupFile[]) {
  const name = (f: BackupFile) => basename(f.path), first = files[0], made = files.every((f) => !f.existed);
  if (files.length === 1) return `${first.existed ? "Changed" : "Made"} ${name(first)}`;
  return `${made ? "Made" : "Changed"} ${name(first)} and ${files.length - 1} more ${files.length === 2 ? "file" : "files"}`;
}
