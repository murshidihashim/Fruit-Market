// PLAN-155: the Dice Market's UX points. The set-up has no switches (every game is the full game); the price step's
// small print; the rivals' dice drawn as large as the room allows; the evening's offers all in sight; the Dice Market's
// own record on its home; Settings from the Dice Market without the online-only switch.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { toStaticHtml } from '../src/ui/cards';
import { DICE_CHOICE, LocalSetup } from '../src/ui/Setup';
import { priceFacts, rivalFit } from '../src/ui/diceSell';
import { diceRecordWords } from '../src/ui/DiceHome';
import { roomHint } from '../src/ui/panel';
import { SettingsScreen } from '../src/ui/Settings';

vi.mock('preact/hooks', () => ({
  useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => undefined],
  useEffect: () => undefined, useLayoutEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }), useMemo: (f: () => unknown) => f(), useCallback: (f: unknown) => f,
}));

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k),
  };
});
const noop = () => undefined;

describe('PLAN-155: the Dice Market set-up has no switches', () => {
  it('neither way to play shows a switch or a rules choice; the game starts with all three on', () => {
    for (const mode of ['computer', 'phone'] as const) {
      const html = toStaticHtml(h(LocalSetup, { mode, edition: 'dice', onBack: noop, onStart: noop }));
      expect(html).not.toMatch(/Perks and favour cards|Market Days and standing orders|>Upgrades<|aria-label="Rules"/);
    }
    expect(DICE_CHOICE).toEqual({ perks: true, upgrades: false, marketDays: true });
    const src = readFileSync('src/ui/Setup.tsx', 'utf8');
    expect(src).toContain("rules === 'dice' ? DICE_CHOICE : undefined");
  });
});

describe('PLAN-155: words and sizes', () => {
  it('the price step says what every customer pays and the most one pays, once when they agree', () => {
    expect(priceFacts(5, 7)).toEqual([{ k: 'Everyone pays', v: 5 }, { k: 'Highest', v: 7 }]);
    expect(priceFacts(6, 6)).toEqual([{ k: 'Everyone pays', v: 6 }]);
  });
  it('rivals\' dice are large where the room allows, then smaller, then counted', () => {
    expect(rivalFit([3, 2], null)).toEqual({ mode: 'big', die: 22 });
    expect(rivalFit([3, 2], 60)).toEqual({ mode: 'big', die: 22 });
    expect(rivalFit([4, 4], 60)).toEqual({ mode: 'small', die: 16 });
    expect(rivalFit([4, 4, 4, 4, 4], 60).mode).toBe('count');
  });
  it('the evening asks for no swipe in the Dice Market; the home shows the mode\'s record', () => {
    expect(roomHint()).toBe('A stall has room for two. Tap a card to choose it.');
    // PLAN-169: the best is cash; a record from before the change has none to show until a game is finished
    expect(diceRecordWords({ played: 4, wins: 2, bestStars: 13, bestCash: 61 })).toBe('Your games 4 · Wins 2 · Best $61');
    expect(diceRecordWords({ played: 1, wins: 0, bestStars: 1 })).toBe('Your games 1 · Wins 0');
  });
  it('Settings from the Dice Market: no reactions switch, the mode\'s own record', () => {
    mem.set('fm.dice.stats', JSON.stringify({ played: 3, wins: 1, bestStars: 12 }));
    const dice = toStaticHtml(h(SettingsScreen, { onBack: noop, dice: true }));
    expect(dice).not.toContain('Show reactions');
    expect(dice).toContain('data-a="dice-stats"');
    expect(dice).toContain('Best cash');
    const classic = toStaticHtml(h(SettingsScreen, { onBack: noop }));
    expect(classic).toContain('Show reactions');
    expect(classic).toContain('Fruit sold');
  });
  it('results of a Dice Market game show no stamps and no next reward', () => {
    const src = readFileSync('src/ui/game/panels/Results.tsx', 'utf8');
    expect(src).toContain('{sum && !diceOn(s.config) && <div class="sbk-sec"><StampsEarned');
    expect(src).toContain('{!diceOn(s.config) && <RewardBox');
  });
});
