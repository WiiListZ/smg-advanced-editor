// Any BCSV table of the game, edited like a spreadsheet, with what every column means beside it.
import * as React from "react";
import { ArrowDown, ArrowDownAZ, ArrowUp, ArrowUpAZ, ChevronDown, ChevronRight, Columns3, Copy, FileArchive, FileDown, FileUp, PanelRight, Plus, RotateCcw, Search, Table2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Separator } from "@/components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { api, disk } from "../../js/api.js";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Empty, Hint, useJob } from "@/app/common";
import { Choice, FieldRow, Flag, ScrubNumber, TextValue } from "@/app/fields";
import { VirtualRows } from "@/app/virtual-rows";
import { addColumn, emptyValue, newRow, removeColumn, tableFromCSV, tableToCSV, T_FLOAT, T_STRING, T_STRING_INLINE, TYPE_LABEL } from "../../js/formats/bcsv.js";
import { fieldInfo } from "../../js/data/fields.js";
import { COLUMNS, GAME_TABLES, tableNote } from "../../js/data/table-notes.js";
import { zoneTitle } from "../../js/core/names.js";
import { Archive } from "../../js/core/game.js";

export const isTable = (p: string) => /\.(bcsv|tbl|banmt|bcam)$/i.test(p) || /(^|\/)jmp\//i.test(p);
const isText = (f: any) => f.type === T_STRING || f.type === T_STRING_INLINE;
/** Label, explanation and choices of a column. */
export function columnInfo(name: string): { label: string; text: string; options?: [any, string][]; type?: string } {
  const own = (COLUMNS as any)[name]; if (own) return { label: own[0], text: own[1], options: own[2] };
  const f = fieldInfo(name) as any; return { label: f.label, text: f.text, options: f.type === "choice" ? f.options : undefined, type: f.type };
}

// ---- The list on the left ----------------------------------------------------------------------
type Line = { key: string; depth: number; title: string; /** Its name in the files, when the title is another. */ code?: string; sub?: string; path?: string; inner?: string; open?: boolean; toggle?: string; changed?: boolean };
const contents = new WeakMap<object, Map<string, string[]>>();
function useContents(path: string | null) {
  const store = contents.get(ed.game) || contents.set(ed.game, new Map()).get(ed.game)!; const [, again] = React.useState(0);
  const read = React.useCallback(async (p: string) => { if (store.has(p)) return; const a = await ed.game.peek(p).catch(() => null); store.set(p, (a?.files || []).map((f: any) => f.path).filter(isTable)); again((n) => n + 1); }, [store]);
  React.useEffect(() => { if (path) void read(path); }, [path, read]);
  return { store, read };
}
function TableList({ now }: { now: { path: string; inner: string } | null }) {
  const [q, setQ] = React.useState(""), [open, setOpen] = React.useState<Set<string>>(() => new Set(["game", "galaxy"])), { store, read } = useContents(now?.path || null);
  const { value: archives } = useJob<string[]>(async () => (await ed.game.list("", true)).filter((f: any) => !f.dir && /\.arc$/i.test(f.path) && !/^(LayoutData|HomeButton2|ModuleData|MovieData|DemoData)\//i.test(f.path)).map((f: any) => f.path), [ed.game, ed.previewStamp]);
  const have = React.useMemo(() => new Set((archives || []).map((p) => p.toLowerCase())), [archives]), text = q.trim().toLowerCase(), hit = (...s: (string | undefined)[]) => !text || text.split(/\s+/).every((w) => s.some((x) => x?.toLowerCase().includes(w)));
  const bare = (p: string) => p.split("/").pop()!.replace(/\.(arc|bcsv|tbl|banmt|bcam)$/i, ""), layer = (p: string) => { const m = /\/(common|layer[a-p])\//i.exec(p); return m ? ` · ${/^c/i.test(m[1]) ? "Always" : `Layer ${m[1].slice(-1).toUpperCase()}`}` : ""; }, named = (title: string, file: string) => (title === bare(file) || title === file.split("/").pop() ? { title } : { title, code: bare(file) }), table = (key: string, depth: number, path: string, inner: string): Line => ({ key: `${key}|${path}|${inner}`, depth, ...named(`${tableNote(inner, path, ed.game.id)?.[0] || bare(inner)}${layer(inner)}`, inner), sub: `${path} · ${inner}`, path, inner });
  const toggle = (key: string, path?: string) => { const id = key.toLowerCase(), n = new Set(open); if (n.has(id)) n.delete(id); else { n.add(id); if (path) void read(path); } setOpen(n); };
  const lines: Line[] = [], group = (id: string, title: string, sub: string, fill: () => Line[], code?: string) => { const list = fill(); if (text && !list.length) return; const on = open.has(id) || !!text; lines.push({ key: id, depth: 0, title, code, sub, open: on, toggle: id }); if (on) lines.push(...list); };
  const archive = (id: string, path: string, title: string): Line[] => { const key = `${id}|${path}`, on = open.has(key.toLowerCase()); return [{ key, depth: 1, ...named(title, path), sub: path, open: on, toggle: key, path }, ...(on ? (store.get(path) || []).map((inner) => table(id, 2, path, inner)) : [])]; };
  /** A file of StageData: the galaxy or the zone, and which part of it. */
  const stageTitle = (p: string) => { const [folder, file] = p.slice(10).split("/"), name = file ? folder : bare(p), part = file ? bare(file).slice(folder.length) : ""; return `${ed.stages?.galaxies.some((g: any) => g.name === name) ? ed.galaxyTitle(name) : zoneTitle(name)}${part ? ` · ${part}` : ""}`; };
  group("game", "Whole game", "", () => (GAME_TABLES as any)[ed.game.id].filter((t: any) => have.has(t[0].toLowerCase()) && hit(t[1], t[2], t[3])).map((t: any) => table("game", 1, t[0], t[1])));
  if (ed.stage) group("galaxy", ed.galaxyTitle(ed.stage.name), "Open galaxy", () => [...ed.stage.zones.values()].flatMap((z: any) => Object.entries(z.archives).filter(([, d]: any) => d).map(([part, d]: any) => ({ z, part, d }))).filter(({ z, part, d }: any) => hit(zoneTitle(z.name), part, d.path)).flatMap(({ z, part, d }: any) => archive("galaxy", d.path, `${zoneTitle(z.name)} · ${part}`)), ed.stage.name);
  group("objects", "Objects", "ObjectData", () => (archives || []).filter((p) => /^ObjectData\//i.test(p) && hit(p, ed.objectTitle(p.slice(11, -4)))).flatMap((p) => archive("objects", p, ed.objectTitle(p.slice(11, -4)))));
  group("stages", "Galaxies and zones", "StageData", () => (archives || []).filter((p) => /^StageData\//i.test(p) && hit(p, stageTitle(p))).flatMap((p) => archive("stages", p, stageTitle(p))));
  group("others", "Other archives", "", () => (archives || []).filter((p) => !/^(ObjectData|StageData)\//i.test(p) && hit(p)).flatMap((p) => archive("others", p, bare(p))));
  // The same table can be in more than one group: the row that was clicked is the one marked. A table opened from elsewhere is looked for, and its archive is opened where it is.
  const [picked, setPicked] = React.useState<string | null>(null), id = now ? `|${now.path}|${now.inner}`.toLowerCase() : null, chosen = id && picked?.toLowerCase().endsWith(id) ? picked : null;
  React.useEffect(() => {
    if (!now || !id || chosen) return; const same = (p: string) => p.toLowerCase() === now.path.toLowerCase(), known = (GAME_TABLES as any)[ed.game.id].some((t: any) => same(t[0]) && t[1].toLowerCase() === now.inner.toLowerCase());
    const where = known ? "game" : ed.stage && [...ed.stage.zones.values()].some((z: any) => Object.values(z.archives).some((d: any) => d && same(d.path))) ? "galaxy" : /^ObjectData\//i.test(now.path) ? "objects" : /^StageData\//i.test(now.path) ? "stages" : "others"; setPicked(`${where}|${now.path}|${now.inner}`); setOpen((o) => new Set([...o, where, ...(known ? [] : [`${where}|${now.path}`.toLowerCase()])])); void read(now.path);
  }, [id, chosen]);
  const mark = lines.findIndex((l) => l.inner && l.key.toLowerCase() === chosen?.toLowerCase());
  return (
    <aside className="flex h-full flex-col">
      <div className="shrink-0 border-b p-2"><div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a table or an archive" aria-label="Find a table" className="h-8 pl-8 text-xs" /></div></div>
      <VirtualRows items={lines} rowHeight={26} resetKey={text} show={text ? -1 : mark} showKey={chosen} row={(l) => {
        const on = lines[mark] === l, own = l.path && !l.inner && ed.game.modFiles.has(l.path.toLowerCase());
        return <button key={l.key} type="button" data-table={l.inner ? `${l.path}|${l.inner}` : undefined} data-archive={!l.inner ? l.path : undefined} title={l.sub} onClick={() => (l.inner ? (setPicked(l.key), (ed.tableTarget = { path: l.path!, inner: l.inner }), ed.notify()) : toggle(l.toggle!, l.path))} style={{ paddingLeft: 6 + l.depth * 14 }} aria-current={on || undefined} className={cn("flex h-[26px] w-full cursor-pointer items-center gap-1.5 rounded pr-2 text-left text-xs", on ? "bg-accent" : "hover:bg-accent/40", l.depth === 0 && "font-semibold")}>
          {l.inner ? <Table2 className="size-3.5 shrink-0 text-muted-foreground" /> : l.open ? <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
          {l.depth === 1 && !l.inner && <FileArchive className="size-3.5 shrink-0 text-muted-foreground" />}<span className="min-w-0 flex-1 truncate">{l.title}{l.code && <span className="font-normal text-muted-foreground"> ({l.code})</span>}</span>{own && <span title="Changed by you" className="size-1.5 shrink-0 rounded-full bg-sky-400" />}{l.open && l.path && !store.get(l.path)?.length && <span className="shrink-0 text-[10.5px] font-normal text-muted-foreground">{store.has(l.path) ? "no tables" : "…"}</span>}
        </button>;
      }} />
    </aside>
  );
}

// ---- The grid ----------------------------------------------------------------------------------
type Cell = { r: number; c: number };
const ROW = 27, shown = (f: any, v: any) => (f.type === T_FLOAT ? String(Number(Number(v ?? 0).toFixed(4))) : String(v ?? ""));
function parse(f: any, raw: string) { if (isText(f)) return raw; const n = Number(raw.trim().replace(",", ".") || 0); if (!Number.isFinite(n)) return undefined; return f.type === T_FLOAT ? n : Math.trunc(n); }
function widthOf(f: any, rows: any[]) { const head = columnInfo(f.name).label.length * 6.6 + 30; let most = 0; const step = Math.max(1, Math.floor(rows.length / 60)); for (let i = 0; i < rows.length; i += step) { const s = shown(f, rows[i][f.name]); let w = 0; for (const ch of s) w += ch.charCodeAt(0) > 0x2e80 ? 12 : 6.7; most = Math.max(most, w); } return Math.round(Math.min(280, Math.max(56, head, most + 18))); }

function Grid({ table, rows, cur, anchor, setCur, edit, sort, setSort, widths, setWidths, onColumn }: { table: any; rows: any[]; cur: Cell; anchor: Cell; setCur: (c: Cell, extend?: boolean) => void; edit: (label: string, fn: () => void) => void; sort: { name: string; dir: 1 | -1 } | null; setSort: (s: any) => void; widths: number[]; setWidths: (w: Record<string, number>) => void; onColumn: (action: string, f: any) => void }) {
  const box = React.useRef<HTMLDivElement>(null), [view, setView] = React.useState({ top: 0, left: 0, h: 600, w: 900 }), [draft, setDraft] = React.useState<string | null>(null), fields = table.fields, input = React.useRef<HTMLInputElement>(null);
  const lefts = React.useMemo(() => { let x = 46; return widths.map((w) => { const at = x; x += w; return at; }); }, [widths]), total = (lefts.at(-1) || 46) + (widths.at(-1) || 0);
  React.useLayoutEffect(() => { const el = box.current!; const m = () => setView({ top: el.scrollTop, left: el.scrollLeft, h: el.clientHeight, w: el.clientWidth }); m(); const o = new ResizeObserver(m); o.observe(el); return () => o.disconnect(); }, []);
  const r0 = Math.min(cur.r, anchor.r), r1 = Math.max(cur.r, anchor.r), c0 = Math.min(cur.c, anchor.c), c1 = Math.max(cur.c, anchor.c), multi = r0 !== r1 || c0 !== c1;
  // The chosen cell stays in sight.
  React.useEffect(() => { const el = box.current; if (!el || lefts[cur.c] === undefined) return; const y = cur.r * ROW, x = lefts[cur.c], w = widths[cur.c]; if (y < el.scrollTop) el.scrollTop = y; else if (y + ROW > el.scrollTop + el.clientHeight - ROW) el.scrollTop = y + ROW * 2 - el.clientHeight; if (x - 46 < el.scrollLeft) el.scrollLeft = x - 46; else if (x + w > el.scrollLeft + el.clientWidth) el.scrollLeft = x + w - el.clientWidth; }, [cur.r, cur.c]);
  React.useEffect(() => { if (draft !== null) { input.current?.focus(); } }, [draft !== null]);
  const go = (dr: number, dc: number, extend = false) => setCur({ r: Math.max(0, Math.min(rows.length - 1, cur.r + dr)), c: Math.max(0, Math.min(fields.length - 1, cur.c + dc)) }, extend);
  const commit = (dr = 0, dc = 0) => { if (draft !== null) { const f = fields[cur.c], v = parse(f, draft), row = rows[cur.r]; setDraft(null); if (v === undefined) toast.error(`"${draft}" is not a number`); else if (row && v !== row[f.name]) edit(`Change ${columnInfo(f.name).label}`, () => { row[f.name] = v; }); } box.current?.focus(); if (dr || dc) go(dr, dc); };
  const block = () => rows.slice(r0, r1 + 1).map((r) => fields.slice(c0, c1 + 1).map((f: any) => shown(f, r[f.name])).join("\t")).join("\r\n");
  const paste = (text: string) => {
    const lines = text.replace(/\r?\n$/, "").split(/\r?\n/).map((l) => l.split("\t")); if (!lines.length) return; const one = lines.length === 1 && lines[0].length === 1; let bad = 0;
    edit(one && !multi ? "Paste a value" : "Paste cells", () => { const h = one ? r1 - r0 + 1 : lines.length, w = one ? c1 - c0 + 1 : Math.max(...lines.map((l) => l.length)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const row = rows[r0 + y], f = fields[c0 + x], raw = one ? lines[0][0] : lines[y][x]; if (!row || !f || raw === undefined) continue; const v = parse(f, raw); if (v === undefined) bad++; else row[f.name] = v; } });
    if (bad) toast.error(`${bad} ${bad === 1 ? "cell was" : "cells were"} not a number and stayed as before`);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (draft !== null) return; const ctrl = e.ctrlKey || e.metaKey, k = e.key, stop = () => { e.preventDefault(); e.stopPropagation(); }, page = Math.max(1, Math.floor(view.h / ROW) - 2);
    const moves: Record<string, [number, number]> = { ArrowUp: [ctrl ? -1e9 : -1, 0], ArrowDown: [ctrl ? 1e9 : 1, 0], ArrowLeft: [0, ctrl ? -1e9 : -1], ArrowRight: [0, ctrl ? 1e9 : 1], PageUp: [-page, 0], PageDown: [page, 0], Home: [ctrl ? -1e9 : 0, -1e9], End: [ctrl ? 1e9 : 0, 1e9] };
    if (moves[k]) { stop(); go(...moves[k], e.shiftKey); }
    else if (k === "Tab") { stop(); go(0, e.shiftKey ? -1 : 1); } else if (k === "Enter" || k === "F2") { stop(); if (rows[cur.r]) setDraft(shown(fields[cur.c], rows[cur.r][fields[cur.c].name])); }
    else if (k === "Delete" || k === "Backspace") { stop(); edit("Clear cells", () => { for (const row of rows.slice(r0, r1 + 1)) for (const f of fields.slice(c0, c1 + 1)) row[f.name] = emptyValue(f.type); }); }
    else if (ctrl && k.toLowerCase() === "d") { stop(); edit("Fill down", () => { for (let y = r0 + 1; y <= r1; y++) for (const f of fields.slice(c0, c1 + 1)) rows[y][f.name] = rows[r0][f.name]; }); }
    else if (ctrl && k.toLowerCase() === "a") { stop(); setCur({ r: 0, c: 0 }); setCur({ r: rows.length - 1, c: fields.length - 1 }, true); }
    else if (!ctrl && !e.altKey && k.length === 1 && rows[cur.r]) { stop(); setDraft(k); }
  };
  const at = (e: React.PointerEvent | React.MouseEvent): Cell | null => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]"); if (!el) return null; const [r, c] = el.dataset.cell!.split(",").map(Number); return { r, c }; };
  const dragging = React.useRef(false);
  const first = Math.max(0, Math.floor(view.top / ROW) - 4), last = Math.min(rows.length, Math.ceil((view.top + view.h) / ROW) + 4), cFirst = Math.max(0, lefts.findIndex((x, i) => x + widths[i] >= view.left)), cAfter = lefts.findIndex((x) => x > view.left + view.w), cLast = cAfter < 0 ? fields.length : cAfter;
  const resize = (e: React.PointerEvent, f: any, w: number) => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); el.onpointermove = (ev) => setWidths({ [f.name]: Math.max(36, w + ev.clientX - x0) }); el.onpointerup = () => { el.onpointermove = el.onpointerup = null; }; };
  return (
    <div ref={box} tabIndex={0} data-grid role="grid" aria-label="Table" onScroll={(e) => { const { scrollTop: top, scrollLeft: left } = e.currentTarget; setView((v) => ({ ...v, top, left })); }} onKeyDown={onKey}
      onCopy={(e) => { if (draft !== null) return; e.preventDefault(); e.clipboardData.setData("text/plain", block()); toast(`Copied ${(r1 - r0 + 1) * (c1 - c0 + 1)} cells`, { duration: 1200 }); }} onPaste={(e) => { if (draft !== null) return; e.preventDefault(); paste(e.clipboardData.getData("text/plain")); }}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest("input")) return; const c = at(e); if (!c || e.button) return; if (draft !== null) commit(); dragging.current = true; setCur(c, e.shiftKey); }} onPointerMove={(e) => { if (!dragging.current || !(e.buttons & 1)) { dragging.current = false; return; } const c = at(e); if (c && (c.r !== cur.r || c.c !== cur.c)) setCur(c, true); }} onPointerUp={() => { dragging.current = false; }} onDoubleClick={(e) => { const c = at(e); if (c && rows[c.r]) setDraft(shown(fields[c.c], rows[c.r][fields[c.c].name])); }}
      className="relative min-h-0 flex-1 select-none overflow-auto text-xs outline-none">
      <div style={{ width: total, height: (rows.length + 1) * ROW + 8 }} className="relative">
        <div className="sticky top-0 z-20 flex border-b bg-card" style={{ height: ROW, width: total }}>
          <div className="sticky left-0 z-10 shrink-0 border-r bg-card" style={{ width: 46 }} />
          {fields.map((f: any, i: number) => { const info = columnInfo(f.name), w = widths[i]; return (
            <DropdownMenu key={f.name}>
              <div className={cn("relative shrink-0 border-r", i >= c0 && i <= c1 && "bg-accent/60")} style={{ width: w }}>
                <Hint title={info.label === f.name ? f.name : `${info.label} (${f.name})`} text={`${info.text || (/^\[/.test(f.name) ? "The name of this column is not known: the game only stores a number for it." : "")} ${(TYPE_LABEL as any)[f.type]}.`.trim()} hoverable={false}><DropdownMenuTrigger asChild><button type="button" data-column={f.name} className="flex h-full w-full cursor-pointer items-center gap-1 px-2 text-left font-medium hover:bg-accent"><span className="truncate">{info.label}</span>{sort?.name === f.name && (sort!.dir > 0 ? <ArrowDownAZ className="size-3 shrink-0 text-muted-foreground" /> : <ArrowUpAZ className="size-3 shrink-0 text-muted-foreground" />)}</button></DropdownMenuTrigger></Hint>
                <span onPointerDown={(e) => resize(e, f, w)} className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize" />
              </div>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onSelect={() => setSort({ name: f.name, dir: 1 })}><ArrowDownAZ /> Show from the smallest</DropdownMenuItem><DropdownMenuItem onSelect={() => setSort({ name: f.name, dir: -1 })}><ArrowUpAZ /> Show from the largest</DropdownMenuItem>{sort && <DropdownMenuItem onSelect={() => setSort(null)}><RotateCcw /> Show in the real order</DropdownMenuItem>}
                <DropdownMenuSeparator /><DropdownMenuItem onSelect={() => onColumn("fill", f)}><Copy /> Set in every row shown…</DropdownMenuItem><DropdownMenuItem className="text-destructive" onSelect={() => onColumn("delete", f)}><Trash2 /> Delete the column…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>); })}
        </div>
        {rows.slice(first, last).map((row, n) => { const r = first + n; return (
          <div key={r} className={cn("absolute left-0 flex border-b border-border/50", r >= r0 && r <= r1 && "bg-accent/25")} style={{ top: (r + 1) * ROW, height: ROW, width: total }}>
            <button type="button" tabIndex={-1} data-row={r} onClick={(e) => { setCur({ r, c: 0 }, e.shiftKey); setCur({ r, c: fields.length - 1 }, true); box.current?.focus(); }} className={cn("sticky left-0 z-10 shrink-0 cursor-pointer border-r bg-background pr-2 text-right text-[11px] tabular-nums text-muted-foreground hover:bg-accent", r >= r0 && r <= r1 && "bg-accent text-foreground")} style={{ width: 46 }}>{rows === table.rows ? r : table.rows.indexOf(row)}</button>
            {fields.slice(cFirst, cLast).map((f: any, k: number) => { const c = cFirst + k, on = r === cur.r && c === cur.c, inside = multi && r >= r0 && r <= r1 && c >= c0 && c <= c1, v = shown(f, row[f.name]); return (
              <div key={f.name} data-cell={`${r},${c}`} className={cn("absolute flex h-full items-center border-r border-border/50 px-2", !isText(f) && "tabular-nums", (v === "" || v === "-1" || v === "0") && "text-muted-foreground/70", inside && "bg-sky-500/15", on && "ring-2 ring-inset ring-sky-500")} style={{ left: lefts[c], width: widths[c] }}>
                {on && draft !== null ? <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); commit(e.shiftKey ? -1 : 1); } else if (e.key === "Tab") { e.preventDefault(); commit(0, e.shiftKey ? -1 : 1); } else if (e.key === "Escape") { setDraft(null); box.current?.focus(); } }} className="-mx-2 h-full min-w-full select-text bg-background px-2 outline-none ring-2 ring-inset ring-sky-500" /> : <span className="truncate">{v}</span>}
              </div>); })}
          </div>); })}
      </div>
      {!rows.length && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground">{table.rows.length ? "No row matches" : "This table has no rows"}</div>}
    </div>
  );
}

// ---- One row, with explanations ------------------------------------------------------------------
function RowPanel({ table, row, index, edit }: { table: any; row: any; index: number; edit: (label: string, fn: () => void, key?: string) => void }) {
  return (
    <aside className="flex h-full flex-col" data-row-panel>
      <div className="flex h-9 shrink-0 items-center border-b px-3 text-[13px] font-semibold">Row {index}</div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {table.fields.map((f: any) => { const i = columnInfo(f.name), v = row[f.name], set = (x: any, key?: string) => edit(`Change ${i.label}`, () => { row[f.name] = x; }, key);
          return <FieldRow key={f.name} label={i.label} help={i.text || undefined}>{i.options ? <Choice name={f.name} value={v} options={i.options} number={!isText(f)} onValue={set} /> : i.type === "flag" && !isText(f) ? <Flag name={f.name} value={!!v && v !== -1} onValue={(x) => set(x ? 1 : 0)} /> : isText(f) ? <TextValue name={f.name} value={v} onValue={set} /> : <ScrubNumber name={f.name} value={v ?? 0} int={f.type !== T_FLOAT} step={f.type === T_FLOAT ? 0.1 : 1} label="≡" onValue={set} />}</FieldRow>; })}
      </div>
    </aside>
  );
}

function TableEditor({ path, inner }: { path: string; inner: string }) {
  const { value: doc, error, busy } = useJob<any>(() => ed.game.archive(path), [ed.game, path]);
  const [q, setQ] = React.useState(""), [cur, setC] = React.useState<Cell>({ r: 0, c: 0 }), [anchor, setA] = React.useState<Cell>({ r: 0, c: 0 }), [sort, setSort] = React.useState<{ name: string; dir: 1 | -1 } | null>(null), [custom, setCustom] = React.useState<Record<string, number>>({}), [panel, setPanel] = React.useState(true);
  let table: any = null, problem = error; if (doc?.path === path || doc) try { table = doc.table(inner); } catch (e) { problem = (e as Error).message; }
  const widths = React.useMemo(() => (table ? table.fields.map((f: any) => custom[f.name] ?? widthOf(f, table.rows)) : []), [table, table?.fields, custom]);
  if (busy && !doc) return <div className="flex-1" />;
  if (!table) return <Empty icon={Table2} title="This table could not be read" text={problem || `${path} does not hold ${inner}.`} />;
  const text = q.trim().toLowerCase(), note = tableNote(inner, path, ed.game.id); let rows: any[] = table.rows;
  if (text) rows = rows.filter((r) => table.fields.some((f: any) => shown(f, r[f.name]).toLowerCase().includes(text)));
  if (sort && table.has(sort.name)) rows = rows.slice().sort((a, b) => { const x = a[sort.name], y = b[sort.name]; return (typeof x === "string" ? x.localeCompare(y, "en", { numeric: true }) : x - y) * sort.dir; });
  const at = { r: Math.min(cur.r, Math.max(0, rows.length - 1)), c: Math.min(cur.c, table.fields.length - 1) }, an = { r: Math.min(anchor.r, Math.max(0, rows.length - 1)), c: Math.min(anchor.c, table.fields.length - 1) };
  const setCur = (c: Cell, extend = false) => { setC(c); if (!extend) setA(c); }, edit = (label: string, fn: () => void, key?: string) => { ed.edit(label, [table], fn, key); };
  const chosen = rows.slice(Math.min(at.r, an.r), Math.max(at.r, an.r) + 1), row = rows[at.r], real = table.rows.indexOf(row);
  const add = (like?: any) => { let i = 0; edit(like ? "Duplicate rows" : "Add a row", () => { const list = like ? chosen.map((r) => ({ ...r })) : [newRow(table)]; const end = like || row ? table.rows.indexOf(chosen.at(-1) ?? row) + 1 : table.rows.length; table.rows.splice(end, 0, ...list); i = end; }); setQ(""); setSort(null); setCur({ r: i, c: at.c }); };
  const move = (d: number) => { const list = chosen.map((r) => table.rows.indexOf(r)).sort((a, b) => a - b), to = d < 0 ? list[0] - 1 : list.at(-1)! + 1; if (to < 0 || to >= table.rows.length) return; edit("Move rows", () => { const r = table.rows.splice(to, 1)[0]; table.rows.splice(d < 0 ? list.at(-1)! : list[0], 0, r); }); setC({ ...at, r: at.r + d }); setA({ ...an, r: an.r + d }); };
  const remove = () => { const gone = new Set(chosen); if (gone.size) edit(`Delete ${gone.size} ${gone.size === 1 ? "row" : "rows"}`, () => { table.rows = table.rows.filter((r: any) => !gone.has(r)); }); setCur({ r: Math.min(at.r, an.r), c: at.c }); };
  const exportCSV = async () => { const to = await api.saveFile(`${inner.split("/").pop()!.replace(/\.\w+$/, "")}.csv`, [{ name: "CSV table", extensions: ["csv"] }], "Save the table"); if (to) { await disk.write(to, new TextEncoder().encode(`\ufeff${tableToCSV(table)}`)); toast.success("Table saved as CSV", { description: "Open it in any spreadsheet, then bring it back with Import." }); } };
  const importCSV = async () => { const from = await api.openFile([{ name: "CSV table", extensions: ["csv"] }], "Choose the CSV"); if (!from) return; try { const t = tableFromCSV(new TextDecoder().decode((await disk.read(from))!).replace(/^\ufeff/, ""), table); edit("Import a CSV", () => { table.fields = t.fields; table.entrySize = t.entrySize; table.rows = t.rows; }); toast.success(`${t.rows.length} rows imported`); } catch (e) { ed.fail("The CSV could not be imported", e); } };
  const original = async () => { try { const d = await ed.game.readOriginal(path), a = d && new Archive(ed.game, path, (await import("../../js/formats/rarc.js")).parseRARC(d)) as any, t = a?.table(inner); if (!t) { toast("The game has no such table"); return; } edit("Put the original table back", () => { table.fields = t.fields; table.entrySize = t.entrySize; table.rows = t.rows; }); } catch (e) { ed.fail("The original could not be read", e); } };
  const column = async (action: string, f: any) => {
    if (action === "delete") { if (await dialogs.confirm({ title: `Delete the column ${f.name}?`, description: "The game looks its columns up by name. Without one it expects, it may stop.", confirmLabel: "Delete", destructive: true })) edit(`Delete the column ${f.name}`, () => { removeColumn(table, f.name); }); return; }
    if (action === "fill") { const v = await dialogs.form({ title: `Set ${columnInfo(f.name).label}`, description: `The same value goes into ${rows.length} rows.`, fields: [{ key: "v", label: columnInfo(f.name).label, type: "text", value: row ? shown(f, row[f.name]) : "" }] }); if (!v) return; const x = parse(f, String(v.v)); if (x === undefined) { toast.error("That is not a number"); return; } edit(`Set ${columnInfo(f.name).label} everywhere`, () => { for (const r of rows) r[f.name] = x; }); return; }
    const v = await dialogs.form({ title: "New column", description: "Only useful when the game, or your own code, looks for a column with this name.", fields: [{ key: "name", label: "Name", type: "text", value: "" }, { key: "type", label: "Holds", type: "select", value: "0", options: Object.entries(TYPE_LABEL).filter(([k]) => k !== "1") as [string, string][] }] });
    if (v?.name) try { edit(`Add the column ${v.name}`, () => addColumn(table, v.name.trim(), Number(v.type))); } catch (e) { ed.fail("The column could not be added", e); }
  };
  const B = ({ icon: I, title, text: t, onClick, disabled }: any) => <Hint title={title} text={t}><Button size="icon" variant="ghost" className="size-7" aria-label={title} disabled={disabled} onClick={onClick}><I /></Button></Hint>;
  return (
    <div className="flex h-full min-w-0 flex-col" data-table-open={inner}>
      <div className="shrink-0 border-b px-3 py-2"><div className="flex items-baseline gap-2"><h2 className="m-0 truncate text-[13px] font-semibold">{note?.[0] || inner.split("/").pop()}</h2><span className="min-w-0 truncate text-[11px] text-muted-foreground">{path} · {inner}</span></div>{note?.[1] && <p className="m-0 mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{note[1]}</p>}</div>
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-b px-2">
        <Button size="sm" variant="secondary" className="mr-1 h-7" onClick={() => add()}><Plus /> Row</Button>
        <B icon={Copy} title="Duplicate the rows" disabled={!row} onClick={() => add(true)} /><B icon={ArrowUp} title="Move up" text="Order matters in some tables." disabled={!row || !!sort || !!text} onClick={() => move(-1)} /><B icon={ArrowDown} title="Move down" text="Order matters in some tables." disabled={!row || !!sort || !!text} onClick={() => move(1)} /><B icon={Trash2} title="Delete the rows" disabled={!row} onClick={remove} />
        <Separator orientation="vertical" className="mx-1.5 h-5" /><B icon={Columns3} title="Add a column" onClick={() => void column("add", null)} />
        <B icon={FileDown} title="Export as CSV" text="Edit it in a spreadsheet and bring it back." onClick={() => void exportCSV()} /><B icon={FileUp} title="Import a CSV" text="Replaces the whole table. One undo brings the old one back." onClick={() => void importCSV()} /><B icon={RotateCcw} title="Put the original back" text="The table as it is in the game." onClick={() => void original()} />
        <div className="relative ml-auto w-52"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => { setQ(e.target.value); setCur({ r: 0, c: at.c }); }} placeholder="Find in this table" aria-label="Find in this table" className="h-7 pl-7 text-xs" /></div>
        <span className="mx-2 shrink-0 text-[11px] tabular-nums text-muted-foreground">{text ? `${rows.length} of ${table.rows.length}` : table.rows.length} rows</span><Hint title="One row at a time" text="Every value of the chosen row with what it means."><Button size="icon" variant={panel ? "secondary" : "ghost"} className="size-7" aria-pressed={panel} aria-label="One row at a time" onClick={() => setPanel(!panel)}><PanelRight /></Button></Hint>
      </div>
      <ResizablePanelGroup direction="horizontal" autoSaveId="table-row" className="min-h-0 flex-1"><ResizablePanel id="grid" order={1} minSize={30} className="flex"><Grid table={table} rows={rows} cur={at} anchor={an} setCur={setCur} edit={edit} sort={sort} setSort={setSort} widths={widths} setWidths={(w) => setCustom((c) => ({ ...c, ...w }))} onColumn={(a, f) => void column(a, f)} /></ResizablePanel>{panel && row && <><ResizableHandle /><ResizablePanel id="row" order={2} defaultSize={25} minSize={15}><RowPanel table={table} row={row} index={real} edit={edit} /></ResizablePanel></>}</ResizablePanelGroup>
    </div>
  );
}

export function TablesView() {
  useEditor(); const t = ed.tableTarget;
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="tables" data-view="tables">
      <ResizablePanel defaultSize={22} minSize={12} maxSize={50}><TableList now={t} /></ResizablePanel><ResizableHandle />
      <ResizablePanel minSize={35}>{t ? <TableEditor key={`${t.path}|${t.inner}`} path={t.path} inner={t.inner} /> : <div className="h-full"><Empty icon={Table2} title="Choose a table" text="Click a cell to choose it, type to change it. Copy and paste work with any spreadsheet, and every change can be undone." /></div>}</ResizablePanel>
    </ResizablePanelGroup>
  );
}
