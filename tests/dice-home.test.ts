// PLAN-154: the app opens on the Dice Market. Its How to play is the owner's one-page sheet (DiceGuide.tsx), with every
// number the game sets read from the mode's settings; its saved game has a slot of its own ('dice'), and a Dice Market
// game saved in the shared slot before moves there; the Classic Fruit Market is a separate edition, and Back on its home
// returns to the Dice Market's.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { DICE_RULES, newGame, type GameConfig } from '../src/engine/game';
import { AI_VERSION, RULES_VERSION } from '../src/net/protocol';
import { androidBack, browserBack, isAway, startOverTo, type NavState } from '../src/ui/appNav';
import { toStaticHtml } from '../src/ui/cards';
import { DiceGuide, GUIDE_TITLE, buysAt, startsAt } from '../src/ui/DiceGuide';
import { DiceHome } from '../src/ui/DiceHome';
import { localGame } from '../src/ui/Setup';
import { consumeSaveNotice, loadGame, loadGames, moveDiceSave, saveGame, slotKey, slotOf, SAVE_VERSION } from '../src/ui/store';

// The pages are drawn as plain HTML (cards.ts toStaticHtml): a hook keeps its first value.
vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k),
  };
  consumeSaveNotice();
});

const me = { name: 'Ana', avatar: 'a' };
const seats = [{ kind: 'ai' as const, level: 'normal' as const, name: '' }];
const diceCfg = (seed = 3): GameConfig => localGame(me, seats, ['a', 'b'], ['', ''], 7, seed, { perks: true, upgrades: true, marketDays: true });
const classicCfg = (seed = 4): GameConfig => localGame(me, seats, ['a', 'b'], ['', ''], 10, seed);
const at = (more: Partial<NavState> = {}): NavState => ({ screen: 'home', homeTab: 'market', popup: null, swap: false, from: 'home', edition: 'dice', ...more });

describe('How to play, Quick ref: the player aid (the owner\'s sheet before PLAN-161)', () => {
  const html = toStaticHtml(h(DiceGuide, {}));
  it('six parts in Learn\'s order: scoring, every morning, the day, customers, Market Days, turn order', () => {
    const parts = ['Objective &amp; scoring', 'Every morning', 'Event', 'Lorry', 'Buy · Offer · Rush', 'Buy', 'Offer', 'Price', 'Rush', 'Night', 'Customers &amp; freshness', 'Market Days', 'Turn order &amp; priorities'];
    let from = 0;
    for (const p of parts) { const i = html.indexOf(p, from); expect(i, p).toBeGreaterThan(-1); from = i; }
    expect(GUIDE_TITLE).toBe('Fruit Market — How to Play');
    expect(html).toContain('Most stars after Day 7 wins. Tie: most cash.');
    expect(html).toContain('<b>Completed cards</b> earn their stars');
    expect(html).toContain('least cash');
    expect(html).toContain('walk-ins face down');
  });
  it('its numbers are the game\'s: 4 to buy, 8 on the rack, $1 at least, $10 a star, the fruits\' prices and start numbers', () => {
    expect(html).toContain(`Up to <b>${DICE_RULES.buy}</b> dice`);
    expect(DICE_RULES.buy).toBe(4);
    expect(html).toContain(`rack holds <b>${DICE_RULES.rack}</b>`);
    expect(DICE_RULES.rack).toBe(8);
    expect(html).toContain('per fruit for every card you offered it to');
    expect(html).toMatch(/every \$10 left/);
    expect([buysAt('blueberry'), buysAt('watermelon'), buysAt('apple'), buysAt('mango')]).toEqual([2, 3, 3, 4]);
    expect([startsAt('blueberry'), startsAt('watermelon'), startsAt('apple'), startsAt('mango')]).toEqual([3, 4, 6, 5]);
    expect(html).toContain('Mango arrives green (5, 4); sells from 3.');
    expect(DICE_RULES.offerOrder).toBe('reverse');
    expect(DICE_RULES.pooledOrder).toBe('price');
  });
  it('the customers\' marks: 3+ Fresh only, 2+ Okay or better, 1+ any', () => {
    expect(html).toContain('<b>3+</b> Fresh only, <b>2+</b> Okay or better, <b>1+</b> any');
  });
  it('no emoji', () => {
    expect(html).not.toMatch(/[\u{1F000}-\u{1FAFF}\u{2B50}\u{2605}]/u);
  });
});

describe('the Dice Market\'s home', () => {
  const noop = () => undefined;
  const props = { notice: null, onContinue: noop, onNewGame: noop, onComputer: noop, onOnePhone: noop, onGuide: noop, onClassic: noop, onSettings: noop };
  it('offers the two ways to play, How to play and, apart, the Classic icon; nothing of the Classic game\'s modes', () => {
    const html = toStaticHtml(h(DiceHome, { ...props, game: null }));
    for (const a of ['dice-computer', 'dice-phone', 'guide', 'classic', 'settings']) expect(html).toContain(`data-a="${a}"`);
    expect(html).not.toMatch(/League|Sprint|Daily|Quick Match|Private Room|continue-dice/);
  });
  it('a waiting Dice Market game shows Continue and New game', () => {
    const g = newGame(diceCfg());
    const html = toStaticHtml(h(DiceHome, { ...props, game: g }));
    expect(html).toContain('data-a="continue-dice"');
    expect(html).toContain('data-a="dice-new"');
  });
});

describe('the Dice Market\'s saved game', () => {
  it('has its own slot, apart from the Classic game\'s', () => {
    expect(slotOf(diceCfg())).toBe('dice');
    expect(slotOf(classicCfg())).toBe('play');
    const d = newGame(diceCfg()), c = newGame(classicCfg());
    saveGame(d); saveGame(c);
    expect(loadGames()).toEqual({ dice: d, play: c });
  });
  it('a Dice Market game saved in the shared slot before is moved to its own, unless one is there already', () => {
    const d = newGame(diceCfg());
    mem.set(slotKey('play'), JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: d }));
    expect(loadGame('play')).toBeNull();
    expect(loadGame('dice')).toEqual(d);
    expect(mem.has(slotKey('play'))).toBe(false);
    const other = newGame(diceCfg(9));
    mem.set(slotKey('play'), JSON.stringify({ v: SAVE_VERSION, rules: RULES_VERSION, ai: AI_VERSION, game: other }));
    moveDiceSave();
    expect(loadGame('dice')).toEqual(d);
    expect(mem.has(slotKey('play'))).toBe(false);
    // a Classic game in the shared slot stays where it is
    const c = newGame(classicCfg());
    saveGame(c);
    moveDiceSave();
    expect(loadGame('play')).toEqual(c);
  });
  it('Start over on a waiting Dice Market game leads to its set-up', () => {
    expect(startOverTo('dice')).toEqual({ screen: 'setup' });
  });
});

describe('the Classic edition is apart, and Back leads home to the Dice Market', () => {
  it('the Dice Market\'s home is the one place that is not "away"; Classic\'s home is', () => {
    expect(isAway(at())).toBe(false);
    expect(isAway(at({ edition: 'classic' }))).toBe(true);
  });
  it('Back on Classic\'s home: its Market tab first, then the Dice Market; on the Dice Market\'s home Android leaves the app', () => {
    expect(androidBack(at({ edition: 'classic', homeTab: 'rules' }))).toEqual({ kind: 'market' });
    expect(androidBack(at({ edition: 'classic' }))).toEqual({ kind: 'dice' });
    expect(browserBack(at({ edition: 'classic' }))).toEqual({ kind: 'dice' });
    expect(androidBack(at())).toEqual({ kind: 'exitApp' });
    expect(browserBack(at())).toEqual({ kind: 'none' });
    expect(androidBack(at({ screen: 'guide' }))).toEqual({ kind: 'screen', to: 'home' });
  });
});
