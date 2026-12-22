import { describe, expect, it } from 'vitest';
import { diceAction } from '../src/engine/ai';
import {
  activePlayer, applyAction, canPlaceAny, diceOrderCard, freeDice, placeDie, placedBy,
  publicView, rowCustomers, takeBackDie, type GameState,
} from '../src/engine/game';
import { autoOffer } from '../src/ui/autoOffer';
import { tabletopFixture } from './tabletopFixtures';

function fill(s: GameState) {
  return applyAction(s, 0, { kind: 'addOffers', offers: autoOffer(s, 0) });
}

describe('Auto offer', () => {
  it('adds only ripe pieces, leaves the original view untouched and keeps the turn editable', () => {
    const s = publicView(tabletopFixture('offer'), 0);
    const before = structuredClone(s);
    const next = fill(s);
    expect(s).toEqual(before);
    expect(next.phase).toBe('stall');
    expect(activePlayer(next)).toBe(0);
    expect(placedBy(next, 1)).toEqual(placedBy(s, 1));
    expect(placedBy(next, 0).map(d => d.fruit).sort()).toEqual(['grape', 'watermelon']);
    expect(freeDice(next, 0).mango[4]).toBe(1);
    expect(autoOffer(next, 0)).toEqual([]);
    expect(placedBy(takeBackDie(next, 0), 0)).toHaveLength(1);
  });

  it('keeps a manual choice, accounts for identical fruit and respects per-stall demand', () => {
    const s = tabletopFixture('offer');
    const [lakshmi, priya, hadi] = rowCustomers(s);
    s.players[0].stock.grape[3] = 6;
    const manual = placeDie(s, 0, hadi.id, 'grape', 3);
    const next = fill(manual);
    expect(next.placements!.slice(0, manual.placements!.length)).toEqual(manual.placements);
    expect(placedBy(next, 0, lakshmi.id)).toHaveLength(1);
    expect(placedBy(next, 0, priya.id)).toHaveLength(2);
    expect(placedBy(next, 0, hadi.id)).toHaveLength(3);
    expect(freeDice(next, 0).grape[3]).toBe(1);
    expect(canPlaceAny(next, 0)).toBe(false);
  });

  it('works from the active player’s view without needing another stall’s hidden rack or the next deal', () => {
    const s = tabletopFixture('offer');
    const plan = autoOffer(publicView(s, 0), 0);
    s.players[2].stock.grape[3] = 5;
    s.customerDeck.reverse();
    s.nextQueue.reverse();
    expect(autoOffer(publicView(s, 0), 0)).toEqual(plan);
  });

  it('finishes the holder’s partly filled delivery and leaves the next contract alone', () => {
    const s = tabletopFixture('day5offer');
    const order = diceOrderCard(s)!;
    expect(placedBy(s, 0, order.id)).toHaveLength(3);
    const next = fill(s);
    expect(placedBy(next, 0, order.id)).toHaveLength(4);
    expect(next.standing).toEqual(s.standing);
  });

  it('still offers eligible fruit when the bot would save it for another day', () => {
    const s = tabletopFixture('offer');
    s.day = 5;
    s.standing = tabletopFixture('day5offer').standing;
    s.players[0].stock.watermelon.fill(0);
    expect(diceAction(s, 0)).toEqual({ kind: 'passOffer' });
    expect(autoOffer(s, 0)).toEqual([{ customer: rowCustomers(s)[1].id, fruit: 'grape', pos: 3 }]);
  });

  it('does not act on another turn, after Done, or in legacy alternating offers', () => {
    const s = tabletopFixture('offer');
    expect(autoOffer(s, 1)).toEqual([]);
    expect(autoOffer(tabletopFixture('price'), 0)).toEqual([]);
    s.config.diceRules = { offerTurns: 'rounds' };
    expect(autoOffer(s, 0)).toEqual([]);
  });
});
