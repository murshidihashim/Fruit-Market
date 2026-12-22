import { describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS } from '../src/engine/data';
import {
  count, diceEvent, diceRules, freeDice, passOffer, placeDie, publicView, rowCustomers, submitPrices, takeBackDie,
} from '../src/engine/game';
import { pendingReturns, rackCount, rackStock } from '../src/ui/tabletop/rackStock';
import { tabletopFixture } from './tabletopFixtures';

describe('Tabletop rack during offers and the Rush', () => {
  it('removes a placed piece immediately and restores it on undo, including the public rack count', () => {
    const s = tabletopFixture('offer');
    const offered = placeDie(s, 0, rowCustomers(s)[0].id, 'watermelon', 2);
    expect(rackStock(offered, 0, false).watermelon[2]).toBe(0);
    expect(rackCount(publicView(offered, 1), 0, false)).toBe(2);
    const undone = takeBackDie(offered, 0);
    expect(rackStock(undone, 0, false).watermelon[2]).toBe(1);
    expect(rackCount(publicView(undone, 1), 0, false)).toBe(3);
  });

  it('keeps the same free pieces from Price through the last customer, even with a held pre-sale stock', () => {
    const price = tabletopFixture('price');
    const rush = tabletopFixture('rush');
    const original = structuredClone(rush);
    for (const [p, player] of price.players.entries()) {
      const free = freeDice(price, p);
      expect(rackStock(price, p, false)).toEqual(free);
      expect(rackStock(rush, p, false, player.stock)).toEqual(free);
      expect(rackStock(rush, p, true, player.stock)).toEqual(rush.players[p].stock);
      const other = (p + 1) % price.players.length;
      expect(rackCount(publicView(price, other), p, false)).toBe(count(free));
      const view = publicView(rush, other);
      expect(count(view.players[p].stock)).toBe(0);
      expect(rackCount(view, p, false, count(player.stock))).toBe(count(free));
      expect(rackCount(view, p, true)).toBe(count(rush.players[p].stock));
    }
    expect(pendingReturns(rush, 0)).toEqual([
      { player: 0, customer: rowCustomers(rush)[0].id, fruit: 'watermelon', pos: 2 },
    ]);
    expect(rackStock(rush, 0, true).grape[3]).toBe(0);
    expect(rackStock(rush, 0, true).watermelon[2]).toBe(1);
    expect(rush).toEqual(original);
  });

  it('holds back an above-ceiling grape, including when the same die was kept unoffered', () => {
    const price = tabletopFixture('excluded');
    price.players[0].stock.grape[3]++;
    const rush = submitPrices(price, 0, { grape: 6 });
    expect(pendingReturns(rush, 0)).toEqual([
      { player: 0, customer: rowCustomers(rush)[2].id, fruit: 'grape', pos: 3 },
    ]);
    expect(rackStock(rush, 0, false).grape[3]).toBe(1);
    expect(rackStock(rush, 0, true).grape[3]).toBe(2);
  });

  it('returns only the unsold copy when two identical apples partially sell to one customer', () => {
    let s = tabletopFixture('offer');
    const priya = rowCustomers(s)[1].id;
    s = passOffer(s, 0);
    s = passOffer(s, 3);
    s = placeDie(s, 2, priya, 'apple', 5);
    s = passOffer(s, 2);
    s = submitPrices(s, 2, { apple: 5 });
    s = submitPrices(s, 1, { apple: 7, grape: 6 });
    expect(pendingReturns(s, 1)).toEqual([{ player: 1, customer: priya, fruit: 'apple', pos: 5 }]);
    expect(count(rackStock(s, 1, false))).toBe(0);
    expect(rackStock(s, 1, true).apple[5]).toBe(1);
  });

  it('does not show or return a hawker purchase, even with an identical unoffered piece', () => {
    const price = tabletopFixture('excluded');
    price.players[0].stock.grape[3]++;
    price.event = diceEvent(diceRules(price.config), ALL_EVENT_CARDS.find(e => e.id === 'pasarMalam')!);
    const rush = submitPrices(price, 0, { grape: 6 });
    expect(rush.results?.hawker).toMatchObject([{ player: 0, fruit: 'grape', pos: 3 }]);
    expect(pendingReturns(rush, 0)).toEqual([]);
    expect(rackStock(rush, 0, false).grape[3]).toBe(1);
    expect(rackStock(rush, 0, true).grape[3]).toBe(1);
  });

  it.each(['full', 'short', 'last', 'nosale'])('never restores delivered fruit or invents returns in %s', key => {
    const s = tabletopFixture(key);
    expect(pendingReturns(s, 0)).toEqual([]);
    expect(rackStock(s, 0, false)).toEqual(s.players[0].stock);
    expect(rackStock(s, 0, true)).toEqual(s.players[0].stock);
  });

  it('preserves the purchase and evening projections outside the contest', () => {
    const shown = tabletopFixture('offer').players[0].stock;
    for (const key of ['buy', 'evening']) {
      const s = tabletopFixture(key);
      expect(rackStock(s, 0, false, shown)).toBe(shown);
      expect(rackCount(s, 0, false, 3)).toBe(3);
    }
  });
});
