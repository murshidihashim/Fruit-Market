// The Dice Market's morning on the table, taken out of the game so the owner can try changes to its animation: the
// event card drawn from its face-down deck and turned over, the lorry card taken face up off its face-up deck (which
// then shows tomorrow's lorry), both dealt to the middle of the screen over a see-through cloth, until Start buying.
// It builds a real Day 2 morning (seeded, so the same screen each time) and copies, from the built game, the buying
// screen that follows (every style rule, its pictures) to lie behind the cards, with the morning's Start buying bar.
// The cards are the print kit's own (cards.tsx Gazette, LorryCard, DeckBack). The editor is morning-editor.html; its
// timings start from the game's own (src/ui/motion.ts, src/ui/cards.css .wc-flip 0.55 s, the dawn's 400 ms).
// Nothing in the game changes.
// Usage: npx vite-node scripts/morning-extract.ts [out=docs/ux/morning-animation.html] [file=dist-single/index.html]
//        (build first: npx vite build --mode single)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { h } from 'preact';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { todaysLorry } from '../src/ui/boardModel';
import { DeckBack, Gazette, LorryCard, toStaticHtml } from '../src/ui/cards';
import { localGame } from '../src/ui/Setup';
import { SAVE_VERSION } from '../src/ui/store';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'docs/ux/morning-animation.html'));
const FILE = resolve(arg('file', 'dist-single/index.html'));
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

// ---------- a Day 2 morning (you against an Easy and a Normal computer, everything on, seed 7) ----------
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
// The table view (owner, 2026-12-14: "feels more like the physical game"): the two printed cards of the day at their
// real shape (63 x 88 mm), the two decks they come from, and the number of stalls at this table (its lorry row).
const lorry = todaysLorry(s);
if (!s.event || !lorry) throw new Error('the Day 2 morning has no event or no lorry card');
// The lorry deck lies face up (the rules: the next card shows tomorrow's supply), so under today's card is tomorrow's.
const next = s.nextFarmer;
if (!next) throw new Error('the Day 2 morning has no next lorry card');
const table = {
  event: toStaticHtml(h(Gazette, { event: s.event, eager: true })),
  lorry: toStaticHtml(h(LorryCard, { card: lorry })),
  nextLorry: toStaticHtml(h(LorryCard, { card: next })),
  nextName: next.name,
  eventBack: toStaticHtml(h(DeckBack, { deck: 'event' })),
  stalls: s.players.length,
};

// Behind the cards: the screen of the buying that follows (owner, 2026-12-14: "the normal shelf and wholesale market"),
// at your own first buying turn of the day.
let buy = beginBuying(s);
for (let i = 0; i < 200 && buy.phase === 'buy' && buy.order[buy.turn] !== 0; i++) buy = aiStep(buy) ?? buy;
if (buy.phase !== 'buy') throw new Error(`the buying did not reach your turn (${buy.phase})`);

// ---------- the editor that goes with the screen ----------
const EDITOR = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'morning-editor.html'), 'utf8');

const main = async () => {
  mkdirSync('e2e-output', { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const open = async (game: GameState, ready: string) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game });
    await ctx.addInitScript((e) => {
      if (sessionStorage.getItem('mx')) return;
      sessionStorage.setItem('mx', '1');
      localStorage.setItem('fm.save.dice', e);
      localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: false, still: true, music: false, analytics: false, reactions: true }));
      localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
    }, env);
    const p = await ctx.newPage();
    await p.goto(`file://${FILE}`);
    await p.click('[data-a="continue-dice"]');
    await p.locator(ready).first().waitFor();
    await p.waitForTimeout(1500);
    return p;
  };
  // the morning's Start buying bar (the cards' own button on the table)
  const morning = await open(s, 'button:has-text("Start buying")');
  const bar = await morning.evaluate(() => document.querySelector('footer.actionbar')?.outerHTML ?? '');
  if (!bar.includes('Start buying')) throw new Error('no Start buying bar');
  // the buying screen: every style rule as text, the pictures' addresses, the page without its scripts
  const p = await open(buy, '.game');
  await p.screenshot({ path: 'e2e-output/morning-buy-capture.png' }).catch(() => undefined);
  const page = await p.evaluate(() => {
    const css: string[] = [];
    for (const sh of Array.from(document.styleSheets)) { try { css.push(Array.from(sh.cssRules).map((r) => r.cssText).join('\n')); } catch { /* a sheet from elsewhere */ } }
    const srcs = Array.from(document.querySelectorAll('img')).map((i) => i.currentSrc || i.src);
    const root = document.documentElement.cloneNode(true) as HTMLElement;
    root.querySelectorAll('script, style, link[rel="stylesheet"], link[rel="modulepreload"], link[rel="manifest"]').forEach((x) => x.remove());
    root.querySelectorAll('img').forEach((im, k) => { im.setAttribute('data-mx-src', String(k)); im.removeAttribute('src'); im.removeAttribute('srcset'); im.setAttribute('loading', 'eager'); });
    return { css: css.join('\n'), srcs, html: root.outerHTML };
  });
  await browser.close();
  // the pictures, read from the build and put in the file, so it opens anywhere
  const pics = page.srcs.map((u) => {
    if (u.startsWith('data:')) return u;
    try {
      const path = fileURLToPath(u).replace(/^\/(art-ticket|art)\//, `${dirname(FILE)}/$1/`);
      const type = path.endsWith('.svg') ? 'image/svg+xml' : path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return `data:${type};base64,${readFileSync(path).toString('base64')}`;
    } catch { return u; }
  });
  let html = page.html.replace(/data-mx-src="(\d+)"/g, (_, k: string) => `src="${pics[Number(k)]}"`);
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Morning animation · Fruit Market ${VERSION}</title><style>${page.css}</style>`;
  html = html.replace(/<head>[\s\S]*?<\/head>/, `<head>${head}</head>`);
  const editor = EDITOR.replace('/*TABLE*/', JSON.stringify({ ...table, bar })).split('/*VERSION*/').join(VERSION);
  html = html.replace('</body>', `${editor}</body>`);
  // pictures the style rules and the lorry's back name by address (the decks' tiles): put in the file as well
  html = html.replace(/(?:\.{0,2}\/)?(art-ticket|art)\/([A-Za-z0-9_./-]+\.(svg|png|webp))/g, (m: string, dir: string, rest: string, ext: string) => {
    try {
      const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      return `data:${type};base64,${readFileSync(`${dirname(FILE)}/${dir}/${rest}`).toString('base64')}`;
    } catch { return m; }
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `<!DOCTYPE html>\n${html}`);
  console.log(`wrote ${OUT} (${Math.round(html.length / 1024)} KB)`);
};
void main();
