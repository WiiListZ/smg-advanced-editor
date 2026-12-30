import * as React from "react";
import { Replace } from "lucide-react";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ObjectChooser } from "./Catalogue";
import { knownList } from "./browser";

/** Lets the person choose an object; closes with it. */
export function PickObject({ title = "Choose an object", text, kinds = null, current, action = "Use this", close }: { title?: string; text?: string; kinds?: string[] | null; current?: string; action?: string; close: (v?: any) => void }) {
  const [start] = React.useState(() => knownList().find((o) => o.name === current && (!kinds || kinds.includes(o.kind))) || null);
  return <><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{text || "Search by name, or pick a category."}</DialogDescription></DialogHeader><ObjectChooser kinds={kinds} start={start} action={action} icon={Replace} onDone={(o) => close(o)} /></>;
}
