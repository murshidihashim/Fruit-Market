// PLAN-184: the Illustrated Edition print of Dice Market 1.62.0 with orders on Days 3 and 5 (Fruit_Market_A4.pdf, 21
// sheets, 183 cards) in the game: every printed face replaced, and printed favours (all six, in colour), upgrades
// (six) and standing orders (eight) shown in a Dice Market. The standard game keeps its drawn cards.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { h } from 'preact';
import { ORDER_CARDS, type FavourId, type UpgradeId } from '../src/engine/data';
import { FavourCard, OrderCard, UpgradeCard, toStaticHtml } from '../src/ui/cards';
import { setDiceMode } from '../src/ui/diceMode';
import { printedFavourArt, printedOrderArt, printedUpgradeArt } from '../src/ui/printedCards';

const file = (src: string | null) => `public/${(src ?? '').replace(/^.*?art-ticket\//, 'art-ticket/')}`;
const srcs = (html: string) => [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);

describe('PLAN-184: the 1.62 print in the game', () => {
  it('has a printed face for every favour, upgrade and standing order of the Dice Market', () => {
    for (const id of ['gossip', 'freeFruit', 'priority', 'fridge', 'taste', 'ripe'] as FavourId[]) expect(existsSync(file(printedFavourArt(id))), id).toBe(true);
    for (const id of ['coldroom', 'premium', 'barrow', 'juicebar', 'ripening', 'specialty'] as UpgradeId[]) expect(existsSync(file(printedUpgradeArt(id))), id).toBe(true);
    expect(printedUpgradeArt('orderbook')).toBeNull();
    for (const o of ORDER_CARDS) expect(existsSync(file(printedOrderArt(o.name))), o.name).toBe(true);
  });
  it('draws the printed favour, upgrade and order in a Dice Market, with the words kept for a screen reader', () => {
    setDiceMode(true);
    const fav = toStaticHtml(h(FavourCard, { id: 'taste' }));
    expect(srcs(fav)).toEqual([printedFavourArt('taste')]);
    const up = toStaticHtml(h(UpgradeCard, { id: 'coldroom' }));
    expect(srcs(up)).toEqual([printedUpgradeArt('coldroom')]);
    expect(up).toContain('Upgrade: Cold Room');
    const card = ORDER_CARDS.find((o) => o.name === 'Cider Press')!;
    const order = toStaticHtml(h(OrderCard, { card, qty: 4, bid: 7, stake: 3, due: 'Due today' }));
    expect(srcs(order)).toEqual([printedOrderArt('Cider Press')]);
    expect(order).toContain('winning bid $7 each');
  });
  it('the standard game keeps its drawn upgrade and order cards', () => {
    setDiceMode(false);
    expect(srcs(toStaticHtml(h(UpgradeCard, { id: 'premium' })))).not.toContain(printedUpgradeArt('premium'));
    expect(srcs(toStaticHtml(h(OrderCard, { card: ORDER_CARDS[0] })))).not.toContain(printedOrderArt(ORDER_CARDS[0].name));
  });
});
