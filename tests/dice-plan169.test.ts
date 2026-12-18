// PLAN-169, Dice Market only: no stars. The most cash at the end wins (level cash shares the win). A filled customer
// card gives its keeper a favour card, and so does a standing order delivered in full (with its stake back). Favour
// cards have no daily limit and no hand limit. A level standing-order bid goes to the stall with less cash.
// DICE_BEFORE_169 plays the rules with stars, as release 1.52.1 did.
import { describe, expect, it } from 'vitest';
import { aiStep } from '../src/engine/ai';
import {
  DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183, DICE_RULES, DICE_VERSION, activePlayer, beginBuying, bidOrder, cardVp, cashPerStar, customerCards,
  diceFavourGain, diceRules, finishReveal, handLimit, newGame, ranking, starsOn, winners,
  type DayResult, type GameConfig, type GameState,
} from '../src/engine/game';
import { FAVOUR_HAND_LIMIT } from '../src/engine/data';
import { endOf } from '../src/net/matchRecord';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed, dice: true, ...over,
});
const step = (s: GameState): GameState => {
  if (s.phase === 'morning') return beginBuying(s);
  if (s.phase === 'reveal') return finishReveal(s);
  const n = aiStep(s);
  if (!n) throw new Error(`stuck in ${s.phase}`);
  return n;
};
/** A whole game, with every day's result as the rush left it. `full`: the hand each stall held as the rush began (the
 *  old limit would have stopped a stall at FAVOUR_HAND_LIMIT, one more for a Charmer). `stuff`: deal stall 0 this many
 *  favour cards from the deck at the start. */
function play(c: GameConfig, stuff = 0): { s: GameState; days: DayResult[]; full: number } {
  let s = newGame(c);
  for (let k = 0; k < stuff && s.favourDeck.length; k++) s.players[0].favours.push(s.favourDeck.shift()!);
  const days: DayResult[] = [];
  let full = 0;
  for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
    const before = s;
    s = step(s);
    if (s.results && s.results !== before.results && s.results.rush && !days.includes(s.results)) {
      days.push(s.results);
      // a stall that already held more than the old limit and still drew a card for a whole card
      for (const f of s.results.favours) if (before.players[f.player].favours.length > FAVOUR_HAND_LIMIT + 1) full++;
    }
  }
  expect(s.phase).toBe('over');
  return { s, days, full };
}

describe('PLAN-169: the rules', () => {
  it('play without stars, with a favour card for a whole card and for a full order, and no limits', () => {
    expect(DICE_RULES.stars).toBe(false);
    expect(DICE_RULES.favourLimits).toBe(false);
    expect(DICE_RULES.orderFavours).toBe(1);
    expect(DICE_VERSION).toBe(18); // PLAN-171 PLAN-172, PLAN-173 PLAN-174, PLAN-175, PLAN-179, PLAN-182 and PLAN-183 raised it from 10
    const c = config(4, 1);
    expect(starsOn(c)).toBe(false);
    expect(diceFavourGain(c)).toBe(1);
    expect(diceFavourGain(c, true)).toBe(1);
    expect(diceFavourGain({ ...c, core: true })).toBe(0);
    for (const card of customerCards(c)) expect(cardVp(diceRules(c), card)).toBe(0);
    expect(handLimit(newGame(c).players[0], c)).toBe(Infinity);
  });

  it('DICE_BEFORE_169 brings the stars and the limits back', () => {
    const c = config(4, 1, { diceRules: { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183 } });
    expect(starsOn(c)).toBe(true);
    expect(diceFavourGain(c)).toBe(0);
    expect(customerCards(c).some((card) => cardVp(diceRules(c), card) > 0)).toBe(true);
    expect(handLimit(newGame(c).players[0], c)).toBe(FAVOUR_HAND_LIMIT);
    expect(cashPerStar(newGame(c))).toBe(10);
  });
});

describe('PLAN-169: whole games', () => {
  const games = [2, 4, 6].flatMap((n) => [3, 11].map((seed) => ({ n, seed, ...play(config(n, seed), seed === 11 ? 8 : 0) })));

  it('the most cash wins, level cash shares the win, and no stall keeps a star', () => {
    for (const { s } of games) {
      expect(cashPerStar(s)).toBe(0);
      const order = ranking(s);
      for (let k = 1; k < order.length; k++) expect(s.players[order[k - 1]].cash).toBeGreaterThanOrEqual(s.players[order[k]].cash);
      const top = Math.max(...s.players.map((p) => p.cash));
      expect(winners(s).sort()).toEqual(s.players.map((p, i) => (p.cash === top ? i : -1)).filter((i) => i >= 0));
      for (const p of s.players) for (const card of p.cards ?? []) expect(card.vp).toBe(0);
      expect(endOf(s).stars).toBeUndefined();
    }
  });

  it('every whole card and every full order gives its keeper a favour card, with no daily or hand limit', () => {
    let many = 0, orders = 0;
    for (const { days, seed } of games) {
      for (const d of days) {
        const won = new Map<number, number>();
        for (const c of d.rush ?? []) if (c.complete && c.winner !== null) won.set(c.winner, (won.get(c.winner) ?? 0) + 1);
        if (d.order && d.order.short === 0) { won.set(d.order.holder, (won.get(d.order.holder) ?? 0) + 1); orders++; }
        const got = new Map<number, number>();
        for (const f of d.favours) got.set(f.player, (got.get(f.player) ?? 0) + 1);
        // (with stall 0 dealt eight cards the deck can be all in hands, and then nothing is left to draw)
        if (seed === 11) for (const [p, n] of got) expect(n).toBeLessThanOrEqual(won.get(p) ?? 0);
        else expect(got).toEqual(won);
        if ([...got.values()].some((n) => n > 1)) many++;
      }
    }
    // more than one favour card in a day for one stall happens (the old daily limit was one)
    expect(many).toBeGreaterThan(0);
    expect(orders).toBeGreaterThan(0);
    // and a stall holding more than the old hand limit still draws one
    expect(games.reduce((a, g) => a + g.full, 0)).toBeGreaterThan(0);
  });
});

describe('PLAN-169: a level standing-order bid', () => {
  it('goes to the stall with less cash', () => {
    let m = newGame(config(3, 11));
    for (let i = 0; i < 9000 && !(m.day === 3 && m.phase === 'morning'); i++) m = step(m);
    m = structuredClone(m);
    m.players.forEach((p, i) => { p.cash = 40 - i * 5; });
    let s = beginBuying(m);
    expect(s.phase).toBe('order');
    for (let i = 0; i < 8 && s.phase === 'order'; i++) s = bidOrder(s, activePlayer(s), 2);
    // every stall bid $2: the poorest (the last seat) wins
    expect(s.standing!.holder).toBe(2);
  });
});
