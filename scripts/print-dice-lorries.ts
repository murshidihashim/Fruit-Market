// PLAN-176: the Dice Market's 20 lorry cards and their back as home sheets (A4, nine to a sheet, backs mirrored), drawn
// with the app's own template (cards.tsx DiceLorryCard and DiceLorryBack), so the printed deck and the morning table
// show the same card. Every number is what the lorry unloads with no event (the engine's lorryLoadOf).
// Run:  npx vite-node scripts/print-dice-lorries.ts [out-folder]   (default print/dice)
import { h } from 'preact';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { type FruitId, type Stalls } from '../src/engine/data';
import { farmerCards, lorryLoadOf, type GameConfig } from '../src/engine/game';
import { DiceLorryBack, DiceLorryCard, lorryNo, toStaticHtml } from '../src/ui/cards';
import { tileArt } from '../src/ui/deckArt';
import { ROOT, doc, kitCss, sheets, type PrintCard, type PrintDeck } from './print-cards';
import { renderPdf } from './print-render';

const OUT = resolve(process.argv[2] ?? join(ROOT, 'print', 'dice'));
/** A Dice Market as the game sets it up (the loads do not depend on the table: each card prints every size). */
const DICE_CONFIG: GameConfig = {
  players: Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice: true,
};

/** The back with its tiles laid as images, as the print kit lays every pattern back (print-cards.ts deckBack). */
function back(): string {
  const html = toStaticHtml(h(DiceLorryBack, { class: undefined }));
  const tile = tileArt('lorry');
  const asBackground = ` style="background-image:url(${tile})"`;
  if (!html.includes(asBackground)) throw new Error('lorry back: the tile is not where the print kit expects it');
  const grid = `<div class="pk-tiles" aria-hidden="true">${`<img src="${tile}" alt="">`.repeat(20)}</div>`;
  return html.replace(asBackground, '').replace(/^<article[^>]*>/, (open) => `${open}${grid}`);
}

/** The deck: each card's front with the dice that arrive, numbered 1 to 20. */
function diceLorryDeck(): PrintDeck {
  const b = back();
  const cards: PrintCard[] = farmerCards(DICE_CONFIG).map((card) => ({
    id: `lorry:${card.name}`, copy: 1, label: card.name,
    front: toStaticHtml(h(DiceLorryCard, { card, no: lorryNo(card), count: (n: Stalls, f: FruitId) => lorryLoadOf(DICE_CONFIG, card, null, f, n) })),
    back: b, backKind: 'lorry', art: null,
  }));
  return { key: 'lorries', title: 'Dice Market lorries', file: 'Dice_Lorries', what: 'The 20 lorry cards of the Dice Market', copies: 1, cards };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'fruit-lorries-'));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const deck = diceLorryDeck();
    await renderPdf(browser, tmp, OUT, 'Dice_Market_Lorry_Cards_A4.pdf', doc('Fruit Market: Dice Market lorry cards', sheets(deck), kitCss()));
  } finally {
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
