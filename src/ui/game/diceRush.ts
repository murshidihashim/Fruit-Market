// Dice Market 2.0: the rush as the table plays it. Every asking price is turned over at the same moment; then the
// customers are settled one at a time in row order: who they bought from, what was paid and the stars. A tap on the
// table hurries it (motion.ts), the fast setting shortens it, and with reduced motion only the reading pauses are kept.
import { rushSales, saleExtras, type GameState } from '../../engine/game';
import * as A from '../anim';
import { holdCash, payCash } from '../cashShown';
import { setDiceRush } from '../diceRushShown';
import { fx } from '../fx';
import { releaseRush } from '../rushShown';
import { releaseStock } from '../stockShown';
import { returnPieces, saleCoin, sellPieces } from '../portrait/flights';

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
  for (let i = 0; i < cards.length; i++) {
    if (!live()) return;
    const card = cards[i];
    const sales = rushSales(card);
    await sellPieces(card, sales);
    if (!live()) return;
    setDiceRush(i + 1);
    if (sales.length) fx.coin();
    // (the Juice Bar's tip and, PLAN-145, the Premium Display's bonus are paid on top of the price; PLAN-150: under the
    // pooled rule every stall that sold to the customer is paid for its own dice)
    const payments = sales.map(async x => {
      const amount = x.paid + saleExtras(x);
      const coin = !shared && x.player === viewer ? saleCoin(card, x.player, amount) : undefined;
      if (coin) await coin;
      if (live()) void payCash(x.player, amount);
    });
    if (!A.hurried()) payments.push(A.hold(card.offers.length ? DICE_RUSH.customer : DICE_RUSH.empty));
    await Promise.all(payments);
  }
  // PLAN-149: the standing order due today is settled after the customers: its dice are paid, the stake comes back.
  if (order) {
    if (!live()) return;
    setDiceRush(cards.length + 1);
    if (delivered) { fx.coin(); void payCash(order.holder, delivered * order.price + order.back); }
    if (!A.hurried()) await A.hold(DICE_RUSH.customer);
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
