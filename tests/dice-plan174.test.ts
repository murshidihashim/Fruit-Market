// PLAN-174: in a Dice Market the upgrades are on sale every evening, Day 1 to the day before the last; still one an
// evening and two a stall. DICE_BEFORE_174 gives back the evenings after Market Days (Day 3 and Day 6); the standard
// game keeps those.
import { describe, expect, it } from 'vitest';
import { MAX_UPGRADES } from '../src/engine/data';
import { aiStep } from '../src/engine/ai';
import { DICE_BEFORE_174, DICE_RULES, beginBuying, finishReveal, isDraftNight, newGame, type GameConfig, type GameState } from '../src/engine/game';

const config = (n: number, seed = 1, dice = true, diceRules?: GameConfig['diceRules']): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice,
  ...(diceRules ? { diceRules } : {}),
});
const nights = (c: GameConfig) => [1, 2, 3, 4, 5, 6, 7].filter((d) => isDraftNight(newGame(c), d));

describe('PLAN-174: which evenings sell upgrades', () => {
  it('a Dice Market: every evening but the last; turned back or the standard game: Day 3 and Day 6', () => {
    expect(DICE_RULES.dailyUpgrades).toBe(true);
    expect(nights(config(4))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(nights(config(4, 1, true, DICE_BEFORE_174))).toEqual([3, 6]);
    expect(nights(config(4, 1, false))).toEqual([3, 6]);
  });
  it('over 40 whole games: at most one build a stall an evening, two a stall, none on the last evening; some before Day 3', () => {
    let early = 0;
    for (let g = 0; g < 40; g++) {
      let s: GameState = newGame(config(2 + (g % 5), 500 + g));
      const before = new Map<string, number>();
      for (let i = 0; i < 30000 && s.phase !== 'over'; i++) {
        const prev = s;
        s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s)!;
        s.players.forEach((pl, p) => {
          const was = prev.players[p].upgrades.length;
          if (pl.upgrades.length > was) {
            expect(pl.upgrades.length - was).toBe(1);
            const key = `${p}:${s.day}`;
            expect(before.has(key)).toBe(false);
            before.set(key, 1);
            expect(s.day).toBeLessThan(s.config.days);
            if (s.day < 3) early++;
          }
          expect(pl.upgrades.length).toBeLessThanOrEqual(MAX_UPGRADES);
        });
      }
      expect(s.phase).toBe('over');
    }
    expect(early).toBeGreaterThan(0);
  });
});
