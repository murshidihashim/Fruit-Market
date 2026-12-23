// Dice Market 2.0 (it replaced the PLAN-137 trial). Fruit is a die (a piece at rack position p shows p + 1, the days it
// has left). After buying, stalls place dice against customers in the open, one a turn (the Offer step, phase
// 'stall'); each then sets one secret asking price per customer it offered to (the Price step, phase 'bid'); in the
// rush a customer buys from one stall: the most dice, then the lowest price, then the fresher dice, the Haggler, the
// earlier buyer. A whole card gives its stars (VP); the most stars win, then the most cash.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiStep, autoplay, diceAction } from '../src/engine/ai';
import { CUSTOMER_CARDS, DICE_CUSTOMER_CARDS, DICE_EXTRA_CUSTOMERS, EVENT_CARDS, FARMER_CARDS, FRUIT, FRUITS, JUICE_VALUE, prefOf, type EventId, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149A, DICE_BEFORE_149B, DICE_BEFORE_150, DICE_BEFORE_151, DICE_EVENTS, DICE_NO_FAVOURS, DICE_RULES, DICE_VERSION, activePlayer, applyAction, askOf, beginBuying, buy, buyCost, canPassOffer, canPlaceAny, canPlaceDie,
  canSubmitAsks, cardVp, count, customerCards, dieAt, diceOn, diceRules, emptyStock, endBuyTurn, finishReveal, freeDice, legalCustomers, marketCost, maxAsk,
  minAsk, newGame, offerCustomers, openStall, passOffer, placeDie, placedBy, places, publicView, ranking, rowCustomers, servingCustomers, shelfSize,
  staleDiceGame, starsOf, submitAsks, submitPrices, validateAsks, vpOf, walkInsOn, winners,
  type Customer, type GameConfig, type GameState,
} from '../src/engine/game';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { finishGame } from '../src/ui/progress';
import { DICE_DAYS, localGame } from '../src/ui/Setup';
import { SAVE_VERSION, consumeSaveNotice, loadGame, slotKey } from '../src/ui/store';
import { useDiceAiBefore153 } from './diceAiBefore153';
import { DICE_STARS } from './diceStars';

// PLAN-145 added two switches to the mode (hidden racks, one price per fruit: tests/dice-prices.test.ts). The tests in
// this file are the rules both set-ups share and the one-price-per-customer rule with open racks (set-up A: both
// switches off), which must keep playing exactly as it did; `config` therefore switches both off unless told otherwise.
// PLAN-149 added more switches (leftover cash as stars, starting cash by buying order, all 20 events): the older
// set-up of this file keeps them back too (DICE_BEFORE_149A); tests/dice-plan149.test.ts has the new rules.
const SETUP_A = { hiddenRacks: false, fruitPricing: false, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 } as const;
const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...SETUP_A, ...over.diceRules },
});

type Dice = Partial<Record<FruitId, number[]>>;
const event = (id: EventId) => EVENT_CARDS.find((e) => e.id === id)!;
const total = (st: Record<FruitId, number[]>) => FRUITS.reduce((a, f) => a + st[f].reduce((x, y) => x + y, 0), 0);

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
/** A customer of the Dice Market deck, by name, as the game makes them. */
function customer(id: number, name: string, n: number, walkIn = false): Customer {
  const card = DICE_CUSTOMER_CARDS.find((c) => c.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(DICE_STARS, card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}

/**
 * A day-1 table at the Offer step: these customers in the row (ids 101, 102, ...; the first is the regular), these
 * dice on the racks, the buying order 0, 1, 2, ... and no event unless `tweak` sets one. Nobody buys.
 */
function table(names: string[], racks: Dice[], over: Partial<GameConfig> = {}, tweak?: (s: GameState) => void): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(101, names[0], n);
  s.queue = names.slice(1).map((nm, i) => customer(102 + i, nm, n, true));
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
/** Plays the Price step: each stall's price per customer id. */
function price(s: GameState, prices: Record<number, Record<number, number>>): GameState {
  for (const [p, list] of Object.entries(prices)) s = submitAsks(s, Number(p), Object.entries(list).map(([c, pr]) => ({ customer: Number(c), price: pr })));
  return s;
}
/** From the reveal to the next morning, the computers deciding whatever the evening asks. */
function nextMorning(s: GameState): GameState {
  if (s.phase === 'reveal') s = finishReveal(s);
  for (let i = 0; i < 100 && s.phase === 'evening'; i++) s = aiStep(s)!;
  return s;
}

interface Played { end: GameState; phases: Set<string>; mornings: GameState[]; steps: GameState[] }
/** Plays a game to its end with the computers, keeping every state it passes through. */
function play(c: GameConfig, from?: GameState): Played {
  let s = from ?? newGame(c);
  const phases = new Set<string>();
  const mornings: GameState[] = [];
  const steps: GameState[] = [s];
  for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
    phases.add(s.phase);
    if (s.phase === 'morning') { mornings.push(s); s = beginBuying(s); }
    else if (s.phase === 'reveal') s = finishReveal(s);
    else { const n = aiStep(s); if (!n) throw new Error(`stuck in ${s.phase}`); s = n; }
    steps.push(s);
  }
  return { end: s, phases, mornings, steps };
}

// Aisyah: Everyday, 3 watermelons at $7 (1 star). Farid: Bargain, 3 apples at $5 (1). Bala: Everyday, 2 grapes $5
// and 1 watermelon $7 (2). Rara Jenab: Premium, 2 mangoes $12 and 1 grape $6 (3). John: Everyday, 2 apples $5 and
// 2 watermelons $6 (2).

describe('Dice Market 2.0: the mode is a switch, and every other game is unchanged', () => {
  it('is off unless the set-up says so', () => {
    expect(diceOn(config(3, 1, { dice: undefined }))).toBe(false);
    expect(diceOn(config(3, 1, { dice: false }))).toBe(false);
    expect(diceOn(config(3, 1))).toBe(true);
    expect([0, 1, 2, 5].map(dieAt)).toEqual([1, 2, 3, 6]);
  });
  it('a game without the switch plays exactly as it did before Dice Market 2.0 (values taken from the code before the change)', () => {
    const std = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
      players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: ['🦊', '🐻', 'a', 'b', '🐸', 'c'][i] })),
      days: 10, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, ...over,
    });
    const shape = (e: GameState) => ({ cash: e.players.map((p) => p.cash), sold: e.players.map((p) => p.stats.sold), rng: e.rng, hist: e.history!.map((h) => h.income.join('/')).join(' ') });
    // rules 21 (PLAN-171): re-recorded (the grape replaced the blueberry; grape and watermelon lives and lorries swapped)
    expect(shape(autoplay(newGame(std(4, 77))))).toEqual({
      cash: [120, 125, 75, 80], sold: [28, 29, 25, 20], rng: 616683147,
      hist: '10/11/24/0 24/36/4/7 6/5/31/26 13/14/10/21 26/23/3/6 28/59/6/4 17/5/18/25 59/40/26/6 19/0/23/52 4/23/15/0',
    });
    expect(shape(autoplay(newGame(std(6, 1234))))).toEqual({
      cash: [83, 99, 47, 118, 143, 62], sold: [24, 28, 17, 30, 31, 26], rng: 552743107,
      hist: '4/4/5/28/23/7 0/5/12/12/0/0 6/19/19/4/7/4 30/22/7/22/15/19 12/20/0/6/71/22 20/22/15/8/0/5 24/19/23/30/40/23 0/12/20/51/48/6 27/28/0/14/0/14 19/12/9/20/38/22',
    });
    expect(shape(autoplay(newGame(std(2, 9, { days: 8 }))))).toEqual({
      cash: [18, 118], sold: [10, 30], rng: 1000330261, hist: '11/18 7/15 4/16 0/45 0/34 11/16 10/28 16/34',
    });
    expect(shape(autoplay(newGame(std(3, 31337, { core: true, upgrades: false, marketDays: false, days: 14 }))))).toEqual({
      cash: [146, 106, 59], sold: [48, 35, 21], rng: 3839833954,
      hist: '18/4/3 24/0/4 27/18/0 14/15/3 36/16/6 29/18/12 22/20/16 10/33/0 28/9/3 18/15/22 20/6/8 30/15/20 0/13/9 18/25/31',
    });
  });
  it('the standard game keeps its 36 cards, its row of 5 and its own shelves hidden', () => {
    expect(CUSTOMER_CARDS).toHaveLength(36);
    const std = newGame(config(6, 4, { dice: undefined }));
    expect(customerCards(std.config)).toBe(CUSTOMER_CARDS);
    expect(std.customerDeck.every((i) => i < 36)).toBe(true);
    expect(walkInsOn(std, 2, null)).toBe(4);
    expect(walkInsOn(std, 2, event('touristBus'))).toBe(4);
    expect(std.players.every((p) => p.cards === undefined)).toBe(true);
    expect(std.diceVersion).toBeUndefined();
  });
  it('the set-up screen makes a seven-day game against the computers with the two switches', () => {
    const me = { name: 'You', avatar: 'rosa' };
    const seats = [{ kind: 'ai' as const, level: 'normal' as const, name: '' }];
    expect(localGame(me, seats, ['kiki'], [''], 10, 9).dice).toBeUndefined();
    expect(localGame(me, seats, ['kiki'], [''], 10, 9, { perks: false, upgrades: false })).toMatchObject({ dice: true, days: DICE_DAYS, core: true, upgrades: false, marketDays: false, events: true });
    expect(localGame(me, seats, ['kiki'], [''], 10, 9, { perks: true, upgrades: true })).toMatchObject({ dice: true, core: false, upgrades: false, r7: true });
  });
  it('the standard game\'s crate and price actions are refused in a Dice Market', () => {
    const s = table(['Aisyah'], [{ watermelon: [3] }, {}]);
    expect(() => openStall(s, 0, { watermelon: 1 })).toThrow(/Place your dice/);
    const priced = offer(s, { 0: [[101, 'watermelon', 3]] });
    expect(priced.phase).toBe('bid');
    expect(() => submitPrices(priced, 0, [{ fruit: 'watermelon', price: 5 }])).toThrow(/asking price/);
  });
});

describe('Dice Market 2.0: the settings object', () => {
  it('holds the approved numbers', () => {
    expect(DICE_RULES).toMatchObject({ startCash: 10, nestEgg: 3, charmerStart: 1, charmerPick: 2, hagglerFirst: true, shadeCap: 2, topUp: 4, supplyMult: 1, minCost: 1, buy: 4, handcartBuy: 5, rack: 8, handcartRack: 10, rowExtra: 2, minAsk: 1, premiumAsk: 1, juiceTip: 1, tipJar: 2, hawker: 2, extraCards: true });
    expect(DICE_RULES.vp).toEqual({ base: 1, big: 1, mangoes: 1, fresh: 1, max: 3 });
    expect(DICE_RULES.cardVp).toEqual({ 'Gym Club': 1, 'Wedding Caterer': 1, Bakery: 1, 'Hotel Chef': 2, Influencer: 2 });
  });
  it('a game may replace any number through its set-up, and only the parts it names', () => {
    const c = config(3, 5, { diceRules: { startCash: 12, topUp: 6, cost: { mango: { unripe: 5 } }, vp: { base: 2 }, cardVp: { John: 5 }, extraCards: false } });
    const r = diceRules(c);
    expect(r.startCash).toBe(12);
    expect(r.cost.mango).toEqual({ fresh: 4, okay: 3, notso: 2, unripe: 5 });
    expect(r.cost.apple).toEqual(DICE_RULES.cost.apple);
    expect(r.vp).toEqual({ base: 2, big: 1, mangoes: 1, fresh: 1, max: 3 });
    expect(r.cardVp.John).toBe(5);
    expect(r.cardVp.Influencer).toBe(2);
    expect(diceRules(config(3, 5, { diceRules: undefined }))).toBe(DICE_RULES);
    expect(DICE_RULES.startCash).toBe(10);
    const s = newGame(c);
    expect(s.players.map((p) => p.cash)).toEqual([12, 12, 12]);
    expect(customerCards(c)).toHaveLength(36);
    expect(marketCost(s, 'mango', s.market.mango.length - 1)).toBe(5);
    expect(cardVp(r, CUSTOMER_CARDS.find((x) => x.name === 'Aisyah')!)).toBe(3);
    expect(cardVp(r, CUSTOMER_CARDS.find((x) => x.name === 'John')!)).toBe(5);
    // the same seed and the same settings give the same game
    expect(autoplay(newGame(c))).toEqual(autoplay(newGame(c)));
  });
});

describe('Dice Market 2.0: set-up, start cash and the dawn top-up', () => {
  it('starts each stall with $10 (Nest Egg $13) and trims the event and favour decks', () => {
    expect(newGame(config(4, 5)).players.map((p) => p.cash)).toEqual([10, 10, 10, 10]);
    const s = newGame(config(4, 5, { core: false, upgrades: true, players: config(4, 5).players.map((p, i) => ({ ...p, avatar: i === 2 ? '🐸' : p.avatar })) }));
    expect(s.players[2].trait).toBe('nestegg');
    expect(s.players[2].cash).toBe(13);
    expect(s.eventDeck.every((i) => DICE_EVENTS.includes(EVENT_CARDS[i].id))).toBe(true);
    expect(s.eventDeck).toHaveLength(11);
    expect(s.favourDeck.some((f) => DICE_NO_FAVOURS.includes(f))).toBe(false);
    expect(s.diceVersion).toBe(DICE_VERSION);
  });
  it('from day 2 a stall with less than $4 is topped up to $4 at dawn, whatever is on its rack; never on day 1', () => {
    let s = table(['Aisyah'], [{ apple: [6, 6] }, {}, {}], {}, (x) => { x.players[0].cash = 1; x.players[1].cash = 4; x.players[2].cash = 0; });
    expect(s.dayTopUps).toEqual([0, 0, 0]);
    expect(s.players.map((p) => p.cash)).toEqual([1, 4, 0]);
    s = nextMorning(offer(s, {}));
    expect(s.day).toBe(2);
    expect(s.phase).toBe('morning');
    expect(s.players.map((p) => p.cash)).toEqual([4, 4, 4]);
    expect(s.dayTopUps).toEqual([3, 0, 4]);
    expect(count(s.players[0].stock)).toBe(2);
  });
});

describe('Dice Market 2.0: the Wholesale Market', () => {
  it('the lorry brings its printed load (no multiplier) and one more die of each fruit it carries, except mango', () => {
    expect(DICE_RULES.supplyShift).toEqual({ grape: 1, watermelon: 1, apple: 1, mango: 0 });
    const more = (f: FruitId, printed: number) => (printed > 0 ? printed + DICE_RULES.supplyShift[f] : 0);
    for (const n of [2, 4, 6]) {
      const s = newGame(config(n, 21));
      const card = FARMER_CARDS.find((c) => FRUITS.every((g) => (more(g, c.table[n as 2 | 4 | 6][g]) || undefined) === s.delivery[g]));
      expect(card).toBeDefined();
      expect(total(s.market)).toBe(FRUITS.reduce((a, f) => a + (s.delivery[f] ?? 0), 0));
    }
  });
  it('unsold fruit stays, ages one step a night, and the new load is added on top', () => {
    let s = table(['Aisyah'], [{}, {}]);
    const before = structuredClone(s.market);
    expect(total(before)).toBeGreaterThan(0);
    s = nextMorning(offer(s, {}));
    expect(s.day).toBe(2);
    const fresh = emptyStock(true);
    // today's delivery sits where a lorry puts it: Fresh, the Seconds Lorry's Okay, mangoes green
    for (const f of FRUITS) for (let pos = 0; pos < before[f].length; pos++) fresh[f][pos] = s.market[f][pos] - (before[f][pos + 1] ?? 0);
    expect(total(fresh)).toBe(FRUITS.reduce((a, f) => a + (s.delivery[f] ?? 0), 0));
    for (const f of FRUITS) expect(fresh[f].filter((x) => x !== 0).length).toBeLessThanOrEqual(1);
    for (const f of FRUITS) expect(fresh[f].every((x) => x >= 0)).toBe(true);
  });
  it('a die on its last day is gone the next morning; green mangoes ripen at the market', () => {
    let s = table(['Aisyah'], [{}, {}], {}, (x) => {
      x.market = emptyStock(true);
      x.market.grape[0] = 2; x.market.grape[2] = 1; x.market.mango[4] = 3; x.market.mango[3] = 1;
      x.nextFarmer = { ...FARMER_CARDS[0], table: Object.fromEntries([2, 3, 4, 5, 6].map((k) => [k, { grape: 0, watermelon: 0, apple: 0, mango: 0 }])) as typeof FARMER_CARDS[0]['table'] };
      x.config = { ...x.config, events: false };
    });
    s = nextMorning(offer(s, {}));
    expect(s.market.grape).toEqual([0, 1, 0, 0]);
    expect(s.market.mango).toEqual([0, 0, 1, 3, 0]);
    // a mango that ripened at the market costs the Fresh mango price
    expect(marketCost(s, 'mango', 2)).toBe(4);
  });
  it('a Heatwave ages the market two steps and a Monsoon none, as on a rack', () => {
    const night = (id: EventId) => {
      const s = table(['Aisyah'], [{ apple: [6] }, {}], { events: false }, (x) => {
        x.market = emptyStock(true); x.market.apple[5] = 2; x.market.watermelon[1] = 1; x.event = event(id);
        x.nextFarmer = { ...FARMER_CARDS[0], table: Object.fromEntries([2, 3, 4, 5, 6].map((k) => [k, { grape: 0, watermelon: 0, apple: 0, mango: 0 }])) as typeof FARMER_CARDS[0]['table'] };
      });
      return nextMorning(offer(s, {}));
    };
    const hot = night('heatwave');
    expect(hot.market.apple[3]).toBe(2);
    expect(total(hot.market)).toBe(2);
    expect(rackOf(hot, 0)).toEqual({ apple: [4] });
    const wet = night('monsoon');
    expect(wet.market.apple[5]).toBe(2);
    expect(wet.market.watermelon[1]).toBe(1);
    expect(rackOf(wet, 0)).toEqual({ apple: [6] });
  });
  it('costs by freshness: grape 2/1/1, watermelon 2/1/1 (PLAN-171), apple 3/2/1, ripe mango 4/3/2, green mango 4', () => {
    const s = newGame(config(3, 2));
    const cost = (f: FruitId) => s.market[f].map((_, pos) => marketCost(s, f, pos));
    expect(cost('grape')).toEqual([1, 1, 2, 2]);
    expect(cost('watermelon')).toEqual([1, 1, 2]);
    expect(cost('apple')).toEqual([1, 2, 3, 3, 3, 3]);
    expect(cost('mango')).toEqual([2, 3, 4, 4, 4]);
    // the standard game's mango still costs what it did
    expect(marketCost(newGame(config(3, 2, { dice: undefined })), 'mango', 2)).toBe(FRUIT.mango.cost.fresh);
  });
  it('Price Hike adds $1; Bargain Hunter takes $1 off the first die of the day, never below $1', () => {
    let s = structuredClone(beginBuying(newGame(config(2, 2))));
    s.event = event('priceHike');
    expect(marketCost(s, 'grape', 0)).toBe(2);
    expect(marketCost(s, 'mango', 4)).toBe(5);
    s.event = null;
    const p = activePlayer(s);
    s.players[p].trait = 'bargain';
    s.market = emptyStock(true);
    s.market.grape[0] = 2; s.market.apple[5] = 2;
    expect(buyCost(s, p, 'grape', 0)).toBe(1);
    expect(buyCost(s, p, 'apple', 5)).toBe(2);
    s = buy(s, p, 'apple', 5);
    expect(s.players[p].cash).toBe(8);
    expect(buyCost(s, p, 'apple', 5)).toBe(3);
  });
  it('the Seconds Lorry delivers at Okay and its dice cost the Okay price, with no second discount', () => {
    let s = table(['Aisyah'], [{}, {}], { events: false }, (x) => { x.market = emptyStock(true); x.nextFarmer = FARMER_CARDS.find((c) => c.okay)!; });
    s = nextMorning(offer(s, {}));
    expect(s.market.grape).toEqual([0, 4, 0, 0]);
    expect(s.market.watermelon).toEqual([0, 4, 0]);
    expect(s.market.apple).toEqual([0, 3, 0, 0, 0, 0]);
    expect(s.market.mango).toEqual([0, 0, 0, 0, 1]);
    expect([marketCost(s, 'grape', 1), marketCost(s, 'watermelon', 1), marketCost(s, 'apple', 1), marketCost(s, 'mango', 4)]).toEqual([1, 1, 2, 4]);
  });
  it('a stall buys at most 4 dice a day and holds 8 (5 and 10 with a Handcart)', () => {
    let s = structuredClone(beginBuying(newGame(config(2, 2))));
    const p = activePlayer(s);
    s.players[p].cash = 99;
    s.market.apple[5] = 9;
    for (let i = 0; i < 4; i++) s = buy(s, p, 'apple', 5);
    expect(() => buy(s, p, 'apple', 5)).toThrow(/only buy 4/);
    const cart = structuredClone(s);
    cart.players[p].upgrades = ['barrow'];
    expect(shelfSize(cart.players[p], cart.config)).toBe(10);
    expect(buy(cart, p, 'apple', 5).players[p].boughtToday).toBe(5);
    const full = structuredClone(s);
    setRack(full, p, { apple: [6, 6, 6, 6, 6, 6, 6, 6] });
    full.players[p].boughtToday = 0;
    expect(() => buy(full, p, 'apple', 5)).toThrow(/full/);
  });
});

describe('Dice Market 2.0: the customers', () => {
  it('one customer per stall before events: 1 regular and stalls - 1 walk-ins, for 2 to 6 stalls', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const s = newGame(config(n, 30 + n));
      expect(walkInsOn(s, 1, null)).toBe(n - 1);
      expect((s.forecast ? 1 : 0) + s.queue.length).toBe(n);
      // before PLAN-147 (the switch off, as in this file's set-up): today's walk-ins are face up from dawn; tomorrow's are not
      expect(s.queue.every((c) => c.seenBy?.length === n)).toBe(true);
      // PLAN-147, the game's rule: today's walk-ins stay face down while the stalls buy, and a stall's view holds only their backs
      const down = newGame(config(n, 30 + n, { diceRules: { walkInsDown: true } }));
      expect(down.queue.every((c) => c.seenBy?.length === 0)).toBe(true);
      expect(publicView(down, 0).queue.every((c) => c.name === '' && c.pref === undefined && c.vp === undefined)).toBe(true);
      // ... and turn face up for everyone when buying ends
      let b = beginBuying(down);
      for (let i = 0; i < 400 && b.phase === 'buy'; i++) { const next = aiStep(b); if (!next) break; b = next; }
      expect(b.phase).not.toBe('buy');
      expect(rowCustomers(publicView(b, 0)).filter((c) => c.walkIn).every((c) => c.name !== '')).toBe(true);
      expect(s.nextQueue.every((c) => c.seenBy?.length === 0)).toBe(true);
      expect(s.nextQueue).toHaveLength(n - 1);
    }
  });
  it('an event changes the walk-ins within stalls + 2 customers; a guest still joins the end', () => {
    const six = newGame(config(6, 3));
    expect(walkInsOn(six, 2, event('festival'))).toBe(7);
    expect(walkInsOn(six, 2, event('touristBus'))).toBe(7);
    expect(walkInsOn(six, 2, event('monsoon'))).toBe(3);
    const two = newGame(config(2, 3));
    expect(walkInsOn(two, 2, event('touristBus'))).toBe(3);
    expect(walkInsOn(two, 2, event('monsoon'))).toBe(0);
    // whole games: the row never passes stalls + 2 before a guest, and reaches more than 5 at 6 stalls
    let most = 0;
    for (const seed of [1, 2, 3, 4]) {
      for (const s of play(config(6, seed)).steps) {
        if (s.phase !== 'stall' && s.phase !== 'bid' && s.phase !== 'reveal') continue;
        const row = servingCustomers(s);
        const cards = row.filter((c) => !c.guest).length;
        expect(cards).toBeLessThanOrEqual(8);
        expect(row.filter((c) => c.guest).length).toBe(s.event?.extra ? 1 : 0);
        if (s.event?.extra) expect(row[row.length - 1].guest).toBe(true);
        most = Math.max(most, cards);
      }
    }
    expect(most).toBeGreaterThanOrEqual(6);
  });
  it('days 1 and 2 have no customer who wants a mango', () => {
    for (const seed of [5, 6, 7]) {
      const s = newGame(config(6, seed));
      for (const c of [s.forecast!, ...s.queue, s.nextForecast!, ...s.nextQueue]) expect(c.wants.some((w) => w.fruit === 'mango')).toBe(false);
    }
  });
  it('the deck has 48 cards: the 36 and the mode\'s own 12, which follow the deck\'s conventions', () => {
    expect(DICE_EXTRA_CUSTOMERS).toHaveLength(12);
    expect(DICE_CUSTOMER_CARDS).toHaveLength(48);
    expect(DICE_CUSTOMER_CARDS.slice(0, 36)).toEqual(CUSTOMER_CARDS);
    expect(new Set(DICE_CUSTOMER_CARDS.map((c) => c.name)).size).toBe(48);
    const range: Record<FruitId, [number, number]> = { grape: [4, 6], watermelon: [5, 8], apple: [5, 8], mango: [10, 13] };
    for (const c of DICE_EXTRA_CUSTOMERS) {
      expect(c.wants.length === 1 || c.wants.length === 2).toBe(true);
      for (const w of c.wants) { expect(w.max).toBeGreaterThanOrEqual(range[w.fruit][0]); expect(w.max).toBeLessThanOrEqual(range[w.fruit][1]); }
    }
    const pieces = DICE_EXTRA_CUSTOMERS.reduce((a, c) => a + c.wants.reduce((x, w) => x + w.qty, 0), 0);
    expect(pieces / 12).toBeGreaterThan(3.2);
    expect(pieces / 12).toBeLessThan(3.6);
    expect(DICE_EXTRA_CUSTOMERS.map((c) => prefOf(c.name)).sort().join()).toBe('bargain,bargain,everyday,everyday,everyday,everyday,everyday,everyday,everyday,everyday,premium,premium');
    expect(DICE_EXTRA_CUSTOMERS.map((c) => cardVp(DICE_STARS, c)).sort().join('')).toBe('111122222233');
    const s = newGame(config(4, 9));
    const inPlay = [s.forecast, ...s.queue, s.nextForecast, ...s.nextQueue].filter(Boolean).length;
    expect(s.customerDeck.length + inPlay).toBe(48);
    expect(new Set(s.customerDeck).size).toBe(s.customerDeck.length);
  });
  it('the stars on a card: 1, plus 1 for a big order (four fruits or three of a kind), 1 for two mangoes, 1 for Fresh only, up to 3', () => {
    const vp = (name: string) => cardVp(DICE_STARS, DICE_CUSTOMER_CARDS.find((c) => c.name === name)!);
    // three fruits of two kinds, at most one mango: the easy orders
    expect(['Tan', 'Bala', 'Chong', 'Wei Jie', 'Siti', 'Grace', 'Esther', 'Hana', 'Daniel'].map(vp)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    // a big order, two mangoes, or Fresh only: one of the three
    expect(['Aisyah', 'Farid', 'Hafiz', 'Faizal', 'John', 'Mei Ling', 'Robert', 'Sarah', 'Dayang'].map(vp)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2]);
    // two or all three of them
    expect(['Kenji', 'Ismail', 'Ahmad', 'Rara Jenab', 'Joyce', 'Devi'].map(vp)).toEqual([3, 3, 3, 3, 3, 3]);
    const stars = DICE_CUSTOMER_CARDS.map((c) => cardVp(DICE_STARS, c));
    expect([1, 2, 3].map((n) => stars.filter((x) => x === n).length)).toEqual([9, 30, 9]);
    expect(DICE_CUSTOMER_CARDS.every((c) => [1, 2, 3].includes(cardVp(DICE_STARS, c)))).toBe(true);
    const guests = EVENT_CARDS.filter((e) => e.extra && DICE_EVENTS.includes(e.id)).map((e) => [e.extra!.name, cardVp(DICE_STARS, e.extra!)]);
    expect(Object.fromEntries(guests)).toEqual({ 'Gym Club': 1, Influencer: 2, 'Hotel Chef': 2, 'Wedding Caterer': 1, Bakery: 1 });
    // every customer the game makes carries its stars
    const s = newGame(config(5, 12));
    for (const c of [s.forecast!, ...s.queue]) expect(c.vp).toBe(vp(c.name));
  });
  it('the cards of a Dice Market carry the mode\'s own prices; the standard cards are untouched', () => {
    const cards = customerCards(config(4, 1));
    expect(cards).toHaveLength(48);
    expect(customerCards(config(4, 2))).toBe(cards);
    const top: Record<FruitId, [number, number]> = { grape: [3, 4], watermelon: [4, 5], apple: [4, 5], mango: [6, 8] };
    for (const c of cards) for (const w of c.wants) { expect(w.max).toBeGreaterThanOrEqual(top[w.fruit][0]); expect(w.max).toBeLessThanOrEqual(top[w.fruit][1]); }
    cards.forEach((c, i) => {
      expect(c.name).toBe(DICE_CUSTOMER_CARDS[i].name);
      c.wants.forEach((w, k) => expect(w.max).toBe(DICE_RULES.priceTable[w.fruit]![DICE_CUSTOMER_CARDS[i].wants[k].max]));
    });
    expect(CUSTOMER_CARDS.find((c) => c.name === 'Aisyah')!.wants[0].max).toBe(7);
    expect(customerCards({ ...config(4, 1), dice: false })).toBe(CUSTOMER_CARDS);
    // every customer a game makes pays the mode's price
    const s = newGame(config(5, 12));
    for (const c of [s.forecast!, ...s.queue]) c.wants.forEach((w, k) => expect(w.max).toBe(cards.find((x) => x.name === c.name)!.wants[k].max));
  });
  it('a completed card is kept by its winner and never drawn again; the others go to the discard', () => {
    for (const [n, seed] of [[6, 11], [6, 12], [4, 13], [2, 14]] as const) {
      const { end, steps } = play(config(n, seed, { core: false, upgrades: true }));
      const won = end.players.flatMap((p) => p.cards ?? []).filter((c) => !c.guest).map((c) => c.name);
      expect(new Set(won).size).toBe(won.length);
      const cards = customerCards(end.config);
      const left = [...end.customerDeck, ...(end.customerDiscard ?? [])].map((i) => cards[i].name);
      expect(new Set(left).size).toBe(left.length);
      expect(left.some((name) => won.includes(name))).toBe(false);
      // every card is somewhere: won, or still in the deck or the discard (the last day's row is in the discard)
      expect(won.length + left.length).toBe(48);
      // a card won on an earlier day never stands in a later row
      for (const s of steps) {
        if (s.phase !== 'stall') continue;
        const earlier = s.players.flatMap((p) => p.cards ?? []).filter((c) => !c.guest && c.day < s.day).map((c) => c.name);
        for (const c of [...rowCustomers(s), ...s.queue, ...(s.forecast ? [s.forecast] : [])]) expect(earlier.includes(c.name)).toBe(false);
      }
    }
  });
  it('when the deck and the discard run dry the day simply has fewer customers', () => {
    let s = newGame(config(4, 17));
    for (let i = 0; i < 2000 && !(s.day === 2 && s.phase === 'morning'); i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
    s = structuredClone(s);
    s.customerDeck = [];
    s.customerDiscard = [];
    // day 2's own row and day 3's (drawn at this dawn) are out already; day 4's is drawn tomorrow from day 2's discard
    const { end, mornings } = play(s.config, s);
    expect(end.phase).toBe('over');
    const size = (m: GameState) => (m.forecast ? 1 : 0) + m.queue.length;
    expect(mornings.some((m) => size(m) < walkInsOn(m, m.day, m.event) + 1)).toBe(true);
    const dry = structuredClone(s);
    dry.customerDeck = [];
    dry.customerDiscard = [];
    dry.forecast = null; dry.queue = []; dry.nextForecast = null; dry.nextQueue = [];
    let x = beginBuying(dry);
    for (const p of x.order) x = endBuyTurn(x, p);
    // nobody came (unless today's event brought a guest): the Offer and Price steps have nothing to wait for
    if (!x.event?.extra) {
      expect(x.phase).toBe('reveal');
      expect(x.results?.rush).toEqual([]);
    }
    expect(play(x.config, x).end.phase).toBe('over');
  });
});

describe('Dice Market 2.0: the Offer step (placing dice in the open)', () => {
  it('starts with the first stall in the buying order and goes round; a stall with nothing to place is passed', () => {
    let s = table(['Aisyah', 'Farid'], [{ watermelon: [3, 3] }, { watermelon: [3], apple: [1] }, {}]);
    expect(s.phase).toBe('stall');
    expect(activePlayer(s)).toBe(0);
    expect(canPlaceDie(s, 1, 101, 'watermelon', 2)).toBe('Not your turn');
    expect(canPassOffer(s, 1)).toBe('Not your turn');
    s = placeDie(s, 0, 101, 'watermelon', 2);
    expect(activePlayer(s)).toBe(1);
    s = placeDie(s, 1, 101, 'watermelon', 2);
    // stall 2 has no die: it is passed over, for good
    expect(s.offerPassed).toEqual([false, false, true]);
    expect(activePlayer(s)).toBe(0);
    s = placeDie(s, 0, 101, 'watermelon', 2);
    expect(activePlayer(s)).toBe(1);
    // placements are public as they happen, for every seat
    expect(publicView(s, 2).placements).toEqual([
      { player: 0, customer: 101, fruit: 'watermelon', pos: 2 }, { player: 1, customer: 101, fruit: 'watermelon', pos: 2 }, { player: 0, customer: 101, fruit: 'watermelon', pos: 2 },
    ]);
    s = passOffer(s, 1);
    // stall 0 has no free die left: the step ends
    expect(s.phase).toBe('bid');
    expect(s.offerPassed).toEqual([true, true, true]);
  });
  it('a pass is final for the day', () => {
    let s = table(['Aisyah'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 3, 3] }]);
    s = passOffer(s, 0);
    s = placeDie(s, 1, 101, 'watermelon', 2);
    expect(activePlayer(s)).toBe(1);
    expect(canPlaceDie(s, 0, 101, 'watermelon', 2)).toBe('Not your turn');
    s = placeDie(s, 1, 101, 'watermelon', 2);
    s = placeDie(s, 1, 101, 'watermelon', 2);
    expect(s.phase).toBe('bid');
    expect(placedBy(s, 0)).toEqual([]);
    expect(placedBy(s, 1)).toHaveLength(3);
  });
  it('a die must be ripe, wanted, and of a freshness the customer accepts', () => {
    const s = table(['Rara Jenab', 'Aisyah', 'Farid'], [{ mango: [5, 3, 2], grape: [3, 2], watermelon: [1], apple: [1] }, {}]);
    expect(canPlaceDie(s, 0, 101, 'mango', 4)).toMatch(/green die/);
    expect(canPlaceDie(s, 0, 101, 'mango', 2)).toBeNull();
    // Premium: Fresh only
    expect(canPlaceDie(s, 0, 101, 'mango', 1)).toMatch(/Fresh only/);
    expect(canPlaceDie(s, 0, 101, 'grape', 1)).toMatch(/Fresh only/);
    expect(canPlaceDie(s, 0, 101, 'grape', 2)).toBeNull();
    // Everyday: Fresh or Okay, so not a die on 1
    expect(canPlaceDie(s, 0, 102, 'watermelon', 0)).toMatch(/Fresh or Okay/);
    // Bargain: any
    expect(canPlaceDie(s, 0, 103, 'apple', 0)).toBeNull();
    expect(canPlaceDie(s, 0, 102, 'apple', 0)).toMatch(/does not want apples/);
    expect(canPlaceDie(s, 0, 101, 'apple', 3)).toBe('You have no such die');
    expect(canPlaceDie(s, 0, 999, 'apple', 0)).toMatch(/not here/);
    expect(canPlaceDie(s, 0, 101, 'mango', 9)).toBe('No such die');
    expect(legalCustomers(s, 0, 'grape', 2)).toEqual([101]);
    expect(legalCustomers(s, 0, 'apple', 0)).toEqual([103]);
    expect(legalCustomers(s, 0, 'mango', 4)).toEqual([]);
    expect(() => placeDie(s, 0, 101, 'mango', 4)).toThrow(/green die/);
  });
  it('a die serves one customer, cannot be moved, and a stall never places more of a fruit than the customer wants', () => {
    // Bala wants 2 grapes and 1 watermelon; Aisyah 3 watermelons
    let s = table(['Bala', 'Aisyah'], [{ watermelon: [3, 2], grape: [3, 3, 3] }, {}]);
    expect(freeDice(s, 0).watermelon).toEqual([0, 1, 1]);
    s = placeDie(s, 0, 101, 'watermelon', 2);
    expect(freeDice(s, 0).watermelon).toEqual([0, 1, 0]);
    expect(canPlaceDie(s, 0, 102, 'watermelon', 2)).toBe('That die is already placed');
    expect(canPlaceDie(s, 0, 101, 'watermelon', 1)).toMatch(/wants only 1 watermelon/);
    expect(legalCustomers(s, 0, 'watermelon', 1)).toEqual([102]);
    s = placeDie(s, 0, 101, 'grape', 2);
    s = placeDie(s, 0, 101, 'grape', 2);
    expect(canPlaceDie(s, 0, 101, 'grape', 2)).toMatch(/wants only 2 grapes/);
    // the dice stay on the rack, the stall's own, until they are sold
    expect(rackOf(s, 0)).toEqual({ grape: [3, 3, 3], watermelon: [2, 3] });
    // the last grape has nowhere to go: only the watermelon can still be placed
    expect(canPlaceAny(s, 0)).toBe(true);
    s = placeDie(s, 0, 102, 'watermelon', 1);
    expect(s.phase).toBe('bid');
    expect(offerCustomers(s, 0)).toEqual([101, 102]);
    // there is no action that takes a placement back
    expect(() => applyAction(s, 0, { kind: 'place', customer: 101, fruit: 'grape', pos: 2 })).toThrow();
  });
  it('several stalls may compete for a customer and a stall may compete for several', () => {
    let s = table(['Aisyah', 'Farid'], [{ watermelon: [3], apple: [5] }, { watermelon: [3], apple: [5] }]);
    s = offer(s, { 0: [[101, 'watermelon', 3], [102, 'apple', 5]], 1: [[102, 'apple', 5], [101, 'watermelon', 3]] });
    expect(s.phase).toBe('bid');
    expect(placedBy(s, 0, 101)).toHaveLength(1);
    expect(placedBy(s, 1, 101)).toHaveLength(1);
    expect(offerCustomers(s, 1)).toEqual([101, 102]);
  });
  it('with no ripe die anywhere the step is over at once and the rush has nothing to settle', () => {
    const s = table(['Aisyah'], [{ mango: [5] }, {}]);
    expect(s.phase).toBe('reveal');
    expect(s.results?.rush).toEqual([{ customerId: 101, name: 'Aisyah', vp: 2, offers: [], winner: null, reason: null, paid: 0, juice: 0, complete: false, vpAwarded: 0 }]);
    expect(s.results?.leftAngry).toEqual(['Aisyah']);
  });
});

describe('Dice Market 2.0: the Price step (secret asking prices)', () => {
  const both = () => offer(table(['Aisyah', 'Farid'], [{ watermelon: [3, 3], apple: [5] }, { watermelon: [3, 3] }, { grape: [3] }]), {
    0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [102, 'apple', 5]], 1: [[101, 'watermelon', 3], [101, 'watermelon', 3]],
  });
  it('every stall with an offer owes one price per customer it placed dice on; a stall with none is not asked', () => {
    const s = both();
    expect(s.phase).toBe('bid');
    expect(s.asks).toEqual([null, null, []]);
    expect(activePlayer(s)).toBe(0);
    expect(offerCustomers(s, 0)).toEqual([101, 102]);
    expect(canSubmitAsks(s, 2, [])).toBe('Your prices are in');
    expect(diceAction(s, 2)).toBeNull();
  });
  it('a rival\'s price is hidden from every other seat until all are in, then shown together', () => {
    let s = both();
    s = submitAsks(s, 1, [{ customer: 101, price: 9 }]);
    expect(s.phase).toBe('bid');
    expect(s.asks![1]).toEqual([{ customer: 101, price: 9 }]);
    for (const seat of [0, 2]) {
      const v = publicView(s, seat);
      // that stall 1 has decided is public; what it asked is not
      expect(v.asks).toEqual([null, [], []]);
      expect(askOf(v, 1, 101)).toBeNull();
      expect(JSON.stringify(v.asks)).not.toContain('9');
    }
    expect(askOf(publicView(s, 1), 1, 101)).toBe(9);
    expect(activePlayer(s)).toBe(0);
    s = submitAsks(s, 0, [{ customer: 101, price: 10 }, { customer: 102, price: 5 }]);
    expect(s.phase).toBe('reveal');
    const seen = publicView(s, 2).results!.rush!;
    expect(seen[0].offers.map((o) => [o.player, o.ask])).toEqual([[1, 9], [0, 10]]);
  });
  it('a price is a whole dollar from $1 to the card\'s price for the dice offered, and cannot be changed once in', () => {
    const s = both();
    expect(minAsk(s)).toBe(1);
    expect(maxAsk(s, 0, 101)).toBe(14);
    expect(maxAsk(s, 0, 102)).toBe(5);
    expect(maxAsk(s, 2, 101)).toBe(0);
    const ok = [{ customer: 101, price: 14 }, { customer: 102, price: 1 }];
    expect(validateAsks(s, 0, ok)).toBeNull();
    expect(validateAsks(s, 0, [{ customer: 101, price: 15 }, { customer: 102, price: 1 }])).toMatch(/most .* \$14/);
    expect(validateAsks(s, 0, [{ customer: 101, price: 0 }, { customer: 102, price: 1 }])).toMatch(/start at \$1/);
    expect(validateAsks(s, 0, [{ customer: 101, price: 7.5 }, { customer: 102, price: 1 }])).toMatch(/Whole dollars/);
    expect(validateAsks(s, 0, [{ customer: 101, price: 7 }])).toMatch(/Set an asking price/);
    expect(validateAsks(s, 0, [{ customer: 101, price: 7 }, { customer: 101, price: 8 }, { customer: 102, price: 1 }])).toMatch(/One price per customer/);
    expect(validateAsks(s, 1, [{ customer: 101, price: 7 }, { customer: 102, price: 1 }])).toMatch(/placed no dice/);
    expect(() => submitAsks(s, 0, [{ customer: 101, price: 15 }, { customer: 102, price: 1 }])).toThrow(/most/);
    const sent = submitAsks(s, 0, ok);
    expect(() => submitAsks(sent, 0, ok)).toThrow(/Your prices are in/);
  });
  it('the top price follows today\'s event; a guest\'s price is fixed', () => {
    const s = offer(table(['Hadi'], [{ grape: [3, 3, 3, 3] }, {}], {}, (x) => { x.event = event('superfood'); }), {});
    const guest = servingCustomers(s).find((c) => c.guest)!;
    expect(guest.name).toBe('Gym Club');
    expect(servingCustomers(s)[1]).toBe(guest);
    const t = offer(table(['Hadi'], [{ grape: [3, 3, 3, 3] }, {}], {}, (x) => { x.event = event('superfood'); }), { 0: [[101, 'grape', 3], [101, 'grape', 3], [guest.id, 'grape', 3], [guest.id, 'grape', 3]] });
    // this Hadi pays $5 a grape, $6 on a Superfood day; the Gym Club pays the mode's fixed guest price, $5
    expect(DICE_BEFORE_151.guestPay).toEqual({ grape: 5, watermelon: 6, apple: 6, mango: 10 }); // PLAN-150's guest prices, as this file plays
    expect(maxAsk(t, 0, 101)).toBe(12);
    expect(maxAsk(t, 0, guest.id)).toBe(10);
  });
  it('Premium Display: the top price rises $1 for each Fresh die offered, never for a guest', () => {
    const make = (premium: boolean) => {
      const s = table(['Aisyah'], [{ watermelon: [3, 3, 2] }, {}], {}, (x) => { x.event = event('kenduri'); if (premium) x.players[0].upgrades = ['premium']; });
      const guest = servingCustomers(s).find((c) => c.guest)!;
      return { s: offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 2], [guest.id, 'watermelon', 3]] }), guest };
    };
    const plain = make(false);
    expect(maxAsk(plain.s, 0, 101)).toBe(14);
    const shown = make(true);
    // one Fresh die (the 4) and one Okay die (the 2) on Aisyah: $7 + $1 + $7
    expect(maxAsk(shown.s, 0, 101)).toBe(15);
    expect(maxAsk(shown.s, 0, shown.guest.id)).toBe(6);
    expect(validateAsks(shown.s, 0, [{ customer: 101, price: 15 }, { customer: shown.guest.id, price: 6 }])).toBeNull();
    expect(validateAsks(shown.s, 0, [{ customer: 101, price: 15 }, { customer: shown.guest.id, price: 9 }])).toMatch(/most/);
  });
});

describe('Dice Market 2.0: who a customer buys from', () => {
  /** Two stalls on Aisyah (3 watermelons at $7): their dice, their prices, the buying order. */
  const duel = (dice: [number[], number[]], prices: [number, number], order = [0, 1], tweak?: (s: GameState) => void) => {
    let s = table(['Aisyah'], [{ watermelon: dice[0] }, { watermelon: dice[1] }], {}, (x) => { x.order = order; tweak?.(x); });
    s = offer(s, { 0: dice[0].map((n): Put => [101, 'watermelon', n]), 1: dice[1].map((n): Put => [101, 'watermelon', n]) });
    return price(s, { 0: { 101: prices[0] }, 1: { 101: prices[1] } });
  };
  const result = (s: GameState) => s.results!.rush![0];
  it('1: the most dice offered wins, whatever the prices', () => {
    const r = result(duel([[3, 3], [3]], [14, 1]));
    expect(r.winner).toBe(0);
    expect(r.reason).toBe('quantity');
    expect(r.offers.map((o) => [o.player, o.count, o.ask, o.won, o.why])).toEqual([[0, 2, 14, true, 'quantity'], [1, 1, 1, false, 'quantity']]);
    expect(r.paid).toBe(14);
  });
  it('2: equal dice, the lowest asking price wins, whatever the freshness or the order', () => {
    const r = result(duel([[3, 3], [2, 2]], [10, 9]));
    expect(r.winner).toBe(1);
    expect(r.reason).toBe('price');
    expect(r.paid).toBe(9);
  });
  it('3: equal dice and price, the highest total on the dice wins, ahead of the Haggler and the order', () => {
    const r = result(duel([[2, 2], [3, 2]], [9, 9], [0, 1], (x) => { x.players[0].trait = 'haggler'; }));
    expect(r.offers.map((o) => o.total)).toEqual([5, 4]);
    expect(r.winner).toBe(1);
    expect(r.reason).toBe('freshness');
  });
  it('4: all equal, the Haggler wins, ahead of the buying order', () => {
    const r = result(duel([[3, 3], [3, 3]], [9, 9], [0, 1], (x) => { x.players[1].trait = 'haggler'; }));
    expect(r.winner).toBe(1);
    expect(r.reason).toBe('haggler');
  });
  it('5: all equal and no Haggler, the stall earlier in today\'s buying order wins', () => {
    expect(result(duel([[3, 3], [3, 3]], [9, 9], [0, 1]))).toMatchObject({ winner: 0, reason: 'order' });
    expect(result(duel([[3, 3], [3, 3]], [9, 9], [1, 0]))).toMatchObject({ winner: 1, reason: 'order' });
  });
  it('each losing offer says what beat it; an offer with no rival says so', () => {
    let s = table(['Aisyah'], [{ watermelon: [3, 3] }, { watermelon: [3, 3] }, { watermelon: [3] }, { watermelon: [2, 2] }]);
    const two: Put[] = [[101, 'watermelon', 3], [101, 'watermelon', 3]];
    s = offer(s, { 0: two, 1: two, 2: [[101, 'watermelon', 3]], 3: [[101, 'watermelon', 2], [101, 'watermelon', 2]] });
    s = price(s, { 0: { 101: 8 }, 1: { 101: 9 }, 2: { 101: 1 }, 3: { 101: 8 } });
    const r = result(s);
    expect(r.offers.map((o) => [o.player, o.why])).toEqual([[0, 'freshness'], [3, 'freshness'], [1, 'price'], [2, 'quantity']]);
    const alone = price(offer(table(['Aisyah'], [{ watermelon: [3] }, {}]), { 0: [[101, 'watermelon', 3]] }), { 0: { 101: 7 } });
    expect(result(alone)).toMatchObject({ winner: 0, reason: 'alone', paid: 7, complete: false });
  });
  it('customers are settled in row order, each on its own offers', () => {
    let s = table(['Farid', 'Aisyah'], [{ watermelon: [3, 3, 3], apple: [5] }, { apple: [5, 5, 5], watermelon: [3] }]);
    s = offer(s, {
      0: [[102, 'watermelon', 3], [102, 'watermelon', 3], [102, 'watermelon', 3], [101, 'apple', 5]],
      1: [[101, 'apple', 5], [101, 'apple', 5], [101, 'apple', 5], [102, 'watermelon', 3]],
    });
    s = price(s, { 0: { 101: 1, 102: 21 }, 1: { 101: 15, 102: 1 } });
    expect(s.results!.rush!.map((r) => [r.name, r.winner, r.complete])).toEqual([['Farid', 1, true], ['Aisyah', 0, true]]);
    expect(s.players.map((p) => p.cash)).toEqual([31, 25]);
  });
});

describe('Dice Market 2.0: what a sale gives', () => {
  it('a complete order pays the asking price and gives the card and its stars; the dice leave the rack', () => {
    let s = table(['John'], [{ apple: [6, 5, 2], watermelon: [3, 2] }, {}]);
    s = offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 2], [101, 'watermelon', 3], [101, 'watermelon', 2]] });
    expect(maxAsk(s, 0, 101)).toBe(22);
    s = price(s, { 0: { 101: 20 } });
    expect(s.phase).toBe('reveal');
    expect(s.results!.rush![0]).toMatchObject({ winner: 0, paid: 20, juice: 0, complete: true, vp: 2, vpAwarded: 2 });
    expect(s.players[0].cash).toBe(30);
    expect(s.players[0].cards).toEqual([{ name: 'John', vp: 2, day: 1 }]);
    expect(vpOf(s, 0)).toBe(2);
    expect(rackOf(s, 0)).toEqual({ apple: [5] });
    expect(s.results!.happy).toEqual(['John']);
    expect(s.results!.leftAngry).toEqual([]);
    expect(s.results!.income).toEqual([20, 0]);
    expect(s.players[0].stats).toMatchObject({ sold: 4, earned: 20 });
    // the day's lines keep the shape every mode's history has
    expect(s.results!.lines.map((l) => [l.fruit, l.want, l.max, l.offers.map((o) => [o.player, o.qty, o.sold, o.ask, o.won, o.whole])])).toEqual([
      ['apple', 2, 5, [[0, 2, 2, 20, true, true]]], ['watermelon', 2, 6, [[0, 2, 2, 20, true, true]]],
    ]);
    expect(finishReveal(s).history![0].rush).toEqual(s.results!.rush);
  });
  it('a part order pays the asking price only: no card, no stars', () => {
    let s = table(['John'], [{ apple: [6, 5], watermelon: [3] }, {}]);
    s = price(offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 5], [101, 'watermelon', 3]] }), { 0: { 101: 16 } });
    expect(s.results!.rush![0]).toMatchObject({ winner: 0, paid: 16, complete: false, vpAwarded: 0 });
    expect(s.players[0].cash).toBe(26);
    expect(s.players[0].cards).toEqual([]);
    expect(vpOf(s, 0)).toBe(0);
    expect(s.results!.happy).toEqual([]);
    expect(s.results!.leftAngry).toEqual(['John']);
    expect(servingCustomers(s)[0].wants.map((w) => w.qty)).toEqual([0, 1]);
  });
  it('the customer buys from one stall only: every losing offer\'s dice stay on their rack and age tonight', () => {
    let s = table(['Aisyah'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 2] }, { watermelon: [2] }]);
    s = offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 3]], 1: [[101, 'watermelon', 3], [101, 'watermelon', 2]], 2: [[101, 'watermelon', 2]] });
    s = price(s, { 0: { 101: 21 }, 1: { 101: 2 }, 2: { 101: 1 } });
    expect(s.results!.rush![0].winner).toBe(0);
    expect(s.players.map((p) => p.cash)).toEqual([31, 10, 10]);
    expect([rackOf(s, 0), rackOf(s, 1), rackOf(s, 2)]).toEqual([{}, { watermelon: [2, 3] }, { watermelon: [2] }]);
    expect(s.placements).toEqual([]);
    const next = nextMorning(s);
    expect(next.day).toBe(2);
    // day 1 has no event: every die drops by one
    expect([rackOf(next, 1), rackOf(next, 2)]).toEqual([{ watermelon: [1, 2] }, { watermelon: [1] }]);
  });
  it('Juice Bar: $1 on top of the asking price for each Okay or Soft die sold', () => {
    let s = table(['Farid'], [{ apple: [6, 2, 1] }, {}], {}, (x) => { x.players[0].upgrades = ['juicebar']; });
    s = price(offer(s, { 0: [[101, 'apple', 6], [101, 'apple', 2], [101, 'apple', 1]] }), { 0: { 101: 15 } });
    expect(s.results!.rush![0]).toMatchObject({ paid: 15, juice: 2, complete: true });
    expect(s.players[0].cash).toBe(27);
    expect(s.results!.income[0]).toBe(17);
    expect(s.results!.lines[0].offers[0].juice).toBe(2);
  });
  it('Tip Jar: $2 for a complete order, nothing for a part order', () => {
    const run = (dice: number[]) => {
      let s = table(['Aisyah'], [{ watermelon: dice }, {}], {}, (x) => { x.players[0].trait = 'favourite'; });
      s = price(offer(s, { 0: dice.map((n): Put => [101, 'watermelon', n]) }), { 0: { 101: 7 } });
      return s;
    };
    const whole = run([3, 3, 3]);
    expect(whole.players[0].cash).toBe(19);
    expect(whole.results!.tipJar).toEqual([{ player: 0, customer: 'Aisyah', tip: 2 }]);
    const part = run([3, 3]);
    expect(part.players[0].cash).toBe(17);
    expect(part.results!.tipJar).toBeUndefined();
  });
  it('a favour card is drawn on a complete order only, one a day (two for a Charmer), within the hand limit', () => {
    const run = (trait: 'charmer' | null, hand: number, wm: number) => {
      let s = table(['Aisyah', 'Farid', 'Hadi'], [{ watermelon: new Array<number>(wm).fill(3), apple: [5, 5, 5], grape: [3, 3, 3] }, {}], { core: false }, (x) => {
        x.players[0].trait = trait;
        x.players[0].favours = new Array(hand).fill('gossip');
      });
      const put: Put[] = [...new Array<number>(wm).fill(3).map((n): Put => [101, 'watermelon', n]), [102, 'apple', 5], [102, 'apple', 5], [102, 'apple', 5], [103, 'grape', 3], [103, 'grape', 3], [103, 'grape', 3]];
      s = price(offer(s, { 0: put }), { 0: { 101: 1, 102: 1, 103: 1 } });
      return s;
    };
    const plain = run(null, 0, 3);
    expect(plain.results!.happy).toEqual(['Aisyah', 'Farid', 'Hadi']);
    expect(plain.results!.favours.map((f) => f.customer)).toEqual(['Aisyah']);
    expect(plain.players[0].favours).toHaveLength(1);
    expect(DICE_NO_FAVOURS.includes(plain.players[0].favours[0])).toBe(false);
    // a part order draws none: the first complete order of the day is Farid's
    expect(run(null, 0, 2).results!.favours.map((f) => f.customer)).toEqual(['Farid']);
    expect(run('charmer', 0, 3).results!.favours.map((f) => f.customer)).toEqual(['Aisyah', 'Farid']);
    // hand limits: 3, and 4 for a Charmer
    expect(run(null, 3, 3).results!.favours).toEqual([]);
    expect(run('charmer', 3, 3).results!.favours).toHaveLength(1);
    // with perks off there are no favour cards
    let core = table(['Aisyah'], [{ watermelon: [3, 3, 3] }, {}]);
    core = price(offer(core, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 3]] }), { 0: { 101: 1 } });
    expect(core.results!.favours).toEqual([]);
  });
  it('Sharp Ears: once a day, $2 on a sale to a walk-in ($1 at 2 stalls), part order or whole', () => {
    const run = (n: number) => {
      const racks: Dice[] = [{ watermelon: [3, 3], apple: [5], grape: [3] }, ...new Array<Dice>(n - 1).fill({})];
      let s = table(['Aisyah', 'Farid', 'Hadi'], racks, {}, (x) => { x.players[0].trait = 'earful'; });
      s = price(offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [102, 'apple', 5], [103, 'grape', 3]] }), { 0: { 101: 1, 102: 1, 103: 1 } });
      return s;
    };
    const three = run(3);
    // the regular (Aisyah) is not a walk-in; Farid is the first walk-in sold to, Hadi the second
    expect(three.results!.earful).toEqual([{ player: 0, customer: 'Farid', tip: 2 }]);
    expect(three.players[0].cash).toBe(15);
    expect(run(2).results!.earful).toEqual([{ player: 0, customer: 'Farid', tip: 1 }]);
  });
  it('Sharp Ears with walk-ins face down while stalls buy (PLAN-147): only a walk-in the stall itself has looked at tips it', () => {
    const run = (seen: Record<number, number[]>) => {
      const racks: Dice[] = [{ watermelon: [3, 3], apple: [5], grape: [3] }, {}, {}];
      let s = table(['Aisyah', 'Farid', 'Hadi'], racks, { diceRules: { ...SETUP_A, walkInsDown: true } }, (x) => {
        x.players[0].trait = 'earful';
        // Face down for everyone, but for the stalls named here (an evening peek or Gossip the day before).
        for (const c of x.queue) c.seenBy = seen[c.id] ?? [];
      });
      s = price(offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [102, 'apple', 5], [103, 'grape', 3]] }), { 0: { 101: 1, 102: 1, 103: 1 } });
      return s;
    };
    // It sells to both walk-ins. It had looked at neither: the cards turning face up when buying ends is not a look.
    const none = run({});
    expect(none.results!.rush!.filter((r) => r.winner === 0).length).toBe(3);
    expect(none.results!.earful ?? []).toEqual([]);
    expect(none.players[0].cash).toBe(13);
    // It had looked at Hadi (the second walk-in): Hadi tips it, Farid does not.
    const hadi = run({ 103: [0] });
    expect(hadi.results!.earful).toEqual([{ player: 0, customer: 'Hadi', tip: 2 }]);
    expect(hadi.players[0].cash).toBe(15);
    // A rival's look is not its own.
    expect(run({ 102: [1], 103: [2] }).results!.earful ?? []).toEqual([]);
  });
  it('an event guest gives its stars too', () => {
    let s = table(['Aisyah'], [{ grape: [3, 2] }, {}], {}, (x) => { x.event = event('superfood'); });
    const guest = servingCustomers(s).find((c) => c.guest)!;
    expect(guest.vp).toBe(1);
    s = price(offer(s, { 0: [[guest.id, 'grape', 3], [guest.id, 'grape', 2]] }), { 0: { [guest.id]: 10 } });
    expect(s.results!.rush![1]).toMatchObject({ name: 'Gym Club', guest: true, winner: 0, paid: 10, complete: true, vpAwarded: 1 });
    expect(s.players[0].cards).toEqual([{ name: 'Gym Club', vp: 1, day: 1, guest: true }]);
    expect(vpOf(s, 0)).toBe(1);
    // a guest is not a card of the deck: it never goes to the discard
    const done = finishReveal(s);
    expect(done.customerDiscard!.map((i) => customerCards(done.config)[i].name)).toEqual(['Aisyah']);
  });
});

describe('Dice Market 2.0: Pasar Malam', () => {
  it('the hawker pays $3 for one die of each fruit a stall offered and did not sell: its oldest such die', () => {
    let s = table(['Aisyah', 'Farid'], [{ watermelon: [3, 3, 3], apple: [6] }, { watermelon: [3, 2], apple: [5, 3], grape: [3] }], {}, (x) => { x.event = event('pasarMalam'); });
    s = offer(s, {
      0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 3]],
      1: [[101, 'watermelon', 3], [101, 'watermelon', 2], [102, 'apple', 5], [102, 'apple', 3]],
    });
    s = price(s, { 0: { 101: 21 }, 1: { 101: 1, 102: 10 } });
    // stall 0 sold all it offered; its apple was never offered. Stall 1 sold its apples and lost its watermelons.
    expect(s.results!.hawker).toEqual([{ player: 1, fruit: 'watermelon', price: 3, pos: 1 }]);
    expect(s.players.map((p) => p.cash)).toEqual([31, 23]);
    expect(rackOf(s, 0)).toEqual({ apple: [6] });
    expect(rackOf(s, 1)).toEqual({ grape: [3], watermelon: [3] });
    expect(s.results!.income).toEqual([21, 13]);
  });
  it('without the event nobody buys what is left', () => {
    let s = table(['Aisyah'], [{ watermelon: [3, 3] }, { watermelon: [3] }]);
    s = price(offer(s, { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3]], 1: [[101, 'watermelon', 3]] }), { 0: { 101: 5 }, 1: { 101: 1 } });
    expect(s.results!.hawker).toBeUndefined();
    expect(rackOf(s, 1)).toEqual({ watermelon: [3] });
  });
});

describe('Dice Market 2.0: the end', () => {
  const ended = (score: [number, number][]) => {
    const s = structuredClone(newGame(config(score.length, 1)));
    s.phase = 'over';
    score.forEach(([vp, cash], p) => { s.players[p].cards = vp ? [{ name: 'x', vp, day: 1 }] : []; s.players[p].cash = cash; s.players[p].stats.sold = 10 * p; });
    return s;
  };
  it('the most stars win, whatever the cash', () => {
    const s = ended([[5, 200], [6, 10], [2, 300]]);
    expect(ranking(s)).toEqual([1, 0, 2]);
    expect(winners(s)).toEqual([1]);
    expect(places(s)).toEqual([2, 1, 3]);
  });
  it('level on stars, the most cash wins; still level, the win is shared (fruit sold does not count)', () => {
    expect(winners(ended([[6, 40], [6, 41], [2, 300]]))).toEqual([1]);
    const tie = ended([[6, 40], [2, 300], [6, 40]]);
    expect(winners(tie)).toEqual([0, 2]);
    expect(places(tie)).toEqual([1, 3, 1]);
  });
  it('after day 7\'s rush the game is over; dice left on a rack are worth nothing', () => {
    const { end, mornings } = play(config(3, 44));
    expect(end.phase).toBe('over');
    expect(end.day).toBe(7);
    expect(mornings).toHaveLength(7);
    const before = end.players.map((p) => p.cash);
    expect(end.history![6].cash).toEqual(before);
  });
  it('a Dice Market game is not counted for the stall\'s records, only in the mode\'s own', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
    const end = play(config(3, 41)).end;
    const sum = finishGame(end, winners(end)[0]);
    expect(sum).not.toBeNull();
    expect(sum!.earned).toBe(0);
    expect(sum!.tiers).toEqual([]);
    const stats = JSON.parse(mem.get('fm.stats') ?? '{"played":0}') as { played: number };
    expect(stats.played ?? 0).toBe(0);
    // PLAN-155: it counts once in the Dice Market's own record (games, wins, best stars), and opening it again adds nothing
    const dice = JSON.parse(mem.get('fm.dice.stats') ?? '{}') as { played: number; wins: number; bestStars: number };
    expect(dice).toEqual({ played: 1, wins: 1, bestStars: starsOf(end, winners(end)[0]) });
    finishGame(end, winners(end)[0]);
    expect(JSON.parse(mem.get('fm.dice.stats') ?? '{}')).toEqual(dice);
  });
});

describe('Dice Market 2.0: whole games played by the computers', () => {
  const START = (s: GameState, p: number) => DICE_RULES.startCash + (s.players[p].trait === 'nestegg' ? DICE_RULES.nestEgg : 0);
  for (const n of [2, 3, 4, 5, 6]) {
    for (const full of [false, true]) {
      it(`${n} stalls${full ? ', perks, favour cards and upgrades on' : ''}: the game finishes and its totals agree`, () => {
        const c = config(n, 500 + n, full ? { core: false, upgrades: true, players: config(n, 1).players.map((p, i) => ({ ...p, avatar: ['🦊', '🐻', '🐷', '🦜', '🐸', '🐢'][i] })) } : {});
        const { end, phases, mornings, steps } = play(c);
        expect(end.phase).toBe('over');
        expect([...phases].sort()).toEqual(expect.arrayContaining(['bid', 'buy', 'morning', 'reveal', 'stall']));
        expect(end.history).toHaveLength(7);
        // cash: every dollar is accounted for
        end.players.forEach((pl, p) => {
          const topUps = mornings.reduce((a, m) => a + (m.dayTopUps?.[p] ?? 0), 0);
          expect(pl.cash).toBe(START(end, p) + topUps + pl.stats.earned - pl.stats.spent);
          expect(pl.cash).toBeGreaterThanOrEqual(0);
          expect(end.history!.reduce((a, h) => a + h.income[p], 0)).toBe(pl.stats.earned - (pl.stats.juiced ?? 0) * JUICE_VALUE);
        });
        // stars: what the rush awarded is what the stalls hold
        const rush = end.history!.flatMap((h) => h.rush ?? []);
        end.players.forEach((pl, p) => {
          const mine = rush.filter((r) => r.winner === p && r.complete);
          expect(pl.cards).toHaveLength(mine.length);
          expect(vpOf(end, p)).toBe(mine.reduce((a, r) => a + r.vpAwarded, 0));
        });
        for (const r of rush) {
          expect(r.offers.filter((o) => o.won)).toHaveLength(r.winner === null ? 0 : 1);
          if (!r.complete) expect(r.vpAwarded).toBe(0);
          for (const o of r.offers) { expect(o.ask).toBeGreaterThanOrEqual(1); expect(o.count).toBe(o.dice.length); }
        }
        expect(rush.some((r) => r.complete)).toBe(true);
        // dice: never negative, never more than a rack holds, and never made or lost outside a sale or the night
        let prev: GameState | null = null;
        for (const s of steps) {
          for (const f of FRUITS) {
            expect(s.market[f].every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
            s.players.forEach((pl, p) => {
              expect(pl.stock[f].every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
              expect(freeDice(s, p)[f].every((x) => x >= 0)).toBe(true);
            });
          }
          s.players.forEach((pl) => expect(count(pl.stock)).toBeLessThanOrEqual(shelfSize(pl, s.config)));
          // a stall with nothing left to place is shown as passed at once, not when its turn comes round
          if (s.phase === 'stall') s.players.forEach((_, p) => { if (!canPlaceAny(s, p)) expect(s.offerPassed![p]).toBe(true); });
          if (s.phase === 'bid') for (const seat of s.players.keys()) expect(publicView(s, seat).asks!.every((a, i) => i === seat || a === null || a.length === 0)).toBe(true);
          if (prev && prev.day === s.day) {
            const dice = (x: GameState) => total(x.market) + x.players.reduce((a, pl) => a + count(pl.stock), 0);
            const sold = (x: GameState) => x.players.reduce((a, pl) => a + pl.stats.sold, 0);
            expect(dice(s) - dice(prev)).toBe(sold(prev) - sold(s));
          }
          prev = s;
        }
        expect(winners(end).length).toBeGreaterThanOrEqual(1);
        expect(ranking(end)[0]).toBe(winners(end)[0]);
      });
    }
  }
  it('the same seed gives the same game', () => {
    const c = config(4, 99, { core: false, upgrades: true });
    expect(play(c).end).toEqual(play(c).end);
  });
  it('the computer only ever proposes legal moves, from a view that holds no rival price', () => {
    let s = newGame(config(4, 61, { core: false, upgrades: true }));
    let seen = 0;
    for (let i = 0; i < 4000 && s.phase !== 'over'; i++) {
      if (s.phase === 'morning') { s = beginBuying(s); continue; }
      if (s.phase === 'reveal') { s = finishReveal(s); continue; }
      if (s.phase === 'stall') {
        const p = activePlayer(s);
        const a = diceAction(s, p)!;
        if (a.kind === 'place') expect(canPlaceDie(s, p, a.customer, a.fruit, a.pos)).toBeNull();
        else expect(a.kind).toBe('passOffer');
        seen++;
      }
      if (s.phase === 'bid') {
        for (const p of s.players.keys()) {
          const a = diceAction(s, p);
          if (s.asks![p] !== null) { expect(a).toBeNull(); continue; }
          expect(a?.kind).toBe('asks');
          if (a?.kind === 'asks') expect(canSubmitAsks(s, p, a.asks)).toBeNull();
          // the same answer whether or not the rivals' prices are in the state it is given
          const blind = structuredClone(s);
          blind.asks = blind.asks!.map((x, k) => (k === p ? x : x === null ? null : []));
          expect(diceAction(blind, p)).toEqual(a);
        }
      }
      s = aiStep(s)!;
    }
    expect(s.phase).toBe('over');
    expect(seen).toBeGreaterThan(20);
  });
  it('a view made for a stall hides the decks\' order and the fronts of tomorrow\'s face-down walk-ins', () => {
    const s = newGame(config(4, 8));
    const v = publicView(s, 0);
    // the deck list also holds the cards still face down for this stall, so its contents cannot name them
    const cards = customerCards(s.config);
    const down = s.nextQueue.map((c) => cards.findIndex((x) => x.name === c.name));
    expect(down.length).toBeGreaterThan(0);
    expect(v.customerDeck).toEqual([...s.customerDeck, ...down].sort((a, b) => a - b));
    expect(v.rng).toBe(0);
    // a back names its fruit kinds in the fixed order of the fruits, never the card's printed order (which would
    // narrow which card it is: every two-fruit back has cards printed either way round)
    let two = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = newGame(config(6, seed, { diceRules: { walkInsDown: true } }));
      const w = publicView(g, 0);
      [...g.queue, ...g.nextQueue].forEach((c, i) => {
        const back = [...w.queue, ...w.nextQueue][i];
        expect(back.name).toBe('');
        expect(back.wants.map((x) => x.fruit)).toEqual(FRUITS.filter((f) => c.wants.some((x) => x.fruit === f)));
        expect(back.original).toEqual(back.wants);
        if (c.wants.length > 1 && FRUITS.indexOf(c.wants[0].fruit) > FRUITS.indexOf(c.wants[1].fruit)) two++;
      });
    }
    expect(two).toBeGreaterThan(0);
    expect(s.rng).not.toBe(0);
    expect(v.farmerDeck).toEqual([...s.farmerDeck].sort((a, b) => a - b));
    expect(v.eventDeck).toEqual([...s.eventDeck].sort((a, b) => a - b));
    // today's walk-ins are face up; tomorrow's show only the fruit kinds on their backs
    expect(v.queue).toEqual(s.queue);
    v.nextQueue.forEach((c, i) => {
      expect(c.name).toBe('');
      expect(c.vp).toBeUndefined();
      expect(c.pref).toBeUndefined();
      expect(c.wants.map((w) => w.fruit)).toEqual(s.nextQueue[i].wants.map((w) => w.fruit));
      expect(c.wants.every((w) => w.qty === 0 && w.max === 0)).toBe(true);
    });
    expect(v.nextForecast).toEqual(s.nextForecast);
    // every rack is open
    v.players.forEach((pl, i) => expect(pl.stock).toEqual(s.players[i].stock));
  });
});

describe('PLAN-148: nothing stays at the Wholesale Market overnight', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  /** The game's own rules (no set-up of this file). */
  const shipped = (n: number, seed: number, over: Partial<GameConfig> = {}) => config(n, seed, { ...over, diceRules: undefined });
  /** The game's own rules with the one switch back: dice stay at the market, as before PLAN-148. */
  const carry = (n: number, seed: number, over: Partial<GameConfig> = {}) => ({ ...shipped(n, seed, over), diceRules: { marketCarry: true } });
  const noLorry = (x: GameState) => {
    x.nextFarmer = { ...FARMER_CARDS[0], table: Object.fromEntries([2, 3, 4, 5, 6].map((k) => [k, { grape: 0, watermelon: 0, apple: 0, mango: 0 }])) as typeof FARMER_CARDS[0]['table'] };
  };

  it('the switch is off in the game, on in this file\'s older set-up, and a game may turn it back on', () => {
    expect(DICE_RULES.marketCarry).toBe(false);
    expect(diceRules(shipped(3, 1)).marketCarry).toBe(false);
    expect(diceRules(config(3, 1)).marketCarry).toBe(true);
    expect(diceRules(carry(3, 1))).toEqual({ ...DICE_RULES, marketCarry: true });
  });
  for (const n of [2, 3, 4, 5, 6]) {
    it(`${n} stalls: every morning's market is that day's delivery and nothing else, though dice were left the evening before`, () => {
      let left = 0;
      for (const seed of [1, 2, 3]) {
        const g = play(shipped(n, 40 + seed));
        expect(g.end.phase).toBe('over');
        expect(g.mornings).toHaveLength(7);
        g.steps.forEach((s, i) => {
          const before = g.steps[i - 1];
          if (s.phase !== 'morning' || !before) return;
          // the evening before, dice nobody bought were still there ...
          left += total(before.market);
          // PLAN-149, the one exception: on a Lorry Breakdown no lorry comes and yesterday's dice are still there, one
          // step older (tests/dice-plan149.test.ts)
          if (s.event?.noDelivery) {
            for (const f of FRUITS) s.market[f].forEach((x, pos) => expect(x, `seed ${seed} day ${s.day} ${f} ${pos}`).toBe(before.market[f][pos + 1] ?? 0));
            return;
          }
          // ... and this morning the market holds what the lorry brought today, fruit by fruit, where a lorry puts it
          for (const f of FRUITS) {
            expect(count(s.market, f), `seed ${seed} day ${s.day} ${f}`).toBe(s.delivery[f] ?? 0);
            // (PLAN-149, Mango Windfall: its extra mangoes come ripe, beside the lorry's green ones)
            expect(s.market[f].filter((x) => x > 0).length).toBeLessThanOrEqual(s.deliveryRipe?.[f] ? 2 : 1);
          }
          // Soft dice never stand at the market now: a lorry brings Fresh, Okay (the Seconds Lorry) or green dice
          for (const f of FRUITS) expect(s.market[f][0]).toBe(0);
        });
      }
      expect(left).toBeGreaterThan(0);
    });
    it(`${n} stalls: until the first night the game is the same as with the dice staying, and the next morning differs in the market alone`, () => {
      const a = play(shipped(n, 60 + n));
      const b = play(carry(n, 60 + n));
      const bare = (s: GameState) => { const { config: _c, market: _m, ...rest } = s; return rest; };
      const day2 = a.steps.findIndex((s) => s.day === 2);
      expect(day2).toBeGreaterThan(0);
      expect(b.steps.findIndex((s) => s.day === 2)).toBe(day2);
      for (let i = 0; i < day2; i++) expect({ ...a.steps[i], config: null }).toEqual({ ...b.steps[i], config: null });
      const [ma, mb] = [a.steps[day2], b.steps[day2]];
      expect(ma.phase).toBe('morning');
      // cash, racks, customers, the lorry, the event, the buying order, the log: all as they were
      expect(bare(ma)).toEqual(bare(mb));
      // the market: today's delivery in both, and with the older rule yesterday's dice under it, a day older
      const yesterday = a.steps[day2 - 1].market;
      const heat = a.steps[day2 - 1].event?.ageExtra ?? 0;
      for (const f of FRUITS) {
        // PLAN-149: on a Lorry Breakdown nothing is delivered and the game's own rule keeps yesterday's dice, one step
        // older (the older rule ages them with the night's event, as ever)
        if (ma.event?.noDelivery) {
          ma.market[f].forEach((x, pos) => expect(x, `${f} ${pos}`).toBe(yesterday[f][pos + 1] ?? 0));
          mb.market[f].forEach((x, pos) => expect(x, `${f} ${pos}`).toBe(yesterday[f][pos + 1 + heat] ?? 0));
          continue;
        }
        expect(count(ma.market, f)).toBe(ma.delivery[f] ?? 0);
        mb.market[f].forEach((x, pos) => expect(x - ma.market[f][pos], `${f} ${pos}`).toBe(yesterday[f][pos + 1 + heat] ?? 0));
      }
    });
  }
  it('a Monsoon keeps the racks as they are but not the market; a Heatwave clears it like any night', () => {
    const night = (id: EventId, rules: GameConfig['diceRules']) => {
      const s = table(['Aisyah'], [{ apple: [6] }, {}], { events: false, diceRules: rules }, (x) => {
        x.market = emptyStock(true); x.market.apple[5] = 2; x.market.watermelon[1] = 1; x.market.mango[4] = 3; x.event = event(id); noLorry(x);
      });
      return nextMorning(offer(s, {}));
    };
    for (const id of ['monsoon', 'heatwave', 'festival'] as const) {
      const off = night(id, { marketCarry: false });
      expect(total(off.market), id).toBe(0);
      expect(off.day).toBe(2);
      expect(total(night(id, { marketCarry: true }).market), id).toBeGreaterThan(0);
    }
    expect(rackOf(night('monsoon', { marketCarry: false }), 0)).toEqual({ apple: [6] });
    expect(rackOf(night('heatwave', { marketCarry: false }), 0)).toEqual({ apple: [4] });
  });
  it('nothing else is changed: the loads, the costs, the cash, the buying limit and the customers of a new game', () => {
    for (const n of [2, 4, 6]) {
      const a = newGame(shipped(n, 9));
      const b = newGame(carry(n, 9));
      expect({ ...a, config: null }).toEqual({ ...b, config: null });
      const { marketCarry: _a, ...ra } = diceRules(a.config);
      const { marketCarry: _b, ...rb } = diceRules(b.config);
      expect(ra).toEqual(rb);
      for (const f of FRUITS) expect(a.market[f].map((_, pos) => marketCost(a, f, pos))).toEqual(b.market[f].map((_, pos) => marketCost(b, f, pos)));
    }
  });
  it('the standard game still keeps its unsold fruit at the market overnight', () => {
    const g = play(config(3, 4, { dice: undefined, diceRules: undefined, days: 3 }));
    const i = g.steps.findIndex((s) => s.day === 2);
    expect(total(g.steps[i - 1].market)).toBeGreaterThan(0);
    expect(total(g.steps[i].market)).toBeGreaterThan(FRUITS.reduce((a, f) => a + (g.steps[i].delivery[f] ?? 0), 0));
  });
  // With both switches of PLAN-147 and PLAN-148 back (walk-ins face up from the morning, dice staying at the market)
  // the game is the live game 1.41.0. The values were taken from an export of that code (commit 5461487), with the
  // same seeds and seats: each stall's cash and stars at the end, and a fingerprint of the whole final state (every
  // field but the set-up and the mode's version number).
  // (Until the computers learned to read card backs these five games were pinned with `marketCarry` alone, against
  // commit 6fad655. With walk-ins face down the computers now buy from the backs, so those games are no longer the
  // same; the comparison that holds, and the stronger one, is with the live game on its own two switches.)
  const live = (n: number, seed: number, over: Partial<GameConfig> = {}) => ({ ...shipped(n, seed, over), diceRules: { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 } });
  // rules 21 (PLAN-171): re-recorded. The grape replaced the blueberry and the grape and watermelon lives and lorries
  // swapped, so the 1.41.0 games themselves can no longer be replayed; these are the same set-ups (both switches back)
  // under the new fruit.
  const BEFORE: [number, number, boolean, number[], number[], string][] = [
    [4, 99, true, [27, 42, 13, 54], [10, 13, 8, 14], 'ffb93e2e3f18b6d7'],
    [3, 7, false, [9, 29, 12], [13, 8, 6], '002f219378164961'],
    [2, 5, true, [81, 40], [10, 10], 'd2ce0d8aec992a89'],
    [6, 31, true, [35, 26, 22, 54, 43, 21], [7, 15, 6, 16, 15, 4], '533e36b94ce565b3'],
    [5, 12, false, [42, 13, 27, 33, 9], [13, 9, 11, 12, 11], '15bee99c685f2c41'],
  ];
  for (const [n, seed, full, cash, vp, hash] of BEFORE) {
    it(`with both switches back, ${n} stalls, seed ${seed}: the same game as the live 1.41.0 to the last field`, () => {
      const { end } = play(live(n, seed, full ? { core: false, upgrades: true } : {}));
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion: _version, ...rest } = end;
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
      // and each switch on its own, and the game's own rule, play another game from the same seed
      for (const other of [carry(n, seed, full ? { core: false, upgrades: true } : {}), shipped(n, seed, full ? { core: false, upgrades: true } : {})]) {
        const now = play(other).end;
        expect(now.phase).toBe('over');
        expect(JSON.stringify({ ...now, config: null })).not.toBe(JSON.stringify({ ...end, config: null }));
      }
    });
  }
});

describe('Dice Market 2.0: a game saved under the trial\'s rules', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const mem = new Map<string, string>();
  const store = () => {
    mem.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) });
    consumeSaveNotice();
  };
  const person = (c: GameConfig): GameConfig => ({ ...c, players: c.players.map((p, i) => (i === 0 ? { ...p, kind: 'human' as const } : p)) });
  /** A game as the trial saved it: no version mark, none of the new fields. */
  const trial = (s: GameState): GameState => {
    const old = structuredClone(s);
    delete old.diceVersion; delete old.placements; delete old.offerPassed; delete old.asks; delete old.customerDiscard;
    old.players.forEach((p) => { delete p.cards; });
    return old;
  };
  // PLAN-154: a Dice Market game has its own slot.
  const save = (g: GameState) => mem.set(slotKey(g.config.dice ? 'dice' : 'play'), JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: g }));
  it('is recognised: in progress and without the 2.0 mark', () => {
    const now = beginBuying(newGame(person(config(3, 7))));
    expect(staleDiceGame(now)).toBe(false);
    expect(staleDiceGame(trial(now))).toBe(true);
    expect(staleDiceGame({ ...trial(now), phase: 'over' })).toBe(false);
    expect(staleDiceGame(newGame(person(config(3, 7, { dice: undefined }))))).toBe(false);
  });
  it('in progress, it is dropped cleanly when the app loads it, with a notice', () => {
    store();
    save(trial(beginBuying(newGame(person(config(3, 7))))));
    expect(loadGame('dice')).toBeNull();
    expect(mem.has(slotKey('dice'))).toBe(false);
    expect(consumeSaveNotice()).toMatch(/older rules/);
  });
  it('a Dice Market 2.0 game, a finished trial game and a standard game still load', () => {
    store();
    const now = beginBuying(newGame(person(config(3, 7))));
    save(now);
    expect(loadGame('dice')).toEqual(now);
    const finished = { ...trial(now), phase: 'over' as const };
    save(finished);
    const back = loadGame('dice');
    expect(back).toEqual(finished);
    // a finished trial game still ranks (no stars anywhere: by cash)
    expect(winners(back!).length).toBeGreaterThanOrEqual(1);
    const std = beginBuying(newGame(person(config(3, 7, { dice: undefined }))));
    save(std);
    expect(loadGame('play')).toEqual(std);
    expect(consumeSaveNotice()).toBeNull();
  });
});
