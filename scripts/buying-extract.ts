// The Dice Market's lorry unloading and the start of buying, taken out of the game so the owner can try changes to its
// animation (owner, 2026-12-15: "extract the animation from when fruits are being stocked to when players are
// buying fruit"). It follows morning-animation.html: Start buying has just been tapped. The lorry's crates go from the
// market's name to their lanes; the screen turns into the buying screen; the first stall (a computer) buys; then it is
// your turn, and tapping a price buys a die, as in the game.
// It builds a real Day 2 (seeded, so the same screens each time), plays it in the built game and copies each screen the
// game shows on the way (every style rule, its pictures): the unloading, the computer's turn, your turn, and your turn
// after buying from each lane. The editor (buying-editor.html) plays the moves between them; its start values are the
// game's own (src/ui/motion.ts BEAT.lorry, BEAT.rival, BEAT.piece, FEEL.travel). Nothing in the game changes.
// Usage: npx vite-node scripts/buying-extract.ts [out=docs/ux/buying-animation.html] [file=dist-single/index.html]
//        (build first: npx vite build --mode single)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, buy as buyDie, endBuyTurn, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import type { FruitId } from '../src/engine/data';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { dealsOf } from '../src/ui/game/animator';
import { deliveryBoxes } from '../src/ui/tableModel';
import { SAVE_VERSION } from '../src/ui/store';
import { localGame } from '../src/ui/Setup';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'docs/ux/buying-animation.html'));
const FILE = resolve(arg('file', 'dist-single/index.html'));
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

// ---------- the Day 2 of morning-extract.ts (you against an Easy and a Normal computer, everything on, seed 7) ----------
const cfg = localGame({ name: 'You', avatar: RIVALS[0].avatar }, [{ kind: 'ai', level: 'easy', name: '' }, { kind: 'ai', level: 'normal', name: '' }],
  [RIVALS[1].avatar, RIVALS[2].avatar], ['', ''], 7, 7, { perks: true, upgrades: true, marketDays: true });
function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  if (s.phase === 'evening') { const o = s.players.findIndex((_, i) => eveningOpen(s, i)); return o === 0 ? endEvening(s, 0) : aiActFor(s, o) ?? endEvening(s, o); }
  const n = aiStep(s) ?? aiActFor(s, 0);
  if (!n) throw new Error(`stuck in ${s.phase} on day ${s.day}`);
  return n;
}
let s = newGame(cfg);
for (let i = 0; i < 4000 && !(s.day === 2 && s.phase === 'morning'); i++) s = step(s);
if (!(s.day === 2 && s.phase === 'morning')) throw new Error('never reached the Day 2 morning');

// What happens, from the engine: the crates of today's lorry, and the computers' purchases before your turn.
const buy = beginBuying(s);
const crates = deliveryBoxes(buy).map((c) => ({ f: c.f, pos: c.pos, n: c.n }));
const rivals: { p: number; name: string; deals: { f: string; pos: number; n: number }[] }[] = [];
let at = buy;
for (let i = 0; i < 10 && at.phase === 'buy' && at.order[at.turn] !== 0; i++) {
  const p = at.order[at.turn];
  const next = aiStep(at);
  if (!next) break;
  // one computer's turn can be several steps (one purchase each): one entry for the turn
  const deals = dealsOf(at, next).filter((d) => d.n > 0);
  const last = rivals[rivals.length - 1];
  if (last && last.p === p) last.deals.push(...deals);
  else rivals.push({ p, name: at.players[p].name, deals });
  at = next;
}
if (at.phase !== 'buy' || at.order[at.turn] !== 0) throw new Error('the buying did not reach your turn');

// After your purchase from a lane and Done buying: the stalls still to buy (their dice, as above).
type Turn = { p: number; name: string; deals: { f: string; pos: number; n: number }[] };
function laterBuyers(lane: string): Turn[] {
  const [, f, pos] = lane.split('-');
  let g = endBuyTurn(buyDie(at, 0, f as FruitId, Number(pos)), 0);
  const out: Turn[] = [];
  for (let i = 0; i < 20 && g.phase === 'buy'; i++) {
    const p = g.order[g.turn];
    const next = aiStep(g);
    if (!next) break;
    const deals = dealsOf(g, next).filter((d) => d.n > 0);
    const last = out[out.length - 1];
    if (last && last.p === p) last.deals.push(...deals);
    else out.push({ p, name: g.players[p].name, deals });
    g = next;
  }
  return out;
}

const EDITOR = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'buying-editor.html'), 'utf8');

interface Shot { html: string; body: string; srcs: string[] }

const main = async () => {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: s });
  // The game at the Day 2 morning, Start buying tapped.
  const start = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript((e) => {
      if (sessionStorage.getItem('mx')) return;
      sessionStorage.setItem('mx', '1');
      localStorage.setItem('fm.save.dice', e);
      localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: false, still: false, music: false, analytics: false, reactions: true }));
      localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
    }, env);
    const p = await ctx.newPage();
    await p.goto(`file://${FILE}`);
    await p.click('[data-a="continue-dice"]');
    const go = p.locator('button:has-text("Start buying")').first();
    await go.waitFor();
    await p.waitForTimeout(3500);
    await go.click();
    return { p, ctx };
  };
  // A copy of the screen as it is now: the app without the flying pieces, the pictures by number.
  const shot = (p: import('playwright').Page): Promise<Shot> => p.evaluate(() => {
    const app = document.getElementById('app')!.cloneNode(true) as HTMLElement;
    app.querySelectorAll('.sprite, .floattext, .ptag').forEach((x) => x.remove());
    const srcs: string[] = [];
    app.querySelectorAll('img').forEach((im) => {
      const live = im as HTMLImageElement;
      srcs.push(live.currentSrc || live.src);
      im.setAttribute('data-mx-src', String(srcs.length - 1));
      im.removeAttribute('src'); im.removeAttribute('srcset'); im.setAttribute('loading', 'eager');
    });
    return { html: app.innerHTML, body: document.body.className, srcs };
  });
  // Waits, checking often, until the screen says what is wanted (each screen lasts well under a second).
  const until = async (p: import('playwright').Page, test: string, ms = 6000) => {
    await p.waitForFunction(test, undefined, { timeout: ms, polling: 16 });
  };

  // 1. The lorry unloading, 2. the first computer's turn, 3. your turn.
  const { p, ctx } = await start();
  // (once the morning's two cards have gone into the event button at the top: the table cloth is gone)
  await until(p, `document.body.innerText.includes('Unloading') && !document.querySelector('.dm-cloth')`);
  const unload = await shot(p);
  await until(p, `document.body.innerText.includes('is buying')`);
  const rival = await shot(p);
  await until(p, `!!document.querySelector('[data-a^="m-"]:not([disabled])') && document.body.innerText.includes('Your turn')`);
  await p.waitForTimeout(600);
  const yours = await shot(p);
  // every style rule the pages used (the Offer step's may come later, so each page adds its own)
  const rules = new Set<string>();
  const css = async (pg: import('playwright').Page) => (await pg.evaluate(() => {
    const out: string[] = [];
    for (const sh of Array.from(document.styleSheets)) { try { out.push(...Array.from(sh.cssRules).map((r) => r.cssText)); } catch { /* a sheet from elsewhere */ } }
    return out;
  })).forEach((r) => rules.add(r));
  await css(p);
  const lanes = await p.evaluate(() => Array.from(document.querySelectorAll('[data-a^="m-"]:not([disabled])')).map((b) => b.getAttribute('data-a')!));
  await ctx.close();
  // 4. Your turn after buying one die from each lane (a fresh game each time).
  const bought: Record<string, Shot> = {};
  const after: Record<string, { buyWait: Shot; offerWait: Shot; offerYours: Shot; buyMs: number; offerMs: number }> = {};
  for (const lane of lanes) {
    const g = await start();
    await until(g.p, `!!document.querySelector('[data-a^="m-"]:not([disabled])') && document.body.innerText.includes('Your turn')`);
    await g.p.waitForTimeout(400);
    await g.p.click(`[data-a="${lane}"]`);
    await g.p.waitForTimeout(1400);
    bought[lane] = await shot(g.p);
    // 5. Done buying: the stalls after you buy, then the Offer step (owner, 2026-12-15: "the screen shifts from
    //    buying phase to offering, that part feels abrupt"): a stall placing its dice, then your turn to offer.
    await g.p.click('button:has-text("Done buying")');
    await until(g.p, `document.body.innerText.includes('is buying')`);
    const t1 = Date.now();
    const buyWait = await shot(g.p);
    await until(g.p, `document.querySelector('[data-a="dice-phase"]')?.innerText.includes('Offer') || document.querySelector('[data-a="dice-phase"]')?.innerText.includes('OFFER')`, 15000);
    const t2 = Date.now();
    const offerWait = await shot(g.p);
    await until(g.p, `[...document.querySelectorAll('button')].some((b) => /done offering/i.test(b.textContent))`, 15000);
    const t3 = Date.now();
    await g.p.waitForTimeout(500);
    const offerYours = await shot(g.p);
    after[lane] = { buyWait, offerWait, offerYours, buyMs: t2 - t1, offerMs: t3 - t2 };
    await css(g.p);
    await g.ctx.close();
  }
  await browser.close();

  // The pictures, read from the build and put in the file once, so it opens anywhere.
  const pics: string[] = [];
  const picOf = new Map<string, number>();
  const inline = (u: string): string => {
    if (u.startsWith('data:')) return u;
    try {
      const path = fileURLToPath(u).replace(/^\/(art-ticket|art)\//, `${dirname(FILE)}/$1/`);
      const type = path.endsWith('.svg') ? 'image/svg+xml' : path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return `data:${type};base64,${readFileSync(path).toString('base64')}`;
    } catch { return u; }
  };
  const pack = (x: Shot) => ({
    body: x.body,
    html: x.html.replace(/data-mx-src="(\d+)"/g, (_, k: string) => {
      const u = x.srcs[Number(k)];
      if (!picOf.has(u)) { picOf.set(u, pics.length); pics.push(inline(u)); }
      return `data-mx-pic="${picOf.get(u)}"`;
    }),
  });
  const screens = {
    unload: pack(unload), rival: pack(rival), yours: pack(yours),
    bought: Object.fromEntries(Object.entries(bought).map(([k, v]) => [k, pack(v)])),
    after: Object.fromEntries(Object.entries(after).map(([k, v]) => [k, {
      buyWait: pack(v.buyWait), offerWait: pack(v.offerWait), offerYours: pack(v.offerYours), buyMs: v.buyMs, offerMs: v.offerMs, buyers: laterBuyers(k),
    }])),
  };
  const data = { crates, rivals, screens, pics };
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Lorry, buying and offer animation · Fruit Market ${VERSION}</title><style>${[...rules].join('\n')}</style>`;
  let html = `<html lang="en"><head>${head}</head><body class="${yours.body}"><div id="app"></div>${EDITOR.replace('/*DATA*/', () => JSON.stringify(data)).split('/*VERSION*/').join(VERSION)}</body></html>`;
  // pictures the style rules name by address: put in the file as well
  html = html.replace(/(?:\.{0,2}\/)?(art-ticket|art)\/([A-Za-z0-9_./-]+\.(svg|png|webp))/g, (m: string, dir: string, rest: string, ext: string) => {
    try {
      const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      return `data:${type};base64,${readFileSync(`${dirname(FILE)}/${dir}/${rest}`).toString('base64')}`;
    } catch { return m; }
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `<!DOCTYPE html>\n${html}`);
  console.log(`wrote ${OUT} (${Math.round(html.length / 1024)} KB): crates ${crates.length}, computers before you ${rivals.length}, lanes ${lanes.join(' ')}`);
};
void main();
