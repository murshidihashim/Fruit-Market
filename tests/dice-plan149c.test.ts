// PLAN-149, third step: Market Days and standing orders in the Dice Market. Market Days fall on Days 3 and 6; each
// brings a standing order with the mode's own numbers, won by the lowest secret bid, delivered by placing dice on the
// order's card on its due day (Day 5 and Day 7). The switch is `marketDays` in DICE_RULES (DICE_BEFORE_149C turns it
// back) and the set-up's own `GameConfig.marketDays`; with either off the mode plays the game it played before.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DICE_AI, aiActFor, aiStep, diceAction, diceOrderBid, diceOrderPlan, dicePurchase } from '../src/engine/ai';
import { EVENT_CARDS, FARMER_CARDS, FRUIT, FRUITS, ORDER_CARDS, orderQty, type EventId, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149C, DICE_BEFORE_150, DICE_BEFORE_151, DICE_RULES, activePlayer, beginBuying, bidOrder, buy, canBidOrder, canPlaceDie, count, diceOrderCard, diceRules, emptyStock, endBuyTurn,
  finishReveal, heldStake, isDraftNight, isMarketDay, legalCustomers, lorryLoadOf, newGame, offerCustomers, orderDueDay, orderDueToday, orderPlaced, orderStake,
  passOffer, placeCards, placeDie, priceFruits, publicView, rowCustomers, staleDiceGame, starsOf, submitPrices, vpOf, winners,
  type GameConfig, type GameState, type Stock,
} from '../src/engine/game';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-150: this file tests release 1.42.0's Offer step and rush (tests/dice-plan150.test.ts has the new ones)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_150, ...DICE_BEFORE_151, ...over.diceRules },
});
const step = (s: GameState): GameState => {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  const n = aiStep(s);
  if (!n) throw new Error(`stuck in ${s.phase}`);
  return n;
};
const play = (c: GameConfig): GameState => { let s = newGame(c); for (let i = 0; i < 9000 && s.phase !== 'over'; i++) s = step(s); return s; };
const until = (s: GameState, stop: (s: GameState) => boolean): GameState => { for (let i = 0; i < 9000 && !stop(s); i++) s = step(s); if (!stop(s)) throw new Error('never got there'); return s; };
const eventIdx = (id: EventId) => EVENT_CARDS.findIndex((e) => e.id === id);
const orderIdx = (f: FruitId, k = 0) => ORDER_CARDS.map((c, i) => ({ c, i })).filter((x) => x.c.fruit === f)[k].i;
const lorry = (name: string) => FARMER_CARDS.find((c) => c.name === name)!;
/** A quiet event with no guest, no supply change and no price change for the order tests. */
const QUIET: EventId = 'monsoon';

/**
 * The morning of a Market Day (`day`: 3 or 6) with this order card on top of the order deck, and optionally today's
 * event and today's lorry chosen. The days before are played by the computers.
 */
function marketMorning(c: GameConfig, day: number, top: number[], opts: { event?: EventId; lorry?: string } = {}): GameState {
  let s = structuredClone(until(newGame(c), (x) => x.phase === 'reveal' && x.day === day - 1));
  s.orderDeck = [...top, ...ORDER_CARDS.map((_, i) => i).filter((i) => !top.includes(i))];
  if (opts.event) s.eventDeck = [eventIdx(opts.event), ...s.eventDeck.filter((i) => i !== eventIdx(opts.event!))];
  if (opts.lorry) s.nextFarmer = lorry(opts.lorry);
  // An order still running from Day 3 would stop a new one on Day 6: these tests look at one order at a time.
  if (s.standing) s.standing = null;
  s = until(s, (x) => x.phase === 'morning' && x.day === day);
  return s;
}
/** Every stall bids as given (null: pass), in whatever order the game asks; stalls not named pass. */
function bidAll(s: GameState, bids: Record<number, number | null>): GameState {
  for (let guard = 0; guard < 12 && s.phase === 'order'; guard++) {
    const p = activePlayer(s);
    s = bidOrder(s, p, bids[p] ?? null);
  }
  return s;
}
/** Gives every stall this much cash (the morning of a Market Day, before any bid). */
const withCash = (s: GameState, cash: number[]): GameState => { const t = structuredClone(s); t.players.forEach((pl, i) => { pl.cash = cash[i] ?? pl.cash; }); return t; };
/** A rack holding exactly these dice. */
const rack = (dice: Partial<Record<FruitId, number[]>>): Stock => ({ ...emptyStock(true), ...Object.fromEntries(Object.entries(dice).map(([f, t]) => [f, [...t!]])) }) as Stock;

/**
 * The Offer step of an order's due day with stall `holder` holding the order at `price` and these dice on its rack
 * (every other rack empty, so only the holder places). `order`: [fruit, day announced].
 */
function dueDay(n: number, seed: number, fruit: FruitId, announced: 3 | 6, price: number, dice: Partial<Record<FruitId, number[]>>, opts: { event?: EventId; holder?: number; rules?: GameConfig['diceRules'] } = {}): { s: GameState; holder: number } {
  let s = marketMorning(config(n, seed, opts.rules ? { diceRules: opts.rules } : {}), announced, [orderIdx(fruit)], { event: QUIET, lorry: fruit === 'mango' ? 'Mango Lorry' : undefined });
  s = withCash(s, s.players.map(() => 20));
  const holder = opts.holder ?? 0;
  s = bidAll(beginBuying(s), { [holder]: price });
  expect(s.standing?.holder).toBe(holder);
  const due = s.standing!.due;
  s = structuredClone(until(s, (x) => x.phase === 'reveal' && x.day === due - 1));
  if (opts.event) s.eventDeck = [eventIdx(opts.event), ...s.eventDeck.filter((i) => i !== eventIdx(opts.event!))];
  else s.eventDeck = [eventIdx(QUIET), ...s.eventDeck.filter((i) => i !== eventIdx(QUIET))];
  s = structuredClone(until(s, (x) => x.phase === 'buy' && x.day === due));
  s.players.forEach((pl, i) => { pl.stock = i === holder ? rack(dice) : emptyStock(true); pl.favours = []; });
  // Nobody buys: the racks are as set.
  while (s.phase === 'buy') s = endBuyTurn(s, activePlayer(s));
  return { s, holder };
}
/** Places these dice for the stall whose turn it is, then passes for everyone, sets top prices and stops at the reveal. */
function settle(s: GameState, holder: number, onOrder: [FruitId, number][], onRow: [number, FruitId, number][] = []): GameState {
  const card = diceOrderCard(s)!;
  for (const [f, pos] of onOrder) { expect(activePlayer(s)).toBe(holder); s = placeDie(s, holder, card.id, f, pos); }
  for (const [id, f, pos] of onRow) s = placeDie(s, holder, id, f, pos);
  while (s.phase === 'stall') s = passOffer(s, activePlayer(s));
  if (s.phase === 'bid') s = submitPrices(s, holder, Object.fromEntries(priceFruits(s, holder).map((f) => [f, 1])));
  expect(s.phase).toBe('reveal');
  return s;
}

describe('PLAN-149 Market Days: the switches, and the game as it was with either one off', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  // Taken from the commit before this step (818cb80) with the same seeds and seats, under the game's own rules of
  // then: each stall's cash and customers' stars at the end, and a fingerprint of the whole final state (every field
  // but the set-up and the version number). `full`: perks, favour cards and upgrades on.
  // rules 21 (PLAN-171): re-recorded. The grape replaced the blueberry and the grape and watermelon lives and lorry
  // numbers swapped, so the games from before cannot be replayed; these are the same switches on the new fruit.
  const BEFORE: [number, number, boolean, number[], number[], string][] = [
    [4, 99, true, [18, 24, 38, 25], [8, 9, 6, 6], '75192aa363b451b1'],
    [3, 7, false, [28, 4, 20], [8, 11, 2], '0beb17b17fa51861'],
    [2, 5, true, [57, 21], [9, 7], 'd811abc682ff53b9'],
    [6, 31, true, [19, 36, 15, 22, 26, 43], [14, 10, 3, 9, 4, 4], 'a8ec2f944b10aa5f'],
    [5, 12, false, [29, 28, 12, 12, 3], [8, 10, 3, 7, 7], '91b4e255d2dfcb2e'],
    [4, 3, true, [46, 48, 39, 31], [11, 9, 4, 6], 'd4e12d627223b119'],
    [6, 8, true, [28, 23, 25, 54, 37, 27], [13, 8, 0, 11, 13, 3], 'd5c4438aef224694'],
    [2, 44, true, [54, 24], [11, 7], '6744f11c37ac9ad9'],
  ];
  const print = (end: GameState): string => { const { config: _config, diceVersion: _version, ...rest } = end; return createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16); };

  it('the numbers the brief names, each one a setting a game can replace', () => {
    expect(DICE_RULES).toMatchObject({
      marketDays: true,
      orderCeiling: { grape: 9, watermelon: 11, apple: 11, mango: 14 }, // PLAN-153, PLAN-172 (the brief's: DICE_BEFORE_153)
      orderStake: { grape: 2, watermelon: 3, apple: 3, mango: 4 },
      orderVp: { grape: 2, watermelon: 2, apple: 2, mango: 3 },
    });
    expect(diceRules({ ...config(3, 1), diceRules: DICE_BEFORE_149C })).toEqual({ ...DICE_RULES, marketDays: false });
    const r = diceRules(config(3, 1, { diceRules: { orderStake: { apple: 1 }, orderVp: { mango: 4 }, orderCeiling: { grape: 4 } } }));
    expect(r.orderStake).toEqual({ ...DICE_RULES.orderStake, apple: 1 });
    expect(r.orderVp).toEqual({ ...DICE_RULES.orderVp, mango: 4 });
    expect(r.orderCeiling).toEqual({ ...DICE_RULES.orderCeiling, grape: 4 });
    // nothing the brief does not name was touched
    expect(DICE_RULES).toMatchObject({ buy: 4, rack: 8, topUp: 4, supplyMult: 1, marketCarry: false });
    expect(DICE_RULES.cost.mango).toEqual({ fresh: 4, okay: 3, notso: 2, unripe: 4 });
    expect(FRUIT.mango.unripeSlots).toBe(2);
  });

  for (const [n, seed, full, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}${full ? ', perks and upgrades on' : ''}: the same game to the last field with the switch off`, () => {
      const base = { upgrades: full, core: !full };
      // the set-up's own switch off ...
      const a = play(config(n, seed, { ...base, marketDays: false, diceRules: { ...DICE_BEFORE_150, ...DICE_BEFORE_151 } }));
      expect(a.players.map((p) => p.cash)).toEqual(cash);
      expect(a.players.map((_, p) => vpOf(a, p))).toEqual(vp);
      expect(print(a)).toBe(hash);
      // ... or the rule's switch off with the set-up's on
      const b = play(config(n, seed, { ...base, marketDays: true, diceRules: { ...DICE_BEFORE_149C, ...DICE_BEFORE_150, ...DICE_BEFORE_151 } }));
      expect(print(b)).toBe(hash);
      expect(a.log.some((l) => /standing order/.test(l))).toBe(false);
      // and with both on it is another game: a standing order was announced
      const c = play(config(n, seed, { ...base, marketDays: true, diceRules: { ...DICE_BEFORE_150, ...DICE_BEFORE_151 } }));
      expect(print(c)).not.toBe(hash);
    });
  }
});

describe('PLAN-149 Market Days: Days 3 and 6, whatever the other switches say', () => {
  it('Days 3 and 6 are Market Days; the upgrade evenings stay where they were', () => {
    const s = newGame(config(4, 3));
    expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isMarketDay(s, d))).toEqual([3, 6]);
    expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isDraftNight(s, d))).toEqual([3, 6]);
    expect(orderDueDay(s, 3)).toBe(5);
    expect(orderDueDay(s, 6)).toBe(7);
    for (const off of [config(4, 3, { marketDays: false }), config(4, 3, { diceRules: DICE_BEFORE_149C })]) {
      expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isMarketDay(newGame(off), d))).toEqual([]);
    }
    // the standard game keeps its own rule: two days later, and no order that would fall due after the end
    const std = newGame({ ...config(4, 3), dice: undefined, days: 10 });
    expect(orderDueDay(std, 9)).toBe(11);
  });

  it('an order is announced on both mornings with perks and favour cards off, and with upgrades off (no hidden link)', () => {
    for (const over of [{ core: true }, { upgrades: false }, { core: true, upgrades: false }, {}] as Partial<GameConfig>[]) {
      for (const seed of [2, 9]) {
        let s = newGame(config(4, seed, over));
        const seen: number[] = [];
        for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
          if (s.phase === 'morning' && s.standing && s.standing.holder === null && s.standing.bids.every((b) => b === null)) seen.push(s.day);
          s = step(s);
        }
        expect(seen, JSON.stringify(over)).toEqual([3, 6]);
      }
    }
  });
});

describe('PLAN-149 standing orders: the morning of a Market Day', () => {
  it('the order carries the mode\'s numbers for its fruit, the standard number of dice, and its due day', () => {
    for (const n of [2, 4, 5]) {
      for (const f of ['grape', 'watermelon', 'apple'] as FruitId[]) {
        for (const day of [3, 6]) {
          const s = marketMorning(config(n, 11), day, [orderIdx(f, 1)]);
          expect(s.standing).toMatchObject({
            card: orderIdx(f, 1), fruit: f, qty: orderQty(n), ceiling: diceRules(s.config).orderCeiling[f], stake: DICE_RULES.orderStake[f], vp: DICE_RULES.orderVp[f],
            due: day === 3 ? 5 : 7, holder: null, price: null,
          });
          expect(s.standing!.bids).toEqual(s.players.map(() => null));
        }
      }
    }
    expect([2, 3, 4, 5, 6].map(orderQty)).toEqual([3, 3, 4, 5, 5]);
  });

  it('a mango order comes on Day 3 when today\'s lorry brings as many mangoes as it wants', () => {
    for (const n of [2, 4, 6]) {
      const s = marketMorning(config(n, 4), 3, [orderIdx('mango')], { event: QUIET, lorry: 'Mango Lorry' });
      expect(s.delivery.mango ?? 0).toBeGreaterThanOrEqual(orderQty(n));
      expect(s.standing).toMatchObject({ fruit: 'mango', ceiling: 13, stake: 4, vp: 3, due: 5, qty: orderQty(n) });
    }
  });

  it('a mango order is passed over when the lorry is short of mangoes: the next card is turned, the mango card goes under', () => {
    for (const n of [2, 4, 6]) {
      // Highland Apples brings no mango at all; the Grape Lorry one or two.
      for (const name of ['Highland Apples', 'Grape Lorry']) {
        const s = marketMorning(config(n, 4), 3, [orderIdx('mango'), orderIdx('mango', 1), orderIdx('apple')], { event: QUIET, lorry: name });
        expect(s.delivery.mango ?? 0).toBeLessThan(orderQty(n));
        expect(s.standing?.fruit).toBe('apple');
        expect(s.orderDeck!.slice(-2)).toEqual([orderIdx('mango'), orderIdx('mango', 1)]);
        expect(s.orderDeck).toHaveLength(ORDER_CARDS.length - 1);
      }
    }
  });

  it('the count is today\'s load as the event makes it: a Lorry Breakdown brings none, a Mango Windfall its extras', () => {
    const none = marketMorning(config(4, 4), 3, [orderIdx('mango'), orderIdx('watermelon')], { event: 'strike', lorry: 'Mango Lorry' });
    expect(none.event?.id).toBe('strike');
    expect(none.standing?.fruit).toBe('watermelon');
    // 4 stalls want 4 mangoes; the Mixed Basket prints 3, and the Windfall adds 2 more
    const card = lorry('Mixed Basket');
    const windfall = EVENT_CARDS[eventIdx('mangoWindfall')];
    expect(lorryLoadOf(config(4, 4), card, null, 'mango', 4)).toBe(3);
    expect(lorryLoadOf(config(4, 4), card, windfall, 'mango', 4)).toBe(5);
    expect(marketMorning(config(4, 4), 3, [orderIdx('mango'), orderIdx('apple')], { event: QUIET, lorry: card.name }).standing?.fruit).toBe('apple');
    expect(marketMorning(config(4, 4), 3, [orderIdx('mango'), orderIdx('apple')], { event: 'mangoWindfall', lorry: card.name }).standing?.fruit).toBe('mango');
  });

  it('never a mango order on Day 6 (one day\'s wait), however many mangoes the lorry brings', () => {
    for (const n of [2, 4, 6]) {
      const s = marketMorning(config(n, 4), 6, [orderIdx('mango'), orderIdx('mango', 1), orderIdx('grape')], { event: QUIET, lorry: 'Mango Lorry' });
      expect(s.delivery.mango ?? 0).toBeGreaterThanOrEqual(orderQty(n));
      expect(s.standing).toMatchObject({ fruit: 'grape', due: 7 });
    }
    // and over whole games: every order announced obeys both rules
    let orders = 0, mango = 0;
    for (const n of [2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 7; seed++) {
        let s = newGame(config(n, seed));
        for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
          const o = s.standing;
          if (s.phase === 'morning' && o && o.holder === null) {
            orders++;
            expect([3, 6]).toContain(s.day);
            expect(o.due).toBe(s.day === 3 ? 5 : 7);
            if (o.fruit === 'mango') { mango++; expect(s.day).toBe(3); expect(s.delivery.mango ?? 0).toBeGreaterThanOrEqual(o.qty); }
          }
          s = step(s);
        }
        expect(s.standing ?? null).toBeNull();
      }
    }
    expect(orders).toBe(70);
    expect(mango).toBeGreaterThan(1);
  });
});

describe('PLAN-149 standing orders: the secret bid', () => {
  const morning = (n = 4, f: FruitId = 'apple', seed = 6) => withCash(marketMorning(config(n, seed), 3, [orderIdx(f)], { event: QUIET }), Array.from({ length: n }, () => 15));

  it('a bid is a whole-dollar price per die from $1 to the ceiling; a stall may pass', () => {
    const s = beginBuying(morning());
    expect(s.phase).toBe('order');
    const p = activePlayer(s);
    expect(canBidOrder(s, p, 0)).toBe('Bids start at $1');
    expect(canBidOrder(s, p, 2.5)).toBe('Bids start at $1');
    expect(canBidOrder(s, p, 11)).toBe('The highest bid for this order is $10 a die'); // PLAN-153: $6 before it
    for (let b = 1; b <= 10; b++) expect(canBidOrder(s, p, b)).toBeNull();
    expect(canBidOrder(s, p, null)).toBeNull();
    for (const [f, top] of [['grape', 9], ['watermelon', 10], ['mango', 13]] as [FruitId, number][]) {
      const t = beginBuying(withCash(marketMorning(config(4, 6), 3, [orderIdx(f)], { event: QUIET, lorry: 'Mango Lorry' }), [15, 15, 15, 15]));
      expect(canBidOrder(t, activePlayer(t), top)).toBeNull();
      expect(canBidOrder(t, activePlayer(t), top + 1)).toMatch(/highest bid/);
    }
  });

  it('a stall that cannot pay the stake has passed from the start; with nobody able to pay there is no order', () => {
    const s = beginBuying(withCash(morning(), [2, 3, 15, 0]));
    expect(s.standing!.bids).toEqual(['pass', null, null, 'pass']);
    expect(canBidOrder(s, 0, 1)).not.toBeNull();
    const none = beginBuying(withCash(morning(), [2, 2, 1, 0]));
    expect(none.phase).toBe('buy');
    expect(none.standing ?? null).toBeNull();
    expect(none.players.map((p) => p.cash)).toEqual([2, 2, 1, 0]);
    // the stake is by the order's fruit
    for (const [f, stake] of [['grape', 2], ['watermelon', 3], ['apple', 3], ['mango', 4]] as [FruitId, number][]) {
      const t = beginBuying(withCash(marketMorning(config(4, 6), 3, [orderIdx(f)], { event: QUIET, lorry: 'Mango Lorry' }), [stake - 1, stake, 15, 15]));
      expect(orderStake(t, 1)).toBe(stake);
      expect(t.standing!.bids.slice(0, 2)).toEqual(['pass', null]);
    }
  });

  it('the lowest bid wins and pays the stake at once; everyone passing leaves no order', () => {
    const s = beginBuying(morning());
    const won = bidAll(s, { 0: 4, 1: 2, 2: 5, 3: null });
    expect(won.phase).toBe('buy');
    expect(won.standing).toMatchObject({ holder: 1, price: 2, staked: 3, due: 5 });
    expect(won.players.map((p) => p.cash)).toEqual([15, 12, 15, 15]);
    expect(heldStake(won, 1)).toBe(3);
    expect(heldStake(won, 0)).toBe(0);
    const nobody = bidAll(s, {});
    expect(nobody.standing ?? null).toBeNull();
    expect(nobody.players.map((p) => p.cash)).toEqual([15, 15, 15, 15]);
  });

  it('a tied bid goes to the stall with the fewest stars, then to the earlier stall in today\'s buying order', () => {
    const s = structuredClone(beginBuying(morning()));
    const [first, second, third] = s.order;
    // level on stars: the earlier buyer
    s.players.forEach((pl) => { pl.cards = []; });
    expect(bidAll(s, { [first]: 3, [second]: 3, [third]: 3 }).standing!.holder).toBe(first);
    expect(bidAll(s, { [second]: 3, [third]: 3 }).standing!.holder).toBe(second);
    // fewer stars beats the buying order
    s.players[first].cards = [{ name: 'A', vp: 2, day: 1 }];
    s.players[second].cards = [{ name: 'B', vp: 1, day: 1 }];
    expect(bidAll(s, { [first]: 3, [second]: 3, [third]: 3 }).standing!.holder).toBe(third);
    expect(bidAll(s, { [first]: 3, [second]: 3 }).standing!.holder).toBe(second);
    // and a lower bid beats both
    expect(bidAll(s, { [first]: 2, [second]: 3, [third]: 3 }).standing!.holder).toBe(first);
  });

  it('a rival\'s price is in no view while the bids are open: only who is in and who has passed', () => {
    let s = beginBuying(morning());
    const order: number[] = [];
    while (s.phase === 'order' && order.length < 3) { const p = activePlayer(s); order.push(p); s = bidOrder(s, p, order.length === 2 ? null : order.length + 1); }
    expect(s.phase).toBe('order');
    const [a, b, c] = order;
    const last = s.players.findIndex((_, i) => !order.includes(i));
    for (const seat of [last, a, c]) {
      const v = publicView(s, seat, true);
      expect(v.standing!.bids[b]).toBe('pass');
      expect(v.standing!.bids[last]).toBeNull();
      for (const r of [a, c]) expect(v.standing!.bids[r]).toBe(r === seat ? s.standing!.bids[r] : 'in');
      expect(v.standing!.holder).toBeNull();
      expect(v.standing!.price).toBeNull();
    }
    // the view does not change with the amounts rivals bid
    const other = structuredClone(s);
    other.standing!.bids[a] = 6;
    other.standing!.bids[c] = 1;
    expect(JSON.stringify(publicView(other, last, true))).toBe(JSON.stringify(publicView(s, last, true)));
    expect(JSON.stringify(publicView(other, last))).toBe(JSON.stringify(publicView(s, last)));
    // ... so the computer still to bid decides the same, whatever they bid
    expect(aiActFor(other, last)!.standing?.bids[last] ?? 'no order').toEqual(aiActFor(s, last)!.standing?.bids[last] ?? 'no order');
    expect(diceOrderBid(publicView(other, last, true), last)).toBe(diceOrderBid(publicView(s, last, true), last));
    // once every bid is in they are shown together, as in the standard game
    const done = bidOrder(s, last, null);
    expect(done.phase).toBe('buy');
    expect(publicView(done, last).standing!.bids).toEqual(done.standing!.bids);
  });

  it('a stall may change its bid while another is still deciding, and not after', () => {
    let s = beginBuying(morning());
    const p = activePlayer(s);
    s = bidOrder(s, p, 5);
    expect(canBidOrder(s, p, 4)).toBeNull();
    s = bidOrder(s, p, 4);
    expect(s.standing!.bids[p]).toBe(4);
    while (s.phase === 'order') s = bidOrder(s, activePlayer(s), null);
    expect(canBidOrder(s, p, 3)).not.toBeNull();
    expect(s.standing).toMatchObject({ holder: p, price: 4 });
  });
});

describe('PLAN-149 standing orders: a held stake counts as cash at the dawn top-up', () => {
  /** Day 4's dawn for a holder (seat 0, stake $3 on an apple order) who ended Day 3 with this much cash. */
  const dawn = (cash: number, hold: boolean): GameState => {
    let s = beginBuying(withCash(marketMorning(config(4, 6), 3, [orderIdx('apple')], { event: QUIET }), [15, 15, 15, 15]));
    s = bidAll(s, hold ? { 0: 3 } : {});
    s = structuredClone(until(s, (x) => x.phase === 'reveal' && x.day === 3));
    s.players[0].cash = cash;
    s.eventDeck = [eventIdx(QUIET), ...s.eventDeck.filter((i) => i !== eventIdx(QUIET))];
    return until(s, (x) => x.phase === 'morning' && x.day === 4);
  };
  it('with the stake it is short by less: it is topped up only to $4 with the stake counted', () => {
    expect(DICE_RULES.topUp).toBe(4);
    for (const [cash, up] of [[0, 1], [1, 0], [3, 0], [4, 0]] as [number, number][]) {
      const s = dawn(cash, true);
      expect(s.standing?.holder).toBe(0);
      expect(s.dayTopUps![0], `cash ${cash}`).toBe(up);
      expect(s.players[0].cash).toBe(cash + up);
    }
    // without an order the same stall is brought up to $4
    for (const [cash, up] of [[0, 4], [1, 3], [3, 1], [4, 0]] as [number, number][]) {
      const s = dawn(cash, false);
      expect(s.dayTopUps![0]).toBe(up);
      expect(s.players[0].cash).toBe(cash + up);
    }
  });
  it('staking gains no bank money: cash in hand and on the card never pass what the stall would have without the order', () => {
    for (const cash of [0, 1, 2, 3]) {
      const held = dawn(cash, true);
      const free = dawn(cash, false);
      expect(held.players[0].cash + heldStake(held, 0)).toBeLessThanOrEqual(Math.max(free.players[0].cash, cash + 3));
      expect(held.players[0].cash + heldStake(held, 0)).toBe(Math.max(4, cash + 3));
    }
  });
  it('a mango order\'s $4 stake alone keeps the top-up away', () => {
    let s = beginBuying(withCash(marketMorning(config(4, 6), 3, [orderIdx('mango')], { event: QUIET, lorry: 'Mango Lorry' }), [15, 15, 15, 15]));
    s = bidAll(s, { 2: 9 });
    expect(s.standing).toMatchObject({ holder: 2, staked: 4 });
    s = structuredClone(until(s, (x) => x.phase === 'reveal' && x.day === 3));
    s.players[2].cash = 0;
    s = until(s, (x) => x.phase === 'morning' && x.day === 4);
    expect(s.dayTopUps![2]).toBe(0);
    expect(s.players[2].cash).toBe(0);
  });
});

describe('PLAN-149 standing orders: delivery on the due day', () => {
  it('the order\'s card stands at the end of the row as an extra slot, after any guest; it is not a customer', () => {
    for (const event of [QUIET, 'hotel'] as EventId[]) {
      const { s, holder } = dueDay(4, 8, 'apple', 3, 2, { apple: [0, 0, 0, 0, 0, 4] }, { event });
      expect(s.day).toBe(5);
      expect(s.phase).toBe('stall');
      const card = diceOrderCard(s)!;
      expect(card).toMatchObject({ wants: [{ fruit: 'apple', qty: 4, max: 2, fixed: true }], pref: 'everyday', vp: 2, order: { holder, price: 2, stake: 3, ceiling: 10 } });
      expect(s.firstMarket[s.firstMarket.length - 1].id).toBe(card.id);
      if (event === 'hotel') expect(s.firstMarket[s.firstMarket.length - 2].guest).toBe(true);
      expect(rowCustomers(s).some((c) => c.id === card.id)).toBe(false);
      expect(placeCards(s).map((c) => c.id)).toEqual([...rowCustomers(s).map((c) => c.id), card.id]);
      expect(orderDueToday(s)?.holder).toBe(holder);
    }
    // no walk-in makes way for it: the row holds every customer that came, at each table size
    for (const n of [2, 4, 6]) {
      for (let seed = 1; seed <= 6; seed++) {
        let s = newGame(config(n, seed));
        for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
          if (s.phase === 'buy' && s.turn === s.order.length - 1 && activePlayer(s) >= 0 && dicePurchase(s, activePlayer(s)) === null && orderDueToday(s)) {
            const coming = (s.forecast ? 1 : 0) + s.queue.length + (s.event?.extra ? 1 : 0);
            let t = s;
            for (let k = 0; k < 40 && t.phase === 'buy'; k++) t = step(t);
            if (t.phase === 'stall') { expect(rowCustomers(t)).toHaveLength(coming); expect(diceOrderCard(t)).not.toBeNull(); }
          }
          s = step(s);
        }
      }
    }
  });

  it('only the holder may place on it: ripe dice of its fruit, Fresh or Okay, one a turn, never more than it wants', () => {
    // apple track: 0 Soft, 1 Okay, 2 to 5 Fresh. (One die a turn: the Offer step as it was before PLAN-150.)
    const { s, holder } = dueDay(4, 8, 'apple', 3, 2, { apple: [1, 2, 0, 0, 0, 3], watermelon: [0, 0, 2], mango: [0, 0, 1, 0, 1] }, { rules: { ...DICE_BEFORE_150, ...DICE_BEFORE_151 } });
    const card = diceOrderCard(s)!;
    expect(activePlayer(s)).toBe(holder);
    expect(canPlaceDie(s, holder, card.id, 'apple', 5)).toBeNull();
    expect(canPlaceDie(s, holder, card.id, 'apple', 1)).toBeNull();
    expect(canPlaceDie(s, holder, card.id, 'apple', 0)).toMatch(/takes .* only/);
    expect(canPlaceDie(s, holder, card.id, 'watermelon', 2)).toMatch(/does not want watermelons/);
    expect(canPlaceDie(s, holder, card.id, 'mango', 4)).toMatch(/green die/);
    expect(legalCustomers(s, holder, 'apple', 5)).toContain(card.id);
    expect(legalCustomers(s, holder, 'apple', 0)).not.toContain(card.id);
    // a rival may not, whatever it holds
    const rival = structuredClone(s);
    const r = (holder + 1) % 4;
    rival.players[r].stock = rack({ apple: [0, 0, 0, 0, 0, 4] });
    rival.offerPassed![r] = false;
    rival.offerTurn = rival.order.indexOf(r);
    expect(activePlayer(rival)).toBe(r);
    expect(canPlaceDie(rival, r, card.id, 'apple', 5)).toBe(`Only ${s.players[holder].name} can deliver this order`);
    expect(legalCustomers(rival, r, 'apple', 5)).not.toContain(card.id);
    // one die a turn, like any card: with a rival still in, the turn moves on after each die
    let t = placeDie(rival, r, rowCustomers(rival).find((c) => legalCustomers(rival, r, 'apple', 5).includes(c.id))?.id ?? -1, 'apple', 5);
    expect(activePlayer(t)).toBe(holder);
    t = placeDie(t, holder, card.id, 'apple', 5);
    expect(orderPlaced(t, holder)).toHaveLength(1);
    expect(t.placements![t.placements!.length - 1]).toEqual({ player: holder, customer: card.id, fruit: 'apple', pos: 5 });
    expect(activePlayer(t)).not.toBe(holder);
    // never more than it wants (4): the fifth is refused
    let u = s;
    for (const pos of [5, 5, 5, 1]) u = placeDie(u, holder, card.id, 'apple', pos);
    expect(orderPlaced(u, holder)).toHaveLength(4);
    if (u.phase === 'stall' && activePlayer(u) === holder) expect(canPlaceDie(u, holder, card.id, 'apple', 1)).toMatch(/wants only 4 apples/);
    expect(legalCustomers(u, holder, 'apple', 1)).not.toContain(card.id);
  });

  it('its dice take no part in the Price step: no price is asked for them, and none is owed', () => {
    const { s, holder } = dueDay(4, 8, 'apple', 3, 2, { apple: [0, 0, 0, 0, 0, 4] });
    const card = diceOrderCard(s)!;
    let t = s;
    for (let k = 0; k < 4; k++) t = placeDie(t, holder, card.id, 'apple', 5);
    // nothing else to place: the Offer step is over, nobody owes a price, the rush is settled at once
    expect(t.phase).toBe('reveal');
    expect(t.results!.rush!.every((r) => r.customerId !== card.id)).toBe(true);
    expect(t.results!.lines.every((l) => l.customerId !== card.id)).toBe(true);
    // with a customer's die placed as well, only that die's fruit is priced
    const two = dueDay(4, 8, 'apple', 3, 2, { apple: [0, 0, 0, 0, 0, 4], grape: [0, 0, 0, 3], watermelon: [0, 0, 3] });
    let v = two.s;
    const target = rowCustomers(v).map((c) => ({ c, f: (['grape', 'watermelon'] as FruitId[]).find((f) => legalCustomers(v, two.holder, f, FRUIT[f].ripe.length - 1).includes(c.id)) })).find((x) => x.f);
    expect(target, 'a customer for a grape or a watermelon').toBeTruthy();
    v = placeDie(v, two.holder, diceOrderCard(v)!.id, 'apple', 5);
    v = placeDie(v, two.holder, target!.c.id, target!.f!, FRUIT[target!.f!].ripe.length - 1);
    while (v.phase === 'stall') v = passOffer(v, activePlayer(v));
    expect(v.phase).toBe('bid');
    expect(priceFruits(v, two.holder)).toEqual([target!.f]);
    expect(offerCustomers(v, two.holder)).toEqual([target!.c.id]);
    expect(v.asks!.map((a) => a === null)).toEqual(v.players.map((_, i) => i === two.holder));
    expect(() => submitPrices(v, two.holder, { [target!.f!]: 1, apple: 1 })).toThrow(/offered no apples/);
  });

  for (const [fruit, announced, price, stars, stake] of [['apple', 3, 2, 2, 3], ['grape', 6, 5, 2, 2], ['watermelon', 6, 1, 2, 3], ['mango', 3, 7, 3, 4]] as [FruitId, 3 | 6, number, number, number][]) {
    it(`a full ${fruit} delivery pays the bid for each die, returns the stake and gives ${stars} stars`, () => {
      const top = FRUIT[fruit].ripe.length - 1;
      const dice = new Array<number>(FRUIT[fruit].ripe.length + FRUIT[fruit].unripeSlots).fill(0);
      dice[top] = 3; dice[1] = 2;
      const { s, holder } = dueDay(4, 8, fruit, announced, price, { [fruit]: dice });
      expect(s.day).toBe(announced === 3 ? 5 : 7);
      const before = { cash: s.players[holder].cash, vp: vpOf(s, holder), sold: s.players[holder].stats.sold };
      const end = settle(s, holder, [[fruit, 1], [fruit, 1], [fruit, top], [fruit, top]]);
      const pl = end.players[holder];
      expect(pl.cash).toBe(before.cash + 4 * price + stake);
      expect(vpOf(end, holder)).toBe(before.vp + stars);
      expect(starsOf(end, holder)).toBe(before.vp + stars);
      expect(pl.cards![pl.cards!.length - 1]).toEqual({ name: ORDER_CARDS[orderIdx(fruit)].name, vp: stars, day: end.day, order: true });
      // the delivered dice left the rack; the fifth stayed
      expect(count(pl.stock, fruit)).toBe(1);
      expect(pl.stock[fruit][top]).toBe(1);
      expect(pl.stats.sold).toBe(before.sold + 4);
      expect(end.results!.order).toEqual({
        name: ORDER_CARDS[orderIdx(fruit)].name, fruit, qty: 4, holder, price, ceiling: diceRules(end.config).orderCeiling[fruit],
        sales: [{ player: holder, n: 4, price }], short: 0, stake, back: stake, vp: stars, vpAwarded: stars,
        dice: [{ fruit, pos: 1 }, { fruit, pos: 1 }, { fruit, pos: top }, { fruit, pos: top }],
      });
      // takings count the dice, not the stake that was the stall's own
      expect(end.results!.income[holder]).toBe(4 * price);
      // the order is over, and the day's record keeps how it went
      // (when no stall has an evening choice the night falls at once, and Day 6 announces the next order)
      const next = finishReveal(end);
      expect(next.standing?.holder ?? null).toBeNull();
      expect(heldStake(next, holder)).toBe(0);
      expect(next.history!.find((h) => h.day === end.day)!.order).toEqual(end.results!.order);
      if (next.phase === 'over') expect(winners(next).length).toBeGreaterThan(0);
    });
  }

  it('a part delivery pays the bid for the dice delivered: no stars, and the stake is lost', () => {
    const { s, holder } = dueDay(4, 8, 'apple', 3, 4, { apple: [0, 0, 0, 0, 0, 3] });
    const before = { cash: s.players[holder].cash, vp: vpOf(s, holder), cards: s.players[holder].cards!.length };
    const end = settle(s, holder, [['apple', 5], ['apple', 5], ['apple', 5]]);
    expect(end.players[holder].cash).toBe(before.cash + 3 * 4);
    expect(vpOf(end, holder)).toBe(before.vp);
    expect(end.players[holder].cards).toHaveLength(before.cards);
    expect(count(end.players[holder].stock, 'apple')).toBe(0);
    expect(end.results!.order).toMatchObject({ sales: [{ player: holder, n: 3, price: 4 }], short: 1, stake: 3, back: 0, vp: 2, vpAwarded: 0 });
    expect(finishReveal(end).standing?.holder ?? null).toBeNull();
  });

  it('nothing delivered: the stake is lost, nothing is paid, and the dice stay on the rack', () => {
    const { s, holder } = dueDay(4, 8, 'apple', 3, 4, { apple: [0, 0, 0, 0, 0, 2] });
    const before = { cash: s.players[holder].cash, vp: vpOf(s, holder) };
    const end = settle(s, holder, []);
    expect(end.players[holder].cash).toBe(before.cash);
    expect(vpOf(end, holder)).toBe(before.vp);
    expect(count(end.players[holder].stock, 'apple')).toBe(2);
    expect(end.results!.order).toMatchObject({ sales: [], short: 4, stake: 3, back: 0, vpAwarded: 0, dice: [] });
    const next = finishReveal(end);
    expect(next.standing?.holder ?? null).toBeNull();
    // the stake never comes back later
    const later = until(next, (x) => x.phase === 'morning' && x.day === 6);
    expect(heldStake(later, holder)).toBe(0);
  });

  it('delivery is on the due day only: there is no order card to place on before it', () => {
    let s = beginBuying(withCash(marketMorning(config(4, 8), 3, [orderIdx('apple')], { event: QUIET }), [20, 20, 20, 20]));
    s = bidAll(s, { 0: 2 });
    for (const day of [3, 4]) {
      s = until(s, (x) => x.phase === 'stall' && x.day === day);
      expect(diceOrderCard(s)).toBeNull();
      expect(orderDueToday(s)).toBeNull();
      expect(s.standing).toMatchObject({ holder: 0, due: 5 });
    }
    s = until(s, (x) => x.day === 5 && (x.phase === 'stall' || x.phase === 'reveal'));
    expect(s.results?.order ?? diceOrderCard(s)).toBeTruthy();
  });

  it('on Pasar Malam the hawker does not buy a die that was delivered to the order', () => {
    const { s, holder } = dueDay(4, 8, 'apple', 3, 2, { apple: [0, 0, 0, 0, 0, 5] }, { event: 'pasarMalam' });
    expect(s.event?.id).toBe('pasarMalam');
    const end = settle(s, holder, [['apple', 5], ['apple', 5], ['apple', 5], ['apple', 5]]);
    expect(end.results!.hawker ?? []).toEqual([]);
    expect(count(end.players[holder].stock, 'apple')).toBe(1);
  });

  it('the order\'s stars count for winning, like a customer\'s', () => {
    const { s, holder } = dueDay(2, 8, 'apple', 6, 1, { apple: [0, 0, 0, 0, 0, 3] });
    expect(diceOrderCard(s)!.wants[0].qty).toBe(3);
    const lone = structuredClone(s);
    lone.players.forEach((pl, i) => { pl.cards = []; pl.cash = i === holder ? 0 : 9; });
    const end = finishReveal(settle(lone, holder, [['apple', 5], ['apple', 5], ['apple', 5]]));
    expect(end.phase).toBe('over');
    // 2 stars from the order and $6 (3 dice at $1 and the $3 stake) against a rival with no star and $9
    expect(starsOf(end, holder)).toBe(2);
    expect(end.players[holder].cash).toBe(6);
    expect(winners(end)).toEqual([holder]);
  });
});

describe('PLAN-149 standing orders: whole games', () => {
  it('both orders of a 7-day game are bid for, held and settled, at every table size; the books balance', () => {
    const seen = { day3: 0, day6: 0, full: 0, part: 0, none: 0, both: 0 };
    for (const n of [2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 8; seed++) {
        let s = newGame(config(n, seed));
        let won = 0;
        let fullHere = 0;
        for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
          const prev = s;
          s = step(s);
          const o = s.standing;
          if (prev.phase === 'order' && s.phase === 'buy' && o && o.holder !== null) {
            won++;
            if (prev.day === 3) seen.day3++; else seen.day6++;
            // the winner bid the lowest price, within the limits, had the stake, and paid it
            const bids = o.bids.filter((b): b is number => typeof b === 'number');
            expect(o.price).toBe(Math.min(...bids));
            expect(o.price!).toBeGreaterThanOrEqual(1);
            expect(o.price!).toBeLessThanOrEqual(o.ceiling);
            expect(o.staked).toBe(DICE_RULES.orderStake[o.fruit]);
            expect(s.players[o.holder].cash).toBeGreaterThanOrEqual(0);
          }
          if (prev.phase !== 'reveal' && s.phase === 'reveal') {
            const r = s.results!;
            if (prev.standing && prev.standing.holder !== null && prev.standing.due === s.day) {
              expect(r.order).toBeTruthy();
              const res = r.order!;
              const delivered = res.sales.reduce((a, x) => a + x.n, 0);
              expect(delivered + res.short).toBe(res.qty);
              expect(res.back).toBe(res.short === 0 ? res.stake : 0);
              expect(res.vpAwarded).toBe(res.short === 0 ? DICE_RULES.orderVp[res.fruit] : 0);
              if (res.short === 0) { seen.full++; fullHere++; } else if (delivered) seen.part++; else seen.none++;
            } else expect(r.order).toBeUndefined();
            // no rival ever has a die on the order, and it is in nobody's prices
            const card = diceOrderCard(prev);
            if (card) expect((prev.placements ?? []).filter((x) => x.customer === card.id).every((x) => x.player === card.order!.holder)).toBe(true);
          }
        }
        expect(s.phase).toBe('over');
        expect(s.standing ?? null).toBeNull();
        expect(won).toBeLessThanOrEqual(2);
        if (fullHere === 2) seen.both++;
        // stars are the customers' cards and the orders delivered in full
        s.players.forEach((pl, p) => expect(vpOf(s, p)).toBe((pl.cards ?? []).reduce((a, c) => a + c.vp, 0)));
      }
    }
    expect(seen.day3).toBeGreaterThan(10);
    expect(seen.day6).toBeGreaterThan(10);
    expect(seen.full).toBeGreaterThan(seen.part + seen.none);
    expect(seen.both).toBeGreaterThan(0);
  });

  it('a game saved with an order running loads and plays on to the same end', () => {
    for (const [n, seed] of [[4, 5], [2, 9], [6, 3]] as [number, number][]) {
      let s = newGame(config(n, seed));
      const cuts: GameState[] = [];
      for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
        if (s.standing && (s.phase === 'order' || (s.standing.holder !== null && (s.phase === 'buy' || s.phase === 'stall') && cuts.length < 6))) cuts.push(s);
        s = step(s);
      }
      expect(cuts.length).toBeGreaterThan(0);
      const end = JSON.stringify(s);
      for (const cut of [cuts[0], cuts[cuts.length - 1]]) {
        const loaded = JSON.parse(JSON.stringify(cut)) as GameState;
        expect(staleDiceGame(loaded)).toBe(false);
        let t = loaded;
        for (let i = 0; i < 9000 && t.phase !== 'over'; i++) t = step(t);
        expect(JSON.stringify(t)).toBe(end);
      }
      expect(staleDiceGame(JSON.parse(end) as GameState)).toBe(false);
    }
  });
});

describe('PLAN-149 standing orders: the computers', () => {
  // (Today's event is taken away after the dawn: the Monsoon that kept the morning quiet would also stop tonight's ageing.)
  const morning = (n: number, f: FruitId, seed: number, day = 3) => {
    const s = withCash(marketMorning(config(n, seed), day, [orderIdx(f)], { event: QUIET, lorry: f === 'mango' ? 'Mango Lorry' : undefined }), Array.from({ length: n }, () => 25));
    s.event = null;
    return beginBuying(s);
  };

  it('a bid is always legal: with the stake in hand, from $1 to the ceiling, at every level', () => {
    let bids = 0, passes = 0;
    for (const n of [2, 4, 6]) {
      for (const f of FRUITS) {
        for (const day of f === 'mango' ? [3] : [3, 6]) {
          for (let seed = 1; seed <= 2; seed++) {
            let s = morning(n, f, seed, day);
            while (s.phase === 'order') {
              const p = activePlayer(s);
              const bid = diceOrderBid(publicView(s, p, true), p);
              if (bid === null) passes++; else { bids++; expect(canBidOrder(s, p, bid)).toBeNull(); }
              s = aiActFor(s, p)!;
            }
          }
        }
      }
    }
    expect(bids).toBeGreaterThan(20);
    expect(passes).toBeGreaterThan(5);
  });

  it('it plans the delivery by the mode\'s facts: watermelons bought two days early are Soft, mangoes must be bought today', () => {
    // Day 3, due Day 5. A watermelon at the market today is Soft on Day 5: none of today's count. (Rules 21, PLAN-171:
    // the watermelon is the 3-day fruit now; it was the blueberry.)
    const b = morning(4, 'watermelon', 3);
    const pb = diceOrderPlan(publicView(b, 0, true), 0, b.standing!);
    expect(pb.today).toBe(0);
    expect(pb.later).toBeGreaterThan(0);
    // An apple or a grape bought today is still Fresh or Okay: today's market counts.
    for (const f of ['apple', 'grape'] as FruitId[]) {
      const a = structuredClone(morning(4, f, 3));
      a.market[f][FRUIT[f].ripe.length - 1] = 9;
      const first = a.order[0];
      a.players[first].stock[f].fill(0); // (rules 21: on this seed the first buyer already holds 2 grapes)
      expect(diceOrderPlan(publicView(a, first, true), first, a.standing!)).toMatchObject({ today: 4, conf: DICE_AI.orderSure });
    }
    // A mango: only today's green mangoes ripen in time; later lorries count for nothing.
    const m = structuredClone(morning(4, 'mango', 3));
    const first = m.order[0];
    const pm = diceOrderPlan(publicView(m, first, true), first, m.standing!);
    expect(pm.later).toBe(0);
    expect(pm.today).toBe(4);
    expect(pm.unit).toBe(4);
    // five mangoes cannot be bought in a day of four buys: at 6 stalls a plain stall passes
    const six = morning(6, 'mango', 3);
    six.players.forEach((pl, p) => { if (!pl.upgrades.includes('barrow') && pl.trait !== 'basket') expect(diceOrderBid(publicView(six, p, true), p)).toBeNull(); });
    // and with too little cash for the stake and today's mangoes it passes
    const poor = withCash(m, m.players.map(() => 12));
    expect(diceOrderBid(publicView(poor, first, true), first)).toBeNull();
    // Day 6, due Day 7: today's dice of any other fruit do
    const late = structuredClone(morning(4, 'watermelon', 3, 6));
    late.market.watermelon[2] = 9;
    for (const f of FRUITS) late.players[late.order[0]].stock[f].fill(0); // (rules 21: on this seed its rack had room for 3 only)
    expect(diceOrderPlan(publicView(late, late.order[0], true), late.order[0], late.standing!).today).toBe(4);
  });

  it('a bid weighs the stars: a stall bids lower for an order that brings more, and not at all when it brings too little', () => {
    const s = structuredClone(morning(2, 'apple', 3));
    s.market.apple[5] = 9;
    const p = s.order[0];
    const at = (vp: number, ceiling = 6): number | null => { const t = structuredClone(s); t.standing!.vp = vp; t.standing!.ceiling = ceiling; return diceOrderBid(publicView(t, p, true), p); };
    const two = at(2), none = at(0), many = at(6);
    expect(two).not.toBeNull();
    expect(many!).toBeLessThanOrEqual(two!);
    expect(none === null || none >= two!).toBe(true);
    // with no stars and a ceiling under what the dice cost, it passes
    expect(at(0, 2)).toBeNull();
  });

  it('it bids from its own view only: hidden racks, hands, decks and rivals\' prices change nothing', () => {
    let checked = 0;
    for (const n of [2, 4, 6]) {
      for (const f of ['apple', 'watermelon', 'grape'] as FruitId[]) {
        let s = morning(n, f, 7);
        while (s.phase === 'order') {
          const p = activePlayer(s);
          const twin = structuredClone(s);
          twin.rng = (s.rng + 12345) >>> 0;
          twin.eventDeck = [...twin.eventDeck].reverse();
          twin.customerDeck = [...twin.customerDeck].reverse();
          twin.farmerDeck = [...twin.farmerDeck].reverse();
          // the favour cards out of its sight (the deck and its rivals' hands) dealt out another way
          const unseen = [...twin.favourDeck, ...twin.players.flatMap((pl, i) => (i === p ? [] : pl.favours))].reverse();
          twin.players.forEach((pl, i) => { if (i !== p) pl.favours = unseen.splice(0, pl.favours.length); });
          twin.favourDeck = unseen;
          twin.orderDeck = [...(twin.orderDeck ?? [])].reverse();
          twin.players.forEach((pl, i) => {
            if (i === p) return;
            // a rival's rack: the same number of dice, other dice (nothing was bought yet today, so none is on show)
            const dice = count(pl.stock);
            pl.stock = emptyStock(true);
            pl.stock.watermelon[1] = dice;
            if (typeof twin.standing!.bids[i] === 'number') twin.standing!.bids[i] = twin.standing!.bids[i] === 1 ? 5 : 1;
          });
          expect(JSON.stringify(publicView(twin, p, true))).toBe(JSON.stringify(publicView(s, p, true)));
          const a = aiActFor(s, p)!, b = aiActFor(twin, p)!;
          expect(b.standing?.bids[p] ?? 'gone').toEqual(a.standing?.bids[p] ?? 'gone');
          checked++;
          s = a;
        }
      }
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('with an order running, every buy, placement and price is the same whatever the decks and the random state hold', () => {
    let checked = 0;
    for (const [n, seed] of [[2, 3], [4, 5], [6, 2]] as [number, number][]) {
      let s = newGame(config(n, seed));
      for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
        const p = s.phase === 'bid' ? s.players.findIndex((_, k) => s.asks?.[k] === null) : activePlayer(s);
        if (s.standing && s.standing.holder !== null && p >= 0 && (s.phase === 'buy' || s.phase === 'stall' || s.phase === 'bid')) {
          const twin = structuredClone(s);
          twin.rng = (s.rng + 999) >>> 0;
          for (const deck of ['eventDeck', 'customerDeck', 'farmerDeck', 'orderDeck'] as const) twin[deck] = [...(twin[deck] ?? [])].reverse();
          const unseen = [...twin.favourDeck, ...twin.players.flatMap((pl, k) => (k === p ? [] : pl.favours))].reverse();
          twin.players.forEach((pl, k) => { if (k !== p) pl.favours = unseen.splice(0, pl.favours.length); });
          twin.favourDeck = unseen;
          const mine = (x: GameState | null) => JSON.stringify(x && [x.players[p].stock, x.players[p].boughtToday, x.players[p].spentToday, (x.placements ?? []).filter((d) => d.player === p), x.fruitAsks?.[p] ?? null, x.results?.rush?.flatMap((r) => r.offers.filter((o) => o.player === p).map((o) => o.unit)) ?? null]);
          expect(mine(aiActFor(twin, p)), `day ${s.day} ${s.phase} seat ${p}`).toBe(mine(aiActFor(s, p)));
          checked++;
        }
        s = step(s);
      }
    }
    expect(checked).toBeGreaterThan(150);
  });

  it('holding an order it buys for it first, keeps those dice from other customers, and delivers', () => {
    // 4 stalls, an apple order won on Day 3 by the first buyer with plenty of apples at the market and cash in hand.
    let s = structuredClone(morning(4, 'apple', 3));
    s.market.apple[5] = 12;
    const p = s.order[0];
    s.players[p].stock.apple.fill(0); // (rules 21: on this seed it held 2 apples, so it needed only 2 more)
    s = bidAll(s, { [p]: 3 });
    expect(s.standing!.holder).toBe(p);
    expect(activePlayer(s)).toBe(p);
    // its first four buys are the order's apples
    for (let k = 0; k < 4; k++) {
      const die = dicePurchase(s, p);
      expect(die).toEqual({ f: 'apple', pos: 5 });
      s = buy(s, p, die!.f, die!.pos);
    }
    // through Days 3 and 4 it never offers those apples to a customer
    s = until(s, (x) => x.day === 5 && x.phase === 'morning');
    expect(s.players[p].stock.apple.reduce((a, k, pos) => a + (pos >= 1 ? k : 0), 0)).toBeGreaterThanOrEqual(4);
    // on Day 5 it places them on the order and takes the stars
    const before = vpOf(s, p);
    s = until(s, (x) => x.day === 5 && x.phase === 'reveal');
    expect(s.results!.order).toMatchObject({ holder: p, short: 0, vpAwarded: 2, back: 3 });
    expect(vpOf(s, p)).toBeGreaterThanOrEqual(before + 2);
  });

  it('in the Offer step it acts through diceAction: a die on the order when that is its best move', () => {
    const { s, holder } = dueDay(4, 8, 'apple', 3, 3, { apple: [0, 0, 0, 0, 0, 4] });
    const card = diceOrderCard(s)!;
    let t = s;
    for (let k = 0; k < 4; k++) {
      expect(activePlayer(t)).toBe(holder);
      const a = diceAction(t, holder);
      expect(a).toEqual({ kind: 'place', customer: card.id, fruit: 'apple', pos: 5 });
      t = placeDie(t, holder, card.id, 'apple', 5);
    }
    expect(t.results!.order).toMatchObject({ short: 0 });
  });

  it('over many games most orders a computer takes are delivered in full, at every level', () => {
    for (const lv of ['easy', 'normal', 'hard'] as const) {
      let taken = 0, full = 0;
      for (const n of [2, 4, 6]) {
        for (let seed = 1; seed <= 6; seed++) {
          const c = config(n, seed);
          let s = newGame({ ...c, players: c.players.map((pl) => ({ ...pl, level: lv })) });
          for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
            const prev = s;
            s = step(s);
            if (prev.phase !== 'reveal' && s.phase === 'reveal' && s.results?.order) { taken++; if (s.results.order.short === 0) full++; }
          }
        }
      }
      expect(taken, lv).toBeGreaterThan(10);
      expect(full / taken, `${lv}: ${full} of ${taken}`).toBeGreaterThan(0.6);
    }
  });
});
