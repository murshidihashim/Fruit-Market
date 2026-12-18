// PLAN-161: How to play for the Dice Market, the data behind its walkthrough (DiceLearn.tsx). Every example here is made
// from the engine: the customers are real cards of the mode's deck at the mode's prices, the table is a real Day 1
// state, and the rush's outcome is worked out with the engine's own order (tests/dice-learn.test.ts plays each example
// through the engine's Offer, Price and Rush and checks that it comes out as the pages say). Nothing here reads a game
// in progress, so the pages can never show what a player should not see.
import { FRUITS, RIVALS, prefOf, type FruitId } from '../engine/data';
import {
  DICE_RULES, activePlayer, beginBuying, bidOrder, endEvening, finishReveal, submitPrices, cardVp, customerCards, diceRules, emptyStock, endBuyTurn, newGame, passOffer, placeDie,
  type Customer, type GameConfig, type GameState, type Stock,
} from '../engine/game';

/** A Day 1 Dice Market table of three stalls: you, Raj and Kiki (no event, no perks, so the pages show the plain rule). */
export const LEARN_CONFIG: GameConfig = {
  players: [
    { name: 'You', kind: 'human', avatar: RIVALS[0].avatar },
    { name: 'Raj', kind: 'ai', level: 'easy', avatar: RIVALS.find((r) => r.name === 'Raj')!.avatar },
    { name: 'Kiki', kind: 'ai', level: 'easy', avatar: RIVALS.find((r) => r.name === 'Kiki')!.avatar },
  ],
  days: 7, unripe: true, upgrades: false, events: false, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true,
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

/** The sample table: Day 1, buying open, no event. The market is what the engine's lorry brought (seed 4 since PLAN-183,
 *  rules 21: the Watermelon Lorry, 7 watermelons showing 3). Today's customers are Zara Zapp (the regular, face up) and Grandpa Tan (a walk-in, face down
 *  until buying ends); tomorrow's are the engine's own draw. Buying order: you, Raj, Kiki, with Day 1's cash. */
export function learnTable(): GameState {
  const s = structuredClone(beginBuying(newGame(LEARN_CONFIG)));
  s.event = null;
  s.order = [0, 1, 2];
  s.turn = 0;
  s.players.forEach((pl, i) => { pl.trait = null; pl.favours = []; pl.upgrades = []; pl.cash = DICE_RULES.seatCash[i]; pl.stock = emptyStock(true); });
  s.forecast = learnCustomer(s.config, 101, RUSH_CUSTOMER);
  s.queue = [{ ...learnCustomer(s.config, 102, WALK_CUSTOMER), walkIn: true }];
  return s;
}

/** Every stall ends its turn in whatever step the table is in, until `day` begins (its morning dealt, buying open or
 *  the standing order up for bids). Nobody buys, offers, prices or bids: the pages only need the next mornings. */
export function playUntil(start: GameState, day: number): GameState {
  let s = start;
  for (let guard = 0; guard < 200 && !(s.day === day && (s.phase === 'buy' || s.phase === 'order')); guard++) {
    if (s.phase === 'morning') s = beginBuying(s);
    else if (s.phase === 'order') s = bidOrder(s, activePlayer(s), null);
    else if (s.phase === 'buy') s = endBuyTurn(s, activePlayer(s));
    else if (s.phase === 'stall') s = passOffer(s, activePlayer(s));
    else if (s.phase === 'bid') s = submitPrices(s, s.players.findIndex((_, i) => !s.asks?.[i]), {});
    else if (s.phase === 'reveal') s = finishReveal(s);
    else if (s.phase === 'evening') s = endEvening(s, s.players.findIndex((_, i) => !s.eveningDone?.[i]));
    else break;
  }
  return s;
}

/** The customer the card page reads: Sleepy Zul, 2 grapes and 2 watermelons, Fresh or Okay. */
export const CARD_CUSTOMER = 'Zul';
/** The customer of the rush pages: Zara Zapp, 3 watermelons, Fresh or Okay (RULES.md's own example). */
export const RUSH_CUSTOMER = 'Aisyah';
/** Today's walk-in: Grandpa Tan, 2 apples and 1 watermelon at up to $6, Fresh or Okay. */
export const WALK_CUSTOMER = 'Tan';

/** One stall in the rush example: who, the dice it placed, and its one price for watermelons. */
export interface RushStall { seat: number; name: string; dice: number[]; price: number }
export const RUSH_FRUIT: FruitId = 'watermelon';
/** PLAN-161, PLAN-183: one market day, told across the pages. It is Day 1 and you buy first, so you start with the first
 *  stall's cash ($10). You buy three watermelons (3s, $2 each) for Zara Zapp, offer all three and ask $5; Raj offers a 3
 *  at $6 and Kiki a 3 at $4. Offers go last buyer first: Kiki, Raj, you. In the rush Zara buys Kiki's die, then two of
 *  yours; your third and Raj's go back. You keep her card, draw a favour card and have one watermelon left tonight. */
export const START_CASH = DICE_RULES.seatCash[0];
export const RACK_START: Dice = {};
export const BUY_DICE = [3, 3, 3];
export const YOUR_PRICE = 5;
/** The offers on Zara (you put two of your three there) and on Grandpa Tan (your third, and one of Kiki's). Every die is a
 *  3, a watermelon's top number: it is Day 1 and every stall bought today. Prices: you $5, Raj $6, Kiki $4. */
export const RUSH_STALLS: RushStall[] = [
  { seat: 0, name: 'You', dice: [3, 3], price: YOUR_PRICE },
  { seat: 1, name: 'Raj', dice: [3], price: 6 },
  { seat: 2, name: 'Kiki', dice: [3], price: 4 },
];
export const TAN_STALLS: RushStall[] = [
  { seat: 0, name: 'You', dice: [3], price: YOUR_PRICE },
  { seat: 2, name: 'Kiki', dice: [3], price: 4 },
];
/** The example's stalls with your price set to `price`. */
export const stallsAt = (price: number, at: RushStall[] = RUSH_STALLS): RushStall[] => at.map((st) => (st.seat === 0 ? { ...st, price } : st));
/** Your rack after the rush at your price: your dice that neither Zara nor Grandpa Tan bought. */
export function rackAfter(price: number): Dice {
  const zara = rushPicks(stallsAt(price), 3, 7).filter((d) => d.seat === 0 && !d.pick).map((d) => d.n);
  const tan = rushPicks(stallsAt(price, TAN_STALLS), 1, 6).filter((d) => d.seat === 0 && !d.pick).map((d) => d.n);
  return { ...RACK_START, [RUSH_FRUIT]: [...zara, ...tan] };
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
export function learnAtPrice(price = YOUR_PRICE, upTo: 'offer' | 'price' = 'price'): GameState {
  let s = learnTable();
  s.queue = s.queue.map((c) => ({ ...c, walkIn: true }));
  const racks: Record<number, number[]> = { 0: [...BUY_DICE], 1: [BUY_DICE[0]], 2: [BUY_DICE[0], BUY_DICE[0]] };
  for (const [seat, dice] of Object.entries(racks)) s.players[Number(seat)].stock = stockOf({ [RUSH_FRUIT]: dice });
  s.players[0].cash = START_CASH - BUY_DICE.length * DICE_RULES.cost[RUSH_FRUIT].fresh;
  for (const p of s.order) s = endBuyTurn(s, p);
  // offers go last buyer first: Kiki (one on Zara, one on Tan), Raj (one on Zara), then you (two on Zara, one on Tan)
  const plan: Record<number, number[]> = { 2: [101, 102], 1: [101], 0: upTo === 'offer' ? [] : [101, 101, 102] };
  for (let i = 0; i < 50 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const to = plan[p]?.shift();
    if (to === undefined && p === 0 && upTo === 'offer') break;
    s = to !== undefined ? placeDie(s, p, to, RUSH_FRUIT, BUY_DICE[0] - 1) : passOffer(s, p);
  }
  void price;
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

/** The order a customer buys dice in, from the engine's rule (settlePooled's die tests). */
export const RUSH_ORDER: string[] = DICE_RULES.pooledOrder !== 'price' ? ['highest number', 'lowest price', 'Haggler', 'earlier buyer']
  : DICE_RULES.hagglerFirst ? ['lowest price', 'Haggler', 'highest number', 'earlier buyer'] : ['lowest price', 'highest number', 'Haggler', 'earlier buyer'];
/** Who keeps a filled card (settlePooled's keep tests). */
export const KEEP_ORDER: string[] = ['most dice sold', 'higher numbers', 'lower total paid', 'later buyer'];

/** The pages' names, in order (the progress line and the tests). */
export const LEARN_PAGES = ['Objective', 'Customers', 'Fruits', 'Buy', 'Offer', 'Rush', 'Market Days', 'Evenings'] as const;

/** PLAN-161, the Market Days page: a real Day 3 of this table with Market Days, events and upgrades on (the full game).
 *  The morning turns over a standing order (the engine's own: since PLAN-183's seed 4, three apples, due Day 5). Bids go in buying order:
 *  Raj $8, Kiki passes, you $7, so you win it at $7 and put down the stake. */
export const MARKET_CONFIG: GameConfig = { ...LEARN_CONFIG, marketDays: true, events: true, upgrades: true };
export const ORDER_BIDS: Record<number, number | null> = { 0: 7, 1: 8, 2: null };
export function learnMarketDay(): { open: GameState; won: GameState } {
  const open = playUntil(beginBuying(newGame(MARKET_CONFIG)), 3);
  let won = open;
  for (let i = 0; i < 6 && won.phase === 'order'; i++) { const p = activePlayer(won); won = bidOrder(won, p, ORDER_BIDS[p] ?? null); }
  return { open, won };
}
/** What delivering the order pays, from the order itself: all of it, or one die short. */
export function orderPay(o: { price: number | null; qty: number; stake: number; vp?: number }): { all: number; short: number; stake: number; vp: number } {
  const price = o.price ?? 0;
  return { all: price * o.qty, short: price * (o.qty - 1), stake: o.stake, vp: o.vp ?? 0 };
}
