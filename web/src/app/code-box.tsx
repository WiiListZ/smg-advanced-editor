// A small code editor: line numbers, colours, mistakes underlined where they are, and suggestions
// while typing. The text itself is a plain text box, so undo, selection and the clipboard are the
// ones everybody knows.
import * as React from "react";
import { cn } from "@/lib/utils";
import { highlight } from "../../js/core/highlight.js";

export interface Mark { line: number; col: number; end: number; message: string; level: "error" | "warning" }
export interface Suggestion { name: string; insert: string; back: number; sign: string; doc: string; colon?: boolean }
export interface CodeHandle { insert: (text: string, back?: number) => void; goTo: (line: number, col?: number) => void; focus: () => void; /** The line the caret is on. */ line: () => number }
const ROW = 20, SIZE = 13, TAB = 4;
/** Column on the screen of a character: tabs are wider. */
const column = (line: string, n: number) => { let c = 0; for (let i = 0; i < n && i < line.length; i++) c += line[i] === "\t" ? TAB - (c % TAB) : 1; return c + Math.max(0, n - line.length); };
let charWidth = 0;
function measure() { if (charWidth) return charWidth; const s = document.createElement("span"); s.style.cssText = `position:absolute;visibility:hidden;font:${SIZE}px var(--font-mono);white-space:pre`; s.textContent = "0".repeat(100); document.body.append(s); const w = s.getBoundingClientRect().width / 100; s.remove(); if (w) charWidth = w; return w || 7.2; }
const Line = React.memo(({ html }: { html: string }) => <div style={{ height: ROW }} dangerouslySetInnerHTML={{ __html: html || " " }} />);

export const CodeBox = React.forwardRef<CodeHandle, { value: string; onChange?: (v: string) => void; lang: string; marks?: Mark[]; readOnly?: boolean; label: string; suggest?: (text: string, at: number) => { from: number; list: Suggestion[] } | null; className?: string; onCaret?: (at: number) => void }>(function CodeBox({ value, onChange, lang, marks = [], readOnly, label, suggest, className, onCaret }, ref) {
  const area = React.useRef<HTMLTextAreaElement>(null), scroll = React.useRef<HTMLDivElement>(null), popup = React.useRef<HTMLDivElement>(null);
  const lines = React.useMemo(() => value.split("\n"), [value]), html = React.useMemo(() => highlight(value, lang), [value, lang]), cw = measure();
  const [caret, setCaret] = React.useState<{ line: number; col: number } | null>(null), [menu, setMenu] = React.useState<{ from: number; list: Suggestion[]; at: number; now: number } | null>(null);
  const width = React.useMemo(() => Math.max(20, ...lines.map((l) => column(l, l.length))), [lines]), gutter = String(lines.length).length * cw + 26;
  const place = (at: number, text = area.current?.value ?? value) => { const head = text.slice(0, at), line = head.split("\n").length, start = head.lastIndexOf("\n") + 1, end = text.indexOf("\n", at); return { line, col: column(text.slice(start, end < 0 ? undefined : end), at - start) }; };
  const reveal = (line: number, col = 0) => { const s = scroll.current; if (!s) return; const y = (line - 1) * ROW, x = col * cw; if (y < s.scrollTop + ROW) s.scrollTop = Math.max(0, y - ROW * 3); else if (y + ROW * 2 > s.scrollTop + s.clientHeight) s.scrollTop = y + ROW * 4 - s.clientHeight; if (x < s.scrollLeft) s.scrollLeft = Math.max(0, x - 40); else if (x + gutter + 30 > s.scrollLeft + s.clientWidth) s.scrollLeft = x + gutter + 60 - s.clientWidth; };
  const moved = () => { const a = area.current; if (!a) return; const p = place(a.selectionEnd); setCaret(p); onCaret?.(a.selectionEnd); return p; };
  // insertText keeps the text box's own undo working.
  const insert = (text: string, back = 0) => { const a = area.current!; a.focus(); document.execCommand("insertText", false, text); if (back) { const at = a.selectionEnd - back; a.setSelectionRange(at, at); } const p = moved(); if (p) reveal(p.line, p.col); };
  const goTo = (line: number, col = 1) => { const a = area.current; if (!a) return; const at = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + Math.max(0, col - 1); a.focus({ preventScroll: true }); a.setSelectionRange(at, at); setCaret(place(at)); const s = scroll.current; if (s) s.scrollTop = Math.max(0, (line - 1) * ROW - s.clientHeight / 3); };
  React.useImperativeHandle(ref, () => ({ insert, goTo, focus: () => area.current?.focus(), line: () => { const a = area.current; return a ? a.value.slice(0, a.selectionEnd).split("\n").length : 1; } }));
  const ask = (force = false) => { const a = area.current; if (!a || !suggest || a.selectionStart !== a.selectionEnd) { setMenu(null); return; } const s = suggest(a.value, a.selectionEnd); setMenu(s && (s.list.length > 0) && (force || s.list.length) ? { ...s, at: a.selectionEnd, now: 0 } : null); };
  const accept = (s: Suggestion) => { const a = area.current!; if (!menu) return; const from = s.colon ? menu.from - 1 : menu.from, start = a.value.lastIndexOf("\n", from - 1) + 1, pad = /^\s*/.exec(a.value.slice(start, from))![0]; a.setSelectionRange(from, a.selectionEnd); const text = (s.colon ? ":" : "") + s.insert.replaceAll("\n", `\n${pad}`), after = a.value[menu.at] === "(" && text.endsWith("()") ? text.slice(0, -2) : text; insert(after, after === text ? s.back + (s.back && s.insert.includes("\n") ? pad.length : 0) : 0); setMenu(null); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const a = e.currentTarget, ctrl = e.ctrlKey || e.metaKey;
    if (menu) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = menu.list.length; setMenu({ ...menu, now: (menu.now + (e.key === "ArrowDown" ? 1 : n - 1)) % n }); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); accept(menu.list[menu.now]); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMenu(null); return; }
    }
    if (readOnly) return;
    if (ctrl && e.key === " ") { e.preventDefault(); ask(true); return; }
    const step = lang === "lua" ? "  " : "\t";
    if (e.key === "Tab") {
      e.preventDefault(); const from = a.value.lastIndexOf("\n", a.selectionStart - 1) + 1, many = a.value.slice(a.selectionStart, a.selectionEnd).includes("\n");
      if (!many && !e.shiftKey) { insert(step); return; }
      const to = a.selectionEnd, block = a.value.slice(from, to), next = block.split("\n").map((l) => (e.shiftKey ? l.replace(/^(\t| {1,2})/, "") : l ? step + l : l)).join("\n"); if (next === block) return;
      a.setSelectionRange(from, to); document.execCommand("insertText", false, next); a.setSelectionRange(many ? from : from + next.length, from + next.length); moved(); return;
    }
    if (e.key === "Enter" && !ctrl) {
      e.preventDefault(); const at = a.selectionStart, start = a.value.lastIndexOf("\n", at - 1) + 1, line = a.value.slice(start, at), rest = a.value.slice(a.selectionEnd), pad = /^\s*/.exec(line)![0], tail = rest.slice(0, rest.indexOf("\n") < 0 ? undefined : rest.indexOf("\n"));
      if (lang === "lua") {
        // A block that has just been opened gets its "end", unless the script already closes it.
        const opens = /(\bthen|\bdo|\brepeat|\bfunction\b.*\))\s*$/.exec(line), open = opens || /\{\s*$/.test(line); if (opens && !tail.trim()) { const next = rest.slice(tail.length).split("\n").find((l) => l.trim()), nextPad = next ? /^\s*/.exec(next)![0].length : -1, closed = next !== undefined && (nextPad > pad.length || (nextPad === pad.length && /^\s*(end|else|elseif|until)\b/.test(next))); if (!closed && !/\b(elseif|else)\b/.test(line)) { const last = /\brepeat\s*$/.test(line) ? "until " : "end"; insert(`\n${pad}  \n${pad}${last}`, pad.length + last.length + 1); return; } }
        insert(`\n${pad}${open || /\belse\s*$/.test(line) ? "  " : ""}`); return;
      }
      insert(`\n${pad}${/[{(]\s*$/.test(line) ? "\t" : ""}`); return;
    }
    if (ctrl && e.key === "/") { e.preventDefault(); e.stopPropagation(); const mark = lang === "lua" ? "--" : "//", from = a.value.lastIndexOf("\n", a.selectionStart - 1) + 1, e1 = a.value.indexOf("\n", a.selectionEnd), to = e1 < 0 ? a.value.length : e1, block = a.value.slice(from, to).split("\n"), off = block.every((l) => !l.trim() || l.trimStart().startsWith(mark)), next = block.map((l) => (!l.trim() ? l : off ? l.replace(new RegExp(`${mark} ?`), "") : l.replace(/^\s*/, (s) => `${s}${mark} `))).join("\n"); a.setSelectionRange(from, to); document.execCommand("insertText", false, next); a.setSelectionRange(from, from + next.length); moved(); }
  };
  React.useEffect(() => { popup.current?.querySelector("[data-on]")?.scrollIntoView({ block: "nearest" }); }, [menu?.now]);
  const at = menu ? place(menu.from) : null, chosen = menu?.list[menu.now], bad = new Map<number, "error" | "warning">(); for (const m of marks) if (bad.get(m.line) !== "error") bad.set(m.line, m.level);
  const s = scroll.current, below = at && s ? at.line * ROW + 4 - s.scrollTop + 250 < s.clientHeight || (at.line - 1) * ROW - s.scrollTop < 250 : true;
  return (
    <div ref={scroll} data-code={lang} className={cn("code-box relative overflow-auto bg-[#17181b] font-mono", className)} onScroll={() => menu && setMenu({ ...menu })} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); area.current?.focus(); } }}>
      <div className="relative flex min-h-full" style={{ fontSize: SIZE, lineHeight: `${ROW}px`, width: `max(100%, ${gutter + width * cw + 60}px)`, tabSize: TAB }}>
        <div aria-hidden className="sticky left-0 z-10 shrink-0 select-none bg-[#17181b] pb-10 pr-3 pt-1 text-right text-[12px] text-muted-foreground/60" style={{ width: gutter }}>{lines.map((_, i) => <div key={i} style={{ height: ROW }} className={cn(caret?.line === i + 1 && "text-foreground", bad.get(i + 1) === "error" && "text-red-400", bad.get(i + 1) === "warning" && "text-amber-300")}>{i + 1}</div>)}</div>
        <div className="relative min-w-0 flex-1">
          {caret && !readOnly && <div aria-hidden className="pointer-events-none absolute inset-x-0 bg-white/[0.035]" style={{ top: 4 + (caret.line - 1) * ROW, height: ROW }} />}
          <pre aria-hidden className="pointer-events-none absolute inset-0 m-0 pt-1 font-[inherit]" style={{ whiteSpace: "pre" }}>{html.map((h, i) => <Line key={i} html={h} />)}</pre>
          {marks.map((m, i) => { const line = lines[m.line - 1] || "", x = column(line, m.col - 1), e = Math.max(x + 1, column(line, m.end - 1)); return <div key={i} aria-hidden className={cn("pointer-events-none absolute", m.level === "error" ? "code-wrong" : "code-doubt")} style={{ top: 4 + (m.line - 1) * ROW, height: ROW, left: x * cw, width: (e - x) * cw }} />; })}
          <textarea ref={area} aria-label={label} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" readOnly={readOnly} value={value} data-gramm="false"
            className="absolute inset-0 m-0 block size-full resize-none overflow-hidden border-0 bg-transparent p-0 pt-1 font-[inherit] text-transparent caret-white outline-none selection:bg-sky-500/35 selection:text-transparent" style={{ whiteSpace: "pre", fontSize: "inherit", lineHeight: "inherit", tabSize: TAB, letterSpacing: "inherit" }}
            onChange={(e) => { onChange?.(e.target.value); const p = moved(); if (p) reveal(p.line, p.col); const typed = (e.nativeEvent as InputEvent).inputType; if (/insertText|deleteContentBackward/.test(typed || "") && !/\n/.test((e.nativeEvent as InputEvent).data || "")) ask(); else setMenu(null); }}
            onSelect={() => { const p = moved(); if (p && menu && area.current!.selectionEnd !== menu.at) setMenu(null); }} onKeyDown={onKeyDown} onBlur={() => { setCaret(null); setTimeout(() => { if (document.activeElement !== area.current) setMenu(null); }, 120); }} />
          <div aria-hidden style={{ height: lines.length * ROW + 44 }} />
          {menu && at && chosen && <div ref={popup} data-suggest className="absolute z-20 flex w-[420px] flex-col overflow-hidden rounded-md border bg-popover font-sans shadow-lg" style={{ left: Math.max(0, at.col * cw - 8), ...(below ? { top: at.line * ROW + 6 } : { bottom: `calc(100% - ${(at.line - 1) * ROW}px)` }) }}>
            <div className="max-h-[176px] overflow-y-auto p-1">{menu.list.map((x, i) => <button key={x.name + i} type="button" tabIndex={-1} data-on={i === menu.now ? "" : undefined} onMouseDown={(e) => { e.preventDefault(); accept(x); }} className={cn("flex h-[22px] w-full cursor-pointer items-center rounded px-2 text-left font-mono text-xs", i === menu.now ? "bg-accent" : "hover:bg-accent/60")}><span className="truncate">{x.sign}</span></button>)}</div>
            {chosen.doc && <p className="m-0 border-t px-3 py-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{chosen.doc}</p>}
          </div>}
        </div>
      </div>
    </div>
  );
});
