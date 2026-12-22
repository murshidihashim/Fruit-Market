import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS, type EventId, type Want } from '../src/engine/data';
import { toStaticHtml } from '../src/ui/cards';
import { DiceCrates } from '../src/ui/diceBuy';
import { PosterCard, posterLines } from '../src/ui/dicePoster';
import { customerPrice, eventTag, wholesalePrice } from '../src/ui/eventPrice';
import { PrintedCustomer } from '../src/ui/printedCards';
import { tabletopFixture } from './tabletopFixtures';

const day = (id: EventId) => {
  const s = tabletopFixture('day5');
  s.event = ALL_EVENT_CARDS.find(e => e.id === id)!;
  // Check ordinary prices separately from Uncle Benny's first purchase.
  s.players[0].boughtToday = 1;
  return s;
};
const grape: Want = { fruit: 'grape', qty: 2, max: 6 };

describe('Event adjustments on Dice Market price tags', () => {
  it('separates a cheaper wholesale grape from a less valuable grape sale on Grape Glut', () => {
    const s = day('glut');
    const market = wholesalePrice(s, 0, 'grape', 3);
    const customer = customerPrice(s, grape);
    expect(market).toEqual({ price: 1, beforeEvent: 2 });
    expect(customer).toEqual({ price: 5, beforeEvent: 6 });
    expect(eventTag(market, 'market')).toBe('market-down');
    expect(eventTag(customer, 'customer')).toBe('customer-down');
    expect(wholesalePrice(s, 0, 'apple', 5)).toEqual({ price: 3 });
    expect(customerPrice(s, { ...grape, fruit: 'apple' })).toEqual({ price: 6 });
  });
  it('does not colour the $1 floor, fixed guests, Free Fruit or a perk on its own', () => {
    const s = day('wholesaleSale');
    expect(wholesalePrice(s, 0, 'grape', 0)).toEqual({ price: 1 });
    expect(wholesalePrice(s, 0, 'apple', 5, true)).toEqual({ price: 0 });
    s.players[0].trait = 'bargain';
    s.players[0].boughtToday = 0;
    expect(wholesalePrice(s, 0, 'grape', 3)).toEqual({ price: 1 });
    expect(wholesalePrice(s, 0, 'apple', 5)).toEqual({ price: 1, beforeEvent: 2 });
    s.event = day('festival').event;
    expect(wholesalePrice(s, 0, 'apple', 5)).toEqual({ price: 2 });
    expect(customerPrice(s, { ...grape, fixed: true })).toEqual({ price: 6 });
    expect(eventTag(customerPrice(s, grape), 'customer')).toBe('customer-up');
    expect(customerPrice(day('glut'), { ...grape, max: 1 })).toEqual({ price: 1 });
  });
  it('lets a combined first-buy discount and price hike show the actual change to that stall', () => {
    const s = day('priceHike');
    s.players[0].trait = 'bargain';
    s.players[0].boughtToday = 0;
    expect(wholesalePrice(s, 0, 'apple', 5)).toEqual({ price: 3, beforeEvent: 2 });
    const draw = () => toStaticHtml(DiceCrates({ s, p: 0, market: s.market }));
    expect(draw()).toContain('data-event-price="market-up"');
    s.event = null;
    expect(draw()).not.toContain('data-event-price');
  });
  it('keeps a mixed card and its printed inspection in sync through the Rush', () => {
    const s = day('mangoSlump');
    const original: Want[] = [{ fruit: 'mango', qty: 2, max: 11 }, grape];
    const card = { id: 12, name: 'Sarah', original, wants: original.map(w => ({ ...w, qty: 0 })) };
    const lines = posterLines(s, card);
    expect(lines.find(l => l.fruit === 'mango')).toMatchObject({ price: 9, beforeEvent: 11, qty: 2 });
    for (const html of [toStaticHtml(h(PosterCard, { s, c: card })),
      toStaticHtml(h(PrintedCustomer, { name: card.name, guest: false, lines }))]) {
      expect(html.match(/data-event-price="customer-down"/g)).toHaveLength(1);
      expect(html).toContain('down from $11');
      expect(html).toContain('$9');
      expect(html).toContain('$6');
    }
  });
});
