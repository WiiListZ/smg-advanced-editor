// The right-click menu: a list of actions at a point of the window.
import * as React from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Action } from "./context-actions";

export function MenuAt({ at, items, onClose, children }: { at: { x: number; y: number } | null; items: Action[]; onClose: () => void; children?: React.ReactNode }) {
  if (!at) return null;
  return (
    <DropdownMenu key={`${at.x},${at.y}`} open modal={false} onOpenChange={(o) => !o && onClose()}>
      <DropdownMenuTrigger asChild><span aria-hidden className="pointer-events-none fixed size-0" style={{ left: at.x, top: at.y }} /></DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom" sideOffset={2} className="w-auto min-w-60 max-w-96" onCloseAutoFocus={(e) => e.preventDefault()} data-context-menu>
        {children}
        {items.map((a, i) => a.separator ? <DropdownMenuSeparator key={i} /> : <DropdownMenuItem key={i} disabled={a.disabled} className={a.destructive ? "text-destructive focus:text-destructive" : undefined} onSelect={() => { onClose(); a.onSelect?.(); }}>{a.icon && <a.icon />}<span className="truncate">{a.label}</span>{a.shortcut && <DropdownMenuShortcut>{a.shortcut}</DropdownMenuShortcut>}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
