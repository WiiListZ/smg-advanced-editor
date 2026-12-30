// A box with a name in it: chosen from a list with readable titles, or typed freely.
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type PickOption = { value: string; title?: string; note?: string; group?: string };
export function PickText({ value, options, onValue, name, none = "None", free = true, title }: { value: string; options: PickOption[] | (() => PickOption[]); onValue: (v: string) => void; name: string; none?: string | null; free?: boolean; title?: string }) {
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
            {groups.map((g) => <CommandGroup key={g} heading={g || undefined}>{found.filter((o) => (o.group || "") === g).slice(0, 120).map((o) => <CommandItem key={o.value} value={o.value} onSelect={() => pick(o.value)} className={cn(o.value === value && "bg-accent/60")}><span className="min-w-0 flex-1"><span className="block truncate text-xs">{o.title || o.value}</span>{(o.note || (o.title && o.title !== o.value)) && <span className="block truncate text-[10.5px] text-muted-foreground">{o.note || o.value}</span>}</span></CommandItem>)}</CommandGroup>)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
