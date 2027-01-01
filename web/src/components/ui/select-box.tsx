// The app's drop-down list (the Select of select.tsx) written like a <select>: the same <option>
// children, value and onChange (e.target.value is the chosen option's value, as a string), so a
// <select> becomes a SelectBox without changing its options or its handler. The trigger is a
// button with role "combobox"; it and each option carry data-value (tests choose by it).

import * as React from "react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "./select";

// Radix gives no item the empty value: an option with value "" is kept under this one.
const EMPTY = "\u0000none";
const encode = (value: string) => (value === "" ? EMPTY : value);
const decode = (value: string) => (value === EMPTY ? "" : value);

type Option = { value: string; label: React.ReactNode; disabled?: boolean; title?: string; group?: string };

// The options of <option> children, also inside <optgroup>, fragments and arrays (as {list.map(…)} gives them).
function readOptions(children: React.ReactNode, out: Option[] = [], group?: string) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as any;
    if (child.type === React.Fragment) { readOptions(props.children, out, group); return; }
    if (child.type === "optgroup") { readOptions(props.children, out, props.label); return; }
    if (child.type !== "option") return;
    const text = React.Children.toArray(props.children).join("");
    out.push({ value: String(props.value ?? text), label: props.children, disabled: props.disabled, title: props.title, group });
  });
  return out;
}

export type SelectBoxChange = { target: { value: string }; currentTarget: { value: string } };

export function SelectBox({ value, onChange, children, className, disabled, id, title, note, "aria-label": label }: {
  value: string | number | undefined;
  onChange?: (event: SelectBoxChange) => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  id?: string;
  title?: string;
  /** A line under the options, about the list as a whole. */
  note?: React.ReactNode;
  "aria-label"?: string;
}) {
  const options = readOptions(children);
  const current = encode(String(value ?? ""));
  const item = (option: Option) => (
    <SelectItem key={option.value} value={encode(option.value)} disabled={option.disabled} title={option.title} data-value={option.value} className="text-xs">
      {option.label}
    </SelectItem>
  );
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <Select value={current} disabled={disabled} onValueChange={(next) => {
      const chosen = decode(next);
      onChange?.({ target: { value: chosen }, currentTarget: { value: chosen } });
    }}>
      <SelectTrigger id={id} title={title} aria-label={label} data-value={decode(current)}
        className={cn("h-8 w-auto gap-1.5 bg-background px-2 text-xs", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g) => g === undefined ? options.filter((o) => !o.group).map(item) : <SelectGroup key={g}><SelectLabel>{g}</SelectLabel>{options.filter((o) => o.group === g).map(item)}</SelectGroup>)}
        {note && <div data-note className="mt-1 w-max max-w-[230px] cursor-default border-t px-2 pb-1 pt-1.5 text-[11px] leading-snug text-muted-foreground">{note}</div>}
      </SelectContent>
    </Select>
  );
}
