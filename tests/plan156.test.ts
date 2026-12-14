// PLAN-156 (the owner, 2026-12-14): how many of each fruit are wanted today stands in a row of its own directly above
// the Wholesale Market, by the customers, one pill over each crate; the crates themselves no longer carry it.
import { describe, expect, it } from 'vitest';
import { FRUITS } from '../src/engine/data';
import { beginBuying, finishReveal, newGame, type GameConfig, type GameState } from '../src/engine/game';
import { aiStep } from '../src/engine/ai';
import { toStaticHtml } from '../src/ui/cards';
import { DiceCrates } from '../src/ui/diceBuy';
import { LANES } from '../src/ui/boardModel';

const config: GameConfig = {
  players: Array.from({ length: 3 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true,
};
function buying(): GameState {
  let s = newGame(config);
  for (let i = 0; i < 500 && s.phase !== 'buy'; i++) s = s.phase === 'morning' ? beginBuying(s) : s.phase === 'reveal' ? finishReveal(s) : aiStep(s) ?? s;
  return s;
}

describe('PLAN-156: the wanted counts above the Wholesale Market', () => {
  const s = buying();
  const html = toStaticHtml(DiceCrates({ s, p: s.order[0], market: s.market, onPick: () => undefined, onPulse: () => undefined }));
  it('a row of four pills comes before the awning, in the crates\' order', () => {
    const row = html.indexOf('class="dk-wants"'), awning = html.indexOf('class="dk-awning"');
    expect(row).toBeGreaterThan(-1);
    expect(row).toBeLessThan(awning);
    const pills = html.slice(row, awning).match(/data-a="mk-(\w+)"/g) ?? [];
    expect(pills).toEqual(LANES.map((f) => `data-a="mk-${f}"`));
    expect(html.slice(row, awning)).toMatch(/wanted today/);
  });
  it('the crates no longer carry a pill', () => {
    const crates = html.slice(html.indexOf('class="dk-crates"'));
    expect(crates).not.toContain('dk-pill');
    for (const f of FRUITS) expect(crates).toContain(`dk-crate ${f} `);
  });
});
