// Dice Market 2.0: the rush as the table plays it. Every asking price is turned over at the same moment; then the
// customers are settled one at a time in row order: who they bought from, what was paid and the stars. A tap on the
// table hurries it (motion.ts), the fast setting shortens it, and with reduced motion only the reading pauses are kept.
import { rushSales, type GameState } from '../../engine/game';
import * as A from '../anim';
import { holdCash, payCash } from '../cashShown';
import { setDiceRush } from '../diceRushShown';
import { fx } from '../fx';
import { releaseRush, showFavour } from '../rushShown';
import { releaseStock } from '../stockShown';
import { drawFavour, paySeller, saleAt } from './saleMotion';
import { returnPieces, sellPieces } from '../portrait/flights';

/** The rush's pauses, in ms at the normal speed: the prices turned over, a customer with offers, one with none. */
export const DICE_RUSH = { prices: 1100, customer: 1300, empty: 350, end: 300 } as const;

let rushNo = 0;

/** Plays the rush of `g` (the game just after the rush was settled). Resolves when every customer has been shown. */
export async function playDiceRush(g: GameState, viewer = -1, shared = false): Promise<void> {
  const cards = g.results?.rush ?? [];
  const run = ++rushNo;
  const live = () => run === rushNo;
  const done = () => { releaseStock(); holdCash(null); releaseRush(); setDiceRush(null); };
  const order = g.results?.order ?? null;
  const delivered = order ? order.qty - order.short : 0;
  if (!cards.some((c) => c.offers.length > 0) && !delivered) {
    const t = A.tag('street', 'No sales today', 'big');
    await A.hold(DICE_RUSH.prices);
    t.remove();
    if (live()) done();
    return;
  }
  setDiceRush(0);
  fx.bell();
  await A.hold(DICE_RUSH.prices);
  // The due order is paid last. Keep its returned stake separate from the game's income.
  for (let i = 0; i < cards.length + Number(!!order); i++) {
    if (!live()) return;
    const card = cards[i];
    if (card) await sellPieces(card, rushSales(card));
    if (!live()) return;
    setDiceRush(i+1);
    const sale = saleAt({s:g, viewer, shared}, i+1);
    if (!sale) continue;
    // Allow the header and current receipt to render before measuring the flight.
    await Promise.resolve();
    if (!live()) return;
    if (sale.payments.length) fx.coin();
    const jobs = sale.payments.map(async ({player, amount}, k) => {
      await paySeller(sale, player, amount, k);
      if (live()) await payCash(player, amount);
    });
    const award = sale.draw;
    if (award) jobs.push(drawFavour(award,live).then(() => {
      // A pending choice is not a new card in the hand until the evening.
      if (live() && !award.pick) showFavour(card?.customerId ?? -1, award.player);
    }));
    if (!A.hurried()) jobs.push(A.hold(!card || card.offers.length ? DICE_RUSH.customer : DICE_RUSH.empty));
    await Promise.all(jobs);
  }
  if (!live()) return;
  await A.hold(DICE_RUSH.end);
  if (live() && !shared) await returnPieces(g, viewer);
  if (live()) done();
}

/** The table is left, or a new rush starts: a rush still playing draws nothing more. */
export function endDiceRush(): void {
  rushNo++;
  setDiceRush(null);
}
