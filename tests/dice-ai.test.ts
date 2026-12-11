// Dice Market 2.0: the computer players (src/engine/ai.ts). They may only make legal moves, and may only use what
// every stall can see: a rival's asking price before the reveal, the front of a face-down card, a deck's order and
// the random seed must never change what they do. Easy, Normal and Hard see the same and differ in skill only. The
// trading styles (DICE_PROFILES) are for balance simulations: a seat without one plays as the app's seats do.
import { describe, expect, it } from 'vitest';
import { DICE_LEVEL, DICE_PROFILES, DICE_PROFILE_IDS, aiStep, autoplay, diceAction, dicePurchase, diceWish, pickUpgrade } from '../src/engine/ai';
import { DICE_CUSTOMER_CARDS, FARMER_CARDS, FRUITS, prefOf, type FruitId } from '../src/engine/data';
import {
  DICE_RULES, activePlayer, beginBuying, buyCost, buyLimit, canBuy, canPassOffer, canPlaceDie, canSubmitAsks, cardPrice, cardVp, count, diceRules, emptyStock,
  finishReveal, maxAsk, minAsk, newGame, offerCustomers, placeDie, passOffer, placedBy, customerCards, shelfSize, vpOf,
  type Customer, type DiceProfile, type GameConfig, type GameState, type Level,
} from '../src/engine/game';

const LEVELS: Level[] = ['normal', 'hard', 'easy'];
const config = (n: number, seed: number, over: Partial<GameConfig> = {}, profiles: (DiceProfile | undefined)[] = [], levels: Level[] = LEVELS): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: levels[i % levels.length], avatar: 'a', ...(profiles[i] ? { diceProfile: profiles[i] } : {}) })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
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
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(DICE_RULES, card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}
/** A day-1 table at the Offer step: these customers (ids 101, 102, ...), these racks, the buying order 0, 1, 2, ... */
function table(names: string[], racks: Dice[], levels: Level[], profiles: (DiceProfile | undefined)[] = [], tweak?: (s: GameState) => void): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, {}, profiles, levels))));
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

/** A copy of the game in which everything stall `p` cannot see is different: rivals' asking prices, the order of every
 *  deck, the random seed, and the fronts of walk-ins still face down for it (the fruit kinds on their backs stay). */
function scramble(state: GameState, p: number): GameState {
  const s = structuredClone(state);
  if (s.phase === 'bid' && s.asks) {
    s.asks = s.asks.map((a, r) => (r === p || a === null ? a : offerCustomers(s, r).map((id, k) => ({ customer: id, price: Math.max(minAsk(s), (maxAsk(s, r, id) * (k + 1 + r)) % 7 || 1) }))));
  }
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
    for (const seed of [77, 78, 79]) {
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
    const over = { diceRules: { startCash: 6, topUp: 2, supplyMult: 1.5, supplyShift: { apple: -1 }, priceShift: { mango: -3, blueberry: 1 }, minAsk: 2, vp: { max: 5, mangoes: 3 } } };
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
    // No level's switches name anything hidden: they only turn public things on (tomorrow's regular, the backs of
    // tomorrow's walk-ins, rivals' open racks, the quantity rule, a price model built from public placements).
    expect(Object.keys(DICE_LEVEL.hard).sort()).toEqual(['ahead', 'backs', 'model', 'quantity', 'rivals']);
    const c = config(3, 5);
    expect(c.players.every((p) => p.diceProfile === undefined)).toBe(true);
    expect(DICE_PROFILES.adaptive).toEqual({});
  });
});

// Aisyah: Everyday, 3 watermelons at $7 (1 star). Bala: Everyday, 2 blueberries $5 and 1 watermelon $7 (2 stars).
describe('Dice Market computers: the Offer and Price steps', () => {
  it('alone on a customer, or with more dice than every rival, Normal and Hard ask the most they may', () => {
    for (const lv of ['normal', 'hard'] as Level[]) {
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [4, 4, 4], blueberry: [3, 3] }, { watermelon: [4, 4] }], [lv]);
      s = offer(s, [[0, 101, 'watermelon', 4], [0, 101, 'watermelon', 4], [0, 101, 'watermelon', 4], [1, 101, 'watermelon', 4], [1, 101, 'watermelon', 4], [0, 102, 'blueberry', 3]]);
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
      let s = table(['Aisyah', 'Bala'], [{ watermelon: [4, 4, 4] }, { watermelon: [3, 3, 3] }, { blueberry: [3] }], [lv], [undefined, undefined, 'dollar']);
      s = offer(s, [[0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3], [2, 102, 'blueberry', 3]]);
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
    let s = table(['Aisyah', 'Bala'], [{ watermelon: [4, 4, 4] }, { watermelon: [3, 3, 3] }], ['hard', 'normal']);
    s = offer(s, [[0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3], [0, 101, 'watermelon', 4], [1, 101, 'watermelon', 3]]);
    const mine = diceAction(s, 0);
    for (const price of [1, 5, 13, 21]) {
      const t = structuredClone(s);
      t.asks![1] = [{ customer: 101, price }];
      expect(diceAction(t, 0)).toEqual(mine);
    }
  });
  it('it goes for the most dice, and leaves a customer on whom a rival is already out of reach', () => {
    // Stall 0 can fill Aisyah's whole card: it places there and keeps adding.
    let s = table(['Aisyah'], [{ watermelon: [4, 4, 4] }, { watermelon: [4] }], ['normal']);
    for (let i = 0; i < 3; i++) {
      expect(activePlayer(s)).toBe(0);
      const a = diceAction(s, 0);
      expect(a).toEqual({ kind: 'place', customer: 101, fruit: 'watermelon', pos: 3 });
      s = placeDie(s, 0, 101, 'watermelon', 3);
      if (activePlayer(s) === 1 && s.phase === 'stall') {
        // Stall 1 holds one watermelon against two or three: it cannot reach, and passes rather than waste the die.
        if (placedBy(s, 0, 101).length >= 2) expect(diceAction(s, 1)).toEqual({ kind: 'passOffer' });
        s = passOffer(s, 1);
      }
    }
    expect(placedBy(s, 0, 101).length).toBe(3);
  });
  it('on the last day nothing is held back: every die that can be placed is worth placing', () => {
    const s = table(['Aisyah', 'Bala'], [{ watermelon: [4], blueberry: [3] }, {}], ['hard']);
    s.day = s.config.days;
    const a = diceAction(s, 0);
    expect(a?.kind).toBe('place');
  });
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
    const s = buying(['normal'], (g) => { g.market.watermelon[3] = 5; g.players[0].cash = 10; });
    expect(dicePurchase(s, 0)).toEqual({ f: 'watermelon', pos: 3 });
    const poor = structuredClone(s);
    poor.players[0].cash = 2;
    expect(dicePurchase(poor, 0)).toBeNull();
    // Cash was the reason: with a full purse it would have bought.
    expect(diceWish(poor, 0)).toEqual({ f: 'watermelon', pos: 3 });
    expect(poor.players[0].cash).toBe(2);
  });
  it('takes the cheaper Okay die when the customer accepts it', () => {
    const s = buying(['normal'], (g) => { g.market.watermelon[3] = 5; g.market.watermelon[1] = 5; g.players[0].cash = 10; });
    expect(dicePurchase(s, 0)).toEqual({ f: 'watermelon', pos: 1 });
  });
  it('Easy buys only for today; Normal and Hard also put a green mango by for the cards two days out', () => {
    const tweak = (g: GameState) => { g.forecast = null; g.market.mango[g.market.mango.length - 1] = 4; g.players[0].cash = 10; g.day = 3; };
    expect(dicePurchase(buying(['easy'], tweak), 0)).toBeNull();
    expect(dicePurchase(buying(['normal'], tweak), 0)).toEqual({ f: 'mango', pos: 4 });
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
  it('over a run of games the better level collects more stars (Hard over Normal over Easy)', () => {
    const stars: Record<Level, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 30; g++) {
      const levels: Level[] = [LEVELS[g % 3], LEVELS[(g + 1) % 3], LEVELS[(g + 2) % 3]];
      const end = autoplay(newGame(config(3, 900 + g, {}, [], levels)));
      end.players.forEach((pl, p) => { stars[pl.level ?? 'normal'] += vpOf(end, p); });
    }
    expect(stars.hard).toBeGreaterThan(stars.normal);
    expect(stars.normal).toBeGreaterThan(stars.easy);
  });
});

describe('Dice Market: a simulation\'s levers on prices and lorry loads', () => {
  it('by default: the mode\'s price table, no price shift, and one more die of each fruit but mango on the lorry', () => {
    const s = newGame(config(4, 12));
    expect(diceRules(s.config)).toBe(DICE_RULES);
    expect(DICE_RULES.priceShift).toEqual({ blueberry: 0, watermelon: 0, apple: 0, mango: 0 });
    expect(DICE_RULES.supplyShift).toEqual({ blueberry: 1, watermelon: 1, apple: 1, mango: 0 });
    expect(DICE_RULES.priceTable).toEqual({ blueberry: { 4: 3, 5: 3, 6: 4 }, watermelon: { 5: 4, 6: 4, 7: 5, 8: 5 }, apple: { 5: 4, 6: 4, 7: 5, 8: 5 }, mango: { 10: 6, 11: 7, 12: 7, 13: 8 } });
    const card = FARMER_CARDS.find((c) => FRUITS.every((f) => (s.delivery[f] ?? 0) === (c.table[4][f] > 0 ? c.table[4][f] + DICE_RULES.supplyShift[f] : 0)));
    expect(card).toBeDefined();
  });
  it('priceShift and priceTable change what a card pays; supplyShift and supplyMult what the lorry brings', () => {
    const plain = newGame(config(4, 12));
    const moved = newGame(config(4, 12, { diceRules: { priceShift: { watermelon: -2 }, priceTable: { blueberry: { 5: 9 } }, supplyMult: 2, supplyShift: { apple: 3 } } }));
    for (const f of FRUITS) {
      const usual = DICE_RULES.supplyShift[f];
      const base = plain.delivery[f] ?? 0;
      expect(moved.delivery[f] ?? 0).toBe(base === 0 ? 0 : (base - usual) * 2 + (f === 'apple' ? 3 : usual));
    }
    const price = (g: GameState, name: string, f: FruitId) => customerCards(g.config).find((c) => c.name === name)!.wants.find((w) => w.fruit === f)!.max;
    // Bala: 2 blueberries at $5 on the standard card; Aisyah: 3 watermelons at $7
    expect(price(plain, 'Bala', 'blueberry')).toBe(3);
    expect(price(moved, 'Bala', 'blueberry')).toBe(9);
    expect(price(plain, 'Aisyah', 'watermelon')).toBe(5);
    expect(price(moved, 'Aisyah', 'watermelon')).toBe(3); // the mode's table still holds for watermelon: 7 to 5, less 2
    expect(price(moved, 'Hafiz', 'blueberry')).toBe(3); // a blueberry price the replacement does not name keeps the mode's: 4 to 3
    // and a customer in the row pays what its card says
    const g = structuredClone(moved);
    const card = customerCards(g.config).find((c) => c.name === 'Bala')!;
    const c = { ...customer(101, 'Bala', 4), wants: card.wants.map((w) => ({ ...w })) };
    g.event = null;
    expect(cardPrice(g, c, 'blueberry')).toBe(9);
  });
});
