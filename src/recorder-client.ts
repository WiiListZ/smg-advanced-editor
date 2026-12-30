// The server's side of the recorder: starts its thread when it is first asked for, and passes questions on.
const compiled = /~BUN|%7EBUN/.test(import.meta.url), waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
let worker: Worker | null = null, last = 0;
function start() {
  const w = new Worker(compiled ? "./recorder.ts" : new URL("./recorder.ts", import.meta.url).href), lost = (e: any) => { if (worker === w) worker = null; const all = [...waiting.values()]; waiting.clear(); for (const p of all) p.no(new Error(`The recorder stopped: ${e?.message || "unknown reason"}`)); };
  w.onmessage = (e: MessageEvent) => { const { id, value, error } = e.data, p = waiting.get(id); if (!p) return; waiting.delete(id); if (error) p.no(new Error(error)); else p.ok(value); }; w.onerror = lost; (w as any).unref?.(); return w;
}
export function askRecorder(question: { type: "status" | "keep" } | { type: "take"; take: number }): Promise<any> { worker ||= start(); const id = ++last, w = worker; return new Promise((ok, no) => { waiting.set(id, { ok, no }); w.postMessage({ ...question, id }); }); }
