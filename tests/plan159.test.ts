// PLAN-159 (the owner, 2026-12-15: "fix the buying order turn indicator ... tied in with the offer order ... just a bar
// above the players shelf / ... players see the same shelf that they see during buying phase on the offer phase").
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import { aiActFor, aiStep, diceAction } from '../src/engine/ai';
import { activePlayer, applyAction, beginBuying, diceRules, finishReveal, newGame, placedBy, type GameConfig, type GameState } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { TurnBar, turnSeats, turnsLeft } from '../src/ui/diceTurns';
import { DiceDay } from '../src/ui/game/panels/DiceDay';
import { controller } from './table-controller';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

const config = (n: number, seed: number): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: i < 1 ? 'human' as const : 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true,
});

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

describe('PLAN-159: one turn bar over your rack, for buying and for offering', () => {
  it('buying: the stalls stand in buying order; those before the turn are done, the turn is lit, the rest wait', () => {
    const s = playTo(config(4, 21), (x) => x.phase === 'buy' && x.turn === 2);
    const seats = turnSeats(s, 0, 'buy', null);
    expect(seats.map((x) => x.p)).toEqual(s.order);
    expect(seats.map((x) => x.ord)).toEqual(['1st', '2nd', '3rd', '4th']);
    expect(seats.map((x) => x.state)).toEqual(['done', 'done', 'now', 'wait']);
    expect(seats[0].said).toMatch(/^bought /);
    expect(seats[3].said).toBe('to buy');
    // (the owner: "the bar needs to include info on what customers buy") each stall that has bought shows those dice
    for (const k of [0, 1]) {
      const pl = s.players[s.order[k]];
      expect(seats[k].got.length).toBe(Object.values(pl.boughtFruit ?? {}).flat().reduce((a, x) => a + x, 0));
    }
    expect(seats[3].got).toEqual([]);
    const html = toStaticHtml(h(TurnBar, { s, viewer: 0, step: 'buy', now: null }));
    expect((html.match(/class="dp-pick"/g) ?? []).length).toBe(seats.reduce((a, x) => a + x.got.length, 0));
    expect(turnsLeft(s, 'buy')).toBe(false);
  });

  it('offering goes from the last buyer back to the first, in the same seats; a stall that is done is ticked', () => {
    const s = playTo(config(4, 21), (x) => x.phase === 'stall' && !!x.offerPassed && Object.values(x.offerPassed).filter(Boolean).length === 1);
    expect(diceRules(s.config).offerOrder).toBe('reverse');
    expect(turnsLeft(s, 'offer')).toBe(true);
    const seats = turnSeats(s, 0, 'offer', null);
    expect(seats.map((x) => x.p)).toEqual(s.order);
    // the last buyer offered first and is done; the turn has moved one seat to the left
    expect(seats[3].state).toBe('done');
    expect(seats[3].said).toBe(`done · ${placedBy(s, s.order[3]).length}`);
    expect(seats[2].state).toBe('now');
    expect(seats[0].state).toBe('wait');
    expect(seats[3].got.map((g) => g.f)).toEqual(placedBy(s, s.order[3]).map((x) => x.fruit));
    const html = toStaticHtml(h(TurnBar, { s, viewer: 0, step: 'offer', now: null }));
    expect(html).toContain('class="tn-bar offer left"');
    expect(html).toContain('Offer order');
    expect(html).toContain('last buyer offers first');
  });

  it('on the Offer step the bar sits on top of your rack, drawn as on the buying screen, with Take back and Done under it', () => {
    const s = playTo(config(4, 21), (x) => x.phase === 'stall' && activePlayer(x) === 0);
    const html = toStaticHtml(h(DiceDay, { s, c: controller(s, { viewer: 0, active: 0, activeHuman: true, humans: [0] }) }));
    const bar = html.indexOf('data-a="turn-bar"');
    const shelf = html.indexOf('class="sl-shelf"');
    const btns = html.indexOf('class="sl-rk-btns"');
    expect(bar).toBeGreaterThan(0);
    expect(shelf).toBeGreaterThan(bar);
    expect(btns).toBeGreaterThan(shelf);
    expect(html).toContain('class="dice-rack mine sl-pick"');
    // (PLAN-186, the owner's UX mockups: no awning over the rack; a red rule, then "YOUR RACK · 2/8")
    expect(html).not.toMatch(/class="[^"]*tb-awn /);
    // Take back is greyed until a die is placed
    expect(html).toMatch(/data-a="dd-back"[^>]*disabled/);
  });

  it('every stall fits on the bar at once, 2 to 6 stalls: one column each, no scrolling', () => {
    const css = readFileSync('src/ui/diceTurns.css', 'utf8');
    expect(css).toMatch(/\.tn-seats \{[^}]*grid-template-columns: repeat\(var\(--n\), minmax\(0, 1fr\)\)/);
    expect(css).not.toMatch(/overflow-x|overflow: auto|overflow: scroll/);
    const s = playTo(config(6, 21), (x) => x.phase === 'buy' && x.turn === 3);
    const html = toStaticHtml(h(TurnBar, { s, viewer: 0, step: 'buy', now: null }));
    expect(html).toContain('style="--n:6"');
    expect((html.match(/class="tn-seat /g) ?? []).length).toBe(6);
  });

  it('the buying screen shows the same bar in place of the old buying strip', () => {
    const src = readFileSync('src/ui/Game.tsx', 'utf8');
    expect(src).toContain('<TurnBar s={s} viewer={viewer} step="buy"');
    expect(src).not.toMatch(/<BuyStrip /);
  });
});
