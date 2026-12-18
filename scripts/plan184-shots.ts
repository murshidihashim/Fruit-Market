// PLAN-184: phone pictures of the 1.62 print in the game: the morning event, a printed customer, a favour card (Taste Test).
// printed card opened from the row (its Card button while buying, a tap on the card while the stalls offer), a
// favour card and the shopkeeper set-up. Usage: npx vite build --mode single && npx vite-node scripts/plan181-shots.ts
//   [out=e2e-output/plan184] [w=390] [h=844] [day=3] [seed=7]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { aiActFor, aiStep } from '../src/engine/ai';
import { beginBuying, endEvening, eveningOpen, finishReveal, newGame, type GameState } from '../src/engine/game';
import { RIVALS } from '../src/engine/data';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { localGame } from '../src/ui/Setup';
import { SAVE_VERSION } from '../src/ui/store';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const OUT = resolve(arg('out', 'e2e-output/plan184'));
const W = Number(arg('w', '390')), H = Number(arg('h', '844')), DAY = Number(arg('day', '3')), SEED = Number(arg('seed', '7'));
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
// a favour card in hand, to open it
s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, favours: ['taste', 'ripe'] } : p)) };

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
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
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`file://${resolve('dist-single/index.html')}`);
  await p.click('[data-a="continue-dice"]');
  await p.locator('.dm').waitFor();
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/1-morning-event.png` });
  await p.click('footer.actionbar button:has-text("Start buying")');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${OUT}/2-buying-row.png` });
  const see = p.locator('.dp-see').first();
  console.log('Card buttons while buying:', await p.locator('.dp-see').count(), 'printable cards:', await p.locator('.dp-printable').count());
  if (await see.count()) {
    await see.click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${OUT}/3-printed-customer.png` });
    console.log('pop open:', await p.locator('.cd-pop-print').count());
    await p.mouse.click(W / 2, 40);
    await p.waitForTimeout(400);
  }
  const fav = p.locator('.fav, .favchip, [data-a^="fav"]').first();
  if (await fav.count()) {
    await fav.click().catch(() => undefined);
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/4-favour.png` });
    console.log('favour printed:', await p.locator('.cd-print.cd-favour').count());
  }
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
};
void main();
