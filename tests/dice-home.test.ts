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

describe('How to play: the owner\'s sheet', () => {
  const html = toStaticHtml(h(DiceGuide, {}));
  it('has the sheet\'s parts in its order, in its words', () => {
    const parts = ['Morning', 'Buy', 'Offer', 'Price', 'Rush', 'Night', 'Know your fruits', 'Know your customers', 'Market Days', 'How to win'];
    let from = 0;
    for (const p of parts) { const i = html.indexOf(p, from); expect(i, p).toBeGreaterThan(-1); from = i; }
    expect(html).toContain(GUIDE_TITLE);
    expect(html).toContain('2–6 players · 7 days · Most cash wins');
    expect(html).toContain('Rotate the first buyer clockwise each day. Use your Favour before buying.');
    expect(html).toContain('Walk-ins remain face down until buying ends.');
    expect(html).toContain('Take turns in reverse buying order. Each fruit can only serve one customer.');
    expect(html).toContain('Customers buy the cheapest eligible fruits first.');
    expect(html).toContain('On a tie Rosa sells first, then freshest fruit, then Offer order.');
    expect(html).toContain('the stall that sold the most fruits wins the customer card');
    expect(html).toContain('Offer order breaks ties. Win a filled card to draw a Favour through Day 6. Partial orders pay cash only.'); // PLAN-169
    expect(html).toContain('Market Days — Days 3 &amp; 5');
    expect(html).toContain('Most cash after Day 7 wins!');
    expect(html).toContain('If tied, the win is shared.'); // PLAN-169
  });
  it('its numbers are the game\'s: 4 to buy, 8 on the rack, $1 at least, the fruits\' prices and start numbers', () => {
    expect(html).toContain(`Buy up to ${DICE_RULES.buy} fruits`);
    expect(DICE_RULES.buy).toBe(4);
    expect(html).toContain(`Store up to ${DICE_RULES.rack} fruits`);
    expect(DICE_RULES.rack).toBe(8);
    expect(html).toContain('Charge at least $1.');
    expect(html).not.toMatch(/remaining = 1|\bstars?\b/); // PLAN-169: no stars
    // the owner's sheet: Grape $2 starts at 4, Watermelon $2 at 3, Apple $3 at 6, Mango $4 at 5 (rules 21, PLAN-171)
    expect([buysAt('grape'), buysAt('watermelon'), buysAt('apple'), buysAt('mango')]).toEqual([2, 2, 3, 4]);
    expect([startsAt('grape'), startsAt('watermelon'), startsAt('apple'), startsAt('mango')]).toEqual([4, 3, 6, 5]);
    expect(html).toContain('Mangoes showing 5 or 4 are green. They become sellable at 3.');
    expect(DICE_RULES.offerOrder).toBe('reverse');
    expect(DICE_RULES.pooledOrder).toBe('price');
  });
  it('the customers\' table: Premium Fresh only, Everyday Fresh and Okay, Bargain any', () => {
    const rows = html.split('<tr>').slice(2).map((r) => (r.match(/aria-label="(yes|no)"/g) ?? []).map((x) => x.includes('yes')));
    expect(rows).toEqual([[true, false, false], [true, true, false], [true, true, true]]);
  });
  it('no emoji, and the full rules are one tap away', () => {
    expect(html).not.toMatch(/[\u{1F000}-\u{1FAFF}\u{2B50}\u{2605}]/u);
    expect(html).toContain('data-a="guide-more"');
  });
});

describe('the Dice Market\'s home', () => {
  const noop = () => undefined;
  const props = { notice: null, onContinue: noop, onNewGame: noop, onComputer: noop, onOnePhone: noop, onGuide: noop, onClassic: noop, onSettings: noop, onFriends: noop, room: null, onRoom: noop };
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
