// PLAN-152, Dice Market only: a customer takes the dice at the lowest price first (`pooledOrder` 'price'), and the
// freshest only breaks a level price; then the Haggler, then the earlier buyer. Too-dear dice are still never bought,
// and the card still goes to the stall that sold the most dice to it.
// With DICE_BEFORE_152 the mode plays PLAN-151 to the last field: the fingerprints below were made by the PLAN-151 code
// (commit b4ceaf7) with its own rules, and are matched here by today's code with the switch turned back.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { FRUITS, prefOf, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169,
  DICE_BEFORE_152, DICE_BEFORE_153, DICE_RULES, DICE_VERSION, activePlayer, beginBuying, cardVp, customerCards, diceRules, emptyStock, endBuyTurn, finishReveal,
  newGame, passOffer, placeDie, submitPrices, vpOf,
  type Customer, type GameConfig, type GameState, type RushCard,
} from '../src/engine/game';
import { RULES_VERSION } from '../src/net/protocol';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-169: these tests play the rules with stars (DICE_BEFORE_169) unless a test names its own
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...over.diceRules },
});
type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
function customer(c: GameConfig, id: number, name: string): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card) };
}
/** A day-1 table at the Offer step: one customer (id 101), these racks, buying order 0, 1, 2, ... */
function table(name: string, racks: Dice[], over: Partial<GameConfig> = {}): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, name);
  s.queue = [];
  s.players.forEach((pl) => { pl.trait = null; pl.favours = []; pl.cash = DICE_RULES.startCash; pl.upgrades = []; });
  racks.forEach((r, p) => setRack(s, p, r));
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
type Put = [FruitId, number];
/** Each stall places its dice on customer 101 in its Offer turn, then every stall sets its prices. */
function rush(s: GameState, plan: Record<number, Put[]>, prices: Record<number, Partial<Record<FruitId, number>>>): RushCard {
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const next = plan[p]?.shift();
    s = next ? placeDie(s, p, 101, next[0], next[1] - 1) : passOffer(s, p);
  }
  for (const [p, set] of Object.entries(prices)) if (s.phase === 'bid' && s.asks?.[Number(p)] === null) s = submitPrices(s, Number(p), set);
  expect(s.phase).toBe('reveal');
  return s.results!.rush!.find((c) => c.customerId === 101)!;
}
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
const sales = (card: RushCard) => card.sales!.map((x) => [x.player, x.dice.map((d) => d.pos + 1), x.paid]);

describe('PLAN-152: the setting', () => {
  it('is on by default, and DICE_BEFORE_152 turns it back (the rules version stays 20: the mode is not online)', () => {
    expect(DICE_RULES.pooledOrder).toBe('price');
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_152 }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, pooledOrder: 'fresh' });
    expect(DICE_VERSION).toBe(10); // PLAN-153 and PLAN-169 raised it from 8
    expect(RULES_VERSION).toBe(20);
  });
});

describe('PLAN-152: a customer takes the lowest price first', () => {
  // Aisyah wants 3 watermelons and pays up to $7 for each (RULES.md's example).
  const racks: Dice[] = [{ watermelon: [4, 3] }, { watermelon: [4] }, { watermelon: [2, 2] }];
  const plan = (): Record<number, Put[]> => ({ 0: [['watermelon', 4], ['watermelon', 3]], 1: [['watermelon', 4]], 2: [['watermelon', 2], ['watermelon', 2]] });
  const prices = { 0: { watermelon: 6 }, 1: { watermelon: 5 }, 2: { watermelon: 4 } };
  it('the rule book\'s example: the two 2s at $4, then the 4 at $5; the dearest stall sells nothing', () => {
    const card = rush(table('Aisyah', racks), plan(), prices);
    expect(sales(card)).toEqual([[2, [2, 2], 8], [1, [4], 5]]);
    expect(card.winner).toBe(2);
    expect(card.complete).toBe(true);
    expect(card.offers.find((o) => o.player === 0)!.why).toBe('price');
  });
  it('the same table with the switch back: the freshest first, as before', () => {
    const card = rush(table('Aisyah', racks, { diceRules: DICE_BEFORE_152 }), plan(), prices);
    expect(sales(card)).toEqual([[0, [4, 3], 12], [1, [4], 5]]);
    expect(card.winner).toBe(0);
  });
  it('a level price goes to the fresher die', () => {
    const card = rush(table('Aisyah', [{ watermelon: [2, 2, 2] }, { watermelon: [4] }]), { 0: [['watermelon', 2], ['watermelon', 2], ['watermelon', 2]], 1: [['watermelon', 4]] }, { 0: { watermelon: 5 }, 1: { watermelon: 5 } });
    expect(sales(card)).toEqual([[0, [2, 2], 10], [1, [4], 5]]);
    expect(card.offers.find((o) => o.player === 0)!.dice.length).toBe(3);
  });
});

describe('PLAN-152: with the switch turned back the mode plays PLAN-151 to the last field', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  // [stalls, seed, perks and upgrades on, Market Days on, cash, stars, fingerprint] from the PLAN-151 code.
  const BEFORE: [number, number, boolean, boolean, number[], number[], string][] = [
    [4, 99, true, true, [56, 39, 41, 50], [8, 2, 14, 15], 'a8f5545ee3622c46'],
    [3, 7, false, false, [11, 29, 15], [6, 9, 4], 'e9f938f40a9811a8'],
    [2, 5, true, true, [61, 60], [7, 7], 'd9ded38d8a60f2e5'],
    [6, 31, true, true, [70, 94, 38, 58, 50, 57], [9, 13, 8, 5, 9, 13], '439593db5bf750f4'],
    [5, 12, false, true, [27, 35, 38, 53, 35], [9, 4, 8, 8, 12], '09878cf7f9ce31c4'],
  ];
  for (const [n, seed, full, md, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}: the same game`, () => {
      const c = config(n, seed, { upgrades: full, core: !full, marketDays: md, diceRules: { ...DICE_BEFORE_152, ...DICE_BEFORE_153 } });
      const end = play(c);
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion: _version, ...rest } = end;
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
      // and today's rules play another game from the same seed, to the end
      const now = play({ ...c, diceRules: undefined });
      expect(now.phase).toBe('over');
      expect(JSON.stringify({ ...now, config: null })).not.toBe(JSON.stringify({ ...end, config: null }));
    });
  }
});
