// The Dice Market's screens from start to finish, as a player meets them, captured from the real app at phone size
// (390 x 844) for a UI/UX walkthrough (scripts/ux-book.ts makes docs/ux/dice-market-screens.pdf from them). The screens before a game are reached by tapping, as a player does;
// each step of a game is reached by letting the computer play the person's seat up to that moment (engine aiActFor),
// saving the game where the app keeps it (slot 'dice') and opening it with Continue. One game, 3 stalls (you against an
// Easy and a Normal computer), every switch on, a fixed seed, so the same screens come out each time.
// Usage: npx vite-node scripts/ux-flow.ts [out=e2e-output/ux] [file=dist-single/index.html]  (build first: npx vite build --mode single)
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { aiActFor, aiStep } from '../src/engine/ai';
import { activePlayer, beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { localGame } from '../src/ui/Setup';
import { SAVE_VERSION } from '../src/ui/store';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = arg('out', 'e2e-output/ux');
const FILE = resolve(arg('file', 'dist-single/index.html'));
const SEED = Number(arg('seed', '7'));
const ME = 0;

// ---------- the game, step by step ----------
// you play the first shopkeeper; the two computers are the next two, each with its own name and face
const cfg = localGame({ name: 'You', avatar: RIVALS[0].avatar }, [
  { kind: 'ai', level: 'easy', name: '' }, { kind: 'ai', level: 'normal', name: '' },
], [RIVALS[1].avatar, RIVALS[2].avatar], ['', ''], 7, SEED, { perks: true, upgrades: true, marketDays: true });
/** One step of the game: the morning opens buying, the rush closes, the person's seat is played as a computer would. */
function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  if (s.phase === 'evening') {
    // every stall closes its own evening; the computers choose for themselves, your seat buys nothing and closes
    const open = s.players.findIndex((_, i) => eveningOpen(s, i));
    if (open < 0) throw new Error(`evening of day ${s.day} with no stall open`);
    return open === ME ? endEvening(s, ME) : aiActFor(s, open) ?? endEvening(s, open);
  }
  const n = aiStep(s) ?? aiActFor(s, ME);
  if (!n) throw new Error(`stuck in ${s.phase} on day ${s.day}`);
  return n;
}
function until(s: GameState, want: (x: GameState) => boolean, what: string): GameState {
  for (let i = 0; i < 4000; i++) { if (want(s)) return s; if (s.phase === 'over') break; s = step(s); }
  throw new Error(`never reached: ${what}`);
}
const mine = (s: GameState) => activePlayer(s) === ME;

export interface Shot { id: string; title: string; state?: GameState; open?: string }
function gameShots(): Shot[] {
  const out: Shot[] = [];
  let s = newGame(cfg);
  const take = (id: string, title: string, want: (x: GameState) => boolean) => { s = until(s, want, title); out.push({ id, title, state: structuredClone(s) }); };
  take('g01-morning', 'Day 1 morning', (x) => x.phase === 'morning' && x.day === 1);
  take('g02-buy', 'Day 1 buying, your turn', (x) => x.phase === 'buy' && mine(x));
  take('g03-offer', 'Day 1 offer, your turn', (x) => x.phase === 'stall' && mine(x));
  take('g04-price', 'Day 1 price', (x) => x.phase === 'bid' && x.asks?.[ME] === null);
  take('g05-rush', 'Day 1 rush', (x) => x.phase === 'reveal');
  take('g06-evening', 'Day 1 evening', (x) => x.phase === 'evening');
  take('g07-morning2', 'Day 2 begins', (x) => x.day === 2);
  take('g08-order', 'Day 3 Market Day: standing order bid', (x) => x.phase === 'order' && x.day === 3 && mine(x));
  take('g09-buy3', 'Day 3 buying', (x) => x.phase === 'buy' && x.day === 3 && mine(x));
  take('g10-offer5', 'Day 5 offer', (x) => x.phase === 'stall' && x.day === 5 && mine(x));
  take('g11-evening6', 'Day 6 evening', (x) => x.phase === 'evening' && x.day === 6);
  take('g12-offer7', 'Day 7 offer, the last day', (x) => x.phase === 'stall' && x.day === 7 && mine(x));
  // a finished game is not kept for Continue: the last day's rush is opened, and the app plays on to the results
  take('g13-rush7', 'Day 7 rush, then the results', (x) => x.phase === 'reveal' && x.day === 7);
  return out;
}

// ---------- the browser ----------
const settings = JSON.stringify({ sound: false, haptics: false, fast: true, tips: false, still: true });
const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  /** A new phone. `tips`: the first-game tips show (a first game); otherwise they are marked done, so each screen is
   *  seen as a returning player sees it. */
  const fresh = async (tips = false) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await ctx.addInitScript(({ set, tips: on }) => {
      if (!localStorage.getItem('fm.settings')) localStorage.setItem('fm.settings', set);
      if (!on && !localStorage.getItem('fm.tutorial')) localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
    }, { set: settings, tips });
    return ctx.newPage();
  };
  const snap = async (p: Awaited<ReturnType<typeof fresh>>, id: string) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${id}.png` }); console.log(id); };

  // before a game: tapped as a player does
  let p = await fresh();
  await p.goto(`file://${FILE}`);
  await p.locator('[data-a="dice-computer"]').waitFor();
  await snap(p, 'a01-home');
  await p.click('[data-a="guide"]');
  await p.locator('.dg').waitFor();
  await snap(p, 'a02-guide-1');
  for (const [i, y] of [[2, 700], [3, 1400], [4, 2100], [5, 9999]] as const) { await p.evaluate((top) => document.querySelector('.dg-page main')?.scrollTo(0, top), y); await snap(p, `a02-guide-${i}`); }
  await p.click('[data-a="guide-done"]');
  await p.click('[data-a="settings"]');
  await snap(p, 'a03-settings');
  await p.goBack();
  await p.locator('[data-a="dice-computer"]').waitFor();
  await p.click('[data-a="dice-computer"]');
  await p.locator('button:has-text("Start game")').waitFor();
  await snap(p, 'a04-setup-computer');
  await p.evaluate(() => document.querySelector('.sb-local main, .sb-local .scroll')?.scrollTo(0, 9999));
  await snap(p, 'a05-setup-computer-2');
  await p.goBack();
  await p.click('[data-a="dice-phone"]');
  await p.locator('button:has-text("Start game")').waitFor();
  await snap(p, 'a06-setup-phone');
  await p.goBack();
  await p.click('[data-a="classic"]');
  await p.locator('[data-tab="custom"]').waitFor();
  await snap(p, 'a07-classic');
  await p.context().close();

  // a game: each moment saved and opened with Continue
  const shots = gameShots();
  // a first game's tip, once (on the first buying turn); every other screen without tips
  const buy = shots.find((x) => x.id === 'g02-buy');
  const runs: (Shot & { tips?: boolean })[] = [...shots.slice(0, 2), ...(buy ? [{ ...buy, id: 'g02t-first-game-tip', tips: true }] : []), ...shots.slice(2)];
  for (const sh of runs) {
    p = await fresh(sh.tips);
    const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: sh.state });
    await p.addInitScript((e) => { if (!sessionStorage.getItem('ux')) { sessionStorage.setItem('ux', '1'); localStorage.setItem('fm.save.dice', e); } }, env);
    await p.goto(`file://${FILE}`);
    await p.locator('[data-a="continue-dice"]').waitFor();
    if (sh.id === 'g01-morning') await snap(p, 'a08-home-continue');
    await p.click('[data-a="continue-dice"]');
    await p.locator('[aria-label="Menu"]').waitFor({ timeout: 15000 });
    await snap(p, sh.id);
    if (sh.id === 'g10-offer5') {
      // PLAN-155: a tap on a card's rival dice shows them large
      const rd = p.locator('[data-a^="dd-rivals-"]:visible').first();
      if (await rd.count()) { await rd.click(); await snap(p, 'g10b-rivals-large'); await p.keyboard.press('Escape'); }
    }
    if (sh.id === 'g02-buy') { await p.click('[aria-label="Menu"]', { force: true }); await snap(p, 'g02b-menu'); }
    if (sh.id === 'g13-rush7') {
      const scores = p.locator('[data-a="dice-scores"]');
      for (let i = 0; i < 30 && !await scores.isVisible(); i++) {
        // tap on through what the rush and the end of the day show, as a player would
        const next = p.locator('button.primary:visible, .jp-main:visible').last();
        if (await next.count()) await next.click({ timeout: 2000 }).catch(() => undefined);
        await p.waitForTimeout(1500);
      }
      await snap(p, 'g14-results');
      for (const [k, y] of [[2, 700], [3, 1500], [4, 9999]] as const) {
        await p.evaluate((top) => { for (const el of document.querySelectorAll<HTMLElement>('*')) if (el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el).overflowY !== 'visible') el.scrollTo(0, top); }, y);
        await snap(p, `g14-results-${k}`);
      }
    }
    await p.context().close();
  }
  await browser.close();
};
void main();
