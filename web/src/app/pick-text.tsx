// A box with a name in it: chosen from a list with readable titles, or typed freely.
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type PickOption = { value: string; title?: string; note?: string; group?: string };
/** Draws what is in it only once it comes into sight: a list can have hundreds of pictures. */
export function WhenSeen({ className, children }: { className: string; children: () => React.ReactNode }) {
  const box = React.useRef<HTMLSpanElement>(null), [seen, setSeen] = React.useState(false);
  React.useEffect(() => { if (seen) return; const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: "80px" }); o.observe(box.current!); return () => o.disconnect(); }, [seen]);
  return <span ref={box} className={className}>{seen && children()}</span>;
}
/** picture: what stands beside the name of each line. */
export function PickText({ value, options, onValue, name, none = "None", free = true, title, picture }: { picture?: (value: string) => React.ReactNode; value: string; options: PickOption[] | (() => PickOption[]); onValue: (v: string) => void; name: string; none?: string | null; free?: boolean; title?: string }) {
  const [open, setOpen] = React.useState(false), [q, setQ] = React.useState(""), list = React.useMemo(() => (open ? (typeof options === "function" ? options() : options) : []), [open, options]), text = q.trim().toLowerCase();
  const found = text ? list.filter((o) => `${o.title || ""} ${o.value} ${o.note || ""}`.toLowerCase().includes(text)) : list, groups = [...new Set(found.map((o) => o.group || ""))], pick = (v: string) => { setOpen(false); setQ(""); if (v !== value) onValue(v); }, shown = title ?? (Array.isArray(options) ? options.find((o) => o.value === value)?.title : undefined) ?? value;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><button type="button" data-field={name} aria-label={name} title={value || undefined} className="flex h-7 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-black/20 px-2 text-left text-xs hover:bg-accent/60"><span className={cn("min-w-0 flex-1 truncate", !value && "text-muted-foreground")}>{value ? shown : none ?? "Choose…"}</span><ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /></button></PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0" onKeyDown={(e) => e.stopPropagation()}>
        <Command shouldFilter={false}><CommandInput value={q} onValueChange={setQ} placeholder={free ? "Find, or type a name" : "Find"} />
          <CommandList className="max-h-72">
            {!found.length && !(free && text) && <CommandEmpty>Nothing found</CommandEmpty>}
            {none !== null && !text && <CommandItem value=" none" onSelect={() => pick("")}><span className="text-muted-foreground">{none}</span></CommandItem>}
            {free && text && !list.some((o) => o.value.toLowerCase() === text) && <CommandItem value=" typed" onSelect={() => pick(q.trim())}>Use “{q.trim()}”</CommandItem>}
            {groups.map((g) => <CommandGroup key={g} heading={g || undefined}>{found.filter((o) => (o.group || "") === g).slice(0, 120).map((o) => <CommandItem key={o.value} value={o.value} onSelect={() => pick(o.value)} className={cn(o.value === value && "bg-accent/60")}>{picture && <WhenSeen className="h-10 w-13 shrink-0 overflow-hidden rounded bg-[#1d1f23]">{() => picture(o.value)}</WhenSeen>}<span className="min-w-0 flex-1"><span className="block truncate text-xs">{o.title || o.value}</span>{(o.note || (o.title && o.title !== o.value)) && <span className="block truncate text-[10.5px] text-muted-foreground">{o.note || o.value}</span>}</span></CommandItem>)}</CommandGroup>)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
