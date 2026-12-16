// PLAN-167: two independent browsers open a Dice Market room from the Dice home, join it with the invite link, add a
// computer, and play the 7-day game to the end through the real server. A refresh mid-game rejoins. Every room view
// each phone received is checked: no rival's prices before every stall's are in, no rival's rack, no random state.
// Usage: node scripts/e2e-dice-online.cjs <base-url> <screenshot-dir>
const { chromium } = require('playwright');
const { saveDiagnostics } = require('./e2e-diagnostics.cjs');
const { pickShopkeeper } = require('./e2e-pick.cjs');
const players = [];
const [base = 'http://127.0.0.1:8787', out = '.'] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const mk = async (tag) => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: true })));
    const page = await ctx.newPage();
    const frames = [];
    const errors = [];
    const consoleLog = [];
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
    page.on('console', (m) => consoleLog.push(`${m.type()}: ${m.text()}`));
    page.on('websocket', (ws) => ws.on('framereceived', (f) => frames.push(typeof f.payload === 'string' ? f.payload : '')));
    const P = { page, frames, errors, consoleLog, tag, ctx };
    players.push(P);
    return P;
  };
  const A = await mk('A');
  const B = await mk('B');
  const shot = (p, n) => p.page.screenshot({ path: `${out}/dice-online-${n}.png` });

  await A.page.goto(base);
  await A.page.click('[data-a="dice-friends"]');
  await A.page.fill('#online-name', 'Murshidi');
  await A.page.click('[data-a="open-room"]');
  await A.page.waitForSelector('#invite-link');
  await A.page.waitForSelector('[data-a="dice-room-game"]');
  const link = await A.page.inputValue('#invite-link');
  await shot(A, '01-lobby');
  console.log('invite link', link);

  await B.page.goto(link);
  await B.page.fill('#online-name', 'Friend');
  await B.page.click('button:has-text("Join the game")');
  await B.page.waitForSelector('text=Friend (you)');
  await A.page.click('button[aria-label="Put a computer at this stall"]');
  await A.page.waitForSelector('text=/Computer 1/');
  await A.page.click(`button:has-text("I'm ready")`);
  await B.page.click(`button:has-text("I'm ready")`);
  await A.page.click('button:has-text("Start the game")');
  await Promise.all([pickShopkeeper(A), pickShopkeeper(B)]);
  await Promise.all([A.page.waitForSelector('.game'), B.page.waitForSelector('.game')]);
  console.log('match started on both devices');

  let refreshed = false;
  const step = async (P) => {
    const p = P.page;
    const vis = async (sel) => { const l = p.locator(sel).first(); return (await l.count()) && (await l.isVisible().catch(() => false)) && !(await l.isDisabled().catch(() => true)) ? l : null; };
    const tap = async (sel) => {
      const l = await vis(sel);
      if (!l) return false;
      // One picture of each step the first time this phone acts in it, and of what it shows right after.
      const key = `${P.tag}-${sel.replace(/[^a-z]+/gi, '-').slice(0, 24)}`;
      if (!P.seen) P.seen = new Set();
      const first = !P.seen.has(key);
      if (first) { P.seen.add(key); await shot(P, `step-${key}`); }
      await l.click({ timeout: 2000 });
      await p.waitForTimeout(120);
      if (first) await shot(P, `step-${key}-after`);
      return true;
    };
    if (await p.locator('.results').count()) return 'done';
    // Buying: up to three dice a day from the Wholesale Market, then Done.
    if (await vis('button:has-text("Done buying"), button:has-text("Skip buying")')) {
      const bought = (P.bought ??= {});
      const day = await p.locator('.tk-day').first().getAttribute('aria-label', { timeout: 500 }).catch(() => '');
      if ((bought[day] ?? 0) < 3 && await tap('[data-a^="m-"]:not([disabled])')) { bought[day] = (bought[day] ?? 0) + 1; P.buys = (P.buys ?? 0) + 1; return 'buy'; }
    }
    // Offer: a ripe die that a customer takes, then a lit tray.
    if (await vis('.sl-tray.lit')) { await tap('.sl-tray.lit'); P.offers = (P.offers ?? 0) + 1; return 'place'; }
    if (await vis('[data-a="dd-pass"]') && await tap('.sl-die:not(.off):not(.on)')) return 'pick';
    for (const sel of [
      '.ft-pop button:has-text("Got it")', '.trait-card',
      'button:has-text("Start buying")', 'button:has-text("Skip buying")', 'button:has-text("Done buying")',
      '[data-a="ob-pass"]', '[data-a="dd-pass"]', '[data-a="dd-confirm"]', '[data-a="dd-skip"]', '[data-a="dd-continue"]',
      'button:has-text("Lights out")', 'button:has-text("Continue")', 'button:has-text("See results")',
    ]) if (await tap(sel)) return sel;
    return 'idle';
  };

  const deadline = Date.now() + (+process.env.E2E_MINUTES || 10) * 60 * 1000;
  let done = false;
  let idle = 0;
  let n = 0;
  let prev = '';
  while (Date.now() < deadline) {
    const [ra, rb] = [await step(A).catch((e) => `err ${e.message.split('\n')[0]}`), await step(B).catch((e) => `err ${e.message.split('\n')[0]}`)];
    if (process.env.E2E_DEBUG && (ra !== 'idle' || rb !== 'idle') && `${ra}${rb}` !== prev) { prev = `${ra}${rb}`; console.log(n, ra, '|', rb); }
    n++;
    if (ra === 'done' && rb === 'done') { done = true; break; }
    idle = ra === 'idle' && rb === 'idle' ? idle + 1 : 0;
    if (idle === 60) { await shot(A, `stuck-A-${Date.now()}`); await shot(B, `stuck-B-${Date.now()}`); console.log('both idle for a while'); }
    const day = await A.page.locator('.tk-day').first().getAttribute('aria-label', { timeout: 500 }).catch(() => '');
    if (!refreshed && (day || '').startsWith('Day 2 ')) {
      refreshed = true;
      await A.page.reload();
      await A.page.waitForSelector('.game', { timeout: 20000 });
      console.log('A refreshed and is back in the game');
      await shot(A, '02-after-refresh');
    }
    await A.page.waitForTimeout(150);
  }
  await shot(A, '03-results-A');
  await shot(B, '03-results-B');

  // A rematch in the same room, then A goes Home mid-game and comes back through the Dice home's "Back to your room".
  let rematch = false, back = false;
  if (done) {
    await A.page.click('button:has-text("Rematch")');
    await B.page.click('button:has-text("Rematch")');
    await Promise.all([A.page.waitForSelector('.game .tk-day', { timeout: 20000 }), B.page.waitForSelector('.game .tk-day', { timeout: 20000 })]);
    rematch = (await A.page.locator('.tk-day').first().getAttribute('aria-label')).startsWith('Day 1 of 7');
    await A.page.click('[aria-label="Menu"]', { force: true });
    await A.page.locator('.game-menu button:has-text("Home")').click();
    // "Leave the match?": a computer plays for A until A comes back.
    await A.page.getByRole('button', { name: 'Leave', exact: true }).click();
    await A.page.waitForSelector('[data-a="dice-room-back"]', { timeout: 10000 });
    await shot(A, '04-home-back-to-room');
    await A.page.click('[data-a="dice-room-back"]');
    await A.page.waitForSelector('.game .tk-day', { timeout: 20000 });
    back = true;
  }
  console.log('rematch started:', rematch, '| back to the room from the Dice home:', back);

  const views = (P) => P.frames.map((f) => { try { return JSON.parse(f); } catch { return null; } }).filter((m) => m && m.t === 'room' && m.game);
  let leaks = 0, priceFrames = 0, rackFrames = 0;
  for (const P of [A, B]) for (const v of views(P)) {
    const g = v.game;
    if (g.rng !== 0) leaks++;
    g.players.forEach((pl, i) => {
      if (i === v.you) return;
      if (g.phase === 'bid') {
        priceFrames++;
        if (g.asks && g.asks[i] && g.asks[i].length) leaks++;
        if (g.fruitAsks && g.fruitAsks[i] && Object.keys(g.fruitAsks[i]).length) leaks++;
      }
      if (['morning', 'order', 'buy', 'evening'].includes(g.phase)) {
        rackFrames++;
        if (Object.values(pl.stock).flat().some((x) => x !== 0)) leaks++;
      }
    });
    if (JSON.stringify(v).includes('"pending"')) leaks++;
  }
  const last = views(A).at(-1);
  console.log('dice bought', A.buys ?? 0, B.buys ?? 0, '| dice offered', A.offers ?? 0, B.offers ?? 0);
  console.log('finished:', done, '| phase', last && last.game.phase, '| price frames', priceFrames, '| rack frames', rackFrames, '| leaks:', leaks, '| refreshed:', refreshed);
  console.log('page errors:', [...A.errors, ...B.errors]);
  await browser.close();
  if (!done || leaks || !refreshed || A.errors.length || B.errors.length || !priceFrames || !A.offers || !B.offers || !rematch || !back) process.exit(1);
})().catch(async (e) => {
  console.error('FAIL', e.message);
  await saveDiagnostics(players, out, 'dice-online');
  process.exit(1);
});
