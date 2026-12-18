// PLAN-157: phone pictures of a Dice Market's morning on the table, as it is dealt, after Start buying and replayed
// from the event button. Usage: npx vite build --mode single && npx vite-node scripts/dm-shots.ts [out=e2e-output/dm]
//   [w=390] [h=844] [day=2] [still=0] [seed=7]
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { localGame } from '../src/ui/Setup';
import { SAVE_VERSION } from '../src/ui/store';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'e2e-output/dm'));
const W = Number(arg('w', '390')), H = Number(arg('h', '844')), DAY = Number(arg('day', '2')), STILL = arg('still', '0') === '1';
const SEED = Number(arg('seed', '7'));
const cfg = localGame({ name: 'You', avatar: RIVALS[0].avatar }, [{ kind: 'ai', level: 'easy', name: '' }, { kind: 'ai', level: 'normal', name: '' }],
  [RIVALS[1].avatar, RIVALS[2].avatar], ['', ''], SEED, SEED, { perks: true, upgrades: true, marketDays: true });
function step(s: GameState): GameState {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  if (s.phase === 'evening') { const o = s.players.findIndex((_, i) => eveningOpen(s, i)); return o === 0 ? endEvening(s, 0) : aiActFor(s, o) ?? endEvening(s, o); }
  const n = aiStep(s) ?? aiActFor(s, 0);
  if (!n) throw new Error(`stuck in ${s.phase} on day ${s.day}`);
  return n;
}
let s = newGame(cfg);
for (let i = 0; i < 8000 && !(s.day === DAY && s.phase === 'morning'); i++) s = step(s);
if (!(s.day === DAY && s.phase === 'morning')) throw new Error(`never reached the Day ${DAY} morning`);

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const env = JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: s });
  await ctx.addInitScript(([e, still, tut]) => {
    if (sessionStorage.getItem('dm')) return;
    sessionStorage.setItem('dm', '1');
    localStorage.setItem('fm.save.dice', e as string);
    localStorage.setItem('fm.settings', JSON.stringify({ sound: false, haptics: false, fast: false, still, music: false, analytics: false, reactions: true }));
    if (!tut) localStorage.setItem('fm.tutorial', JSON.stringify(['day2', 'off']));
  }, [env, STILL, arg('tut', '0') === '1'] as const);
  const p = await ctx.newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`file://${resolve('dist-single/index.html')}`);
  await p.click('[data-a="continue-dice"]');
  await p.locator('.dm').waitFor();
  const t0 = Date.now();
  const at = async (ms: number, name: string) => { const w = ms - (Date.now() - t0); if (w > 0) await p.waitForTimeout(w); await p.screenshot({ path: `${OUT}/${name}.png` }); };
  const probe = arg('probe', '');
  if (probe) { await p.waitForTimeout(Number(arg('probeAt', '300'))); console.log(await p.evaluate(readFileSync(probe, 'utf8'))); }
  if (!STILL) { await at(150, '1-start'); await at(700, '2-drawn'); await at(1300, '3-flip'); await at(1900, '4-row'); }
  await at(3200, '5-ready');
  const info = await p.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('footer.actionbar button')).find((b) => /start buying/i.test(b.textContent ?? '')) as HTMLElement | undefined;
    const dm = document.querySelector('.dm') as HTMLElement | null;
    return { btn: btn ? getComputedStyle(btn).opacity : 'none', scroll: dm ? [dm.scrollHeight, dm.clientHeight] : null, on: document.querySelectorAll('.dm .cd-dl-t .on').length };
  });
  console.log(JSON.stringify(info));
  await p.click('footer.actionbar button:has-text("Start buying")');
  if (!STILL) await at(Date.now() - t0 + 200, '6-leave');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${OUT}/7-buying.png` });
  await p.click('.tk-top .tk-event');
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${OUT}/8-again.png` });
  await p.mouse.click(W / 2, H / 2);
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/9-back.png` });
  console.log('dm after close:', await p.locator('.dm').count(), 'errors:', errors.length ? errors : 'none');
  await browser.close();
};
void main();
