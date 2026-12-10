// Exports announce.html frame by frame (deterministic), then the frames + soundtrack are muxed with ffmpeg.
// Usage: node render.mjs <framesDir> [fps=30]   (needs Playwright with Chromium)
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2], fps = Number(process.argv[3] || 30);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; pg.on("pageerror", (e) => errs.push(String(e)));
await pg.goto("file://" + join(here, "announce.html"));
await pg.evaluate(() => window.ready);
const total = Math.round((await pg.evaluate(() => window.DURATION)) * fps);
for (let i = 0; i < total; i++) {
  await pg.evaluate((t) => window.render(t), i / fps);
  await pg.screenshot({ path: join(out, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
  if (i % 150 === 0) console.log(`frame ${i}/${total}`);
}
console.log("done", total, "frames; errors:", errs);
await b.close();
