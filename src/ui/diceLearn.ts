// PLAN-161: How to play for the Dice Market, the data behind its walkthrough (DiceLearn.tsx). Every example here is made
// from the engine: the customers are real cards of the mode's deck at the mode's prices, the table is a real Day 1
// state, and the rush's outcome is worked out with the engine's own order (tests/dice-learn.test.ts plays each example
// through the engine's Offer, Price and Rush and checks that it comes out as the pages say). Nothing here reads a game
// in progress, so the pages can never show what a player should not see.
import { FRUITS, ORDER_CARDS, RIVALS, orderQty, prefOf, type FruitId } from '../engine/data';
import {
  DICE_RULES, activePlayer, beginBuying, cardVp, customerCards, diceRules, emptyStock, endBuyTurn, newGame, passOffer, placeDie,
  type Customer, type GameConfig, type GameState, type Stock,
} from '../engine/game';

/** A Day 1 Dice Market table of three stalls: you, Raj and Kiki (no event, no perks, so the pages show the plain rule). */
export const LEARN_CONFIG: GameConfig = {
  players: [
    { name: 'You', kind: 'human', avatar: RIVALS[0].avatar },
    { name: 'Raj', kind: 'ai', level: 'easy', avatar: RIVALS.find((r) => r.name === 'Raj')!.avatar },
    { name: 'Kiki', kind: 'ai', level: 'easy', avatar: RIVALS.find((r) => r.name === 'Kiki')!.avatar },
  ],
  days: 7, unripe: true, upgrades: false, events: false, marketDays: false, core: true, street: false, pulse: false, seed: 11, dice: true,
};

/** A real customer card of the mode, at the mode's prices, as the engine deals it (makeCustomer). */
export function learnCustomer(cfg: GameConfig, id: number, name: string): Customer {
  const card = customerCards(cfg).find((x) => x.name === name);
  if (!card) throw new Error(`no customer card ${name}`);
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(cfg), card) };
}

/** Dice by fruit, as the numbers they show: { watermelon: [4, 3] }. */
export type Dice = Partial<Record<FruitId, number[]>>;
export function stockOf(dice: Dice): Stock {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  return stock;
}

/** The sample table: Day 1, buying open, no event; the market holds what a lorry brings (fresh dice, a green mango). */
export function learnTable(): GameState {
  const s = structuredClone(beginBuying(newGame(LEARN_CONFIG)));
  s.event = null;
  s.order = [0, 1, 2];
  s.turn = 0;
  s.players.forEach((pl, i) => { pl.trait = null; pl.favours = []; pl.upgrades = []; pl.cash = DICE_RULES.seatCash[i]; pl.stock = emptyStock(true); });
  s.market = stockOf({ blueberry: [3, 3, 3], watermelon: [4, 4, 4, 4], apple: [6, 6], mango: [5] });
  return s;
}

/** The customer the card page reads: Sleepy Zul, 2 blueberries and 2 watermelons, Fresh or Okay, 2 stars. */
export const CARD_CUSTOMER = 'Zul';
/** The customer of the rush pages: Zara Zapp, 3 watermelons, Fresh or Okay, 2 stars (RULES.md's own example). */
export const RUSH_CUSTOMER = 'Aisyah';

/** One stall in the rush example: who, the dice it placed, and its one price for watermelons. */
export interface RushStall { seat: number; name: string; dice: number[]; price: number }
export const RUSH_FRUIT: FruitId = 'watermelon';
/** PLAN-161: one market day, told across all six pages. It is Day 1 and you buy first, so you start with the first
 *  stall's cash ($10). You buy three watermelons (4s, $3 each) for Zara Zapp, offer all three and ask $5; Raj offers a 4
 *  at $6 and Kiki a 2 at $4. Offers go last buyer first: Kiki, Raj, you. In the rush Zara buys Kiki's 2, then two of
 *  your 4s; your third 4 and Raj's go back. You keep her card and end the day with $11 and one watermelon. */
export const START_CASH = DICE_RULES.seatCash[0];
export const RACK_START: Dice = {};
export const BUY_DICE = [4, 4, 4];
export const YOUR_PRICE = 5;
export const RUSH_STALLS: RushStall[] = [
  { seat: 0, name: 'You', dice: BUY_DICE, price: YOUR_PRICE },
  { seat: 1, name: 'Raj', dice: [4], price: 6 },
  { seat: 2, name: 'Kiki', dice: [2], price: 4 },
];
/** The example's stalls with your price set to `price`. */
export const stallsAt = (price: number): RushStall[] => RUSH_STALLS.map((st) => (st.seat === 0 ? { ...st, price } : st));
/** Your rack after the rush: yesterday's blueberry and your watermelons that did not sell. */
export function rackAfter(dice: RushDie[]): Dice {
  return { ...RACK_START, [RUSH_FRUIT]: dice.filter((d) => d.seat === 0 && !d.pick).map((d) => d.n) };
}

/** A die in the rush example, and where the customer's buying order puts it (0 = not bought). */
export interface RushDie { seat: number; n: number; price: number; pick: number }

/**
 * The customer's choice, die by die, by the mode's rule (engine settlePooled with `pooledOrder` 'price'): the lowest
 * price, then the highest number, then (no Haggler here) the earlier place in today's buying order. A die priced above
 * what the card pays is never bought. Buying order in the example: You, Raj, Kiki.
 */
export function rushPicks(stalls: RushStall[], want: number, pays: number): RushDie[] {
  const dice = stalls.flatMap((st) => st.dice.map((n) => ({ seat: st.seat, n, price: st.price, pick: 0 })));
  const pool = dice.filter((d) => d.price <= pays).sort((a, b) => (DICE_RULES.pooledOrder === 'price'
    ? a.price - b.price || b.n - a.n
    : b.n - a.n || a.price - b.price) || a.seat - b.seat);
  pool.slice(0, want).forEach((d, i) => { d.pick = i + 1; });
  return dice;
}

/** Why a card went to its keeper, in the engine's words (RushReason): the most dice sold ('quantity'), then the higher
 *  total of numbers sold ('freshness'), then the lower total paid ('price'), then the LATER buyer ('order'). */
export type KeepReason = 'quantity' | 'freshness' | 'price' | 'order';

/** What each stall takes home from a customer, who keeps the card, and why (engine settlePooled's keep tests). */
export function rushResult(dice: RushDie[], want: number): { paid: Record<number, number>; sold: Record<number, number>; keeper: number | null; reason: KeepReason | null } {
  const sold: Record<number, number> = {};
  const paid: Record<number, number> = {};
  const nums: Record<number, number> = {};
  for (const d of dice.filter((x) => x.pick > 0)) {
    sold[d.seat] = (sold[d.seat] ?? 0) + 1;
    paid[d.seat] = (paid[d.seat] ?? 0) + d.price;
    nums[d.seat] = (nums[d.seat] ?? 0) + d.n;
  }
  const filled = dice.filter((x) => x.pick > 0).length === want;
  const tests: [KeepReason, (a: number, b: number) => number][] = [
    ['quantity', (a, b) => sold[b] - sold[a]], ['freshness', (a, b) => nums[b] - nums[a]], ['price', (a, b) => paid[a] - paid[b]], ['order', (a, b) => b - a],
  ];
  const seats = Object.keys(sold).map(Number).sort((a, b) => { for (const [, t] of tests) { const d = t(a, b); if (d) return d; } return 0; });
  const reason = seats.length > 1 ? tests.find(([, t]) => t(seats[0], seats[1]) !== 0)?.[0] ?? 'order' : 'quantity';
  return { paid, sold, keeper: filled ? seats[0] ?? null : null, reason: filled && seats.length ? reason : null };
}

/**
 * The rush example played through the engine up to the Price step: Zara Zapp is today's customer (id 101), each stall
 * holds the dice of RUSH_STALLS, buys nothing, and places them all on her in its one Offer turn (last buyer first).
 * The Price page draws the real price book from this state (FlipStrip), so its limits are the engine's.
 */
export function learnAtPrice(stalls: RushStall[] = RUSH_STALLS): GameState {
  let s = learnTable();
  s.order = RUSH_STALLS.map((st) => st.seat);
  s.turn = 0;
  s.forecast = learnCustomer(s.config, 101, RUSH_CUSTOMER);
  s.queue = [];
  for (const st of stalls) s.players[st.seat].stock = stockOf({ ...(st.seat === 0 ? RACK_START : {}), [RUSH_FRUIT]: st.dice });
  for (const p of s.order) s = endBuyTurn(s, p);
  const plan = new Map(stalls.map((st) => [st.seat, [...st.dice]]));
  for (let i = 0; i < 50 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const n = plan.get(p)?.shift();
    s = n ? placeDie(s, p, 101, RUSH_FRUIT, n - 1) : passOffer(s, p);
  }
  return s;
}

const NUM = ['no', 'one', 'two', 'three', 'four', 'five'];
const count = (n: number) => NUM[n] ?? String(n);

/**
 * The Rush page's worked example in rulebook steps, from the same working as its pictures (rushPicks, rushResult): what
 * the customer buys from whom and for how much, in the order she buys; who sells nothing; who keeps her card and why.
 */
export function saleSteps(stalls: RushStall[], dice: RushDie[], want: number, first: string): { steps: string[]; card: string } {
  const res = rushResult(dice, want);
  const firstPick = (st: RushStall) => Math.min(...dice.filter((d) => d.seat === st.seat && d.pick).map((d) => d.pick));
  const sellers = stalls.filter((st) => res.sold[st.seat]).sort((a, b) => firstPick(a) - firstPick(b));
  const rest = stalls.filter((st) => !res.sold[st.seat]);
  const from = (st: RushStall) => (st.seat === 0 ? 'you' : st.name);
  const steps = sellers.map((st) => {
    const n = res.sold[st.seat];
    return `${first} buys ${count(n)} ${n === 1 ? 'watermelon' : 'watermelons'} from ${from(st)} for $${res.paid[st.seat]}.`;
  });
  if (res.keeper !== null && rest.length) steps.push(`Her order is complete, so ${rest.map(from).join(' and ')} ${rest.length === 1 && rest[0].seat !== 0 ? 'sells' : 'sell'} nothing.`);
  const keeper = stalls.find((st) => st.seat === res.keeper);
  let card = 'Her order is not complete, so nobody keeps her card.';
  if (keeper) {
    const who = keeper.seat === 0 ? 'You' : keeper.name;
    const keeps = keeper.seat === 0 ? 'keep' : 'keeps';
    card = res.reason === 'quantity'
      ? `${who} sold the most dice, so ${keeper.seat === 0 ? 'you' : keeper.name} ${keeps} ${first}'s card.`
      : `${who} ${keeps} ${first}'s card: the stalls sold her the same number of dice, and ${res.reason === 'freshness' ? `${keeper.seat === 0 ? 'yours were' : `${keeper.name}'s were`} fresher` : res.reason === 'price' ? `${keeper.seat === 0 ? 'you were' : `${keeper.name} was`} paid less` : `${keeper.seat === 0 ? 'you' : keeper.name} bought later`}.`;
  }
  return { steps, card };
}

/** Every die drops by one; a die that would show 0 is gone (spoiled). */
export function afterNight(d: Dice): { kept: Dice; spoiled: number } {
  const kept: Dice = {};
  let spoiled = 0;
  for (const f of FRUITS) {
    for (const n of d[f] ?? []) {
      if (n - 1 >= 1) (kept[f] ??= []).push(n - 1);
      else spoiled++;
    }
  }
  return { kept, spoiled };
}

/** The pages' names, in order (the progress line and the tests). */
export const LEARN_PAGES = ['Objective', 'Customers & fruits', 'Buy', 'Offer', 'Rush', 'Market Days'] as const;

/** PLAN-161, the Market Days page: a standing order worked through with the mode's own numbers. Day 3 turns over the
 *  Beach Resort (watermelons). At three stalls it wants 3 dice; bids go up to the mode's ceiling and the winner puts
 *  down the stake. You bid $8, Raj $9, Kiki passes: you win. On Day 5 you place all three and are paid your bid for each,
 *  get the stake back and win the order's stars. */
export const ORDER_EXAMPLE = (() => {
  const card = ORDER_CARDS.find((c) => c.fruit === 'watermelon')!;
  const qty = orderQty(LEARN_CONFIG.players.length);
  const bids = [{ name: 'You', bid: 8 }, { name: 'Raj', bid: 9 }, { name: 'Kiki', bid: null as number | null }];
  const win = 8;
  return {
    name: card.name, fruit: card.fruit, qty, ceiling: DICE_RULES.orderCeiling[card.fruit], stake: DICE_RULES.orderStake[card.fruit],
    vp: DICE_RULES.orderVp[card.fruit], bids, win, paid: win * qty, short: win * (qty - 1),
  };
})();
