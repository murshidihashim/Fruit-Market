// PLAN-154: the app opens on the Dice Market's home. This run checks, in a phone-sized headless browser: the home with
// its two ways to play, How to play (Learn, Quick ref, Full rules) and back, a game against the computers started from the set-up
// (no choice of rules on it), left for Home and waiting there with Continue; then the Classic icon opens the Classic
// home (none of the Dice Market's buttons on it) and its own button, and Back, return to the Dice Market.
// Usage: node scripts/e2e-dice.cjs <dist-single/index.html> <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [file, out] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    if (!localStorage.getItem('fm.settings')) localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: true, tips: false }));
  });
  const fail = async (why) => { await page.screenshot({ path: `${out}/dice-fail.png` }); console.error(`dice home: ${why}`); await browser.close(); process.exit(1); };
  const shown = async (sel, ms = 5000) => page.locator(sel).first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);

  await page.goto('file://' + path.resolve(file));
  if (!await shown('.dh [data-a="dice-computer"]')) await fail('the app did not open on the Dice Market\'s home');
  for (const a of ['dice-phone', 'guide', 'classic']) if (!await shown(`.dh [data-a="${a}"]`, 1000)) await fail(`no ${a} on the Dice Market's home`);
  if (await page.locator('.dh [data-tab]').count()) await fail('the Classic modes are on the Dice Market\'s home');
  await page.screenshot({ path: `${out}/dice-01-home.png` });

  // How to play (PLAN-161): Learn opens first with no tab bar, Next steps through, Skip opens the Quick ref, Full rules is a tab, Close goes home
  await page.click('[data-a="guide"]');
  if (!await shown('[data-a="learn-next"]')) await fail('How to play did not open on Learn');
  await page.screenshot({ path: `${out}/dice-02-guide.png` });
  await page.click('[data-a="learn-next"]');
  if (!await shown('.dl-prog small:has-text("2 / 7")', 2000)) await fail('Next did not move to page 2');
  if (await page.locator('.dl-tabs').count()) await fail('the tab bar shows during Learn');
  await page.click('[data-a="learn-skip"]');
  if (!await shown('[data-a="quick-ref"]', 2000)) await fail('Skip did not open the Quick ref');
  await page.click('[data-a="learn-tab-rules"]');
  if (!await shown('[data-a="guide-full"]', 2000)) await fail('the full rules did not open');
  await page.click('[data-a="guide-done"]');
  if (!await shown('.dh [data-a="dice-computer"]')) await fail('Close did not return to the Dice Market\'s home');

  // A game against the computers: the set-up has no choice of rules, and starts a Dice Market game
  await page.click('[data-a="dice-computer"]');
  if (!await shown('button:has-text("Start game")')) await fail('the set-up did not open');
  if (await page.locator('[aria-label="Rules"]').count()) await fail('the set-up still offers a choice of rules');
  await page.screenshot({ path: `${out}/dice-03-setup.png` });
  await page.click('button:has-text("Start game")');
  if (!await shown('[aria-label="Menu"]', 15000)) await fail('the game did not open');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/dice-04-game.png` });
  const kept = await page.evaluate(() => !!localStorage.getItem('fm.save.dice') && !localStorage.getItem('fm.save.play'));
  if (!kept) await fail('the game was not kept in the Dice Market\'s own slot');
  await page.click('[aria-label="Menu"]', { force: true });
  await page.locator('.game-menu button:has-text("Home")').click();
  if (!await shown('.dh [data-a="continue-dice"]')) await fail('the waiting game has no Continue on the Dice Market\'s home');

  // The Classic edition: apart, with its own modes and a way back
  await page.click('[data-a="classic"]');
  if (!await shown('[data-tab="custom"]')) await fail('the Classic icon did not open the Classic home');
  if (await page.locator('[data-a="continue-dice"], [data-a="dice-computer"]').count()) await fail('the Dice Market shows on the Classic home');
  await page.screenshot({ path: `${out}/dice-05-classic.png` });
  await page.click('[data-a="to-dice"]');
  if (!await shown('.dh [data-a="continue-dice"]')) await fail('the Classic home\'s button did not return to the Dice Market');
  await page.waitForTimeout(400); // the history entry the Classic home held is given back first (App.tsx popAway)
  await page.click('[data-a="classic"]');
  if (!await shown('[data-tab="custom"]')) await fail('the Classic home did not open again');
  await page.waitForTimeout(400);
  await page.goBack();
  if (!await shown('.dh [data-a="continue-dice"]')) await fail('Back on the Classic home did not return to the Dice Market');
  // A reload keeps the edition shown in this visit
  await page.click('[data-a="classic"]');
  await page.reload();
  if (!await shown('[data-tab="custom"]')) await fail('a reload left the Classic edition');

  if (errors.length) await fail(`errors in the page: ${errors.join(' | ')}`);
  console.log('dice home: PASS (home, How to play, set-up, game kept in its slot, Continue, Classic apart and back)');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
