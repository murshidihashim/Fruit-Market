// PLAN-153, Dice Market only. (1) A standing order's highest bid is $3 above the dearest customer card for its fruit
// ($9 grape, $10 watermelon or apple, $13 mango), so winning an order can pay more than selling to a customer.
// (2) The levels fit their names: Normal buys only for the cards it can see, Hard also buys spare dice for later
// days, reads a card back by the deck's average order and bids for orders as Normal does.
// With DICE_BEFORE_153 and the computer of DICE_AI_BEFORE_153 the mode plays release 1.43.0 to the last field: the
// fingerprints below were made by that release's code (commit 0df6004) with its own rules.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DICE_AI, DICE_AI_BEFORE_153, DICE_LEVEL, aiStep } from '../src/engine/ai';
import { FRUITS } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_153, DICE_RULES, DICE_VERSION, beginBuying, customerCards, diceRules, finishReveal, newGame, vpOf,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { RULES_VERSION } from '../src/net/protocol';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-169: these tests play the rules with stars (DICE_BEFORE_169) unless a test names its own
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...over.diceRules },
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
    expect(DICE_RULES.orderCeiling).toEqual({ grape: 9, watermelon: 11, apple: 11, mango: 14 }); // PLAN-172 kept the $3
    const cards = customerCards(config(4, 1, { diceRules: undefined }));
    for (const f of FRUITS) {
      const dearest = Math.max(...cards.flatMap((c) => c.wants.filter((w) => w.fruit === f).map((w) => w.max)));
      expect(DICE_RULES.orderCeiling[f]).toBe(dearest + 3);
      expect(DICE_RULES.orderCeiling[f]).toBeGreaterThan(DICE_RULES.guestPay[f]);
    }
    // stakes and stars unchanged
    expect(DICE_RULES.orderStake).toEqual({ grape: 2, watermelon: 3, apple: 3, mango: 4 });
    expect(DICE_RULES.orderVp).toEqual({ grape: 2, watermelon: 2, apple: 2, mango: 3 });
  });
  it('DICE_BEFORE_153 turns the old highest bids back; a version-8 game in progress is stale (the rules version stays 21, raised by PLAN-171 only)', () => {
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_153 }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, orderCeiling: { grape: 5, watermelon: 6, apple: 6, mango: 10 } });
    expect(DICE_VERSION).toBe(18); // PLAN-169, PLAN-171 PLAN-172, PLAN-173 PLAN-174, PLAN-175, PLAN-179, PLAN-182 and PLAN-183 raised it from 9
    expect(RULES_VERSION).toBe(21); // PLAN-171 (rules 21) raised it for the standard game's fruit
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
  // rules 21 (PLAN-171): re-recorded with the grape and watermelon of rules 21 (the old fruit cannot be replayed).
  const BEFORE: [number, number, boolean, boolean, number[], number[], string][] = [
    [4, 99, true, true, [26,  38,  45,  51], [6,  13,  7,  13], '0ee7c5329799b3cb'],
    [3, 7, false, false, [33,  32,  12], [6,  13,  3], '5829909c653d07a9'],
    [2, 5, true, true, [77,  80], [8,  7], 'e7f4d7fc990776a7'],
    [6, 31, true, true, [49,  46,  25,  39,  61,  35], [11,  9,  6,  11,  12,  6], '07002933705e76ba'],
    [5, 12, false, true, [45,  47,  40,  56,  30], [7,  8,  8,  15,  7], 'bb5ebed76b263de7'],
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
