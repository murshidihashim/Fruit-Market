// PLAN-161 (the Learn pages' first build) and PLAN-183 (brought up to date for rules 21 and release 1.62): How to play for
// the Dice Market. Every example on the Learn pages is played through the engine here and must come out as the pages
// say: the customers' wants and prices; the price book's limit; who sells in the rush and in what order; who keeps the
// card; what a night does to a rack; the standing order. The pages read no game in progress. No page or tip speaks of
// stars or blueberries.
import { h } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import { prefOf } from '../src/engine/data';
import { DICE_RULES, activePlayer, buy, buyCost, cardPrice, finishReveal, fruitPriceMax, legalCustomers, rowCustomers, submitPrices, type GameState } from '../src/engine/game';
import { todaysLorry } from '../src/ui/boardModel';
import { toStaticHtml } from '../src/ui/cards';
import { DiceGuide } from '../src/ui/DiceGuide';
import {
  BUY_DICE, CARD_CUSTOMER, KEEP_ORDER, LEARN_PAGES, ORDER_BIDS, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, RUSH_ORDER, START_CASH, TAN_STALLS,
  WALK_CUSTOMER, YOUR_PRICE, afterNight, learnAtPrice, learnCustomer, learnMarketDay, learnTable, orderPay, playUntil, rackAfter, rushPicks, rushResult,
  saleSteps, stallsAt,
} from '../src/ui/diceLearn';
import { diceMarketDays, diceOrderDeliverWords } from '../src/ui/diceWords';
import { DICE_TIPS, replayDiceTips } from '../src/ui/tutorial';
import { readFileSync } from 'node:fs';

// The Quick ref sheet is drawn as plain HTML (cards.ts toStaticHtml), as in dice-home: a hook keeps its first value.
vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

describe('the Learn pages\' customers are the deck\'s, at the mode\'s prices', () => {
  const s = learnTable();
  it('Sleepy Zul: 2 grapes at $5 and 2 watermelons at $7, Everyday (2+)', () => {
    const c = learnCustomer(s.config, 1, CARD_CUSTOMER);
    expect(c.wants.map((w) => [w.fruit, w.qty, cardPrice(s, c, w.fruit)])).toEqual([['grape', 2, 5], ['watermelon', 2, 7]]);
    expect(prefOf(CARD_CUSTOMER)).toBe('everyday');
  });
  it('Zara Zapp: 3 watermelons at $7, Everyday; the goal page says she pays up to $21, and the game has no stars', () => {
    const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
    expect(c.wants.map((w) => [w.fruit, w.qty, cardPrice(s, c, w.fruit)])).toEqual([['watermelon', 3, 7]]);
    expect(c.wants.reduce((t, w) => t + w.qty * cardPrice(s, c, w.fruit), 0)).toBe(21);
    expect(DICE_RULES.stars).toBe(false);
  });
  it('the table is a Day 1 Dice Market with no event, and the market\'s prices are the mode\'s', () => {
    expect(s.config.dice).toBe(true);
    expect(s.day).toBe(1);
    expect(s.event).toBeNull();
    expect(s.phase).toBe('buy');
  });
});

/** The example's rush played through the engine with your watermelon price set to `price` (Raj $6, Kiki $4). */
function engineRush(price: number) {
  let s: GameState = learnAtPrice(price);
  for (const st of stallsAt(price)) s = submitPrices(s, st.seat, { [RUSH_FRUIT]: st.price });
  expect(s.phase).toBe('reveal');
  const card = (id: number) => s.results!.rush!.find((c) => c.customerId === id)!;
  return { s, zara: card(101), tan: card(102) };
}
const fromEngine = (c: { sales?: { player: number; paid: number; dice: unknown[] }[] }) => ({
  paid: Object.fromEntries((c.sales ?? []).map((x) => [x.player, x.paid])),
  sold: Object.fromEntries((c.sales ?? []).map((x) => [x.player, x.dice.length])),
});

describe('the example, played through the engine', () => {
  const at = learnAtPrice();
  it('the table: Day 1, the Watermelon Lorry\'s market, Zara Zapp the regular and Grandpa Tan a walk-in', () => {
    const s = learnTable();
    const lorry = todaysLorry(s)!;
    expect(lorry.name).toBe('Watermelon Lorry');
    // the lorry card says what arrives; the market holds one more of every fruit but mango
    expect(s.market.watermelon).toEqual([0, 0, 7]);
    for (const f of ['grape', 'watermelon', 'apple'] as const) expect(s.market[f].reduce((a, n) => a + n, 0)).toBe(lorry.table[3][f] + 1);
    expect(s.market.mango.reduce((a, n) => a + n, 0)).toBe(lorry.table[3].mango);
    expect(s.forecast?.name).toBe(RUSH_CUSTOMER);
    expect(s.queue.map((c) => [c.name, c.walkIn])).toEqual([[WALK_CUSTOMER, true]]);
    expect(learnCustomer(s.config, 2, WALK_CUSTOMER).wants.map((w) => [w.fruit, w.qty, w.max])).toEqual([['apple', 2, 6], ['watermelon', 1, 6]]);
  });
  it('the reveal: the next morning\'s customers are the ones the Tomorrow strip showed', () => {
    const s = learnTable();
    const next = playUntil(s, 2);
    expect(next.day).toBe(2);
    expect(next.phase).toBe('buy');
    expect(next.forecast?.id).toBe(s.nextForecast?.id);
    expect(next.queue.map((c) => c.id)).toEqual((s.nextQueue ?? []).map((c) => c.id));
  });
  it('buying: you buy first on Day 1 with $10; three watermelons showing 3 at $2 each, through the engine, leave $4', () => {
    let s = learnTable();
    expect(s.order[0]).toBe(0);
    expect(s.players[0].cash).toBe(START_CASH);
    expect(START_CASH).toBe(10);
    expect(BUY_DICE).toEqual([3, 3, 3]);
    expect(buyCost(s, 0, RUSH_FRUIT, BUY_DICE[0] - 1)).toBe(2);
    for (const n of BUY_DICE) s = buy(s, 0, RUSH_FRUIT, n - 1);
    expect(s.players[0].cash).toBe(4);
    expect(s.players[0].stock[RUSH_FRUIT][BUY_DICE[0] - 1]).toBe(BUY_DICE.length);
    expect(BUY_DICE.length).toBeLessThanOrEqual(DICE_RULES.buy);
    expect(Object.keys(RACK_START)).toEqual([]); // a first day: the rack starts empty
  });
  it('offering: Kiki and Raj go first; on your turn both cards take a watermelon; the price book runs to $7 (Zara pays $7, Grandpa Tan $6)', () => {
    const o = learnAtPrice(YOUR_PRICE, 'offer');
    expect(o.phase).toBe('stall');
    expect(activePlayer(o)).toBe(0);
    expect(rowCustomers(o).map((c) => c.name)).toEqual(expect.arrayContaining([RUSH_CUSTOMER, WALK_CUSTOMER]));
    expect((o.placements ?? []).map((x) => [x.player, x.customer])).toEqual([[2, 101], [2, 102], [1, 101]]);
    expect(legalCustomers(o, 0, RUSH_FRUIT, BUY_DICE[0] - 1).sort()).toEqual([101, 102]);
    expect(at.phase).toBe('bid');
    expect(at.placements?.length).toBe(6);
    expect(fruitPriceMax(at, 0, RUSH_FRUIT)).toBe(7);
  });
  it('at $5: Zara buys Kiki\'s 3 then your two; Raj sells nothing; Grandpa Tan buys Kiki\'s; you keep Zara\'s card', () => {
    const { s, zara, tan } = engineRush(YOUR_PRICE);
    expect(zara.sales!.map((x) => [x.player, x.paid])).toEqual(expect.arrayContaining([[0, 10], [2, 4]]));
    expect(zara.winner).toBe(0);
    expect(zara.complete).toBe(true);
    expect(tan.complete).toBe(false);
    expect(fromEngine(tan)).toEqual({ paid: { 2: 4 }, sold: { 2: 1 } });
    expect(rushResult(rushPicks(RUSH_STALLS, 3, 7), 3)).toEqual({ paid: { 0: 10, 2: 4 }, sold: { 0: 2, 2: 1 }, keeper: 0, reason: 'quantity' });
    // the night: your die that Grandpa Tan did not buy goes back to your rack, and becomes a 2
    expect(rackAfter(YOUR_PRICE)).toEqual({ watermelon: [3] });
    const after = finishReveal(s);
    expect(after.players[0].stock[RUSH_FRUIT].reduce((a, n) => a + n, 0)).toBe(1);
    expect(afterNight(rackAfter(YOUR_PRICE)).kept).toEqual({ watermelon: [2] });
  });
  it('at every price the page allows, both customers\' rush on the page matches the engine\'s', () => {
    for (let price = DICE_RULES.minAsk; price <= 7; price++) {
      const { zara, tan } = engineRush(price);
      const z = rushResult(rushPicks(stallsAt(price), 3, 7), 3);
      const t = rushResult(rushPicks(stallsAt(price, TAN_STALLS), 1, 6), 1);
      expect({ paid: z.paid, sold: z.sold }, `Zara at $${price}`).toEqual(fromEngine(zara));
      expect(z.keeper, `$${price}`).toBe(zara.winner);
      expect(z.reason, `$${price}`).toBe(zara.reason);
      expect({ paid: t.paid, sold: t.sold }, `Grandpa Tan at $${price}`).toEqual(fromEngine(tan));
    }
  });
  it('the order the pages name is the engine\'s: lowest price, the Haggler (PLAN-179), highest number, earlier buyer', () => {
    expect(DICE_RULES.pooledOrder).toBe('price');
    expect(DICE_RULES.hagglerFirst).toBe(true);
    expect(RUSH_ORDER).toEqual(['lowest price', 'Haggler', 'highest number', 'earlier buyer']);
    expect(KEEP_ORDER).toEqual(['most dice sold', 'higher numbers', 'lower total paid', 'later buyer']);
  });
});

describe('the other pages', () => {
  it('the worked example in words', () => {
    const s = saleSteps(RUSH_STALLS, rushPicks(RUSH_STALLS, 3, 7), 3, 'Zara');
    expect(s.steps).toEqual(['Zara buys one watermelon from Kiki for $4.', 'Zara buys two watermelons from you for $10.', 'Her order is complete, so Raj sells nothing.']);
    expect(s.card).toBe("You sold the most dice, so you keep Zara's card.");
  });
  it('Market Days: a real Day 3 standing order, bid for through the engine; paid in cash and a favour card', () => {
    const { open, won } = learnMarketDay();
    expect(open.day).toBe(3);
    expect(open.phase).toBe('order');
    expect(open.standing).toMatchObject({ fruit: 'apple', qty: 3, ceiling: 11, stake: 3, due: 5, holder: null });
    expect(won.standing).toMatchObject({ holder: 0, price: ORDER_BIDS[0], staked: 3 });
    expect(won.players[0].cash).toBe(open.players[0].cash - 3);
    expect(orderPay(won.standing!)).toMatchObject({ all: 21, short: 14, stake: 3 });
    expect(diceMarketDays()).toEqual([{ day: 3, due: 5 }, { day: 6, due: 7 }]);
    expect(diceOrderDeliverWords()).toContain('the stake comes back, and you win a favour card');
    expect(DICE_RULES.orderFavours).toBe(1);
  });
  it('the night: a 1 spoils, a 3 becomes 2', () => {
    expect(afterNight({ grape: [1], watermelon: [3] })).toEqual({ kept: { watermelon: [2] }, spoiled: 1 });
  });
  it('eight pages, in the order of a day, ending with the evening', () => {
    expect(LEARN_PAGES).toEqual(['Objective', 'Customers', 'Fruits', 'Buy', 'Offer', 'Rush', 'Market Days', 'Evenings']);
    expect(DICE_RULES.dailyUpgrades).toBe(true);
    expect(DICE_RULES.colours).toBe(true);
  });
  it('Practice turns the Dice Market tips back on and leaves the standard game\'s as they were', () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(), key: () => null, length: 0,
    } as Storage;
    store.set('fm.tutorial', JSON.stringify(['buy', 'day2', 'off', ...DICE_TIPS.map((t) => t.id)]));
    replayDiceTips();
    const seen = JSON.parse(store.get('fm.tutorial')!) as string[];
    expect(seen.some((id) => id.startsWith('dice-'))).toBe(false);
    expect(seen).not.toContain('off');
    expect(seen).toContain('day2');
    expect(seen).toContain('buy');
  });
});

describe('no stars, no blueberries (PLAN-183)', () => {
  const ref = toStaticHtml(h(DiceGuide, { more: false }));
  it('the Learn pages, their data and the Quick ref say neither', () => {
    for (const f of ['src/ui/DiceLearn.tsx', 'src/ui/diceLearn.ts']) {
      const text = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n');
      expect(text, f).not.toMatch(/blueberr/i);
      expect(text, f).not.toMatch(/\bstars?\b|VpStar/);
    }
    expect(ref).not.toMatch(/\bstars?\b|blueberr/i);
    expect(ref).not.toContain('guide-more');
  });
  it('the first-game tips: the buying tip promises a favour card, not stars', () => {
    const buyTip = DICE_TIPS.find((t) => t.id === 'dice-buy')!.text;
    expect(buyTip).toContain('fill a whole card and you get a favour card');
    for (const t of DICE_TIPS) expect(t.text, t.id).not.toMatch(/\bstars?\b/);
  });
});
