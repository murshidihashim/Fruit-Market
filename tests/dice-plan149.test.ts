// PLAN-149, first step: leftover cash turns into stars at the end, starting cash goes by Day 1's buying order, and the
// mode draws from all 20 event cards (three of them with a meaning of their own here). Each rule has a switch or a
// number in DICE_RULES; with all of them turned back (DICE_BEFORE_149A) the mode plays the game it played before.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { DICE_PROFILES, aiStep, diceAction, dicePurchase } from '../src/engine/ai';
import { CHARACTER_TRAIT, EVENT_CARDS, FRUITS, type EventId, type FruitId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149A, DICE_BEFORE_149B, DICE_BEFORE_150, DICE_BEFORE_151, DICE_EVENTS, DICE_RULES, DICE_RULES as DICE_RULES_NOW, DICE_VERSION, activePlayer, beginBuying, buyCost, canSubmitPrices, cardPrice, cashLeft, cashPerStar, cashStars,
  cashStarsNow, count, diceEvent, diceRules, diceStartCash, emptyStock, eventGuest, finishReveal, fruitPriceMax, marketCost, newGame, pickTrait, places, priceFruits,
  printedSupply, ranking, rowCustomers, staleDiceGame, starsOf, validateFruitPrices, vpOf, winners,
  type DiceOverrides, type GameConfig, type GameState,
} from '../src/engine/game';
import { standing } from '../src/engine/story';
import { DICE_EVENT_TEXT, DICE_TRAIT_TEXT, diceStartWords, diceWinWords, eventText } from '../src/ui/diceWords';
import { setDiceMode } from '../src/ui/diceMode';
import { cardChips, newsChips } from '../src/ui/eventChips';
import { dawnLines, fineLine, noLorryLine } from '../src/ui/game/panels/MorningCard';
import { diceCount, diceMargin, finishWords } from '../src/ui/game/panels/Results';
import { DICE_CHOICE, DICE_LINES, localGame } from '../src/ui/Setup';
import { DICE_TIPS } from '../src/ui/tutorial';
import { useDiceAiBefore153 } from './diceAiBefore153';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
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
const play = (c: GameConfig): GameState => { let s = newGame(c); for (let i = 0; i < 8000 && s.phase !== 'over'; i++) s = step(s); return s; };
/** Plays on until `stop` holds. */
const until = (s: GameState, stop: (s: GameState) => boolean): GameState => { for (let i = 0; i < 8000 && !stop(s); i++) s = step(s); if (!stop(s)) throw new Error('never got there'); return s; };
const idx = (id: EventId) => EVENT_CARDS.findIndex((e) => e.id === id);
const total = (st: Record<FruitId, number[]>) => FRUITS.reduce((a, f) => a + st[f].reduce((x, y) => x + y, 0), 0);
/** The end of a day's rush (day 1 unless said), as a copy a test may change before night falls, with these events on
 *  top of the deck: the first is day 2's. */
const evening = (c: GameConfig, events: EventId[], day = 1): GameState => {
  let s = newGame(c);
  if (day > 1) { s = structuredClone(s); s.eventDeck = [...events.slice(0, day - 1).map(idx), ...s.eventDeck]; }
  s = structuredClone(until(s, (x) => x.phase === 'reveal' && x.day === day));
  const top = events.slice(day - 1).map(idx);
  s.eventDeck = [...top, ...s.eventDeck.filter((i) => !top.includes(i))];
  return s;
};
/** Today's regular and walk-ins as a morning holds them (they enter the row when buying ends). */
const crowd = (s: GameState) => [...(s.forecast ? [s.forecast] : []), ...s.queue];
const nextMorning = (s: GameState): GameState => until(s, (x) => x.phase === 'morning' && x.day === s.day + 1);

afterEach(() => { setDiceMode(false); });

describe('PLAN-149: every new switch turned back, the mode plays the game it played before', () => {
  useDiceAiBefore153(); // PLAN-153: the fingerprints were made by the computer before it
  // Taken from the code before this package (commit 73f653a) with the same seeds and seats: each stall's cash and
  // customers' stars at the end, and a fingerprint of the whole final state (every field but the set-up and the
  // mode's version number). `full`: perks, favour cards and upgrades on.
  // rules 21 (PLAN-171): re-recorded. The grape replaced the blueberry and the grape and watermelon lives and lorry
  // numbers swapped, so the games from before cannot be replayed; these are the same switches on the new fruit.
  const BEFORE: [number, number, boolean, number[], number[], string][] = [
    [4, 99, true, [36, 33, 41, 11], [6, 9, 4, 5], 'd484882f1d714c85'],
    [3, 7, false, [17, 34, 37], [8, 6, 6], '4382d83cf1a12859'],
    [2, 5, true, [56, 37], [9, 9], '9442e065975cf49c'],
    [6, 31, true, [32, 27, 33, 24, 33, 20], [10, 10, 8, 6, 9, 1], '675a1bb17afe0a2b'],
    [5, 12, false, [37, 58, 26, 12, 15], [8, 9, 6, 7, 8], '2b994f0ef5860395'],
    [4, 3, false, [53, 50, 8, 4], [5, 9, 0, 10], '6e82325251d6227e'],
    [6, 8, false, [0, 20, 13, 27, 32, 19], [8, 9, 0, 6, 11, 0], '37e8d5245785ef04'],
    [2, 44, false, [21, 32], [6, 9], '0cd21db26c4bb8d5'],
    [3, 21, true, [19, 9, 0], [11, 10, 0], 'ca5762bbc3f4cff7'],
    [5, 77, true, [32, 36, 25, 7, 43], [9, 9, 0, 8, 13], '9dcab663f476759b'],
  ];
  it('the switches: on in the game, and one set of replacements turns them all back', () => {
    expect(DICE_RULES).toMatchObject({ seatCash: [10, 11, 12, 12, 13, 13], cashPerStar: 10, fullEvents: true, inspectorFine: 1, priceControls: 1, breakdownKeeps: true });
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_149A }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, seatCash: [], cashPerStar: 0, fullEvents: false });
    // mangoes, lorry loads, card prices and the top-up were not touched
    expect(DICE_RULES).toMatchObject({ startCash: 10, nestEgg: 3, topUp: 4, supplyMult: 1, buy: 4, rack: 8, marketCarry: false, walkInsDown: true });
    expect(DICE_RULES.cost.mango).toEqual({ fresh: 4, okay: 3, notso: 2, unripe: 4 });
  });
  for (const [n, seed, full, cash, vp, hash] of BEFORE) {
    it(`${n} stalls, seed ${seed}${full ? ', perks and upgrades on' : ''}: the same game to the last field`, () => {
      const c = config(n, seed, { ...(full ? { core: false, upgrades: true } : {}), diceRules: { ...DICE_BEFORE_149A, ...DICE_BEFORE_149B, ...DICE_BEFORE_150, ...DICE_BEFORE_151 } });
      const end = play(c);
      expect(end.phase).toBe('over');
      expect(end.players.map((p) => p.cash)).toEqual(cash);
      expect(end.players.map((_, p) => vpOf(end, p))).toEqual(vp);
      const { config: _config, diceVersion: _version, ...rest } = end;
      expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16)).toBe(hash);
      // no star from cash, and the ranking as it was: stars, then all the cash
      expect(end.players.map((_, p) => cashStars(end, p))).toEqual(cash.map(() => 0));
      expect(ranking(end)).toEqual(end.players.map((_, p) => p).sort((a, b) => vp[b] - vp[a] || cash[b] - cash[a]));
      // and the game's own rules play another game from the same seed
      const now = play({ ...c, diceRules: undefined });
      expect(JSON.stringify({ ...now, config: null })).not.toBe(JSON.stringify({ ...end, config: null }));
    });
  }
});

describe('PLAN-149: leftover cash turns into stars when the game ends', () => {
  /** A finished game with these customers' stars and cash, seat by seat. */
  const over = (rows: [number, number][], rules?: DiceOverrides): GameState => {
    const s = structuredClone(newGame(config(rows.length, 5, rules ? { diceRules: rules } : {})));
    s.phase = 'over';
    rows.forEach(([vp, cash], p) => { s.players[p].cash = cash; s.players[p].cards = vp ? [{ name: 'Aisyah', vp, day: 1 }] : []; });
    return s;
  };
  it('every whole $10 is one more star; the dollars left after that are the first tie-break; cash itself is not changed', () => {
    const s = over([[5, 9], [4, 25], [4, 19], [0, 40]]);
    expect(cashPerStar(s)).toBe(10);
    expect(s.players.map((_, p) => cashStars(s, p))).toEqual([0, 2, 1, 4]);
    expect(s.players.map((_, p) => starsOf(s, p))).toEqual([5, 6, 5, 4]);
    expect(s.players.map((_, p) => cashLeft(s, p))).toEqual([9, 5, 9, 0]);
    expect(s.players.map((p) => p.cash)).toEqual([9, 25, 19, 40]);
    // seat 1 wins on stars it had not from customers; seats 0 and 2 are level on stars and on the $9 left: a shared place
    expect(winners(s)).toEqual([1]);
    expect(ranking(s)).toEqual([1, 0, 2, 3]);
    expect(places(s)).toEqual([2, 1, 2, 4]);
  });
  it('level on stars: the cash left over decides, not the cash before the count; level on both: the win is shared', () => {
    // 4 + 2 from $21 against 5 + 1 from $18: 6 stars each, and $8 left beats $1 left (though $21 is more than $18)
    const a = over([[4, 21], [5, 18]]);
    expect([starsOf(a, 0), starsOf(a, 1)]).toEqual([6, 6]);
    expect(winners(a)).toEqual([1]);
    expect(diceMargin(a, ranking(a), false)).toBe('Level on stars, so the cash left over decided it: by $7.');
    const b = over([[4, 23], [5, 13], [1, 3]]);
    expect(winners(b)).toEqual([0, 1]);
    expect(places(b)).toEqual([1, 1, 3]);
    expect(diceMargin(b, ranking(b), true)).toBe('Level on stars and on the cash left over.');
    expect(diceMargin(over([[7, 4], [2, 31]]), [0, 1], false)).toBe('By 2 stars.');
  });
  it('cash is not counted during the game: stars and ranking are the customers\' stars and all the cash until it is over', () => {
    const s = over([[5, 9], [4, 25]]);
    s.phase = 'evening';
    expect([cashStars(s, 0), cashStars(s, 1)]).toEqual([0, 0]);
    expect([cashStarsNow(s, 0), cashStarsNow(s, 1)]).toEqual([0, 2]);
    expect([cashLeft(s, 0), cashLeft(s, 1)]).toEqual([9, 25]);
    expect(ranking(s)).toEqual([0, 1]);
    expect(standing(s, 0).text).toBe('1st · 1 star ahead of P1');
    s.phase = 'over';
    expect(ranking(s)).toEqual([1, 0]);
    expect(standing(s, 0).text).toBe('2nd · 1 star behind P1');
  });
  it('the switch off, the standard game, and a Dice Market game finished under older rules count no cash', () => {
    const off = over([[5, 9], [4, 25]], { cashPerStar: 0 });
    expect(cashPerStar(off)).toBe(0);
    expect(winners(off)).toEqual([0]);
    expect(cashLeft(off, 1)).toBe(25);
    expect(diceMargin(off, ranking(off), false)).toBe('By 1 star.');
    expect(diceMargin(over([[4, 9], [4, 25]], { cashPerStar: 0 }), [1, 0], false)).toBe('Level on stars, so cash decided it: by $16.');
    // a game finished before this package keeps the winner it had
    const old = { ...over([[5, 9], [4, 25]]), diceVersion: 4 };
    expect(staleDiceGame(old)).toBe(false);
    expect(winners(old)).toEqual([0]);
    expect(starsOf(old, 1)).toBe(4);
    const std = newGame(config(2, 5, { dice: undefined }));
    expect(cashPerStar(std)).toBe(0);
    expect(cashStarsNow(std, 0)).toBe(0);
    // another rate is a number like any other
    const five = over([[5, 9], [4, 25]], { cashPerStar: 5 });
    expect([starsOf(five, 0), starsOf(five, 1), cashLeft(five, 0), cashLeft(five, 1)]).toEqual([6, 9, 4, 0]);
  });
  it('whole games: the final count is the customers\' stars and a star for every whole $10, and the winner is who has the most', () => {
    let fromCash = 0, changed = 0;
    for (const [n, seed] of [[2, 11], [3, 12], [4, 13], [5, 14], [6, 15], [4, 16]]) {
      const end = play(config(n, seed, seed % 2 ? { core: false, upgrades: true } : {}));
      expect(end.phase).toBe('over');
      expect(end.diceVersion).toBe(DICE_VERSION);
      end.players.forEach((pl, p) => {
        expect(cashStars(end, p)).toBe(Math.floor(pl.cash / 10));
        expect(starsOf(end, p)).toBe(vpOf(end, p) + Math.floor(pl.cash / 10));
        expect(cashLeft(end, p)).toBe(pl.cash % 10);
        fromCash += cashStars(end, p);
      });
      const best = Math.max(...end.players.map((_, p) => starsOf(end, p)));
      for (const w of winners(end)) expect(starsOf(end, w)).toBe(best);
      const byCards = end.players.map((_, p) => p).sort((a, b) => vpOf(end, b) - vpOf(end, a) || end.players[b].cash - end.players[a].cash)[0];
      if (!winners(end).includes(byCards)) changed++;
    }
    expect(fromCash).toBeGreaterThan(0);
    // reported, not required: in how many of these six games the cash changed the winner
    expect(changed).toBeGreaterThanOrEqual(0);
  });
  it('the final screen says both parts of a stall\'s score', () => {
    const s = over([[7, 24], [5, 9], [0, 0]]);
    expect(diceCount(s, 0)).toBe('9 stars: 7 from customers, 2 from $24 ($4 left over)');
    expect(diceCount(s, 1)).toBe('5 stars: 5 from customers, 0 from $9 ($9 left over)');
    expect(diceCount(s, 2)).toBe('0 stars: 0 from customers, 0 from $0 ($0 left over)');
    expect(diceCount(over([[1, 24], [0, 0]], { cashPerStar: 0 }), 0)).toBe('1 star, $24');
    const words = finishWords(s, 1);
    expect(words.headline).toBe('P0 wins');
    expect(words.margin).toBe('By 4 stars.');
    expect(words.mine).toBe('I came 2nd');
  });
  it('set-up, How to play and the tips state the rule from the settings', () => {
    // PLAN-169: no stars, so the rule is the most cash
    expect(diceWinWords()).toBe('The most cash at the end of Day 7 wins. Level cash: the win is shared.');
    expect(DICE_LINES.join(' ')).toContain(diceWinWords());
    expect(DICE_LINES.join(' ')).not.toMatch(/Equal stars/);
    expect(DICE_TIPS.find((t) => t.id.endsWith('day2'))?.text).toMatch(/the most cash wins\. Level on cash: the win is shared\.$/);
  });
  it('the computers reckon with it only where the rule is on (and a simulation can seat one that does not)', () => {
    expect(DICE_PROFILES.tiebreak).toEqual({ endCash: false });
    // with the rule off the plain computer and the yardstick play the same game
    const off = (profile?: 'tiebreak') => play({ ...config(3, 41, { diceRules: { cashPerStar: 0 } }), players: config(3, 41).players.map((p) => ({ ...p, level: 'hard' as const, ...(profile ? { diceProfile: profile } : {}) })) });
    const strip = (s: GameState) => JSON.stringify({ ...s, config: null, players: s.players.map((p) => ({ ...p, diceProfile: undefined })) });
    expect(strip(off('tiebreak'))).toBe(strip(off()));
    // with the rule on they part ways somewhere over a few games
    const on = (seed: number, profile?: 'tiebreak') => play({ ...config(3, seed), players: config(3, seed).players.map((p) => ({ ...p, level: 'hard' as const, ...(profile ? { diceProfile: profile } : {}) })) });
    expect([41, 42, 43].some((seed) => strip(on(seed, 'tiebreak')) !== strip(on(seed)))).toBe(true);
  });
});

describe('PLAN-149: starting cash goes by the Day 1 buying order', () => {
  it('first $10, second $11, third and fourth $12, fifth and sixth $13, at every table size', () => {
    const seat = [10, 11, 12, 12, 13, 13];
    expect(seat.map((_, i) => diceStartCash(DICE_RULES, i))).toEqual(seat);
    expect(diceStartCash(DICE_RULES, 9)).toBe(13);
    expect(diceStartCash({ ...DICE_RULES, seatCash: [] }, 4)).toBe(10);
    const firsts = new Set<number>();
    for (const n of [2, 3, 4, 5, 6]) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = newGame(config(n, seed));
      expect(s.day).toBe(1);
      expect(s.order).toHaveLength(n);
      s.order.forEach((p, place) => expect(s.players[p].cash, `${n} stalls, seed ${seed}, place ${place + 1}`).toBe(seat[place]));
      expect(s.dayStartCash).toEqual(s.players.map((p) => p.cash));
      // the order is the one the game would have had anyway (the first-player token, then clockwise)
      const flat = newGame(config(n, seed, { diceRules: { seatCash: [] } }));
      expect(s.order).toEqual(flat.order);
      expect(flat.players.every((p) => p.cash === 10)).toBe(true);
      // and nothing else of the new game differs
      expect({ ...s, config: null, players: s.players.map((p) => ({ ...p, cash: 0 })), dayStartCash: null }).toEqual({ ...flat, config: null, players: flat.players.map((p) => ({ ...p, cash: 0 })), dayStartCash: null });
      firsts.add(s.order[0]);
    }
    expect(firsts.size).toBeGreaterThan(1);
  });
  it('Nest Egg adds its $3 on top of the stall\'s own starting cash, whatever its place (computer and person)', () => {
    const egg = Object.entries(CHARACTER_TRAIT).find(([, t]) => t === 'nestegg')![0];
    const places = new Set<number>();
    for (const n of [2, 4, 6]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const base = config(n, seed, { core: false });
      const c = { ...base, players: base.players.map((p, i) => ({ ...p, avatar: i === 1 ? egg : `x${i}` })) };
      const s = newGame(c);
      expect(s.players[1].trait).toBe('nestegg');
      const place = s.order.indexOf(1);
      places.add(place);
      expect(s.players[1].cash).toBe(DICE_RULES.seatCash[place] + 3);
      s.order.forEach((p, k) => { if (p !== 1) expect(s.players[p].cash).toBe(DICE_RULES.seatCash[k]); });
      expect(s.dayStartCash).toEqual(s.players.map((p) => p.cash));
    }
    expect(places.size).toBeGreaterThan(1);
    // a person who picks the Nest Egg on the first morning
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const base = config(3, seed, { core: false });
      const s = newGame({ ...base, players: base.players.map((p, i) => ({ ...p, avatar: `x${i}`, ...(i === 0 ? { kind: 'human' as const } : {}) })) });
      if (!s.players[0].traitOffer?.includes('nestegg')) continue;
      places.add(10 + s.order.indexOf(0));
      const t = pickTrait(s, 0, 'nestegg');
      expect(t.players[0].cash).toBe(DICE_RULES.seatCash[s.order.indexOf(0)] + 3);
    }
    expect([...places].some((x) => x >= 10)).toBe(true);
    expect(DICE_TRAIT_TEXT.nestegg).toBe('Start with $3 more. Buy first on Day 3.');
  });
  it('the top-up from Day 2 is as it was: a stall under $4 at dawn is brought up to $4, whatever it started with', () => {
    for (const n of [2, 4, 6]) {
      const s = evening(config(n, 20 + n), []);
      const last = s.order[n - 1];
      const first = s.order[0];
      s.players[last].cash = 1;
      s.players[first].cash = 4;
      const m = nextMorning(s);
      expect(m.day).toBe(2);
      expect(m.players[last].cash).toBe(4);
      expect(m.dayTopUps![last]).toBe(3);
      expect(m.players[first].cash).toBe(4);
      expect(m.dayTopUps![first]).toBe(0);
      // day 2's order is by cash as ever: the poorest first (the token's seat on a tie)
      expect(m.players[m.order[0]].cash).toBe(Math.min(...m.players.map((p) => p.cash)));
    }
    // no top-up on Day 1, whatever the seat's cash
    const d1 = newGame(config(4, 3, { diceRules: { seatCash: [1, 2, 3, 3] } }));
    expect(d1.players.map((p) => p.cash).sort()).toEqual([1, 2, 3, 3]);
    expect(d1.dayTopUps).toEqual([0, 0, 0, 0]);
  });
  it('the set-up page and How to play say it', () => {
    expect(diceStartWords()).toBe('Starting cash goes by Day 1\'s buying order: first $10, second $11, third and fourth $12, fifth and sixth $13.');
    expect(diceStartWords([], 10)).toBe('Every stall starts with $10.');
    expect(diceStartWords([12, 12, 12], 10)).toBe('Every stall starts with $12.');
    expect(DICE_LINES.join(' ')).toContain(diceStartWords());
  });
});

describe('PLAN-149: perks with favour cards, and upgrades, start switched on in set-up', () => {
  it('the switches open on; a game made from them has perks, favour cards and upgrades; either may still be switched off', () => {
    // (builder 4 of PLAN-149: the third switch, Market Days and standing orders, also opens on)
    expect(DICE_CHOICE).toEqual({ perks: true, upgrades: false, marketDays: true });
    const me = { name: 'A', avatar: '🦊' };
    const seats = [{ kind: 'ai' as const, level: 'normal' as const, name: '' }];
    expect(localGame(me, seats, ['🐻'], [''], 10, 9, DICE_CHOICE)).toMatchObject({ dice: true, days: 7, core: false, upgrades: false, events: true, marketDays: true });
    expect(localGame(me, seats, ['🐻'], [''], 10, 9, { perks: false, upgrades: false })).toMatchObject({ dice: true, core: true, upgrades: false, marketDays: false });
    expect(localGame(me, seats, ['🐻'], [''], 10, 9).dice).toBeUndefined();
    const s = newGame(localGame(me, seats, ['🐻'], [''], 10, 9, DICE_CHOICE));
    expect(s.players.every((p) => p.trait || p.traitOffer?.length)).toBe(true);
  });
});

describe('PLAN-149: the mode draws from all 20 event cards', () => {
  const NINE: EventId[] = ['durian', 'glut', 'blight', 'goodHarvest', 'badHarvest', 'mangoWindfall', 'inspector', 'priceControls', 'strike'];
  it('the deck: all 20 with the rule, the older 11 without, drawn from the same shuffle', () => {
    expect(EVENT_CARDS).toHaveLength(20);
    expect(EVENT_CARDS.map((e) => e.id).filter((id) => !DICE_EVENTS.includes(id)).sort()).toEqual([...NINE].sort());
    for (const n of [2, 4, 6]) {
      const all = newGame(config(n, 30 + n));
      const old = newGame(config(n, 30 + n, { diceRules: { fullEvents: false } }));
      expect([...all.eventDeck].sort((a, b) => a - b)).toEqual(EVENT_CARDS.map((_, i) => i));
      expect(old.eventDeck).toHaveLength(11);
      expect(all.eventDeck.filter((i) => DICE_EVENTS.includes(EVENT_CARDS[i].id))).toEqual(old.eventDeck);
    }
    // over a run of games each of the nine comes up, and the standard game's deck is untouched
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) { let s = newGame(config(3, seed)); for (let i = 0; i < 8000 && s.phase !== 'over'; i++) { if (s.event) seen.add(s.event.id); s = step(s); } }
    for (const id of NINE) expect(seen.has(id), id).toBe(true);
    expect(newGame(config(3, 1, { dice: undefined })).eventDeck).toHaveLength(20);
  });
  it('a card as the mode plays it: the Inspector fines $1, Price Controls takes $1 off every card, the rest are as printed', () => {
    const card = (id: EventId) => EVENT_CARDS.find((e) => e.id === id)!;
    // The 20 as the mode played them before PLAN-173's deck of 40 (dice-plan173 tests the revised eleven).
    const DICE_RULES = { ...DICE_RULES_NOW, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183 };
    expect(diceEvent(DICE_RULES, card('inspector'))).toEqual({ ...card('inspector'), inspector: 1 });
    const pc = diceEvent(DICE_RULES, card('priceControls'));
    expect(pc).toMatchObject({ id: 'priceControls', title: 'Price Controls', priceAll: -1 });
    expect(pc.maxPrice).toBeUndefined();
    expect(diceEvent({ ...DICE_RULES, inspectorFine: 2, priceControls: 2 }, card('inspector')).inspector).toBe(2);
    expect(diceEvent({ ...DICE_RULES, priceControls: 2 }, card('priceControls')).priceAll).toBe(-2);
    for (const e of EVENT_CARDS) if (e.id !== 'inspector' && e.id !== 'priceControls') expect(diceEvent(DICE_RULES, e)).toBe(e);
    // the standard card itself is untouched
    expect(card('inspector').inspector).toBe(2);
    expect(card('priceControls').maxPrice).toEqual({ grape: 5, watermelon: 7, apple: 6, mango: 10 });
  });

  describe('Health Inspector', () => {
    it('$1 for each Soft die on a rack at dawn, never more than the stall\'s cash, before the top-up as ever', () => {
      const s = evening(config(3, 51), ['inspector']);
      const racks: [number, number, number][] = [[3, 1, 2], [2, 0, 20], [0, 4, 9]]; // dice that will be Soft, Fresh dice, cash
      racks.forEach(([soft, fresh, cash], p) => {
        s.players[p].stock = emptyStock(true);
        s.players[p].stock.apple[1] = soft;      // showing 2 tonight: Soft (1) at dawn
        s.players[p].stock.watermelon[3] = fresh; // still Okay or better at dawn
        s.players[p].cash = cash;
      });
      const m = nextMorning(s);
      expect(m.event).toMatchObject({ id: 'inspector', inspector: 1 });
      expect(m.dayFines).toEqual([2, 2, 0]);     // seat 0 owes 3 and has 2
      expect(m.dayTopUps).toEqual([4, 0, 0]);    // fined to $0, then topped up to $4
      expect(m.players.map((p) => p.cash)).toEqual([4, 18, 9]);
      expect(fineLine(m, 0)).toBe('You were fined $2 · P1 was fined $2');
      expect(dawnLines(m, 0).map((d) => [d.p, d.kind, d.amount])).toEqual([[0, 'fine', 2], [1, 'fine', 2], [0, 'up', 4]]);
      // the printed $2 is a number a game may still set
      const two = evening(config(3, 51, { diceRules: { inspectorFine: 2 } }), ['inspector']);
      two.players[1].stock = emptyStock(true); two.players[1].stock.apple[1] = 2; two.players[1].cash = 20;
      expect(nextMorning(two).dayFines![1]).toBe(4);
    });
    it('is never the last day\'s event', () => {
      const s = evening(config(3, 52), ['festival', 'festival', 'festival', 'festival', 'festival', 'inspector'], 6);
      expect(s.day).toBe(6);
      expect(EVENT_CARDS[s.eventDeck[0]].id).toBe('inspector');
      const m = nextMorning(s);
      expect(m.day).toBe(7);
      expect(m.event?.id).not.toBe('inspector');
      expect(m.dayFines).toEqual([0, 0, 0]);
    });
    it('its words and its figure in the mode', () => {
      setDiceMode(true);
      const e = diceEvent(DICE_RULES, EVENT_CARDS[idx('inspector')]);
      expect(eventText(e)).toBe('Before buying, pay $1 for each Soft die (a die showing 1) on your rack, never more than your cash. Never on the last day.');
      expect(newsChips(e)).toEqual([{ big: '−$1', small: 'Per Soft die' }]);
    });
  });

  describe('Price Controls', () => {
    it('every card pays $1 less for a die that day, never below $1, and the price step holds a stall to it', () => {
      const twin = (id: EventId) => nextMorning(evening(config(4, 53), [id]));
      const pc = twin('priceControls');
      const plain = twin('pasarMalam');
      expect(pc.event).toMatchObject({ id: 'priceControls', priceAll: -1 });
      expect(crowd(pc).map((c) => c.name)).toEqual(crowd(plain).map((c) => c.name));
      let lines = 0;
      crowd(pc).forEach((c, k) => c.wants.forEach((w) => { expect(cardPrice(pc, c, w.fruit)).toBe(Math.max(1, cardPrice(plain, crowd(plain)[k], w.fruit) - 1)); lines++; }));
      expect(lines).toBeGreaterThan(3);
      // the Wholesale Market's prices are not changed
      for (const f of FRUITS) expect(pc.market[f].map((_, pos) => marketCost(pc, f, pos))).toEqual(plain.market[f].map((_, pos) => marketCost(plain, f, pos)));
      // never below $1
      const floor = nextMorning(evening(config(4, 53, { diceRules: { priceControls: 9 } }), ['priceControls']));
      expect(crowd(floor).length).toBeGreaterThan(1);
      for (const c of crowd(floor)) for (const w of c.wants) expect(cardPrice(floor, c, w.fruit)).toBe(1);
      // the Price step: no unit price above the lowered card price is accepted
      const bid = until(pc, (x) => x.phase === 'bid' || x.day > 2);
      expect(bid.phase).toBe('bid');
      let checked = 0;
      bid.players.forEach((_, p) => {
        const mine = priceFruits(bid, p);
        if (!mine.length || bid.asks![p] !== null) return;
        const top = Object.fromEntries(mine.map((f) => [f, fruitPriceMax(bid, p, f)]));
        expect(validateFruitPrices(bid, p, top)).toBeNull();
        for (const f of mine) {
          const most = Math.max(...rowCustomers(bid).filter((c) => bid.placements!.some((x) => x.player === p && x.customer === c.id && x.fruit === f)).map((c) => cardPrice(bid, c, f)));
          expect(fruitPriceMax(bid, p, f)).toBe(most);
          expect(canSubmitPrices(bid, p, { ...top, [f]: most + 1 })).toMatch(/pays more than/);
          checked++;
        }
      });
      expect(checked).toBeGreaterThan(0);
    });
    it('the computers price inside it: a week of Price Controls days is played out, and no die is ever paid above the day\'s card price', () => {
      for (const n of [2, 4, 6]) {
        let s = structuredClone(newGame(config(n, 54 + n)));
        s.eventDeck = new Array<number>(6).fill(idx('priceControls'));
        let sales = 0;
        // what each customer pays for a die of each fruit today, noted while the stalls price (the row empties in the rush)
        const pays = new Map<string, number>();
        for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
          if (s.phase === 'bid') for (const c of rowCustomers(s)) for (const w of c.wants) pays.set(`${s.day}/${c.id}/${w.fruit}`, cardPrice(s, c, w.fruit));
          if (s.phase === 'reveal') {
            if (s.day > 1) expect(s.event).toMatchObject({ id: 'priceControls', priceAll: -1 });
            for (const r of s.results!.rush!) {
              const won = r.offers.find((o) => o.won);
              if (!won) continue;
              for (const f of FRUITS) {
                const sold = won.dice.filter((d) => d.fruit === f).length;
                if (!sold) continue;
                expect(won.unit?.[f]).toBeLessThanOrEqual(pays.get(`${s.day}/${r.customerId}/${f}`)!);
                if (s.day > 1) sales += sold;
              }
            }
          }
          s = step(s);
        }
        expect(s.phase).toBe('over');
        expect(sales).toBeGreaterThan(10);
      }
    });
    it('its words and its figure in the mode: a price cut on every card, no per-fruit limits', () => {
      setDiceMode(true);
      const e = diceEvent(DICE_RULES, EVENT_CARDS[idx('priceControls')]);
      expect(eventText(e)).toBe('Today every customer pays $1 less for each die (never below $1).');
      expect(newsChips(e)).toEqual([{ big: '−$1', small: 'From every customer', pay: 'customer' }]);
      expect(cardChips(e)).toEqual(newsChips(e));
    });
  });

  describe('Lorry Breakdown', () => {
    /** A day-1 evening with this market, and the Lorry Breakdown as tomorrow's event. */
    const eve = (rules?: DiceOverrides, events: EventId[] = ['strike'], day = 1): GameState => {
      const s = evening(config(3, 55, { diceRules: rules }), events, day);
      s.market = emptyStock(true);
      s.market.apple[5] = 2;      // showing 6
      s.market.watermelon[1] = 1; // showing 2
      s.market.grape[0] = 2;  // showing 1: gone by morning
      s.market.mango[4] = 3;      // Green, showing 5
      return s;
    };
    it('no lorry comes, and yesterday\'s unsold dice are still at the market, one step older', () => {
      const s = eve();
      const m = nextMorning(s);
      expect(m.event?.id).toBe('strike');
      expect(m.delivery).toEqual({});
      expect(m.deliveryUnripe).toBeNull();
      const want = emptyStock(true);
      want.apple[4] = 2; want.watermelon[0] = 1; want.mango[3] = 3;
      expect(m.market).toEqual(want);
      expect(noLorryLine(m)).toBe('6 dice from yesterday are still at the Wholesale Market, one step older.');
      // they are for sale at their age's price, and a stall can buy them
      expect(marketCost(m, 'apple', 4)).toBe(DICE_RULES.cost.apple.fresh);
      expect(marketCost(m, 'watermelon', 0)).toBe(DICE_RULES.cost.watermelon.notso);
      expect(marketCost(m, 'mango', 3)).toBe(DICE_RULES.cost.mango.unripe);
      const b = beginBuying(m);
      const p = activePlayer(b);
      expect(buyCost(b, p, 'apple', 4)).toBeGreaterThan(0);
      const bought = until(b, (x) => x.phase !== 'buy');
      expect(total(bought.market)).toBeLessThan(6);
      // the next night the lorry takes what is left away again, and the day after brings its own load
      const after = nextMorning(bought);
      expect(after.event?.id).not.toBe('strike');
      for (const f of FRUITS) expect(count(after.market, f)).toBe(after.delivery[f] ?? 0);
    });
    it('one step, whatever the night before did to the racks (Heatwave: two steps; Monsoon: one since PLAN-173)', () => {
      for (const [night, rack] of [['heatwave', 4], ['monsoon', 5], ['festival', 5]] as [EventId, number][]) {
        const s = eve(undefined, [night, 'strike'], 2);
        expect(s.event?.id).toBe(night);
        s.players[0].stock = emptyStock(true);
        s.players[0].stock.apple[5] = 1;
        const m = nextMorning(s);
        expect(m.event?.id).toBe('strike');
        expect(m.market.apple[4], night).toBe(2);
        expect(m.market.watermelon[0], night).toBe(1);
        expect(total(m.market), night).toBe(6);
        expect(m.players[0].stock.apple[rack - 1], night).toBe(1);
      }
    });
    it('on any other day the market is that day\'s delivery alone; with the switch off the breakdown leaves it empty; the older carry rule is as it was', () => {
      const other = nextMorning(eve(undefined, ['festival']));
      for (const f of FRUITS) expect(count(other.market, f)).toBe(other.delivery[f] ?? 0);
      const off = nextMorning(eve({ breakdownKeeps: false }));
      expect(off.event?.id).toBe('strike');
      expect(total(off.market)).toBe(0);
      expect(noLorryLine(off)).toBe('The Wholesale Market is empty today.');
      const carry = nextMorning(eve({ marketCarry: true }));
      expect(total(carry.market)).toBe(6);
      expect(noLorryLine(carry)).toBe('6 dice from yesterday are still at the Wholesale Market.');
      expect(noLorryLine(other)).toBeNull();
    });
    it('the computers cannot see it coming: tomorrow\'s event is drawn in the morning, and no decision changes with the decks or the seed', () => {
      let s = newGame(config(4, 56, { core: false, upgrades: true }));
      let seen = 0;
      for (let i = 0; i < 8000 && s.phase !== 'over'; i++) {
        expect(s.nextEvent).toBeNull();
        if (s.phase === 'buy' || s.phase === 'stall' || s.phase === 'bid') {
          const p = activePlayer(s);
          const t = structuredClone(s);
          t.eventDeck = [idx('strike'), ...[...t.eventDeck].reverse()];
          t.customerDeck = [...t.customerDeck].reverse();
          t.farmerDeck = [...t.farmerDeck].reverse();
          t.favourDeck = [...t.favourDeck].reverse();
          t.rng = (t.rng + 12345) >>> 0;
          if (s.phase === 'buy') expect(dicePurchase(t, p)).toEqual(dicePurchase(s, p));
          else expect(diceAction(t, p)).toEqual(diceAction(s, p));
          seen++;
        }
        s = step(s);
      }
      expect(seen).toBeGreaterThan(100);
    });
  });

  describe('the six cards played as printed', () => {
    /** Day 2 with this event, and the same day with one that changes neither the lorry nor a price. */
    const day2 = (n: number, id: EventId): { e: GameState; plain: GameState; card: NonNullable<GameState['nextFarmer']> } => {
      const eve = evening(config(n, 57 + n), [id]);
      const plainEve = evening(config(n, 57 + n), ['pasarMalam']);
      return { e: nextMorning(eve), plain: nextMorning(plainEve), card: eve.nextFarmer! };
    };
    const prices = (s: GameState) => crowd(s).filter((c) => !c.guest).flatMap((c) => c.wants.map((w) => [c.name, w.fruit, cardPrice(s, c, w.fruit)] as [string, FruitId, number]));
    const priced = (e: GameState, plain: GameState, change: (f: FruitId) => number) => {
      const was = prices(plain);
      expect(was.length).toBeGreaterThan(0);
      expect(prices(e)).toEqual(was.map(([name, f, x]) => [name, f, Math.max(1, x + change(f))]));
    };
    /** The mode's load of a fruit from the card's printed number and the event's extra: one more die when any came. */
    const load = (f: FruitId, printed: number) => (printed > 0 ? printed + DICE_RULES.supplyShift[f] : 0);
    for (const n of [2, 4, 5]) {
      it(`${n} stalls: Durian Season, Grape Glut, Apple Blight, Good Harvest, Bad Harvest, Mango Windfall`, () => {
        const durian = day2(n, 'durian');
        expect(durian.e.event?.id).toBe('durian');
        expect(durian.e.delivery).toEqual(durian.plain.delivery);
        for (const f of FRUITS) durian.e.market[f].forEach((_, pos) => expect(marketCost(durian.e, f, pos)).toBe(Math.max(DICE_RULES.minCost, marketCost(durian.plain, f, pos) - 1)));
        priced(durian.e, durian.plain, () => -1);

        const glut = day2(n, 'glut');
        for (const f of FRUITS) expect(glut.e.delivery[f] ?? 0).toBe(load(f, printedSupply(glut.card, f, n) + (f === 'grape' ? Math.ceil(n / 2) : 0)));
        expect(glut.e.delivery.grape).toBeGreaterThan(glut.plain.delivery.grape ?? 0);
        glut.e.market.grape.forEach((_, pos) => expect(marketCost(glut.e, 'grape', pos)).toBe(Math.max(DICE_RULES.minCost, marketCost(glut.plain, 'grape', pos) - 1)));
        expect(marketCost(glut.e, 'apple', 5)).toBe(marketCost(glut.plain, 'apple', 5));
        priced(glut.e, glut.plain, (f) => (f === 'grape' ? -1 : 0));

        const blight = day2(n, 'blight');
        expect(blight.e.delivery.apple).toBeUndefined();
        expect(count(blight.e.market, 'apple')).toBe(0);
        for (const f of FRUITS) if (f !== 'apple') expect(blight.e.delivery[f]).toBe(blight.plain.delivery[f]);
        priced(blight.e, blight.plain, (f) => (f === 'apple' ? 2 : 0));

        const good = day2(n, 'goodHarvest');
        for (const f of FRUITS) expect(good.e.delivery[f] ?? 0).toBe(load(f, printedSupply(good.card, f, n) + Math.ceil(n / 4)));
        priced(good.e, good.plain, () => -1);

        const bad = day2(n, 'badHarvest');
        for (const f of FRUITS) expect(bad.e.delivery[f] ?? 0).toBe(load(f, Math.ceil(printedSupply(bad.card, f, n) / 2)));
        expect(total(bad.e.market)).toBeLessThan(total(bad.plain.market));
        priced(bad.e, bad.plain, () => 1);

        const wind = day2(n, 'mangoWindfall');
        const extra = Math.ceil(n / 2);
        expect(wind.e.delivery.mango).toBe(load('mango', printedSupply(wind.card, 'mango', n) + extra));
        // the extra mangoes are ripe (Fresh, showing 3); the lorry's own are Green as ever
        if (wind.e.deliveryUnripe === 'mango') {
          expect(wind.e.deliveryRipe).toEqual({ mango: extra });
          expect(wind.e.market.mango[2]).toBe(extra);
          expect(wind.e.market.mango[4]).toBe(wind.e.delivery.mango! - extra);
        }
        priced(wind.e, wind.plain, (f) => (f === 'mango' ? -2 : 0));
      });
    }
  });

  describe('words', () => {
    it('all 20 events have the mode\'s own words where the standard card speaks of pieces, crates, shelves or standard prices', () => {
      setDiceMode(true);
      for (const card of EVENT_CARDS) {
        const text = eventText(diceEvent(DICE_RULES, card));
        expect(text, card.id).not.toMatch(/piece|crate|shelf|top price|limit shown|holds 5|Fruit already/i);
        expect(text.length, card.id).toBeGreaterThan(20);
      }
      for (const id of NINE) expect(DICE_EVENT_TEXT[id], id).toBeTruthy();
      setDiceMode(false);
      for (const card of EVENT_CARDS) expect(eventText(card)).toBe(card.text);
    });
    it('the five guest events state what the guest pays in the mode, as the guest\'s card does', () => {
      setDiceMode(true);
      const pay = DICE_RULES.guestPay;
      expect(pay).toEqual({ grape: 7, watermelon: 8, apple: 8, mango: 12 }); // PLAN-151: $2 more than PLAN-149's
      const guests = EVENT_CARDS.filter((e) => e.extra);
      expect(guests.map((e) => e.id).sort()).toEqual(['bakeOff', 'hotel', 'kenduri', 'mangoCraze', 'superfood']);
      for (const card of guests) {
        const text = eventText(card);
        const s = structuredClone(newGame(config(3, 1)));
        s.event = card;
        const guest = eventGuest(s)!;
        for (const w of guest.wants) {
          expect(w.max, `${card.id} ${w.fruit}`).toBe(pay[w.fruit]);
          expect(text, card.id).toContain(`$${pay[w.fruit]}`);
        }
        // none of the standard card's prices is left in the words
        for (const w of card.extra!.wants) if (!guest.wants.some((x) => x.max === w.max)) expect(text, card.id).not.toContain(`$${w.max}`);
      }
      expect(eventText(EVENT_CARDS[idx('superfood')])).toBe('Customers pay $1 more for each grape. Guest: the Gym Club wants 2 grapes, Fresh or Okay, and pays up to $7 for each.');
      expect(eventText(EVENT_CARDS[idx('mangoCraze')])).toBe('Customers pay $1 more for each mango. Guest: the Influencer wants 1 Fresh mango and pays up to $12. Only from Day 3.');
      expect(eventText(EVENT_CARDS[idx('hotel')])).toBe('Guest: the Hotel Chef wants 1 apple ($8), 1 watermelon ($8) and 1 grape ($7), Fresh or Okay.');
      expect(eventText(EVENT_CARDS[idx('kenduri')])).toBe('Guest: the Wedding Caterer wants 3 watermelons, Fresh or Okay, and pays up to $8 for each.');
      expect(eventText(EVENT_CARDS[idx('bakeOff')])).toBe('Customers pay $1 more for each apple. Guest: the Bakery wants 2 apples, Fresh or Okay, and pays up to $8 for each.');
    });
    it('Lorry Breakdown says what the market holds', () => {
      setDiceMode(true);
      expect(eventText(EVENT_CARDS[idx('strike')])).toBe('No lorry today. The dice nobody bought yesterday are still at the Wholesale Market, one step older.');
    });
  });
});
