// PLAN-185: phone pictures of the Dice Market at the moments the owner's UX review (Fruit_Market_UX.pdf) looks at:
// buying, the Offer step (with a die picked), the Price step, the rush, the evening, a Market Day bid and an order due.
// Every computer plays itself; the person (seat 0) is played by a computer until the moment asked for.
// Usage: npx vite build --mode single && npx vite-node scripts/ux-shots.ts [out=e2e-output/ux] [w=390] [h=844] [seed=7]
//   [shots=buy,offer,pick,price,rush,evening,bid,due] [n=4]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { aiActFor, aiStep } from '../src/engine/ai';
import { activePlayer, beginBuying, endEvening, eveningOpen, finishReveal, newGame, orderDueToday, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { localGame } from '../src/ui/Setup';
import { SAVE_VERSION } from '../src/ui/store';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'e2e-output/ux'));
const W = Number(arg('w', '390')), H = Number(arg('h', '844')), SEED = Number(arg('seed', '7')), N = Number(arg('n', '4'));
const SHOTS = arg('shots', 'buy,offer,pick,price,rush,evening,bid,due').split(',');
const DIST = resolve(arg('dist', 'dist-single'));
const rivals = Array.from({ length: N - 1 }, () => ({ kind: 'ai' as const, level: 'normal' as const, name: '' }));
const cfg = localGame({ name: 'You', avatar: RIVALS[0].avatar }, rivals, rivals.map((_, i) => RIVALS[i + 1].avatar), rivals.map(() => ''), SEED, SEED,
  { perks: true, upgrades: true, marketDays: true });

/** One move by whoever must move; seat 0 too (as a computer). */
function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  if (s.phase === 'evening') { const o = s.players.findIndex((_, i) => eveningOpen(s, i)); return o >= 0 ? aiActFor(s, o) ?? endEvening(s, o) : endEvening(s, 0); }
  const n = aiStep(s) ?? aiActFor(s, 0);
  if (!n) throw new Error(`stuck in ${s.phase} on day ${s.day}`);
  return n;
}
/** The first state where `want` holds, playing on from `s`. */
function until(s: GameState, want: (x: GameState) => boolean): GameState | null {
  for (let i = 0; i < 20000; i++) {
    if (want(s)) return s;
    if (s.phase === 'over') return null;
    s = step(s);
  }
  return null;
}
const me = (s: GameState) => activePlayer(s) === 0;
const targets: Record<string, (s: GameState) => boolean> = {
  buy: (s) => s.day === 1 && s.phase === 'buy' && me(s),
  morning: (s) => s.day === 2 && s.phase === 'morning',
  offer: (s) => s.day === 1 && s.phase === 'stall' && me(s),
  pick: (s) => s.day === 1 && s.phase === 'stall' && me(s),
  nothing: (s) => s.day === 1 && s.phase === 'stall' && me(s),
  price: (s) => s.day === 1 && s.phase === 'bid' && (s.asks?.[0] ?? null) === null,
  rush: (s) => s.day === 1 && s.phase === 'reveal',
  evening: (s) => s.day === 1 && s.phase === 'evening' && eveningOpen(s, 0),
  bid: (s) => s.phase === 'order' && s.standing?.bids[0] === null,
  due: (s) => s.phase === 'stall' && me(s) && orderDueToday(s)?.holder === 0,
  over: (s) => s.phase === 'over',
  // PLAN-186: the results, reached by Lights out on the last evening (a finished game is not resumed)
  end: (s) => s.day === s.config.days && s.phase === 'reveal',
};

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const errors: string[] = [];
  for (const name of SHOTS) {
    const s = until(newGame(cfg), targets[name] ?? (() => false));
    if (!s) { console.log(`${name}: never reached`); continue; }
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: s });
    await ctx.addInitScript(([e]) => {
      if (sessionStorage.getItem('dm')) return;
      sessionStorage.setItem('dm', '1');
      localStorage.setItem('fm.save.dice', e as string);
      localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: true, still: true, music: false, analytics: false, reactions: true }));
      localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
    }, [env] as const);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${name}: ${String(e)}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    await p.goto(`file://${DIST}/index.html`);
    const cont = p.locator('[data-a="continue-dice"]');
    if (await cont.count()) await cont.click(); else console.log(`${name}: no continue button`);
    await p.waitForTimeout(3500);
    // past a morning sheet, if one is up
    const go = p.locator('footer.actionbar button:has-text("Start buying")');
    if (name !== 'morning' && await go.count()) { await go.click(); await p.waitForTimeout(1500); }
    if (name === 'end') {
      await p.waitForTimeout(4000);
      const see = p.locator('[data-a="dd-continue"]').first();
      if (await see.count()) { await see.click(); await p.waitForTimeout(3000); }
    }
    if (name === 'nothing') {
      const done = p.locator('[data-a="dd-pass"]');
      if (await done.count()) { await done.click(); await p.waitForTimeout(600); }
    }
    if (name === 'pick') {
      const die = p.locator('.dd-rack button:not([disabled]), [data-a^="dd-die"]:not([disabled])').first();
      if (await die.count()) { await die.click(); await p.waitForTimeout(600); }
    }
    await p.screenshot({ path: `${OUT}/${name}.png` });
    console.log(`${name}: day ${s.day} ${s.phase}`);
    await ctx.close();
  }
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
};
void main();
