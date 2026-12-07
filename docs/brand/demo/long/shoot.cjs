const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 582 }, deviceScaleFactor: 1.25 });
  for (const [name, path] of [["agent","/agent"],["s3","/s/3"],["how","/how"],["activity","/activity"],["schedules","/schedules"],["d1","/d/1"]]) {
    await p.goto("https://usediviso.vercel.app" + path, { waitUntil: "networkidle" });
    await p.waitForTimeout(6000);
    await p.screenshot({ path: `pages/${name}.png`, fullPage: true });
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    console.log(name, h, (await p.innerText("main").catch(()=>"" )).slice(0,300).replace(/\n/g," | "));
  }
  await b.close();
})();
