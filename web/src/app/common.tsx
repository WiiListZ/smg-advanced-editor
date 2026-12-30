import * as React from "react";
import { Bug, Box, Boxes, Clapperboard, Flag, Info, Link2, MapPin, MoveDown, Package, Replace, Route, Ship, Video, Volume2, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

export const KIND_ICON: Record<string, LucideIcon> = {
  object: Package, mappart: Ship, child: Link2, gravity: MoveDown, area: Box, camarea: Video, start: Flag, path: Route, point: Route, pos: MapPin, demo: Clapperboard, sound: Volume2, zone: Boxes, debug: Bug, change: Replace,
};

// Wraps any element in a tooltip with a title, an explanation and an optional shortcut.
// `wrap` puts the tooltip on a wrapper span: needed for Radix elements that use their own
// data-state (tabs, toggles), otherwise the tooltip's data-state would replace it.
// Tooltips close on any click. Menus and lists suppress them; inside a dialog, only controls in
// the top dialog can show one (so a tooltip from a covered window cannot appear above it).
const popupOpen = (trigger: Element | null) => {
  if (document.querySelector("[role=listbox], [role=menu]")) return true;
  const dialogs = [...document.querySelectorAll('[role=dialog]:not([data-state="closed"]), [role=alertdialog]:not([data-state="closed"])')];
  const top = dialogs[dialogs.length - 1];
  return !!top && trigger?.closest("[role=dialog], [role=alertdialog]") !== top;
};

// A tooltip opens on focus only while the user moves through controls with Tab. Focus given by the
// app (a dialog focusing its first control when it opens, or the button that opened it when it
// closes) would otherwise show a tooltip nobody asked for.
let tabbing = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", (e) => { tabbing = e.key === "Tab"; }, true);
  window.addEventListener("pointerdown", () => { tabbing = false; }, true);
}
const wanted = (trigger: Element | null) => !!trigger && (tabbing || trigger.matches(":hover"));

export function Hint({ title, text, shortcut, side, wrap, hoverable = true, children }: { title?: string; text?: string; shortcut?: string; side?: "top" | "bottom" | "left" | "right"; wrap?: boolean; hoverable?: boolean; children: React.ReactElement }) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<React.ElementRef<typeof TooltipTrigger>>(null);
  const content = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const popups = new MutationObserver(() => { if (popupOpen(trigger.current)) close(); });
    popups.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "data-state"] });
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", close, true);
    // Radix closes a tooltip on the first mouse move after leaving it: a pointer that jumps off and
    // stops, or goes out of the window, would leave it there. One opened with Tab stays with the focus.
    const byKeyboard = tabbing;
    let away = 0;
    const watch = byKeyboard ? 0 : window.setInterval(() => {
      away = trigger.current?.matches(":hover") || content.current?.matches(":hover") ? 0 : away + 1;
      if (away >= 3) close();
    }, 150);
    return () => { window.clearInterval(watch); popups.disconnect(); window.removeEventListener("pointerdown", close, true); window.removeEventListener("keydown", close, true); };
  }, [open]);
  if (!title && !text) return children;
  return (
    <Tooltip open={open} disableHoverableContent={!hoverable} onOpenChange={(o) => setOpen(o && !popupOpen(trigger.current) && wanted(trigger.current))}>
      <TooltipTrigger ref={trigger} asChild>{wrap ? <span className="inline-flex max-w-full">{children}</span> : children}</TooltipTrigger>
      <TooltipContent ref={content} side={side} style={!hoverable ? { pointerEvents: "none" } : undefined}>
        {title && (
          <div className="mb-0.5 flex items-center justify-between gap-3 font-semibold text-foreground">
            {title}
            {shortcut && <Kbd>{shortcut}</Kbd>}
          </div>
        )}
        {text && <div className="text-muted-foreground">{text}</div>}
      </TooltipContent>
    </Tooltip>
  );
}

export function InfoTip({ title, text, className }: { title?: string; text: string; className?: string }) {
  return (
    <Hint title={title} text={text}>
      <Info className={cn("size-3.5 cursor-help text-muted-foreground/70 hover:text-foreground", className)} />
    </Hint>
  );
}

export function SectionTitle({ children, className, action }: { children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <div className={cn("mb-2 mt-4 flex items-center gap-2 text-xs font-semibold text-foreground first:mt-0", className)}>
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

/** The header of a panel: small icon, bold title, what it is on the right. */
export function PanelHead({ icon: Icon, title, type, children, className }: { icon?: LucideIcon; title: React.ReactNode; type?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-9 shrink-0 items-center gap-2 border-b px-3 text-[13px]", className)}>
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
      {type && <span className="shrink-0 text-xs text-muted-foreground">{type}</span>}
      {children}
    </div>
  );
}
/** Label, control and explanation of one value. */
export function Row({ label, text, children, changed, wide }: { label: React.ReactNode; text?: string; children: React.ReactNode; changed?: boolean; wide?: boolean }) {
  return (
    <div className={cn("grid min-h-8 items-center gap-x-2 py-0.5", wide ? "grid-cols-1" : "grid-cols-[minmax(0,44%)_minmax(0,1fr)]")}>
      <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><span className={cn("truncate", changed && "text-foreground")} title={typeof label === "string" ? label : undefined}>{label}</span>{text && <InfoTip title={typeof label === "string" ? label : undefined} text={text} className="size-3 shrink-0" />}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
export function Empty({ icon: Icon, title, text, children }: { icon?: LucideIcon; title: string; text?: string; children?: React.ReactNode }) {
  return <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 p-6 text-center">{Icon && <Icon className="size-7 text-muted-foreground/60" />}<div className="text-[13px] font-medium">{title}</div>{text && <p className="m-0 max-w-sm text-xs leading-relaxed text-muted-foreground">{text}</p>}{children}</div>;
}
/** A number of bytes, short enough to read. */
export const sizeText = (n: number) => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`);
/** Runs an async job when its inputs change; the last result stays until the next one is ready. */
export function useJob<T>(job: () => Promise<T>, deps: unknown[]): { value: T | null; error: string | null; busy: boolean } {
  const [state, set] = React.useState<{ value: T | null; error: string | null; busy: boolean }>({ value: null, error: null, busy: true });
  React.useEffect(() => { let live = true; set((s) => ({ ...s, busy: true })); job().then((value) => { if (live) set({ value, error: null, busy: false }); }, (e) => { if (live) { console.error(e); set({ value: null, error: String(e?.message || e), busy: false }); } }); return () => { live = false; }; }, deps);
  return state;
}
