// PLAN-145, Dice Market only: two rule changes, each behind its own switch in DICE_RULES (both on by default).
//   hiddenRacks   a stall's dice are hidden from the other stalls until it places them on a customer; how many it holds
//                 stays public. Only what a view (publicView) holds changes.
//   fruitPricing  in the Price step a stall sets ONE secret unit price per fruit kind it placed today, the same for
//                 every customer. An offer's total is the sum of the unit prices of its dice. A card pays at most its
//                 own price for a die: dice priced above it are not eligible for that customer (ceiling 'out').
// With both switches off (set-up A) the mode plays exactly as it did before (tests/dice-market.test.ts covers that rule).
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiStep, diceAction } from '../src/engine/ai';
import { EVENT_CARDS, FRUITS, prefOf, type EventId, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149A, DICE_BEFORE_149B, DICE_BEFORE_150, DICE_BEFORE_151, DICE_RULES, DICE_VERSION, activePlayer, applyAction, beginBuying, boughtStock, canSubmitAsks, canSubmitPrices, cardPrice, cardVp, count, customerCards,
  dieAt, diceRules, emptyStock, endBuyTurn, finishReveal, freeDice, fruitAskOf, fruitPriceMax, fruitPricingOn, newGame, offerAt, offerCustomers, passOffer,
  placeDie, placedBy, priceFruits, publicView, rackHidden, rowCustomers, servingCustomers, staleDiceGame, submitAsks, submitPrices, validateFruitPrices, vpOf,
  type Customer, type DiceOverrides, type FruitPrices, type GameConfig, type GameState, type RushCard,
} from '../src/engine/game';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { SAVE_VERSION, consumeSaveNotice, loadGame, slotKey } from '../src/ui/store';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-150: this file tests release 1.42.0's Offer step and rush (tests/dice-plan150.test.ts has the new ones)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_150, ...DICE_BEFORE_151, ...over.diceRules },
});
/** The four set-ups a simulation compares: A is the mode as it was before PLAN-145 (and so before every later rule:
 *  it alone turns PLAN-148 and PLAN-149 back). B, C and D are today's rules with only the two PLAN-145 switches set. */
const SETUPS: Record<'A' | 'B' | 'C' | 'D', DiceOverrides> = {
  A: { hiddenRacks: false, fruitPricing: false, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 },
  B: { hiddenRacks: true, fruitPricing: false },
  C: { hiddenRacks: false, fruitPricing: true },
  D: { hiddenRacks: true, fruitPricing: true },
};

type Dice = Partial<Record<FruitId, number[]>>;
const event = (id: EventId) => EVENT_CARDS.find((e) => e.id === id)!;

/** Puts these dice (by the number they show) on a stall's rack, replacing what was there. */
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
/** The dice on a rack, by the number they show (oldest first). */
function rackOf(s: GameState, p: number): Dice {
  const out: Dice = {};
  for (const f of FRUITS) { const t = s.players[p].stock[f].flatMap((n, pos) => new Array<number>(n).fill(dieAt(pos))); if (t.length) out[f] = t; }
  return out;
}
/** A customer as a Dice Market game makes them: the card of the mode's own deck, at the mode's prices. */
function customer(c: GameConfig, id: number, name: string, n: number, walkIn = false): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}
/** A day-1 table at the Offer step: these customers in the row (ids 101, 102, ...), these dice on the racks, the
 *  buying order 0, 1, 2, ... and no event unless `tweak` sets one. Nobody buys. */
function table(names: string[], racks: Dice[], over: Partial<GameConfig> = {}, tweak?: (s: GameState) => void): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, names[0], n);
  s.queue = names.slice(1).map((nm, i) => customer(s.config, 102 + i, nm, n, true));
  s.players.forEach((pl) => { pl.trait = null; pl.favours = []; pl.cash = DICE_RULES.startCash; });
  racks.forEach((r, p) => setRack(s, p, r));
  tweak?.(s);
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
/** A placement to make: customer id, fruit, the number on the die. */
type Put = [number, FruitId, number];
/** Plays the Offer step: each stall, on its turns, makes its next listed placement, and passes when it has none left. */
function offer(s: GameState, plan: Record<number, Put[]>): GameState {
  const left: Record<number, Put[]> = Object.fromEntries(Object.entries(plan).map(([p, list]) => [p, [...list]]));
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const next = left[p]?.shift();
    s = next ? placeDie(s, p, next[0], next[1], next[2] - 1) : passOffer(s, p);
  }
  return s;
}
/** Plays the Price step: each stall's unit price per fruit. */
function price(s: GameState, prices: Record<number, FruitPrices>): GameState {
  for (const [p, list] of Object.entries(prices)) s = submitPrices(s, Number(p), list);
  return s;
}
const card = (s: GameState, id = 101): RushCard => s.results!.rush!.find((r) => r.customerId === id)!;
/** Plays a game to its end with the computers, keeping every state it passes through. */
function play(c: GameConfig): GameState[] {
  let s = newGame(c);
  const steps = [s];
  for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
    if (s.phase === 'morning') s = beginBuying(s);
    else if (s.phase === 'reveal') s = finishReveal(s);
    else { const n = aiStep(s); if (!n) throw new Error(`stuck in ${s.phase}`); s = n; }
    steps.push(s);
  }
  return steps;
}

// The cards used below, at the mode's prices. Esther: Everyday, 2 apples $4 and 1 mango $7 (1 star). Aiman: Everyday,
// 3 apples $4 (2). Daniel: Everyday, 2 apples $5 and 1 mango $7 (1). Ravi: Premium, 2 mangoes $8 and 1 apple $5 (3).
// Aisyah: Everyday, 3 watermelons $5 (2). Farid: Bargain (any freshness), 3 apples $4 (2). A mango die shows 1 to 3 when ripe (3 is Fresh); an apple 1 to 6 (3 up Fresh).

describe('PLAN-145: the two switches', () => {
  it('are on by default, each on its own, and only ever in a Dice Market', () => {
    expect(DICE_RULES).toMatchObject({ hiddenRacks: true, fruitPricing: true, ceiling: 'out' });
    expect([rackHidden(config(3, 1)), fruitPricingOn(config(3, 1))]).toEqual([true, true]);
    for (const [name, o] of Object.entries(SETUPS)) {
      const c = config(3, 1, { diceRules: o });
      expect([name, rackHidden(c), fruitPricingOn(c)]).toEqual([name, o.hiddenRacks, o.fruitPricing]);
    }
    expect(diceRules(config(3, 1, { diceRules: { ceiling: 'cap' } })).ceiling).toBe('cap');
    const std = config(3, 1, { dice: undefined });
    expect([rackHidden(std), fruitPricingOn(std)]).toEqual([false, false]);
    expect(publicView(newGame(std), 0).rackCount).toBeUndefined();
  });
});

describe('PLAN-145, one price per fruit: the Price step', () => {
  it('the worked example: apples $4 and mangoes $7 make two apples and a mango $15, and three apples $12', () => {
    let s = table(['Esther', 'Aiman'], [{ apple: [6, 6, 5, 5, 4], mango: [3] }, {}]);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 6], [101, 'mango', 3], [102, 'apple', 5], [102, 'apple', 5], [102, 'apple', 4]] });
    expect(s.phase).toBe('bid');
    expect(priceFruits(s, 0)).toEqual(['apple', 'mango']);
    const unit = { apple: 4, mango: 7 };
    expect(offerAt(s, 0, 101, unit)).toMatchObject({ ask: 15, out: [], complete: true, premium: 0 });
    expect(offerAt(s, 0, 102, unit)).toMatchObject({ ask: 12, out: [], complete: true });
    s = price(s, { 0: unit });
    expect(s.phase).toBe('reveal');
    expect([card(s, 101).paid, card(s, 102).paid]).toEqual([15, 12]);
    expect(card(s, 101).offers[0]).toMatchObject({ player: 0, count: 3, ask: 15, won: true, why: 'alone', unit: { apple: 4, mango: 7 } });
    expect(card(s, 102).offers[0].unit).toEqual({ apple: 4 });
    expect(s.players[0].cash).toBe(DICE_RULES.startCash + 27);
    expect(vpOf(s, 0)).toBe(card(s, 101).vp + card(s, 102).vp);
    expect(rackOf(s, 0)).toEqual({});
    // the day's record carries the unit price on each line, and it is the stall's best sale
    expect(s.results!.lines.map((l) => [l.name, l.fruit, l.offers[0].price, l.offers[0].ask, l.offers[0].sold])).toEqual([
      ['Esther', 'apple', 4, 15, 2], ['Esther', 'mango', 7, 15, 1], ['Aiman', 'apple', 4, 12, 3],
    ]);
    expect(s.players[0].stats.bestSale).toBe(7);
  });
  it('a stall prices every fruit kind it placed, and only those; a stall with no offer is not asked', () => {
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 6], mango: [3] }, { apple: [5] }, { watermelon: [3] }]);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'mango', 3]], 1: [[102, 'apple', 5]] });
    expect(s.phase).toBe('bid');
    expect(s.asks).toEqual([null, null, []]);
    expect(s.fruitAsks).toEqual([null, null, {}]);
    expect([priceFruits(s, 0), priceFruits(s, 1), priceFruits(s, 2)]).toEqual([['apple', 'mango'], ['apple'], []]);
    expect(canSubmitPrices(s, 2, {})).toBe('Your prices are in');
    expect(activePlayer(s)).toBe(0);
    s = submitPrices(s, 1, { apple: 3 });
    // the per-customer totals are worked out from the unit prices, so "who has decided" reads as it always has
    expect(s.asks).toEqual([null, [{ customer: 102, price: 3 }], []]);
    expect(s.fruitAsks).toEqual([null, { apple: 3 }, {}]);
    expect(fruitAskOf(s, 1, 'apple')).toBe(3);
    expect(s.phase).toBe('bid');
    s = applyAction(s, 0, { kind: 'prices', prices: { apple: 5, mango: 7 } });
    expect(s.phase).toBe('reveal');
  });
  it('a unit price is a whole dollar from $1 to the highest price among the customers offered that fruit, and cannot be changed once in', () => {
    // Daniel pays $5 an apple, Aiman $4: the range for apples is $1 to $5
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 6, 5], mango: [3] }, { apple: [5] }]);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'mango', 3], [102, 'apple', 6], [102, 'apple', 5]], 1: [[102, 'apple', 5]] });
    expect([fruitPriceMax(s, 0, 'apple'), fruitPriceMax(s, 0, 'mango'), fruitPriceMax(s, 0, 'watermelon')]).toEqual([5, 7, 0]);
    expect(fruitPriceMax(s, 1, 'apple')).toBe(4);
    expect(validateFruitPrices(s, 0, { apple: 5, mango: 7 })).toBeNull();
    expect(validateFruitPrices(s, 0, { apple: 1, mango: 1 })).toBeNull();
    expect(validateFruitPrices(s, 0, { apple: 6, mango: 7 })).toMatch(/more than \$5/);
    expect(validateFruitPrices(s, 1, { apple: 5 })).toMatch(/more than \$4/);
    expect(validateFruitPrices(s, 0, { apple: 0, mango: 7 })).toMatch(/start at \$1/);
    expect(validateFruitPrices(s, 0, { apple: 4.5, mango: 7 })).toMatch(/Whole dollars/);
    expect(validateFruitPrices(s, 0, { apple: 4 })).toMatch(/Set a price for your mangoes/);
    expect(validateFruitPrices(s, 0, { apple: 4, mango: 7, watermelon: 3 })).toMatch(/offered no watermelons/);
    expect(validateFruitPrices(s, 0, { apple: 4, mango: 7, durian: 3 } as FruitPrices)).toMatch(/Unknown fruit/);
    expect(() => submitPrices(s, 0, { apple: 6, mango: 7 })).toThrow(/more than/);
    const sent = submitPrices(s, 0, { apple: 5, mango: 7 });
    expect(() => submitPrices(sent, 0, { apple: 4, mango: 7 })).toThrow(/Your prices are in/);
    // an event moves a card's price and the range with it; a guest's fixed price counts too
    const fest = offer(table(['Aiman'], [{ apple: [6, 5] }, {}], {}, (x) => { x.event = event('bakeOff'); }), { 0: [[101, 'apple', 6]] });
    expect(fruitPriceMax(fest, 0, 'apple')).toBe(5);
    const bake = table(['Aiman'], [{ apple: [6, 5] }, {}], {}, (x) => { x.event = event('bakeOff'); });
    const guest = servingCustomers(bake).find((c) => c.guest)!;
    const both = offer(bake, { 0: [[101, 'apple', 6], [guest.id, 'apple', 5]] });
    expect(cardPrice(both, guest, 'apple')).toBe(DICE_BEFORE_151.guestPay.apple);
    expect(fruitPriceMax(both, 0, 'apple')).toBe(DICE_BEFORE_151.guestPay.apple);
  });
  it('the one-price-per-customer action is refused; with the switch off the unit prices are refused instead', () => {
    const put: Record<number, Put[]> = { 0: [[101, 'apple', 6]] };
    const on = offer(table(['Aiman'], [{ apple: [6] }, {}]), put);
    expect(canSubmitAsks(on, 0, [{ customer: 101, price: 4 }])).toMatch(/price for each fruit/);
    expect(() => submitAsks(on, 0, [{ customer: 101, price: 4 }])).toThrow(/price for each fruit/);
    expect(() => applyAction(on, 0, { kind: 'asks', asks: [{ customer: 101, price: 4 }] })).toThrow(/price for each fruit/);
    expect(() => submitPrices(on, 0, [{ fruit: 'apple', price: 4 }])).toThrow(/price for each fruit/);
    const off = offer(table(['Aiman'], [{ apple: [6] }, {}], { diceRules: SETUPS.B }), put);
    expect(off.fruitAsks).toBeUndefined();
    expect(canSubmitPrices(off, 0, { apple: 4 })).toMatch(/asking price for each customer/);
    expect(() => applyAction(off, 0, { kind: 'prices', prices: { apple: 4 } })).toThrow(/asking price for each customer/);
    expect(submitAsks(off, 0, [{ customer: 101, price: 4 }]).results!.rush![0]).toMatchObject({ winner: 0, paid: 4 });
    // outside the Price step, and outside a Dice Market
    expect(canSubmitPrices(table(['Aiman'], [{ apple: [6] }, {}]), 0, { apple: 4 })).toBe('Not now');
    expect(canSubmitPrices(newGame(config(2, 1, { dice: undefined })), 0, { apple: 4 })).toBe('Not now');
  });
  it('a state with a price missing still settles: the fruit counts at its top price', () => {
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 6] }, { apple: [5] }]);
    s = offer(s, { 0: [[101, 'apple', 6], [102, 'apple', 6]], 1: [[102, 'apple', 5]] });
    const broken = structuredClone(s);
    broken.asks![0] = [];
    broken.fruitAsks![0] = {};
    const done = submitPrices(broken, 1, { apple: 1 });
    expect(done.phase).toBe('reveal');
    // the top price is Daniel's $5: eligible for Daniel, too dear for Aiman
    expect(card(done, 101)).toMatchObject({ winner: 0, paid: 5 });
    expect(card(done, 102)).toMatchObject({ winner: 1, paid: 1 });
    expect(card(done, 102).offers[1]).toMatchObject({ player: 0, count: 0, unit: { apple: 5 } });
  });
});

describe('PLAN-145, one price per fruit: a card pays at most its own price (the "not eligible" rule)', () => {
  /** Stall 0 offers Daniel two apples and a mango, and Aiman three apples; apples at $5 are too dear for Aiman ($4). */
  const dear = (over: Partial<GameConfig> = {}, tweak?: (s: GameState) => void) => {
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 6, 5, 5, 4], mango: [3] }, {}], over, tweak);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 6], [101, 'mango', 3], [102, 'apple', 5], [102, 'apple', 5], [102, 'apple', 4]] });
    return s;
  };
  it('dice priced above a card\'s price are not offered to it: not sold, back on the rack; an offer with nothing eligible is no offer', () => {
    const bid = dear();
    expect(offerAt(bid, 0, 102, { apple: 5, mango: 7 })).toEqual({ dice: [], out: [{ fruit: 'apple', pos: 4 }, { fruit: 'apple', pos: 4 }, { fruit: 'apple', pos: 3 }], ask: 0, premium: 0, complete: false });
    const s = price(bid, { 0: { apple: 5, mango: 7 } });
    expect(s.asks).toEqual([[{ customer: 101, price: 17 }, { customer: 102, price: 0 }], []]);
    expect(card(s, 101)).toMatchObject({ winner: 0, paid: 17, complete: true });
    // Aiman: the offer is listed, with its dice as too dear, and nobody wins
    const aiman = card(s, 102);
    expect(aiman).toMatchObject({ winner: null, reason: null, paid: 0, complete: false, vpAwarded: 0 });
    expect(aiman.offers).toHaveLength(1);
    expect(aiman.offers[0]).toMatchObject({ player: 0, dice: [], count: 0, ask: 0, total: 0, won: false, unit: { apple: 5 } });
    expect(aiman.offers[0].out).toHaveLength(3);
    expect(s.results!.leftAngry).toEqual(['Aiman']);
    expect(s.results!.lines.filter((l) => l.name === 'Aiman').map((l) => l.offers)).toEqual([[]]);
    expect(rackOf(s, 0)).toEqual({ apple: [4, 5, 5] });
    expect(s.players[0].cash).toBe(DICE_RULES.startCash + 17);
    expect(s.players[0].stats.sold).toBe(3);
    expect(vpOf(s, 0)).toBe(card(s, 101).vp);
  });
  it('an offer with nothing eligible never wins, whatever else is on the card', () => {
    // stall 1 has one cheap apple on Aiman; stall 0 has three, all too dear
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 5, 5, 4] }, { apple: [3] }]);
    s = offer(s, { 0: [[101, 'apple', 6], [102, 'apple', 5], [102, 'apple', 5], [102, 'apple', 4]], 1: [[102, 'apple', 3]] });
    s = price(s, { 0: { apple: 5 }, 1: { apple: 4 } });
    const aiman = card(s, 102);
    expect(aiman).toMatchObject({ winner: 1, paid: 4, complete: false });
    expect(aiman.offers.map((o) => [o.player, o.count, o.won, o.why])).toEqual([[1, 1, true, 'quantity'], [0, 0, false, 'quantity']]);
    expect(rackOf(s, 0)).toEqual({ apple: [4, 5, 5] });
  });
  it('too-dear dice can turn a whole card into a part order: cash for what was eligible, no card, no stars', () => {
    // mangoes on Ravi ($8, Fresh only) and on Daniel ($7): at $8 the mango is too dear for Daniel
    let s = table(['Daniel', 'Ravi'], [{ apple: [6, 6], mango: [3, 3] }, {}]);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 6], [101, 'mango', 3], [102, 'mango', 3]] });
    expect(offerAt(s, 0, 101, { apple: 5, mango: 7 }).complete).toBe(true);
    expect(offerAt(s, 0, 101, { apple: 5, mango: 8 })).toMatchObject({ ask: 10, complete: false, out: [{ fruit: 'mango', pos: 2 }] });
    s = price(s, { 0: { apple: 5, mango: 8 } });
    expect(card(s, 101)).toMatchObject({ winner: 0, paid: 10, complete: false, vpAwarded: 0 });
    expect(card(s, 101).offers[0]).toMatchObject({ count: 2, out: [{ fruit: 'mango', pos: 2 }] });
    expect(card(s, 102)).toMatchObject({ winner: 0, paid: 8, complete: false });
    expect(s.players[0].cards ?? []).toEqual([]);
    expect(rackOf(s, 0)).toEqual({ mango: [3] });
    expect(s.results!.lines.find((l) => l.name === 'Daniel' && l.fruit === 'mango')!.offers).toEqual([]);
    expect(s.results!.leftAngry).toEqual(['Daniel', 'Ravi']);
  });
  it('too-dear dice do not count toward quantity: the stall can lose to fewer placed dice at a higher total', () => {
    const duel = (mango: number) => {
      let s = table(['Daniel', 'Ravi'], [{ apple: [6, 6], mango: [3, 3] }, { apple: [3, 3], mango: [3] }]);
      s = offer(s, {
        0: [[101, 'apple', 6], [101, 'apple', 6], [101, 'mango', 3], [102, 'mango', 3]],
        1: [[101, 'apple', 3], [101, 'apple', 3], [101, 'mango', 3]],
      });
      return price(s, { 0: { apple: 1, mango }, 1: { apple: 5, mango: 7 } });
    };
    // all three eligible: level on dice, stall 0 is cheaper
    expect(card(duel(7))).toMatchObject({ winner: 0, reason: 'price', paid: 9, complete: true });
    // the mango at $8 is out for Daniel: two dice against three
    const lost = duel(8);
    expect(card(lost)).toMatchObject({ winner: 1, reason: 'quantity', paid: 17, complete: true });
    expect(card(lost).offers.map((o) => [o.player, o.count, o.ask, o.total])).toEqual([[1, 3, 17, 9], [0, 2, 2, 12]]);
    expect(vpOf(lost, 1)).toBe(card(lost).vp);
    // the loser keeps every die it had on Daniel
    expect(rackOf(lost, 0)).toEqual({ apple: [6, 6], mango: [3] });
  });
  it('Pasar Malam: a die that was too dear was offered and did not sell, so the hawker may buy it', () => {
    const s = price(dear({}, (x) => { x.event = event('pasarMalam'); }), { 0: { apple: 5, mango: 7 } });
    expect(s.results!.hawker).toEqual([{ player: 0, fruit: 'apple', price: diceRules(s.config).hawker, pos: 3 }]);
    expect(rackOf(s, 0)).toEqual({ apple: [5, 5] });
  });
  it('the "cap" rule (simulations only): every die is eligible and is paid the lower of the unit price and the card\'s price', () => {
    const bid = dear({ diceRules: { ceiling: 'cap' } });
    expect(offerAt(bid, 0, 102, { apple: 5, mango: 7 })).toMatchObject({ ask: 12, out: [], complete: true });
    const s = price(bid, { 0: { apple: 5, mango: 7 } });
    expect(card(s, 101)).toMatchObject({ winner: 0, paid: 17, complete: true });
    expect(card(s, 102)).toMatchObject({ winner: 0, paid: 12, complete: true });
    expect(card(s, 102).offers[0]).toMatchObject({ count: 3, ask: 12, unit: { apple: 5 } });
    expect(card(s, 102).offers[0].out).toBeUndefined();
    expect(s.results!.lines.map((l) => [l.name, l.fruit, l.offers[0].price])).toEqual([['Daniel', 'apple', 5], ['Daniel', 'mango', 7], ['Aiman', 'apple', 4]]);
    expect(s.players[0].cash).toBe(DICE_RULES.startCash + 29);
    expect(rackOf(s, 0)).toEqual({});
  });
});

describe('PLAN-145, one price per fruit: who a customer buys from, and what a sale gives', () => {
  /** Two stalls on Aisyah (3 watermelons at $5): their dice, their unit prices, the buying order. */
  const duel = (dice: [number[], number[]], prices: [number, number], order = [0, 1], tweak?: (s: GameState) => void) => {
    let s = table(['Aisyah'], [{ watermelon: dice[0] }, { watermelon: dice[1] }], {}, (x) => { x.order = order; tweak?.(x); });
    s = offer(s, { 0: dice[0].map((n): Put => [101, 'watermelon', n]), 1: dice[1].map((n): Put => [101, 'watermelon', n]) });
    return card(price(s, { 0: { watermelon: prices[0] }, 1: { watermelon: prices[1] } }));
  };
  it('1: the most dice wins, whatever the prices', () => {
    const r = duel([[3, 3], [3]], [5, 1]);
    expect(r).toMatchObject({ winner: 0, reason: 'quantity', paid: 10 });
    expect(r.offers.map((o) => [o.player, o.count, o.ask, o.won, o.why])).toEqual([[0, 2, 10, true, 'quantity'], [1, 1, 1, false, 'quantity']]);
  });
  it('2: equal dice, the lowest total wins, whatever the freshness or the order', () => {
    expect(duel([[3, 3], [2, 2]], [5, 4])).toMatchObject({ winner: 1, reason: 'price', paid: 8 });
  });
  it('3: equal dice and total, the highest combined freshness wins, ahead of the Haggler and the order', () => {
    const r = duel([[2, 2], [3, 2]], [4, 4], [0, 1], (x) => { x.players[0].trait = 'haggler'; });
    expect(r.offers.map((o) => o.total)).toEqual([5, 4]);
    expect(r).toMatchObject({ winner: 1, reason: 'freshness' });
  });
  it('4: all equal, the Haggler wins, ahead of the buying order', () => {
    expect(duel([[3, 3], [3, 3]], [4, 4], [0, 1], (x) => { x.players[1].trait = 'haggler'; })).toMatchObject({ winner: 1, reason: 'haggler' });
  });
  it('5: all equal and no Haggler, the stall earlier in today\'s buying order wins', () => {
    expect(duel([[3, 3], [3, 3]], [4, 4], [0, 1])).toMatchObject({ winner: 0, reason: 'order' });
    expect(duel([[3, 3], [3, 3]], [4, 4], [1, 0])).toMatchObject({ winner: 1, reason: 'order' });
  });
  it('the total is the sum over fruit kinds: a cheaper fruit can carry a dearer one', () => {
    // Daniel: stall 0 asks $5 + $5 + $3 = $13, stall 1 asks $2 + $2 + $7 = $11
    let s = table(['Daniel'], [{ apple: [6, 6], mango: [3] }, { apple: [3, 3], mango: [2] }]);
    const three = (a: number, m: number): Put[] => [[101, 'apple', a], [101, 'apple', a], [101, 'mango', m]];
    s = price(offer(s, { 0: three(6, 3), 1: three(3, 2) }), { 0: { apple: 5, mango: 3 }, 1: { apple: 2, mango: 7 } });
    expect(card(s)).toMatchObject({ winner: 1, reason: 'price', paid: 11, complete: true });
    expect(card(s).offers.map((o) => o.ask)).toEqual([11, 13]);
    // the loser keeps its dice
    expect(rackOf(s, 0)).toEqual({ apple: [6, 6], mango: [3] });
    expect(rackOf(s, 1)).toEqual({});
  });
  it('Premium Display paid for every Fresh die (the rule before PLAN-149, `premiumFirst` off): $1 on top for each Fresh die sold, never from a guest, and not counted in the comparison', () => {
    // watermelon dice 3 is Fresh, 2 is Okay (PLAN-171: a watermelon die shows 1 to 3)
    const make = (premium: boolean) => {
      const s = table(['Aisyah'], [{ watermelon: [3, 3, 2, 3] }, { watermelon: [3, 3, 3] }], { diceRules: { premiumFirst: false } }, (x) => { x.event = event('kenduri'); if (premium) x.players[0].upgrades = ['premium']; });
      const guest = servingCustomers(s).find((c) => c.guest)!;
      return { s: offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 2], [guest.id, 'watermelon', 3]], 1: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 3]] }), guest };
    };
    const shown = make(true);
    // it raises no ceiling: the range is the cards' own prices
    expect(fruitPriceMax(shown.s, 0, 'watermelon')).toBe(DICE_BEFORE_151.guestPay.watermelon);
    expect(validateFruitPrices(shown.s, 0, { watermelon: DICE_BEFORE_151.guestPay.watermelon + 1 })).toMatch(/more than/);
    expect(offerAt(shown.s, 0, 101, { watermelon: 4 })).toMatchObject({ ask: 12, premium: 2, complete: true });
    expect(offerAt(shown.s, 0, shown.guest.id, { watermelon: 4 })).toMatchObject({ ask: 4, premium: 0 });
    expect(offerAt(make(false).s, 0, 101, { watermelon: 4 }).premium).toBe(0);
    // stall 0 wins Aisyah on price ($12 against $15): paid $12 and $2 on top; the guest pays no bonus
    const won = price(shown.s, { 0: { watermelon: 4 }, 1: { watermelon: 5 } });
    expect(card(won)).toMatchObject({ winner: 0, reason: 'price', paid: 12, premium: 2, juice: 0 });
    expect(card(won, shown.guest.id)).toMatchObject({ winner: 0, paid: 4 });
    expect(card(won, shown.guest.id).premium).toBeUndefined();
    expect(won.players[0].cash).toBe(DICE_RULES.startCash + 12 + 2 + 4);
    expect(won.results!.income[0]).toBe(18);
    // level totals: the bonus does not make the offer dearer (the fresher dice decide, not the bonus)
    const level = price(shown.s, { 0: { watermelon: 5 }, 1: { watermelon: 5 } });
    expect(card(level).offers.map((o) => [o.player, o.ask])).toEqual([[1, 15], [0, 15]]);
    expect(card(level)).toMatchObject({ winner: 1, reason: 'freshness' });
    expect(card(level).premium).toBeUndefined();
    // without the upgrade nothing is added
    const plain = price(make(false).s, { 0: { watermelon: 4 }, 1: { watermelon: 5 } });
    expect(card(plain).premium).toBeUndefined();
    expect(plain.players[0].cash).toBe(DICE_RULES.startCash + 12 + 4);
    // a die that is too dear earns no bonus
    const dear = price(shown.s, { 0: { watermelon: 6 }, 1: { watermelon: 5 } });
    expect(card(dear)).toMatchObject({ winner: 1 });
    expect(card(dear, shown.guest.id)).toMatchObject({ winner: 0, paid: 6 });
    expect(dear.players[0].cash).toBe(DICE_RULES.startCash + 6);
  });
  it('Juice Bar and Tip Jar pay as before, on top of the total', () => {
    // apple dice 2 and 1 are Okay and Soft
    let s = table(['Farid'], [{ apple: [6, 2, 1] }, {}], {}, (x) => { x.players[0].upgrades = ['juicebar']; x.players[0].trait = 'favourite'; });
    s = price(offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 2], [101, 'apple', 1]] }), { 0: { apple: 3 } });
    expect(card(s)).toMatchObject({ winner: 0, paid: 9, juice: 2 * DICE_RULES.juiceTip, complete: true });
    expect(s.results!.tipJar).toEqual([{ player: 0, customer: 'Farid', tip: DICE_RULES.tipJar }]);
    expect(s.players[0].cash).toBe(DICE_RULES.startCash + 9 + 2 + DICE_RULES.tipJar);
  });
});

describe('PLAN-145: what a stall may see', () => {
  it('a rival\'s unit prices are in no view until every price is in, then all are shown together', () => {
    let s = table(['Daniel', 'Aiman'], [{ apple: [6, 6] }, { apple: [5, 5] }, { apple: [4] }]);
    s = offer(s, { 0: [[101, 'apple', 6], [102, 'apple', 6]], 1: [[101, 'apple', 5], [102, 'apple', 5]], 2: [[102, 'apple', 4]] });
    s = submitPrices(s, 1, { apple: 2 });
    for (const seat of [0, 2]) {
      const v = publicView(s, seat);
      // who has decided is public; what it decided is not
      expect(v.fruitAsks).toEqual([null, {}, null]);
      expect(v.asks).toEqual([null, [], null]);
      expect(fruitAskOf(v, 1, 'apple')).toBeNull();
      expect(JSON.stringify(v)).toBe(JSON.stringify(publicView(submitPrices(structuredClone({ ...s, asks: [null, null, null], fruitAsks: [null, null, null] }), 1, { apple: 4 }), seat)));
    }
    expect(publicView(s, 1).fruitAsks).toEqual([null, { apple: 2 }, null]);
    s = submitPrices(submitPrices(s, 0, { apple: 5 }), 2, { apple: 3 });
    expect(s.phase).toBe('reveal');
    const seen = publicView(s, 2);
    expect(seen.fruitAsks).toEqual([{ apple: 5 }, { apple: 2 }, { apple: 3 }]);
    expect(seen.results!.rush![0].offers.map((o) => [o.player, o.unit])).toEqual([[1, { apple: 2 }], [0, { apple: 5 }]]);
    // the prices go when the reveal is finished
    expect(finishReveal(s).fruitAsks).toBeUndefined();
  });
  it('the computer answers the same whether or not the rivals\' prices are in the state it is given', () => {
    let s = newGame(config(4, 61, { core: false, upgrades: true }));
    let seen = 0;
    for (let i = 0; i < 4000 && s.phase !== 'over'; i++) {
      if (s.phase === 'bid') {
        for (const p of s.players.keys()) {
          const a = diceAction(s, p);
          if (s.asks![p] !== null) { expect(a).toBeNull(); continue; }
          expect(a?.kind).toBe('prices');
          if (a?.kind === 'prices' && a.prices) { expect(canSubmitPrices(s, p, a.prices)).toBeNull(); seen++; }
          const blind = structuredClone(s);
          blind.asks = blind.asks!.map((x, k) => (k === p ? x : x === null ? null : []));
          blind.fruitAsks = blind.fruitAsks!.map((x, k) => (k === p ? x : x === null ? null : {}));
          expect(diceAction(blind, p)).toEqual(a);
        }
      }
      s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
    }
    expect(s.phase).toBe('over');
    expect(seen).toBeGreaterThan(20);
  });

  /** The dice stall `p` has standing on customers, in the shape of a shelf. */
  const placedStock = (s: GameState, p: number) => {
    const out = emptyStock(s.config.unripe);
    for (const x of placedBy(s, p)) out[x.fruit][x.pos]++;
    return out;
  };
  /** The same game with every rival's uncommitted dice swapped for as many green mangoes, and whatever else could
   *  name them (what it bought today, once buying is over; its Shade Cloth fruit) changed too. A view for `seat` that
   *  holds none of it cannot tell the two apart. */
  const scrambled = (s: GameState, seat: number): GameState => {
    const t = structuredClone(s);
    t.players.forEach((pl, i) => {
      if (i === seat) return;
      const placed = placedStock(s, i);
      const free = count(pl.stock) - count(placed);
      pl.stock = placed;
      pl.stock.mango[pl.stock.mango.length - 1] += free;
      if (s.phase !== 'buy') pl.boughtFruit = { grape: pl.stock.grape.map(() => 1) };
      if (pl.shade !== undefined) pl.shade = pl.shade === 'apple' ? 'mango' : 'apple';
    });
    return t;
  };
  /** Every place in a view that holds counts of fruit by shelf position (a shelf, a crate, a list of purchases), as a
   *  path, with the dice it holds. */
  const shelves = (x: unknown, path = ''): [string, number][] => {
    if (!x || typeof x !== 'object') return [];
    if (Array.isArray(x)) return x.flatMap((y, i) => shelves(y, `${path}/${i}`));
    const o = x as Record<string, unknown>;
    const rows = FRUITS.map((f) => o[f]).filter((v): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number'));
    const here: [string, number][] = rows.length ? [[path, rows.reduce((a, r) => a + r.reduce((b, n) => b + n, 0), 0)]] : [];
    return [...here, ...Object.entries(o).flatMap(([k, v]) => shelves(v, `${path}/${k}`))];
  };

  for (const [n, seed, full] of [[3, 7, false], [4, 99, true], [6, 31, true]] as const) {
    it(`${n} stalls, seed ${seed}: through a whole game no view shows a rival's uncommitted die, in any step`, () => {
      const steps = play(config(n, seed, full ? { core: false, upgrades: true } : {}));
      expect(steps[steps.length - 1].phase).toBe('over');
      const phases = new Set<string>();
      let hidden = 0, shown = 0;
      for (const s of steps) {
        phases.add(s.phase);
        const offering = s.phase === 'stall' || s.phase === 'bid';
        for (const seat of s.players.keys()) {
          const v = publicView(s, seat);
          // how many dice each stall holds is public, and right
          expect(v.rackCount).toEqual(s.players.map((pl) => count(pl.stock)));
          // the seat's own rack is whole, and its legal moves are the same on the view
          expect(v.players[seat].stock).toEqual(s.players[seat].stock);
          expect(freeDice(v, seat)).toEqual(freeDice(s, seat));
          s.players.forEach((pl, i) => {
            if (i === seat) return;
            // a rival's shelf: the dice standing on customers during the Offer and Price steps, otherwise nothing
            const placed = placedStock(s, i);
            expect(v.players[i].stock).toEqual(offering ? placed : emptyStock(s.config.unripe));
            hidden += count(pl.stock) - count(v.players[i].stock);
            shown += count(v.players[i].stock);
            expect(v.players[i].shade ?? null).toBeNull();
          });
          // nothing else in the view is shaped like a shelf, except the market, the seat's own, and (while stalls buy,
          // in the open) what a rival took today
          for (const [path, dice] of shelves(v)) {
            if (!dice || path === '/market' || path.startsWith(`/players/${seat}/`)) continue;
            const rival = /^\/players\/(\d+)\/(stock|boughtFruit)$/.exec(path);
            expect(rival, `${path} on day ${s.day}, ${s.phase}`).not.toBeNull();
            if (rival![2] === 'boughtFruit') expect(s.phase, path).toBe('buy');
          }
          // and the view is the same whatever the rivals' uncommitted dice are
          expect(JSON.stringify(v)).toBe(JSON.stringify(publicView(scrambled(s, seat), seat)));
          // a stall that remembers today's buying knows those dice too, and nothing older
          const today = publicView(s, seat, 'today');
          s.players.forEach((pl, i) => {
            if (i === seat) return;
            const bought = boughtStock(pl), placed = placedStock(s, i);
            for (const f of FRUITS) expect(today.players[i].stock[f]).toEqual(pl.stock[f].map((_, pos) => Math.max(bought[f][pos], offering ? placed[f][pos] : 0)));
          });
          expect(today.rackCount).toEqual(v.rackCount);
          expect(publicView(s, seat, true)).toEqual(today);
        }
      }
      // (a game without upgrades or favour cards has nothing to decide in the evening: night falls at once)
      expect([...phases].sort()).toEqual(expect.arrayContaining(['bid', 'buy', 'morning', 'reveal', 'stall', ...(full ? ['evening'] : [])]));
      expect(hidden).toBeGreaterThan(100);
      expect(shown).toBeGreaterThan(20);
    });
  }
  it('a die becomes public when it is placed; after the rush the dice that did not sell are hidden again', () => {
    let s = table(['Aisyah'], [{ watermelon: [3, 3], mango: [5] }, { watermelon: [3, 3, 2], apple: [6] }, {}]);
    const blank = emptyStock(true);
    expect(publicView(s, 2).players.slice(0, 2).map((pl) => pl.stock)).toEqual([blank, blank]);
    expect(publicView(s, 2).rackCount).toEqual([3, 4, 0]);
    s = placeDie(s, 0, 101, 'watermelon', 2);
    const one = publicView(s, 2);
    expect(one.players[0].stock.watermelon).toEqual([0, 0, 1]);
    expect(count(one.players[0].stock)).toBe(1);
    expect(count(one.players[1].stock)).toBe(0);
    expect(one.rackCount).toEqual([3, 4, 0]);
    expect(one.placements).toEqual(s.placements);
    // a stall always sees its own rack whole
    expect(publicView(s, 0).players[0].stock).toEqual(s.players[0].stock);
    s = offer(s, { 0: [[101, 'watermelon', 3]], 1: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 2]] });
    expect(s.phase).toBe('bid');
    const priced = publicView(s, 2);
    expect(priced.players[0].stock.watermelon).toEqual([0, 0, 2]);
    expect(priced.players[1].stock.watermelon).toEqual([0, 1, 2]);
    expect(count(priced.players[0].stock) + count(priced.players[1].stock)).toBe(5);
    // stall 1 wins with three dice; stall 0's two watermelons go back to its rack, hidden
    s = price(s, { 0: { watermelon: 1 }, 1: { watermelon: 5 } });
    expect(card(s)).toMatchObject({ winner: 1, complete: true });
    expect(rackOf(s, 0)).toEqual({ watermelon: [3, 3], mango: [5] });
    const after = publicView(s, 2);
    expect(after.players.slice(0, 2).map((pl) => pl.stock)).toEqual([blank, blank]);
    expect(after.rackCount).toEqual([3, 1, 0]);
    // what was offered and what sold is in the day's results, as it happened in the open
    expect(after.results!.rush![0].offers.map((o) => [o.player, o.count])).toEqual([[1, 3], [0, 2]]);
  });
  it('a rival\'s Shade Cloth fruit names a fruit on its rack, so it is not in the view either', () => {
    const s = table(['Aisyah'], [{ mango: [3] }, {}]);
    s.players[0].trait = 'keeper';
    s.players[0].shade = 'mango';
    expect(publicView(s, 1).players[0].shade).toBeNull();
    expect(publicView(s, 0).players[0].shade).toBe('mango');
    const open = structuredClone(s);
    open.config.diceRules = SETUPS.C;
    expect(publicView(open, 1).players[0].shade).toBe('mango');
  });
  it('with open racks (the switch off) every rack is in every view and no count is added', () => {
    const s = table(['Aisyah'], [{ watermelon: [3, 3], mango: [5] }, { apple: [6] }], { diceRules: SETUPS.C });
    const v = publicView(s, 1);
    expect(v.players[0].stock).toEqual(s.players[0].stock);
    expect(v.rackCount).toBeUndefined();
  });
});

describe('PLAN-145: whole games played by the computers under the new rules', () => {
  for (const [name, n, seed, over] of [['D', 2, 5, {}], ['D', 4, 99, { core: false, upgrades: true }], ['D', 6, 31, { core: false, upgrades: true }], ['C', 3, 7, {}], ['B', 4, 12, {}], ['D cap', 4, 17, { core: false, upgrades: true }]] as const) {
    it(`set-up ${name}, ${n} stalls, seed ${seed}: the game ends, and every sale follows the rule`, () => {
      const rules: DiceOverrides = name === 'D cap' ? { ...SETUPS.D, ceiling: 'cap' } : SETUPS[name];
      const steps = play(config(n, seed, { ...over, diceRules: rules }));
      const end = steps[steps.length - 1];
      expect(end.phase).toBe('over');
      expect(end.history).toHaveLength(7);
      const byFruit = rules.fruitPricing === true;
      for (const s of steps) {
        if (s.phase !== 'reveal') continue;
        const res = s.results!;
        const income = s.players.map(() => 0);
        for (const r of res.rush!) {
          expect(r.offers.filter((o) => o.won)).toHaveLength(r.winner === null ? 0 : 1);
          for (const o of r.offers) {
            expect(o.count).toBe(o.dice.length);
            if (o.count === 0) { expect(o.won).toBe(false); expect(o.ask).toBe(0); expect(o.out!.length).toBeGreaterThan(0); }
            if (!byFruit) { expect(o.unit).toBeUndefined(); expect(o.out).toBeUndefined(); continue; }
            // the total is the sum of the unit prices of the eligible dice (under 'cap', never above the card's price)
            const top = (f: FruitId) => cardPrice(s, servingCustomers(s).find((c) => c.id === r.customerId)!, f);
            expect(o.ask).toBe(o.dice.reduce((a, d) => a + Math.min(o.unit![d.fruit]!, rules.ceiling === 'cap' ? top(d.fruit) : Infinity), 0));
            for (const d of o.dice) if (rules.ceiling !== 'cap') expect(o.unit![d.fruit]!).toBeLessThanOrEqual(top(d.fruit));
            for (const d of o.out ?? []) expect(o.unit![d.fruit]!).toBeGreaterThan(top(d.fruit));
          }
          if (r.winner !== null) income[r.winner] += r.paid + r.juice + (r.premium ?? 0);
          if (!byFruit) expect(r.premium).toBeUndefined();
          if (!r.complete) expect(r.vpAwarded).toBe(0);
        }
        for (const t of [...(res.earful ?? []), ...(res.tipJar ?? [])]) income[t.player] += t.tip;
        for (const h of res.hawker ?? []) income[h.player] += h.price;
        expect(res.income).toEqual(income);
        if (byFruit) expect(s.fruitAsks!.every((a) => a !== null)).toBe(true);
        else expect(s.fruitAsks).toBeUndefined();
      }
      // stars: what the rush awarded is what the stalls hold
      const rush = end.history!.flatMap((h) => h.rush ?? []);
      end.players.forEach((_, p) => expect(vpOf(end, p)).toBe(rush.filter((r) => r.winner === p && r.complete).reduce((a, r) => a + r.vpAwarded, 0)));
      expect(rush.some((r) => r.complete)).toBe(true);
      // dice: never negative, and never made or lost outside a sale or the night
      let prev: GameState | null = null;
      for (const s of steps) {
        s.players.forEach((pl, p) => { for (const f of FRUITS) { expect(pl.stock[f].every((x) => x >= 0)).toBe(true); expect(freeDice(s, p)[f].every((x) => x >= 0)).toBe(true); } });
        if (s.phase === 'bid') for (const p of s.players.keys()) expect(s.asks![p] === null || s.asks![p]!.length === offerCustomers(s, p).length).toBe(true);
        if (prev && prev.day === s.day) {
          const dice = (x: GameState) => FRUITS.reduce((a, f) => a + x.market[f].reduce((b, y) => b + y, 0), 0) + x.players.reduce((a, pl) => a + count(pl.stock), 0);
          const sold = (x: GameState) => x.players.reduce((a, pl) => a + pl.stats.sold, 0);
          expect(dice(s) - dice(prev)).toBe(sold(prev) - sold(s));
        }
        prev = s;
      }
      expect(play(config(n, seed, { ...over, diceRules: rules })).pop()).toEqual(end);
    });
  }
  it('the "not eligible" rule does turn dice away in play (a computer that prices every fruit at its top price)', () => {
    // Counted over five games (seeds 23 to 27): since PLAN-149 changed the game's own rules (starting cash, events) the
    // one game this test used to play (seed 23) happens to turn no die away; the next four do.
    let out = 0;
    for (const seed of [23, 24, 25, 26, 27]) {
      let s = newGame(config(4, seed));
      for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
        if (s.phase === 'morning') s = beginBuying(s);
        else if (s.phase === 'reveal') { out += s.results!.rush!.reduce((a, r) => a + r.offers.reduce((b, o) => b + (o.out?.length ?? 0), 0), 0); s = finishReveal(s); }
        else if (s.phase === 'bid') { const p = activePlayer(s); s = submitPrices(s, p, Object.fromEntries(priceFruits(s, p).map((f) => [f, fruitPriceMax(s, p, f)]))); }
        else s = aiStep(s)!;
      }
      expect(s.phase).toBe('over');
      expect(rowCustomers(s)).toEqual([]);
    }
    expect(out).toBeGreaterThan(0);
  });
});

describe('PLAN-145, set-up A (both switches off): the mode plays exactly as it did before', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  // The values were taken from the code before PLAN-145 (commit d29a287), with the same seeds and seats: each stall's
  // cash and stars at the end, and a fingerprint of the whole final state (every field but the set-up and the mode's
  // version number), history and results included.
  // rules 21 (PLAN-171): re-recorded. The grape replaced the blueberry and the grape and watermelon lives and lorries
  // swapped, so the games of commit d29a287 can no longer be replayed; these are the same set-ups under the new fruit.
  const BEFORE: [number, number, boolean, number[], number[], string][] = [
    [4, 99, true, [19, 49, 11, 58], [12, 11, 8, 13], '884d5e04fb94d38d'],
    [3, 7, false, [30, 15, 18], [12, 14, 5], '56d9e692eefa6f02'],
    [2, 5, true, [56, 76], [14, 7], '41390690590bfb4e'],
    [6, 31, true, [14, 23, 7, 16, 36, 26], [9, 14, 3, 18, 11, 6], 'bd8e44eaed4bb044'],
    [5, 12, false, [25, 13, 26, 56, 62], [10, 12, 9, 12, 15], 'cf79c0e981a4fc2d'],
  ];
  for (const [n, seed, full, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}: the same game to the last field`, () => {
      const end = play(config(n, seed, { ...(full ? { core: false, upgrades: true } : {}), diceRules: SETUPS.A })).pop()!;
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion, ...rest } = end;
      expect(diceVersion).toBe(DICE_VERSION);
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
      expect(JSON.stringify(rest)).not.toMatch(/fruitAsks|rackCount|"unit"|"out":\[|"premium":\d/);
    });
  }
});

describe('PLAN-145: a Dice Market game saved in progress under the rules before it', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const mem = new Map<string, string>();
  const store = () => {
    mem.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
    consumeSaveNotice();
  };
  const person = (c: GameConfig): GameConfig => ({ ...c, players: c.players.map((p, i) => (i === 0 ? { ...p, kind: 'human' as const } : p)) });
  // PLAN-154: a Dice Market game has its own slot.
  const save = (g: GameState) => mem.set(slotKey(g.config.dice ? 'dice' : 'play'), JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: g }));
  it('the mode\'s version is 14 (PLAN-174), and a version-13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3 or 2 game in progress is stale', () => {
    expect(DICE_VERSION).toBe(18); // PLAN-183 raised it
    const now = beginBuying(newGame(person(config(3, 7))));
    expect(now.diceVersion).toBe(18);
    expect(staleDiceGame({ ...now, diceVersion: 17 })).toBe(true); // PLAN-183
    expect(staleDiceGame({ ...now, diceVersion: 16 })).toBe(true); // PLAN-182
    expect(staleDiceGame({ ...now, diceVersion: 15 })).toBe(true);
    expect(staleDiceGame(now)).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 13 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 12 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 12, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 11 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 11, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 10 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 10, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 9 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 9, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 8 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 8, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 7 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 7, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 6 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 6, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 5 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 5, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 4 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 4, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 3 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 3, phase: 'over' })).toBe(false);
    expect(staleDiceGame({ ...now, diceVersion: 2 })).toBe(true);
    expect(staleDiceGame({ ...now, diceVersion: 2, phase: 'over' })).toBe(false);
  });
  it('it is dropped cleanly when the app loads it, with a notice; a game of today\'s rules and a finished older one still load', () => {
    store();
    const now = beginBuying(newGame(person(config(3, 7))));
    for (const v of [2, 3, 4, 5]) {
      save({ ...now, diceVersion: v });
      expect(loadGame('dice')).toBeNull();
      expect(mem.has(slotKey('dice'))).toBe(false);
      expect(consumeSaveNotice()).toMatch(/older rules/);
    }
    save(now);
    expect(loadGame('dice')).toEqual(now);
    const finished = { ...now, diceVersion: 2, phase: 'over' as const };
    save(finished);
    expect(loadGame('dice')).toEqual(finished);
    expect(consumeSaveNotice()).toBeNull();
  });
});
