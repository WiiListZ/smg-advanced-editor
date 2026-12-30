// The offer of a new version, its download, and the restart that has to be asked for apart. GitHub is played by the
// page itself here, so nothing is downloaded. Usage: bun run tests/updates.smoke.ts [folder for pictures]
import puppeteer from "puppeteer-core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const settings = mkdtempSync(join(tmpdir(), "smg-updates-")), pictures = process.argv[2]; await Bun.write(join(settings, "settings.json"), JSON.stringify({ discordActivity: false }));
const worker = new Worker(new URL("../src/server.ts", import.meta.url).href), port: number = await new Promise((ok) => { worker.onmessage = (e) => e.data?.type === "ready" && ok(e.data.port); worker.postMessage({ type: "start", token: "smoke", settingsDir: settings }); });
const browser = await puppeteer.launch({ executablePath: process.env.SMG_TEST_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
let failed = 0; const is = (what: string, ok: any) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1500, height: 900 });
  await page.evaluateOnNewDocument(() => {
    const own = window.fetch.bind(window), n = { check: 0, download: 0, progress: 0, apply: 0, close: 0, read: 0 }, w = window as any; w.calls = n; w.__winctl = async (a: string) => { if (a === "close") n.close++; return { maximized: false }; };
    const answer: Record<string, (m: string) => any> = {
      updates: (m) => (m === "POST" ? (n.download++, { phase: "downloading", received: 0, total: 100 }) : (n.check++, { supported: true, available: true, version: "9.0.0", title: "Version 9", notes: "## New\n\n- **Planets** made of cheese\n- <script>nothing</script> runs", url: "https://github.com/WiiListZ/smg-advanced-editor/releases/tag/v9.0.0" })),
      "update-progress": () => (n.progress++, n.progress < 3 ? { phase: "downloading", received: 40, total: 100 } : { phase: "ready", received: 100, total: 100, version: "9.0.0" }), "update-apply": () => (n.apply++, { restarting: true }),
      "release-notes": (m) => (m === "POST" ? (n.read++, { ok: true }) : { available: true, show: !!w.name, version: "1.0.0", notes: "The first one" }),
    };
    window.fetch = (async (input: any, init?: RequestInit) => { const f = answer[/^\/api\/([\w-]+)/.exec(String(input))?.[1] || ""]; return f ? Response.json(f(init?.method || "GET")) : own(input, init); }) as any;
  });
  const has = (s: string) => page.waitForFunction((s: string) => document.querySelector("[role=dialog],[role=alertdialog]")?.textContent?.includes(s), { timeout: 10000 }, s).then(() => true, () => false), calls = () => page.evaluate(() => ({ ...(window as any).calls })), none = () => page.waitForFunction(() => !document.querySelector("[role=dialog],[role=alertdialog]"), { timeout: 5000 }).then(() => true, () => false);
  const press = (s: string) => page.evaluate((s: string) => ([...document.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent?.trim() === s).at(-1) as any)?.click(), s), shot = async (n: string) => { if (pictures) { await new Promise((r) => setTimeout(r, 300)); await page.screenshot({ path: join(pictures, `${n}.png`) as any }); } };
  await page.goto(`http://127.0.0.1:${port}/?t=smoke`); is("offers the new version with its notes", await has("Update to version 9.0.0?") && await has("Planets made of cheese")); await shot("update-offer");
  await press("Later"); await none(); let n = await calls(); is("nothing is downloaded without a yes", n.check === 1 && !n.download && !n.apply); is("a line stays under the title bar", await page.$('[data-update-bar="offered"]')); await shot("update-bar");
  await press("Download update"); is("asks again before it restarts", await has("ready to install")); n = await calls(); is("the download does not install by itself", n.download === 1 && !n.apply && !n.close); await shot("update-ready");
  await press("Later"); await none(); is("it can wait", !(await calls()).apply);
  await page.evaluate(() => { void (window as any).dialogs.open("settings"); }); await has("Updates from GitHub Releases"); is("settings shows the version card at the top", await page.waitForSelector("[data-settings-version]", { timeout: 5000 }).catch(() => null)); await press("Close"); await none();
  await page.evaluate(() => { void (window as any).dialogs.open("about"); }); await has("SMG Advanced Editor"); await press("Check for updates"); is("the download is still good after another look", await page.waitForSelector('[data-update-controls="ready"]', { timeout: 5000 }).catch(() => null) && (await calls()).download === 1); await shot("update-about");
  await press("Restart & install update"); is("then it installs and closes", await page.waitForFunction(() => (window as any).calls.apply === 1 && (window as any).calls.close === 1, { timeout: 8000 }).then(() => true, () => false));
  await page.evaluate(() => { window.name = "updated"; }); await page.reload(); is("shows once what is new", await has("was updated to version 1.0.0") && await has("The first one")); await press("Close"); is("and remembers it was read", await page.waitForFunction(() => (window as any).calls.read === 1, { timeout: 5000 }).then(() => true, () => false));
} finally { await browser.close(); worker.terminate(); }
console.log(failed ? `${failed} failed` : "Everything passed"); process.exit(failed ? 1 : 0);
