// The Dice Market's price flipbook for the physical game: one per player. In the Price step each player sets, in
// secret, one price for each fruit they offered (DiceGuide.tsx, "3. Price"); the flipbook is how they do it at a
// table. It is a split flipbook: four stacks of cards (blueberry, watermelon, apple, mango) hung side by side on a
// standing board that faces its owner. Flip each fruit you offered to its price, leave the others on their cover;
// when everyone is ready, all turn their flipbooks round together.
// Every range is the game's own: from $1 up to the dearest price any customer can pay for a die of that fruit (the
// dearest card, plus the biggest event rise for the fruit, or a guest's fixed price). Output, printed to A4:
//   docs/print/price-flipbook.pdf          instructions, the board, the cards (one set for one player)
//   docs/print/price-flipbook-preview.png  the assembled flipbook, mid-game, for a picture of what it is
// Usage: npm run print:flipbook
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { EVENT_CARDS, FRUIT, type FruitId } from '../src/engine/data';
import { DICE_RULES as R, customerCards, type GameConfig } from '../src/engine/game';
import { fruitSvgString } from '../src/ui/fruitIcons';
import pkg from '../package.json';

const OUT = 'docs/print';
const FRUITS: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];

// ---------- the numbers, from the game ----------
const cfg: GameConfig = {
  players: Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice: true,
};
const cards = customerCards(cfg);
const pays = (f: FruitId) => cards.flatMap((c) => c.wants.filter((w) => w.fruit === f).map((w) => w.max));
const cheapest = (f: FruitId) => Math.min(...pays(f));
const dearest = (f: FruitId) => Math.max(...pays(f));
/** The most an event adds to what a customer pays for a die of `f` (only one event a day). */
const rise = (f: FruitId) => Math.max(0, ...EVENT_CARDS.map((e) => (e.priceAll ?? 0) + (e.price?.[f] ?? 0)));
/** The highest price a player can ever set for `f`: the dearest card on its best event day, or a guest. */
export const topPrice = (f: FruitId): number => Math.max(dearest(f) + rise(f), R.guestPay[f]);
const lowest = R.minAsk;

type Band = 'under' | 'card' | 'extra';
const band = (f: FruitId, p: number): Band => (p < cheapest(f) ? 'under' : p <= dearest(f) ? 'card' : 'extra');
const BAND_WORDS: Record<Band, string> = {
  under: 'Below every customer card',
  card: 'A customer card pays this',
  extra: 'Only with an event or a guest',
};

// ---------- the look ----------
const font = (file: string) => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${file}`).toString('base64')}`;
const fruitImg = (f: FruitId, size: number) => `<img src="data:image/svg+xml,${encodeURIComponent(fruitSvgString(f, 'fresh', size))}" width="${size}" height="${size}" alt="">`;
// print colours (this sheet is not part of the app, whose colours come from src/ui/palette.ts)
const INK = '#1f272a', PAPER = '#fffcf5', CREAM = '#f1ece2', MUSTARD = '#fec400', SLATE = '#5a6266';
const TINT: Record<FruitId, string> = { blueberry: '#3558a2', watermelon: '#0e9a58', apple: '#e73c35', mango: '#f2b705' };
const ON_TINT: Record<FruitId, string> = { blueberry: PAPER, watermelon: PAPER, apple: PAPER, mango: INK };

const CSS = `
@font-face { font-family: 'Archivo'; font-weight: 400; src: url(${font('archivo/files/archivo-latin-400-normal.woff2')}); }
@font-face { font-family: 'Archivo'; font-weight: 600; src: url(${font('archivo/files/archivo-latin-600-normal.woff2')}); }
@font-face { font-family: 'Archivo'; font-weight: 800; src: url(${font('archivo/files/archivo-latin-800-normal.woff2')}); }
@font-face { font-family: 'Display'; src: url(${font('archivo-black/files/archivo-black-latin-400-normal.woff2')}); }
@page { size: A4; margin: 0; }
@page land { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Archivo', sans-serif; color: ${INK}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { width: 210mm; height: 297mm; padding: 10mm 9mm; page-break-after: always; position: relative; overflow: hidden; }
.sheet.land { page: land; width: 297mm; height: 210mm; }
.sheet:last-child { page-break-after: auto; }
.top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 0.6mm solid ${INK}; padding-bottom: 2mm; margin-bottom: 4mm; }
.top h1 { margin: 0; font: 22pt/1 'Display'; text-transform: uppercase; }
.top small { font: 600 8pt/1.2 'Archivo'; color: ${SLATE}; }
.foot { position: absolute; left: 9mm; right: 9mm; bottom: 6mm; font: 600 7pt/1.2 'Archivo'; color: ${SLATE}; display: flex; justify-content: space-between; }

/* the cards: 48 x 64 mm, a binding strip with two punch holes on top */
.grid { display: grid; grid-template-columns: repeat(4, 48mm); grid-auto-rows: 64mm; gap: 0; justify-content: center; }
.card { position: relative; width: 48mm; height: 64mm; border: 0.25mm dashed #9aa0a3; background: ${PAPER}; display: flex; flex-direction: column; }
.bind { height: 11mm; position: relative; background: ${CREAM}; border-bottom: 0.4mm solid ${INK}; }
.hole { position: absolute; top: 3mm; width: 5mm; height: 5mm; border-radius: 50%; border: 0.4mm solid ${INK}; background: #fff; }
.hole.l { left: 11.5mm; } .hole.r { right: 11.5mm; }
.band { height: 7mm; display: flex; align-items: center; gap: 1.5mm; padding: 0 2.5mm; font: 800 7.5pt/1 'Archivo'; letter-spacing: 0.08em; text-transform: uppercase; }
.band img { width: 5.5mm; height: 5.5mm; padding: 0.4mm; border-radius: 50%; background: ${PAPER}; }
.price { flex: 1; display: grid; place-items: center; font: 34pt/1 'Display'; }
.price.cover { gap: 1mm; font: 800 8pt/1.2 'Archivo'; text-transform: uppercase; letter-spacing: 0.06em; text-align: center; color: ${SLATE}; }
.hint { height: 8mm; display: flex; align-items: center; justify-content: center; text-align: center; padding: 0 2mm; font: 600 6.5pt/1.15 'Archivo'; border-top: 0.25mm solid #d9d2c5; }
.hint.under { color: ${SLATE}; }
.hint.extra { background: ${MUSTARD}; color: ${INK}; }
.num { position: absolute; right: 2mm; bottom: 9mm; font: 600 6pt/1 'Archivo'; color: ${SLATE}; }

/* the board: four columns, the hole marks where the cards hang, a stand that folds back */
.board { width: 216mm; margin: 0 auto; border: 0.5mm solid ${INK}; background: ${PAPER}; }
.board-cols { display: grid; grid-template-columns: repeat(4, 54mm); }
.col { height: 96mm; border-left: 0.4mm solid ${INK}; position: relative; display: flex; flex-direction: column; align-items: center; }
.col:first-child { border-left: 0; }
.col .bind { width: 48mm; margin-top: 3mm; border: 0.25mm dashed #9aa0a3; border-bottom: 0.25mm dashed #9aa0a3; }
.col .lbl { margin-top: 6mm; display: flex; flex-direction: column; align-items: center; gap: 2mm; font: 800 9pt/1 'Archivo'; text-transform: uppercase; letter-spacing: 0.08em; }
.col .rng { margin-top: 2mm; font: 600 8pt/1.3 'Archivo'; color: ${SLATE}; text-align: center; }
.col .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 6mm; }
.fold { border-top: 0.5mm dashed ${INK}; height: 44mm; display: grid; place-items: center; background: ${CREAM}; font: 600 8pt/1.4 'Archivo'; color: ${SLATE}; text-align: center; }
.cutnote { width: 216mm; margin: 3mm auto 0; font: 600 8pt/1.35 'Archivo'; color: ${SLATE}; }

/* the instructions */
.how { columns: 2; column-gap: 8mm; font: 400 9.5pt/1.4 'Archivo'; }
.how h2 { break-after: avoid; margin: 0 0 1.5mm; font: 800 9pt/1.2 'Archivo'; letter-spacing: 0.08em; text-transform: uppercase; border-bottom: 0.4mm solid ${INK}; padding-bottom: 1mm; }
.how section { break-inside: avoid; margin-bottom: 5mm; }
.how ol, .how ul { margin: 0; padding-left: 5mm; }
.how li { margin-bottom: 1.2mm; }
.ranges { width: 100%; border-collapse: collapse; font-size: 9pt; }
.ranges td, .ranges th { padding: 1.2mm 1mm; border-bottom: 0.3mm solid #d9d2c5; text-align: left; }
.ranges img { width: 5mm; height: 5mm; vertical-align: -1.2mm; margin-right: 1mm; }
.key { display: inline-block; padding: 0 1.5mm; background: ${MUSTARD}; font-weight: 800; }
`;

// ---------- the parts ----------
function card(f: FruitId, p: number | null, n: string): string {
  const head = `<div class="band" style="background:${TINT[f]};color:${ON_TINT[f]}">${fruitImg(f, 20)}${FRUIT[f].name}</div>`;
  const holes = '<div class="bind"><span class="hole l"></span><span class="hole r"></span></div>';
  if (p === null) {
    return `<div class="card">${holes}${head}<div class="price cover">${fruitImg(f, 72)}<span>Not offered</span></div><div class="hint under">Leave on this card if you placed no ${FRUIT[f].name.toLowerCase()}</div><span class="num">${n}</span></div>`;
  }
  const b = band(f, p);
  return `<div class="card">${holes}${head}<div class="price">$${p}</div><div class="hint ${b}">${BAND_WORDS[b]}</div><span class="num">${n}</span></div>`;
}

/** Every card of one player's set, in the order each stack is hung: the cover, then $1 upward. */
function allCards(): string[] {
  return FRUITS.flatMap((f) => {
    const n = topPrice(f) - lowest + 2;
    return [card(f, null, `1/${n}`), ...Array.from({ length: topPrice(f) - lowest + 1 }, (_, i) => card(f, lowest + i, `${i + 2}/${n}`))];
  });
}

const foot = (page: number, pages: number) => `<div class="foot"><span>Fruit Market · Dice Market price flipbook · game version ${pkg.version}</span><span>Page ${page} of ${pages}</span></div>`;

function howPage(pages: number): string {
  const rows = FRUITS.map((f) => `<tr><td>${fruitImg(f, 20)}${FRUIT[f].name}</td><td>$${lowest} to $${topPrice(f)}</td><td>$${cheapest(f)} to $${dearest(f)}</td><td>${topPrice(f) - lowest + 2}</td></tr>`).join('');
  const total = FRUITS.reduce((a, f) => a + topPrice(f) - lowest + 2, 0);
  return `<div class="sheet">
  <div class="top"><h1>Price flipbook</h1><small>One for each player · Dice Market</small></div>
  <div class="how">
    <section><h2>What it is for</h2><p>In the <b>Price</b> step each stall sets, in secret, <b>one price for each fruit</b> it offered today. The same price goes for every customer. Everyone reveals together. The flipbook does this at the table: a stand that faces you, with one flip stack per fruit.</p></section>
    <section><h2>The prices it holds</h2>
      <table class="ranges"><tr><th>Fruit</th><th>Flipbook</th><th>Customer cards</th><th>Cards</th></tr>${rows}</table>
      <p>From $${lowest}, the lowest price allowed, up to the most a customer can ever pay for that fruit: a dear card on a day an event raises the price, or a guest. Cards marked <span class="key">Only with an event or a guest</span> are above every customer card's own price.</p></section>
    <section><h2>You need</h2><ul><li>This file printed at <b>actual size</b> (100%, not "fit to page") on card, 200 to 300 gsm.</li><li>Scissors or a craft knife, a hole punch, 8 loose-leaf rings (about 20 mm).</li><li>One flipbook for each player (up to 6): print it once for each.</li></ul></section>
    <section><h2>Make it</h2><ol><li>Cut out the <b>board</b> (page 2) and fold its stand back along the dashed line.</li><li>Cut out the <b>${total} cards</b> (pages 3 onward) along the dashed lines.</li><li>Punch the two marked holes on each card and on each of the board's four columns.</li><li>For each fruit, stack its cards in order (the cover on top, then $1, $2 …; the small number in the corner keeps the order) and hang the stack on its column with two rings.</li></ol></section>
    <section><h2>Use it in the Price step</h2><ol><li>Stand your flipbook so <b>only you</b> see its face.</li><li>For each fruit you placed today, flip its stack to your price. Leave a fruit you did not place on its cover ("Not offered").</li><li>Your price may not be above the highest price, among the customers you placed that fruit on, that a card pays today. A die priced above what a customer pays is not sold to that customer and goes back to your rack.</li><li>When everyone is ready, <b>all turn their flipbooks round at once</b>. No changes after that.</li><li>In the Rush customers take the cheapest dice first, then the freshest.</li><li>After the Rush, flip every stack back to its cover.</li></ol></section>
    <section><h2>Standing orders</h2><p>Bids for a standing order are not set on the flipbook: a bid can go higher than any customer pays (up to ${FRUITS.map((f) => `${FRUIT[f].name.toLowerCase()} $${R.orderCeiling[f]}`).join(', ')} a die). Write your bid on a slip of paper, folded, and reveal the slips together.</p></section>
  </div>
  ${foot(1, pages)}
</div>`;
}

function boardPage(pages: number): string {
  const cols = FRUITS.map((f) => `<div class="col"><div class="bind"><span class="hole l"></span><span class="hole r"></span></div>
    <div class="lbl">${fruitImg(f, 48)}${FRUIT[f].name}</div><div class="rng">$${lowest} to $${topPrice(f)}<br>cards pay $${cheapest(f)} to $${dearest(f)}</div>
    <div class="bar" style="background:${TINT[f]}"></div></div>`).join('');
  return `<div class="sheet land">
  <div class="top"><h1>Price flipbook · the board</h1><small>Cut along the outer line · punch the 8 holes · fold the stand back</small></div>
  <div class="board"><div class="board-cols">${cols}</div><div class="fold">Fold back along the dashed line: the stand.<br>Glue a second sheet of card behind the board to make it stiffer, if you like.</div></div>
  <div class="cutnote">Each column takes one fruit's stack, hung from the two holes with two rings. The board faces you while you set your prices; at the reveal everyone turns theirs round together.</div>
  ${foot(2, pages)}
</div>`;
}

function cardPages(first: number, pages: number): string[] {
  const all = allCards();
  const per = 16;
  const out: string[] = [];
  for (let i = 0; i < all.length; i += per) {
    const k = out.length;
    out.push(`<div class="sheet"><div class="top"><h1>Price cards</h1><small>Cut along the dashed lines · punch the two marked holes</small></div><div class="grid">${all.slice(i, i + per).join('')}</div>${foot(first + k, pages)}</div>`);
  }
  return out;
}

function documentHtml(): string {
  const cardSheets = Math.ceil(allCards().length / 16);
  const pages = 2 + cardSheets;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Fruit Market · price flipbook</title><style>${CSS}</style></head><body>
${howPage(pages)}${boardPage(pages)}${cardPages(3, pages).join('')}</body></html>`;
}

/** The assembled flipbook mid-game, as a picture: the board standing, each stack flipped to a price. */
function previewHtml(): string {
  const show: Record<FruitId, number | null> = { blueberry: 5, watermelon: 6, apple: null, mango: 11 };
  const stack = (f: FruitId) => {
    const p = show[f];
    const under = Array.from({ length: 3 }, (_, i) => `<div class="pv-under" style="bottom:${-(i + 1) * 1.4}mm;left:${(i + 1) * 0.5}mm"></div>`).join('');
    return `<div class="pv-col"><div class="pv-stack">${under}${card(f, p, '')}</div></div>`;
  };
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}
body { background: #e8e2d6; }
.pv { width: 250mm; padding: 10mm; }
.pv h2 { margin: 0 0 1mm; font: 20pt/1 'Display'; text-transform: uppercase; }
.pv p { margin: 0 0 6mm; font: 600 10pt/1.35 'Archivo'; color: ${SLATE}; }
.pv-board { position: relative; width: 216mm; background: ${PAPER}; border: 0.6mm solid ${INK}; box-shadow: 0 3mm 0 ${INK}; display: grid; grid-template-columns: repeat(4, 54mm); padding-bottom: 6mm; }
.pv-col { position: relative; height: 80mm; display: flex; justify-content: center; padding-top: 3mm; border-left: 0.4mm solid ${INK}; }
.pv-col:first-child { border-left: 0; }
.pv-stack { position: relative; }
.pv-stack .card { border: 0.4mm solid ${INK}; position: relative; z-index: 2; }
.pv-under { position: absolute; width: 48mm; height: 64mm; border: 0.4mm solid ${INK}; background: ${CREAM}; z-index: 1; }
.ring { position: absolute; top: 3.2mm; width: 6mm; height: 10mm; border: 1.2mm solid #8f989c; border-radius: 3mm; z-index: 3; }
.pv-legend { margin-top: 8mm; display: flex; gap: 6mm; font: 600 9pt/1.3 'Archivo'; }
.pv-legend b { font-weight: 800; }
</style></head><body><div class="pv">
<h2>Price flipbook</h2><p>Mid-game, seen by its owner: blueberries at $5, watermelons at $6, no apples offered, mangoes at $11.</p>
<div class="pv-board">${FRUITS.map(stack).join('')}</div>
<div class="pv-legend"><span><b>Stand it facing you.</b> Flip each fruit you offered to its price.</span><span><b>Reveal together:</b> everyone turns theirs round at once.</span></div>
</div></body></html>`;
}

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(documentHtml(), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: `${OUT}/price-flipbook.pdf`, preferCSSPageSize: true, printBackground: true });
  const pv = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
  await pv.setContent(previewHtml(), { waitUntil: 'load' });
  await pv.evaluate(() => document.fonts.ready);
  await pv.locator('.pv').screenshot({ path: `${OUT}/price-flipbook-preview.png` });
  // the pages as pictures, for a look without a PDF reader (not kept in the repository)
  if (process.argv.includes('pages=on')) {
    const sheets = await browser.newPage({ viewport: { width: 800, height: 1131 }, deviceScaleFactor: 1 });
    await sheets.setContent(documentHtml(), { waitUntil: 'load' });
    await sheets.evaluate(() => document.fonts.ready);
    const n = await sheets.locator('.sheet').count();
    for (let i = 0; i < n; i++) await sheets.locator('.sheet').nth(i).screenshot({ path: `${process.env.PAGES_OUT ?? OUT}/price-flipbook-page-${i + 1}.png` });
  }
  await browser.close();
  writeFileSync(`${OUT}/README.md`, `# Print files\n\n- \`price-flipbook.pdf\`: the Dice Market's price flipbook for the physical game (one per player), made by \`npm run print:flipbook\` from the game's own prices. Price ranges: ${FRUITS.map((f) => `${FRUIT[f].name.toLowerCase()} $${lowest}–$${topPrice(f)}`).join(', ')}.\n- \`price-flipbook-preview.png\`: the assembled flipbook, mid-game.\n`);
  console.log(`price flipbook: ${FRUITS.map((f) => `${f} $${lowest}-$${topPrice(f)} (cards $${cheapest(f)}-$${dearest(f)}, event +$${rise(f)}, guest $${R.guestPay[f]})`).join('; ')}`);
};
void main();
