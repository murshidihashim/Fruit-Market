// PLAN-151, Dice Market only: stronger pricing through higher prices and fewer customers.
//   priceShift  every customer card pays $2 more for a die of each fruit (after the mode's price table).
//   guestPay    a guest's fixed price is $2 more too ($7 grape, $8 watermelon and apple, $12 mango).
//   fewerCustomers / fewerFrom   one walk-in fewer every day from 3 stalls; a 2-stall table keeps 2 customers.
// With DICE_BEFORE_151 the mode plays PLAN-150 to the last field: the fingerprints below were made by the PLAN-150 code
// (commit fb2fb6e) with its own rules, and are matched here by today's code with the switch turned back.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { EVENT_CARDS, FRUITS } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_151, DICE_BEFORE_152, DICE_BEFORE_153, DICE_RULES, DICE_VERSION, beginBuying, customerCards, diceRules, eventGuest, finishReveal, newGame, rowCap, vpOf, walkInsOn,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { RULES_VERSION } from '../src/net/protocol';
import { diceCrowdWords } from '../src/ui/diceWords';
import { DICE_LINES } from '../src/ui/Setup';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-152: this file tests PLAN-151 with the freshest-first rush (tests/dice-plan152.test.ts has the cheapest first)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_152, ...DICE_BEFORE_153, ...over.diceRules },
});
function play(c: GameConfig): GameState {
  let s = newGame(c);
  for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
    if (s.phase === 'morning') { s = beginBuying(s); continue; }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const next = aiStep(s);
    if (!next) throw new Error(`stuck in ${s.phase}`);
    s = next;
  }
  return s;
}
/** PLAN-151's customers a day before events at `n` stalls. */
const crowd = (n: number) => n - (n >= 3 ? 1 : 0);

describe('PLAN-151: the settings', () => {
  it('are on by default, and DICE_BEFORE_151 turns them back (the rules version stays 21, raised by PLAN-171 only: the mode is not online)', () => {
    expect(DICE_RULES.priceShift).toEqual({ grape: 2, watermelon: 2, apple: 2, mango: 2 });
    expect(DICE_RULES.guestPay).toEqual({ grape: 7, watermelon: 8, apple: 8, mango: 12 });
    expect([DICE_RULES.fewerCustomers, DICE_RULES.fewerFrom]).toEqual([1, 3]);
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_151 }))).toEqual({
      ...DICE_RULES, ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, fewerCustomers: 0, pooledOrder: 'fresh', orderCeiling: { grape: 5, watermelon: 6, apple: 6, mango: 10 },
      priceShift: { grape: 0, watermelon: 0, apple: 0, mango: 0 }, guestPay: { grape: 5, watermelon: 6, apple: 6, mango: 10 },
    });
    // the owner kept $10 a star, the cost of a die and the standing orders' numbers
    expect(DICE_RULES.cashPerStar).toBe(10);
    expect(DICE_RULES.cost.apple).toEqual({ fresh: 3, okay: 2, notso: 1, unripe: 3 });
    expect(DICE_BEFORE_153.orderCeiling).toEqual({ grape: 5, watermelon: 6, apple: 6, mango: 10 }); // PLAN-153 then raised them
    expect(DICE_VERSION).toBe(18); // PLAN-152, PLAN-153, PLAN-169, PLAN-171 PLAN-172, PLAN-173 PLAN-174, PLAN-175, PLAN-179, PLAN-182 and PLAN-183 raised it from 7
    expect(RULES_VERSION).toBe(21); // PLAN-171 (rules 21) raised it for the standard game's fruit
  });
});

describe('PLAN-151: one customer fewer a day from 3 stalls', () => {
  it('2 stalls keep 2 customers; 3 to 6 stalls have one fewer than the number of stalls, before events', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const s = newGame(config(n, 40 + n));
      expect(walkInsOn(s, 1, null), `${n} stalls`).toBe(crowd(n) - 1);
      expect(s.queue.length, `${n} stalls, day 1`).toBe(crowd(n) - 1);
      expect(s.nextQueue.length, `${n} stalls, day 2`).toBe(crowd(n) - 1);
      const old = newGame(config(n, 40 + n, { diceRules: DICE_BEFORE_151 }));
      expect(old.queue.length).toBe(n - 1);
      // the row's limit is unchanged: an event may still add walk-ins up to the number of stalls plus 2
      expect(rowCap(s)).toBe(n + DICE_RULES.rowExtra);
    }
  });
  it('an event still adds or takes walk-ins from the smaller crowd, and the crowd never goes below the regular', () => {
    const s = newGame(config(4, 9));
    const event = (id: string) => EVENT_CARDS.find((e) => e.id === id)!;
    expect(walkInsOn(s, 2, event('touristBus'))).toBe(Math.min(rowCap(s) - 1, 2 + 3));
    expect(walkInsOn(s, 2, event('monsoon'))).toBe(0);
  });
  it('the standard game is untouched', () => {
    const s = newGame({ ...config(4, 9), dice: false });
    expect(s.queue.length).toBe(3);
  });
});

describe('PLAN-151: customers pay $2 more for each die', () => {
  it('every card of the deck pays $2 more for each fruit than under PLAN-150', () => {
    const now = customerCards(config(4, 1));
    const before = customerCards(config(4, 1, { diceRules: DICE_BEFORE_151 }));
    expect(now.length).toBe(before.length);
    now.forEach((card, i) => {
      expect(card.name).toBe(before[i].name);
      card.wants.forEach((w, k) => expect(w.max, `${card.name} ${w.fruit}`).toBe(before[i].wants[k].max + 2));
    });
  });
  it('a guest pays the new fixed price', () => {
    for (const e of EVENT_CARDS.filter((x) => x.extra)) {
      const s = structuredClone(newGame(config(3, 1)));
      s.event = e;
      for (const w of eventGuest(s)!.wants) expect(w.max, `${e.id} ${w.fruit}`).toBe(DICE_RULES.guestPay[w.fruit]);
    }
    expect(FRUITS.every((f) => DICE_RULES.guestPay[f] === (DICE_BEFORE_151.guestPay[f] + 2))).toBe(true);
  });
});

describe('PLAN-151: with the switch turned back the mode plays PLAN-150 to the last field', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  // [stalls, seed, perks and upgrades on, Market Days on, cash, stars, fingerprint] from the PLAN-150 code.
  // rules 21 (PLAN-171): re-recorded with the grape and watermelon of rules 21 (the old fruit cannot be replayed).
  const BEFORE: [number, number, boolean, boolean, number[], number[], string][] = [
    [4, 99, true, true, [53,  46,  50,  49], [11,  8,  5,  9], '5c4a4bb286435ccc'],
    [3, 7, false, false, [30,  38,  24], [7,  12,  6], '352a3535fc14180b'],
    [2, 5, true, true, [47,  46], [7,  7], 'ded4f218ce908038'],
    [6, 31, true, true, [52,  30,  32,  42,  17,  22], [14,  10,  4,  11,  6,  2], 'dc7796577310de77'],
    [5, 12, false, true, [16,  43,  20,  30,  28], [7,  6,  8,  10,  5], 'feb5e6677b9949d1'],
  ];
  for (const [n, seed, full, md, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}: the same game`, () => {
      const c = config(n, seed, { upgrades: full, core: !full, marketDays: md, diceRules: { ...DICE_BEFORE_151, ...DICE_BEFORE_152, ...DICE_BEFORE_153 } });
      const end = play(c);
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion: _version, ...rest } = end;
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
      // and today's rules play another game from the same seed
      const now = play({ ...c, diceRules: undefined });
      expect(now.phase).toBe('over');
      expect(JSON.stringify({ ...now, config: null })).not.toBe(JSON.stringify({ ...end, config: null }));
    });
  }
});

describe('PLAN-151: the words', () => {
  it('How to play and the set-up page say how many customers come', () => {
    expect(diceCrowdWords()).toBe('One customer for each stall, one fewer from 3 stalls (2 customers at 2 stalls, 3 at 4, 5 at 6), before events.');
    expect(DICE_LINES.join(' ')).toContain(diceCrowdWords());
  });
});
