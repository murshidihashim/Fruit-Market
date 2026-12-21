import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS, ORDER_CARDS, RIVALS } from '../src/engine/data';
import {
  DICE_VERSION, activePlayer, buyLimit, buyUpgrade, canBuy, cardPrice, count, customerCards, diceOrderCard,
  diceRules, endEvening, farmerCards, favourPool, finishReveal, freeDice, fruitPriceMax, heldStake, legalCustomers,
  nightOutlook, offerAt, orderDueToday, orderPlaced, placeDie, publicView, rowCustomers, shelfSize, shelfTomorrow,
  submitPrices, takeBackDie, upgradesInGame, winners,
} from '../src/engine/game';
import { todaysLorry } from '../src/ui/boardModel';
import { lorryCount } from '../src/ui/game/panels/DiceMorning';
import { coinFace, fruits, pieceImage, priceLeaf } from '../src/ui/tabletop/assets';
import { printBack, printCard } from '../src/ui/tabletop/printIndex';
import { tabletopFixture } from './tabletopFixtures';

describe('Tabletop • contested customer row', () => {
  it('Benny buys for $8, sees Saleh’s offer and keeps his green mango', () => {
    const s = tabletopFixture('offer');
    expect(s.phase).toBe('stall');
    expect(activePlayer(s)).toBe(0);
    expect(s.dayStartCash?.[0]).toBe(12);
    expect(s.players[0]).toMatchObject({ cash: 4, spentToday: 8, boughtToday: 3 });
    expect(freeDice(s, 0).mango[4]).toBe(1);
    expect(s.placements?.map((p) => p.player)).toEqual([1, 1, 1]);
  });

  it('skips illegal destinations and can undo exactly one placement without altering the previous state', () => {
    const s = tabletopFixture('offer');
    const [lakshmi, priya, hadi] = rowCustomers(s);
    expect(legalCustomers(s, 0, 'grape', 3)).toEqual([priya.id, hadi.id]);
    expect(legalCustomers(s, 0, 'mango', 4)).toEqual([]);
    expect(() => placeDie(s, 0, lakshmi.id, 'grape', 3)).toThrow();
    const next = placeDie(s, 0, priya.id, 'grape', 3);
    expect(count(freeDice(next, 0), 'grape')).toBe(0);
    expect(takeBackDie(next, 0)).toEqual(s);
  });

  it('hides submitted prices until the last lock and settles both $5 offers differently', () => {
    const s = tabletopFixture('price');
    expect(s.phase).toBe('bid');
    expect(activePlayer(s)).toBe(0);
    expect(publicView(s, 0).fruitAsks).toEqual([null, {}, {}, {}]);
    const rush = submitPrices(s, 0, { watermelon: 5, grape: 5 });
    expect(rush).toEqual(tabletopFixture('rush'));
    expect(rush.phase).toBe('reveal');
    const [lakshmi, priya] = rush.results!.rush!;
    expect(lakshmi.name).toBe('Lakshmi');
    expect(lakshmi.offers.find((o) => o.player === 0)).toMatchObject({ sold: [], why: 'order' });
    expect(lakshmi.sales).toContainEqual(expect.objectContaining({ player: 3, paid: 5 }));
    expect(priya).toMatchObject({ name: 'Priya', complete: true, winner: 1 });
    expect(priya.sales?.map(({ player, paid }) => [player, paid])).toEqual([[1, 20], [0, 5]]);
    expect(rush.results?.favours).toMatchObject([{ customer: 'Priya', player: 1 }]);
    expect(rush.players[0].cash).toBe(9);
    expect(rush.players[0].stock.watermelon[2]).toBe(1);
    expect(rush.players[0].stock.mango[4]).toBe(1);
    expect(rush.players[0].stock.grape[3]).toBe(0);
  });

  it('at $6 the same leaf keeps one grape in the running and takes the $5 customer out', () => {
    const s = tabletopFixture('excluded');
    const [, priya, hadi] = rowCustomers(s);
    expect(fruitPriceMax(s, 0, 'grape')).toBe(6);
    expect(offerAt(s, 0, priya.id, { grape: 6 }).out).toHaveLength(0);
    expect(offerAt(s, 0, hadi.id, { grape: 6 }).out).toEqual([{ fruit: 'grape', pos: 3 }]);
    expect(offerAt(s, 0, hadi.id, { grape: 5 }).ask).toBe(5);
    expect(() => submitPrices(s, 0, { grape: 7 })).toThrow();
    const rush = submitPrices(s, 0, { grape: 6 });
    expect(rush.results?.income[0]).toBe(6);
    expect(count(rush.players[0].stock, 'grape')).toBe(1);
    expect(rush.results?.favours).toEqual([]);
  });
});

describe('Tabletop • deliveries and private information', () => {
  it('shows four-stall printed supply, the additional apples and the adjusted price ceiling', () => {
    const s = tabletopFixture('imports');
    const lorry = todaysLorry(s)!;
    expect(lorry.name).toBe('Watermelon Lorry');
    expect(lorryCount(s, lorry)(4, 'apple')).toBe(3);
    expect(s.delivery.apple).toBe(5);
    expect(s.market.apple[5]).toBe(5);
    expect(s.forecast!.wants.find((w) => w.fruit === 'apple')!.max).toBe(6);
    expect(cardPrice(s, s.forecast!, 'apple')).toBe(5);
  });

  it('preserves the Day 5 public clues while keeping rival pieces, favour identities, bids and both rows private where required', () => {
    const s = tabletopFixture('day5');
    expect(s.phase).toBe('order');
    expect(activePlayer(s)).toBe(0);
    const view = publicView(s, 0);
    expect(view.standing).toMatchObject({ fruit: 'grape', qty: 4, due: 7, ceiling: 9, stake: 2, bids: [null, 'in', 'in', 'pass'] });
    expect(orderDueToday(view)).toMatchObject({ fruit: 'apple', qty: 4, due: 5, price: 9, staked: 3 });
    expect(view.players.map((pl) => pl.cash)).toEqual([7, 18, 33, 12]);
    expect(view.rackCount).toEqual([4, 2, 2, 1]);
    expect(view.players.map((pl) => count(pl.stock))).toEqual([4, 0, 0, 0]);
    expect(view.players[1].favours).toHaveLength(1);
    expect(view.players[1].favours).not.toContain('fridge');
    expect(view.forecast?.name).toBe('Gopal');
    expect(view.nextForecast?.name).toBe('Ahmad');
    expect(view.queue.map((c) => c.wants.map((w) => w.fruit))).toEqual([
      ['apple', 'mango'], ['grape', 'apple'], ['grape', 'apple'], ['apple', 'mango'],
    ]);
    expect(view.nextQueue.map((c) => c.wants.map((w) => w.fruit))).toEqual([['grape'], ['watermelon', 'apple']]);
    for (const c of [...view.queue, ...view.nextQueue]) {
      expect(c.name).toBe('');
      expect(c.pref).toBeUndefined();
      expect(c.wants.every((w) => w.qty === 0 && w.max === 0)).toBe(true);
    }
    expect(todaysLorry(view)?.name).toBe('Grape Lorry');
    expect(view.nextFarmer?.name).toBe('Mixed Basket');
    expect(view.delivery).toEqual({ watermelon: 3, grape: 7, mango: 2, apple: 3 });
  });

  it('holds both stakes, keeps the old delivery separate, and distinguishes four in stock from three placed', () => {
    const s = tabletopFixture('day5buy');
    expect(s.phase).toBe('buy');
    expect(s.standing?.holder).toBe(0);
    expect(orderDueToday(s)).toBe(s.delivering);
    expect(heldStake(s, 0)).toBe(5);
    expect(s.players[0].cash).toBe(5);
    expect(canBuy(s, 0, 'apple', 5)).toBeNull();
    const offering = tabletopFixture('day5offer');
    expect(offering.players[0].cash).toBe(2);
    expect(count(offering.players[0].stock, 'apple')).toBe(4);
    expect(count(freeDice(offering, 0), 'apple')).toBe(1);
    expect(orderPlaced(offering, 0)).toHaveLength(3);
    expect(rowCustomers(offering)).toHaveLength(5);
    const target = diceOrderCard(offering)!;
    expect(target.name).toBe('Cider Press');
    expect(legalCustomers(offering, 0, 'apple', 5)).toContain(target.id);
  });

  it.each([['full', 36, 3, 41, 1], ['short', 27, 0, 32, 0]] as const)(
    'settles %s delivery revenue once, separately from the stake, and carries the Day 7 obligation',
    (key, income, back, cash, favours) => {
      const s = tabletopFixture(key);
      expect(s.phase).toBe('reveal');
      expect(s.results?.order).toMatchObject({ name: 'Cider Press', price: 9, stake: 3, back });
      expect(s.results?.income[0]).toBe(income);
      expect(s.players[0].cash).toBe(cash);
      expect(s.results?.favours).toHaveLength(favours);
      const next = finishReveal(s);
      expect(next.delivering).toBeNull();
      expect(next.standing).toMatchObject({ holder: 0, due: 7, price: 7, staked: 2 });
      expect(next.players[0].cash).toBe(cash);
    },
  );
});

describe('Tabletop • evening, closing and table sizes', () => {
  it('advances a mango from 5 to 4 on building Ripening Room, then to 3 in both forecast and actual night', () => {
    const s = tabletopFixture('evening');
    expect(s.phase).toBe('evening');
    expect(activePlayer(s)).toBe(0);
    expect(s.players[0].stock.mango[4]).toBe(1);
    const built = buyUpgrade(s, 0, 'ripening');
    expect(built.players[0].stock.mango[3]).toBe(1);
    const forecast = shelfTomorrow(built, 0);
    expect(forecast.mango[2]).toBe(1);
    expect(endEvening(built, 0).players[0].stock).toEqual(forecast);
  });

  it('reaches Rush without prices when all stalls pass, without sales or favours', () => {
    const s = tabletopFixture('nosale');
    expect(s.phase).toBe('reveal');
    expect(s.results?.income).toEqual([0, 0, 0, 0]);
    expect(s.results?.favours).toEqual([]);
  });

  it('closes Day 7 after the due order without another evening, salvage, or a sales tiebreak', () => {
    const s = tabletopFixture('last');
    expect(s.phase).toBe('reveal');
    expect(s.results?.order).toMatchObject({ name: 'School Canteen', price: 7, qty: 4, back: 2, short: 0 });
    expect(nightOutlook(s, 0)).toEqual({ spoil: 0, juice: 0 });
    const over = finishReveal(s);
    expect(over.phase).toBe('over');
    expect(over.players.map((p) => p.cash)).toEqual([53, 53, 43, 30]);
    expect(winners(over)).toEqual([0, 1]);
  });

  it.each([['two', 2, 2, 2, 8, 5], ['buy', 4, 3, 3, 8, 5], ['six', 6, 7, 5, 10, 6]] as const)(
    '%s starts on the human turn with current Dice settings and both rows intact',
    (key, size, customers, next, slots, buys) => {
      const s = tabletopFixture(key);
      expect(s.diceVersion).toBe(DICE_VERSION);
      expect(s.config.diceRules).toBeUndefined();
      expect(s.phase).toBe('buy');
      expect(s.players).toHaveLength(size);
      expect(s.players.filter((pl) => pl.kind === 'human')).toHaveLength(1);
      expect(activePlayer(s)).toBe(0);
      expect(s.queue.length + 1).toBe(customers);
      expect(s.nextQueue.length + 1).toBe(next);
      expect(shelfSize(s.players[0], s.config)).toBe(slots);
      expect(buyLimit(s.players[0], s.config)).toBe(buys);
    },
  );
});

describe('Tabletop • manufactured components', () => {
  function hasPrint(path: string) {
    expect(path).toMatch(/tabletop\/(cards|kit)\/[\w-]+\.webp$/);
    expect(existsSync(join('public', path)), path).toBe(true);
  }

  it('maps every supported card by ID and picks a walk-in back from the visible fruit set alone', () => {
    const { config } = tabletopFixture('buy');
    for (const c of customerCards(config)) {
      hasPrint(printCard('customer', c.name));
      const ids = c.wants.map((w) => w.fruit);
      const back = printBack(ids);
      hasPrint(back);
      expect(back).toBe(printBack([...ids, ...ids].reverse()));
      expect(back).not.toEqual(printCard('customer', c.name));
    }
    for (const card of ALL_EVENT_CARDS) {
      hasPrint(printCard('event', card.id));
      if (card.extra) hasPrint(printCard('customer', card.extra.name));
    }
    for (const card of farmerCards(config)) hasPrint(printCard('lorry', card.name));
    for (const card of ORDER_CARDS) hasPrint(printCard('order', card.name));
    for (const card of RIVALS) hasPrint(printCard('shopkeeper', card.avatar));
    for (const id of favourPool(config)) hasPrint(printCard('favour', id));
    for (const id of upgradesInGame(config)) hasPrint(printCard('upgrade', id));
    expect(printCard('customer', '')).toBe('');
    expect(printCard('customer', 'constructor')).toBe('');
  });

  it('has every physical tile, coin, dash and unit-price leaf in flipbook order', () => {
    const s = tabletopFixture('day5');
    expect(fruits).toEqual(['watermelon', 'grape', 'mango', 'apple']);
    for (const f of fruits) {
      for (let i = 1; i <= s.market[f].length; i++) hasPrint(pieceImage(f, i));
      hasPrint(priceLeaf(f, null));
      for (let i = 1; i <= diceRules(s.config).orderCeiling[f]; i++) hasPrint(priceLeaf(f, i));
    }
    for (const amount of [1, 5, 10, 50]) hasPrint(coinFace(amount));
  });
});
