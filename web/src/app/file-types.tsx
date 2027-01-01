// The setting for the files of the game in Windows: a double click opens them here, and "Open with" has the editor.
import * as React from "react";
import { FileCheck2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ed } from "./editor";
import { api } from "../../js/api.js";

interface State { available: boolean; on: boolean; taken: string[]; all?: string[] }
export function FileTypes() {
  const [s, setS] = React.useState<State | null>(null), [busy, setBusy] = React.useState(false); React.useEffect(() => { void api.fileTypes().then(setS, () => setS({ available: false, on: false, taken: [] })); }, []);
  if (!s) return null; if (!s.available) return <span className="text-xs text-muted-foreground" data-file-types="none">Only in SMGAdvancedEditor.exe</span>;
  const turn = async (on: boolean) => {
    setBusy(true); try { const now = await api.setFileTypes(on, true) as State; setS(now); toast.success(now.on ? "Files of the game open with this editor" : "Association removed", now.on ? { description: now.taken.length ? `Windows still opens ${now.taken.join(", ")} with another program: right-click one of them › Open with › SMG Advanced Editor › Always.` : `Double-click any of them in Explorer: ${(now.all || []).join(", ")}.`, duration: 12000 } : { description: "What opened them before does so again." }); } catch (e) { ed.fail("The association was not changed", e); } setBusy(false);
  };
  return <Button variant="secondary" size="sm" className="w-full" title={s.all?.join("  ")} data-file-types={s.on ? "on" : "off"} disabled={busy} onClick={() => void turn(!s.on)}><FileCheck2 />{s.on ? "Remove association" : "Associate game files"}</Button>;
}
