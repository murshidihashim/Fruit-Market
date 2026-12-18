// PLAN-157 (the owner, 2026-12-14: "build the animation into the live version"): a Dice Market's morning is the table
// view of docs/ux/morning-animation.html. The day's printed event card and lorry card are dealt from their decks to the
// middle of the screen over a see-through cloth, with the buying screen behind; this table's row on the lorry card is
// boxed and the others dim; Start buying waits until the cards are down; on Start buying the cards go into the event
// button at the top, and a tap on that button deals them again. The standard game keeps its morning sheet.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { EVENT_CARDS } from '../src/engine/data';
import { beginBuying, finishReveal, newGame, type GameConfig, type GameState } from '../src/engine/game';
import { todaysLorry } from '../src/ui/boardModel';
import { dealOf, dealTimes, noEventWords } from '../src/ui/game/panels/DiceMorning';
import { BEAT } from '../src/ui/motion';

const config = (over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: 3 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true, ...over,
});
function morning(day: number, over: Partial<GameConfig> = {}): GameState {
  let s = newGame(config(over));
  for (let i = 0; i < 4000 && !(s.day === day && s.phase === 'morning'); i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s) ?? s;
  if (!(s.day === day && s.phase === 'morning')) throw new Error(`no Day ${day} morning`);
  return s;
}

describe('PLAN-157: the deal\'s timings (the owner\'s, from the morning animation file)', () => {
  const t = dealTimes();
  it('are the approved values', () => {
    expect(BEAT.deal).toEqual({ cloth: 300, piles: 300, event: 350, lorryAfter: 350, travel: 450, flipWait: 110, flip: 550, hlWait: 150, hl: 400, pulse: 350, button: 250, leave: 400 });
  });
  it('the event card is drawn first, turns over once it has landed; the lorry card follows', () => {
    expect(t.loDraw).toBeGreaterThan(t.evDraw);
    expect(t.evFlip).toBe(t.evDraw + BEAT.deal.travel + BEAT.deal.flipWait);
    expect(t.hl).toBe(t.loLand + BEAT.deal.hlWait);
  });
  it('Start buying is ready in under two and a half seconds', () => {
    expect(t.ready).toBe(t.done + BEAT.deal.button);
    expect(t.done).toBeGreaterThanOrEqual(Math.max(t.evDone, t.hlEnd));
    expect(t.ready).toBeLessThan(2500);
  });
});

describe('PLAN-157: what the table shows', () => {
  it('Day 1: no event card (a Calm Day in its place), the lorry card, tomorrow\'s lorry on the face-up deck', () => {
    const s = morning(1);
    const m = dealOf(s);
    expect(m.event).toBeNull();
    expect(m.lorry).toBe(todaysLorry(s));
    expect(m.next).toBe(s.nextFarmer);
    expect(m.events).toBe(true);
    expect(m.stalls).toBe(3);
    expect(noEventWords(s)).toBe('No event on Day 1');
  });
  it('a later day: today\'s event card', () => {
    const s = morning(3);
    expect(dealOf(s).event).toBe(s.event);
  });
  it('events off: no event deck', () => {
    const s = morning(2, { events: false });
    expect(dealOf(s).events).toBe(false);
    expect(noEventWords(s)).toBe('Events are off in this game');
  });
  it('a Lorry Breakdown: no lorry card is dealt', () => {
    const s = morning(3);
    const broken = { ...s, event: EVENT_CARDS.find((e) => e.noDelivery)! };
    expect(broken.event).toBeTruthy();
    expect(dealOf(broken).lorry).toBeNull();
  });
});

describe('PLAN-157: on the game screen', () => {
  const game = readFileSync('src/ui/Game.tsx', 'utf8');
  it('a Dice Market\'s morning is the table, not the morning sheet; the event button deals it again', () => {
    expect(game).toContain("case 'morning': return diceOn(s.config) ? null : <MorningCard");
    expect(game).toMatch(/d\.on && <DiceMorning [^>]*up=\{t\.middle === 'morning'\}/);
    expect(game).toMatch(/again=\{c\.eventInfo\}/);
    expect(game).toContain('c.eventInfo && !d.on && <EventPop');
  });
  it('the rack shows behind the cards; Start buying waits while they are dealt', () => {
    // (PLAN-162: the rack shows while the lorry unloads too, not only behind the morning's cards)
    expect(game).toContain('noRow: true, noRack: false }');
    expect(game).toContain("d.on && dealing ? ' dm-deal' : ''");
    const css = readFileSync('src/ui/dice.css', 'utf8');
    expect(css).toMatch(/\.dice-table\.dm-deal > \.actionbar \.btn \{ opacity: 0 !important;[^}]*pointer-events: none !important; \}/);
  });
  it('the cards are the print kit\'s own, at their real shape', () => {
    const src = readFileSync('src/ui/game/panels/DiceMorning.tsx', 'utf8');
    for (const x of ['<Gazette', '<DiceLorryCard', '<DeckBack deck="event"']) expect(src).toContain(x);
    expect(readFileSync('src/ui/diceMorning.css', 'utf8')).toContain('aspect-ratio: 252 / 352');
  });
});
