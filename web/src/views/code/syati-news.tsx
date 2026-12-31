// What was downloaded from Syati, its headers and the names of the game's code, goes on changing on its page.
// Here is said when it has, and the files that are different are taken over.
import * as React from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { withBackup, api } from "../../../js/api.js";
import { setSyati, syati, syatiFiles } from "./make-code";

interface News { sha: string; date: string; files: { path: string; there: boolean }[]; clone: boolean; own: boolean }
const day = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), many = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;
let asked: { key: string; news: Promise<News | null> } | null = null;
/** What is different on the page of Syati, or null: nothing, nothing downloaded yet, or no connection. again: also when it was asked today. */
export function syatiNews(again = false): Promise<News | null> {
  const key = `${syati().folder}|${syatiFiles.stamp}`; if (!again && asked?.key === key) return asked.news;
  const news = (api.syati.newer(syati().folder, again) as Promise<News | null>).then((n) => (n?.files.length ? n : null)); asked = { key, news: news.catch(() => null) }; return again ? news : asked.news;
}
/** Asks and then does it. why: what made it necessary. → whether the files are new now */
export async function updateSyati(why = "", again = false): Promise<boolean> {
  const n = await syatiNews(again); if (!n || n.clone) return false; const names = n.files.filter((f) => f.path.startsWith("symbols/")).length, rest = n.files.filter((f) => !f.path.startsWith("symbols/")), some = rest.slice(0, 4).map((f) => f.path.split("/").pop());
  const what = [rest.length > 0 && `${many(rest.length)} with headers (${some.join(", ")}${rest.length > some.length ? ` and ${rest.length - some.length} more` : ""})`, names > 0 && `${names} ${names === 1 ? "list" : "lists"} with the names of the game's code`].filter(Boolean).join(" and ");
  if (!(await dialogs.confirm({ title: "Update Syati?", description: `${why ? `${why}\n\n` : ""}Its page has changes up to ${day(n.date)}. Different from yours: ${what}. Only these are written${n.own ? "" : ` in ${syati().folder}, with a copy of the old ones in the backups. If you changed one of them yourself, it becomes the one of the page`}.`, confirmLabel: "Update" }))) return false;
  const id = toast.loading("Updating Syati"); try { await withBackup("Update Syati", () => api.syati.update(syati().folder)); } finally { toast.dismiss(id); } syatiFiles.stamp++; ed.notify(); toast.success("Syati is up to date", { description: `As of ${day(n.date)}.` }); return true;
}
export function useSyatiNews(on = true) { useEditor(); const key = `${syati().folder}|${syatiFiles.stamp}`, [news, set] = React.useState<News | null>(null); React.useEffect(() => { set(null); if (!on) return; let live = true; void syatiNews().then((n) => { if (live) set(n); }); return () => { live = false; }; }, [key, on]); return news; }
/** One line, only when there is something newer. "Not now" lasts until Syati changes again. */
export function SyatiNews({ on = true, className, after }: { on?: boolean; className?: string; after?: () => void }) {
  const n = useSyatiNews(on), [busy, setBusy] = React.useState(false); if (!n || (syati() as any).skip === n.sha) return null;
  return <div data-syati-news className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}><span className="min-w-0 flex-1">{n.clone ? `Syati has changes of ${day(n.date)}. Its folder is kept with git: run git pull there.` : `Syati has changes of ${day(n.date)} that are not here yet, in ${many(n.files.length)}.`}</span>
    <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => void setSyati({ skip: n.sha } as any)}>Not now</Button>
    {!n.clone && <Button size="sm" variant="secondary" className="h-6 text-xs" data-syati-update disabled={busy} onClick={async () => { setBusy(true); try { if (await updateSyati()) after?.(); } catch (e) { ed.fail("Syati was not updated", e); } setBusy(false); }}><RefreshCw className={cn(busy && "animate-spin")} />Update…</Button>}</div>;
}
