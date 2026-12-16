// PLAN-153, Dice Market only. (1) A standing order's highest bid is $3 above the dearest customer card for its fruit
// ($9 blueberry, $10 watermelon or apple, $13 mango), so winning an order can pay more than selling to a customer.
// (2) The levels fit their names: Normal buys only for the cards it can see, Hard also buys spare dice for later
// days, reads a card back by the deck's average order and bids for orders as Normal does.
// With DICE_BEFORE_153 and the computer of DICE_AI_BEFORE_153 the mode plays release 1.43.0 to the last field: the
// fingerprints below were made by that release's code (commit 0df6004) with its own rules.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DICE_AI, DICE_AI_BEFORE_153, DICE_LEVEL, aiStep } from '../src/engine/ai';
import { FRUITS } from '../src/engine/data';
import { DICE_BEFORE_169,
  DICE_BEFORE_153, DICE_RULES, DICE_VERSION, beginBuying, customerCards, diceRules, finishReveal, newGame, vpOf,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { RULES_VERSION } from '../src/net/protocol';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-169: these tests play the rules with stars (DICE_BEFORE_169) unless a test names its own
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...over.diceRules },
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

describe('PLAN-153: standing orders pay more than a customer can', () => {
  it('the highest bid is $3 above the dearest customer card of the fruit, and above every guest', () => {
    expect(DICE_RULES.orderCeiling).toEqual({ blueberry: 9, watermelon: 10, apple: 10, mango: 13 });
    const cards = customerCards(config(4, 1));
    for (const f of FRUITS) {
      const dearest = Math.max(...cards.flatMap((c) => c.wants.filter((w) => w.fruit === f).map((w) => w.max)));
      expect(DICE_RULES.orderCeiling[f]).toBe(dearest + 3);
      expect(DICE_RULES.orderCeiling[f]).toBeGreaterThan(DICE_RULES.guestPay[f]);
    }
    // stakes and stars unchanged
    expect(DICE_RULES.orderStake).toEqual({ blueberry: 2, watermelon: 3, apple: 3, mango: 4 });
    expect(DICE_RULES.orderVp).toEqual({ blueberry: 2, watermelon: 2, apple: 2, mango: 3 });
  });
  it('DICE_BEFORE_153 turns the old highest bids back; a version-8 game in progress is stale (the rules version stays 20)', () => {
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_153 }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, orderCeiling: { blueberry: 5, watermelon: 6, apple: 6, mango: 10 } });
    expect(DICE_VERSION).toBe(10); // PLAN-169 raised it from 9
    expect(RULES_VERSION).toBe(20);
  });
});

describe('PLAN-153: the levels', () => {
  it('Easy plans for today only, Normal also for the cards it can see, Hard also buys spare dice for later days', () => {
    expect(DICE_LEVEL.easy).toMatchObject({ ahead: false, spec: false });
    expect(DICE_LEVEL.normal).toMatchObject({ ahead: true, spec: false, read: 'deck' });
    expect(DICE_LEVEL.hard).toMatchObject({ ahead: true, spec: true, read: 'deck', backs: true, model: true });
    expect(DICE_AI.orderConf.hard).toBe(DICE_AI.orderConf.normal);
    expect(DICE_AI.orderMargin.hard).toBe(DICE_AI.orderMargin.normal);
    expect(DICE_AI.orderRivalTop.hard).toBe(1);
    // and what it replaced, for the fingerprints below
    expect(DICE_AI_BEFORE_153.levels).toEqual({ normal: { spec: true }, hard: { read: 'best' } });
  });
});

describe('PLAN-153: with the switch and the old computer the mode plays release 1.43.0 to the last field', () => {
  useDiceAiBefore153();
  // [stalls, seed, perks and upgrades on, Market Days on, cash, stars, fingerprint] from the 1.43.0 code.
  const BEFORE: [number, number, boolean, boolean, number[], number[], string][] = [
    [4, 99, true, true, [52, 40, 37, 46], [11, 6, 9, 15], '3bbb9e4b955e42ec'],
    [3, 7, false, false, [37, 29, 23], [9, 6, 6], '58934f4d1d47901f'],
    [2, 5, true, true, [62, 69], [5, 9], '4a2e33cf4b5cbbd0'],
    [6, 31, true, true, [55, 95, 30, 43, 43, 50], [15, 12, 8, 6, 7, 13], '3c61aabaa3bc0e97'],
    [5, 12, false, true, [17, 32, 43, 65, 35], [7, 7, 12, 8, 11], '614c554aa2d9a39e'],
  ];
  for (const [n, seed, full, md, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}: the same game`, () => {
      const c = config(n, seed, { upgrades: full, core: !full, marketDays: md, diceRules: DICE_BEFORE_153 });
      const end = play(c);
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion: _version, ...rest } = end;
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
    });
  }
});
