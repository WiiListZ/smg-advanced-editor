// Opening scripts and modules in the code editor of the person.
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const E = process.env, local = E.LOCALAPPDATA || "", files = [E.ProgramFiles || "C:\\Program Files", E["ProgramFiles(x86)"] || "C:\\Program Files (x86)"];
const user = (...p: string[]) => (local ? [join(local, "Programs", ...p)] : []), all = (...p: string[]) => files.map((f) => join(f, ...p));
/** How each program is told to open a folder and go to a line of a file. */
type Style = "code" | "zed" | "sublime" | "notepad" | "plain";
const KNOWN: { id: string; name: string; style: Style; paths: string[] }[] = [
  { id: "vscode", name: "VS Code", style: "code", paths: [...user("Microsoft VS Code", "Code.exe"), ...all("Microsoft VS Code", "Code.exe")] },
  { id: "vscode-insiders", name: "VS Code Insiders", style: "code", paths: [...user("Microsoft VS Code Insiders", "Code - Insiders.exe"), ...all("Microsoft VS Code Insiders", "Code - Insiders.exe")] },
  { id: "cursor", name: "Cursor", style: "code", paths: [...user("cursor", "Cursor.exe"), ...all("Cursor", "Cursor.exe"), ...all("cursor", "Cursor.exe")] },
  { id: "windsurf", name: "Windsurf", style: "code", paths: [...user("Windsurf", "Windsurf.exe"), ...all("Windsurf", "Windsurf.exe")] },
  { id: "vscodium", name: "VSCodium", style: "code", paths: [...user("VSCodium", "VSCodium.exe"), ...all("VSCodium", "VSCodium.exe")] },
  { id: "zed", name: "Zed", style: "zed", paths: [...user("Zed", "Zed.exe"), ...all("Zed", "Zed.exe")] },
  { id: "sublime", name: "Sublime Text", style: "sublime", paths: [...all("Sublime Text", "sublime_text.exe"), ...all("Sublime Text 3", "sublime_text.exe")] },
  { id: "notepad++", name: "Notepad++", style: "notepad", paths: all("Notepad++", "notepad++.exe") },
];
const styleOf = (exe: string): Style => KNOWN.find((k) => k.paths.some((p) => basename(p).toLowerCase() === basename(exe).toLowerCase()))?.style || "plain";

/** The code editors on this computer; `own` is one the person chose by hand. */
export function findIdes(own = "") {
  const out = KNOWN.flatMap((k) => { const path = k.paths.find((p) => existsSync(p)); return path ? [{ id: k.id, name: k.name, path }] : []; });
  if (own && existsSync(own) && !out.some((x) => x.path.toLowerCase() === own.toLowerCase())) out.push({ id: "own", name: basename(own).replace(/\.exe$/i, ""), path: own });
  return out;
}
export function ideArgs(exe: string, folder: string, file: string, line: number) {
  const at = `${file}:${Math.max(1, line)}`;
  switch (styleOf(exe)) { case "code": return [folder, "--goto", at]; case "zed": case "sublime": return [folder, at]; case "notepad": return [`-n${Math.max(1, line)}`, file]; default: return [file]; }
}
export function openInIde(id: string, own: string, { folder, file, line = 1 }: { folder: string; file: string; line?: number }) {
  const ide = findIdes(own).find((x) => x.id === id); if (!ide) throw new Error("This program is not on the computer any more");
  const dir = resolve(folder), path = resolve(file); if (!existsSync(path)) throw new Error("The file is not on the disk yet");
  // Started from a terminal of VS Code, its own variables would make the new window run as a plain script.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ELECTRON_|VSCODE_|CHROME_)/i.test(k)));
  const p = Bun.spawn([ide.path, ...ideArgs(ide.path, dir, path, line)], { cwd: dir, env, stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true } as any); p.unref();
  return { name: ide.name };
}
