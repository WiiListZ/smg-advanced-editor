// Backups of everything the editor writes over or deletes: look inside any backup, put all of its
// files (or one of them) back, or remove old ones.
import * as React from "react";
import { ArchiveRestore, ChevronDown, ChevronRight, File, FilePlus2, FolderOpen, History, Loader2, RotateCcw, Search, Settings, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { sizeText } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { api } from "../../js/api.js";

type BackupFile = { path: string; copy: string; existed: boolean; size: number };
type Backup = { id: string; created: string; updated: string; label: string; auto?: boolean; restoring?: string; files: BackupFile[]; size: number };

const fileName = (p: string) => p.split(/[\\/]/).pop() || p;
const shortPath = (p: string) => {
  const parts = p.replaceAll("\\", "/").split("/");
  return parts.length > 4 ? `…/${parts.slice(-4).join("/")}` : p.replaceAll("\\", "/");
};

export function BackupsDialog({ close }: { close: (v?: any) => void }) {
  useEditor();
  const [list, setList] = React.useState<Backup[] | null>(null);
  const [folder, setFolder] = React.useState("");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await api.backups();
      setList(res.backups || []);
      setFolder(res.folder || "");
    } catch (e) {
      setList([]);
      ed.fail("The backups could not be read", e);
    }
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const text = q.trim().toLowerCase();
  const shown = (list || []).filter((b) => !text || b.label.toLowerCase().includes(text) || b.files.some((f) => f.path.toLowerCase().includes(text)));
  const totalSize = (list || []).reduce((n, b) => n + (b.size || 0), 0);
  const enabled = ed.settings.keepBackups !== false;

  const restore = async (b: Backup, only: BackupFile | null = null) => {
    const targets = only ? [only] : b.files;
    const putBack = targets.filter((f) => f.existed).length;
    const removeNew = targets.filter((f) => !f.existed).length;
    const parts: string[] = [];
    if (putBack) parts.push(`${putBack} ${putBack === 1 ? "file goes" : "files go"} back to how ${putBack === 1 ? "it was" : "they were"} on ${new Date(b.created).toLocaleString()}`);
    if (removeNew) parts.push(`${removeNew} ${removeNew === 1 ? "file that did not exist then is" : "files that did not exist then are"} removed`);
    const unsaved = ed.game?.dirty ? "\n\nWhat is not saved yet in the editor will be lost." : "";
    const ok = await dialogs.confirm({
      title: only ? `Put ${fileName(only.path)} back?` : "Put these files back?",
      description: `${parts.join(", ")}.\n\nThe files as they are now are backed up first, so this can be undone too.${unsaved}`,
      confirmLabel: "Restore",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.restoreBackup(b.id, only ? [only.path] : null);
      await ed.restoredFiles(true);
      const summary = [
        res.restored ? `${res.restored} ${res.restored === 1 ? "file" : "files"} put back` : "",
        res.removed ? `${res.removed} ${res.removed === 1 ? "file" : "files"} that did not exist then removed` : "",
      ].filter(Boolean).join(", ");
      toast.success(`Backup restored: ${summary || "done"}`, { description: "What was on disk before is kept in a new backup." });
      await load();
    } catch (e) {
      ed.fail("The backup could not be restored", e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b: Backup) => {
    if (!(await dialogs.confirm({ title: "Delete this backup?", description: "Its copies of the files are deleted. The files of your game and mods are not touched.", confirmLabel: "Delete backup", destructive: true }))) return;
    setBusy(true);
    try { await api.deleteBackup(b.id); await load(); } catch (e) { ed.fail("The backup could not be deleted", e); } finally { setBusy(false); }
  };

  const clearAll = async () => {
    if (!list?.length) return;
    if (!(await dialogs.confirm({ title: "Delete every backup?", description: `All ${list.length} backups (${sizeText(totalSize)}) are removed. The files of your game and mods are not touched.`, confirmLabel: "Delete all", destructive: true }))) return;
    setBusy(true);
    try { const r = await api.clearBackups(); toast.success(`${r.removed} ${r.removed === 1 ? "backup" : "backups"} deleted`); await load(); } catch (e) { ed.fail("The backups could not be deleted", e); } finally { setBusy(false); }
  };

  return <>
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2"><History className="size-4" /> Backups</DialogTitle>
      <DialogDescription>Whenever the editor overwrites or deletes a file, a copy is kept in the editor's settings folder. Restore puts the files back as they were before that change, and backs up what they hold now first.</DialogDescription>
    </DialogHeader>

    {!enabled && (
      <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span>New backups are turned off in Settings. Existing backups can still be restored.</span>
        <Button size="sm" variant="secondary" className="h-7 shrink-0 text-xs" onClick={async () => { await ed.saveSettings({ keepBackups: true }); toast.success("Backups turned on"); }}>Turn on</Button>
      </div>
    )}

    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1">
        <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a backup or a file…" aria-label="Find a backup or a file" className="h-8 pl-8 text-xs" />
      </div>
      {list !== null && <span className="text-xs tabular-nums text-muted-foreground">{list.length} {list.length === 1 ? "backup" : "backups"} · {sizeText(totalSize)}</span>}
      {folder && <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => void api.reveal(folder)}><FolderOpen /> Show folder</Button>}
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => void dialogs.open("settings")}><Settings /> Settings</Button>
    </div>

    <div className="min-h-0 flex-1 overflow-y-auto rounded-md border" data-backups-list>
      {list === null ? (
        <div className="flex items-center gap-2 p-4 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Reading backups…</div>
      ) : !list.length ? (
        <div className="p-6 text-center text-xs text-muted-foreground">No backups yet. They are made by themselves when you save, export or delete files.</div>
      ) : !shown.length ? (
        <div className="p-6 text-center text-xs text-muted-foreground">Nothing with these words.</div>
      ) : shown.map((b) => {
        const expanded = open === b.id;
        return (
          <div key={b.id} className="border-b last:border-b-0" data-backup={b.id}>
            <div className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-accent/40">
              <button type="button" onClick={() => setOpen(expanded ? null : b.id)} aria-expanded={expanded} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
                {expanded ? <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
                <ArchiveRestore className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium" title={b.label}>{b.label}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {new Date(b.created).toLocaleString()} · {b.files.length} {b.files.length === 1 ? "file" : "files"} · {sizeText(b.size)}
                  </span>
                </span>
              </button>
              <Button size="sm" variant="secondary" className="h-7 px-2.5 text-xs" disabled={busy} data-backup-restore onClick={() => void restore(b)}><RotateCcw /> Restore…</Button>
              <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" aria-label="Delete backup" title="Delete backup" disabled={busy} onClick={() => void remove(b)}><Trash2 className="size-3.5" /></Button>
            </div>
            {expanded && (
              <div className="border-t bg-muted/15 py-1 pl-9 pr-3">
                {b.files.map((f) => (
                  <div key={f.path} className="flex items-center gap-2 py-1 text-[11.5px]">
                    {f.existed ? <File className="size-3.5 shrink-0 text-muted-foreground" /> : <FilePlus2 className="size-3.5 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 shrink">{fileName(f.path)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground" title={f.path}>{shortPath(f.path)}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{f.existed ? sizeText(f.size) : "new file"}</span>
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" disabled={busy} onClick={() => void restore(b, f)}><RotateCcw className="size-3" /> Restore</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>

    <DialogFooter className="items-center">
      {!!list?.length && <Button variant="ghost" className="mr-auto text-destructive hover:text-destructive" disabled={busy} onClick={() => void clearAll()}><Trash2 /> Delete all…</Button>}
      <Button onClick={() => close(true)}>Close</Button>
    </DialogFooter>
  </>;
}
