// The Dice Market's own printed cards as home sheets (A4, nine to a sheet, each sheet of fronts followed by its backs,
// mirrored), drawn with the app's own templates so the table and the app show the same card:
//   PLAN-177 customers (48) and guests (10): cards.tsx DiceCustomerCard, with the mode's types and prices (customerCards,
//            guestPay); the walk-in back with "Reveal after buying"
//   PLAN-176 lorries (20): DiceLorryCard with the dice that arrive (lorryLoadOf), and DiceLorryBack
//   PLAN-182 favour cards (12: two of each kind, with their colour and bonus line) and upgrades (6 kinds, one for every
//            stall: 36), cards.tsx FavourCard and UpgradeCard in the mode's words, on the decks' pattern backs
// Run:  npx vite-node scripts/print-dice-cards.ts [out-folder]   (default print/dice)
import { h } from 'preact';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { ALL_EVENT_CARDS, FAVOURS, MAX_STALLS, UPGRADES, type FavourId, type FruitId, type Stalls, type UpgradeId } from '../src/engine/data';
import { DICE_RULES, customerCards, diceEvent, farmerCards, favourPool, lorryLoadOf, upgradesInGame, type GameConfig } from '../src/engine/game';
import { DiceCustomerCard, DiceLorryBack, DiceLorryCard, FavourCard, TradingCardBack, UpgradeCard, customerNumber, lorryNo, toStaticHtml } from '../src/ui/cards';
import { setDiceMode } from '../src/ui/diceMode';
import { favourArt, tileArt, upgradeArt } from '../src/ui/deckArt';
import { ROOT, deckBack, doc, guestBack, kitCss, sheets, type PrintCard, type PrintDeck } from './print-cards';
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

/** The 48 customers, numbered as the deck numbers them, at the mode's prices and types. */
function customerDeck(): PrintDeck {
  const cards: PrintCard[] = customerCards(DICE_CONFIG).map((c) => ({
    id: `customer:${c.name}`, copy: 1, label: c.name,
    front: toStaticHtml(h(DiceCustomerCard, { who: c.name, wants: c.wants, n: customerNumber(c.name), pref: c.pref, eager: true })),
    back: toStaticHtml(h(TradingCardBack, { fruits: c.wants.map((w) => w.fruit) })), backKind: 'customer', art: null,
  }));
  return { key: 'customers', title: 'Dice Market customers', file: 'Dice_Customers', what: 'The 48 customer cards of the Dice Market', copies: 1, cards };
}

/** The 10 guests, each paying the mode's fixed price, with the event (as the mode names it) it comes with. */
function guestDeck(): PrintDeck {
  const cards: PrintCard[] = ALL_EVENT_CARDS.flatMap((e) => (e.extra ? [{ guest: e.extra, event: diceEvent(DICE_RULES, e) }] : [])).map(({ guest, event }) => ({
    id: `guest:${guest.name}`, copy: 1, label: guest.name,
    front: toStaticHtml(h(DiceCustomerCard, { who: guest.name, wants: guest.wants.map((w) => ({ ...w, max: DICE_RULES.guestPay[w.fruit] })), guest: true, pref: guest.pref, event: event.title, eager: true })),
    back: guestBack(guest, event), backKind: 'guest', art: null,
  }));
  return { key: 'guests', title: 'Dice Market guests', file: 'Dice_Guests', what: 'The 10 guests of the Dice Market', copies: 1, cards };
}

/** PLAN-182: the 12 favour cards, two of each of six kinds, in colours with their bonus lines (no hand limit). */
function favourDeck(): PrintDeck {
  const pool = favourPool(DICE_CONFIG);
  const kinds = [...new Set(pool)];
  const b = deckBack('favour');
  const cards: PrintCard[] = kinds.flatMap((id: FavourId) => {
    const of = pool.filter((x) => x === id).length;
    return Array.from({ length: of }, (_, i) => ({
      id: `favour:${id}`, copy: i + 1, label: `Favour · ${FAVOURS[id].title} (${i + 1} of ${of})`,
      front: toStaticHtml(h(FavourCard, { id, hold: Infinity, eager: true })), back: b, backKind: 'favour' as const, art: favourArt(id),
    }));
  });
  return { key: 'favours', title: 'Dice Market favours', file: 'Dice_Favours', what: `The ${cards.length} favour cards of the Dice Market`, copies: 2, cards };
}

/** PLAN-182: the six upgrades in their colours, one of each for every stall (each stall may build each once). */
function upgradeDeck(): PrintDeck {
  const b = deckBack('upgrade');
  const cards: PrintCard[] = upgradesInGame(DICE_CONFIG).flatMap((id: UpgradeId) => Array.from({ length: MAX_STALLS }, (_, i) => ({
    id: `upgrade:${id}`, copy: i + 1, label: `Upgrade · ${UPGRADES[id].title} (${i + 1} of ${MAX_STALLS})`,
    front: toStaticHtml(h(UpgradeCard, { id, eager: true })), back: b, backKind: 'upgrade' as const, art: upgradeArt(id),
  })));
  return { key: 'upgrades', title: 'Dice Market upgrades', file: 'Dice_Upgrades', what: `The ${cards.length} upgrade cards of the Dice Market`, copies: MAX_STALLS, cards };
}

async function main() {
  setDiceMode(true);
  mkdirSync(OUT, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'fruit-dice-'));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    for (const [deck, file] of [
      [customerDeck(), 'Dice_Market_Customer_Cards_A4.pdf'], [guestDeck(), 'Dice_Market_Guest_Cards_A4.pdf'], [diceLorryDeck(), 'Dice_Market_Lorry_Cards_A4.pdf'],
      [favourDeck(), 'Dice_Market_Favour_Cards_A4.pdf'], [upgradeDeck(), 'Dice_Market_Upgrade_Cards_A4.pdf'],
    ] as const) {
      await renderPdf(browser, tmp, OUT, file, doc(`Fruit Market: ${deck.title}`, sheets(deck), kitCss()));
    }
  } finally {
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
