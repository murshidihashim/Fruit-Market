// PLAN-172: the owner's economic rebalance of the Dice Market. The mode's own lorry loads (the owner's 4-stall table,
// the same cut scaled at 2 and 3 stalls), eleven customer orders, Bargain and Premium prices apart, and standing
// orders' highest bids still $3 above the dearest card. The standard game keeps its cards and lorries.
import { describe, expect, it } from 'vitest';
import { CUSTOMER_CARDS, FARMER_CARDS, FRUITS, lookOf, orderQty, type FruitId, type Pref } from '../src/engine/data';
import { DICE_BEFORE_172, DICE_RULES, customerCards, diceRules, farmerCards, lorryLoadOf, type GameConfig } from '../src/engine/game';

const config = (n: number, dice = true, diceRules?: GameConfig['diceRules']): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice,
  ...(diceRules ? { diceRules } : {}),
});
const arrive = (c: GameConfig, n: number) => farmerCards(c).map((card) => ({ name: card.name, load: FRUITS.map((f) => lorryLoadOf(c, card, null, f, n)) }));
const average = (c: GameConfig, n: number) => arrive(c, n).reduce((a, l) => a + l.load.reduce((x, y) => x + y, 0), 0) / FARMER_CARDS.length;

// The owner's table: the dice that arrive at 4 stalls (grape, watermelon, apple, mango).
const OWNER_4: Record<string, number[]> = {
  'Watermelon Lorry': [4, 9, 3, 1], 'Grape Lorry': [7, 3, 3, 2], 'Apple Lorry': [4, 3, 6, 1], 'Highland Apples': [2, 2, 8, 0],
  'Mango Lorry': [4, 3, 2, 7], 'Mango Growers': [4, 4, 3, 4], 'Mango Season': [4, 4, 3, 6], 'Grapes and Melons': [6, 8, 2, 1],
  'Grapes and Mangoes': [6, 2, 2, 4], 'Melons and Apples': [3, 7, 6, 1], 'Apples and Mangoes': [3, 2, 6, 4], 'Mixed Basket': [4, 4, 4, 2],
  'Even Load': [4, 5, 3, 4], 'Farmer\'s Choice': [5, 4, 3, 4], 'Kampung Lorry': [5, 5, 0, 4], 'Small Load': [3, 3, 3, 2],
  'Short Load': [3, 3, 2, 1], 'Convoy': [6, 6, 5, 4], 'Overstock': [6, 5, 6, 2], 'Seconds Lorry': [4, 5, 4, 2],
};

describe('PLAN-172: the lorries', () => {
  it('at 4 stalls the dice that arrive are the owner\'s table, card by card', () => {
    for (const l of arrive(config(4), 4)) expect(l.load, l.name).toEqual(OWNER_4[l.name]);
  });
  it('the average day\'s dice at 2 to 6 stalls (before 18.05 at 4 stalls)', () => {
    const got = [2, 3, 4, 5, 6].map((n) => average(config(n), n));
    expect(got).toEqual([10.75, 11.2, 15.2, 19.05, 24.45]);
    const old = [2, 3, 4, 5, 6].map((n) => average(config(n, true, DICE_BEFORE_172), n));
    expect(old).toEqual([11.25, 13.85, 18.05, 21.85, 27.3]);
  });
  it('the cut is scaled at 2 and 3 stalls, a fruit a card never brought stays away, and nothing falls below its floor', () => {
    const before = (n: number) => arrive(config(n, true, DICE_BEFORE_172), n);
    const now = (n: number) => arrive(config(n), n);
    const cut4 = new Map(before(4).map((l, i) => [l.name, l.load.map((v, k) => v - now(4)[i].load[k])]));
    for (const [n, share] of [[2, 0.25], [3, 0.75], [5, 1], [6, 1]] as const) {
      before(n).forEach((was, i) => {
        const is = now(n)[i].load;
        FRUITS.forEach((f: FruitId, k) => {
          if (was.load[k] === 0) { expect(is[k], `${was.name} ${f} ${n}`).toBe(0); return; }
          const floor = f === 'mango' ? (was.load[k] >= orderQty(n) ? orderQty(n) : 1) : 2;
          const want = was.load[k] - Math.floor(cut4.get(was.name)![k] * share + 0.5);
          expect(is[k], `${was.name} ${f} at ${n} stalls`).toBe(Math.max(floor, want));
        });
      });
    }
  });
  it('the standard game keeps its own lorry cards', () => {
    expect(farmerCards(config(4, false))).toBe(FARMER_CARDS);
  });
});

describe('PLAN-172: the customers', () => {
  const cards = customerCards(config(4));
  const prefOf = (name: string): Pref => cards.find((c) => c.name === name)!.pref!;
  it('48 cards: 29 of three dice, 19 of four, 163 dice, 29 with no mango', () => {
    expect(cards).toHaveLength(48);
    const size = (n: number) => cards.filter((c) => c.wants.reduce((a, w) => a + w.qty, 0) === n).length;
    expect([size(3), size(4)]).toEqual([29, 19]);
    expect(cards.reduce((a, c) => a + c.wants.reduce((x, w) => x + w.qty, 0), 0)).toBe(163);
    expect(cards.filter((c) => c.wants.every((w) => w.fruit !== 'mango'))).toHaveLength(29);
  });
  it('the owner\'s demand by fruit and type', () => {
    const dist = Object.fromEntries(FRUITS.map((f) => [f, { everyday: 0, premium: 0, bargain: 0 }])) as Record<FruitId, Record<Pref, number>>;
    for (const c of cards) for (const w of c.wants) dist[w.fruit][c.pref!] += w.qty;
    expect(dist).toEqual({
      grape: { everyday: 32, premium: 5, bargain: 8 }, watermelon: { everyday: 29, premium: 2, bargain: 10 },
      apple: { everyday: 31, premium: 4, bargain: 8 }, mango: { everyday: 20, premium: 11, bargain: 3 },
    });
  });
  it('price bands by type, the whole deck pays $1,059, and the gross profit a Fresh die', () => {
    const band = (f: FruitId, p: Pref) => [...new Set(cards.filter((c) => c.pref === p).flatMap((c) => c.wants).filter((w) => w.fruit === f).map((w) => w.max))].sort();
    expect(FRUITS.map((f) => [band(f, 'bargain'), band(f, 'everyday'), band(f, 'premium')])).toEqual([
      [[4], [5, 6], [6]], [[5], [6, 7], [8]], [[5], [6, 7], [8]], [[7], [8, 9], [10, 11]],
    ]);
    expect(cards.reduce((a, c) => a + c.wants.reduce((x, w) => x + w.qty * w.max, 0), 0)).toBe(1059);
    const gross = FRUITS.map((f) => {
      const ws = cards.flatMap((c) => c.wants).filter((w) => w.fruit === f);
      const avg = ws.reduce((a, w) => a + w.qty * w.max, 0) / ws.reduce((a, w) => a + w.qty, 0);
      return Math.round((avg - DICE_RULES.cost[f].fresh) * 100) / 100;
    });
    expect(gross).toEqual([2.98, 4.2, 3.14, 5.32]);
  });
  it('the eleven orders the owner changed, and two customers of a new type', () => {
    const order = (title: string) => cards.find((c) => lookOf(c.name).title === title)!.wants.map((w) => `${w.qty} ${w.fruit} $${w.max}`).join(' + ');
    expect(order('Miss Marigold')).toBe('2 watermelon $7 + 1 grape $5');
    expect(order('Mina Moss')).toBe('3 watermelon $6');
    expect(order('Benny Bell')).toBe('2 watermelon $7 + 1 apple $6');
    expect(order('Coach Aiman')).toBe('2 apple $6 + 1 grape $5');
    expect(order('DJ Rizal')).toBe('1 watermelon $7 + 3 grape $5');
    expect(order('Otto Oddjob')).toBe('2 grape $5 + 2 apple $7');
    expect(order('Dr Bubbles')).toBe('1 mango $9 + 2 apple $6');
    expect(order('Captain Ahmad')).toBe('3 mango $9');
    expect(order('Anna the Artist')).toBe('2 mango $10 + 1 grape $6'); // Premium: mango $1 more
    expect(order('Bobby Books')).toBe('2 grape $5 + 2 mango $9');
    expect(order('Lola Lens')).toBe('1 grape $4 + 2 mango $7'); // Bargain: $1 less
    expect(prefOf('Ahmad')).toBe('everyday');
    expect(prefOf('Sarah')).toBe('bargain');
    expect(prefOf('Anna')).toBe('premium');
  });
  it('the standard game keeps its cards; the old Dice deck comes back with DICE_BEFORE_172', () => {
    expect(customerCards(config(4, false))).toBe(CUSTOMER_CARDS);
    const old = customerCards(config(4, true, DICE_BEFORE_172));
    expect(old.reduce((a, c) => a + c.wants.reduce((x, w) => x + w.qty * w.max, 0), 0)).toBe(1086);
  });
});

describe('PLAN-172: standing orders', () => {
  it('the highest bid is still $3 above the dearest customer card: $9, $11, $11 and $14', () => {
    const cards = customerCards(config(4));
    expect(DICE_RULES.orderCeiling).toEqual({ grape: 9, watermelon: 11, apple: 11, mango: 14 });
    for (const f of FRUITS) expect(DICE_RULES.orderCeiling[f]).toBe(Math.max(...cards.flatMap((c) => c.wants).filter((w) => w.fruit === f).map((w) => w.max)) + 3);
    expect(diceRules(config(4, true, DICE_BEFORE_172)).orderCeiling).toEqual({ grape: 9, watermelon: 10, apple: 10, mango: 13 });
    expect([DICE_RULES.orderStake, DICE_RULES.orderVp]).toEqual([{ grape: 2, watermelon: 3, apple: 3, mango: 4 }, { grape: 2, watermelon: 2, apple: 2, mango: 3 }]);
  });
});
