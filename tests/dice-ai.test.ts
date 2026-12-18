// Dice Market 2.0: the computer players (src/engine/ai.ts). They may only make legal moves, and may only use what
// every stall can see: a rival's price before the reveal, a rival's dice it has not placed (PLAN-145, hidden racks:
// but for what it bought today), the front of a face-down card, a deck's order and the random seed must never change
// what they do. Easy, Normal and Hard see the same and differ in skill only. The
// trading styles (DICE_PROFILES) are for balance simulations: a seat without one plays as the app's seats do.
import { describe, expect, it } from 'vitest';
import { DICE_LEVEL, DICE_PROFILES, DICE_PROFILE_IDS, aiStep, autoplay, diceAction, dicePool, dicePurchase, diceWish, pickUpgrade } from '../src/engine/ai';
import { DICE_CUSTOMER_CARDS, FRUITS, prefOf, type CustomerCard, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149A, farmerCards, DICE_BEFORE_149B, DICE_BEFORE_150, DICE_BEFORE_151, DICE_RULES, activePlayer, beginBuying, boughtStock, buy, buyCost, buyLimit, canBuy, canPassOffer, canPlaceDie, canSubmitAsks, canSubmitPrices, cardPrice, cardVp, count, diceRules, emptyStock,
  finishReveal, fruitPriceMax, fruitPricingOn, maxAsk, minAsk, newGame, offerAt, offerCustomers, placeDie, passOffer, placedBy, priceFruits, publicView, rackHidden, rowCustomer, customerCards, shelfSize, vpOf,
  type Customer, type DiceOverrides, type DiceProfile, type FruitPrices, type GameConfig, type GameState, type Level,
} from '../src/engine/game';
import { useDiceAiBefore153 } from './diceAiBefore153';
import { DICE_STARS } from './diceStars';

// PLAN-145: the four set-ups of the two new switches. D is the game's own rule (DICE_RULES) and what `config` gives;
// A is the rule before PLAN-145 (open racks, one asking price per customer), which the tests of that rule name.
const SETUPS: Record<'A' | 'B' | 'C' | 'D', DiceOverrides> = {
  A: { hiddenRacks: false, fruitPricing: false, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 },
  B: { hiddenRacks: true, fruitPricing: false, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 },
  C: { hiddenRacks: false, fruitPricing: true, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 },
  D: { hiddenRacks: true, fruitPricing: true },
};
const SETUP_A = { diceRules: SETUPS.A };
const LEVELS: Level[] = ['normal', 'hard', 'easy'];
const config = (n: number, seed: number, over: Partial<GameConfig> = {}, profiles: (DiceProfile | undefined)[] = [], levels: Level[] = LEVELS): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: levels[i % levels.length], avatar: 'a', ...(profiles[i] ? { diceProfile: profiles[i] } : {}) })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-150: this file tests release 1.42.0's Offer step and rush (tests/dice-plan150.test.ts has the new ones)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_150, ...DICE_BEFORE_151, ...over.diceRules },
});

type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
function customer(id: number, name: string, n: number, walkIn = false): Customer {
  const card = DICE_CUSTOMER_CARDS.find((c) => c.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(DICE_STARS, card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}
/** A day-1 table at the Offer step: these customers (ids 101, 102, ...), these racks, the buying order 0, 1, 2, ... */
function table(names: string[], racks: Dice[], levels: Level[], profiles: (DiceProfile | undefined)[] = [], tweak?: (s: GameState) => void, over: Partial<GameConfig> = SETUP_A): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over, profiles, levels))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(101, names[0], n);
  s.queue = names.slice(1).map((nm, i) => customer(102 + i, nm, n, true));
  racks.forEach((d, p) => setRack(s, p, d));
  tweak?.(s);
  for (let i = 0; i < n; i++) { s.players[activePlayer(s)].cash = 0; s = aiStep(s)!; }
  expect(s.phase).toBe('stall');
  return s;
}
/** Every stall places what these lists say (customer id, fruit, die number), in turn, then everyone passes. */
function offer(s: GameState, by: [number, number, FruitId, number][]): GameState {
  let left = [...by];
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const k = left.findIndex((x) => x[0] === p);
    if (k < 0) { s = passOffer(s, p); continue; }
    const [, c, f, n] = left[k];
    left = left.filter((_, j) => j !== k);
    s = placeDie(s, p, c, f, n - 1);
  }
  expect(left).toEqual([]);
  return s;
}

/** Moves every die of a rival of stall `p` that is neither placed on a customer nor bought today to another space of
 *  its rack (in place), and changes a rival's shaded fruit. How many dice each stall holds stays as it was. */
function scrambleRacks(s: GameState, p: number) {
  s.players.forEach((pl, r) => {
    if (r === p) return;
    // What stall p may know of this rack: the dice standing on customers and the dice bought today.
    const bought = boughtStock(pl);
    const known = emptyStock(true);
    for (const f of FRUITS) known[f] = pl.stock[f].map((_, pos) => Math.max(bought[f][pos], placedBy(s, r).filter((x) => x.fruit === f && x.pos === pos).length));
    // The rest goes somewhere else on the rack: any space where a further die would not pass for one bought today.
    const spaces = FRUITS.flatMap((f) => pl.stock[f].map((_, pos) => ({ f, pos }))).filter((x) => (pl.boughtFruit?.[x.f]?.[x.pos] ?? 0) <= known[x.f][x.pos]);
    const hidden = FRUITS.flatMap((f) => pl.stock[f].flatMap((k, pos) => Array.from({ length: k - known[f][pos] }, () => ({ f, pos }))));
    pl.stock = known;
    hidden.forEach((d, i) => {
      const from = spaces.findIndex((x) => x.f === d.f && x.pos === d.pos);
      const to = spaces[(from + 1 + i * 3 + r) % spaces.length];
      pl.stock[to.f][to.pos]++;
    });
    if (pl.shade) pl.shade = FRUITS[(FRUITS.indexOf(pl.shade) + 1) % FRUITS.length];
  });
}

/** A copy of the game in which everything stall `p` cannot see is different: rivals' prices (one per customer, or one
 *  per fruit), with hidden racks every rival die that is neither placed nor bought today (the number of dice stays:
 *  it is public) and a rival's shaded fruit, the order of every deck, the random seed, and the fronts of walk-ins
 *  still face down for it (the fruit kinds on their backs stay). */
function scramble(state: GameState, p: number): GameState {
  const s = structuredClone(state);
  if (s.phase === 'bid' && s.asks && fruitPricingOn(s.config)) {
    s.players.forEach((_, r) => {
      if (r === p || s.asks![r] === null) return;
      const set: FruitPrices = {};
      priceFruits(s, r).forEach((f, k) => { set[f] = Math.max(minAsk(s), 1 + ((fruitPriceMax(s, r, f) + k + r + (s.fruitAsks?.[r]?.[f] ?? 0)) % Math.max(1, fruitPriceMax(s, r, f)))); });
      (s.fruitAsks ??= s.players.map(() => null))[r] = set;
      s.asks![r] = offerCustomers(s, r).map((id) => ({ customer: id, price: offerAt(s, r, id, set).ask }));
    });
  } else if (s.phase === 'bid' && s.asks) {
    s.asks = s.asks.map((a, r) => (r === p || a === null ? a : offerCustomers(s, r).map((id, k) => ({ customer: id, price: Math.max(minAsk(s), (maxAsk(s, r, id) * (k + 1 + r)) % 7 || 1) }))));
  }
  if (rackHidden(s.config)) scrambleRacks(s, p);
  s.customerDeck.reverse();
  s.customerDiscard?.reverse();
  s.farmerDeck.reverse();
  s.eventDeck.reverse();
  s.favourDeck.reverse();
  s.rng = (s.rng * 31 + 12345) >>> 0;
  const other = (c: Customer): Customer => {
    if (!c.walkIn || c.seenBy?.includes(p)) return c;
    const wants = c.wants.map((w, i) => ({ ...w, qty: w.qty + 1 + i, max: w.max + 3 }));
    return { ...c, name: 'Somebody Else', wants, original: wants.map((w) => ({ ...w })), pref: c.pref === 'premium' ? 'bargain' : 'premium', vp: (c.vp ?? 1) % 3 + 1 };
  };
  s.queue = s.queue.map(other);
  s.nextQueue = s.nextQueue.map(other);
  return s;
}

/** Plays a game with the computers, checking each move before it is made. Returns the end and how many were checked. */
function audit(c: GameConfig, blind = true): { end: GameState; buys: number; places: number; asks: number } {
  let s = newGame(c);
  let buys = 0, places = 0, asks = 0;
  for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
    if (s.phase === 'morning') { s = beginBuying(s); continue; }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const p = activePlayer(s);
    if (s.phase === 'buy') {
      const die = dicePurchase(s, p);
      if (die) {
        expect(canBuy(s, p, die.f, die.pos)).toBeNull();
        expect(s.players[p].cash).toBeGreaterThanOrEqual(buyCost(s, p, die.f, die.pos));
        expect(s.players[p].boughtToday).toBeLessThan(buyLimit(s.players[p], s.config));
        expect(count(s.players[p].stock)).toBeLessThan(shelfSize(s.players[p], s.config));
        buys++;
      }
      if (blind) expect(dicePurchase(scramble(s, p), p)).toEqual(die);
    } else if (s.phase === 'stall') {
      const a = diceAction(s, p)!;
      if (a.kind === 'place') expect(canPlaceDie(s, p, a.customer, a.fruit, a.pos)).toBeNull();
      else { expect(a.kind).toBe('passOffer'); expect(canPassOffer(s, p)).toBeNull(); }
      if (blind) expect(diceAction(scramble(s, p), p)).toEqual(a);
      places++;
    } else if (s.phase === 'bid') {
      for (const q of s.players.keys()) {
        const a = diceAction(s, q);
        if (s.asks![q] !== null) { expect(a).toBeNull(); continue; }
        if (fruitPricingOn(s.config)) {
          // PLAN-145: one whole-dollar price for each fruit kind it placed, and for no other, within the range.
          expect(a?.kind).toBe('prices');
          const set = a?.kind === 'prices' ? a.prices : undefined;
          if (!set) throw new Error('expected unit prices');
          expect(canSubmitPrices(s, q, set)).toBeNull();
          expect(Object.keys(set).sort()).toEqual([...priceFruits(s, q)].sort());
          for (const f of priceFruits(s, q)) {
            expect(Number.isInteger(set[f])).toBe(true);
            expect(set[f]).toBeGreaterThanOrEqual(minAsk(s));
            expect(set[f]).toBeLessThanOrEqual(fruitPriceMax(s, q, f));
          }
          if (blind) expect(diceAction(scramble(s, q), q)).toEqual(a);
          asks++;
          continue;
        }
        expect(a?.kind).toBe('asks');
        if (a?.kind !== 'asks') continue;
        expect(canSubmitAsks(s, q, a.asks)).toBeNull();
        for (const x of a.asks) {
          expect(x.price).toBeGreaterThanOrEqual(minAsk(s));
          expect(x.price).toBeLessThanOrEqual(maxAsk(s, q, x.customer));
        }
        if (blind) expect(diceAction(scramble(s, q), q)).toEqual(a);
        asks++;
      }
    }
    const next = aiStep(s);
    if (!next) throw new Error(`stuck in ${s.phase}`);
    s = next;
  }
  expect(s.phase).toBe('over');
  return { end: s, buys, places, asks };
}

describe('Dice Market computers: legal moves, from public information only', () => {
  for (const n of [2, 4, 6]) {
    it(`${n} stalls, Easy, Normal and Hard: every purchase, placement and price is legal, and none depends on anything hidden`, () => {
      const r = audit(config(n, 40 + n));
      expect(r.buys).toBeGreaterThan(10 * n);
      expect(r.places).toBeGreaterThan(10 * n);
      expect(r.asks).toBeGreaterThan(3 * n);
    });
  }
  it('with perks, favour cards and upgrades on as well', () => {
    const r = audit(config(5, 77, { core: false, upgrades: true }));
    expect(r.buys).toBeGreaterThan(50);
  });
  it('an upgrade pick never depends on the game\'s hidden random state', () => {
    let seen = 0, picked = 0;
    for (const seed of [72, 73, 74]) {
      let s = newGame(config(5, seed, { core: false, upgrades: true }));
      for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
        if (s.phase === 'evening') for (const p of s.players.keys()) {
          const u = pickUpgrade(s, p);
          expect(pickUpgrade(scramble(s, p), p)).toBe(u);
          seen++;
          if (u) picked++;
        }
        s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      }
      expect(s.phase).toBe('over');
    }
    expect(seen).toBeGreaterThan(50);
    expect(picked).toBeGreaterThan(0);
  });
  it('every trading style plays whole games legally and blind to what is hidden', () => {
    const ids = DICE_PROFILE_IDS;
    expect(ids.length).toBeGreaterThanOrEqual(9);
    for (const need of ['aggressive', 'premium', 'discount', 'mango', 'diversifier', 'planner', 'adaptive', 'dollar', 'pauper']) expect(ids).toContain(need);
    for (let k = 0; k < ids.length; k += 3) {
      const r = audit(config(3, 500 + k, {}, ids.slice(k, k + 3), k % 2 ? ['hard'] : ['normal']));
      expect(r.places).toBeGreaterThan(20);
    }
  });
  it('simulation settings (prices, lorry loads, cash, stars) are honoured and the computers still play legally', () => {
    const over = { diceRules: { startCash: 6, topUp: 2, supplyMult: 1.5, supplyShift: { apple: -1 }, priceShift: { mango: -3, grape: 1 }, minAsk: 2, vp: { max: 5, mangoes: 3 } } };
    const r = audit(config(4, 9, over), false);
    expect(r.end.players.every((p) => p.cash >= 0)).toBe(true);
  });
  it('the same seed and seats give the same game, with or without styles', () => {
    const a = config(4, 321, {}, ['aggressive', 'planner', undefined, 'pauper']);
    expect(autoplay(newGame(a))).toEqual(autoplay(newGame(a)));
    // A style changes only what its own seat decides: the plain game is another game, but as repeatable.
    const b = config(4, 321);
    expect(autoplay(newGame(b))).toEqual(autoplay(newGame(b)));
  });
  it('a level is skill, never information: each level reads the same view and a seat without a style is plain', () => {
    expect(Object.keys(DICE_LEVEL).sort()).toEqual(['easy', 'hard', 'normal']);
    // No level's switches name anything hidden: they only turn public things on (tomorrow's regular, spare dice for
    // later days (PLAN-153), the backs of
    // tomorrow's walk-ins, how a card back is read (PLAN-148: from its fruit kinds and the printed deck), rivals' open
    // racks, the quantity rule, a price model built from public placements).
    expect(Object.keys(DICE_LEVEL.hard).sort()).toEqual(['ahead', 'backs', 'model', 'quantity', 'read', 'rivals', 'spec']);
    const c = config(3, 5);
    expect(c.players.every((p) => p.diceProfile === undefined)).toBe(true);
    expect(DICE_PROFILES.adaptive).toEqual({});
  });
});

// Aisyah: Everyday, 3 watermelons at $7 (1 star). Bala: Everyday, 2 grapes $5 and 1 watermelon $7 (2 stars).
describe('Dice Market computers: the Offer and Price steps', () => {
  it('alone on a customer, or with more dice than every rival, Normal and Hard ask the most they may', () => {
    for (const lv of ['normal', 'hard'] as Level[]) {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3], grape: [3, 3] }, { watermelon: [3, 3] }], [lv]);
      s = offer(s, [[0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 102, 'grape', 3]]);
      expect(s.phase).toBe('bid');
      const a = diceAction(s, 0);
      expect(a).toEqual({ kind: 'asks', asks: [{ customer: 101, price: maxAsk(s, 0, 101) }, { customer: 102, price: maxAsk(s, 0, 102) }] });
      // The rival has fewer dice and cannot win: whatever it asks, it is a legal price.
      const b = diceAction(s, 1);
      expect(b?.kind === 'asks' && canSubmitAsks(s, 1, b.asks)).toBeNull();
    }
  });
  it('level with a rival on dice, Normal and Hard come down from the top price; the dollar style asks the least everywhere', () => {
    for (const lv of ['normal', 'hard'] as Level[]) {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 3, 3] }, { grape: [3] }], [lv], [undefined, undefined, 'dollar']);
      s = offer(s, [[0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [2, 102, 'grape', 3]]);
      for (const p of [0, 1]) {
        const a = diceAction(s, p);
        const price = a?.kind === 'asks' ? a.asks[0].price : NaN;
        expect(price).toBeLessThan(maxAsk(s, p, 101));
        expect(price).toBeGreaterThanOrEqual(minAsk(s));
      }
      expect(diceAction(s, 2)).toEqual({ kind: 'asks', asks: [{ customer: 102, price: minAsk(s) }] });
    }
  });
  it('a price never depends on what a rival has secretly asked', () => {
    let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 3, 3] }], ['hard', 'normal']);
    s = offer(s, [[0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3]]);
    const mine = diceAction(s, 0);
    for (const price of [1, 5, 13, 21]) {
      const t = structuredClone(s);
      t.asks![1] = [{ customer: 101, price }];
      expect(diceAction(t, 0)).toEqual(mine);
    }
  });
  it('it goes for the most dice, and leaves a customer on whom a rival is already out of reach', () => {
    // Stall 0 can fill Aisyah's whole card: it places there and keeps adding.
    let s = table(['Aisyah'], [{ watermelon: [3, 3, 3] }, { watermelon: [3] }], ['normal']);
    for (let i = 0; i < 3; i++) {
      expect(activePlayer(s)).toBe(0);
      const a = diceAction(s, 0);
      expect(a).toEqual({ kind: 'place', customer: 101, fruit: 'watermelon', pos: 2 });
      s = placeDie(s, 0, 101, 'watermelon', 2);
      if (activePlayer(s) === 1 && s.phase === 'stall') {
        // Stall 1 holds one watermelon against two or three: it cannot reach, and passes rather than waste the die.
        if (placedBy(s, 0, 101).length >= 2) expect(diceAction(s, 1)).toEqual({ kind: 'passOffer' });
        s = passOffer(s, 1);
      }
    }
    expect(placedBy(s, 0, 101).length).toBe(3);
  });
  it('on the last day nothing is held back: every die that can be placed is worth placing', () => {
    const s = table(['Aisyah', 'Bala'], [{ watermelon: [3], grape: [3] }, {}], ['hard']);
    s.day = s.config.days;
    const a = diceAction(s, 0);
    expect(a?.kind).toBe('place');
  });
});

// PLAN-145, one price per fruit (the game's own rule). As above: Aisyah pays $7 a watermelon, Bala $5 a grape and
// $7 a watermelon.
describe('Dice Market computers: one price per fruit (PLAN-145)', () => {
  const D = {};
  const prices = (s: GameState, p: number): FruitPrices => {
    const a = diceAction(s, p);
    const set = a?.kind === 'prices' ? a.prices : undefined;
    if (!set) throw new Error('expected unit prices');
    expect(canSubmitPrices(s, p, set)).toBeNull();
    return set;
  };
  const level3: [number, number, FruitId, number][] = [[0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3]];
  it('the old asking prices are not offered: a computer sends unit prices, one for each fruit kind it placed', () => {
    let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3], grape: [3, 3] }, { watermelon: [3, 3] }], ['normal'], [], undefined, D);
    s = offer(s, [[0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 102, 'grape', 3]]);
    expect(s.phase).toBe('bid');
    expect(Object.keys(prices(s, 0)).sort()).toEqual(['grape', 'watermelon']);
    expect(Object.keys(prices(s, 1))).toEqual(['watermelon']);
  });
  it('with more dice than every rival on its customers, Normal and Hard ask each fruit\'s top price', () => {
    for (const lv of ['normal', 'hard'] as Level[]) {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3], grape: [3, 3] }, { watermelon: [3, 3] }], [lv], [], undefined, D);
      s = offer(s, [[0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [1, 101, 'watermelon', 3], [0, 102, 'grape', 3]]);
      expect(prices(s, 0)).toEqual({ grape: 5, watermelon: 7 });
    }
  });
  it('level with a rival on dice, Normal and Hard come down from the top price; the dollar style asks $1 for everything', () => {
    for (const lv of ['normal', 'hard'] as Level[]) {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 3, 3] }, { grape: [3] }], [lv], [undefined, undefined, 'dollar'], undefined, D);
      s = offer(s, [...level3, [2, 102, 'grape', 3]]);
      for (const p of [0, 1]) {
        expect(prices(s, p).watermelon).toBeLessThan(fruitPriceMax(s, p, 'watermelon'));
        expect(prices(s, p).watermelon).toBeGreaterThanOrEqual(minAsk(s));
      }
      expect(prices(s, 2)).toEqual({ grape: minAsk(s) });
    }
  });
  it('one price for a fruit is a trade: the more of it stands unopposed elsewhere, the less it comes down for a contested customer', () => {
    // Stall 0 is level with stall 1 on Aisyah (three watermelons each). Alone, it prices to win her. With three more
    // watermelons standing alone on a second Aisyah, a low price gives those away as well.
    const run = (lv: Level, more: boolean): number => {
      let s = table(more ? ['Aisyah', 'Aisyah'] : ['Aisyah'], [{ watermelon: more ? [3, 3, 3, 3, 3, 3] : [3, 3, 3] }, { watermelon: [3, 3, 3] }], [lv], [], undefined, D);
      s = offer(s, [...level3, ...(more ? ([[0, 102, 'watermelon', 3], [0, 102, 'watermelon', 3], [0, 102, 'watermelon', 3]] as [number, number, FruitId, number][]) : [])]);
      return prices(s, 0).watermelon ?? NaN;
    };
    for (const lv of ['normal', 'hard'] as Level[]) {
      expect(run(lv, false)).toBeLessThan(7);
      expect(run(lv, true)).toBeGreaterThan(run(lv, false));
    }
  });
  it('a price above what a customer pays takes those dice out: it is chosen only when the dearer customers are worth it', () => {
    // Stall 0 stands alone: three watermelons on Aisyah ($7 each) and one on Bala, a part order with no star.
    const run = (lv: Level, bala: number): GameState => {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3, 3] }, {}], [lv], [], (g) => { for (const w of g.queue[0].wants) if (w.fruit === 'watermelon') w.max = bala; }, D);
      s = offer(s, [[0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [0, 101, 'watermelon', 3], [0, 102, 'watermelon', 3]]);
      expect(cardPrice(s, rowCustomer(s, 102)!, 'watermelon')).toBe(bala);
      return s;
    };
    for (const lv of ['normal', 'hard'] as Level[]) {
      // Bala pays $6: $6 for all four dice ($24) beats $7 for three ($21).
      const near = run(lv, 6);
      expect(prices(near, 0)).toEqual({ watermelon: 6 });
      expect(offerAt(near, 0, 102, prices(near, 0)).out).toEqual([]);
      // Bala pays $1: $7 for Aisyah's three, and the die on Bala goes back to the rack.
      const far = run(lv, 1);
      expect(prices(far, 0)).toEqual({ watermelon: 7 });
      expect(offerAt(far, 0, 102, prices(far, 0)).out).toEqual([{ fruit: 'watermelon', pos: 2 }]);
    }
  });
  it('the styles lean as they do on asking prices: aggressive and discount lower, premium not lower, the pauper at most half', () => {
    const run = (profile: DiceProfile | undefined): number => {
      let s = table(['Aisyah', 'Aisyah'], [{ watermelon: [3, 3, 3, 3, 3, 3] }, { watermelon: [3, 3, 3] }], ['hard'], [profile], undefined, D);
      s = offer(s, [...level3, [0, 102, 'watermelon', 3], [0, 102, 'watermelon', 3], [0, 102, 'watermelon', 3]]);
      return prices(s, 0).watermelon ?? NaN;
    };
    const plain = run(undefined);
    expect(run('aggressive')).toBeLessThan(plain);
    expect(run('discount')).toBeLessThan(plain);
    expect(run('premium')).toBeGreaterThanOrEqual(plain);
    expect(run('premium')).toBeGreaterThanOrEqual(4);
    expect(run('pauper')).toBeLessThanOrEqual(3);
    expect(run('dollar')).toBe(1);
  });
  it('a price never depends on what a rival has secretly set', () => {
    let s = table(['Aisyah', 'Bala'], [{ watermelon: [3, 3, 3] }, { watermelon: [3, 3, 3] }], ['hard', 'normal'], [], undefined, D);
    s = offer(s, level3);
    const mine = diceAction(s, 0);
    for (const price of [1, 2, 3, 5]) {
      const t = structuredClone(s);
      t.fruitAsks![1] = { watermelon: price };
      t.asks![1] = [{ customer: 101, price: offerAt(t, 1, 101, { watermelon: price }).ask }];
      expect(diceAction(t, 0)).toEqual(mine);
    }
  });
});

// PLAN-145, hidden racks: a rival's dice are out of sight until it places them, but for what it bought today.
describe('Dice Market computers: hidden racks (PLAN-145)', () => {
  it('with open racks the computers do read rivals\' dice (moving them changes some decisions); with hidden racks never', () => {
    // The same games under both rules. The audit above compares every decision with the scrambled copy when racks
    // are hidden; here the same scrambling of rivals' older, unplaced dice is shown to matter when racks are open.
    const changed = (rules: DiceOverrides): number => {
      let s = newGame(config(4, 61, { diceRules: rules }, [], ['hard', 'normal']));
      let k = 0;
      for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
        if (s.phase === 'stall' || s.phase === 'buy') {
          const p = activePlayer(s);
          const t = structuredClone(s);
          scrambleRacks(t, p);
          const same = s.phase === 'buy' ? JSON.stringify(dicePurchase(t, p)) === JSON.stringify(dicePurchase(s, p)) : JSON.stringify(diceAction(t, p)) === JSON.stringify(diceAction(s, p));
          if (!same) k++;
        }
        s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
      }
      expect(s.phase).toBe('over');
      return k;
    };
    expect(changed(SETUPS.C)).toBeGreaterThan(0);
    expect(changed(SETUPS.A)).toBeGreaterThan(0);
    expect(changed(SETUPS.D)).toBe(0);
    expect(changed(SETUPS.B)).toBe(0);
  });
  it('the scrambled copy really moves the rivals\' unseen dice, and keeps how many each holds', () => {
    let s = newGame(config(4, 44));
    let moved = 0, seen = 0;
    for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
      if (s.phase === 'stall' || s.phase === 'buy') {
        const p = activePlayer(s);
        const t = scramble(s, p);
        t.players.forEach((pl, r) => {
          expect(count(pl.stock)).toBe(count(s.players[r].stock));
          if (r === p) expect(pl.stock).toEqual(s.players[r].stock);
          else if (JSON.stringify(pl.stock) !== JSON.stringify(s.players[r].stock)) moved++;
        });
        seen++;
      }
      s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
    }
    expect(seen).toBeGreaterThan(100);
    expect(moved).toBeGreaterThan(seen / 2);
  });
});

describe('Dice Market computers: the four set-ups of PLAN-145 (A: neither change, B: hidden racks, C: one price per fruit, D: both)', () => {
  const ids = DICE_PROFILE_IDS;
  for (const [name, rules] of Object.entries(SETUPS)) {
    for (const n of [2, 4, 6]) {
      it(`set-up ${name}, ${n} stalls, perks, favour cards and upgrades on, every style in turn: legal moves, blind to rivals' unplaced dice and prices`, () => {
        // Enough games for every style to sit at this table size.
        for (let g = 0; g * n < ids.length; g++) {
          const r = audit(config(n, 700 + 10 * n + g, { core: false, upgrades: true, diceRules: rules }, ids.slice(g * n, g * n + n), g % 2 ? ['hard', 'normal', 'easy'] : ['normal', 'easy', 'hard']));
          expect(r.places).toBeGreaterThan(10 * n);
          expect(r.asks).toBeGreaterThan(3 * n);
          expect(r.end.players.every((p) => p.cash >= 0)).toBe(true);
        }
      });
    }
    it(`set-up ${name}: plain computer-only games finish at every table size, and the same seed gives the same game`, () => {
      for (const n of [2, 3, 4, 5, 6]) {
        const c = config(n, 800 + n, { diceRules: rules });
        const end = autoplay(newGame(c));
        expect(end.phase).toBe('over');
        expect(end.day).toBe(7);
        expect(autoplay(newGame(c))).toEqual(end);
      }
    });
  }
});

describe('Dice Market computers: buying', () => {
  const buying = (levels: Level[], tweak: (s: GameState) => void): GameState => {
    const s = structuredClone(beginBuying(newGame(config(2, 3, {}, [], levels))));
    s.order = [0, 1];
    s.turn = 0;
    s.event = null;
    s.forecast = customer(101, 'Aisyah', 2);
    s.queue = [];
    s.nextForecast = null;
    s.nextQueue = [];
    s.market = emptyStock(true);
    tweak(s);
    return s;
  };
  it('buys toward a card it can fill today, never past its cash, and stops when it cannot pay', () => {
    const s = buying(['normal'], (g) => { g.market.watermelon[2] = 5; g.players[0].cash = 10; });
    expect(dicePurchase(s, 0)).toEqual({ f: 'watermelon', pos: 2 });
    const poor = structuredClone(s);
    poor.players[0].cash = 1; // (rules 21, PLAN-171: a Fresh watermelon costs $2 now, so $1 cannot pay)
    expect(dicePurchase(poor, 0)).toBeNull();
    // Cash was the reason: with a full purse it would have bought.
    expect(diceWish(poor, 0)).toEqual({ f: 'watermelon', pos: 2 });
    expect(poor.players[0].cash).toBe(1);
  });
  it('takes the cheaper Okay die when the customer accepts it', () => {
    const s = buying(['normal'], (g) => { g.market.watermelon[2] = 5; g.market.watermelon[1] = 5; g.players[0].cash = 10; });
    expect(dicePurchase(s, 0)).toEqual({ f: 'watermelon', pos: 1 });
  });
  it('Easy and Normal buy only for the cards they can see; Hard also puts a green mango by for the cards two days out', () => {
    const tweak = (g: GameState) => { g.forecast = null; g.market.mango[g.market.mango.length - 1] = 4; g.players[0].cash = 10; g.day = 3; };
    expect(dicePurchase(buying(['easy'], tweak), 0)).toBeNull();
    expect(dicePurchase(buying(['normal'], tweak), 0)).toBeNull(); // PLAN-153: before it, Normal bought it too
    expect(dicePurchase(buying(['hard'], tweak), 0)).toEqual({ f: 'mango', pos: 4 });
    // Too late to ripen and sell: nobody buys a green mango on day 6 of 7.
    expect(dicePurchase(buying(['hard'], (g) => { tweak(g); g.day = 6; }), 0)).toBeNull();
  });
  it('diceWish and dicePurchase answer only in a buying turn', () => {
    const s = newGame(config(3, 4));
    expect(diceWish(s, 0)).toBeNull();
    expect(dicePurchase(s, 0)).toBeNull();
    const b = beginBuying(s);
    const other = (activePlayer(b) + 1) % 3;
    expect(dicePurchase(b, other)).toBeNull();
  });
  /** The stars each level collects over 30 games of three stalls (seeds 900 to 929), one seat of each level, the
   *  levels moving one seat round the table each game. */
  const levelStars = (rules: DiceOverrides): Record<Level, number> => {
    const stars: Record<Level, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 30; g++) {
      const levels: Level[] = [LEVELS[g % 3], LEVELS[(g + 1) % 3], LEVELS[(g + 2) % 3]];
      const end = autoplay(newGame(config(3, 900 + g, { diceRules: rules }, [], levels)));
      end.players.forEach((pl, p) => { stars[pl.level ?? 'normal'] += vpOf(end, p); });
    }
    return stars;
  };
  // The older set-ups (walk-ins face up from the morning, dice staying at the market): unchanged by PLAN-148. "live"
  // is the game as 1.41.0 plays it: set-up D's two switches (hidden racks, one price per fruit) with the two older ones.
  const OLDER: [string, DiceOverrides][] = [['A', SETUPS.A], ['B', SETUPS.B], ['C', SETUPS.C], ['live 1.41.0', { ...SETUPS.D, walkInsDown: false, marketCarry: true, ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 }]];
  // PLAN-153 retuned the levels for the game's own rule (set-up D, below). These older set-ups are played by the
  // computer as it was before (DICE_AI_BEFORE_153); with today's levels set-up B gives Hard 314 stars and Normal 315.
  describe('older set-ups, the computer before PLAN-153', () => {
    useDiceAiBefore153();
    for (const [name, rules] of OLDER) {
      // Rules 21 (PLAN-171, the grape and watermelon lives swapped): with this old computer Hard and Normal are level
      // within noise. On these 30 games Hard trails Normal by 1 to 5% (A 327/330, B 328/338, C 317/332, live 1.41.0
      // 332/339); over 150 games Hard is ahead in A (1715/1582), B (1687/1551) and live 1.41.0 (1631/1608) and level in
      // C (1641/1648). Normal stays clearly over Easy. The game's own set-up D (below) keeps its clear margins.
      it(`over a run of games Hard is level with Normal or better, and Normal is over Easy, set-up ${name}`, () => {
        const stars = levelStars(rules);
        expect(stars.hard).toBeGreaterThan(stars.normal * 0.95);
        expect(stars.normal).toBeGreaterThan(stars.easy);
      });
    }
  });
  // Set-up D is the game's own rule: walk-ins face down while stalls buy, nothing left at the market overnight.
  // Before PLAN-153, Hard and Normal were level within noise here (2,400 games: Normal 46.6%, Hard 45.5%, Easy 7.9%):
  // both bought spare dice for later days, and that is what decided a game. PLAN-153 (the owner: "retrain the AI so
  // that it fits the difficulty tag") keeps that to Hard: Normal buys for the cards it can see (today's, tomorrow's
  // regular), Hard also for later days, reads a back by the deck's average order, and bids for standing orders as
  // Normal does. Measured, 300 games a table with standing orders, perks and upgrades on, the levels moving round:
  // Hard, Normal, Easy at 3 stalls won 54.5% / 33.2% / 12.3%; Hard against two Normals 49.5% (fair share 33.3%);
  // Normal against two Easies 55.2%. On these 30 games: Hard 228 stars, Normal 183, Easy 109.
  it('over a run of games, set-up D: Hard over Normal over Easy, each by a clear margin', () => {
    const stars = levelStars(SETUPS.D);
    expect(stars.hard).toBeGreaterThan(stars.normal * 1.1);
    expect(stars.normal).toBeGreaterThan(stars.easy * 1.4);
  });
});

// PLAN-148: with the walk-ins face down while stalls buy, a computer plans from their backs. A back names the card's
// fruit kinds and nothing else. What such a card is likely to want is worked out from the printed deck and from the
// cards whose whereabouts are public; the card itself is never read.
describe('Dice Market computers: planning from card backs (PLAN-148)', () => {
  const CARDS = customerCards(config(2, 1));
  const kinds = (c: { wants: { fruit: FruitId }[] }): string => FRUITS.filter((f) => c.wants.some((w) => w.fruit === f)).join('+');
  /** A walk-in made from a printed card, as the game makes it; face down for every stall not in `seenBy`. */
  const walkIn = (id: number, card: CustomerCard, seenBy: number[] = []): Customer => {
    const wants = card.wants.map((w) => ({ ...w }));
    return { id, name: card.name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(card.name), vp: cardVp(DICE_STARS, card), walkIn: true, seenBy };
  };
  const named = (wants: [FruitId, number][], pref: string): CustomerCard => {
    const card = CARDS.find((c) => prefOf(c.name) === pref && c.wants.length === wants.length && wants.every(([f, q]) => c.wants.some((w) => w.fruit === f && w.qty === q)));
    if (!card) throw new Error('no such card');
    return card;
  };
  // The three cards of the deck with a grape-only back: two want 3 (one takes any freshness), one wants 4.
  const THREE = named([['grape', 3]], 'everyday');
  const THREE_ANY = named([['grape', 3]], 'bargain');
  const FOUR = named([['grape', 4]], 'everyday');
  /** Stall 0's buying turn on a day with no regular and no event: these walk-ins, these cards on the discard pile, the
   *  rest of the deck in the deck, grapes (and what `tweak` adds) at the market, and cash to spare. */
  const buying = (level: Level, queue: Customer[], discard: CustomerCard[] = [], tweak?: (s: GameState) => void, rules: DiceOverrides = {}): GameState => {
    const s = structuredClone(beginBuying(newGame(config(2, 3, { diceRules: rules }, [], [level, 'normal']))));
    s.order = [0, 1];
    s.turn = 0;
    s.event = null;
    s.forecast = null;
    s.queue = queue;
    s.nextForecast = null;
    s.nextQueue = [];
    const out = new Set([...queue.map((c) => c.name), ...discard.map((c) => c.name)]);
    s.customerDeck = CARDS.map((_, i) => i).filter((i) => !out.has(CARDS[i].name));
    s.customerDiscard = discard.map((c) => CARDS.indexOf(c));
    s.market = emptyStock(true);
    s.market.grape[2] = 7;
    s.players.forEach((pl) => { pl.cash = 40; pl.stock = emptyStock(true); pl.cards = []; pl.trait = null; pl.favours = []; });
    tweak?.(s);
    return s;
  };
  /** Stall 0 buys until it stops: the dice it took, as "fruit number" in the order bought. */
  const turn = (state: GameState): string[] => {
    let s = state;
    const got: string[] = [];
    for (let i = 0; i < 12; i++) {
      const die = dicePurchase(s, 0);
      if (!die) break;
      got.push(`${die.f} ${die.pos + 1}`);
      s = buy(s, 0, die.f, die.pos);
    }
    return got;
  };

  it('the set-up of these tests is the game\'s: three grape-only cards, and a view that blanks a face-down front', () => {
    expect(DICE_RULES.walkInsDown).toBe(true);
    expect(CARDS.filter((c) => kinds(c) === 'grape').map((c) => c.name).sort()).toEqual([THREE.name, THREE_ANY.name, FOUR.name].sort());
    const v = publicView(buying('normal', [walkIn(201, FOUR)]), 0, true);
    expect(v.queue[0]).toEqual({ id: 201, name: '', wants: [{ fruit: 'grape', qty: 0, max: 0 }], original: [{ fruit: 'grape', qty: 0, max: 0 }], walkIn: true, seenBy: [] });
  });

  it('a face-down walk-in is bought for: no level leaves today\'s backs alone', () => {
    for (const level of ['easy', 'normal', 'hard'] as Level[]) expect(turn(buying(level, [walkIn(201, THREE)])).length).toBeGreaterThan(0);
    // With the walk-ins face up from the morning (the old switch) the same card is simply read.
    const up = buying('normal', [walkIn(201, FOUR, [0, 1])], [], undefined, { walkInsDown: false });
    expect(turn(up)).toEqual(['grape 3', 'grape 3', 'grape 3', 'grape 3']);
  });

  it('whichever card is behind the back, the purchases are the same (the front is never read)', () => {
    for (const level of ['easy', 'normal', 'hard'] as Level[]) {
      const bought = [THREE, THREE_ANY, FOUR].map((card) => turn(buying(level, [walkIn(201, card)])));
      expect(bought[1]).toEqual(bought[0]);
      expect(bought[2]).toEqual(bought[0]);
    }
  });

  it('Normal and Hard buy for the average order of the cards the back may be; the "best" reading for the order worth most', () => {
    // Three cards: 3, 3 and 4 grapes. The average is 3.3: Normal and Hard buy 3. Read "best" (Hard before PLAN-153;
    // kept for simulations), a fourth die costs $2 and fills the card of four as well (one chance in three of its stars): 4.
    expect(turn(buying('normal', [walkIn(201, FOUR)]))).toEqual(['grape 3', 'grape 3', 'grape 3']);
    expect(turn(buying('hard', [walkIn(201, FOUR)]))).toEqual(['grape 3', 'grape 3', 'grape 3']);
    const read = DICE_LEVEL.hard.read;
    try {
      DICE_LEVEL.hard.read = 'best';
      expect(turn(buying('hard', [walkIn(201, THREE)]))).toEqual(['grape 3', 'grape 3', 'grape 3', 'grape 3']);
    } finally { DICE_LEVEL.hard.read = read; }
  });

  it('cards that are publicly somewhere else are counted out: the discard pile, a collected card, a card face up', () => {
    // Both cards of three are on the discard pile: the back can only be the card of four.
    expect(turn(buying('normal', [walkIn(201, FOUR)], [THREE, THREE_ANY])).length).toBe(4);
    // The card of four was collected by a rival: the back is a card of three.
    const collected = buying('hard', [walkIn(201, THREE)], [], (s) => {
      s.customerDeck = s.customerDeck.filter((i) => CARDS[i].name !== FOUR.name);
      s.players[1].cards = [{ name: FOUR.name, vp: cardVp(DICE_STARS, FOUR), day: 1 }];
    });
    expect(turn(collected).length).toBe(3);
    // The card of four is tomorrow's regular, face up on the strip: the same.
    const strip = buying('hard', [walkIn(201, THREE)], [], (s) => {
      s.customerDeck = s.customerDeck.filter((i) => CARDS[i].name !== FOUR.name);
      s.nextForecast = { ...walkIn(301, FOUR), walkIn: undefined, seenBy: undefined };
      s.market.grape[2] = 3;
    });
    expect(turn(strip)).toEqual(['grape 3', 'grape 3', 'grape 3']);
    // Easy reads a back as an average card whatever is on show: the piles change nothing for it.
    expect(turn(buying('easy', [walkIn(201, FOUR)], [THREE, THREE_ANY]))).toEqual(turn(buying('easy', [walkIn(201, FOUR)])));
  });

  it('a card the stall has been shown (Gossip, Sharp Ears) is used exactly as it is; a rival\'s look tells it nothing', () => {
    for (const level of ['normal', 'hard'] as Level[]) {
      expect(turn(buying(level, [walkIn(201, FOUR, [0])])).length).toBe(4);
      expect(turn(buying(level, [walkIn(201, THREE, [0])])).length).toBe(3);
      // Exactly as if the card lay face up for everyone under the old switch.
      for (const card of [THREE, FOUR]) {
        expect(turn(buying(level, [walkIn(201, card, [0])]))).toEqual(turn(buying(level, [walkIn(201, card, [0, 1])], [], undefined, { walkInsDown: false })));
      }
      // Shown to the rival only: for this stall it is still a back.
      expect(turn(buying(level, [walkIn(201, FOUR, [1])]))).toEqual(turn(buying(level, [walkIn(201, THREE, [1])])));
      expect(turn(buying(level, [walkIn(201, FOUR, [1])]))).toEqual(turn(buying(level, [walkIn(201, FOUR)])));
    }
  });

  it('freshness is weighed by the cards the back may be: Okay dice for a back that mostly takes them, none for a known Fresh-only card', () => {
    // Apple and grape: five cards, one of them Fresh only. Only Okay dice at the market.
    const picky = named([['apple', 2], ['grape', 2]], 'premium');
    const same = CARDS.filter((c) => kinds(c) === kinds(picky));
    expect(same.length).toBe(5);
    expect(same.filter((c) => prefOf(c.name) === 'premium')).toEqual([picky]);
    const okayOnly = (s: GameState) => { s.market = emptyStock(true); s.market.apple[1] = 6; s.market.grape[1] = 6; };
    for (const level of ['normal', 'hard'] as Level[]) {
      const seen = turn(buying(level, [walkIn(201, picky, [0])], [], okayOnly));
      const down = turn(buying(level, [walkIn(201, picky)], [], okayOnly));
      // Known to take Fresh only: nothing is bought for it (Normal puts one grape by for a later day, as it would
      // with no customer at all). Face down, four cards in five take Okay dice: it buys the average order.
      expect(seen.filter((d) => d.startsWith('apple'))).toEqual([]);
      expect(seen.length).toBeLessThanOrEqual(1);
      expect(seen).toEqual(turn(buying(level, [], [picky], okayOnly)));
      expect(down).toEqual(['apple 2', 'apple 2', 'grape 2', 'grape 2']);
    }
  });

  /** The same game with the front of every walk-in that is face down for stall `p` exchanged for another card with the
   *  same back: one from the deck when there is one, else the front of another such walk-in. Returns how many fronts
   *  changed, and how many of those differ in what they want, take or score. */
  function otherFronts(state: GameState, p: number): { s: GameState; changed: number; differ: number } {
    const s = structuredClone(state);
    const cards = customerCards(s.config);
    const front = (c: Customer, card: CustomerCard): Customer => {
      const wants = card.wants.map((w) => ({ ...w }));
      return { ...c, name: card.name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(card.name), vp: cardVp(diceRules(s.config), card) };
    };
    const down = [...s.queue, ...s.nextQueue].filter((c) => c.walkIn && !c.seenBy?.includes(p));
    let changed = 0, differ = 0;
    const put = (c: Customer, card: CustomerCard) => {
      const was = JSON.stringify([c.wants, c.pref, c.vp]);
      const now = front(c, card);
      const set = (list: Customer[]) => { const i = list.findIndex((x) => x.id === c.id); if (i >= 0) list[i] = now; };
      set(s.queue);
      set(s.nextQueue);
      changed++;
      if (JSON.stringify([now.wants, now.pref, now.vp]) !== was) differ++;
    };
    const taken = new Set<number>();
    for (const c of down) {
      const mine = cards.findIndex((x) => x.name === c.name);
      const k = s.customerDeck.findIndex((i) => kinds(cards[i]) === kinds(c));
      if (k >= 0) {
        const other = s.customerDeck[k];
        s.customerDeck[k] = mine;
        put(c, cards[other]);
        continue;
      }
      const twin = down.find((x) => x.id !== c.id && !taken.has(x.id) && !taken.has(c.id) && kinds(x) === kinds(c) && x.name !== c.name);
      if (twin) {
        taken.add(c.id);
        taken.add(twin.id);
        put(c, cards.find((x) => x.name === twin.name)!);
        put(twin, cards[mine]);
      }
    }
    return { s, changed, differ };
  }

  for (const [label, over] of [['the plain game', {}], ['perks, favour cards and upgrades on', { core: false, upgrades: true }]] as [string, Partial<GameConfig>][]) {
    it(`whole games, ${label}: another card behind every back never changes a purchase, and the cards a stall counts on are the ones its view lists`, () => {
      let turns = 0, changed = 0, differ = 0, backs = 0;
      for (const [n, seed] of [[2, 61], [3, 62], [4, 63], [5, 64], [6, 65]]) {
        let s = newGame(config(n, seed, over));
        const cards = customerCards(s.config);
        for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
          if (s.phase === 'morning') { s = beginBuying(s); continue; }
          if (s.phase === 'reveal') { s = finishReveal(s); continue; }
          if (s.phase === 'buy') {
            const p = activePlayer(s);
            const v = publicView(s, p, true);
            // What the computer takes for "the cards it has not seen" is exactly the list its view carries.
            expect(dicePool(v).map((c) => cards.indexOf(c))).toEqual(v.customerDeck);
            backs += v.queue.filter((c) => c.walkIn && !c.seenBy?.includes(p)).length;
            const other = otherFronts(s, p);
            expect(dicePurchase(other.s, p)).toEqual(dicePurchase(s, p));
            expect(diceWish(other.s, p)).toEqual(diceWish(s, p));
            turns++;
            changed += other.changed;
            differ += other.differ;
          }
          const next = aiStep(s);
          if (!next) throw new Error(`stuck in ${s.phase}`);
          s = next;
        }
        expect(s.phase).toBe('over');
      }
      // The check had something to check: backs in play at most buying steps, and fronts that really differed.
      expect(turns).toBeGreaterThan(300);
      expect(backs).toBeGreaterThan(turns);
      expect(changed).toBeGreaterThan(turns);
      expect(differ).toBeGreaterThan(turns / 2);
    });
  }

  it('with the walk-ins face up from the morning (the old switch) nothing is read from the deck: the deck\'s make-up changes no purchase', () => {
    // Under the old switch the only backs are tomorrow's, read crudely by Hard alone, as before PLAN-148.
    const old: DiceOverrides = { walkInsDown: false };
    for (const level of ['easy', 'normal', 'hard'] as Level[]) {
      const base = buying(level, [walkIn(201, THREE, [0, 1])], [], (s) => { s.nextQueue = [walkIn(202, FOUR)]; }, old);
      const piles = buying(level, [walkIn(201, THREE, [0, 1])], [THREE_ANY], (s) => { s.nextQueue = [walkIn(202, FOUR)]; }, old);
      expect(turn(piles)).toEqual(turn(base));
    }
  });
});

describe('Dice Market: a simulation\'s levers on prices and lorry loads', () => {
  it('by default: the mode\'s price table, $2 more a die (PLAN-151), and one more die of each fruit but mango on the lorry', () => {
    const s = newGame(config(4, 12, { diceRules: undefined }));
    expect(diceRules(s.config)).toBe(DICE_RULES);
    expect(DICE_RULES.priceShift).toEqual({ grape: 2, watermelon: 2, apple: 2, mango: 2 });
    expect(DICE_RULES.supplyShift).toEqual({ grape: 1, watermelon: 1, apple: 1, mango: 0 });
    expect(DICE_RULES.priceTable).toEqual({ grape: { 4: 3, 5: 3, 6: 4 }, watermelon: { 5: 4, 6: 4, 7: 5, 8: 5 }, apple: { 5: 4, 6: 4, 7: 5, 8: 5 }, mango: { 10: 6, 11: 7, 12: 7, 13: 8 } });
    const card = farmerCards(s.config).find((c) => FRUITS.every((f) => (s.delivery[f] ?? 0) === (c.table[4][f] > 0 ? c.table[4][f] + DICE_RULES.supplyShift[f] : 0)));
    expect(card).toBeDefined();
  });
  it('priceShift and priceTable change what a card pays; supplyShift and supplyMult what the lorry brings', () => {
    const plain = newGame(config(4, 12));
    const moved = newGame(config(4, 12, { diceRules: { priceShift: { ...DICE_BEFORE_151.priceShift, watermelon: -2 }, priceTable: { grape: { 5: 9 } }, supplyMult: 2, supplyShift: { apple: 3 } } }));
    for (const f of FRUITS) {
      const usual = DICE_RULES.supplyShift[f];
      const base = plain.delivery[f] ?? 0;
      expect(moved.delivery[f] ?? 0).toBe(base === 0 ? 0 : (base - usual) * 2 + (f === 'apple' ? 3 : usual));
    }
    const price = (g: GameState, name: string, f: FruitId) => customerCards(g.config).find((c) => c.name === name)!.wants.find((w) => w.fruit === f)!.max;
    // Bala: 2 grapes at $5 on the standard card; Aisyah: 3 watermelons at $7
    expect(price(plain, 'Bala', 'grape')).toBe(3);
    expect(price(moved, 'Bala', 'grape')).toBe(9);
    expect(price(plain, 'Aisyah', 'watermelon')).toBe(5);
    expect(price(moved, 'Aisyah', 'watermelon')).toBe(3); // the mode's table still holds for watermelon: 7 to 5, less 2
    expect(price(moved, 'Hafiz', 'grape')).toBe(3); // a grape price the replacement does not name keeps the mode's: 4 to 3
    // and a customer in the row pays what its card says
    const g = structuredClone(moved);
    const card = customerCards(g.config).find((c) => c.name === 'Bala')!;
    const c = { ...customer(101, 'Bala', 4), wants: card.wants.map((w) => ({ ...w })) };
    g.event = null;
    expect(cardPrice(g, c, 'grape')).toBe(9);
  });
});
