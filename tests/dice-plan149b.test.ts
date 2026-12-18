// PLAN-149, favour cards, perks and upgrades in a Dice Market: Scout is back in the favour deck and the computers
// play it; a rival's favour cards are secret in every view; Sharp Ears looks at two walk-ins an evening; the Premium
// Display pays for the first Fresh die of a customer; the computers choose upgrades by what they add in stars.
// Each rule has a switch or a number in DICE_RULES (DICE_BEFORE_149B turns this step back; tests/dice-plan149.test.ts
// pins that the mode then plays the game it played before).
import { afterEach, describe, expect, it } from 'vitest';
import { DICE_AI, diceUpgradeStars, aiActFor, aiStep, diceAction, dicePool, diceUpgrade, diceUpgradeWorth, pickUpgrade } from '../src/engine/ai';
import { FAVOURS, FRUITS, UPGRADES, prefOf, type FavourId, type FruitId, type UpgradeId } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_149A, DICE_BEFORE_149B, DICE_BEFORE_151, DICE_NO_FAVOURS, DICE_PREMIUM_DEAR, DICE_RULES, FAVOUR_BACK, activePlayer, beginBuying, buyUpgrade, canPlayFavour, canUpgrade, cardVp,
  customerCards, diceFavourOut, diceRules, emptyStock, endBuyTurn, eveningOpen, finishReveal, maxAsk, newGame, offerAt, passOffer, placeDie, playFavour, publicView,
  servingCustomers, submitPrices, upgradeCost,
  type Customer, type DiceOverrides, type FruitPrices, type GameConfig, type GameState,
} from '../src/engine/game';
import { DICE_TRAIT_TEXT, DICE_UPGRADE_TEXT, diceExtrasWords, diceFavourWords, upgradeFigure, upgradePrice, upgradeText } from '../src/ui/diceWords';
import { setDiceMode } from '../src/ui/diceMode';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: (['normal', 'hard', 'easy'] as const)[i % 3], avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: false, street: false, pulse: false, seed, dice: true, ...over,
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
/** Plays a game to its end with the computers, keeping every state it passes through. */
const states = (c: GameConfig): GameState[] => {
  let s = newGame(c);
  const out = [s];
  for (let i = 0; i < 8000 && s.phase !== 'over'; i++) { s = step(s); out.push(s); }
  return out;
};
const until = (s: GameState, stop: (s: GameState) => boolean): GameState => { for (let i = 0; i < 8000 && !stop(s); i++) s = step(s); if (!stop(s)) throw new Error('never got there'); return s; };
const backKey = (wants: { fruit: FruitId }[]): string => FRUITS.filter((f) => wants.some((w) => w.fruit === f)).join('+');
const REAL: FavourId[] = ['gossip', 'freeFruit', 'priority', 'scout', 'fridge'];
const text = (x: unknown): string => JSON.stringify(x);

type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
function customer(c: GameConfig, id: number, name: string, n: number, walkIn = false): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card), ...(walkIn ? { walkIn: true, seenBy: Array.from({ length: n }, (_, i) => i) } : {}) };
}
/** A day-1 table at the Offer step: these customers in the row (ids 101, 102, ...), these dice on the racks, buying
 *  order 0, 1, ... and no event. Nobody buys. */
function table(names: string[], racks: Dice[], over: Partial<GameConfig> = {}, tweak?: (s: GameState) => void): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, { core: true, upgrades: false, ...over }))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, names[0], n);
  s.queue = names.slice(1).map((nm, i) => customer(s.config, 102 + i, nm, n, true));
  s.players.forEach((pl) => { pl.trait = null; pl.favours = []; pl.cash = 10; });
  racks.forEach((r, p) => setRack(s, p, r));
  tweak?.(s);
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
type Put = [number, FruitId, number];
function offer(s: GameState, plan: Record<number, Put[]>): GameState {
  const left: Record<number, Put[]> = Object.fromEntries(Object.entries(plan).map(([p, list]) => [p, [...list]]));
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const next = left[p]?.shift();
    s = next ? placeDie(s, p, next[0], next[1], next[2] - 1) : passOffer(s, p);
  }
  return s;
}
function price(s: GameState, prices: Record<number, FruitPrices>): GameState {
  for (const [p, list] of Object.entries(prices)) s = submitPrices(s, Number(p), list);
  return s;
}

afterEach(() => { setDiceMode(false); });

describe('PLAN-149: the switches of the favour, perk and upgrade step', () => {
  it('are on in the game, and one set of replacements turns them back', () => {
    // PLAN-182 retired Scout (DICE_BEFORE_182 brings it back)
    expect(DICE_RULES).toMatchObject({ scout: false, hiddenFavours: true, earPeeks: 2, premiumFirst: true, premiumCost: 5, premiumAsk: 1 });
    expect({ ...DICE_RULES, ...DICE_BEFORE_182, ...DICE_BEFORE_183 }).toMatchObject({ scout: true });
    expect(diceRules(config(3, 1, { diceRules: DICE_BEFORE_149B }))).toEqual({ ...DICE_RULES, ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, scout: false, hiddenFavours: false, earPeeks: 1, premiumFirst: false });
    expect(DICE_PREMIUM_DEAR).toEqual({ premiumFirst: false, premiumCost: 7 });
    // nothing the brief did not name: the other upgrades' costs and the favour hand are as they were
    expect([UPGRADES.juicebar.cost, UPGRADES.barrow.cost, UPGRADES.premium.cost, UPGRADES.ripening.cost]).toEqual([6, 6, 5, 4]);
  });
});

describe('PLAN-149: Scout is back in the favour deck', () => {
  const cards = (s: GameState): FavourId[] => [...s.favourDeck, ...s.players.flatMap((p) => p.favours)];
  it('the deck has 10 cards, two of each kind but Favoured Trade', () => {
    expect(DICE_NO_FAVOURS).toEqual(['favouredTrade']);
    for (const n of [2, 3, 4, 5, 6]) {
      const s = newGame(config(n, 11));
      const all = cards(s).sort();
      expect(all).toEqual(['freeFruit', 'freeFruit', 'fridge', 'fridge', 'gossip', 'gossip', 'priority', 'priority', 'scout', 'scout']);
    }
  });
  it('Scout stays out with the switch off, and with walk-ins face up from the morning (it would have nothing to look at)', () => {
    // PLAN-182 retired Scout: out of today's deck, back with DICE_BEFORE_182
    expect(diceFavourOut(DICE_RULES)).toEqual(['favouredTrade', 'scout']);
    expect(diceFavourOut({ ...DICE_RULES, ...DICE_BEFORE_182, ...DICE_BEFORE_183 })).toEqual(['favouredTrade']);
    for (const rules of [{ scout: false }, { walkInsDown: false }] as DiceOverrides[]) {
      expect(diceFavourOut(diceRules(config(3, 1, { diceRules: rules })))).toEqual(['favouredTrade', 'scout']);
      for (const s of states(config(4, 5, { diceRules: rules }))) expect(cards(s)).not.toContain('scout');
    }
  });
  it('through whole games no Favoured Trade ever appears, and never more than two of a card are about', () => {
    for (const [n, seed] of [[2, 3], [4, 9], [6, 2]]) {
      let scouts = 0;
      for (const s of states(config(n, seed))) {
        const all = cards(s);
        expect(all).not.toContain('favouredTrade');
        for (const id of REAL) expect(all.filter((x) => x === id).length).toBeLessThanOrEqual(2);
        scouts = Math.max(scouts, all.filter((x) => x === 'scout').length);
      }
      expect(scouts).toBe(2);
    }
  });
  it('a stall plays it on its buying turn: it alone sees that walk-in\'s front, and everyone sees the card was played', () => {
    // Seed 22 (21 before PLAN-153 changed how the computers buy, and so the Day 2 this game reaches).
    const s = structuredClone(until(newGame(config(4, 22)), (x) => x.phase === 'buy' && x.day === 2));
    const p = activePlayer(s);
    s.players[p].favours = ['scout'];
    const down = s.queue.filter((c) => c.walkIn && !c.seenBy?.includes(p));
    expect(down.length).toBeGreaterThan(0);
    const target = down[down.length - 1];
    // a rival who has not been shown this walk-in either (Sharp Ears looks at the first ones in the queue)
    const rival = s.players.findIndex((_, i) => i !== p && !target.seenBy?.includes(i));
    expect(rival).toBeGreaterThanOrEqual(0);
    // before: its view holds the back only
    const before = publicView(s, p).queue.find((c) => c.id === target.id)!;
    expect(before.name).toBe('');
    expect(before.wants.every((w) => w.qty === 0 && w.max === 0)).toBe(true);
    expect(canPlayFavour(s, p, 0)).toBeNull();
    expect(canPlayFavour(s, rival, 0)).not.toBeNull();
    expect(() => playFavour(s, p, 0)).toThrow(/Pick a walk-in/);
    const after = playFavour(s, p, 0, { customer: target.id });
    expect(after.players[p].favours).toEqual([]);
    expect(after.log[after.log.length - 1]).toBe(`${s.players[p].name} played Scout`);
    expect(after.queue.find((c) => c.id === target.id)!.seenBy).toContain(p);
    const mine = publicView(after, p).queue.find((c) => c.id === target.id)!;
    expect(mine.name).toBe(target.name);
    expect(mine.wants).toEqual(target.wants);
    const theirs = publicView(after, rival).queue.find((c) => c.id === target.id)!;
    expect(theirs.name).toBe('');
    expect(text(publicView(after, rival))).not.toContain(`"name":"${target.name}"`);
    // the same walk-in cannot be looked at twice, and with every walk-in seen the card cannot be played
    const again = structuredClone(after);
    again.players[p].favours = ['scout'];
    expect(() => playFavour(again, p, 0, { customer: target.id })).toThrow(/Pick a walk-in/);
    for (const c of again.queue) c.seenBy = [...new Set([...(c.seenBy ?? []), p])];
    expect(canPlayFavour(again, p, 0)).toMatch(/No walk-ins left/);
  });
});

describe('PLAN-149: the computers play Scout from their own view', () => {
  /** What stall `p` did in one step, without the front a Scout showed it. */
  const did = (was: GameState, now: GameState, p: number): string => {
    const looked = now.queue.filter((c) => c.seenBy?.includes(p) && !was.queue.find((q) => q.id === c.id)?.seenBy?.includes(p)).map((c) => c.id);
    return text({ looked, hand: now.players[p].favours, rack: now.players[p].stock, cash: now.players[p].cash, turn: now.turn, phase: now.phase, market: now.market });
  };
  /** The same state with every walk-in still face down for `p` exchanged for another card of the deck with the same
   *  back, where the deck has one. Returns null when no card could be exchanged. */
  const otherFronts = (s: GameState, p: number): GameState | null => {
    const t = structuredClone(s);
    const all = customerCards(t.config);
    let swapped = 0;
    t.queue = t.queue.map((c) => {
      if (!c.walkIn || c.seenBy?.includes(p)) return c;
      const at = t.customerDeck.findIndex((i) => all[i].name !== c.name && backKey(all[i].wants) === backKey(c.wants));
      if (at < 0) return c;
      const card = all[t.customerDeck[at]];
      t.customerDeck[at] = all.findIndex((x) => x.name === c.name);
      swapped++;
      const wants = card.wants.map((w) => ({ ...w }));
      return { id: c.id, name: card.name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(card.name), vp: cardVp(diceRules(t.config), card), walkIn: true, seenBy: c.seenBy };
    });
    return swapped ? t : null;
  };
  it('with Scout in hand, what a computer does does not depend on the fronts of the walk-ins it has not seen', () => {
    let twins = 0, played = 0, kept = 0;
    for (const [n, seed] of [[2, 4], [4, 8], [6, 15]]) {
      for (const s of states(config(n, seed))) {
        if (s.phase !== 'buy') continue;
        const p = activePlayer(s);
        const a = structuredClone(s);
        a.players[p].favours = ['scout'];
        const b = otherFronts(a, p);
        if (!b) continue;
        twins++;
        const na = aiActFor(a, p)!;
        const nb = aiActFor(b, p)!;
        expect(did(b, nb, p)).toBe(did(a, na, p));
        if (na.players[p].favours.length === 0) played++; else kept++;
      }
    }
    expect(twins).toBeGreaterThan(40);
    // it is a choice: sometimes it looks, sometimes it keeps the card
    expect(played).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(0);
  });
  it('a Scout it plays is a legal play on a walk-in still face down for it, with dice still to buy (or a full hand)', () => {
    let plays = 0;
    for (const [n, seed] of [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [4, 6], [2, 7], [6, 8]]) {
      const all = states(config(n, seed));
      for (let i = 1; i < all.length; i++) {
        const was = all[i - 1], now = all[i];
        if (now.log.length <= was.log.length || !/ played Scout$/.test(now.log[now.log.length - 1])) continue;
        plays++;
        expect(was.phase).toBe('buy');
        const p = activePlayer(was);
        const looked = now.queue.filter((c) => c.seenBy?.includes(p) && !was.queue.find((q) => q.id === c.id)?.seenBy?.includes(p));
        expect(looked.length).toBe(1);
        expect(looked[0].walkIn).toBe(true);
        expect(now.players[p].favours.length).toBe(was.players[p].favours.length - 1);
      }
    }
    expect(plays).toBeGreaterThan(0);
  });
  it('Normal and Hard keep it when a look could not change what they buy; Easy looks at once', () => {
    const s = structuredClone(until(newGame(config(3, 22)), (x) => x.phase === 'buy' && x.day === 2));
    const p = activePlayer(s);
    s.players[p].favours = ['scout'];
    // no dice left to buy today: nothing for the look to change
    s.players[p].boughtToday = 99;
    for (const level of ['normal', 'hard', 'easy'] as const) {
      s.players[p].level = level;
      expect(aiActFor(s, p)!.players[p].favours).toEqual(['scout']);
    }
    s.players[p].boughtToday = 0;
    s.players[p].level = 'easy';
    expect(aiActFor(s, p)!.players[p].favours).toEqual([]);
    // every walk-in already seen: the card cannot be played, and the computer buys or ends its turn
    for (const c of s.queue) c.seenBy = [p];
    expect(aiActFor(s, p)!.players[p].favours).toEqual(['scout']);
    expect(DICE_AI.scoutChange).toBeGreaterThan(0);
    expect(dicePool(publicView(s, p)).length).toBeGreaterThan(0);
  });
});

describe('PLAN-149: a rival\'s favour cards are secret in every view', () => {
  /** The same state with the favour cards of every stall but `seat`, and the deck, dealt out again in another order
   *  (every hand and the deck keep their size). */
  const redeal = (s: GameState, seat: number): { t: GameState; moved: boolean } => {
    const t = structuredClone(s);
    const rivals = t.players.map((_, i) => i).filter((i) => i !== seat);
    const pile = [...rivals.flatMap((i) => t.players[i].favours), ...t.favourDeck].reverse();
    let moved = false;
    for (const i of rivals) {
      const hand = pile.splice(0, t.players[i].favours.length);
      if (text(hand) !== text(t.players[i].favours)) moved = true;
      t.players[i].favours = hand;
    }
    t.favourDeck = pile;
    return { t, moved };
  };
  it('a view holds how many cards each rival has, never which: redealing the rivals\' hands and the deck leaves it the same', () => {
    let held = 0, moved = 0, won = 0;
    for (const [n, seed] of [[2, 6], [3, 13], [4, 9], [6, 2]]) {
      for (const s of states(config(n, seed))) {
        for (let seat = 0; seat < n; seat++) {
          const v = publicView(s, seat, true);
          expect(v.players[seat].favours).toEqual(s.players[seat].favours);
          s.players.forEach((pl, i) => {
            if (i === seat) return;
            expect(v.players[i].favours).toEqual(pl.favours.map(() => FAVOUR_BACK));
            held += pl.favours.length;
          });
          for (const f of v.results?.favours ?? []) if (f.player !== seat) { expect(f.favour).toBe(FAVOUR_BACK); won++; }
          const twin = redeal(s, seat);
          if (twin.moved) moved++;
          expect(text(publicView(twin.t, seat, true))).toBe(text(v));
          expect(text(publicView(twin.t, seat))).toBe(text(publicView(s, seat)));
        }
      }
    }
    expect(held).toBeGreaterThan(500);
    expect(moved).toBeGreaterThan(200);
    expect(won).toBeGreaterThan(10);
  });
  it('at two stalls the view\'s deck list does not give the rival\'s hand away', () => {
    const s = structuredClone(until(newGame(config(2, 6)), (x) => x.phase === 'buy' && x.day === 3));
    s.players[1].favours = ['scout', 'fridge'];
    s.favourDeck = s.favourDeck.filter((f, i, all) => !(f === 'scout' && all.indexOf(f) === i));
    const a = publicView(s, 0);
    const t = structuredClone(s);
    t.players[1].favours = ['gossip', 'freeFruit'];
    t.favourDeck = [...s.favourDeck.filter((f, i, all) => !((f === 'gossip' || f === 'freeFruit') && all.indexOf(f) === i)), 'scout', 'fridge'];
    // the same cards are out of this stall's sight in both: in the rival's hand or in the deck
    expect([...t.favourDeck, ...t.players[1].favours].sort()).toEqual([...s.favourDeck, ...s.players[1].favours].sort());
    expect(text(publicView(t, 0))).toBe(text(a));
    expect(a.players[1].favours).toEqual([FAVOUR_BACK, FAVOUR_BACK]);
  });
  it('with the switch off the hands stand in every view, as before', () => {
    const s = structuredClone(until(newGame(config(3, 13, { diceRules: { hiddenFavours: false } })), (x) => x.phase === 'buy' && x.day === 3));
    s.players[1].favours = ['gossip', 'fridge'];
    expect(publicView(s, 0).players[1].favours).toEqual(['gossip', 'fridge']);
  });
  it('the standard game\'s view is not touched (the online room hides hands itself)', () => {
    const c: GameConfig = { ...config(3, 13), dice: undefined };
    const s = structuredClone(until(newGame(c), (x) => x.phase === 'buy' && x.day === 2));
    s.players[1].favours = ['gossip', 'fridge'];
    expect(publicView(s, 0).players[1].favours).toEqual(['gossip', 'fridge']);
  });
  it('a computer decides the same whatever cards its rivals hold (hands of the same size)', () => {
    const other = (id: FavourId, k: number): FavourId => REAL[(REAL.indexOf(id) + 1 + (k % 4)) % REAL.length];
    let checked = 0, differ = 0;
    for (const [n, seed] of [[2, 6], [4, 9], [6, 2]]) {
      for (const s of states(config(n, seed))) {
        if (s.phase === 'morning' || s.phase === 'reveal' || s.phase === 'over') continue;
        const seats = s.phase === 'evening' ? s.order.filter((p) => eveningOpen(s, p)).slice(0, 1)
          : s.phase === 'bid' ? s.players.map((_, i) => i).filter((i) => s.asks?.[i] === null)
          : [activePlayer(s)];
        for (const p of seats) {
          const t = structuredClone(s);
          let changed = false;
          t.players.forEach((pl, i) => {
            if (i === p || !pl.favours.length) return;
            pl.favours = pl.favours.map((id, k) => other(id, k + i));
            changed = true;
          });
          if (!changed) continue;
          differ++;
          if (s.phase === 'stall' || s.phase === 'bid') {
            expect(diceAction(t, p)).toEqual(diceAction(s, p));
          } else {
            const na = aiActFor(s, p)!, nb = aiActFor(t, p)!;
            // what it did, as it sees it afterwards: its own view of the next state (but for the list of favour cards
            // out of its sight, which this test changed by putting other cards in its rivals' hands)
            const seen = (x: GameState) => text({ ...publicView(x, p, true), favourDeck: [] });
            expect(seen(nb)).toBe(seen(na));
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(differ).toBe(checked);
  });
});

describe('PLAN-149: Sharp Ears looks at two of tomorrow\'s walk-ins each evening', () => {
  /** Day 1's evening as it opens for a Sharp Ears stall in seat 0: how many of tomorrow's walk-ins it has seen, and
   *  how many there are. Null when no evening was held (nobody had anything to decide). */
  const peeked = (c: GameConfig): { seen: number; walkIns: number; first: boolean } | null => {
    const players = c.players.map((pl, i) => (i === 0 ? { ...pl, avatar: '🦜' } : pl));
    const reveal = until(newGame({ ...c, players }), (x) => x.phase === 'reveal' && x.day === 1);
    expect(reveal.players[0].trait).toBe('earful');
    const eve = finishReveal(reveal);
    if (eve.phase !== 'evening') return null;
    const seen = eve.queue.map((q) => !!q.seenBy?.includes(0));
    // the ones it looked at are the first in the queue
    return { seen: seen.filter(Boolean).length, walkIns: eve.queue.length, first: seen.every((x, i) => x === (i < seen.filter(Boolean).length)) };
  };
  it('two in a Dice Market, one with the old number, one in the standard game', () => {
    const got = { now: 0, before: 0, standard: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const now = peeked(config(4, seed));
      if (now) { expect(now.seen).toBe(Math.min(2, now.walkIns)); expect(now.first).toBe(true); if (now.walkIns >= 2) got.now++; }
      const before = peeked(config(4, seed, { diceRules: { earPeeks: 1 } }));
      if (before) { expect(before.seen).toBe(Math.min(1, before.walkIns)); got.before++; }
      const standard = peeked({ ...config(4, seed), dice: undefined, days: 10 });
      if (standard) { expect(standard.seen).toBe(Math.min(1, standard.walkIns)); got.standard++; }
    }
    expect(got.now).toBeGreaterThan(3);
    expect(got.before).toBeGreaterThan(3);
    expect(got.standard).toBeGreaterThan(3);
  });
  it('a rival\'s view does not show what Sharp Ears saw', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const players = config(4, seed).players.map((pl, i) => (i === 0 ? { ...pl, avatar: '🦜' } : pl));
      const eve = finishReveal(until(newGame({ ...config(4, seed), players }), (x) => x.phase === 'reveal' && x.day === 1));
      if (eve.phase !== 'evening') continue;
      for (const c of publicView(eve, 1).queue) if (c.walkIn && !c.seenBy?.includes(1)) expect(c.name).toBe('');
    }
  });
  it('the perk says so in the mode, and the standard words are as they were', () => {
    expect(DICE_TRAIT_TEXT.earful).toBe('Each evening, look at 2 of tomorrow\'s walk-ins. Once a day, a walk-in you have seen tips you $2 when you sell to them ($1 at 2 stalls).');
  });
});

describe('PLAN-149: the Premium Display pays for the first Fresh die of each customer', () => {
  // Aisyah: Everyday, 3 watermelons $5. Aiman: Everyday, 3 apples $4. A watermelon die showing 3 is Fresh (rules 21,
  // PLAN-171: a watermelon die shows 3 to 1).
  const make = (rules: DiceOverrides | undefined, upgrade = true) => offer(
    table(['Aisyah', 'Aiman'], [{ watermelon: [3, 3, 3], apple: [6, 5, 2] }, {}], { diceRules: { ...DICE_BEFORE_151, ...rules } }, (x) => { if (upgrade) x.players[0].upgrades = ['premium']; }), // PLAN-150's card prices
    { 0: [[101, 'watermelon', 3], [101, 'watermelon', 3], [101, 'watermelon', 3], [102, 'apple', 6], [102, 'apple', 5], [102, 'apple', 2]] },
  );
  it('$1 for the customer however many Fresh dice they buy; $1 for each customer', () => {
    const s = make(undefined);
    expect(offerAt(s, 0, 101, { watermelon: 5, apple: 4 })).toMatchObject({ ask: 15, premium: 1, complete: true });
    expect(offerAt(s, 0, 102, { watermelon: 5, apple: 4 })).toMatchObject({ ask: 12, premium: 1, complete: true });
    const sold = price(s, { 0: { watermelon: 5, apple: 4 } });
    expect(sold.results!.rush!.map((r) => [r.paid, r.premium])).toEqual([[15, 1], [12, 1]]);
    expect(sold.players[0].cash).toBe(10 + 15 + 12 + 2);
    // without the upgrade nothing is added
    expect(price(make(undefined, false), { 0: { watermelon: 5, apple: 4 } }).players[0].cash).toBe(10 + 15 + 12);
  });
  it('with the switch off it pays for every Fresh die, as before', () => {
    const s = make({ premiumFirst: false });
    expect(offerAt(s, 0, 101, { watermelon: 5, apple: 4 }).premium).toBe(3);
    expect(offerAt(s, 0, 102, { watermelon: 5, apple: 4 }).premium).toBe(2);
    expect(price(s, { 0: { watermelon: 5, apple: 4 } }).players[0].cash).toBe(10 + 15 + 12 + 5);
  });
  it('no Fresh die, no bonus; a die too dear for the customer earns none', () => {
    const s = offer(table(['Aiman'], [{ apple: [2, 2, 1] }, {}], {}, (x) => { x.players[0].upgrades = ['premium']; }), { 0: [[101, 'apple', 2], [101, 'apple', 2]] });
    expect(offerAt(s, 0, 101, { apple: 4 }).premium).toBe(0);
    const dear = make(undefined);
    expect(offerAt(dear, 0, 101, { watermelon: 6, apple: 4 })).toMatchObject({ dice: [], premium: 0 });
  });
  it('one price per customer (`fruitPricing` off): the most it may ask rises by $1, not by $1 a die', () => {
    const s = make({ fruitPricing: false });
    expect(maxAsk(s, 0, 101)).toBe(15 + 1);
    expect(maxAsk(make({ fruitPricing: false, premiumFirst: false }), 0, 101)).toBe(15 + 3);
    expect(maxAsk(make({ fruitPricing: false }, false), 0, 101)).toBe(15);
  });
  it('never from a guest', () => {
    const s = table(['Aisyah'], [{ watermelon: [3, 3, 3, 3] }, {}], {}, (x) => { x.event = { id: 'kenduri', title: 'Kenduri', icon: '', text: '', extra: { name: 'Wedding Caterer', wants: [{ fruit: 'watermelon', qty: 3, max: 8, fixed: true }] } }; x.players[0].upgrades = ['premium']; });
    const guest = servingCustomers(s).find((c) => c.guest)!;
    const put = offer(s, { 0: [[guest.id, 'watermelon', 3], [101, 'watermelon', 3]] });
    expect(offerAt(put, 0, guest.id, { watermelon: 5 }).premium).toBe(0);
    expect(offerAt(put, 0, 101, { watermelon: 5 }).premium).toBe(1);
  });
  it('what it costs to build is the mode\'s own number: $5 by the rule, $7 in the other choice; the standard game\'s card is not touched', () => {
    expect(upgradeCost(config(3, 1), 'premium')).toBe(5);
    expect(upgradeCost(config(3, 1, { diceRules: DICE_PREMIUM_DEAR }), 'premium')).toBe(7);
    expect(upgradeCost({ ...config(3, 1, { diceRules: DICE_PREMIUM_DEAR }), dice: undefined }, 'premium')).toBe(UPGRADES.premium.cost);
    for (const u of ['juicebar', 'barrow', 'ripening'] as UpgradeId[]) expect(upgradeCost(config(3, 1, { diceRules: DICE_PREMIUM_DEAR }), u)).toBe(UPGRADES[u].cost);
    // on an upgrade evening: $6 in hand builds it at $5 and not at $7; the price paid is the mode's
    for (const [rules, cost] of [[undefined, 5], [DICE_PREMIUM_DEAR, 7]] as [DiceOverrides | undefined, number][]) {
      const eve = structuredClone(until(newGame(config(3, 2, rules ? { diceRules: rules } : {})), (x) => x.phase === 'reveal' && x.day === 3));
      eve.players.forEach((pl) => { pl.cash = 6; pl.favours = []; pl.kind = 'human'; });
      const s = finishReveal(eve);
      expect(s.phase).toBe('evening');
      expect(canUpgrade(s, 0, 'premium')).toBe(cost === 5 ? null : 'Not enough cash');
      const rich = structuredClone(s);
      rich.players[0].cash = 20;
      const built = buyUpgrade(rich, 0, 'premium');
      expect(built.players[0].cash).toBe(20 - cost);
      expect(built.players[0].upgrades).toEqual(['premium']);
    }
  });
  it('the card says what the rule is', () => {
    // PLAN-182: with the payoff line of the Fresh pair
    expect(DICE_UPGRADE_TEXT.premium).toBe('+$1 on top of your price for the first Fresh die each customer buys from you. Never from a guest. With a Cold Room: every Fresh die.');
    expect(diceExtrasWords()).toMatch(/pays \$1 extra for the first Fresh die a customer buys from you \(never from a guest\)/);
    setDiceMode(true);
    expect(upgradeText('premium')).toBe(DICE_UPGRADE_TEXT.premium);
    expect(upgradePrice('premium')).toBe(DICE_RULES.premiumCost);
    expect(upgradeFigure('premium')).toEqual({ big: '+$1', small: 'First Fresh die of a customer' });
    // PLAN-182 (colours): the Juice Bar's card has a figure of its own now
    expect(upgradeFigure('juicebar')).toEqual({ big: '+$1', small: 'Each Bargain, Okay or Soft die' });
    setDiceMode(false);
    expect(upgradeText('premium')).toBe(UPGRADES.premium.text);
    expect(upgradePrice('premium')).toBe(UPGRADES.premium.cost);
    expect(upgradeFigure('premium')).toBeUndefined();
  });
});

describe('PLAN-149: the computers choose upgrades by what they add in stars', () => {
  /** An upgrade evening (day 3 or 6) with stall 0 holding this cash, as it opens. */
  const evening = (n: number, seed: number, day: number, cash: number, over: Partial<GameConfig> = {}): GameState => {
    const eve = structuredClone(until(newGame(config(n, seed, over)), (x) => x.phase === 'reveal' && x.day === day));
    eve.players.forEach((pl) => { pl.favours = []; pl.level = 'normal'; pl.kind = 'human'; });
    eve.players[0].cash = cash;
    const s = finishReveal(eve);
    expect(s.phase).toBe('evening');
    return s;
  };
  it('the table: stars a build on Day 3 adds, by upgrade, as measured', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const u of ['juicebar', 'barrow', 'premium', 'ripening'] as const) expect(diceUpgradeStars(n)[u]).toBeGreaterThan(0);
    expect(DICE_AI.upgradeKeep).toBe(6);
  });
  it('an upgrade is worth its stars for the days left, less its cost at the rule\'s own rate ($10 a star)', () => {
    const s = evening(4, 3, 3, 30);
    const v = publicView(s, 0, true);
    for (const u of ['juicebar', 'barrow', 'premium', 'ripening'] as const) {
      expect(diceUpgradeWorth(v, 0, u)).toBeCloseTo(diceUpgradeStars(4)[u] - upgradeCost(s.config, u) / 10, 6);
    }
    // on Day 6 one selling day is left: a quarter of the stars, the whole cost
    const late = evening(4, 3, 6, 30);
    for (const u of ['juicebar', 'barrow', 'premium'] as const) {
      expect(diceUpgradeWorth(publicView(late, 0, true), 0, u)).toBeCloseTo(diceUpgradeStars(4)[u] / 4 - upgradeCost(late.config, u) / 10, 6);
      expect(diceUpgradeWorth(publicView(late, 0, true), 0, u)).toBeLessThan(0);
    }
    // a Ripening Room built with one day left ripens nothing in time
    expect(diceUpgradeWorth(publicView(late, 0, true), 0, 'ripening')).toBe(-UPGRADES.ripening.cost / 10);
    // the dearer Premium Display costs more of a star
    const dear = evening(4, 3, 3, 30, { diceRules: DICE_PREMIUM_DEAR });
    expect(diceUpgradeWorth(publicView(dear, 0, true), 0, 'premium')).toBeCloseTo(diceUpgradeStars(4, false).premium - 0.7, 6);
  });
  it('it builds the upgrade worth the most stars when that is more than nothing, and keeps cash for tomorrow\'s buying', () => {
    for (const n of [2, 4, 6]) {
      const s = evening(n, 3, 3, 30);
      const u = diceUpgrade(s, 0);
      const v = publicView(s, 0, true);
      const worth = (['juicebar', 'barrow', 'premium', 'ripening'] as const).map((x) => [x, diceUpgradeWorth(v, 0, x)] as const).sort((a, b) => b[1] - a[1]);
      expect(u).toBe(worth[0][1] > 0 ? worth[0][0] : null);
      // short of cash to keep after building: nothing
      const poor = evening(n, 3, 3, UPGRADES.ripening.cost + DICE_AI.upgradeKeep - 1);
      expect(diceUpgrade(poor, 0)).toBeNull();
      // Day 6: no upgrade earns its cost back in one day
      expect(diceUpgrade(evening(n, 3, 6, 40), 0)).toBeNull();
    }
  });
  it('a rival who has built the same upgrade makes it worth less (upgrades are public)', () => {
    const s = evening(4, 3, 3, 30);
    const alone = diceUpgradeWorth(publicView(s, 0, true), 0, 'ripening');
    const t = structuredClone(s);
    t.players[1].upgrades = ['ripening'];
    t.players[2].upgrades = ['ripening'];
    expect(diceUpgradeWorth(publicView(t, 0, true), 0, 'ripening')).toBeLessThan(alone);
  });
  it('where cash is only a tie-break (the rules before PLAN-149) it chooses as it did', () => {
    const s = evening(4, 3, 3, 30, { diceRules: { ...DICE_BEFORE_149A, ...DICE_BEFORE_149B } });
    expect(diceUpgrade(s, 0)).toBe(pickUpgrade(s, 0));
  });
  it('the choice reads nothing hidden: it is the same with the decks reordered, rivals\' racks and hands changed and tomorrow\'s walk-ins exchanged', () => {
    let checked = 0;
    for (const [n, seed] of [[2, 5], [4, 7], [6, 9], [3, 11]]) {
      for (const day of [3, 6]) {
        const s = evening(n, seed, day, 28);
        const t = structuredClone(s);
        t.rng = 12345;
        t.eventDeck.reverse(); t.customerDeck.reverse(); t.farmerDeck.reverse(); t.favourDeck.reverse();
        t.players.forEach((pl, i) => { if (i !== 0) { pl.stock = emptyStock(true); pl.favours = ['gossip']; } });
        const all = customerCards(t.config);
        t.queue = t.queue.map((c) => {
          if (!c.walkIn || c.seenBy?.includes(0)) return c;
          const card = all.find((x) => x.name !== c.name && backKey(x.wants) === backKey(c.wants) && t.customerDeck.includes(all.indexOf(x)));
          if (!card) return c;
          const wants = card.wants.map((w) => ({ ...w }));
          return { ...c, name: card.name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(card.name), vp: cardVp(diceRules(t.config), card) };
        });
        expect(diceUpgrade(t, 0)).toBe(diceUpgrade(s, 0));
        checked++;
      }
    }
    expect(checked).toBe(8);
  });
});

describe('PLAN-149: the words for favour cards in the mode', () => {
  it('How to play says the hands are secret (and, since PLAN-182 retired Scout, nothing of Scout)', () => {
    expect(diceFavourWords()).toBe('With perks and favour cards on: every customer\'s whole card you fill gives you a favour card, and so does a standing order delivered in full. There is no daily limit and no hand limit; when the deck runs out, the played cards are shuffled back in. Your cards are secret: the other stalls see how many you hold, not which. Each card says when it is played.');
    expect(FAVOURS.scout.when).toBe('buy');
  });
});
