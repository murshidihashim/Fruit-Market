// PLAN-178: in a Dice Market the evening lies on the buying screen with your rack between its sheet and its bar. Live
// 1.58.0 drew the "Build" button under the rack once an upgrade was chosen, so no upgrade could be built. This run
// plays a game against the computers, in a phone-sized headless browser, to the first evening with an offer you can
// afford; chooses it; checks that "Build" is the topmost thing where it is drawn (nothing lies over it); presses it;
// and checks the upgrade is built. Run at two phone sizes (the short one draws the offers compact: choosing one opens
// its card, which is closed first).
// Usage: node scripts/e2e-dice-evening.cjs <dist-single/index.html> <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SIZES = [{ width: 390, height: 844 }, { width: 375, height: 667 }];

async function one(browser, file, out, size) {
  const tag = `${size.width}x${size.height}`;
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    if (!localStorage.getItem('fm.settings')) localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: true, tips: false }));
    if (!localStorage.getItem('fm.tutorial')) localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
  });
  const fail = async (why) => { await page.screenshot({ path: `${out}/dice-evening-fail-${tag}.png` }); throw new Error(`dice evening ${tag}: ${why}`); };
  const vis = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  const tap = async (sel) => { if (!await vis(sel)) return false; await page.locator(sel).first().tap({ timeout: 2000 }).catch(() => {}); return true; };

  await page.goto('file://' + path.resolve(file));
  await page.locator('.dh [data-a="dice-computer"]').waitFor({ timeout: 15000 });
  await page.click('[data-a="dice-computer"]');
  await page.click('button:has-text("Start game")');
  await page.locator('[aria-label="Menu"]').waitFor({ timeout: 15000 });

  // Play (no buying, no selling) to an evening with an offer that can be built now.
  const deadline = Date.now() + 4 * 60 * 1000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    if (await page.locator('[data-up]:not([aria-disabled])').count() && await vis('.ev-lock')) { ready = true; break; }
    let acted = false;
    for (const sel of [
      '.ft-pop button:has-text("Got it")', '.trait-card',
      'button:has-text("Start buying")', 'button:has-text("Skip buying")', 'button:has-text("Done buying")',
      '[data-a="ob-pass"]', '[data-a="dd-pass"]', '[data-a="dd-skip"]', '[data-a="dd-continue"]',
      'button:has-text("Lights out")', 'button:has-text("Continue")',
    ]) if (await tap(sel)) { acted = true; break; }
    await page.waitForTimeout(acted ? 300 : 200);
  }
  if (!ready) await fail('no evening with an upgrade to build was reached');
  await page.waitForTimeout(800); // the sheet has settled
  const offer = page.locator('[data-up]:not([aria-disabled])').first();
  const id = await offer.getAttribute('data-up');
  await offer.tap();
  await page.waitForTimeout(500);
  // Drawn compact, choosing an offer opens its whole card over the table: close it.
  if (await page.locator('.cd-pop.ev-card').count()) { await page.locator('.cd-pop.ev-card .btn').tap(); await page.waitForTimeout(500); }
  const build = page.locator('.ev-lock .btn.primary');
  if (!/^Build /.test(await build.textContent().catch(() => ''))) await fail('choosing an upgrade did not bring up its Build button');
  await page.screenshot({ path: `${out}/dice-evening-${tag}.png` });
  // Nothing lies over the button: the topmost element at its centre is the button (or inside it).
  const clear = await build.evaluate((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && b.contains(top); });
  if (!clear) await fail('the Build button lies under something else and cannot be pressed');
  await build.tap({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(1500);
  // The game kept on this phone has the upgrade on your stall (you are the first stall).
  const ups = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('fm.save.dice')).game.players[0].upgrades; } catch { return null; } });
  if (!ups?.includes(id)) await fail(`pressing Build did not build ${id} (built: ${JSON.stringify(ups)})`);
  if (errors.length) await fail(`errors in the page: ${errors.join(' | ')}`);
  console.log(`dice evening ${tag}: built ${id}`);
  await ctx.close();
}

(async () => {
  const [file, out] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const size of SIZES) await one(browser, file, out, size);
    console.log('dice evening: PASS (an upgrade chosen and built at two phone sizes; nothing over the Build button)');
  } catch (e) {
    console.error(String(e.message ?? e));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
