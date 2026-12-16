// PLAN-161: How to play for the Dice Market. Every example on the Learn pages is played through the engine here and must
// come out as the pages say: the customers' wants, prices, marks and stars; the price book's limit; who sells in the
// rush and in what order; who keeps the card; what a night does to a rack. The pages read no game in progress, and the
// Quick ref and full rules take their numbers from the mode's settings.
import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { FRUIT, prefOf } from '../src/engine/data';
import { DICE_RULES, activePlayer, cardPrice, finishReveal, fruitPriceMax, legalCustomers, rowCustomers, submitPrices, type GameState } from '../src/engine/game';
import { todaysLorry } from '../src/ui/boardModel';
import { toStaticHtml } from '../src/ui/cards';
import { DiceGuide, KEEP_ORDER, RUSH_ORDER } from '../src/ui/DiceGuide';
import {
  BUY_DICE, CARD_CUSTOMER, LEARN_PAGES, ORDER_BIDS, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, START_CASH, TAN_STALLS, WALK_CUSTOMER, YOUR_PRICE,
  afterNight, learnAtPrice, learnCustomer, learnMarketDay, learnTable, orderPay, playUntil, rackAfter, rushPicks, rushResult, saleSteps, stallsAt,
} from '../src/ui/diceLearn';
import { buy, buyCost, upgradeCost } from '../src/engine/game';
import { FAVOUR_HAND_LIMIT } from '../src/engine/data';
import { diceMarketDays, diceOrderDeliverWords } from '../src/ui/diceWords';
import { DiceHowTo } from '../src/ui/howtoDice';
import { DICE_TIPS, replayDiceTips } from '../src/ui/tutorial';

describe('the Learn pages\' customers are the deck\'s, at the mode\'s prices', () => {
  const s = learnTable();
  it('Sleepy Zul: 2 blueberries at $5 and 2 watermelons at $7, Everyday (2+), 2 stars', () => {
    const c = learnCustomer(s.config, 1, CARD_CUSTOMER);
    expect(c.wants.map((w) => [w.fruit, w.qty, cardPrice(s, c, w.fruit)])).toEqual([['blueberry', 2, 5], ['watermelon', 2, 7]]);
    expect(prefOf(CARD_CUSTOMER)).toBe('everyday');
    expect(c.vp).toBe(2);
  });
  it('Zara Zapp: 3 watermelons at $7, Everyday, 2 stars', () => {
    const c = learnCustomer(s.config, 1, RUSH_CUSTOMER);
    expect(c.wants.map((w) => [w.fruit, w.qty, cardPrice(s, c, w.fruit)])).toEqual([['watermelon', 3, 7]]);
    expect(c.vp).toBe(2);
  });
  it('the goal page: Zara Zapp 2 and Ravi Rocket 3 stars, $23 is 2 more: 7', () => {
    expect((learnCustomer(s.config, 1, RUSH_CUSTOMER).vp ?? 0) + (learnCustomer(s.config, 2, 'Ravi').vp ?? 0) + Math.floor(23 / DICE_RULES.cashPerStar)).toBe(7);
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
    for (const f of ['blueberry', 'watermelon', 'apple'] as const) expect(s.market[f].reduce((a, n) => a + n, 0)).toBe(lorry.table[3][f] + 1);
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
  it('buying: you buy first on Day 1 with $10; three watermelons showing 4 at $3 each, through the engine, leave $1', () => {
    let s = learnTable();
    expect(s.order[0]).toBe(0);
    expect(s.players[0].cash).toBe(START_CASH);
    expect(START_CASH).toBe(10);
    expect(buyCost(s, 0, RUSH_FRUIT, BUY_DICE[0] - 1)).toBe(3);
    for (const n of BUY_DICE) s = buy(s, 0, RUSH_FRUIT, n - 1);
    expect(s.players[0].cash).toBe(1);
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
    expect(legalCustomers(o, 0, RUSH_FRUIT, 3).sort()).toEqual([101, 102]);
    expect(at.phase).toBe('bid');
    expect(at.placements?.length).toBe(6);
    expect(fruitPriceMax(at, 0, RUSH_FRUIT)).toBe(7);
  });
  it('at $5: Zara buys Kiki\'s 4 then your two; Raj sells nothing; Grandpa Tan buys Kiki\'s; you keep Zara\'s card', () => {
    const { s, zara, tan } = engineRush(YOUR_PRICE);
    expect(zara.sales!.map((x) => [x.player, x.paid])).toEqual(expect.arrayContaining([[0, 10], [2, 4]]));
    expect(zara.winner).toBe(0);
    expect(zara.complete).toBe(true);
    expect(tan.complete).toBe(false);
    expect(fromEngine(tan)).toEqual({ paid: { 2: 4 }, sold: { 2: 1 } });
    expect(rushResult(rushPicks(RUSH_STALLS, 3, 7), 3)).toEqual({ paid: { 0: 10, 2: 4 }, sold: { 0: 2, 2: 1 }, keeper: 0, reason: 'quantity' });
    // the night: your die that Grandpa Tan did not buy goes back to your rack, and becomes a 3
    expect(rackAfter(YOUR_PRICE)).toEqual({ watermelon: [4] });
    const after = finishReveal(s);
    expect(after.players[0].stock[RUSH_FRUIT].reduce((a, n) => a + n, 0)).toBe(1);
    expect(afterNight(rackAfter(YOUR_PRICE)).kept).toEqual({ watermelon: [3] });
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
  it('the order the pages name is the engine\'s: lowest price, highest number, Haggler, earlier buyer', () => {
    expect(DICE_RULES.pooledOrder).toBe('price');
    expect(RUSH_ORDER).toEqual(['lowest price', 'highest number', 'Haggler', 'earlier buyer']);
    expect(KEEP_ORDER).toEqual(['most dice sold', 'higher numbers', 'lower total paid', 'later buyer']);
  });
});

describe('the other pages', () => {
  it('the worked example in words', () => {
    const s = saleSteps(RUSH_STALLS, rushPicks(RUSH_STALLS, 3, 7), 3, 'Zara');
    expect(s.steps).toEqual(['Zara buys one watermelon from Kiki for $4.', 'Zara buys two watermelons from you for $10.', 'Her order is complete, so Raj sells nothing.']);
    expect(s.card).toBe("You sold the most dice, so you keep Zara's card.");
  });
  it('Market Days: a real Day 3 standing order, bid for through the engine; Premium Display adds $1 to your $10', () => {
    const { open, won } = learnMarketDay();
    expect(open.day).toBe(3);
    expect(open.phase).toBe('order');
    expect(open.standing).toMatchObject({ fruit: 'blueberry', qty: 3, ceiling: 9, stake: 2, due: 5, vp: 2, holder: null });
    expect(won.standing).toMatchObject({ holder: 0, price: ORDER_BIDS[0], staked: 2 });
    expect(won.players[0].cash).toBe(open.players[0].cash - 2);
    expect(orderPay(won.standing!)).toEqual({ all: 21, short: 14, stake: 2, vp: 2 });
    expect(diceMarketDays()).toEqual([{ day: 3, due: 5 }, { day: 6, due: 7 }]);
    expect(diceOrderDeliverWords()).toContain('the stake comes back');
    expect(upgradeCost(learnTable().config, 'premium')).toBe(5);
    let s: GameState = learnAtPrice();
    s.players[0].upgrades = ['premium'];
    for (const st of RUSH_STALLS) s = submitPrices(s, st.seat, { [RUSH_FRUIT]: st.price });
    const mine = s.results!.rush!.find((c) => c.customerId === 101)!.sales!.find((x) => x.player === 0)!;
    expect(mine.paid + mine.premium).toBe(11);
    expect(FAVOUR_HAND_LIMIT).toBe(3);
  });
  it('the night: a 1 spoils, a 4 becomes 3', () => {
    expect(afterNight({ blueberry: [1], watermelon: [4] })).toEqual({ kept: { watermelon: [3] }, spoiled: 1 });
  });
  it('seven pages, in the order of a day', () => {
    expect(LEARN_PAGES).toEqual(['Objective', 'Customers', 'Fruits', 'Buy', 'Offer', 'Rush', 'Market Days']);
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

describe('Quick ref and full rules', () => {
  const ref = toStaticHtml(h(DiceGuide, {}));
  it('the Quick ref follows Learn: scoring, every morning, the day, customers, Market Days, turn order; the mode\'s numbers', () => {
    let from = 0;
    for (const part of ['Objective &amp; scoring', 'Every morning', 'Buy · Offer · Rush', 'Customers &amp; freshness', 'Market Days', 'Turn order &amp; priorities']) { const i = ref.indexOf(part, from); expect(i, part).toBeGreaterThan(-1); from = i; }
    from = 0;
    for (const step of ['Event', 'Lorry', 'Customers', 'Buy', 'Offer', 'Price', 'Rush', 'Night']) { const i = ref.indexOf(`>${step}</b>`, from); expect(i, step).toBeGreaterThan(-1); from = i; }
    expect(ref).toContain(`Up to <b>${DICE_RULES.buy}</b> dice`);
    expect(ref).toContain(`rack holds <b>${DICE_RULES.rack}</b>`);
    expect(ref).toContain(`every $${DICE_RULES.cashPerStar} left`);
    expect(ref).toContain('<em class="top">last buyer</em>');
    expect(ref).toContain('Evenings of Days 3 &amp; 6');
    expect(ref).toContain('Owe it on Day 5 &amp; 7');
    for (const what of ['Buying', 'Offering', 'Each die sold', 'Card kept']) expect(ref).toContain(`<b>${what}</b>`);
    expect(ref).toContain(`sells from ${FRUIT.mango.ripe.length}`);
    expect(ref).not.toMatch(/[\u{1F000}-\u{1FAFF}\u{2B50}\u{2605}]/u);
  });
  it('the full rules open and close by section and no longer speak of set-up switches', () => {
    const html = toStaticHtml(h(DiceHowTo, {}));
    expect(html.match(/<details class="ht-sec"/g)?.length).toBeGreaterThanOrEqual(12);
    expect(html).toContain('<details class="ht-sec" open><summary><h3 class="ht-h3">Goal</h3>');
    expect(html).not.toContain('Three switches');
    expect(html).not.toContain('With Market Days on');
  });
});
