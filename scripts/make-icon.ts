// Draws docs/logo.svg into web/icon.png (256 px) and web/icon.ico (16 to 256 px). Needs Microsoft Edge.
import puppeteer from "puppeteer-core";
import { join } from "node:path";
const root = join(import.meta.dir, ".."), svg = await Bun.file(join(root, "docs/logo.svg")).text();
const browser = await puppeteer.launch({ executablePath: process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
const page = await browser.newPage(), sizes = [16, 24, 32, 48, 64, 128, 256], shots: Uint8Array[] = [];
for (const s of sizes) {
  await page.setViewport({ width: s, height: s });
  await page.setContent(`<body style="margin:0;background:transparent">${svg.replace(/width="512" height="512"/, `width="${s}" height="${s}" style="display:block"`)}</body>`);
  shots.push(await page.screenshot({ omitBackground: true, type: "png" }) as Uint8Array);
}
await browser.close();
await Bun.write(join(root, "web/icon.png"), shots.at(-1)!);
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((s, i) => { const o = 6 + i * 16; head[o] = head[o + 1] = s === 256 ? 0 : s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(shots[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += shots[i].length; });
await Bun.write(join(root, "web/icon.ico"), Buffer.concat([head, ...shots.map((s) => Buffer.from(s))]));
