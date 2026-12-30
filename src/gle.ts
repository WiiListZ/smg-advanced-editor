// Galaxy Level Engine (by SuperHackio): an engine for mods of Super Mario Galaxy 2. It is not part of
// this editor: its official release is downloaded when the person asks for it, checked, and unpacked
// into the settings folder, from where the editor puts it into the open mod.
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { is7z, un7z } from "./sevenzip.ts";

export const GLE = {
  version: "3.0.1.0", url: "https://github.com/SuperHackio/GalaxyLevelEngine/releases/download/V3.0.1.0/GLE-V3.0.1.0.7z",
  sha256: "c26273db2719e7de58b68b7a8358535da871bda9eeea51921bb9b8773615eb6d",
};
const REGION: Record<string, string> = { "NTSC-U": "E", PAL: "P", "NTSC-J": "J", "NTSC-K": "K", "NTSC-W": "W" };
const places = (settings: string) => ({ root: join(settings, "gle"), dir: join(settings, "gle", GLE.version) });

/** The file that lets the game open the screen where a file is chosen: it is empty, and nothing starts without it. */
const FIRST = "files/ScenarioData/FileSelect.reg", whole = (dir: string) => existsSync(join(dir, "ready")) && existsSync(join(dir, FIRST));
/** What is on this computer: { version, folder } with folder null until it is fetched. */
export function status(settings: string) { const { dir } = places(settings); return { version: GLE.version, url: GLE.url, folder: whole(dir) ? dir : null }; }

/** Fetches the release (or reads the copy the person has) and unpacks it. Returns its folder: files/ like on the disc, patches/<region>.txt. */
export async function fetchRelease(settings: string, file?: string | null) {
  const { root, dir } = places(settings); if (whole(dir)) return { version: GLE.version, folder: dir };
  let data: Uint8Array;
  if (file) data = new Uint8Array(await readFile(file));
  else { const res = await fetch(GLE.url, { headers: { "user-agent": "level-editor" } }); if (!res.ok) throw new Error(`Galaxy Level Engine could not be downloaded (HTTP ${res.status})`); data = new Uint8Array(await res.arrayBuffer()); }
  const sum = new Bun.CryptoHasher("sha256").update(data).digest("hex");
  if (!is7z(data) || sum !== GLE.sha256) throw new Error(file ? `This is not the file GLE-V${GLE.version}.7z of the official release` : "The downloaded file is not the one of the official release: nothing was installed");
  const stage = join(root, `.${crypto.randomUUID().slice(0, 8)}`), base = resolve(stage), regions: string[] = [];
  const put = async (path: string, bytes: Uint8Array | string) => { const p = resolve(base, path); if (!p.startsWith(base + sep)) throw new Error("The archive has unsafe paths"); await mkdir(dirname(p), { recursive: true }); await writeFile(p, bytes); };
  try {
    for (const [name, bytes] of Object.entries(un7z(data))) {
      const f = name.match(/^Riivolution\/GLE-V\d+\/(.+)$/i), x = name.match(/^Riivolution\/riivolution\/.*_(NTSC-[UJKW]|PAL)\.xml$/i);
      if (f) await put(`files/${f[1]}`, bytes);
      else if (x) { const lines = new TextDecoder().decode(bytes).match(/<memory\s[^<>]*\/>/g) || [], r = REGION[x[1].toUpperCase()]; if (lines.length) { await put(`patches/${r}.txt`, lines.join("\n")); regions.push(r); } }
    }
    if (regions.length < 5 || !existsSync(join(stage, FIRST))) throw new Error("The release does not hold what was expected"); await put("ready", GLE.version);
    await rm(dir, { recursive: true, force: true }); await rename(stage, dir);
  } finally { await rm(stage, { recursive: true, force: true }); }
  return { version: GLE.version, folder: dir };
}
