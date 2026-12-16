// The Dice Market's night, taken out of the game so the owner can try changes to its animation (owner, 2026-12-16:
// "extract the animation from when players click continue to the evening, until the card is drawn for the next day").
// It follows buying-animation.html: the Day 2 of that file is played on in the built game (you buy one die, offer
// none), the customers are served, and the day is settled. Then: Continue to the evening; night falls (today's
// customers leave, the stalls dim, the market's lanes turn to ink); every die drops by one and tomorrow's customers
// walk in from the Tomorrow strip; a moment to read; then the Day 3 morning: the cloth, the two decks, the event card
// drawn and turned over, the lorry card, this table's row on it, and Start buying.
// It copies each screen the game shows on the way (every style rule, its pictures): the settled day, dusk, the drop,
// the dropped lanes, the morning as its deal starts and once it is done. The editor (evening-editor.html) plays the
// moves between them; its start values are the game's own (src/ui/motion.ts BEAT.night, BEAT.deal; tableModel.ts
// NIGHT_EASE, walkFrames). Nothing in the game changes.
// Usage: npx vite-node scripts/evening-extract.ts [out=docs/ux/evening-animation.html] [file=dist-single/index.html]
//        (build first: npx vite build --mode single)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { BEAT } from '../src/ui/motion';
import { SAVE_VERSION } from '../src/ui/store';
import { localGame } from '../src/ui/Setup';
import { NIGHT_EASE } from '../src/ui/tableModel';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'docs/ux/evening-animation.html'));
const FILE = resolve(arg('file', 'dist-single/index.html'));
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

// ---------- the Day 2 of morning-extract.ts and buying-extract.ts (you against an Easy and a Normal computer, seed 7) ----------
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

const EDITOR = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'evening-editor.html'), 'utf8');

interface Shot { html: string; body: string; srcs: string[] }

const main = async () => {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: s });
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
  // A copy of the screen as it is now: the app without the flying pieces, the pictures by number.
  const shot = (): Promise<Shot> => p.evaluate(() => {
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
  const until = async (test: string, ms = 20000) => { await p.waitForFunction(test, undefined, { timeout: ms, polling: 10 }); };
  const rules = new Set<string>();
  const css = async () => (await p.evaluate(() => {
    const out: string[] = [];
    for (const sh of Array.from(document.styleSheets)) { try { out.push(...Array.from(sh.cssRules).map((r) => r.cssText)); } catch { /* a sheet from elsewhere */ } }
    return out;
  })).forEach((r) => rules.add(r));

  // Day 2 played on: buying (one die), offering (none), the customers served
  await p.click('[data-a="continue-dice"]');
  const go = p.locator('button:has-text("Start buying")').first();
  await go.waitFor();
  await p.waitForTimeout(3500);
  await go.click();
  await until(`!!document.querySelector('[data-a^="m-"]:not([disabled])') && document.body.innerText.includes('Your turn')`);
  await p.waitForTimeout(400);
  await p.locator('[data-a^="m-"]:not([disabled])').first().click();
  await p.waitForTimeout(900);
  // (the last look of the buying screen, as the last stall finishes: the market's leftovers, which the night clears)
  await p.evaluate(() => {
    const w = window as unknown as { __lastBuy?: string };
    const keep = () => { if (document.querySelector('.game.ph-buy .market-stall')) w.__lastBuy = document.getElementById('app')!.innerHTML; };
    setInterval(keep, 40);
  });
  await p.click('button:has-text("Done buying")');
  await until(`!!document.querySelector('[data-a="dd-pass"]')`);
  await p.waitForTimeout(500);
  const buyEnd = await p.evaluate(() => {
    const t = document.createElement('div');
    t.innerHTML = (window as unknown as { __lastBuy?: string }).__lastBuy ?? '';
    t.querySelectorAll('.sprite, .floattext, .ptag').forEach((x) => x.remove());
    const srcs: string[] = [];
    t.querySelectorAll('img').forEach((im) => {
      srcs.push((im as HTMLImageElement).src);
      im.setAttribute('data-mx-src', String(srcs.length - 1));
      im.removeAttribute('src'); im.removeAttribute('srcset'); im.setAttribute('loading', 'eager');
    });
    return { html: t.innerHTML, body: document.body.className, srcs };
  });
  if (!buyEnd.html.includes('market-stall')) throw new Error('no last buying screen');
  await p.click('[data-a="dd-pass"]');
  await p.waitForTimeout(400);
  await p.click('[data-a="dd-pass"]');
  const cont = p.locator('button:has-text("Continue to the evening")').first();
  await cont.waitFor({ timeout: 30000 });
  await p.waitForTimeout(600);
  // 1. The day settled, 2. dusk (today's customers leaving), 3. the drop (dice and tomorrow's customers on the move),
  // 4. the dropped lanes, 5. the morning as its deal starts, 6. the morning dealt.
  const settled = await shot();
  await css();
  await cont.click();
  const t0 = Date.now();
  await until(`!!document.querySelector('.night-shift')`);
  const dusk = await shot();
  await until(`!!document.querySelector('.ns-piece.moved, [data-walk]')`);
  const slideAt = Date.now() - t0;
  const slide = await shot();
  await p.waitForTimeout(BEAT.night.slide + BEAT.night.settle + 200);
  const rest = await shot();
  await css();
  await until(`document.querySelector('.game')?.classList.contains('ph-morning') && !!document.querySelector('.dm')`);
  const morningAt = Date.now() - t0;
  const morning = await shot();
  await until(`!!document.querySelector('.dm-hl') && !document.querySelector('.dm-dealing')`);
  await p.waitForTimeout(BEAT.deal.button + 300);
  const morningEnd = await shot();
  await css();
  // 7. Day 3's buying screen as the lorry unloads (the screen the steady night lies on: the buying day's own places)
  await p.locator('button:has-text("Start buying")').first().click();
  // (Day 3 is a Market Day: you pass on the standing order's bid first)
  for (let i = 0; i < 4 && !(await p.evaluate(() => document.body.innerText.includes('Unloading'))); i++) {
    const pass = p.locator('button:has-text("Pass")').first();
    if (await pass.count()) await pass.click().catch(() => undefined);
    await p.waitForTimeout(700);
  }
  await until(`document.body.innerText.includes('Unloading') && !document.querySelector('.dm-cloth')`).catch(async (e: unknown) => {
    await p.screenshot({ path: 'e2e-output/evening-extract-fail.png' });
    throw e;
  });
  const unload = await shot();
  await css();
  await ctx.close();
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
  const screens = { buyEnd: pack(buyEnd), unload: pack(unload), settled: pack(settled), dusk: pack(dusk), slide: pack(slide), rest: pack(rest), morning: pack(morning), morningEnd: pack(morningEnd) };
  // the game's own values (start values in the editor), and when the game showed each screen
  const game = { night: BEAT.night, deal: BEAT.deal, nightEase: NIGHT_EASE, slideAt, morningAt };
  const data = { screens, pics, game };
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Night animation · Fruit Market ${VERSION}</title><style>${[...rules].join('\n')}</style>`;
  let html = `<html lang="en"><head>${head}</head><body class="${settled.body}"><div id="app"></div>${EDITOR.replace('/*DATA*/', () => JSON.stringify(data)).split('/*VERSION*/').join(VERSION)}</body></html>`;
  // pictures the style rules name by address: put in the file as well
  html = html.replace(/(?:\.{0,2}\/)?(art-ticket|art)\/([A-Za-z0-9_./-]+\.(svg|png|webp))/g, (m: string, dir: string, rest: string, ext: string) => {
    try {
      const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      return `data:${type};base64,${readFileSync(`${dirname(FILE)}/${dir}/${rest}`).toString('base64')}`;
    } catch { return m; }
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `<!DOCTYPE html>\n${html}`);
  console.log(`wrote ${OUT} (${Math.round(html.length / 1024)} KB): night at once, the drop at ${slideAt} ms, the morning at ${morningAt} ms`);
};
void main();
