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
  CARD_CUSTOMER, DAY_STEPS, LEARN_PAGES, NIGHT_BEFORE, RUSH_CUSTOMER, RUSH_FRUIT, RUSH_STALLS, afterNight, learnAtPrice, learnCustomer, learnTable,
  rushPicks, rushResult,
} from '../src/ui/diceLearn';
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
  it('the goal page: Sleepy Zul 2 and Ravi Rocket 3 stars, $23 is 2 more: 7', () => {
    expect((learnCustomer(s.config, 1, CARD_CUSTOMER).vp ?? 0) + (learnCustomer(s.config, 2, 'Ravi').vp ?? 0) + Math.floor(23 / DICE_RULES.cashPerStar)).toBe(7);
  });
  it('the table is a Day 1 Dice Market with no event, and the market\'s prices are the mode\'s', () => {
    expect(s.config.dice).toBe(true);
    expect(s.day).toBe(1);
    expect(s.event).toBeNull();
    expect(s.phase).toBe('buy');
  });
});

describe('the rush example, played through the engine', () => {
  const at = learnAtPrice();
  it('every stall has placed its dice; the price book stops at what the card pays ($7)', () => {
    expect(at.phase).toBe('bid');
    expect(at.placements?.length).toBe(RUSH_STALLS.reduce((a, st) => a + st.dice.length, 0));
    expect(fruitPriceMax(at, 0, RUSH_FRUIT)).toBe(7);
  });
  it('the customer buys Kiki\'s two 2s ($4), then Raj\'s 4 ($5); Kiki keeps the card, as the pages show', () => {
    let s: GameState = at;
    for (const st of RUSH_STALLS) s = submitPrices(s, st.seat, { [RUSH_FRUIT]: st.price });
    expect(s.phase).toBe('reveal');
    const card = s.results!.rush!.find((c) => c.customerId === 101)!;
    const engine = card.sales!.map((x) => [x.player, x.dice.map((d) => d.pos + 1), x.paid]);
    expect(engine).toEqual([[2, [2, 2], 8], [1, [4], 5]]);
    expect(card.winner).toBe(2);
    expect(card.complete).toBe(true);
    // the pages' own working matches the engine's
    const picks = rushPicks(RUSH_STALLS, 3, 7);
    expect(picks.filter((d) => d.pick).sort((a, b) => a.pick - b.pick).map((d) => [d.seat, d.n])).toEqual([[2, 2], [2, 2], [1, 4]]);
    const res = rushResult(picks, 3);
    expect(res).toEqual({ paid: { 1: 5, 2: 8 }, sold: { 1: 1, 2: 2 }, keeper: 2 });
    // your dice went back to your rack
    const after = finishReveal(s);
    expect(after.players[0].stock[RUSH_FRUIT].reduce((a, n) => a + n, 0)).toBeGreaterThan(0);
  });
  it('the order the pages name is the engine\'s: lowest price, highest number, Haggler, earlier buyer', () => {
    expect(DICE_RULES.pooledOrder).toBe('price');
    expect(RUSH_ORDER).toEqual(['lowest price', 'highest number', 'Haggler', 'earlier buyer']);
    expect(KEEP_ORDER).toEqual(['most dice sold', 'higher numbers', 'lower total paid', 'later buyer']);
  });
  it('a level count goes to the higher numbers, then the lower total paid, then the later buyer', () => {
    const level = (stalls: typeof RUSH_STALLS) => rushResult(rushPicks(stalls, 2, 9), 2).keeper;
    expect(level([{ seat: 0, name: 'A', dice: [2], price: 3 }, { seat: 1, name: 'B', dice: [4], price: 3 }])).toBe(1);
    expect(level([{ seat: 0, name: 'A', dice: [3], price: 3 }, { seat: 1, name: 'B', dice: [3], price: 4 }])).toBe(0);
    expect(level([{ seat: 0, name: 'A', dice: [3], price: 3 }, { seat: 1, name: 'B', dice: [3], price: 3 }])).toBe(1);
  });
});

describe('the other pages', () => {
  it('the night: 3, 2 and 1 become 2 and 1, and one spoils', () => {
    expect(afterNight(NIGHT_BEFORE)).toEqual({ kept: { blueberry: [2, 1] }, spoiled: 1 });
  });
  it('the day\'s steps, in the game\'s words and order; ten pages', () => {
    expect(DAY_STEPS.map((d) => d.step)).toEqual(['Morning', 'Buy', 'Offer', 'Price', 'Rush', 'Evening', 'Night']);
    expect(LEARN_PAGES).toHaveLength(10);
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
  it('the Quick ref has the seven steps in order and the mode\'s numbers', () => {
    let from = 0;
    for (const step of ['Morning', 'Buy', 'Offer', 'Price', 'Rush', 'Evening', 'Night']) { const i = ref.indexOf(`>${step}</b>`, from); expect(i, step).toBeGreaterThan(-1); from = i; }
    expect(ref).toContain(`Up to <b>${DICE_RULES.buy}</b> dice a turn; your rack holds <b>${DICE_RULES.rack}</b>`);
    expect(ref).toContain(`Every $${DICE_RULES.cashPerStar} left at the end`);
    expect(ref).toContain('last buyer first');
    expect(ref).toContain('Days 3 &amp; 6');
    expect(ref).toContain(`Green mangoes can be sold from ${FRUIT.mango.ripe.length}`);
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
