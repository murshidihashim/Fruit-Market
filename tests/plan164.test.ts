// PLAN-164 (the owner, 2026-12-16): the card drawn on Day 1 is always the Calm Day card; a Dice Market's night lies on
// the buying screen, its Wholesale Market closed and its leftover dice cleared crate by crate, so the market flows into
// the one players see while they buy (the night extract, docs/ux/evening-animation.html).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import { beginBuying, finishReveal, newGame, type GameConfig, type GameState } from '../src/engine/game';
import { CalmCard, toStaticHtml } from '../src/ui/cards';
import { CLEAR, DiceCrates } from '../src/ui/diceBuy';
import { BEAT } from '../src/ui/motion';

const read = (f: string) => readFileSync(f, 'utf8');
const config: GameConfig = {
  players: Array.from({ length: 3 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true,
};
function bought(): GameState {
  let s = newGame(config);
  for (let i = 0; i < 800 && !(s.phase === 'buy' && s.players.some((p) => p.boughtToday > 0)); i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s) ?? s;
  return s;
}

describe('PLAN-164: the Calm Day card on Day 1', () => {
  it('Day 1 has no event in the rules, so the morning draws the Calm Day', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) expect(newGame({ ...config, seed }).event ?? null).toBeNull();
    const m = read('src/ui/game/panels/DiceMorning.tsx');
    expect(m).toContain('<CalmCard');
    expect(m).toContain("m0.events ? q('.dm-pile[data-d=\"event\"]')");
  });
  it('the Calm Day is a printed event card with no number', () => {
    const html = toStaticHtml(CalmCard({ text: 'No event on Day 1. Nothing changes today.' }));
    expect(html).toContain('cd-event');
    expect(html).toContain('Calm Day');
    expect(html).toContain('No event on Day 1');
    expect(html).not.toMatch(/No \d\d/);
  });
});

describe('PLAN-164: the night on the buying screen', () => {
  const s = bought();
  const left = (night: Parameters<typeof DiceCrates>[0]['night'], cleared = 0) => toStaticHtml(DiceCrates({ s, p: 0, market: s.market, night, cleared, pill: { kind: 'stop', text: 'Closed tonight' } }));
  const full = (s.market ? Object.values(s.market).flat().filter((n) => n > 0).length : 0);
  it('the market still holds dice at dusk, numbered in the order they are cleared', () => {
    const html = left(null);
    expect(full).toBeGreaterThan(0);
    expect(html).toContain('Closed tonight');
    expect((html.match(/data-clear="/g) ?? []).length).toBeGreaterThan(0);
    expect(html).not.toContain('>Cleared<');
  });
  it('a cleared crate reads ×0 and Cleared; once the slide is over every crate is', () => {
    const one = left(800, 1);
    expect((one.match(/>Cleared</g) ?? []).length).toBe(1);
    const done = left('done');
    const n = (left(null).match(/data-clear="/g) ?? []).length;
    expect((done.match(/>Cleared</g) ?? []).length).toBe(n);
    expect(done).not.toMatch(/×[1-9]/);
  });
  it('every crate is cleared within the night\'s slide', () => {
    expect(CLEAR.each).toBeLessThanOrEqual(BEAT.night.slide);
  });
  it('the table keeps the buying screen at night and in the morning, with no ink panel for the Dice Market', () => {
    const g = read('src/ui/Game.tsx');
    expect(g).toContain("case 'night': return diceOn(s.config) ? null : <NightShift");
    expect(g).toContain('const buying = on && !bid && (night ||');
    expect(read('src/ui/dice.css')).not.toContain('.dice-table.dz-buy.ph-morning > .centre > .market-stall { display: none');
    expect(read('src/ui/dice.css')).not.toContain(':not(.ph-morning)');
    expect(read('src/ui/game/animator.tsx')).toContain('if (diceOn(g.config)) fadeAway(A.held(NIGHT.dusk));');
  });
});

describe('PLAN-166: no stalls\' row between Continue to the evening and the morning\'s cards', () => {
  it('a Dice Market evening lies on the night\'s screen, and the settled board fades away as it comes', () => {
    const g = read('src/ui/Game.tsx');
    expect(g).toContain("const night = on && (c.night || s.phase === 'evening');");
    expect(read('src/ui/game/beatPlayer.ts')).toContain("if (diceOn(next.config) && prev.phase === 'reveal' && next.phase === 'evening') fadeAway(A.held(NIGHT.dusk));");
    expect(read('src/ui/game/animator.tsx')).toContain("if (document.querySelector('#app .night-away')) return;");
  });
});
