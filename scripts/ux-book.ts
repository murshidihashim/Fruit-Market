// The Dice Market's screens from start to finish as one A4 walkthrough: a flow map, every screen in the order a player
// meets it with what it shows, what the player can do and where it leads, and the UX points the screens raise.
// Screens come from scripts/ux-flow.ts. Output: docs/ux/dice-market-screens.pdf.
// Usage: npx vite-node scripts/ux-book.ts [shots=e2e-output/ux] [out=docs/ux/dice-market-screens.pdf]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const SHOTS = resolve(arg('shots', 'e2e-output/ux'));
const OUT = resolve(arg('out', 'docs/ux/dice-market-screens.pdf'));
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

interface Screen { id: string; title: string; sees: string; does: string }
interface Section { name: string; screens: Screen[] }

const SECTIONS: Section[] = [
  { name: '1 · Before the game', screens: [
    { id: 'a01-home', title: 'Home (first open)', sees: 'Fruit Market title, a one-line pitch, three big choices and a small Classic button. Settings cog top right.', does: 'Play vs Computers, Pass & Play, How to Play, or Classic. Leads to set-up, the rules sheet or the Classic app.' },
    { id: 'a02-guide-1', title: 'How to Play · Morning, Buy, Offer', sees: 'The one-page rules sheet: Morning, then the numbered steps 1 Buy and 2 Offer.', does: 'Scroll down, or Done (bottom) / X (top) back to Home.' },
    { id: 'a02-guide-2', title: 'How to Play · Price, Rush, Night', sees: 'Steps 3 Price and 4 Rush, then Night (every die drops by one, spoiled fruit goes).', does: 'Keep scrolling.' },
    { id: 'a02-guide-3', title: 'How to Play · Know your fruits', sees: 'Four fruits with their price and starting number, the freshness bands, the customer table, Market Days.', does: 'Keep scrolling.' },
    { id: 'a02-guide-4', title: 'How to Play · How to win', sees: 'Customer table, Market Days and upgrades, the three ways to earn stars and the tie-break.', does: 'Every detail: the full rules (long rules book), or Done.' },
    { id: 'a02-guide-5', title: 'How to Play · End of sheet', sees: 'The bottom of the sheet with the full-rules link above the Done bar.', does: 'Done returns Home.' },
    { id: 'a03-settings', title: 'Settings (cog)', sees: 'Sound, vibration, fast play, reduced motion, music, reactions, share game data, link my games, forget my data, full screen, replay tutorial, then your stats.', does: 'Toggle switches; back arrow returns Home.' },
    { id: 'a04-setup-computer', title: 'Set-up · Play vs Computers', sees: 'Your shopkeeper card (swipe to choose), the table of stalls with level per computer, three On/Off switches, Start Game.', does: 'Choose shopkeeper and name, add or remove computers, change levels, flip switches, Start Game.' },
    { id: 'a05-setup-computer-2', title: 'Set-up · scrolled', sees: 'The same page with all three switches in view: Perks and favour cards, Upgrades, Market Days and standing orders.', does: 'Start Game opens Day 1.' },
    { id: 'a06-setup-phone', title: 'Set-up · Pass & Play', sees: 'The same set-up for people sharing a phone; each seat is a Person or a Computer.', does: 'Tap a person to set their name and shopkeeper; Start Game.' },
    { id: 'a07-classic', title: 'Classic (the original game)', sees: 'The old home: profile and level, Match / League / Daily / Sprint tabs, Rosa, the mode cards and the bottom bar.', does: 'Dice Market (top left) returns to the Dice home.' },
    { id: 'a08-home-continue', title: 'Home with a game in progress', sees: 'Continue (Day 1 of 7 · 3 stalls) and New Game appear above the three choices.', does: 'Continue reopens the saved game where it was left.' },
  ] },
  { name: '2 · Day 1, step by step', screens: [
    { id: 'g01-morning', title: 'Morning', sees: 'Top bar: menu, day, today’s event, your place and cash. Tomorrow’s preview, today’s customers, the event card, the lorry’s dice and the next lorry.', does: 'Start Buying.' },
    { id: 'g02t-first-game-tip', title: 'First-game tip', sees: 'In a first game a tip box explains each step as it comes (here: how buying works).', does: 'Got it, or Skip tutorial.' },
    { id: 'g02-buy', title: 'Buy', sees: 'The wholesale market: one price tag per fruit with dice left, the buying order of the stalls, your rack (0 of 8) and cash.', does: 'Tap a price tag to buy a die (up to 4), tap a customer to see its cost, Undo, or Skip buying.' },
    { id: 'g02b-menu', title: 'Menu (paused)', sees: '"Your game is saved automatically", sound, fast play, reduced motion.', does: 'Resume, How to Play, Full screen, or Home.' },
    { id: 'g03-offer', title: 'Offer', sees: 'Customer cards with their trays; your rack below; who is still choosing.', does: 'Tap a die, then a lit tray to offer it; Done when finished.' },
    { id: 'g04-price', title: 'Price', sees: 'Your offers per customer and the running total; your price book with one secret price per fruit.', does: '+ / − per fruit, then Lock prices. Prices are shown together once all are in.' },
    { id: 'g05-rush', title: 'Rush', sees: 'Who sold what to each customer, whole-card stars, and a stall table with today and total.', does: 'Continue to the evening.' },
    { id: 'g06-evening', title: 'Evening (night falls)', sees: 'Every die drops by one; who closes in what order; your rack after the night; tomorrow’s customer.', does: 'Watch the others close, then go on to the next day.' },
  ] },
  { name: '3 · Later days', screens: [
    { id: 'g07-morning2', title: 'Day 2 morning', sees: 'An event that lasts the day (Price Hike), the dice you still hold, and a Market Day flag on tomorrow.', does: 'Start Buying.' },
    { id: 'g08-order', title: 'Market Day · standing order', sees: 'A big order card: what it wants, when it is due, the highest bid, the stake and the reward, plus who is bidding.', does: 'Set a secret bid per die, then Bid or Pass.' },
    { id: 'g09-buy3', title: 'Buy with an order running', sees: 'A strip shows the order you are filling, who holds it and the stake. A favour card (Free Fruit) sits under the rack.', does: 'Buy as before; play a favour card.' },
    { id: 'g10-offer5', title: 'Offer on a busy day', sees: 'Four customers, one of them the order card with its dice already placed.', does: 'Offer dice, then Done.' },
    { id: 'g11-evening6', title: 'Evening with upgrades', sees: 'Today’s money, one upgrade to build tonight (swipe for more), your secret favour cards, tomorrow’s preview.', does: 'Build one upgrade, play a favour, Lights out.' },
    { id: 'g12-offer7', title: 'Day 7 offer', sees: 'The last day: your order is the last card with 3 dice to deliver.', does: 'Offer, then Done.' },
    { id: 'g13-rush7', title: 'Day 7 rush', sees: 'The order delivered (cash, stars and stake back) and the last stall table.', does: 'See the results.' },
  ] },
  { name: '4 · The end', screens: [
    { id: 'g14-results', title: 'Results', sees: 'Who won and by how much, the podium, how the stars were made per stall, cards and orders won.', does: 'Rematch, Share or Home; scroll for more.' },
    { id: 'g14-results-2', title: 'Results · your story', sees: 'The deciding moment, your best sale, then stamps earned and the Classic stamp card.', does: 'Keep scrolling.' },
    { id: 'g14-results-3', title: 'Results · cash and moments', sees: 'Next Classic reward, a cash-by-day chart, best moments and where you lost out.', does: 'Rematch, Share, Home.' },
  ] },
];

const FLOW: string[][] = [
  ['Home', 'How to Play', 'Settings', 'Classic'],
  ['Set-up', 'Day 1–7', 'Results'],
  ['Morning', 'Buy', 'Offer', 'Price', 'Rush', 'Evening'],
];

const OBS: { title: string; body: string; at: string }[] = [
  { title: 'Results still show Classic items', body: '"Stamps earned · Dice Market games earn no stamps", the Classic stamp card and "Next reward · Level 2 Chalk-slate price tag" sit inside the Dice results. They mean nothing in the Dice game and make the page longer.', at: 'Results · your story, cash and moments' },
  { title: 'Set-up switches have no explanation', body: 'Perks and favour cards, Upgrades, and Market Days are On/Off with no line saying what each adds. A new player cannot tell what they turn off.', at: 'Set-up' },
  { title: 'Settings mix in online and Classic items', body: 'Show reactions (online only), Link my games and the Classic stats block appear for a player who only plays the Dice game on one phone.', at: 'Settings' },
  { title: 'Small print on the Price step is unclear', body: 'Under each price: "all buy up to $5" and "max $5". It is hard to read and its meaning (the most any of your customers will pay) is not obvious.', at: 'Price' },
  { title: 'Upgrade row is cut off at the side', body: 'The third upgrade is clipped at the right edge. The "Swipe for …" line helps, but the row looks broken at first glance.', at: 'Evening with upgrades' },
  { title: 'Day stars and final stars differ', body: 'The last rush table shows 8 / 8 / 7 stars, then Results show 13 / 10 / 9 because cash stars are added at the end. A short line on the rush table ("+ 1 star per $10 at the end") would remove the surprise.', at: 'Day 7 rush → Results' },
  { title: 'The Dice home has no profile or progress', body: 'Level, stamps and trophies live only in Classic. Fine if intended; if the Dice game should reward return visits, it needs its own small progress line.', at: 'Home' },
  { title: 'Name label overlaps on Pass & Play', body: 'On the side card, "TAKEN BY …" is cut by the card edge. Minor.', at: 'Set-up · Pass & Play' },
];

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const img = (id: string) => `data:image/png;base64,${readFileSync(`${SHOTS}/${id}.png`).toString('base64')}`;

let n = 0;
const cards = SECTIONS.map((s) => `<h2>${esc(s.name)}</h2><div class="grid">${s.screens.map((c) => `
  <figure><div class="ph"><img data-src="${c.id}" src="${img(c.id)}"></div>
  <figcaption><b>${++n}. ${esc(c.title)}</b><p><i>Sees</i> ${esc(c.sees)}</p><p><i>Does</i> ${esc(c.does)}</p></figcaption></figure>`).join('')}</div>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 12mm 12mm 14mm; }
* { box-sizing: border-box; } body { font: 9pt/1.35 system-ui, Helvetica, Arial, sans-serif; color: #1d2327; margin: 0; }
h1 { font-size: 26pt; margin: 0 0 2mm; letter-spacing: .02em; } h2 { font-size: 13pt; margin: 4mm 0 3mm; padding: 1.5mm 3mm; background: #1d2327; color: #f6c400; break-after: avoid; }
.cover { page-break-after: always; } .sub { color: #555; font-size: 11pt; margin-bottom: 8mm; }
.flow { margin: 4mm 0 6mm; } .row { display: flex; align-items: center; gap: 2mm; margin: 3mm 0; flex-wrap: wrap; }
.box { border: .6mm solid #1d2327; padding: 2mm 3mm; font-weight: 700; background: #fff; } .box.y { background: #f6c400; }
.arr { font-weight: 700; } .note { color: #555; font-size: 8.5pt; margin-left: 2mm; }
.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm 4mm; }
figure { margin: 0; break-inside: avoid; } .ph { border: .5mm solid #1d2327; border-radius: 3mm; overflow: hidden; }
.ph img { display: block; width: 100%; } figcaption { margin-top: 1.2mm; font-size: 7pt; line-height: 1.25; } figcaption b { font-size: 8pt; }
figcaption p { margin: .8mm 0; } figcaption i { font-style: normal; font-weight: 700; color: #b33; }
.obs { page-break-before: always; } .ob { border-left: 1.2mm solid #f6c400; padding: 1mm 0 1mm 3mm; margin: 0 0 4mm; break-inside: avoid; }
.ob b { font-size: 10.5pt; } .ob .at { color: #555; font-size: 8.5pt; } ul { padding-left: 5mm; }
</style></head><body>
<section class="cover"><h1>Fruit Market · Dice Market</h1>
<div class="sub">Every screen from opening the app to the results · version ${esc(VERSION)} · phone size 390 × 844</div>
<p>These screens were taken from the real app, in the order a player meets them. One full game was played: you against an Easy and a Normal computer, 7 days, all three switches on (perks and favour cards, upgrades, Market Days). Each screen says what the player <b>sees</b> and what they can <b>do</b>.</p>
<div class="flow">
<div class="row">${FLOW[0].map((b, i) => `${i ? '<span class="arr">·</span>' : ''}<span class="box${i ? '' : ' y'}">${b}</span>`).join('')}<span class="note">How to Play, Settings and Classic return to Home</span></div>
<div class="row">${FLOW[1].map((b, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="box${i === 1 ? ' y' : ''}">${b}</span>`).join('')}<span class="note">Results: Rematch or Home</span></div>
<div class="row"><span class="note" style="margin:0 2mm 0 0">Each day:</span>${FLOW[2].map((b, i) => `${i ? '<span class="arr">→</span>' : ''}<span class="box">${b}</span>`).join('')}</div>
<div class="row"><span class="note" style="margin:0">On Market Days (3 and 6) a standing-order bid comes between Morning and Buy. The menu (top left) pauses the game at any step: Resume, How to Play, Home.</span></div>
</div>
<h2>Contents</h2><ul>${SECTIONS.map((s) => `<li>${esc(s.name)} (${s.screens.length} screens)</li>`).join('')}<li>5 · UX points to discuss (${OBS.length})</li></ul>
<p class="note" style="margin:6mm 0 0">Points in section 5 are observations only. Nothing has been changed; any fix needs its own plan and approval.</p>
</section>
${cards}
<section class="obs"><h2>5 · UX points to discuss</h2>${OBS.map((o, i) => `<div class="ob"><b>${i + 1}. ${esc(o.title)}</b><div>${esc(o.body)}</div><div class="at">Screen: ${esc(o.at)}</div></div>`).join('')}</section>
</body></html>`;

const main = async () => {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  // shrink every screen to a JPEG at print size, so the file stays small enough to open on a phone
  await page.evaluate(async () => {
    for (const im of Array.from(document.querySelectorAll('img'))) {
      await im.decode();
      const c = document.createElement('canvas');
      c.width = 520; c.height = Math.round((im.naturalHeight / im.naturalWidth) * 520);
      c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
      im.src = c.toDataURL('image/jpeg', 0.82);
      await im.decode();
    }
  });
  mkdirSync(dirname(OUT), { recursive: true });
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font:7pt sans-serif;color:#777;width:100%;text-align:center">Fruit Market · Dice Market screens · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    margin: { top: '12mm', bottom: '14mm', left: '12mm', right: '12mm' } });
  await browser.close();
  console.log(`wrote ${OUT}`);
};
void main();
