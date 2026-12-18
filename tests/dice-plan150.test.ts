// PLAN-150, Dice Market only: the Offer step and the rush, three switches in DICE_RULES (all on by default).
//   offerTurns 'once'     each stall takes ONE turn and places every die it wants to offer in it, then says it is done
//                         (it may take back the die it placed last during that turn).
//   offerOrder 'reverse'  the Offer step goes from the last stall in today's buying order to the first.
//   selling 'pooled'      for each fruit on a card the customer takes the dice it wants from every stall's offer, the
//                         freshest first, then the cheapest (then the Haggler, then the earlier buyer). Every die sold
//                         pays its own stall. The stall that sold the most dice keeps the card and its stars, when the
//                         card was filled in full (ties: higher numbers sold, then less paid, then the later buyer).
// With all three turned back (DICE_BEFORE_150) the mode plays release 1.42.0 to the last field: the identity tests of
// tests/dice-plan149.test.ts and tests/dice-plan149c.test.ts pin that.
import { describe, expect, it } from 'vitest';
import { aiStep, diceAction } from '../src/engine/ai';
import { FRUITS, prefOf, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_150, DICE_BEFORE_152, DICE_BEFORE_153, DICE_RULES, DICE_VERSION, activePlayer, applyAction, beginBuying, canTakeBackDie, cardVp, customerCards, diceRules,
  emptyStock, endBuyTurn, finishReveal, newGame, passOffer, placeDie, placedBy, rushSaleOf, rushSales, submitPrices, takeBackDie, vpOf,
  type Customer, type GameConfig, type GameState, type RushCard,
} from '../src/engine/game';
import { RULES_VERSION } from '../src/net/protocol';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-152: this file tests the freshest-first rush (tests/dice-plan152.test.ts has the cheapest first)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_152, ...DICE_BEFORE_153, ...over.diceRules },
});
type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
function customer(c: GameConfig, id: number, name: string, n: number, walkIn = false): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}
/** A day-1 table at the Offer step: these customers (ids 101, 102, ...), these racks, buying order 0, 1, 2, ... */
function table(names: string[], racks: Dice[], over: Partial<GameConfig> = {}): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, names[0], n);
  s.queue = names.slice(1).map((nm, i) => customer(s.config, 102 + i, nm, n, true));
  s.players.forEach((pl) => { pl.trait = null; pl.favours = []; pl.cash = DICE_RULES.startCash; pl.upgrades = []; });
  racks.forEach((r, p) => setRack(s, p, r));
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
type Put = [number, FruitId, number];
/** The Offer step: on its turn each stall makes all its listed placements, then is done. Returns the turn order seen. */
function offer(s: GameState, plan: Record<number, Put[]>): { s: GameState; turns: number[] } {
  const turns: number[] = [];
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    if (turns[turns.length - 1] !== p) turns.push(p);
    const next = plan[p]?.shift();
    s = next ? placeDie(s, p, next[0], next[1], next[2] - 1) : passOffer(s, p);
  }
  return { s, turns };
}
const priceAll = (s: GameState, prices: Record<number, Partial<Record<FruitId, number>>>): GameState => {
  for (const [p, set] of Object.entries(prices)) if (s.phase === 'bid' && s.asks?.[Number(p)] === null) s = submitPrices(s, Number(p), set);
  return s;
};
const cardOf = (s: GameState, id: number): RushCard => s.results!.rush!.find((c) => c.customerId === id)!;

describe('PLAN-150: the switches', () => {
  it('are on by default, and DICE_BEFORE_150 turns all three back (the rules version stays 21, raised by PLAN-171 only: the mode is not online)', () => {
    expect([DICE_RULES.offerTurns, DICE_RULES.offerOrder, DICE_RULES.selling, DICE_RULES.pooledFresh]).toEqual(['once', 'reverse', 'pooled', 'number']);
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_150 }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, offerTurns: 'rounds', offerOrder: 'buying', selling: 'one', pooledOrder: 'fresh', orderCeiling: { grape: 5, watermelon: 6, apple: 6, mango: 10 } });
    expect(DICE_VERSION).toBe(18); // PLAN-151, PLAN-152, PLAN-153, PLAN-169, PLAN-171 PLAN-172, PLAN-173 PLAN-174, PLAN-175, PLAN-179, PLAN-182 and PLAN-183 raised it from 6
    expect(RULES_VERSION).toBe(21); // PLAN-171 (rules 21) raised it for the standard game's fruit
  });
});
// rules 21 (PLAN-171): these tables used watermelons showing 4 to 2; the grape now lives 4 days (1 to 4, 4 and 3
// Fresh), as the watermelon did, so they use grapes and Hadi (3 grapes, Everyday) in place of Aisyah and Ben.

describe('PLAN-150: one Offer turn each, the last buyer first', () => {
  it('goes from the last stall in the buying order to the first, each placing all its dice in one turn', () => {
    const s0 = table(['Hadi'], [{ grape: [4, 3] }, { grape: [4] }, { grape: [2, 2, 2] }]);
    expect(activePlayer(s0)).toBe(2);
    const { s, turns } = offer(s0, { 0: [[101, 'grape', 4], [101, 'grape', 3]], 1: [[101, 'grape', 4]], 2: [[101, 'grape', 2], [101, 'grape', 2], [101, 'grape', 2]] });
    expect(turns).toEqual([2, 1, 0]);
    expect(s.phase).toBe('bid');
    expect(placedBy(s, 2)).toHaveLength(3);
  });

  it('keeps the turn after each die, even with nothing left to place; "Done" ends it', () => {
    let s = table(['Hadi'], [{ grape: [4] }, { grape: [3] }]);
    expect(activePlayer(s)).toBe(1);
    s = placeDie(s, 1, 101, 'grape', 2);
    expect(activePlayer(s)).toBe(1);
    s = passOffer(s, 1);
    expect(activePlayer(s)).toBe(0);
    expect(() => placeDie(s, 1, 101, 'grape', 2)).toThrow();
  });

  it('lets the stall take back the die it placed last, in its own turn only', () => {
    let s = table(['Hadi', 'Robert'], [{ grape: [4] }, { grape: [3, 4] }]);
    expect(canTakeBackDie(s, 1)).toBe('No die placed yet');
    s = placeDie(s, 1, 101, 'grape', 3);
    s = placeDie(s, 1, 102, 'grape', 2);
    s = takeBackDie(s, 1);
    expect(placedBy(s, 1)).toEqual([{ player: 1, customer: 101, fruit: 'grape', pos: 3 }]);
    s = applyAction(s, 1, { kind: 'takeBack' });
    expect(placedBy(s, 1)).toHaveLength(0);
    s = placeDie(s, 1, 102, 'grape', 3);
    s = passOffer(s, 1);
    expect(canTakeBackDie(s, 1)).toBe('Not your turn');
    expect(canTakeBackDie(s, 0)).toBe('No die placed yet');
    const old = table(['Hadi'], [{ grape: [4] }, { grape: [3] }], { diceRules: DICE_BEFORE_150 });
    const t = placeDie(old, 0, 101, 'grape', 3);
    expect(canTakeBackDie(t, 1)).toBe('A placed die stays where it is');
  });
});

describe('PLAN-150: a customer buys from every stall, freshest first, then cheapest', () => {
  it('splits a card between stalls; each die pays its stall; the stall that sold the most keeps the card', () => {
    const { s } = offer(table(['Hadi'], [{ grape: [4, 3] }, { grape: [4] }, { grape: [2, 2, 2] }]),
      { 0: [[101, 'grape', 4], [101, 'grape', 3]], 1: [[101, 'grape', 4]], 2: [[101, 'grape', 2], [101, 'grape', 2], [101, 'grape', 2]] });
    const cash = s.players.map((p) => p.cash);
    const r = priceAll(s, { 0: { grape: 4 }, 1: { grape: 5 }, 2: { grape: 3 } });
    expect(r.phase).toBe('reveal');
    const card = cardOf(r, 101);
    // the two 4s first (the cheaper of them first), then the 3; the three 2s are older and stay unsold
    expect(card.sales!.map((x) => [x.player, x.dice.length, x.paid])).toEqual([[0, 2, 8], [1, 1, 5]]);
    expect(card.winner).toBe(0);
    expect(card.reason).toBe('quantity');
    expect(card.complete).toBe(true);
    expect(card.vpAwarded).toBe(card.vp);
    expect(r.players[0].cards?.map((c) => c.name)).toEqual(['Hadi']);
    expect(r.players[1].cards ?? []).toEqual([]);
    expect(r.players.map((p, i) => p.cash - cash[i])).toEqual([8, 5, 0]);
    expect(card.offers.find((o) => o.player === 2)).toMatchObject({ won: false, why: 'freshness', sold: [] });
    expect(r.players[2].stock.grape[1]).toBe(3);
    expect(rushSaleOf(card, 2)).toBeNull();
    expect(rushSales(card).map((x) => x.player)).toEqual([0, 1]);
    // the day's lines show each stall's dice sold
    expect(r.results!.lines.find((l) => l.customerId === 101)!.offers.map((o) => [o.player, o.sold])).toEqual([[0, 2], [1, 1], [2, 0]]);
  });

  it('on level freshness the cheaper die goes first, then the Haggler, then the earlier buyer', () => {
    const { s } = offer(table(['Hadi'], [{ grape: [4, 4] }, { grape: [4, 4] }]),
      { 0: [[101, 'grape', 4], [101, 'grape', 4]], 1: [[101, 'grape', 4], [101, 'grape', 4]] });
    const cheap = cardOf(priceAll(s, { 0: { grape: 5 }, 1: { grape: 4 } }), 101);
    expect(cheap.sales!.map((x) => [x.player, x.dice.length])).toEqual([[1, 2], [0, 1]]);
    expect(cheap.offers.find((o) => o.player === 0)!.why).toBe('price');
    const level = cardOf(priceAll(s, { 0: { grape: 4 }, 1: { grape: 4 } }), 101);
    expect(level.sales!.map((x) => [x.player, x.dice.length])).toEqual([[0, 2], [1, 1]]);
    const t = structuredClone(s);
    t.players[1].trait = 'haggler';
    const haggled = cardOf(priceAll(t, { 0: { grape: 4 }, 1: { grape: 4 } }), 101);
    expect(haggled.sales!.map((x) => [x.player, x.dice.length])).toEqual([[1, 2], [0, 1]]);
  });

  it('a tie on dice sold goes to the higher numbers sold, then the lower total, then the later buyer', () => {
    // Hadi wants 3 grapes: stall 0 a 3 and a 2, stall 1 a 3 (at $2): the card takes 3, 3, 2 → 0 sells two
    const two = offer(table(['Hadi'], [{ grape: [3, 2] }, { grape: [3] }]), { 0: [[101, 'grape', 3], [101, 'grape', 2]], 1: [[101, 'grape', 3]] }).s;
    expect(cardOf(priceAll(two, { 0: { grape: 3 }, 1: { grape: 2 } }), 101).winner).toBe(0);
    // Hadi wants 3 grapes: 0 sells a 4, 1 sells a 4, 2 sells a 3: one each; the two 4s are level on numbers and
    // on what was paid, so the later buyer (1) keeps the card
    const three = offer(table(['Hadi'], [{ grape: [4] }, { grape: [4] }, { grape: [3] }]),
      { 0: [[101, 'grape', 4]], 1: [[101, 'grape', 4]], 2: [[101, 'grape', 3]] }).s;
    const r = cardOf(priceAll(three, { 0: { grape: 4 }, 1: { grape: 4 }, 2: { grape: 4 } }), 101);
    expect(r.sales!.map((x) => x.dice.length)).toEqual([1, 1, 1]);
    expect(r.winner).toBe(1);
    expect(r.reason).toBe('order');
    // ... and with stall 1 dearer, stall 0 (paid less for the same numbers) keeps it
    const dear = cardOf(priceAll(three, { 0: { grape: 3 }, 1: { grape: 4 }, 2: { grape: 4 } }), 101);
    expect([dear.winner, dear.reason]).toEqual([0, 'price']);
  });

  it('a card not filled in full pays for each die sold and gives no stars', () => {
    const { s } = offer(table(['Hadi'], [{ grape: [4] }, { grape: [3] }]), { 0: [[101, 'grape', 4]], 1: [[101, 'grape', 3]] });
    const r = priceAll(s, { 0: { grape: 4 }, 1: { grape: 4 } });
    const card = cardOf(r, 101);
    expect(card.complete).toBe(false);
    expect(card.vpAwarded).toBe(0);
    expect(card.sales!.map((x) => x.paid)).toEqual([4, 4]);
    expect(vpOf(r, 0) + vpOf(r, 1)).toBe(0);
  });
});

describe('PLAN-150: whole games under the new rules', () => {
  const step = (s: GameState): GameState => {
    if (s.phase === 'morning') return beginBuying(s);
    if (s.phase === 'reveal') return finishReveal(s);
    const n = aiStep(s);
    if (!n) throw new Error(`stuck in ${s.phase}`);
    return n;
  };
  for (const [n, seed, full] of [[2, 5, true], [3, 7, false], [4, 9, true], [5, 12, false], [6, 31, true]] as const) {
    it(`${n} stalls, seed ${seed}${full ? ', perks, upgrades and Market Days on' : ''}: the computers finish, cards split and kept by the top seller`, () => {
      let s = newGame(config(n, seed, full ? { core: false, upgrades: true, marketDays: true } : {}));
      let split = 0;
      for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
        if (s.phase === 'stall') {
          // one turn each, last buyer first: a stall that has been done never comes back that day
          const p = activePlayer(s);
          const a = diceAction(s, p);
          expect(a?.kind === 'place' || a?.kind === 'passOffer').toBe(true);
        }
        s = step(s);
        if (s.phase === 'reveal') {
          for (const c of s.results!.rush!) {
            if (!c.sales?.length) continue;
            if (c.sales.length > 1) split++;
            const top = Math.max(...c.sales.map((x) => x.dice.length));
            expect(c.sales[0].dice.length).toBe(top);
            expect(c.winner).toBe(c.sales[0].player);
            if (!c.complete) expect(c.vpAwarded).toBe(0);
          }
        }
      }
      expect(s.phase).toBe('over');
      if (n >= 3) expect(split).toBeGreaterThan(0);
    });
  }
});
