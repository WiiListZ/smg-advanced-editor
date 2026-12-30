// The recorder: a thread of its own that watches the game in Dolphin about a thousand times a second, so
// that no frame goes by unseen. It runs only while the editor asks for it.
import { DolphinMemory, preciseSleep, runningDolphins, sleep } from "./console-memory.ts";
import { PlayerWatch, SEEN, findPlaces, type Take } from "./player-watch.ts";
import { writePad } from "../web/js/formats/ghost.js";

declare var self: Worker;
// It goes on this long after it was last asked, as the window of the editor may be asleep behind Dolphin; after a start for a recording, until Dolphin is closed.
const REST = 90000, START = 120000; let kept = 0, memory: DolphinMemory | null = null, watch: PlayerWatch | null = null, state = "none", game = "", asked = 0, running = false, looked = 0;
const about = (t: Take) => ({ id: t.id, stage: t.stage, scenario: t.scenario, start: t.start, zone: t.zone, luigi: t.luigi, replay: t.replay, arrival: t.arrival, began: t.began, over: t.over, lost: t.lost, frames: t.frames.length, marks: t.marks, pad: !!t.save });

function look() {
  if (memory) { const b = new Uint8Array(6); if (memory.read(0x80000000, b) && String.fromCharCode(...b) === game) { if (kept) kept = Math.max(kept, Date.now() + 5000); return; } watch?.stop(); memory.close(); memory = null; }
  const list = runningDolphins(); state = list.length ? "waiting" : "none"; game = ""; if (kept && list.length) kept = Math.max(kept, Date.now() + 5000);
  for (const d of list) { const m = DolphinMemory.open(d.pid); if (!m) continue; const b = new Uint8Array(6); m.read(0x80000000, b); const id = String.fromCharCode(...b); if (!/^SB4/.test(id)) { m.close(); if (/^RMG/.test(id)) { state = "other"; game = id; } continue; }
    const places = findPlaces(m); if (!places) { m.close(); state = "waiting"; continue; } memory = m; game = id; state = "ready"; const old = watch?.takes || []; watch = new PlayerWatch(m, places); watch.takes = old; watch.from(old); return; }
}
async function run() {
  if (running) return; running = true; preciseSleep(true);
  while (Date.now() - asked < REST || Date.now() < kept) {
    if (Date.now() - looked > 1000) { looked = Date.now(); look(); }
    const until = performance.now() + 30; while (performance.now() < until) { if (memory) watch!.tick(); sleep(memory ? 1 : 15); }
    await new Promise((r) => setImmediate(r));
  }
  running = false; preciseSleep(false); watch?.stop(); memory?.close(); memory = null; state = "none"; game = "";
}
self.onmessage = (e: MessageEvent) => {
  const m = e.data; asked = Date.now(); if (m.type === "keep") kept = asked + START; void run().catch((err) => { running = false; state = "failed"; game = String(err?.message || err); });
  if (m.type !== "take") self.postMessage({ id: m.id, value: { state, game, now: watch?.now ? about(watch.now) : null, takes: (watch?.takes || []).filter((t) => t.frames.length >= 60).map(about) } });
  else if (m.type === "take") {
    const t = watch?.takes.find((x) => x.id === m.take); if (!t) { self.postMessage({ id: m.id, error: "This recording is no longer there." }); return; }
    const n = t.frames.length, seen = new Float32Array(n * SEEN), anim = new Int32Array(n * 2); for (let i = 0; i < n; i++) { seen.set(t.seen[i], i * SEEN); anim.set(t.anim[i], i * 2); }
    self.postMessage({ id: m.id, value: { about: about(t), anims: t.anims, seen, anim, pad: t.save ? writePad({ head: null, save: t.save, frames: t.frames }) : null } });
  }
};
