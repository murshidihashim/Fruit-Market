// PLAN-161: How to play for the Dice Market. Every example on the Learn pages is played through the engine here and must
// come out as the pages say: the customers' wants, prices, marks and stars; the price book's limit; who sells in the
// rush and in what order; who keeps the card; what a night does to a rack. The pages read no game in progress, and the
// Quick ref and full rules take their numbers from the mode's settings.
import { h } from 'preact';
import { describe, expect, it } from 'vitest';
import { FRUIT, prefOf } from '../src/engine/data';
import { DICE_RULES, cardPrice, finishReveal, fruitPriceMax, submitPrices, type GameState } from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { DiceGuide, KEEP_ORDER, RUSH_ORDER } from '../src/ui/DiceGuide';
import {
  BUY_DICE, CARD_CUSTOMER, LEARN_PAGES, RACK_START, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, START_CASH, YOUR_PRICE, afterNight,
  ORDER_EXAMPLE, learnAtPrice, learnCustomer, learnTable, rackAfter, rushPicks, rushResult, saleSteps, stallsAt,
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

/** The story's rush played through the engine with your price set to `price`. */
function engineRush(price: number) {
  let s: GameState = learnAtPrice(stallsAt(price));
  for (const st of stallsAt(price)) s = submitPrices(s, st.seat, { [RUSH_FRUIT]: st.price });
  expect(s.phase).toBe('reveal');
  return { s, card: s.results!.rush!.find((c) => c.customerId === 101)! };
}

describe('the story, played through the engine', () => {
  const at = learnAtPrice();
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
  it('offering: every die is placed; the price book runs $1 to $7 (what Zara Zapp pays)', () => {
    expect(at.phase).toBe('bid');
    expect(at.placements?.length).toBe(RUSH_STALLS.reduce((a, st) => a + st.dice.length, 0));
    expect(fruitPriceMax(at, 0, RUSH_FRUIT)).toBe(7);
  });
  it('at $5: Kiki\'s 2 ($4), then two of your 4s ($5 each); your third 4 and Raj\'s go back; you keep the card', () => {
    const { s, card } = engineRush(YOUR_PRICE);
    expect(card.sales!.map((x) => [x.player, x.dice.map((d) => d.pos + 1), x.paid])).toEqual([[0, [4, 4], 10], [2, [2], 4]]);
    expect(card.winner).toBe(0);
    expect(card.complete).toBe(true);
    const picks = rushPicks(RUSH_STALLS, 3, 7);
    expect(rushResult(picks, 3)).toEqual({ paid: { 0: 10, 2: 4 }, sold: { 0: 2, 2: 1 }, keeper: 0, reason: 'quantity' });
    // the night page: yesterday's blueberry and your unsold 4; the engine's rack after the rush agrees
    expect(rackAfter(picks)).toEqual({ watermelon: [4] });
    // the closing page: $10 - $9 + $10 = $11 and her 2 stars
    expect(START_CASH - 9 + 10).toBe(11);
    const after = finishReveal(s);
    expect(after.players[0].stock[RUSH_FRUIT].reduce((a, n) => a + n, 0)).toBe(1);
  });
  it('at every price the page allows, the page\'s rush matches the engine\'s: who sells, what each is paid, who keeps the card', () => {
    for (let price = DICE_RULES.minAsk; price <= 7; price++) {
      const { card } = engineRush(price);
      const res = rushResult(rushPicks(stallsAt(price), 3, 7), 3);
      const paid = Object.fromEntries(card.sales!.map((x) => [x.player, x.paid]));
      const sold = Object.fromEntries(card.sales!.map((x) => [x.player, x.dice.length]));
      expect(res.paid, `$${price}`).toEqual(paid);
      expect(res.sold, `$${price}`).toEqual(sold);
      expect(res.keeper, `$${price}`).toBe(card.winner);
      expect(res.reason, `$${price}: why the card went where it did`).toBe(card.reason);
    }
  });
  it('the order the pages name is the engine\'s: lowest price, highest number, Haggler, earlier buyer', () => {
    expect(DICE_RULES.pooledOrder).toBe('price');
    expect(RUSH_ORDER).toEqual(['lowest price', 'highest number', 'Haggler', 'earlier buyer']);
    expect(KEEP_ORDER).toEqual(['most dice sold', 'higher numbers', 'lower total paid', 'later buyer']);
  });
});

describe('the other pages', () => {
  it('the Rush page\'s worked example in steps: the story\'s outcome, and one that follows the engine at another price', () => {
    const s = saleSteps(RUSH_STALLS, rushPicks(RUSH_STALLS, 3, 7), 3, 'Zara');
    expect(s.steps).toEqual(['Zara buys one watermelon from Kiki for $4.', 'Zara buys two watermelons from you for $10.', 'Her order is complete, so Raj sells nothing.']);
    expect(s.card).toBe("You sold the most dice, so you keep Zara's card.");
    // at $7 each stall sells one; Raj's 4 is as fresh as yours and cheaper, so the engine gives Raj the card
    const at7 = saleSteps(stallsAt(7), rushPicks(stallsAt(7), 3, 7), 3, 'Zara');
    expect(at7.card).toBe("Raj keeps Zara's card: the stalls sold her the same number of dice, and Raj was paid less.");
    expect(engineRush(7).card.winner).toBe(1);
  });
  it('Market Days: the order example uses the mode\'s own numbers; Premium Display adds $1 to your $10 through the engine', () => {
    expect(ORDER_EXAMPLE).toMatchObject({ fruit: 'watermelon', qty: 3, ceiling: 10, stake: 3, vp: 2, win: 8, paid: 24 });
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
  it('six pages; the day\'s core steps in the game\'s words', () => {
    expect(LEARN_PAGES).toHaveLength(6);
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
  it('the Quick ref follows Learn: objective, daily flow, customers & fruits, Market Days, who goes first; the mode\'s numbers', () => {
    let from = 0;
    for (const part of ['Objective', 'Daily flow', 'Customers &amp; fruits', 'Market Days', 'Who goes first']) { const i = ref.indexOf(part, from); expect(i, part).toBeGreaterThan(-1); from = i; }
    from = 0;
    for (const step of ['Buy', 'Offer', 'Price', 'Rush', 'Night']) { const i = ref.indexOf(`>${step}</b>`, from); expect(i, step).toBeGreaterThan(-1); from = i; }
    expect(ref).toContain(`Up to <b>${DICE_RULES.buy}</b> dice`);
    expect(ref).toContain(`rack holds <b>${DICE_RULES.rack}</b>`);
    expect(ref).toContain(`every $${DICE_RULES.cashPerStar} left`);
    expect(ref).toContain('<em class="top">last buyer</em>');
    expect(ref).toContain('Evenings of Days 3 &amp; 6');
    expect(ref).toContain('Deliver all on Day 5 &amp; 7');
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
