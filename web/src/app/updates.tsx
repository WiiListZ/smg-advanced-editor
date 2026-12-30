// New versions of the editor, from its releases on GitHub. It asks before it downloads one, and again before it
// restarts to install it. Only the main window looks for them, and only the built program can replace itself.
import * as React from "react";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "../../js/api.js";
import packageJson from "../../../package.json" with { type: "json" };
import { dialogs } from "./dialogs-store";
import { ed } from "./editor";
import { Markdown, markdownSummary } from "./markdown";

export const APP_VERSION = packageJson.version;
export const REPO_URL = "https://github.com/WiiListZ/smg-advanced-editor";
/** A new issue, with the version already filled in. */
export const reportProblem = () => void api.openUrl(`${REPO_URL}/issues/new?body=${encodeURIComponent(`**What happened**\n\n\n**Steps to reproduce**\n1. \n\n**Editor version:** ${ed.info.version || APP_VERSION}\n`)}`);
export type ReleaseNotes = { version: string; title?: string; notes: string; url?: string };
type Found = { supported?: boolean; available?: boolean; version?: string; title?: string; notes?: string; url?: string };
const words = (e: any) => e?.message || String(e), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Updates {
  found: Found | null = null; phase: "idle" | "checking" | "offered" | "downloading" | "ready" | "installing" | "error" = "idle"; error = "";
  /** How much is downloaded, 0 to 1. */ progress = 0;
  /** The notes of the running version, when it was installed from here. */ installed: ReleaseNotes | null = null;
  private listeners = new Set<() => void>(); private verified = ""; private started = false; version = 0;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private set(patch: Partial<Updates>) { Object.assign(this, patch); this.version++; for (const fn of this.listeners) fn(); }
  get busy() { return ["checking", "downloading", "installing"].includes(this.phase); }
  get notes(): ReleaseNotes { const f = this.found; return { version: f?.version || "", title: f?.title, notes: f?.notes || "", url: f?.url }; }

  /** When the main window opens. The first start after an update shows once what is new. */
  async start() {
    if (this.started || ed.solo) return; this.started = true;
    try { const n = await api.installedNotes(); if (n.available) { this.set({ installed: n }); if (n.show) { await dialogs.open("releaseNotes", { ...n, updated: true }); await api.markNotesShown(); } } } catch (e) { console.warn("Release notes", e); }
    await this.check();
  }
  /** ask: also asks what to do with what it finds. */
  async check(ask = true) {
    if (this.busy) return; this.set({ phase: "checking", error: "", progress: 0 });
    try { const found = await api.checkUpdates(); this.set({ found, phase: !found.available ? "idle" : this.verified === found.version ? "ready" : "offered" }); } catch (e) { this.set({ error: words(e), phase: "error" }); return; }
    if (!ask || !this.found?.available) return; if (this.phase === "ready") { await this.askRestart(); return; }
    if (await dialogs.open("updateOffer", this.notes)) await this.download();
  }
  async download() {
    if (this.busy) return; this.set({ phase: "downloading", error: "", progress: 0 });
    try {
      let now = await api.downloadUpdate(); while (now.phase === "downloading") { this.set({ progress: now.total ? now.received / now.total : 0 }); await wait(500); now = await api.updateProgress(); }
      if (now.phase !== "ready") throw new Error(now.error || "The download did not finish"); this.verified = now.version || this.found?.version || ""; this.set({ progress: 1, phase: "ready" });
    } catch (e) { this.set({ error: words(e), phase: "error" }); return; }
    await this.askRestart();
  }
  private async askRestart() { if (await dialogs.confirm({ title: `Update ${this.found?.version} is ready to install`, description: "The download is complete and verified. Restart to install it. Any unsaved changes will be asked to save first.", confirmLabel: "Restart & install update", cancelLabel: "Later" })) await this.restart(); }
  async restart() {
    if (!(window as any).__winctl) { toast.error("Open the editor in its own window to install the update"); return; }
    if (ed.busy) { toast.error("The editor is still working", { description: "Install the update when it is done." }); return; }
    try { if (!(await dialogs.mayClose()) || !(await ed.mayLeave())) return; this.set({ phase: "installing" }); await api.applyUpdate(); await ed.windowAction("close"); } catch (e) { this.set({ phase: "ready" }); toast.error("The update could not be installed", { description: words(e) }); }
  }
  /** The notes of the running version: kept from the update, or read from GitHub. */
  async showNotes() {
    const action = { label: "All releases", onClick: () => void api.openUrl(`${REPO_URL}/releases`) };
    try { const n = await api.versionNotes(); if (n.available) void dialogs.open("releaseNotes", n); else toast.info(`No release notes for version ${ed.info.version}`, { action }); } catch (e) { toast.error("The release notes could not be read", { description: words(e), action }); }
  }
}
export const updates = new Updates();
export const useUpdates = () => { React.useSyncExternalStore(updates.subscribe, () => updates.version); return updates; };

/** The state of the updates from GitHub Releases with its buttons: Help › About and Settings. */
export function UpdateControls() {
  const u = useUpdates(), v = u.found?.version, percent = `${Math.floor(u.progress * 100)}%`;
  if (ed.solo) return <div className="flex flex-col items-start gap-2.5 text-xs" data-update-controls={u.phase}>
    <span className="font-semibold">Updates from GitHub Releases</span>
    <p className="m-0 text-muted-foreground">Updates are checked and installed from the main window.</p>
  </div>;
  return <div className="flex flex-col items-start gap-2.5 text-xs" data-update-controls={u.phase}>
    <div className="flex w-full items-center justify-between gap-2">
      <span className="font-semibold">Updates from GitHub Releases</span>
      <Button size="sm" variant="secondary" className="shrink-0" onClick={() => void u.check(false)} disabled={u.busy}><RefreshCw /> Check for updates</Button>
    </div>
    {u.phase === "checking" ? <p className="m-0 text-muted-foreground">Checking for updates…</p>
      : u.phase === "downloading" ? <p className="m-0 text-muted-foreground">Downloading update {v}… {percent}</p>
      : u.phase === "installing" ? <p className="m-0 text-muted-foreground">Installing update {v}…</p>
      : u.found?.available ? <>
        <p className="m-0">Version {v} {u.phase === "ready" ? "is ready to install." : "is available."}</p>
        {u.phase === "error" && <p className="m-0 text-destructive">Download failed: {u.error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void (u.phase === "ready" ? u.restart() : u.download())}>{u.phase === "ready" ? "Restart & install update" : u.phase === "error" ? "Retry update" : "Download update"}</Button>
          <Button size="sm" variant="secondary" onClick={() => void dialogs.open("releaseNotes", u.notes)}>Release notes</Button>
        </div>
      </>
      : u.phase === "error" ? <p className="m-0 text-muted-foreground">Could not check: {u.error}</p>
      : !u.found ? <p className="m-0 text-muted-foreground">Checking for updates…</p>
      : <p className="m-0 text-muted-foreground">{u.found.supported ? "You have the latest release." : "Updates are available in the built Windows executable."}</p>}
    {u.installed && <Button size="sm" variant="secondary" onClick={() => void dialogs.open("releaseNotes", u.installed)}>What's new in {u.installed.version}</Button>}
  </div>;
}
export function ReleaseNotesDialog({ close, version, title, notes, url, updated }: ReleaseNotes & { updated?: boolean; close: (v?: any) => void }) {
  return <>
    <DialogHeader><DialogTitle>What's new in version {version}</DialogTitle><DialogDescription>{updated ? `SMG Advanced Editor was updated to version ${version}.` : title || "Release notes from GitHub."}</DialogDescription></DialogHeader>
    <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2" data-release-notes={version}><Markdown text={notes || "No release notes."} /></div>
    <DialogFooter>{url && <Button variant="secondary" onClick={() => void api.openUrl(url)}><ExternalLink />View on GitHub</Button>}<Button onClick={() => close(true)}>Close</Button></DialogFooter>
  </>;
}
export function UpdateOffer({ close, version, notes }: ReleaseNotes & { close: (v?: any) => void }) {
  return <>
    <DialogHeader><DialogTitle>Update to version {version}?</DialogTitle><DialogDescription>The editor downloads the new version and checks it. You choose when to restart and install it.</DialogDescription></DialogHeader>
    <div className="min-h-0 flex-1 overflow-y-auto rounded-md border p-3" data-update-offer={version}><Markdown text={notes || "No release notes."} /></div>
    <DialogFooter><Button variant="secondary" onClick={() => close(null)}>Later</Button><Button onClick={() => close(true)}><Download />Download update</Button></DialogFooter>
  </>;
}
/** A line under the title bar while a new version is there. */
export function UpdateBar() {
  const u = useUpdates(); React.useEffect(() => { void updates.start(); }, []); if (!u.found?.available || u.phase === "checking") return null; const text = u.phase === "error" ? u.error : markdownSummary(u.found.notes || "");
  return <div data-update-bar={u.phase} className="flex shrink-0 items-center gap-3 border-b bg-sidebar px-4 py-1.5 text-xs">
    <Download className="size-4 shrink-0 text-muted-foreground" />
    <span className="shrink-0 font-semibold">Version {u.found.version}{{ offered: " is available", downloading: `, downloading ${Math.floor(u.progress * 100)}%`, installing: ", installing", ready: ", ready to install", error: ", not downloaded" }[u.phase as string] || ""}</span>
    <span className={u.phase === "error" ? "min-w-0 flex-1 truncate text-destructive" : "min-w-0 flex-1 truncate text-muted-foreground"}>{text}</span>
    <Button size="sm" variant="ghost" className="h-7 shrink-0 text-xs" onClick={() => void dialogs.open("releaseNotes", u.notes)}>Release notes</Button>
    {!u.busy && <Button size="sm" variant="secondary" className="h-7 shrink-0 text-xs" onClick={() => void (u.phase === "ready" ? u.restart() : u.download())}>{u.phase === "ready" ? "Restart & install update" : u.phase === "error" ? "Retry update" : "Download update"}</Button>}
  </div>;
}
