// PLAN-176 (owner's brief, 18 Dec 2026: Lorry cards as delivery manifests): the Dice Market's lorry card, one template
// for the morning table and the printed deck. Every number is a die that arrives (the engine's lorryLoadOf), the table
// keeps every table size, the die and freshness each fruit arrives at come from the engine, the Seconds Lorry's Okay
// band, this table's row boxed and the others dimmed, and a back that shows no load.
import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { FARMER_CARDS, MAX_STALLS, MIN_STALLS, type FruitId, type Stalls } from '../src/engine/data';
import { farmerCards, lorryLoadOf, type GameConfig } from '../src/engine/game';
import { LANES } from '../src/ui/boardModel';
import { DiceLorryBack, DiceLorryCard, lorryArrival, lorryNo, toStaticHtml } from '../src/ui/cards';

const config: GameConfig = {
  players: Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice: true,
};
const SIZES = [2, 3, 4, 5, 6] as Stalls[];
const count = (card: (typeof FARMER_CARDS)[number]) => (n: Stalls, f: FruitId) => lorryLoadOf(config, card, null, f, n);
const html = (card: (typeof FARMER_CARDS)[number], stalls?: number) => toStaticHtml(h(DiceLorryCard, { card, count: count(card), no: lorryNo(card), stalls }));
const cells = (s: string) => [...s.matchAll(/class="cd-dl-n[^"]*">(\d+)</g)].map((m) => Number(m[1]));

describe('PLAN-176: the Dice Market lorry card', () => {
  const cards = farmerCards(config);
  it('every card: the dice that arrive at 2 to 6 stalls, in the lanes\' order, numbered 1 to 20', () => {
    expect(cards).toHaveLength(20);
    cards.forEach((card, i) => {
      const s = html(card);
      expect(cells(s)).toEqual(SIZES.flatMap((n) => LANES.map((f) => lorryLoadOf(config, card, null, f, n))));
      expect(s).toContain(`No ${String(i + 1).padStart(2, '0')}`);
      expect(s).toContain(`>${card.name}<`);
      expect(s).toContain(`${MIN_STALLS}–${MAX_STALLS}`);
      expect(s).not.toMatch(/by stalls/i);
    });
  });
  it('the dice each fruit arrives at, from the engine: grape 4, watermelon 3, apple 6 Fresh, mango 5 Green; the Seconds Lorry 2 Okay', () => {
    const plain = cards.find((c) => !c.okay)!, seconds = cards.find((c) => c.okay)!;
    expect(Object.fromEntries((['grape', 'watermelon', 'apple', 'mango'] as FruitId[]).map((f) => [f, lorryArrival(plain, f)]))).toEqual({
      grape: { die: 4, stage: 'fresh' }, watermelon: { die: 3, stage: 'fresh' }, apple: { die: 6, stage: 'fresh' }, mango: { die: 5, stage: 'unripe' },
    });
    expect(lorryArrival(seconds, 'apple')).toEqual({ die: 2, stage: 'okay' });
    expect(lorryArrival(seconds, 'mango')).toEqual({ die: 5, stage: 'unripe' });
    expect(html(plain)).not.toContain('cd-dl-alert');
    expect(html(seconds)).toContain('Other fruit arrives Okay');
    expect(html(seconds)).toContain('Set them to 2. Mangoes still arrive Green.');
  });
  it('a fruit the lorry does not bring shows its 0, marked', () => {
    const highland = cards.find((c) => c.name === 'Highland Apples')!;
    expect((html(highland).match(/cd-dl-n[^"]*nil/g) ?? []).length).toBe(5);
  });
  it('in a game: only this table\'s row is boxed, and the card is dimmed around it; none on the printed card', () => {
    const card = cards[0];
    expect(html(card)).not.toMatch(/class="[^"]*\bon\b/);
    expect(html(card)).not.toContain('cd-dl-hl');
    const s = html(card, 4);
    expect(s).toContain('cd-dl-hl');
    expect((s.match(/class="cd-dl-[sn][^"]*\bon\b/g) ?? []).length).toBe(5);
    expect(html(card, 9)).toContain('<span class="cd-dl-s on">6</span>');
  });
  it('the back: the lorry pattern, the deck\'s name, no number', () => {
    const s = toStaticHtml(h(DiceLorryBack, { class: undefined }));
    expect(s).toContain('Lorry');
    expect(s).toContain('Wholesale delivery');
    expect(s).not.toMatch(/>\d+</);
  });
});
