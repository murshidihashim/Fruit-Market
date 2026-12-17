// The Dice Market's rush, taken out of the game so the owner can try changes to its animation (owner, 2026-12-16:
// "extract the animation during the rush phase, i want to improve this").
// The Day 5 of the game the other extracts follow (you against an Easy and a Normal computer, seed 7) is played in the
// built game up to the Price step. Then: you set your price and tap Lock prices; the computers price; every price is
// turned over; the customers are settled one at a time (a sale, a part order, a customer nobody offered to); your
// standing order is settled last (paid, stake back, a favour card) and your cash counts up; the day's standings.
// It copies each screen the game shows on the way (every style rule, its pictures). The editor (rush-editor.html) plays
// them with the game's own timings (src/ui/game/diceRush.ts DICE_RUSH, the result's pop in diceSell.css, the cash
// count FEEL.countStep) and offers other ways to try. Nothing in the game changes.
// It also records the game playing it today (docs/ux/rush-current.mp4, needs ffmpeg).
// Usage: npx vite-node scripts/rush-extract.ts [out=docs/ux/rush-animation.html] [file=dist-single/index.html] [video=docs/ux/rush-current.mp4]
//        (build first: npx vite build --mode single)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { DICE_RUSH } from '../src/ui/game/diceRush';
import { FEEL } from '../src/ui/motion';
import { SAVE_VERSION } from '../src/ui/store';
import { localGame } from '../src/ui/Setup';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'docs/ux/rush-animation.html'));
const FILE = resolve(arg('file', 'dist-single/index.html'));
const VIDEO = arg('video', 'docs/ux/rush-current.mp4');
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
const DAY = 5;

// ---------- Day 5 of the game the other extracts follow, at the Price step ----------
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
for (let i = 0; i < 9000 && !(s.day === DAY && s.phase === 'bid' && s.asks?.[0] === null); i++) s = step(s);
if (!(s.day === DAY && s.phase === 'bid')) throw new Error(`never reached the Day ${DAY} Price step`);

const HERE = dirname(fileURLToPath(import.meta.url));
// the owner's tray layout, as a preview the editor can put on the copied screens (scripts/rush-tray-preview.js)
const EDITOR = readFileSync(resolve(HERE, 'rush-editor.html'), 'utf8').replace('/*TRAY*/', () => readFileSync(resolve(HERE, 'rush-tray-preview.js'), 'utf8'));

interface Shot { name: string; at: number; html: string; body: string; srcs: string[]; cash?: string }

const main = async () => {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: s });
  const open = async (video?: string) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: video ? 1 : 2, isMobile: true, hasTouch: true, ...(video ? { recordVideo: { dir: video, size: { width: 390, height: 844 } } } : {}) });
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
    await p.locator('[data-a="dd-confirm"]').waitFor();
    await p.waitForTimeout(1500);
    return { ctx, p };
  };

  // ---------- the screens ----------
  const { ctx, p } = await open();
  const rules = new Set<string>();
  const css = async () => (await p.evaluate(() => {
    const out: string[] = [];
    for (const sh of Array.from(document.styleSheets)) { try { out.push(...Array.from(sh.cssRules).map((r) => r.cssText)); } catch { /* a sheet from elsewhere */ } }
    return out;
  })).forEach((r) => rules.add(r));
  await css();
  // In the page: a copy of the screen each time the moment changes (the phase line, the progress line, the dock), the
  // flying pieces left out, the pictures by number, your cash in the top bar marked.
  await p.evaluate(() => {
    const w = window as unknown as { __shots: Shot[]; __t0: number; __stop?: boolean };
    w.__shots = []; w.__t0 = 0;
    let last = '';
    const take = (name: string) => {
      const top = document.querySelector('.tk-top');
      top?.querySelectorAll('*').forEach((x) => { if (/^\$\d+$/.test((x.textContent ?? '').trim()) && !x.children.length) x.setAttribute('data-mx-cash', ''); });
      const app = document.getElementById('app')!.cloneNode(true) as HTMLElement;
      app.querySelectorAll('.sprite, .floattext, .ptag').forEach((x) => x.remove());
      const srcs: string[] = [];
      app.querySelectorAll('img').forEach((im) => {
        srcs.push((im as HTMLImageElement).currentSrc || (im as HTMLImageElement).src);
        im.setAttribute('data-mx-src', String(srcs.length - 1));
        im.removeAttribute('src'); im.removeAttribute('srcset'); im.setAttribute('loading', 'eager');
      });
      w.__shots.push({ name, at: Math.round(performance.now() - w.__t0), html: app.innerHTML, body: document.body.className, srcs });
    };
    const look = () => {
      if (w.__stop) return;
      const phase = document.querySelector('[data-a="dice-phase"]')?.textContent ?? '';
      const prog = document.querySelector('.sl-prog b')?.textContent ?? '';
      const dock = document.querySelector('.sl-dock')?.textContent ?? '';
      const k = `${phase}|${prog}|${dock.slice(0, 40)}`;
      if (k !== last) { last = k; take(`${phase} · ${prog || dock.slice(0, 30)}`); }
      // your cash as it last stood while this screen was up (a capture can catch it mid-count)
      const shot = w.__shots[w.__shots.length - 1];
      if (shot) shot.cash = document.querySelector('[data-mx-cash]')?.textContent ?? undefined;
      requestAnimationFrame(look);
    };
    (window as unknown as { __start: () => void }).__start = () => { w.__t0 = performance.now(); look(); };
  });
  await p.evaluate(() => (window as unknown as { __start: () => void }).__start());
  await p.click('[data-a="dd-confirm"]');
  await p.locator('[data-a="dd-continue"]').waitFor({ timeout: 30000 });
  await p.waitForTimeout(800);
  await css();
  const all = await p.evaluate(() => { const w = window as unknown as { __shots: Shot[]; __stop?: boolean }; w.__stop = true; return w.__shots; });
  await ctx.close();
  // The moments: the Price step, the wait for the others, the prices turned over, each customer, the order, the end.
  const pick = (test: (x: Shot) => boolean, what: string): Shot => {
    const x = all.filter(test).pop();
    if (!x) throw new Error(`no screen for ${what}: ${all.map((y) => y.name).join(' / ')}`);
    return x;
  };
  const price = all[0];
  const waiting = pick((x) => /Waiting for/.test(x.name), 'the wait');
  const turned = pick((x) => /Every price is turned over/.test(x.name) && x.name.includes('·'), 'the prices turned over');
  const custs = all.filter((x) => /Settling customers · \d+ of \d+/.test(x.name));
  const seen = new Set<string>();
  const customers = custs.filter((x) => { const k = x.name.match(/\d+ of \d+/)![0]; if (seen.has(k)) return false; seen.add(k); return true; });
  const order = all.filter((x) => /standing order/i.test(x.name)).pop();
  const done = pick((x) => /Continue to the evening/i.test(x.name), 'the day settled');
  const gameAt = { waiting: waiting.at, turned: turned.at, customers: customers.map((x) => x.at), order: order?.at ?? null, done: done.at };

  // ---------- the game today, recorded ----------
  let videoNote = 'no video';
  if (VIDEO !== 'none') {
    const dir = join(tmpdir(), `rush-video-${process.pid}`);
    rmSync(dir, { recursive: true, force: true });
    const t0 = Date.now();
    const v = await open(dir);
    await v.p.waitForTimeout(900);
    const tap = Date.now() - t0;
    await v.p.click('[data-a="dd-confirm"]');
    await v.p.locator('[data-a="dd-continue"]').waitFor({ timeout: 30000 });
    await v.p.waitForTimeout(1600);
    const end = Date.now() - t0;
    await v.ctx.close();
    const webm = readdirSync(dir).find((f) => f.endsWith('.webm'));
    if (webm) {
      const from = Math.max(0, tap - 900) / 1000;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(from), '-i', join(dir, webm), '-t', String((end - tap + 900) / 1000), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(VIDEO)]);
      videoNote = `${VIDEO} (${((end - tap + 900) / 1000).toFixed(1)} s)`;
    }
    rmSync(dir, { recursive: true, force: true });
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
    cash: Number((x.cash ?? '').replace(/\D/g, '')) || null,
    html: x.html.replace(/data-mx-src="(\d+)"/g, (_, k: string) => {
      const u = x.srcs[Number(k)];
      if (!picOf.has(u)) { picOf.set(u, pics.length); pics.push(inline(u)); }
      return `data-mx-pic="${picOf.get(u)}"`;
    }),
  });
  const screens = { price: pack(price), waiting: pack(waiting), turned: pack(turned), customers: customers.map(pack), order: order ? pack(order) : null, done: pack(done) };
  // the game's own values (start values in the editor), and when the game showed each screen
  const game = { rush: DICE_RUSH, pop: 250, countStep: FEEL.countStep, coin: FEEL.coin, at: gameAt };
  const data = { screens, pics, game };
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Rush animation · Fruit Market ${VERSION}</title><style>${[...rules].join('\n')}</style>`;
  let html = `<html lang="en"><head>${head}</head><body class="${price.body}"><div id="app"></div>${EDITOR.replace('/*DATA*/', () => JSON.stringify(data)).split('/*VERSION*/').join(VERSION)}</body></html>`;
  // pictures the style rules name by address: put in the file as well
  html = html.replace(/(?:\.{0,2}\/)?(art-ticket|art)\/([A-Za-z0-9_./-]+\.(svg|png|webp))/g, (m: string, dir: string, rest: string, ext: string) => {
    try {
      const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      return `data:${type};base64,${readFileSync(`${dirname(FILE)}/${dir}/${rest}`).toString('base64')}`;
    } catch { return m; }
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `<!DOCTYPE html>\n${html}`);
  console.log(`wrote ${OUT} (${Math.round(html.length / 1024)} KB): ${customers.length} customers${order ? ' and the order' : ''}; game times ${JSON.stringify(gameAt)}; video ${videoNote}`);
};
void main();
