// PLAN-145, what a review of the finished screens found on a phone (each was measured in a browser first):
// - the price panel's "more below" mark was measured only when the panel opened, so a price that added a "too dear"
//   line and pushed a customer out of sight left no mark;
// - with five or six stalls on a short phone the stalls' boxes have no room for a rack, so a hidden rack's number of
//   dice (the one thing known of it) was a tap away;
// - on that phone, once the rush is settled, the strip of every stall's prices took room the customers needed
//   (PLAN-146: the prices are one table under the customers during the rush; the standings replace it once settled).
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep, diceAction } from '../src/engine/ai';
import {
  activePlayer, applyAction, beginBuying, count, finishReveal, newGame, priceFruits, publicView, rowCustomers,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { setDiceMode } from '../src/ui/diceMode';
import { setDiceRush } from '../src/ui/diceRushShown';
import { MORE_BELOW_MIN, moreBelow, useMoreBelow } from '../src/ui/game/moreBelow';
import { DiceDay, startPrices } from '../src/ui/game/panels/DiceDay';
import { Stalls, hiddenCountShown } from '../src/ui/table';
import { controller } from './table-controller';

// The screens are drawn as plain HTML, once, with no page under them. Each effect is kept with what it depends on,
// so a test can run it as the page would after a change; each piece of state keeps its setter.
const effects: { run: () => unknown; deps: unknown[] | undefined }[] = [];
const setters: ReturnType<typeof vi.fn>[] = [];
vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => { const set = vi.fn(); setters.push(set); return [typeof first === 'function' ? (first as () => T)() : first, set]; },
  useEffect: (run: () => unknown, deps?: unknown[]) => { effects.push({ run, deps }); },
  useRef: <T,>(current: T) => ({ current }),
}));
beforeEach(() => { effects.length = 0; setters.length = 0; });

const config = (n: number, seed: number, people = 1): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: i < people ? 'human' as const : 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true,
});

/** Plays every stall by the computer's own choices (a person's seat too) until `stop`. */
function playTo(cfg: GameConfig, stop: (s: GameState) => boolean): GameState {
  let s = newGame(cfg);
  for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
    if (stop(s)) return s;
    if (s.phase === 'morning') { s = beginBuying(s); continue; }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const p = activePlayer(s);
    const a = (s.phase === 'stall' || s.phase === 'bid') && p >= 0 ? diceAction(s, p) : null;
    const next = a ? applyAction(s, p, a) : p >= 0 ? aiActFor(s, p) : aiStep(s);
    if (!next) throw new Error(`nothing to play at ${s.phase}`);
    s = next;
  }
  if (stop(s)) return s;
  throw new Error('never reached');
}

const css = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the `@media (max-height: 699px)` block of a style sheet that holds `needle`. */
function shortPhoneBlock(sheet: string, needle: string): string {
  const blocks = sheet.split('@media (max-height: 699px)').slice(1).map((x) => {
    let depth = 0;
    for (let i = x.indexOf('{'); i < x.length; i++) {
      if (x[i] === '{') depth++;
      if (x[i] === '}' && --depth === 0) return x.slice(x.indexOf('{') + 1, i);
    }
    return x;
  });
  return blocks.find((b) => b.includes(needle)) ?? '';
}

describe('the price panel\'s "more below" mark', () => {
  it('shows once more than a hair of the list is out of sight below', () => {
    // the review's screen: three customers' lines, 189px of them in a 176px box
    expect(moreBelow({ scrollHeight: 189, scrollTop: 0, clientHeight: 176 })).toBe(true);
    expect(moreBelow({ scrollHeight: 189, scrollTop: 13, clientHeight: 176 })).toBe(false);
    expect(moreBelow({ scrollHeight: 176 + MORE_BELOW_MIN, scrollTop: 0, clientHeight: 176 })).toBe(false);
    expect(moreBelow({ scrollHeight: 176, scrollTop: 0, clientHeight: 176 })).toBe(false);
  });

  it('is measured again whenever what the list holds changes, not only when the panel opens', () => {
    const { list } = useMoreBelow('apple 4');
    const [set] = setters;
    const again = effects.filter((e) => e.deps?.includes('apple 4'));
    expect(again).toHaveLength(1);
    // the list as it stood when the panel opened: everything in sight
    const box = { scrollHeight: 150, scrollTop: 0, clientHeight: 176 };
    (list as { current: unknown }).current = box;
    again[0].run();
    expect(set).toHaveBeenLastCalledWith(false);
    // a price went up: a "too dear" line was added and the last customer is cut off
    box.scrollHeight = 189;
    again[0].run();
    expect(set).toHaveBeenLastCalledWith(true);
  });

  it('is measured again when the list\'s own box changes height (a tip over the board closes; the window does not change)', () => {
    const watched: unknown[] = [];
    let changed: () => void = () => undefined;
    class Watcher { constructor(run: () => void) { changed = run; } observe(el: unknown) { watched.push(el); } disconnect() { watched.length = 0; } }
    vi.stubGlobal('ResizeObserver', Watcher);
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });
    try {
      const { list } = useMoreBelow('');
      const [set] = setters;
      const box = { scrollHeight: 189, scrollTop: 0, clientHeight: 200 };
      (list as { current: unknown }).current = box;
      const mount = effects.find((e) => e.deps?.length === 0);
      const off = mount?.run();
      expect(watched).toEqual([box]);
      box.clientHeight = 176;
      changed();
      expect(set).toHaveBeenLastCalledWith(true);
      if (typeof off === 'function') (off as () => void)();
      expect(watched).toEqual([]);
    } finally { vi.unstubAllGlobals(); }
  });

  it('follows the prices on the price book: the zone under every customer comes from them (PLAN-146)', () => {
    // PLAN-146: the Price step has no list of lines to scroll any more; each customer's line is the zone under its card
    const price = playTo(config(4, 21), (s) => s.phase === 'bid' && s.asks?.some((a) => a === null) === true && s.players.some((_, p) => s.asks?.[p] === null && priceFruits(s, p).length > 0));
    const p = price.players.findIndex((_, i) => price.asks?.[i] === null && priceFruits(price, i).length > 0);
    const view = publicView(price, p);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [p] }) }));
    expect(html).not.toContain('dd-lines');
    const first = startPrices(view, p);
    const cards = rowCustomers(view);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(html).toContain(`data-a="dd-line-${c.id}"`);
    // every fruit this stall placed stands, at the price book's price, in the book (PLAN-186: one section a fruit)
    for (const f of priceFruits(view, p)) {
      expect(html).toContain(`class="sl-pb-f ${f}"`);
      expect(html).toContain(`data-a="dd-unit-${f}" aria-live="polite">$${first[f]}<`);
    }
  });
});

describe('a hidden rack\'s number of dice on a stall\'s box', () => {
  it('stands as a figure beside the stars on every box that would draw the hidden rack', () => {
    const offer = playTo(config(6, 21), (s) => s.phase === 'stall' && (s.placements?.length ?? 0) >= 3);
    const view = publicView(offer, 0);
    setDiceMode(true);
    const html = toStaticHtml(h(Stalls, { s: view, viewer: 0, boards: {}, open: null, onOpen: () => undefined, onClose: () => undefined, off: [] }));
    setDiceMode(false);
    offer.players.forEach((pl, p) => {
      const held = html.match(new RegExp(`data-a="p${p}-held"[^>]*>(\\d+)<`));
      if (p === 0) { expect(held).toBeNull(); return; }
      // the true number of dice on that rack (the view itself holds only the dice placed on customers)
      expect(Number(held?.[1])).toBe(count(pl.stock));
      expect(view.rackCount?.[p]).toBe(count(pl.stock));
    });
  });

  it('is for a rival all day, and for your own box only where a shared phone draws your rack hidden', () => {
    expect(hiddenCountShown(true, false, false)).toBe(true);
    expect(hiddenCountShown(true, false, true)).toBe(true);
    expect(hiddenCountShown(true, true, true)).toBe(true);
    expect(hiddenCountShown(true, true, false)).toBe(false);
    expect(hiddenCountShown(false, false, true)).toBe(false);
  });

  it('shows exactly where the box has no room for the rack: five or six stalls on a short phone', () => {
    const sheet = css('src/ui/dice.css');
    // off by default (the rack itself is drawn) ...
    expect(sheet).toMatch(/\.dice-st-held \{[^}]*display: none;/);
    // ... and on in the block that takes the rack out of the box
    const block = shortPhoneBlock(sheet, '.dice-st-rack');
    expect(block).toMatch(/\.dice-stalls\.many \.dice-st-rack[^{]*\{ display: none; \}/);
    expect(block).toMatch(/\.dice-stalls\.many \.dice-st-held \{ display: inline-flex; \}/);
  });
});

describe('every stall\'s prices at the rush (PLAN-146: one table over the progress bar, whatever the number of stalls)', () => {
  it('stand once, a row for each stall that set a price, until the day is settled; then the standings take their place', () => {
    const draw = (n: number, settled: boolean) => {
      const rush = playTo(config(n, 21), (s) => s.phase === 'reveal' && (s.results?.rush ?? []).some((c) => c.winner !== null));
      const view = publicView(rush, 0);
      setDiceRush(settled ? null : 0);
      const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: 0, active: -1, activeHuman: false, humans: [0], busy: !settled }) }));
      setDiceRush(null);
      const priced = view.order.filter((q) => Object.keys(view.fruitAsks?.[q] ?? {}).length > 0);
      expect(priced.length).toBeGreaterThan(0);
      if (settled) {
        expect(html).not.toContain('class="sl-ptab');
        for (const p of view.order) expect(html).toContain(`data-a="dd-tot-${p}"`);
        expect(html).toContain('data-a="dd-continue"');
      } else {
        expect(html.split('class="sl-ptab')).toHaveLength(2);
        for (const p of priced) expect(html).toContain(`data-a="dd-units-${p}"`);
        expect(html).not.toContain('data-a="dd-tot-');
        // under the customers, over the dock
        expect(html.indexOf('class="sl-ptab')).toBeGreaterThan(html.indexOf('class="sl-cards"'));
        expect(html.indexOf('class="sl-ptab')).toBeLessThan(html.indexOf('class="sl-dock'));
      }
    };
    for (const n of [4, 6]) { draw(n, false); draw(n, true); }
  });

  it('keep their place on a short phone: the page scrolls there, the top bar and the dock stay', () => {
    const sheet = css('src/ui/dice.css');
    expect(sheet).toMatch(/\.dice-table\.dd-on:has\(> \.centre > \.sl-long\)/);
    expect(css('src/ui/diceSell.css')).toMatch(/\.sl-long[^{]*\.sl-dock[^{]*\{[^}]*position: sticky;/);
  });
});
