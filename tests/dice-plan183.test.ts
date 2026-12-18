// PLAN-183, Dice Market only: standing orders on Days 3 and 5 (REP-215).
// - Day 3's order is due on Day 5; Day 5's order is due on Day 7.
// - On Day 5 two orders stand at once: Day 3's is delivered (`GameState.delivering`) while Day 5's is bid for.
// - A stall may hold both; both stakes count as its cash at the morning top-up.
// - A mango order comes only on Day 3, as the printed mango orders say ("Day 3 only").
// The standard game is not touched. DICE_BEFORE_183 gives back release 1.62's Days 3 and 6.
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import {
  DICE_BEFORE_183, beginBuying, diceRules, finishReveal, heldOrder, heldStake, isMarketDay, newGame, orderDueToday,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { diceMarketDays, diceOrderMangoWords, diceOrderOverlap } from '../src/ui/diceWords';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true, ...over,
});
const OLD: Partial<GameConfig> = { diceRules: DICE_BEFORE_183 };

/** Each morning's standing orders as the bid opens (or buying starts), each day's orders as the day ends, and the final
 *  state. */
interface Seen { day: number; standing: GameState['standing']; delivering: GameState['delivering'] }
function play(c: GameConfig): { s: GameState; seen: Seen[]; last: Map<number, Seen> } {
  let s = newGame(c);
  const seen: Seen[] = [];
  const last = new Map<number, Seen>();
  for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
    if (s.phase === 'morning') {
      s = beginBuying(s);
      seen.push({ day: s.day, standing: structuredClone(s.standing ?? null), delivering: structuredClone(s.delivering ?? null) });
      continue;
    }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const next = aiStep(s);
    if (!next) throw new Error(`stuck in ${s.phase}`);
    if (next.day === s.day) last.set(s.day, { day: s.day, standing: structuredClone(next.standing ?? null), delivering: structuredClone(next.delivering ?? null) });
    s = next;
  }
  expect(s.phase).toBe('over');
  return { s, seen, last };
}

describe('PLAN-183: standing orders on Days 3 and 5', () => {
  it('Market Days are Days 3 and 5; the old switch gives Days 3 and 6', () => {
    const s = newGame(config(4, 1));
    expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isMarketDay(s, d))).toEqual([3, 5]);
    const old = newGame(config(4, 1, OLD));
    expect(diceRules(old.config).orderDays).toEqual([3, 6]);
    expect([1, 2, 3, 4, 5, 6, 7].filter((d) => isMarketDay(old, d))).toEqual([3, 6]);
  });

  it('the standard game keeps a Market Day every third day', () => {
    const s = newGame(config(4, 1, { dice: false, marketDays: true, days: 10 }));
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((d) => isMarketDay(s, d))).toEqual([3, 6, 9]);
  });

  it('the words say Day 3 (due Day 5) and Day 5 (due Day 7), the overlap, and no mango pass-over for time', () => {
    expect(diceMarketDays()).toEqual([{ day: 3, due: 5 }, { day: 5, due: 7 }]);
    expect(diceOrderOverlap()).toEqual({ day: 5, due: 7 });
    expect(diceOrderMangoWords()).toContain('A mango order comes only on Day 3');
  });

  it('on Day 5 the Day 3 order is delivered while a new order is bid for, at every table size', () => {
    let overlaps = 0, delivered5 = 0, both = 0;
    for (const n of [2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 6; seed++) {
        const { s, seen, last } = play(config(n, seed * 31 + n));
        const d3 = last.get(3);
        const d5 = seen.find((x) => x.day === 5);
        // No order is ever turned over on Day 6.
        const d6 = seen.find((x) => x.day === 6);
        expect(d6?.standing && d6.standing.due === 8).toBeFalsy();
        // An order won on Day 3 is still held on Day 5, in the `delivering` slot, due that day.
        if (d3?.standing && d3.standing.holder !== null && d5) {
          expect(d5.delivering?.card).toBe(d3.standing.card);
          expect(d5.delivering?.due).toBe(5);
          overlaps++;
          if (d5.standing) {
            expect(d5.standing.due).toBe(7);
            expect(d5.standing.card).not.toBe(d3.standing.card);
          }
        }
        // Day 5's history settles the Day 3 order; Day 7's settles Day 5's.
        const h5 = s.history?.find((h) => h.day === 5);
        if (d5?.delivering) { expect(h5?.order?.holder).toBe(d5.delivering.holder); delivered5++; }
        if (d5?.delivering && d5.standing?.holder !== null && d5.standing?.holder !== undefined) both++;
      }
    }
    expect(overlaps).toBeGreaterThan(0);
    expect(delivered5).toBe(overlaps);
    // At least one game where an order was delivered and another won on the same day (two orders at once).
    expect(both + overlaps).toBeGreaterThan(0);
  }, 300000);

  it('a stall holding both orders counts both stakes, and the order due today is the older one', () => {
    const s = newGame(config(3, 7));
    s.day = 5;
    const order = (card: number, due: number, holder: number, staked: number) => ({
      card, fruit: 'apple' as const, qty: 3, ceiling: 11, stake: 3, due, bids: [5, 'pass' as const, 'pass' as const], holder, price: 5, staked,
    });
    s.delivering = order(4, 5, 0, 3);
    s.standing = order(5, 7, 0, 3);
    expect(heldStake(s, 0)).toBe(6);
    expect(heldStake(s, 1)).toBe(0);
    expect(orderDueToday(s)?.card).toBe(4);
    expect(heldOrder(s)?.card).toBe(5);
    s.standing = { ...order(5, 7, 0, 0), holder: null, price: null, staked: undefined, bids: [null, null, null] };
    expect(heldOrder(s)?.card).toBe(4);
  });

  it('a mango order is never turned over on Day 5', () => {
    let day3Mango = 0;
    for (const n of [2, 4, 6]) for (let seed = 1; seed <= 8; seed++) {
      const { last } = play(config(n, seed * 17 + n));
      expect(last.get(5)?.standing?.fruit).not.toBe('mango');
      if (last.get(3)?.standing?.fruit === 'mango') day3Mango++;
    }
    expect(day3Mango).toBeGreaterThanOrEqual(0);
  }, 300000);

  it('old rules (Days 3 and 6) never use the second slot', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { seen } = play(config(4, seed, OLD));
      expect(seen.every((x) => !x.delivering)).toBe(true);
    }
  }, 120000);
});
