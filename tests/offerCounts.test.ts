import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { applyAction, placeDie, placedBy, publicView, rowCustomers, type GameState } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { offersOn } from '../src/ui/game/panels/DiceDay';
import { OfferCounts } from '../src/ui/offerCounts';
import { FruitTray, fruitOnCard } from '../src/ui/portrait/Selling';
import { Book } from '../src/ui/tabletop/contest';
import { tabletopFixture } from './tabletopFixtures';

const tally = (s: GameState, i: number) => {
  const card = rowCustomers(s)[i];
  const offers = offersOn(s, card.id);
  return toStaticHtml(h(OfferCounts, { s, card, offers }));
};

describe('The public fruit summary at each customer', () => {
  it('shows rival pieces immediately, including repeated fruit, without revealing price choices', () => {
    const s = publicView(tabletopFixture('offer'), 0);
    const card = rowCustomers(s)[1];
    const html = toStaticHtml(h(FruitTray, { s, viewer: 0, shared: false, card, offers: offersOn(s, card.id), inspect: () => {} }));
    expect(html).toContain('Grape, 1 offered, 2 wanted');
    expect(html).toContain('Apple, 2 offered, 2 wanted');
    expect(html).not.toContain('$');
    expect(tally(s, 2)).toContain('Grape, 0 offered, 3 wanted');
  });

  it('turns the edge into a split receipt only after service, while leaving unsold pieces visible', () => {
    const s = publicView(tabletopFixture('rush'), 0);
    const card = rowCustomers(s)[0];
    const r = s.results!.rush![0];
    const show = (served: boolean) => toStaticHtml(h(FruitTray, {
      s, viewer: 0, shared: false, card, r, served, offers: fruitOnCard(s, r, true, served), inspect: () => {},
    }));
    expect(show(false)).not.toContain('Kiki +$5');
    expect(show(true)).toContain('Kiki +$5');
    expect(show(true)).toContain('Rosa +$6');
    expect(show(true)).toContain('Unsold');
    expect(show(true)).not.toContain('You +$');
  });

  it('keeps competing pieces above demand visible and updates both totals after a move', () => {
    const s = tabletopFixture('offer');
    const [, priya, hadi] = rowCustomers(s);
    s.players[0].stock.grape[3] = 2;
    const placed = placeDie(placeDie(s, 0, priya.id, 'grape', 3), 0, priya.id, 'grape', 3);
    expect(tally(placed, 1)).toContain('Grape, 3 offered, 2 wanted');
    const moved = applyAction(placed, 0, { kind: 'moveOffer', from: priya.id, customer: hadi.id, fruit: 'grape', pos: 3 });
    expect(tally(moved, 1)).toContain('Grape, 2 offered, 2 wanted');
    expect(tally(moved, 2)).toContain('Grape, 1 offered, 3 wanted');
    const book = toStaticHtml(h(Book, { prices: {}, offers: placedBy(moved, 0) }));
    expect(book).toContain('Grape, 2 offered');
    expect(book).toContain('Apple not offered');
    expect(book).not.toContain('$');
  });
});
