// PLAN-175: in a Dice Market Bad Harvest halves the dice the lorry card shows (the card's own load plus the mode's extra
// grape, watermelon and apple), rounded up, as the events that halve one fruit already do. DICE_BEFORE_175 gives back
// release 1.57.0 (half the card's own load, then the extra die); the standard game is unchanged.
import { describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS, EVENT_CARDS, FARMER_CARDS, FRUITS } from '../src/engine/data';
import { DICE_BEFORE_175, DICE_RULES, DICE_VERSION, diceEvent, farmerCards, lorryLoadOf, type GameConfig } from '../src/engine/game';

const config = (n: number, dice = true, diceRules?: GameConfig['diceRules']): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice,
  ...(diceRules ? { diceRules } : {}),
});
const harvest = ALL_EVENT_CARDS.find((e) => e.id === 'badHarvest')!;
const blight = diceEvent(DICE_RULES, ALL_EVENT_CARDS.find((e) => e.id === 'blight')!);

describe('PLAN-175: Bad Harvest halves the number on the lorry card', () => {
  it('is on (the Dice Market version, 15 with this plan, is 16 since PLAN-179)', () => {
    expect(DICE_RULES.harvestOnCard).toBe(true);
    expect(DICE_VERSION).toBe(17); // PLAN-181 raised it
  });

  it('every card, table size and fruit: half the dice the card shows, rounded up', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const c = config(n);
      for (const card of farmerCards(c)) for (const f of FRUITS) {
        const shown = lorryLoadOf(c, card, null, f, n);
        expect(lorryLoadOf(c, card, harvest, f, n), `${card.name} ${n} ${f}`).toBe(Math.ceil(shown / 2));
      }
    }
  });

  it('agrees with the events that halve one fruit (Apple Blight)', () => {
    const c = config(4);
    for (const card of farmerCards(c)) expect(lorryLoadOf(c, card, harvest, 'apple', 4)).toBe(lorryLoadOf(c, card, blight, 'apple', 4));
  });

  it('the example: Watermelon Lorry at 4 stalls shows 4 grapes and brings 2 on a Bad Harvest (3 before PLAN-175)', () => {
    const now = config(4), before = config(4, true, DICE_BEFORE_175);
    const card = farmerCards(now).find((x) => x.name === 'Watermelon Lorry')!;
    expect(lorryLoadOf(now, card, null, 'grape', 4)).toBe(4);
    expect(lorryLoadOf(now, card, harvest, 'grape', 4)).toBe(2);
    expect(lorryLoadOf(before, farmerCards(before).find((x) => x.name === 'Watermelon Lorry')!, harvest, 'grape', 4)).toBe(3);
  });

  it('turned back, and the standard game, halve the card\'s own load first', () => {
    const before = config(4, true, DICE_BEFORE_175);
    for (const card of farmerCards(before)) for (const f of FRUITS) {
      const own = card.table[4][f];
      expect(lorryLoadOf(before, card, harvest, f, 4)).toBe(own ? Math.ceil(own / 2) + DICE_RULES.supplyShift[f] : 0);
    }
    const std = config(4, false);
    const classic = EVENT_CARDS.find((e) => e.id === 'badHarvest')!;
    for (const card of FARMER_CARDS) for (const f of FRUITS) expect(lorryLoadOf(std, card, classic, f, 4)).toBe(Math.ceil(card.table[4][f] / 2));
  });
});
