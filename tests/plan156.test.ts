// PLAN-156 (the owner, 2026-12-14), the Dice Market's buying screen: how many of each fruit are wanted today stands in
// a row of its own directly above the Wholesale Market, one pill over each crate; tomorrow's lorry deck lies face up in
// the Tomorrow row with tomorrow's customers, under one "Tomorrow" label; no lorry on the market; a crate of one kind of
// die has no Today / Green / None label; no "You hold" band, no "yellow ticks" line, no "tap a price tag" words.
import { describe, expect, it } from 'vitest';
import { FRUITS } from '../src/engine/data';
import { beginBuying, finishReveal, newGame, type GameConfig, type GameState } from '../src/engine/game';
import { aiStep } from '../src/engine/ai';
import { toStaticHtml } from '../src/ui/cards';
import { DiceCrates } from '../src/ui/diceBuy';
import { LANES } from '../src/ui/boardModel';
import { bandOf, buyLine } from '../src/ui/diceBuy';
import { setDiceMode } from '../src/ui/diceMode';
import { Tomorrow } from '../src/ui/table';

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

describe('PLAN-156: the rest of the buying screen', () => {
  const s = buying();
  const html = toStaticHtml(DiceCrates({ s, p: s.order[0], market: s.market, onPick: () => undefined, onPulse: () => undefined }));
  it('a crate of one kind of die has no label; the count stays', () => {
    expect(html).not.toContain('dk-lab');
    expect(html).toMatch(/class="dk-n[^"]*"><b>×\d+<\/b><small>left<\/small>/);
  });
  it('no lorry drawn on the market', () => {
    expect(html).not.toContain('tb-lorry');
  });
  it('no "You hold n of m" band; "Whole card" stays', () => {
    expect(bandOf({ by: {}, have: 2, of: 4, whole: false }, null)).toBeNull();
    expect(bandOf({ by: {}, have: 4, of: 4, whole: true }, null)?.top).toBe('Whole card');
  });
  it('the step bar says only whose turn it is', () => {
    const me = s.order[s.turn];
    expect(buyLine(s, me, { opening: false, mine: true, now: me, shared: false }).text).toBe('Your turn');
    expect(buyLine(s, me, { opening: false, mine: true, now: me, shared: true }).text).toBe(`${s.players[me].name}'s turn`);
  });
  it('the Tomorrow row: one label, the lorry deck face up, then the customers; no lorry name', () => {
    setDiceMode(true);
    try {
      const t = toStaticHtml(Tomorrow({ s, viewer: 0 }));
      expect((t.match(/>Tomorrow</g) ?? []).length).toBe(1);
      const deck = t.indexOf('data-a="tm-lorry"');
      expect(deck).toBeGreaterThan(-1);
      expect(deck).toBeLessThan(t.indexOf('data-tm='));
      expect(t).not.toContain('dice-tm-lorry');
      expect(t).toContain("Tomorrow's lorry:");
      expect((t.slice(deck).match(/class="ln-/g) ?? []).length).toBeGreaterThanOrEqual(4);
    } finally { setDiceMode(false); }
  });
});
