// PLAN-149, review fixes: what four independent checks of the package found and what was changed for it.
//  - the set-up page went on describing Market Days with their switch off;
//  - the order's column cut its words short on a phone (the stake's line in the rush, the note under the card);
//  - the bid board's last line ("Fewer ... the stake is lost") lay under the bid bar on a short phone;
//  - a stall short of the stake had a mark too long for its place among the bidders;
//  - the computers' upgrade choice under the older rules was handed the whole game instead of the stall's own view.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiStep, diceUpgrade, pickUpgrade } from '../src/engine/ai';
import {
  DICE_BEFORE_149A, DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183, beginBuying, bidOrder, activePlayer, finishReveal, newGame, publicView,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { DiceBid, bidLines, stakeMissed } from '../src/ui/diceOrder';
import { diceMarketDayWords } from '../src/ui/diceWords';
import { DICE_LINES, DICE_NO_MARKET_DAYS, diceLines } from '../src/ui/Setup';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true, ...over,
});
const step = (s: GameState): GameState => {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  const n = aiStep(s);
  if (!n) throw new Error(`stuck in ${s.phase}`);
  return n;
};
const text = (node: Parameters<typeof toStaticHtml>[0]) => toStaticHtml(node).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const css = readFileSync(new URL('../src/ui/diceOrder.css', import.meta.url), 'utf8');
/** The declarations of the first rule whose selector is exactly `sel`. */
const rule = (sel: string): string => {
  const at = css.split('\n').find((l) => l.trim().startsWith(`${sel} {`));
  if (!at) throw new Error(`no rule ${sel}`);
  return at.slice(at.indexOf('{'));
};

describe('PLAN-149 review: the set-up page follows the Market Days switch', () => {
  it('on: the page says what Market Days add; off: it says the game has none, and describes no order', () => {
    expect(diceLines(true)).toEqual(DICE_LINES);
    const off = diceLines(false);
    expect(off).not.toContain(diceMarketDayWords());
    expect(off.join(' ')).not.toMatch(/standing order is turned over|bid for it|due day/);
    expect(off[off.length - 1]).toBe(DICE_NO_MARKET_DAYS);
    // every other line is the same
    expect(off.slice(0, -1)).toEqual(DICE_LINES.filter((l) => l !== diceMarketDayWords()));
    expect(off.length).toBe(DICE_LINES.length);
  });
});

describe('PLAN-149 review: the order\'s words fit a phone', () => {
  it('the stake\'s line in the rush may wrap, and the lost stake\'s words stand smaller: neither is cut at the column\'s edge', () => {
    expect(rule('.do-sold .sl-extra')).toContain('white-space: normal');
    expect(rule('.do-sold .do-lost')).toContain('font-size: 0.625rem');
  });
  it('the note under the order\'s card is one line and never squeezed by the tray', () => {
    expect(rule('.do-oz-hd')).toContain('flex: none');
    expect(rule('.do-oz-hd > small')).toContain('white-space: nowrap');
  });
  it('what a bid means is three one-line keys, so the stake\'s loss is on the board without scrolling', () => {
    let s = newGame(config(4, 11));
    for (let i = 0; i < 9000 && !(s.day === 3 && s.phase === 'order'); i++) s = step(s);
    expect(s.phase).toBe('order');
    const o = s.standing!;
    const keys = bidLines(s, 0, o, 3).map((l) => l.k);
    expect(keys).toEqual(['If you win', `All ${o.qty}`, 'One short']); // PLAN-185
    for (const k of keys) expect(k.length).toBeLessThanOrEqual(10);
    expect(bidLines(s, 0, o, 3)[2].v).toContain('is lost');
  });
  it('a stall passed over for want of the stake is marked in two words among the bids', () => {
    let m = newGame(config(4, 11));
    for (let i = 0; i < 9000 && !(m.day === 3 && m.phase === 'morning'); i++) m = step(m);
    m = structuredClone(m);
    m.players[0].cash = 1;
    let s = beginBuying(m);
    expect(s.phase).toBe('order');
    // one rival bids, the others pass (stall 0 was passed before the bidding: it has less than the stake)
    for (let i = 0; i < 8 && s.phase === 'order'; i++) { const p = activePlayer(s); s = bidOrder(s, p, s.standing!.bids.some((x) => typeof x === 'number') ? null : 2); }
    const o = s.standing!;
    expect(o.holder).not.toBeNull();
    expect(o.bids[0]).toBe('pass');
    expect(stakeMissed(s, 0, o)).toBe(true);
    const html = text(h(DiceBid, { s, p: 0, ordering: false, shared: false, shown: { order: o, stage: 'up', text: '' }, onBid: () => undefined }));
    expect(html).toContain('no stake');
    expect(html).not.toContain('short of the stake');
    expect(html).toContain('You could not bid: the stake is');
  });
});

describe('PLAN-149 review: the computers\' upgrade choice under the older rules works from the stall\'s own view', () => {
  it('it is the choice made from the view, and does not change when what the stall cannot see is changed', () => {
    let seen = 0, built = 0, dealt = 0;
    for (const n of [2, 4, 6]) for (const seed of [3, 17]) {
      let s = newGame(config(n, seed, { diceRules: { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...DICE_BEFORE_149A } }));
      for (let i = 0; i < 9000 && s.phase !== 'over'; i++) {
        if (s.phase === 'evening') {
          for (let p = 0; p < n; p++) {
            const got = diceUpgrade(s, p);
            expect(got).toBe(pickUpgrade(publicView(s, p, true), p));
            // the same evening with everything hidden from this stall changed: the random state, the decks' order,
            // and the rivals' favour cards
            const t = structuredClone(s);
            t.rng = (t.rng ^ 0x5bd1e995) >>> 0;
            t.eventDeck.reverse(); t.customerDeck.reverse(); t.orderDeck?.reverse(); t.favourDeck.reverse();
            const rivals = t.players.map((_, q) => q).filter((q) => q !== p);
            // (every favour card this stall cannot see, dealt out again the other way round: the hands keep their sizes)
            const pool = [...t.favourDeck, ...rivals.flatMap((q) => t.players[q].favours)].reverse();
            for (const q of rivals) t.players[q].favours = pool.splice(0, t.players[q].favours.length);
            t.favourDeck = pool;
            if (JSON.stringify(t.players.map((x) => x.favours)) !== JSON.stringify(s.players.map((x) => x.favours))) dealt++;
            expect(JSON.stringify(publicView(t, p, true))).toBe(JSON.stringify(publicView(s, p, true)));
            expect(diceUpgrade(t, p)).toBe(got);
            seen++;
            if (got) built++;
          }
        }
        s = step(s);
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect(built).toBeGreaterThan(0);
    expect(dealt).toBeGreaterThan(20);
  });
});
