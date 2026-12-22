import { describe, expect, it } from 'vitest';
import {
  activePlayer, applyAction, diceOrderCard, freeDice, legalMoves, passOffer, placeDie,
  placedBy, publicView, rowCustomers, RuleError, takeBackDie, type Action,
} from '../src/engine/game';
import { tabletopFixture } from './tabletopFixtures';

function offer() {
  const s = tabletopFixture('offer');
  const [lakshmi, priya, hadi] = rowCustomers(s);
  const grape = { customer: priya.id, fruit: 'grape', pos: 3 } as const;
  const melon = { customer: lakshmi.id, fruit: 'watermelon', pos: 2 } as const;
  const move = { kind: 'moveOffer', from: priya.id, customer: hadi.id, fruit: 'grape', pos: 3 } as const;
  return { s, lakshmi, priya, hadi, grape, melon, move };
}

describe('Editable offers', () => {
  it('moves a non-last piece even when the shelf has no spare, and makes it the last placement for undo', () => {
    const { s, priya, hadi, grape, melon, move } = offer();
    const all = applyAction(s, 0, { kind: 'addOffers', offers: [grape, melon] });
    const before = structuredClone(all);
    expect(freeDice(all, 0).grape[3]).toBe(0);
    expect(legalMoves(publicView(all, 0), 0, priya.id, 'grape', 3)).toEqual([hadi.id]);
    const next = applyAction(all, 0, move);
    expect(all).toEqual(before);
    expect(freeDice(next, 0)).toEqual(freeDice(all, 0));
    expect(placedBy(next, 1)).toEqual(placedBy(s, 1));
    expect(placedBy(next, 0)).toEqual([{ player: 0, ...melon }, { player: 0, ...grape, customer: hadi.id }]);
    expect(takeBackDie(next, 0)).toEqual(placeDie(s, 0, melon.customer, melon.fruit, melon.pos));
    expect(() => applyAction(next, 0, move)).toThrow(RuleError);
  });

  it('takes back just one duplicate, preserving the rival’s matching piece', () => {
    const { s, grape, move } = offer();
    s.players[0].stock.grape[3]++;
    const two = applyAction(s, 0, { kind: 'addOffers', offers: [grape, grape] });
    const one = applyAction(two, 0, { ...move, customer: null });
    expect(one).toEqual(takeBackDie(two, 0));
    expect(placedBy(one, 1)).toEqual(placedBy(s, 1));
    expect(freeDice(one, 0).grape[3]).toBe(1);
  });

  it('rejects rival, stale, same-card, incompatible and out-of-turn drops', () => {
    const { s, grape, move, priya, lakshmi } = offer();
    // A rival has that exact grape on Priya, but our grape is still on our rack.
    expect(legalMoves(s, 0, priya.id, 'grape', 3)).toEqual([]);
    expect(() => applyAction(s, 0, move)).toThrow(RuleError);
    const own = applyAction(s, 0, { kind: 'place', ...grape });
    expect(() => applyAction(own, 1, move)).toThrow(RuleError);
    expect(() => applyAction(own, 0, { ...move, pos: 2 })).toThrow(RuleError);
    for (const customer of [priya.id, lakshmi.id, 100000]) {
      expect(() => applyAction(own, 0, { ...move, customer })).toThrow(RuleError);
    }
    const passed = passOffer(own, 0);
    expect(() => applyAction(passed, 0, { ...move, customer: null })).toThrow(RuleError);
    expect(() => applyAction(tabletopFixture('price'), 0, move)).toThrow(RuleError);
  });

  it('rechecks freshness and per-card demand after lifting', () => {
    const { s, priya, hadi, move } = offer();
    s.players[0].stock.grape[1] = 1;
    hadi.pref = 'premium';
    const older = placeDie(s, 0, priya.id, 'grape', 1);
    expect(legalMoves(older, 0, priya.id, 'grape', 1)).toEqual([]);
    expect(() => applyAction(older, 0, { ...move, pos: 1 })).toThrow(RuleError);
    hadi.wants.find(w => w.fruit === 'grape')!.qty = 1;
    s.players[0].stock.grape[3]++;
    const full = placeDie(placeDie(s, 0, hadi.id, 'grape', 3), 0, priya.id, 'grape', 3);
    expect(legalMoves(full, 0, priya.id, 'grape', 3)).toEqual([]);
    expect(() => applyAction(full, 0, move)).toThrow(RuleError);
  });

  it('moves a delivery to a customer and back only for the order holder', () => {
    const s = tabletopFixture('day5offer');
    const order = diceOrderCard(s)!;
    const [id] = legalMoves(s, 0, order.id, 'apple', 4);
    expect(id).toBeDefined();
    const moved = applyAction(s, 0, { kind: 'moveOffer', from: order.id, fruit: 'apple', pos: 4, customer: id });
    const back = { kind: 'moveOffer', from: id, fruit: 'apple', pos: 4, customer: order.id } as const;
    expect(applyAction(moved, 0, back)).toEqual(s);
    diceOrderCard(moved)!.order!.holder = 1;
    expect(legalMoves(moved, 0, id, 'apple', 4)).not.toContain(order.id);
    expect(() => applyAction(moved, 0, back)).toThrow(RuleError);
  });

  it('adds legal pieces exactly like individual taps and never passes or changes prices', () => {
    const { s, grape, melon } = offer();
    const manual = applyAction(s, 0, { kind: 'place', ...grape });
    const added = applyAction(manual, 0, { kind: 'addOffers', offers: [melon] });
    expect(added).toEqual(applyAction(manual, 0, { kind: 'place', ...melon }));
    expect(activePlayer(added)).toBe(0);
    expect(added.phase).toBe('stall');
    expect(takeBackDie(added, 0)).toEqual(manual);
  });

  it('rejects malformed, oversized and partially invalid batches without applying a prefix', () => {
    const { s, grape, melon, hadi } = offer();
    const before = structuredClone(s);
    for (const offers of [undefined, {}, [], [null], [grape, {}], [grape, melon, melon],
      [grape, { ...grape, customer: hadi.id }], [melon, { ...grape, fruit: 'mango', pos: 4 }]]) {
      expect(() => applyAction(s, 0, { kind: 'addOffers', offers } as Action)).toThrow(RuleError);
      expect(s).toEqual(before);
    }
    expect(() => applyAction(s, 1, { kind: 'addOffers', offers: [grape] })).toThrow(RuleError);
  });

  it('leaves older single-placement rounds locked', () => {
    const { s, grape, melon, move } = offer();
    const own = applyAction(s, 0, { kind: 'place', ...grape });
    own.config.diceRules = { ...own.config.diceRules, offerTurns: 'rounds' };
    expect(() => applyAction(own, 0, move)).toThrow(RuleError);
    expect(() => applyAction(own, 0, { kind: 'addOffers', offers: [melon] })).toThrow(RuleError);
  });
});
