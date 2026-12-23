// PLAN-149, fourth step: the SCREENS and WORDS of Market Days and standing orders in the Dice Market. The set-up's
// third switch; the bid board (what the order wants, what a bid means, who is bidding and never a rival's price);
// the held order's line; the morning's notes and tomorrow's mark; the order's card at the end of the row on its due
// day; the rush's order beat and settlement line; the end screen's stars from customers, orders and cash; the How to
// play page and the first-game tips. The rules themselves are checked in dice-plan149c.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiStep } from '../src/engine/ai';
import { EVENT_CARDS, FRUIT, ORDER_CARDS, type EventId, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_RULES, activePlayer, beginBuying, bidOrder, diceOrderCard, emptyStock, endBuyTurn, finishReveal, newGame, passOffer, placeDie, priceFruits, publicView,
  starsOf, submitPrices, vpOf, cashStars,
  type GameConfig, type GameState, type Stock,
} from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import {
  DiceBid, HeldStrip, MarketDayNotes, OrderLine, OrderPoster, OrderZone, bidLine, bidLines, bidResultWords, bidState, dueWord, heldWords, marketDayAhead,
  marketDayNotes, orderDice, orderGet, orderGetWords, orderLabel, orderName, orderSettleWords, orderShortWords, stakeMissWords, stakeMissed, stakeShort,
} from '../src/ui/diceOrder';
import { sellBelow, sellSize } from '../src/ui/diceSell';
import { diceMarketDayWords, diceMarketDays, diceOrderBidWords, diceOrderDeliverWords, diceOrderStarWords } from '../src/ui/diceWords';
import { rushTotals, sellLine } from '../src/ui/game/panels/DiceDay';
import { diceCount, orderStars, ordersCounted } from '../src/ui/game/panels/Results';
import { DiceHowTo } from '../src/ui/howtoDice';
import { DICE_CHOICE, DICE_LINES, localGame } from '../src/ui/Setup';
import { DICE_TIPS, diceDay2Tip, eveningTip, tipFor } from '../src/ui/tutorial';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k),
  };
});

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-169: these tests play the rules with stars (DICE_BEFORE_169) unless a test names its own
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...over.diceRules },
});
const step = (s: GameState): GameState => {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  const n = aiStep(s);
  if (!n) throw new Error(`stuck in ${s.phase}`);
  return n;
};
const until = (s: GameState, stop: (s: GameState) => boolean): GameState => { for (let i = 0; i < 9000 && !stop(s); i++) s = step(s); if (!stop(s)) throw new Error('never got there'); return s; };
const eventIdx = (id: EventId) => EVENT_CARDS.findIndex((e) => e.id === id);
const orderIdx = (f: FruitId) => ORDER_CARDS.findIndex((c) => c.fruit === f);
const QUIET: EventId = 'monsoon';

/** The morning of Market Day `day` with an order for `fruit` on top of the order deck (as in dice-plan149c.test.ts). */
function marketMorning(c: GameConfig, day: number, fruit: FruitId): GameState {
  let s = structuredClone(until(newGame(c), (x) => x.phase === 'reveal' && x.day === day - 1));
  const top = orderIdx(fruit);
  s.orderDeck = [top, ...ORDER_CARDS.map((_, i) => i).filter((i) => i !== top)];
  s.eventDeck = [eventIdx(QUIET), ...s.eventDeck.filter((i) => i !== eventIdx(QUIET))];
  if (s.standing) s.standing = null;
  s = structuredClone(until(s, (x) => x.phase === 'morning' && x.day === day));
  s.players.forEach((pl) => { pl.cash = 20; });
  return s;
}
function bidAll(s: GameState, bids: Record<number, number | null>): GameState {
  for (let guard = 0; guard < 12 && s.phase === 'order'; guard++) { const p = activePlayer(s); s = bidOrder(s, p, bids[p] ?? null); }
  return s;
}
const rack = (dice: Partial<Record<FruitId, number[]>>): Stock => ({ ...emptyStock(true), ...Object.fromEntries(Object.entries(dice).map(([f, t]) => [f, [...t!]])) }) as Stock;
/** The Offer step of the due day of an apple order stall 0 holds at $3, with these dice on its rack and no other. */
function dueDay(n: number, seed: number, dice: Partial<Record<FruitId, number[]>>): GameState {
  let s = bidAll(beginBuying(marketMorning(config(n, seed), 3, 'apple')), { 0: 3 });
  expect(s.standing?.holder).toBe(0);
  const due = s.standing!.due;
  s = structuredClone(until(s, (x) => x.phase === 'reveal' && x.day === due - 1));
  s.eventDeck = [eventIdx(QUIET), ...s.eventDeck.filter((i) => i !== eventIdx(QUIET))];
  s = structuredClone(until(s, (x) => x.phase === 'buy' && x.day === due));
  s.players.forEach((pl, i) => { pl.stock = i === 0 ? rack(dice) : emptyStock(true); pl.favours = []; });
  while (s.phase === 'buy') s = endBuyTurn(s, activePlayer(s));
  return s;
}
/** Stall 0 places `k` apples showing 6 on its order; everyone passes; the game stops at the rush. */
function settle(s: GameState, k: number): GameState {
  const card = diceOrderCard(s)!;
  for (let i = 0; i < k; i++) s = placeDie(s, 0, card.id, 'apple', 5);
  while (s.phase === 'stall') s = passOffer(s, activePlayer(s));
  if (s.phase === 'bid') s = submitPrices(s, 0, Object.fromEntries(priceFruits(s, 0).map((f) => [f, 1])));
  expect(s.phase).toBe('reveal');
  return s;
}
const text = (node: Parameters<typeof toStaticHtml>[0]) => toStaticHtml(node).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('PLAN-149 screens: the set-up page', () => {
  it('has a third switch, Market Days and standing orders, on like the other two; a game made from it has Market Days', () => {
    expect(DICE_CHOICE).toEqual({ perks: true, upgrades: false, marketDays: true });
    const me = { name: 'A', avatar: 'a' };
    const seats = [{ kind: 'ai' as const, level: 'normal' as const, name: '' }];
    expect(localGame(me, seats, ['b'], [''], 10, 9, DICE_CHOICE)).toMatchObject({ dice: true, marketDays: true, upgrades: false, core: false });
    expect(localGame(me, seats, ['b'], [''], 10, 9, { ...DICE_CHOICE, marketDays: false })).toMatchObject({ dice: true, marketDays: false, upgrades: false, core: false });
    // (the standard game's set-up is as it was)
    expect(localGame(me, seats, ['b'], [''], 10, 9)).toMatchObject({ marketDays: true, days: 10 });
    expect(localGame(me, seats, ['b'], [''], 10, 9).dice).toBeUndefined();
  });
  it('says what the switch adds, with the mode\'s own days and stars', () => {
    expect(diceMarketDays()).toEqual([{ day: 3, due: 5 }, { day: 5, due: 7 }]); // PLAN-183: Day 5, not Day 6
    expect(diceOrderStarWords()).toBe('a favour card'); // PLAN-169: an order gives a favour card, not stars
    expect(diceMarketDayWords()).toContain('Market Days (Day 3 and Day 5)');
    expect(diceMarketDayWords()).toContain('On the due day (Day 5 and Day 7)');
    expect(DICE_LINES).toContain(diceMarketDayWords());
  });
});

describe('PLAN-149 screens: the bid', () => {
  const morning = marketMorning(config(4, 11), 3, 'apple');
  const s = beginBuying(morning);
  const o = s.standing!;
  it('the morning says it is a Market Day, what is bid for and the stake; a stall short of the stake is told so', () => {
    expect(s.phase).toBe('order');
    const notes = marketDayNotes(morning, 0, false);
    expect(notes.map((n) => n.tag)).toEqual(['Market Day']);
    expect(notes[0].text).toContain(`${orderName(o)} wants ${orderDice('apple', o.qty)} on Day 5`);
    expect(notes[0].text).toContain(`Bids up to $${o.ceiling} a die`);
    expect(notes[0].text).toContain(`Stake $${o.stake}`);
    expect(notes[0].text).not.toContain('cannot bid');
    const poor = structuredClone(morning); poor.players[0].cash = 1;
    expect(marketDayNotes(poor, 0, false)[0].text).toContain('You have $1, less than the stake, so you cannot bid.');
    // (on a shared phone nobody is "you")
    expect(marketDayNotes(poor, -1, true)[0].text).not.toContain('You have');
    expect(text(h(MarketDayNotes, { s: morning, viewer: 0, shared: false }))).toContain('Market Day');
    // a morning that is no Market Day says nothing
    expect(marketDayNotes(until(newGame(config(4, 11)), (x) => x.day === 2 && x.phase === 'morning'), 0, false)).toEqual([]);
  });
  it('the day before, the Tomorrow strip is told a Market Day is coming and when its order would be due', () => {
    const d2 = until(newGame(config(4, 11)), (x) => x.day === 2 && x.phase === 'morning');
    expect(marketDayAhead(d2)).toEqual({ due: 5 });
    expect(marketDayAhead(until(newGame(config(4, 11)), (x) => x.day === 1 && x.phase === 'morning'))).toBeNull();
    expect(marketDayAhead(until(newGame(config(4, 11, { marketDays: false })), (x) => x.day === 2 && x.phase === 'morning'))).toBeNull();
  });
  it('the order card and its facts: fruit, number of dice, the highest bid, the stake, the due day and the stars', () => {
    expect(orderDice('apple', 1)).toBe('1 apple die');
    expect(orderDice('mango', 4)).toBe('4 mango dice');
    expect(dueWord(s, s.day)).toBe('today');
    expect(dueWord(s, s.day + 1)).toBe('tomorrow');
    expect(dueWord(s, 5)).toBe('on Day 5');
    const label = orderLabel(s, o);
    for (const part of [orderName(o), `${o.qty} apple dice`, 'on Day 5', `up to $${o.ceiling} a die`, `Stake $${o.stake}`, `${o.vp} stars`]) expect(label).toContain(part);
    const me = activePlayer(s);
    const html = text(h(DiceBid, { s: publicView(s, me), p: me, ordering: true, shared: false, onBid: () => undefined }));
    for (const part of [`${o.qty} apple dice`, 'Fresh or Okay', 'Day 5', `$${o.ceiling} a die`, `$${o.stake}`, 'Who is bidding', 'Pass', 'Bid $', 'Lowest bid wins']) expect(html).toContain(part);
    // the card is marked as an order, never as a customer
    expect(toStaticHtml(h(OrderPoster, { name: orderName(o), fruit: 'apple', qty: o.qty, price: `≤$${o.ceiling}`, vp: o.vp ?? 0, label }))).toContain('do-tag');
  });
  it('what a bid means: the stake now and the cash left, all delivered, one short (PLAN-185)', () => {
    const lines = bidLines(s, 0, o, 4);
    expect(lines.map((l) => l.k)).toEqual(['If you win', `All ${o.qty}`, 'One short']);
    expect(lines[0].v).toBe(`You put down the $${o.stake} stake now and have $${20 - o.stake} left to buy fruit.`);
    expect(lines[1].v).toBe(`$${4 * o.qty} + the $${o.stake} stake back and ${o.vp} stars.`);
    expect(lines[2].v).toBe(`${o.qty - 1} delivered: $${4 * (o.qty - 1)}. No stars, and the $${o.stake} stake is lost.`);
  });
  it('a stall without the stake in cash can only pass, and is told why', () => {
    expect(stakeShort(s, 0, o)).toBeNull();
    const poor = structuredClone(s); poor.players[0].cash = o.stake - 1;
    expect(stakeShort(poor, 0, o)).toBe(`The stake is $${o.stake} and you have $${o.stake - 1}, so you can only pass.`);
    const me = activePlayer(poor);
    poor.players[me].cash = 0;
    const html = text(h(DiceBid, { s: poor, p: me, ordering: true, shared: false, onBid: () => undefined }));
    expect(html).toContain('so you can only pass');
    expect(html).not.toContain('Bid $');
    // the game passes such a stall before the bidding; once the bids are turned over the board says so
    const m = structuredClone(morning); m.players[0].cash = 1;
    const after = bidAll(beginBuying(m), { 1: 4 });
    expect(after.standing!.bids[0]).toBe('pass');
    expect(stakeMissed(after, 0, after.standing!)).toBe(true);
    expect(stakeMissed(after, 2, after.standing!)).toBe(false);
    expect(stakeMissWords(after, 0, false, after.standing!)).toBe(`You could not bid: the stake is $${o.stake} and you have $1.`);
    expect(stakeMissWords(after, 0, true, after.standing!)).toBeNull();
  });
  it('what the stall can get by the due day comes from its own rack, today\'s market and tomorrow\'s lorry only', () => {
    const t = structuredClone(s);
    t.players[0].stock = rack({ apple: [0, 0, 0, 0, 0, 2] });
    const g = orderGet(t, 0, o);
    // an apple showing 6 on Day 3 shows 4 on Day 5: still Fresh
    expect(g.rack).toBe(2);
    expect(g.unknown).toBe(1);
    expect(orderGetWords(o, g)).toContain('Your rack 2');
    expect(orderGetWords(o, g)).toContain('today\'s market');
    expect(orderGetWords(o, g)).toContain('Day 5\'s lorry not known yet');
    expect(orderGetWords(o, g, true)).toContain('Rack 2');
    // a die that will be Soft or gone by then does not count (tonight is a Monsoon night, when no die drops: an apple
    // showing 2 today shows 1 on Day 5)
    t.players[0].stock = rack({ apple: [0, 2, 0, 0, 0, 0] });
    expect(orderGet(t, 0, o).rack).toBe(0);
    // the warning only when even every unknown lorry could not fill it
    expect(orderShortWords(o, { rack: 0, market: 0, from: null, lorry: 0, unknown: 0, most: o.qty - 1 })).toContain(`at most ${o.qty - 1} of the ${o.qty}`);
    expect(orderShortWords(o, { rack: 0, market: 0, from: null, lorry: 0, unknown: 0, most: o.qty })).toBeNull();
  });
  it('a rival\'s price is never on the board before every bid is in: only that it has bid or passed', () => {
    let t = s;
    const first = activePlayer(t);
    t = bidOrder(t, first, 5);
    const viewer = activePlayer(t);
    expect(viewer).not.toBe(first);
    const seen = publicView(t, viewer);
    expect(seen.standing!.bids[first]).toBe('in');
    expect(bidState(seen.standing!.bids[first])).toBe('in');
    expect(bidState(null)).toBe('wait');
    expect(bidState('pass')).toBe('pass');
    const html = text(h(DiceBid, { s: seen, p: viewer, ordering: true, shared: false, onBid: () => undefined }));
    expect(html).toContain(`${t.players[first].name} bid in`);
    expect(html).not.toContain('$5 wins');
    expect(bidLine(t, viewer, { ordering: true, shown: false, shared: false })).toEqual({ step: 'Market Day', text: `Day ${t.day} · Secret bid`, turn: true });
    expect(bidLine(t, viewer, { ordering: true, shown: false, shared: true }).text).toBe(`${t.players[viewer].name}: secret bid`);
    expect(bidLine(t, viewer, { ordering: false, shown: true, shared: false }).text).toBe('The bids are turned over');
  });
  it('the result: who won and at what price; level bids say how they were split; nobody bid', () => {
    const won = bidAll(s, { 0: 3, 1: 5 });
    expect(won.standing!.holder).toBe(0);
    expect(bidResultWords(won, 0, false, won.standing!)).toBe(`You won the order at $3 a die and put down the $${o.stake} stake. Due on Day 5.`);
    expect(bidResultWords(won, 1, false, won.standing!)).toBe(`P0 won the order at $3 a die and put down the $${o.stake} stake. Due on Day 5.`);
    expect(bidResultWords(won, 0, true, won.standing!)).toMatch(/^P0 won the order at \$3 a die/);
    const level = bidAll(s, { 0: 3, 1: 3 });
    expect(bidResultWords(level, 0, false, level.standing!)).toMatch(/Level at \$3: the stall (with fewer stars|earlier in today's buying order) wins\.$/);
    // every bid is on the board once they are turned over
    const html = text(h(DiceBid, { s: won, p: 1, ordering: false, shared: false, onBid: () => undefined, shown: { order: won.standing!, stage: 'up', text: '' } }));
    expect(html).toContain('$3 wins');
    expect(html).toContain('$5');
    expect(html).toContain('passed');
    const none = structuredClone(s.standing!); none.bids = none.bids.map(() => 'pass' as const);
    expect(bidResultWords(s, 0, false, none)).toBe(`Nobody bid. ${orderName(o)}'s order is put away.`);
  });
});

describe('PLAN-149 screens: the order while it is held, and on its due day', () => {
  const held = bidAll(beginBuying(marketMorning(config(4, 11), 3, 'apple')), { 0: 3 });
  it('from the bid to the due day one line says who holds it, at what price, due when, and the stake held', () => {
    const o = held.standing!;
    expect(heldWords(held, 0, false)).toBe(`You hold ${orderName(o)}'s order: ${o.qty} apple dice at $3 a die, due on Day 5. The $${o.stake} stake is held until then.`);
    expect(heldWords(held, 1, false)).toMatch(/^P0 holds /);
    expect(heldWords(held, 0, true)).toMatch(/^P0 holds /);
    expect(heldWords(marketMorning(config(4, 11), 3, 'apple'), 0, false)).toBeNull();
    const html = toStaticHtml(h(HeldStrip, { s: publicView(held, 2), viewer: 2, shared: false }));
    expect(html).toContain('data-a="order-held"');
    expect(html).toContain('P0 holds');
    expect(html).toContain('$3 a die');
  });
  it('on the due day the morning says whose delivery it is and where the card stands', () => {
    const d5 = until(held, (x) => x.day === 5 && x.phase === 'morning');
    const o = d5.standing!;
    expect(marketDayNotes(d5, 0, false)).toEqual([{ key: 'due', tag: 'Order due', text: `You deliver ${o.qty} apple dice to ${orderName(o)} today at $3 a die: its card is at the end of the row.` }]);
    expect(marketDayNotes(d5, 1, false)[0].text).toMatch(/^P0 delivers /);
  });
  it('the order\'s zone: only the holder gets a tray to tap; the others see whose it is; the Price step sets no price', () => {
    const s = dueDay(4, 11, { apple: [0, 0, 0, 0, 0, 4] });
    // (a person sits at stall 0: a computer's stall gets no buttons)
    s.players[0].kind = 'human';
    const card = diceOrderCard(s)!;
    const o = card.order!;
    const base = { s, shared: false, holder: 0, price: o.price, qty: 4, placed: [] };
    const mine = toStaticHtml(h(OrderZone, { ...base, viewer: 0, step: 'offer', lit: true, onPlace: () => undefined }));
    expect(mine).toContain('<button');
    expect(mine).toContain('Your order');
    expect(mine).toContain('Only you');
    const rival = toStaticHtml(h(OrderZone, { ...base, viewer: 1, step: 'offer', lit: true, onPlace: () => undefined }));
    expect(rival).not.toContain('<button');
    expect(rival).toContain('Holder only');
    // (the words under the order's card are one short line each: the full sentence is the tray's spoken label)
    const priced = toStaticHtml(h(OrderZone, { ...base, viewer: 0, step: 'price' }));
    expect(priced).toContain('Fixed price');
    expect(priced).toContain(`It pays $${o.price} a die, with no price to set.`);
    // the holder's rivals have no legal move onto the order
    const after = placeDie(s, 0, card.id, 'apple', 5);
    expect(text(h(OrderZone, { ...base, s: after, viewer: 0, step: 'offer', placed: [{ fruit: 'apple', pos: 5 }] }))).toContain('1 of 4');
  });
  it('the rush settles the order after the customers: paid, the stake back and the stars; the day\'s totals count them', () => {
    const full = settle(dueDay(4, 11, { apple: [0, 0, 0, 0, 0, 4] }), 4);
    const r = full.results!.order!;
    expect(r.short).toBe(0);
    expect(orderSettleWords(full, r, 0, false)).toBe(`You delivered all 4: $12, the $${r.stake} stake back and ${r.vpAwarded} stars.`);
    expect(orderSettleWords(full, r, 1, false)).toMatch(/^P0 delivered all 4/);
    expect(rushTotals(full).find((t) => t.player === 0)).toMatchObject({ cash: 12, vp: r.vpAwarded, cards: 1 });
    const n = full.results!.rush!.length;
    expect(sellLine(full, 0, false, false, n).text).toBe(`Customer ${n} of ${n}`);
    expect(sellLine(full, 0, false, false, n + 1).text).toBe('The standing order');
    expect(sellLine(full, 0, false, false, null).text).toBe(`All ${n === 1 ? '1 customer' : `${n} customers`} settled`);
    const zone = text(h(OrderZone, { s: full, viewer: 0, shared: false, holder: 0, price: 3, qty: 4, placed: [], step: 'rush', result: r, stage: 'done' }));
    for (const part of ['+$12', '4 of 4', `+$${r.stake} stake back`, `+${r.vpAwarded} Stars`]) expect(zone).toContain(part);
    // while the customers are settled the dice still lie on the order
    expect(text(h(OrderZone, { s: full, viewer: 0, shared: false, holder: 0, price: 3, qty: 4, placed: [], step: 'rush', result: r, stage: 'wait' }))).toContain('Settled last');
    const line = toStaticHtml(h(OrderLine, { s: full, viewer: 0, shared: false }));
    expect(line).toContain('data-a="order-line"');
    expect(line).toContain('full');

    const part = settle(dueDay(4, 11, { apple: [0, 0, 0, 0, 0, 4] }), 2);
    const rp = part.results!.order!;
    expect(orderSettleWords(part, rp, 0, false)).toBe(`You delivered 2 of 4: $6. No stars, and the $${rp.stake} stake is lost.`);
    expect(rushTotals(part).find((t) => t.player === 0)).toMatchObject({ cash: 6, vp: 0, cards: 0 });
    expect(text(h(OrderZone, { s: part, viewer: 1, shared: false, holder: 0, price: 3, qty: 4, placed: [], step: 'rush', result: rp, stage: 'done' }))).toContain('stake lost');

    const none = settle(dueDay(4, 11, { apple: [0, 0, 0, 0, 0, 4] }), 0);
    expect(orderSettleWords(none, none.results!.order!, 0, false)).toBe(`You delivered none of the 4. The $${none.results!.order!.stake} stake is lost.`);
    expect(toStaticHtml(h(OrderLine, { s: none, viewer: 0, shared: false }))).toContain('lost');
    // a day with no order has no line
    expect(toStaticHtml(h(OrderLine, { s: until(newGame(config(4, 11)), (x) => x.day === 1 && x.phase === 'reveal'), viewer: 0, shared: false }))).toBe('');
  });
  it('the board keeps room for the order\'s line under the standings on its due day', () => {
    for (const n of [2, 4, 6]) expect(sellBelow(n, true)).toBeGreaterThanOrEqual(sellBelow(n));
    expect(sellSize(400, 6, 4, true).zone).toBeLessThanOrEqual(sellSize(400, 6, 4).zone);
  });
});

describe('PLAN-149 screens: the end of the game', () => {
  it('a stall\'s score names its stars from customers, from orders and from cash, and the dollars left over', () => {
    let s = finishReveal(settle(dueDay(4, 11, { apple: [0, 0, 0, 0, 0, 4] }), 4));
    s = until(s, (x) => x.phase === 'over');
    expect(ordersCounted(s)).toBe(true);
    expect(orderStars(s, 0)).toBeGreaterThanOrEqual(DICE_RULES.orderVp.apple);
    const cash = s.players[0].cash;
    expect(starsOf(s, 0)).toBe(vpOf(s, 0) + cashStars(s, 0));
    expect(diceCount(s, 0)).toBe(`${starsOf(s, 0)} ${starsOf(s, 0) === 1 ? 'star' : 'stars'}: ${vpOf(s, 0) - orderStars(s, 0)} from customers, ${orderStars(s, 0)} from orders, ${cashStars(s, 0)} from $${cash} ($${cash % DICE_RULES.cashPerStar} left over)`);
    // a game without Market Days does not speak of orders
    const plain = until(newGame(config(3, 5, { marketDays: false })), (x) => x.phase === 'over');
    expect(ordersCounted(plain)).toBe(false);
    expect(diceCount(plain, 0)).not.toContain('orders');
  });
});

describe('PLAN-149 screens: How to play and the first-game tips', () => {
  it('How to play tells the goal with cash counted, starting cash by place, clockwise order, events, Market Days and standing orders', () => {
    const page = text(h(DiceHowTo, {}));
    for (const part of [
      'The most cash wins.', 'Level cash: the win is shared.', 'Starting cash goes by Day 1\'s buying order',
      'Each morning the first buyer moves one seat clockwise', 'Market Days and standing orders', 'Day 3 and Day 5 are Market Days', 'due on Day 5 and Day 7',
      'The lowest bid wins', 'the stake comes back', 'the stake is lost', 'one event card for the day', FRUIT.mango.name === 'Mango' ? 'A mango order comes only on Day 3' : '' // PLAN-183,
    ]) expect(page).toContain(part);
    expect(page).toContain(diceOrderBidWords());
    expect(page).toContain(diceOrderDeliverWords());
  });
  it('the Day 2 tip tells of Market Days only in a game that has them; the evening tip names a Market Day only then', () => {
    const base = DICE_TIPS.find((t) => t.id === 'dice-day2')!.text;
    expect(diceDay2Tip(false)).toBe(base);
    expect(diceDay2Tip(true)).toContain('Day 3 and Day 5 are Market Days: bid in secret for a standing order');
    expect(diceDay2Tip(true)).toMatch(/the win is shared\.$/);
    const ctx = { myBuyTurn: false, boughtToday: 0, pricing: false, picker: false, evening: false };
    const d2 = until(newGame(config(4, 11)), (x) => x.day === 2 && x.phase === 'morning');
    expect(tipFor(d2, ctx)?.text).toBe(diceDay2Tip(true));
    const off = until(newGame(config(4, 11, { marketDays: false })), (x) => x.day === 2 && x.phase === 'morning');
    expect(tipFor(off, ctx)?.text).toBe(base);
    expect(DICE_TIPS.find((t) => t.id === 'dice-morning')!.text).toContain('Stalls that buy later today start with a little more cash.');
    // the evening of Day 3, for the stall choosing its upgrade, with the cash for it and no favour card to play
    const evening = (c: GameConfig) => {
      const e = structuredClone(until(newGame(c), (x) => x.day === 3 && x.phase === 'evening' && (x.players[activePlayer(x)].upgradeOffer?.length ?? 0) > 0));
      const p = activePlayer(e);
      e.players[p].favours = []; e.players[p].cash = 99;
      return { e, p };
    };
    const on = evening(config(4, 11));
    expect(eveningTip(on.e, on.p)).toMatch(/^After a Market Day you can build 1 upgrade now\./);
    const without = evening(config(4, 11, { marketDays: false }));
    expect(eveningTip(without.e, without.p)).toMatch(/^You can build 1 upgrade now\./);
  });
});
