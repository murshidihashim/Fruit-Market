// Dice Market 2.0: what the app SAYS about a Dice Market game outside the day's board: the first-game tips, the
// How to play page, the morning's top-up line, the set-up page's perk words, and the end screen's lines (best sale,
// where you lost out, the deciding moment, the stamps box). Each must tell the mode's own rules, from the game's own
// rush results and settings, never the standard game's. The standard game's words are checked to be as they were.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { autoplay } from '../src/engine/ai';
import { RIVALS, TRAITS, lookOf, type TraitId } from '../src/engine/data';
import { DICE_BEFORE_150, DICE_BEFORE_151, DICE_RULES, beginBuying, newGame, winners, type GameConfig, type GameState } from '../src/engine/game';
import { closingLeftovers, gameRecap, overnightLines } from '../src/engine/story';
import { StallSign, toStaticHtml } from '../src/ui/cards';
import { DICE_TRAIT_TEXT } from '../src/ui/diceWords';
import { HowTo, PAGES } from '../src/ui/HowToBook';
import { DiceHowTo } from '../src/ui/howtoDice';
import { sharedPhone, stepLine } from '../src/ui/game/panels/DiceDay';
import { dawnLines, topUpLine } from '../src/ui/game/panels/MorningCard';
import { diceGameNumbers } from '../src/ui/game/panels/Results';
import { decisiveMoment } from '../src/ui/game/resultsWords';
import { bestSale, bestSaleWords } from '../src/ui/progressView';
import { DICE_TIPS, TIPS, eveningTip, markSeen, marketDayIntro, skipTutorial, tipFor } from '../src/ui/tutorial';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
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
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: RIVALS[i].avatar })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
});
const ctx = { myBuyTurn: false, boughtToday: 0, pricing: false, picker: false, evening: false };
/** Finished Dice Market games played by the computers (seat 0 too). */
// Release 1.42.0's rush (a customer buys from one stall): the words below were written for it ...
const finished = [11, 12, 13, 14, 15, 16].map((seed) => autoplay(newGame(config(4, seed, { diceRules: { ...DICE_BEFORE_150, ...DICE_BEFORE_151 } }))));
// ... and PLAN-150's pooled rush (the game's own rules).
const finishedPooled = [11, 12, 13, 14, 15, 16].map((seed) => autoplay(newGame(config(4, seed))));

describe('the first-game coach in a Dice Market', () => {
  const OLD = /crate|cheapest|Most cash after|Favoured Trade|customers pay more for it|shelf/i;
  it('has a tip of its own for every moment, and none tells a standard rule', () => {
    expect(DICE_TIPS.map((t) => t.id)).toEqual(TIPS.map((t) => `dice-${t.id}`));
    for (const t of DICE_TIPS) expect(`${t.title} ${t.text}`, t.id).not.toMatch(OLD);
    expect(DICE_TIPS.find((t) => t.id === 'dice-day2')!.text).toContain('most stars');
    // PLAN-150: a customer buys from every stall, freshest first; the top seller keeps the card
    expect(DICE_TIPS.find((t) => t.id === 'dice-reveal')!.text).toContain('the dice at the lowest price first, then the freshest'); // PLAN-152
    expect(DICE_TIPS.find((t) => t.id === 'dice-stall')!.text).toContain('Tap Done when you are finished');
    // PLAN-145: hidden racks and one price for each fruit
    expect(DICE_TIPS.find((t) => t.id === 'dice-bid')!.text).toMatch(/one price for each fruit/);
    expect(DICE_TIPS.find((t) => t.id === 'dice-bought')!.text).toMatch(/only how many dice you hold/);
    for (const t of DICE_TIPS) expect(`${t.title} ${t.text}`, t.id).not.toMatch(/asking price|every stall can see/);
  });
  it('shows the mode\'s tips in a Dice Market game and the standard ones in a standard game', () => {
    const dice = newGame(config(4, 3));
    const std = newGame(config(4, 3, { dice: false, days: 8 }));
    expect(tipFor(dice, ctx)?.id).toBe('dice-morning');
    expect(tipFor(std, ctx)?.id).toBe('morning');
    const buying = beginBuying(dice);
    expect(tipFor(buying, { ...ctx, myBuyTurn: true })?.id).toBe('dice-buy');
    expect(tipFor(buying, { ...ctx, myBuyTurn: true, boughtToday: 1 })?.id).toBe('dice-bought');
    expect(tipFor({ ...buying, phase: 'stall' }, { ...ctx, pricing: true })?.id).toBe('dice-stall');
    expect(tipFor({ ...buying, phase: 'bid' }, { ...ctx, pricing: true })?.id).toBe('dice-bid');
    expect(tipFor({ ...buying, phase: 'reveal' }, ctx)?.id).toBe('dice-reveal');
    expect(tipFor({ ...dice, day: 2 }, ctx)?.id).toBe('dice-day2');
  });
  it('a phone that finished the standard coach still gets the Dice Market one, once; Skip tutorial ends both', () => {
    const dice = newGame(config(4, 3));
    for (const t of TIPS) markSeen(t.id);
    expect(tipFor(dice, ctx)?.id).toBe('dice-morning');
    markSeen('dice-morning');
    expect(tipFor(dice, ctx)).toBeNull();
    markSeen('dice-day2');
    expect(tipFor(beginBuying(dice), { ...ctx, myBuyTurn: true })).toBeNull();
    mem.clear();
    skipTutorial();
    expect(tipFor(dice, ctx)).toBeNull();
  });
  it('the evening tip counts in dice, and the Market Day pop-up (a standard rule) stays away', () => {
    const s = { ...beginBuying(newGame(config(4, 3, { upgrades: true }))), phase: 'evening' as const, day: 3 };
    expect(eveningTip(s, 0)).toMatch(/Tonight every die drops by 1\.$/);
    expect(marketDayIntro(s, 0)).toBe(false);
  });
});

describe('How to play for a Dice Market', () => {
  it('the full rules (under the owner\'s page since PLAN-154) take every number from the settings', () => {
    const html = toStaticHtml(h(DiceHowTo, {}));
    expect(html).toContain('The most stars wins.');
    expect(html).not.toContain('Most cash wins.');
    // PLAN-149: starting cash by Day 1's buying order, and leftover cash counted as stars at the end
    expect(html).toContain(`Starting cash goes by Day 1's buying order: first $10, second $11, third and fourth $12, fifth and sixth $13. From Day 2 a stall with less than $${DICE_RULES.topUp} is topped up to $${DICE_RULES.topUp}.`);
    expect(html).toContain('When the game ends, every $10 you have left is 1 more star. Equal stars: the most cash left over after that.');
    expect(html).not.toContain('Level on stars: the most cash.');
    // PLAN-148: nothing stays at the market overnight, so the page lists what a die costs on the day it arrives
    expect(html).toContain('Blueberry $2 (Okay $1)');
    expect(html).toContain('Mango $4 (arrives Green)');
    expect(html).toContain('Fruit nobody buys is taken away at night');
    expect(html).not.toMatch(/stays at the market|older and cheaper|\$\d \/ \$\d \/ \$\d/);
    expect(html).toContain('Blueberry arrives showing 3, Watermelon arrives showing 4, Mango arrives showing 5, Apple arrives showing 6');
    for (const step of ['Offer', 'Price', 'Rush']) expect(html).toContain(`<h3 class="ht-h3">${step}</h3>`);
    expect(html).toContain('Gym Club 1, Wedding Caterer 1, Bakery 1, Hotel Chef 2, Influencer 2');
    expect(toStaticHtml(h(DiceHowTo, {}))).not.toMatch(/crate|cheapest/i);
    // PLAN-145: hidden racks, one price for each fruit with the worked example, the too-dear rule, Premium Display
    expect(html).toContain('<h3 class="ht-h3">Hidden racks</h3>');
    expect(html).toMatch(/see <b>how many<\/b> dice you hold, not which fruit or how fresh/);
    expect(html).toContain('<b>one price for each fruit</b>');
    // PLAN-150: the worked example is the pooled rush's
    // PLAN-152: the lowest price first
    expect(html).toContain('The customer takes Kiki\'s two 2s (the lowest price), then Raj\'s 4. Kiki gets $8 and the card; Raj gets $5; Rosa\'s dice go back.');
    expect(html).toContain('Each stall takes <b>one turn</b>');
    expect(html).toMatch(/they do not count, are not sold, and come back to your rack/);
    expect(html).toContain(`pays $${DICE_RULES.premiumAsk} extra for the first Fresh die a customer buys from you (never from a guest)`);
    expect(html).not.toMatch(/asking price|open to the table/);
  });
  it('PLAN-154: the Classic book keeps its seven pages and no longer links to the Dice Market; the Dice Market\'s book is its own (PLAN-161: Learn first, the Quick ref from a game)', () => {
    expect(PAGES).toHaveLength(7);
    const html = toStaticHtml(h(HowTo, { onDone: () => undefined, inTab: true }));
    expect(html).toContain('1/7');
    expect(html).not.toMatch(/howto-dice|Dice Market/);
    const dice = toStaticHtml(h(HowTo, { onDone: () => undefined, dice: true }));
    expect(dice).toContain('data-a="learn-next"');
    expect(dice).toContain('1 / 6 · Your stall');
    expect(dice).not.toContain('data-a="learn-tab-practice"'); // no Practice without a way to start a game
    expect(dice).not.toContain('1/7');
    const inGame = toStaticHtml(h(HowTo, { onDone: () => undefined, dice: true, start: 'ref' }));
    expect(inGame).toContain('data-a="quick-ref"');
    expect(inGame).toContain('Back to the game');
    expect(dice).not.toContain('class="ht-tabs'); // Learn runs with no tab bar
    const home = toStaticHtml(h(HowTo, { onDone: () => undefined, dice: true, onPlay: () => undefined, start: 'ref' }));
    expect(home).toContain('data-a="learn-tab-practice"');
    expect(dice).not.toMatch(/howto-standard|Standard game/);
  });
});

describe('the morning\'s top-up line', () => {
  it('says the Dice Market\'s rule (under the floor, topped up to it), and the standard line is as it was', () => {
    const dice = { ...newGame(config(3, 5)), day: 2, dayTopUps: [0, 2, 3] };
    const to = DICE_RULES.topUp;
    expect(topUpLine(dice, 0)).toBe(`P1 had less than $${to} and was topped up to $${to} (+$2) · P2 had less than $${to} and was topped up to $${to} (+$3)`);
    expect(topUpLine(dice, 1)).toContain(`You had less than $${to}, so the market topped you up to $${to} (+$2)`);
    expect(dawnLines(dice, 0).map((l) => l.text)).toEqual([`P1 had less than $${to}: topped up to $${to}`, `P2 had less than $${to}: topped up to $${to}`]);
    const std = { ...newGame(config(3, 5, { dice: false, days: 8 })), day: 2, dayTopUps: [0, 2, 0] };
    expect(topUpLine(std, 0)).toBe('P1 had an empty shelf and was topped up to $5 (+$2)');
    expect(dawnLines(std, 0)[0].text).toBe('P1 had an empty shelf and was topped up to $5');
  });
  it('the night\'s loss speaks of dice', () => {
    expect(overnightLines(2, undefined, true)[0].text).toBe('2 of your dice spoiled overnight.');
    expect(overnightLines(2)[0].text).toBe('2 of your pieces spoiled overnight.');
  });
});

describe('the set-up page\'s perk cards', () => {
  it('say what the perk does in a Dice Market when that game is chosen, and the standard words otherwise', () => {
    const tip = RIVALS.find((r) => r.name === 'Kiki')!.avatar;
    const perkText = (id: TraitId) => DICE_TRAIT_TEXT[id];
    const dice = toStaticHtml(h(StallSign, { avatar: tip, perkText }));
    const std = toStaticHtml(h(StallSign, { avatar: tip }));
    expect(dice).toContain(`A customer whose whole card you fill tips you $${DICE_RULES.tipJar}.`);
    expect(dice).not.toContain(TRAITS.favourite.text);
    expect(std).toContain(TRAITS.favourite.text);
  });
});

describe('the end screen of a Dice Market game', () => {
  /** Every sale stall `p` made, from the days' rush results. */
  const sales = (s: GameState, p: number) => (s.history ?? []).flatMap((d) => (d.rush ?? []).filter((c) => c.winner === p).map((c) => ({ day: d.day, c, got: c.paid + c.juice, n: c.offers.find((o) => o.player === p)!.count })));

  it('the best sale is the one that paid the most: its asking price for all its dice, never a price for each', () => {
    let seen = 0;
    for (const s of finished) for (const p of s.players.keys()) {
      const mine = sales(s, p);
      const b = bestSale(s, p);
      if (!mine.length) { expect(b).toBeNull(); continue; }
      const top = Math.max(...mine.map((x) => x.got));
      const first = mine.find((x) => x.got === top)!;
      expect(b).toMatchObject({ day: first.day, who: first.c.name, sold: first.n, total: top, price: top, dice: { stars: first.c.complete ? first.c.vpAwarded : 0 } });
      const words = bestSaleWords(b!);
      expect(words).toContain(`bought ${first.n} ${first.n === 1 ? 'die' : 'dice'} from you for $${top}`);
      expect(words).not.toMatch(/ at \$/);
      expect(gameRecap(s, p).best).toContain(`Biggest sale: ${first.n} ${first.n === 1 ? 'die' : 'dice'} to ${lookOf(first.c.name).title} for $${top}${first.c.complete ? ` and kept the card (${first.c.vpAwarded} ${first.c.vpAwarded === 1 ? 'star' : 'stars'})` : ''} (Day ${first.day}).`);
      seen++;
    }
    expect(seen).toBeGreaterThan(12);
  });

  it('"where you lost out" tells the rule that decided the sale, with both offers\' real numbers', () => {
    const why = new Set<string>();
    for (const s of finished) for (const p of s.players.keys()) {
      const lines = gameRecap(s, p).worst;
      for (const l of lines) expect(l).not.toMatch(/undercut|on a tie|fruit spoiled|shelf/);
      const miss = lines.find((l) => /took the sale\.$/.test(l));
      if (!miss) continue;
      const day = Number(/^Day (\d+):/.exec(miss)![1]);
      // the line is true of one of that day's customers: the winner and this stall's losing offer, by the rule named
      const ok = (s.history!.find((d) => d.day === day)!.rush ?? []).some((c) => {
        const me = c.offers.find((o) => o.player === p);
        const w = c.offers.find((o) => o.player === c.winner);
        if (!me || !w || me === w || !miss.includes(s.players[w.player].name) || !miss.includes(lookOf(c.name).title)) return false;
        why.add(me.why);
        if (me.why === 'quantity') return w.count > me.count && miss.includes(`${w.count} dice to your ${me.count}`);
        if (me.why === 'price') return w.count === me.count && w.ask < me.ask && miss.includes(`$${w.ask} to your $${me.ask}`);
        return w.count === me.count && w.ask === me.ask;
      });
      expect(ok, miss).toBe(true);
    }
    expect(why.has('quantity')).toBe(true);
  });

  it('PLAN-150: under the pooled rush "where you lost out" names a customer this stall sold nothing to, and who kept the card', () => {
    let seen = 0;
    for (const s of finishedPooled) for (const p of s.players.keys()) {
      const miss = gameRecap(s, p).worst.find((l) => /kept the card\.$/.test(l));
      if (!miss) continue;
      const day = Number(/^Day (\d+):/.exec(miss)![1]);
      const ok = (s.history!.find((d) => d.day === day)!.rush ?? []).some((c) => {
        const me = c.offers.find((o) => o.player === p);
        return !!me && !me.won && me.count > 0 && c.winner !== null && c.winner !== p && miss.includes(s.players[c.winner].name) && miss.includes(lookOf(c.name).title);
      });
      expect(ok, miss).toBe(true);
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('the deciding moment follows the lead on stars then cash, and its sale is one of the winner\'s that day', () => {
    let told = 0;
    for (const s of finished) {
      const m = decisiveMoment(s, 0);
      if (!m) continue;
      const w = winners(s)[0];
      const that = sales(s, w).filter((x) => x.day === m.day);
      if (that.length) expect(that.some((x) => m.text.includes(`sold ${x.n} ${x.n === 1 ? 'die' : 'dice'} to ${lookOf(x.c.name).title} for $${x.got}`)), m.text).toBe(true);
      expect(m.text).toMatch(/^Day \d+: /);
      told++;
    }
    expect(told).toBeGreaterThan(0);
  });

  it('dice left at the end, and the lost offers are worded for the mode', () => {
    const s = finished.find((g) => g.players.some((_, p) => closingLeftovers(g, p).length > 0));
    if (s) for (const p of s.players.keys()) for (const x of closingLeftovers(s, p)) expect(x.text).toMatch(/^\d+ (die|dice) left on your rack at the end \(worth nothing\)\.$/);
    const n = diceGameNumbers(finished[0], 0);
    expect(n.cards + n.part + n.lost).toBeGreaterThan(0);
  });
});

describe('a shared phone (Pass & Play)', () => {
  it('nobody is "You" on the shared board, and the step line never says "You is placing"', () => {
    const people = (n: number) => beginBuying(newGame({ ...config(3, 7), players: config(3, 7).players.map((p, i) => (i < n ? { ...p, kind: 'human' as const } : p)) }));
    const solo = people(1);
    const two = people(2);
    expect(sharedPhone(solo)).toBe(false);
    expect(sharedPhone(two)).toBe(true);
    const offer = { ...solo, phase: 'stall' as const, order: [0, 1, 2], offerTurn: 0 };
    expect(stepLine(offer, 0, false, false).text).toBe('Your turn next…');
    expect(stepLine(offer, 1, false, false).text).toBe('P0 is placing…');
    expect(stepLine({ ...two, phase: 'stall' as const, order: [0, 1, 2], offerTurn: 0 }, 0, false, true).text).toBe('P0 is placing…');
  });
});
