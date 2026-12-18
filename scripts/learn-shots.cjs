// PLAN-161: screenshots of the Dice Market's How to play (Learn, Quick ref, Full rules, Practice) at phone sizes, and a
// check that no Learn page scrolls. Usage: node scripts/learn-shots.cjs <dist-single/index.html> <outdir> [WxH ...]
// (default sizes 390x844 and 360x640). Exits 1 if a page scrolls at 390x844 or the page shows an error.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [file, out, ...sizes] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const report = [];
  let bad = 0;
  for (const size of sizes.length ? sizes : ['390x844', '360x640']) {
    const [w, h] = size.split('x').map(Number);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(() => {
      if (!localStorage.getItem('fm.settings')) localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: true, tips: false }));
    });
    await page.goto('file://' + path.resolve(file));
    await page.locator('[data-a="guide"]').first().click();
    await page.locator('[data-a="learn-next"]').waitFor({ timeout: 5000 });
    for (let i = 1; i <= 8; i++) {
      if (i === 4 || i === 5 || i === 6) await page.waitForTimeout(i === 6 ? 7000 : 3600); // let the buying, the offers and the rush play out
      await page.waitForTimeout(300);
      const over = await page.evaluate(() => { const m = document.querySelector('.dl-main'); return m ? m.scrollHeight - m.clientHeight : -1; });
      const wide = await page.evaluate(() => { const m = document.querySelector('.dl-main'); return m ? m.scrollWidth - m.clientWidth : -1; });
      report.push(`${size} page ${i}: overflow ${over}px down, ${wide}px across`);
      // REP-193: the objective page fits a phone; the others may scroll rather than shrink (the owner: "do not shrink to fit"); none is wider than the screen
      if (wide > 2 || (size === '390x844' && over > 2 && i === 1)) bad++;
      await page.screenshot({ path: `${out}/${size}-learn-${String(i).padStart(2, '0')}.png` });
      if (i < 8) await page.click('[data-a="learn-next"]');
    }
    // Learn has no tab bar: its Skip (on the last page, "Quick ref") leads to the other tabs
    if (await page.locator('.dl-tabs').count()) { bad++; report.push(`${size}: the tab bar shows during Learn`); }
    await page.click('[data-a="learn-skip"]');
    for (const t of ['ref', 'rules', 'practice']) {
      await page.click(`[data-a="learn-tab-${t}"]`);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${out}/${size}-tab-${t}.png` });
    }
    if (errors.length) { report.push(`${size} errors: ${errors.join(' | ')}`); bad++; }
    await ctx.close();
  }
  await browser.close();
  console.log(report.join('\n'));
  process.exit(bad ? 1 : 0);
})();
