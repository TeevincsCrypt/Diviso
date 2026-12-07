const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 });
  for (let n = 1; n <= 7; n++) {
    await p.goto(`file://${__dirname}/thread.html#${n}`); await p.reload(); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250);
    await p.screenshot({ path: `${__dirname}/diviso-thread-${n}.png` });
  }
  await b.close(); console.log("ok");
})();
