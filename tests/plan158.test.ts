// PLAN-158 (the owner, 2026-12-15: "yes show the real numbers"): in a Dice Market the lorry cards on the morning table
// show what really arrives at each table size (the printed load plus the mode's extra die of blueberry, watermelon and
// apple), so the card, tomorrow's lorry tile and the morning's note agree. The printed card elsewhere is unchanged.
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { FARMER_CARDS, type Stalls } from '../src/engine/data';
import { diceRules, lorryLoadOf, newGame, type GameConfig } from '../src/engine/game';
import { LorryCard, toStaticHtml } from '../src/ui/cards';
import { lorryCount } from '../src/ui/game/panels/DiceMorning';
import { LANES } from '../src/ui/boardModel';

const config: GameConfig = {
  players: Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed: 4, dice: true,
};
const cells = (html: string) => [...html.matchAll(/class="cd-ly-n[^"]*">(\d+)</g)].map((m) => Number(m[1]));

describe('PLAN-158: a Dice Market lorry card shows what really arrives', () => {
  const s = newGame(config);
  const card = FARMER_CARDS.find((c) => c.name === 'Berries and Melons') ?? FARMER_CARDS[0];
  it('every row is the printed load with the mode\'s extra (the owner\'s example: 7/6/1/1 at 4 stalls comes as 8/7/2/1)', () => {
    const count = lorryCount(s, card);
    for (const n of [2, 3, 4, 5, 6] as Stalls[]) for (const f of LANES) {
      const printed = card.table[n][f];
      expect(count(n, f)).toBe(lorryLoadOf(s.config, card, null, f, n));
      if (printed > 0) expect(count(n, f)).toBe(printed + diceRules(s.config).supplyShift[f]);
    }
    const html = toStaticHtml(h(LorryCard, { card, stalls: 4, count }));
    const four = cells(html).slice(2 * 4, 3 * 4);
    expect(four).toEqual(LANES.map((f) => lorryLoadOf(s.config, card, null, f, 4)));
  });
  it('without a count the card keeps its printed numbers (the How to Play cards, the print kit)', () => {
    const html = toStaticHtml(h(LorryCard, { card }));
    expect(cells(html)).toEqual(([2, 3, 4, 5, 6] as Stalls[]).flatMap((n) => LANES.map((f) => card.table[n][f])));
  });
  it('the morning table passes the count to every lorry card it draws', () => {
    const src = readFileSync('src/ui/game/panels/DiceMorning.tsx', 'utf8');
    expect((src.match(/<LorryCard /g) ?? []).length).toBe((src.match(/count=\{lorryCount\(s, /g) ?? []).length);
  });
  it('the morning note says "1 mango", not "1 mangoes"', () => {
    expect(readFileSync('src/ui/game/panels/MorningCard.tsx', 'utf8')).toContain("load[f] === 1 ? FRUIT[f].name : FRUIT[f].plural");
  });
});
