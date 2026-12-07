const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25 });
  await p.goto("https://explorer-test.qday.info/tx/0x3742dd79d77af2c16d9c911021f85f0f4500511483efdf4aeb94e89a7ad747a8", { waitUntil: "networkidle", timeout: 90000 });
  await p.waitForTimeout(8000);
  await p.screenshot({ path: "pages/expl.png", fullPage: true });
  console.log(await p.evaluate(() => document.documentElement.scrollHeight));
  await b.close();
})();
