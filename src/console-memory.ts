// The memory of the Wii inside a running Dolphin, read from outside as a debugger does (Windows only).
// Nothing is ever written there, and neither Dolphin nor the game has to be changed.
import { dlopen, FFIType, type Pointer } from "bun:ffi";

const u32 = FFIType.u32, i32 = FFIType.i32, ptr = FFIType.ptr, u64 = FFIType.u64;
let api: ReturnType<typeof load> | null = null;
function load() {
  const k = dlopen("kernel32.dll", {
    CreateToolhelp32Snapshot: { args: [u32, u32], returns: ptr }, Process32FirstW: { args: [ptr, ptr], returns: i32 }, Process32NextW: { args: [ptr, ptr], returns: i32 },
    OpenProcess: { args: [u32, i32, u32], returns: ptr }, CloseHandle: { args: [ptr], returns: i32 }, VirtualQueryEx: { args: [ptr, ptr, ptr, u64], returns: u64 }, ReadProcessMemory: { args: [ptr, ptr, ptr, u64, ptr], returns: i32 },
    GetCurrentProcess: { args: [], returns: ptr }, SetProcessInformation: { args: [ptr, i32, ptr, u32], returns: i32 }, Sleep: { args: [u32], returns: FFIType.void }, GetCurrentThread: { args: [], returns: ptr }, SetThreadPriority: { args: [ptr, i32], returns: i32 },
  }), m = dlopen("winmm.dll", { timeBeginPeriod: { args: [u32], returns: u32 }, timeEndPeriod: { args: [u32], returns: u32 } });
  return { ...k.symbols, ...m.symbols };
}
const win = () => (api ||= load());

/** The programs called Dolphin that are running. */
export function runningDolphins() {
  if (process.platform !== "win32") return []; const w = win(), snap = w.CreateToolhelp32Snapshot(2, 0), out: { pid: number; exe: string }[] = [], e = Buffer.alloc(568); e.writeUInt32LE(568, 0); if (!snap) return out;
  for (let more = w.Process32FirstW(snap, e); more; more = w.Process32NextW(snap, e)) { const exe = e.toString("utf16le", 44).split("\0")[0]; if (/dolphin/i.test(exe)) out.push({ pid: e.readUInt32LE(8), exe }); }
  w.CloseHandle(snap); return out;
}

export interface Memory { read(address: number, into: Uint8Array): boolean }
/** The console of a Dolphin, or null while no game is running in it. */
export class DolphinMemory implements Memory {
  private constructor(readonly pid: number, private handle: Pointer, private one: number, private two: number) {}
  static open(pid: number): DolphinMemory | null {
    const w = win(), handle = w.OpenProcess(0x410, 0, pid) as Pointer | null; if (!handle) return null; const info = Buffer.alloc(48), head = new Uint8Array(32); let first: DolphinMemory | null = null;
    // Its two memories (24 MB and 64 MB) are shared blocks, seen at several places. Where the second one lies 256 MB after the first, as on the console, both are right.
    for (let at = 0; at < 0x7fff00000000;) {
      if (!Number(w.VirtualQueryEx(handle, at as any, info, 48n as any))) break; const base = Number(info.readBigUInt64LE(0)), size = Number(info.readBigUInt64LE(24)); if (size <= 0) break;
      if (size === 0x2000000 && info.readUInt32LE(32) === 0x1000 && info.readUInt32LE(40) === 0x40000) { const m = new DolphinMemory(pid, handle, base, base + 0x10000000); if (m.read(0x80000000, head) && head[24] === 0x5d && head[25] === 0x1c && head[26] === 0x9e && head[27] === 0xa3) { const next = Buffer.alloc(48); if (Number(w.VirtualQueryEx(handle, (base + 0x10000000) as any, next, 48n as any)) && Number(next.readBigUInt64LE(0)) === base + 0x10000000 && next.readUInt32LE(24) === 0x4000000) return m; first ||= m; } }
      at = base + size;
    }
    if (!first) w.CloseHandle(handle); return first;
  }
  read(address: number, into: Uint8Array) {
    const at = address >= 0x80000000 && address + into.length <= 0x81800000 ? this.one + address - 0x80000000 : address >= 0x90000000 && address + into.length <= 0x94000000 ? this.two + address - 0x90000000 : 0;
    return !!at && !!this.handle && !!win().ReadProcessMemory(this.handle, at as any, into, BigInt(into.length) as any, null);
  }
  close() { if (this.handle) win().CloseHandle(this.handle); this.handle = 0 as any; }
}

/** Short sleeps that are really short, also while the editor's window is behind another one, and this thread first in line when the computer is busy. */
export function preciseSleep(on: boolean) {
  const w = win(); w.SetThreadPriority(w.GetCurrentThread(), on ? 15 : 0); if (!on) { w.timeEndPeriod(1); return; }
  // PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION: Windows 11 ignores the request of a hidden window otherwise.
  const s = Buffer.alloc(12); s.writeUInt32LE(1, 0); s.writeUInt32LE(4, 4); w.SetProcessInformation(w.GetCurrentProcess(), 4, s, 12); w.timeBeginPeriod(1);
}
export const sleep = (ms: number) => win().Sleep(ms);
