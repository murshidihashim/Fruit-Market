// PLAN-179, Dice Market only: three shopkeepers' perks change.
// - Haggler (Rosa): at a level price the customer buys her dice first, before the numbers on the dice are compared
//   (`hagglerFirst`); before, only when price and number were both level.
// - Charmer (Ah Chen): starts with 1 favour card (`charmerStart`), and for every card earned draws two and keeps one
//   (`charmerPick`); the other goes under the deck. A person chooses in the evening (`keepFavour`); Lights out keeps
//   the suggested card; a computer, and anybody on the last day, keeps the suggested card at once.
// - Shade Cloth (Pak Din): up to two ripe dice of the named fruit, the oldest first, sit the night out (`shadeCap`);
//   before, every die of the fruit. Its other dice drop and its green mangoes ripen.
// Nest Egg, Big Basket, Bargain Hunter, Tip Jar and Sharp Ears are as they were. DICE_BEFORE_179 gives back release 1.58.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep } from '../src/engine/ai';
import { FAVOURS, FRUITS, prefOf, type FavourId, type FruitId } from '../src/engine/data';
import {
  CHARMER_KEEPS, DICE_BEFORE_179, DICE_RULES, DICE_VERSION, FAVOUR_BACK, activePlayer, applyAction, beginBuying, canKeepFavour, cardVp, charmerKeep,
  customerCards, diceRules, emptyStock, endBuyTurn, endEvening, eveningOpen, finishReveal, keepFavour, leavingTonight, newGame, passOffer, placeDie, publicView,
  shadePick, shaded, submitPrices,
  type Customer, type GameConfig, type GameState,
} from '../src/engine/game';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { toStaticHtml } from '../src/ui/cards';
import { nightSteps } from '../src/ui/game/tonight';
import { ownDayAfterRush } from '../src/ui/game/dayWords';
import { EveningPanel } from '../src/ui/panel';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: false, events: true, marketDays: false, core: false, street: false, pulse: false, seed, dice: true, ...over,
});
const BEFORE: Partial<GameConfig> = { diceRules: DICE_BEFORE_179 };
type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
/** The numbers on a stall's dice of a fruit, lowest first. */
const rack = (s: GameState, p: number, f: FruitId): number[] => s.players[p].stock[f].flatMap((n, pos) => Array.from({ length: n }, () => pos + 1));
/** A card of the mode's deck that wants `qty` or more dice of one fruit alone and takes Okay dice. */
function oneFruitCard(c: GameConfig, qty: number): { name: string; fruit: FruitId; qty: number } {
  const card = customerCards(c).find((x) => x.wants.filter((w) => w.qty > 0).length === 1 && x.wants.find((w) => w.qty > 0)!.qty >= qty && prefOf(x.name) !== 'premium')!;
  const w = card.wants.find((x) => x.qty > 0)!;
  return { name: card.name, fruit: w.fruit, qty: w.qty };
}
function customer(c: GameConfig, id: number, name: string): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card) };
}
/** A day-1 table at the Offer step: one customer (id 101), these racks, buying order 0, 1, 2, ... No perks or cards yet. */
function table(name: string, racks: Dice[], over: Partial<GameConfig> = {}): GameState {
  const n = racks.length;
  let s = structuredClone(beginBuying(newGame(config(n, 3, over))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, name);
  s.queue = [];
  s.players.forEach((pl) => { pl.trait = null; pl.favours = []; pl.cash = DICE_RULES.startCash; pl.upgrades = []; });
  racks.forEach((r, p) => setRack(s, p, r));
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
type Put = [FruitId, number];
/** Each stall places its dice on customer 101 in its Offer turn, then every stall with an offer asks $1 a die. */
function rush(s: GameState, plan: Record<number, Put[]>): GameState {
  const fruits = Object.fromEntries(Object.entries(plan).map(([p, puts]) => [p, [...new Set(puts.map((x) => x[0]))]]));
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const next = plan[p]?.shift();
    s = next ? placeDie(s, p, 101, next[0], next[1] - 1) : passOffer(s, p);
  }
  for (const [p, fs] of Object.entries(fruits)) if (s.phase === 'bid') s = submitPrices(s, Number(p), Object.fromEntries(fs.map((f) => [f, 1])));
  expect(s.phase).toBe('reveal');
  return s;
}
const card101 = (s: GameState) => s.results!.rush!.find((c) => c.customerId === 101)!;
const person = (i: number): Partial<GameConfig> => ({ players: config(3, 3).players.map((p, k) => (k === i ? { ...p, kind: 'human' as const } : p)) });
/** Every favour card the game holds anywhere: the deck, the hands and the cards a Charmer is choosing between. */
const allCards = (s: GameState): FavourId[] => [...s.favourDeck, ...s.players.flatMap((p) => [...p.favours, ...(p.favourOffer ?? []).flat()])];

describe('PLAN-179: the settings', () => {
  it('are on, and DICE_BEFORE_179 turns them back; Dice version 16, protocol 12', () => {
    expect(DICE_RULES).toMatchObject({ hagglerFirst: true, charmerStart: 1, charmerPick: 2, shadeCap: 2, nestEgg: 3, tipJar: 2, earPeeks: 2, sharpEars: { two: 1, more: 2 } });
    expect(diceRules(config(3, 1, BEFORE))).toEqual({ ...DICE_RULES, hagglerFirst: false, charmerStart: 2, charmerPick: 1, shadeCap: 0 });
    expect(DICE_VERSION).toBe(18); // 17 since PLAN-182 (colours), 18 since PLAN-183 (orders on Days 3 and 5)
    expect(PROTOCOL_VERSION).toBe(15);
  });
});

describe('PLAN-179: the Haggler sells first at a level price', () => {
  const c = oneFruitCard(config(2, 3), 3);
  // Rosa (stall 0) offers two Okay dice, her rival two Fresh ones, both at $1; the customer wants 3.
  const play = (over: Partial<GameConfig> = {}) => {
    const s = table(c.name, [{ [c.fruit]: [2, 2] }, { [c.fruit]: [3, 3] }], over);
    s.players[0].trait = 'haggler';
    return rush(s, { 0: [[c.fruit, 2], [c.fruit, 2]], 1: [[c.fruit, 3], [c.fruit, 3]] });
  };
  it('her two Okay dice are bought before the rival\'s Fresh ones, and the rival is told why', () => {
    expect(c.qty).toBe(3);
    const s = play();
    expect(card101(s).sales!.map((x) => [x.player, x.dice.length])).toEqual([[0, 2], [1, 1]]);
    expect(rack(s, 0, c.fruit)).toEqual([]);
    expect(rack(s, 1, c.fruit)).toEqual([3]);
    expect(card101(s).offers.find((o) => o.player === 1)!.why).toBe('haggler');
  });
  it('before PLAN-179 the fresher dice went first', () => {
    const s = play(BEFORE);
    expect(card101(s).sales!.map((x) => [x.player, x.dice.length])).toEqual([[1, 2], [0, 1]]);
    expect(rack(s, 0, c.fruit)).toEqual([2]);
  });
  it('a lower price still beats her', () => {
    let s = table(c.name, [{ [c.fruit]: [3, 3, 3] }, { [c.fruit]: [2, 2, 2] }]);
    s.players[0].trait = 'haggler';
    for (let i = 0; i < 20 && s.phase === 'stall'; i++) { const p = activePlayer(s); s = rack(s, p, c.fruit).length && (s.placements ?? []).filter((x) => x.player === p).length < 3 ? placeDie(s, p, 101, c.fruit, p === 0 ? 2 : 1) : passOffer(s, p); }
    s = submitPrices(s, 0, { [c.fruit]: 2 });
    s = submitPrices(s, 1, { [c.fruit]: 1 });
    expect(card101(s).sales!.map((x) => [x.player, x.dice.length])).toEqual([[1, 3]]);
  });
});

describe('PLAN-179: the Charmer draws two and keeps one', () => {
  const c = oneFruitCard(config(3, 3), 2);
  /** Stall 0, a Charmer, fills the customer's card alone. */
  const filled = (over: Partial<GameConfig> = {}, day = 1) => {
    const s = table(c.name, [{ [c.fruit]: Array.from({ length: c.qty }, () => 3) }, {}, {}], over);
    s.players[0].trait = 'charmer';
    s.day = day;
    return rush(s, { 0: Array.from({ length: c.qty }, (): Put => [c.fruit, 3]) });
  };

  it('starts with 1 favour card (2 before)', () => {
    const start = (over: Partial<GameConfig>) => {
      for (let seed = 1; seed < 60; seed++) {
        const s = newGame(config(6, seed, over));
        const ah = s.players.find((p) => p.trait === 'charmer');
        if (ah) return ah.favours.length;
      }
      return -1;
    };
    expect(start({})).toBe(1);
    expect(start(BEFORE)).toBe(2);
  });

  it('a person\'s two cards wait for the evening; nothing is in the hand yet', () => {
    const before = table(c.name, [{}, {}, {}], person(0));
    const s = filled(person(0));
    const pl = s.players[0];
    expect(card101(s).complete).toBe(true);
    expect(pl.favours).toEqual([]);
    expect(pl.favourOffer).toHaveLength(1);
    expect(pl.favourOffer![0]).toHaveLength(2);
    expect(pl.favourOffer![0]).toEqual(before.favourDeck.slice(0, 2));
    expect(s.favourDeck).toHaveLength(before.favourDeck.length - 2);
    expect(pl.stats.favours).toBe(1);
    expect(s.results!.favours).toEqual([{ player: 0, customer: c.name, favour: pl.favourOffer![0][0], choose: pl.favourOffer![0] }]);
    expect(allCards(s).sort()).toEqual(allCards(before).sort());
    expect(ownDayAfterRush(s, 0)).toMatchObject({ won: [], choose: 1 });
  });

  it('a rival\'s view holds neither card: both are folded into the deck list, as a hand is', () => {
    const s = filled(person(0));
    const v = publicView(s, 1);
    expect(v.players[0].favourOffer).toEqual([[FAVOUR_BACK, FAVOUR_BACK]]);
    expect(v.results!.favours).toEqual([{ player: 0, customer: c.name, favour: FAVOUR_BACK }]);
    expect(v.favourDeck).toEqual([...s.favourDeck, ...s.players[0].favourOffer![0]].sort());
    // Its own view keeps them.
    expect(publicView(s, 0).players[0].favourOffer).toEqual(s.players[0].favourOffer);
  });

  it('in the evening the person keeps one; the other goes under the deck', () => {
    const reveal = filled(person(0));
    const [a, b] = reveal.players[0].favourOffer![0];
    expect(canKeepFavour(reveal, 0, 1)).toBe('Not your turn');
    const s = finishReveal(reveal);
    expect(s.phase).toBe('evening');
    expect(canKeepFavour(s, 0, 2)).toBe('No such card');
    expect(canKeepFavour(s, 1, 0)).toBe('Your lights are already out');
    const kept = applyAction(s, 0, { kind: 'keep', pick: 1 });
    expect(kept.players[0].favours).toEqual([b]);
    expect(kept.players[0].favourOffer).toBeUndefined();
    expect(kept.favourDeck[kept.favourDeck.length - 1]).toBe(a);
    expect(kept.favourDeck).toHaveLength(s.favourDeck.length + 1);
    expect(kept.results?.favours ?? [{ player: 0, customer: c.name, favour: b }]).toEqual([{ player: 0, customer: c.name, favour: b }]);
    expect(() => keepFavour(kept, 0, 0)).toThrow('No cards to choose from');
    expect(allCards(kept).sort()).toEqual(allCards(s).sort());
  });

  it('Lights out without choosing keeps the suggested card', () => {
    const s = finishReveal(filled(person(0)));
    const offer = s.players[0].favourOffer![0];
    const done = endEvening(s, 0);
    expect(done.players[0].favourOffer).toBeUndefined();
    expect(done.players[0].favours).toEqual([offer[charmerKeep(offer)]]);
    // A computer minding the seat (online, for a person who left) keeps the suggested card as its first step.
    const minded = aiActFor(s, 0)!;
    expect(minded.players[0].favours).toEqual([offer[charmerKeep(offer)]]);
    expect(minded.players[0].favourOffer).toBeUndefined();
    expect(minded.phase).toBe('evening');
  });

  it('the suggestion follows CHARMER_KEEPS: Free Fruit, Fridge, Priority, Taste Test, Ripe and Ready, Gossip, Scout', () => {
    // PLAN-182: Taste Test and Ripe and Ready go in before Gossip
    expect(CHARMER_KEEPS.slice(0, 7)).toEqual(['freeFruit', 'fridge', 'priority', 'taste', 'ripe', 'gossip', 'scout']);
    expect(charmerKeep(['ripe', 'taste'])).toBe(1);
    expect(charmerKeep(['gossip', 'ripe'])).toBe(1);
    expect(charmerKeep(['scout', 'gossip'])).toBe(1);
    expect(charmerKeep(['freeFruit', 'fridge'])).toBe(0);
    expect(charmerKeep(['gossip', 'gossip'])).toBe(0);
    expect(charmerKeep(['priority', 'fridge'])).toBe(1);
  });

  it('a computer keeps the suggested card at once, and so does a person on the last day', () => {
    for (const s of [filled(), filled(person(0), 7)]) {
      const pl = s.players[0];
      expect(pl.favourOffer).toBeUndefined();
      expect(pl.favours).toHaveLength(1);
      expect(s.results!.favours).toEqual([{ player: 0, customer: c.name, favour: pl.favours[0] }]);
      expect(s.favourDeck[s.favourDeck.length - 1]).not.toBeUndefined();
    }
    const before = table(c.name, [{}, {}, {}]);
    const s = filled();
    const drawn = before.favourDeck.slice(0, 2);
    expect(s.players[0].favours).toEqual([drawn[charmerKeep(drawn)]]);
    expect(s.favourDeck[s.favourDeck.length - 1]).toBe(drawn[1 - charmerKeep(drawn)]);
    expect(s.favourDeck).toHaveLength(before.favourDeck.length - 1);
  });

  it('any other stall, and a Charmer before PLAN-179, draws one card and keeps it', () => {
    const plain = table(c.name, [{ [c.fruit]: Array.from({ length: c.qty }, () => 3) }, {}, {}], person(0));
    const top = plain.favourDeck[0];
    const s = rush(plain, { 0: Array.from({ length: c.qty }, (): Put => [c.fruit, 3]) });
    expect(s.players[0].favours).toEqual([top]);
    expect(s.players[0].favourOffer).toBeUndefined();
    const old = filled({ ...person(0), ...BEFORE });
    expect(old.players[0].favours).toHaveLength(1);
    expect(old.players[0].favourOffer).toBeUndefined();
  });

  it('the evening sheet shows the two cards to keep one of, to their owner only', () => {
    const s = finishReveal(filled(person(0)));
    const [a, b] = s.players[0].favourOffer![0];
    const html = toStaticHtml(h(EveningPanel, { s: publicView(s, 0), p: 0, onCard: () => undefined, onKeep: () => undefined }));
    expect(html).toContain('Keep one favour card');
    expect(html).toContain(`Keep ${FAVOURS[a].title}`);
    expect(html).toContain(`Keep ${FAVOURS[b].title}`);
    expect(html).toContain(`Lights out without choosing keeps ${FAVOURS[[a, b][charmerKeep([a, b])]].title}.`);
    expect(toStaticHtml(h(EveningPanel, { s: publicView(s, 1), p: 1, onCard: () => undefined, onKeep: () => undefined }))).not.toContain('Keep one favour card');
  });

  it('whole computer games: no favour card is ever lost or copied', () => {
    for (const seed of [1, 2, 3, 4]) {
      let s = newGame(config(6, seed, { upgrades: true, marketDays: true }));
      const kinds = (x: GameState) => allCards(x).length;
      expect(kinds(s)).toBeLessThanOrEqual(12); // PLAN-182: 12 cards, two of each of six kinds
      for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
        if (s.phase === 'morning') { s = beginBuying(s); continue; }
        if (s.phase === 'reveal') { s = finishReveal(s); continue; }
        const next = aiStep(s);
        if (!next) throw new Error(`stuck in ${s.phase}`);
        s = next;
        const held = allCards(s);
        expect(held.length).toBeLessThanOrEqual(12);
        for (const id of Object.keys(FAVOURS) as FavourId[]) expect(held.filter((x) => x === id).length).toBeLessThanOrEqual(2);
        expect(s.players.every((p) => !p.favourOffer)).toBe(true);
      }
      expect(s.phase).toBe('over');
    }
  });
});

describe('PLAN-179: Shade Cloth keeps two ripe dice, the oldest first', () => {
  /** Stall 0, a person with Shade Cloth, at the evening of Day 1 with this rack (nothing was offered or sold). */
  const evening = (dice: Dice, over: Partial<GameConfig> = {}) => {
    let s = table(oneFruitCard(config(3, 3), 2).name, [dice, {}, {}], { ...person(0), ...over });
    s.players[0].trait = 'keeper';
    s = rush(s, {});
    s = finishReveal(s);
    expect(s.phase).toBe('evening');
    return s;
  };
  const night = (s: GameState, f: FruitId | null) => {
    s = applyAction(s, 0, { kind: 'shade', fruit: f });
    for (const p of [0, 1, 2]) if (eveningOpen(s, p)) s = endEvening(s, p);
    expect(s.day).toBe(2);
    return s;
  };

  it('which dice: ripe only, the oldest first, never more than the cap', () => {
    expect(shaded([2, 1, 0], 'watermelon', 2)).toEqual([2, 0, 0]);
    expect(shaded([1, 0, 2], 'watermelon', 2)).toEqual([1, 0, 1]);
    expect(shaded([0, 0, 1, 2, 1], 'mango', 2)).toEqual([0, 0, 1, 0, 0]);
    expect(shaded([0, 0, 0], 'watermelon', 2)).toEqual([0, 0, 0]);
  });

  it('three Fresh watermelons: two stay at 3, the third drops to 2 (all three stayed before)', () => {
    expect(rack(night(evening({ watermelon: [3, 3, 3] }), 'watermelon'), 0, 'watermelon')).toEqual([2, 3, 3]);
    expect(rack(night(evening({ watermelon: [3, 3, 3] }, BEFORE), 'watermelon'), 0, 'watermelon')).toEqual([3, 3, 3]);
  });

  it('three Soft watermelons: two are kept and one is lost', () => {
    const e = evening({ watermelon: [1, 1, 1] });
    expect(leavingTonight(applyAction(e, 0, { kind: 'shade', fruit: 'watermelon' }), 0).watermelon).toBe(1);
    const s = night(e, 'watermelon');
    expect(rack(s, 0, 'watermelon')).toEqual([1, 1]);
    expect(s.players[0].stats.spoiled).toBe(1);
  });

  it('the oldest go under the cloth: a 1 and a 2 stay, the 3s drop; the other fruit ages as any night', () => {
    const s = night(evening({ apple: [1, 2, 3, 3], grape: [4, 2] }), 'apple');
    expect(rack(s, 0, 'apple')).toEqual([1, 2, 2, 2]);
    expect(rack(s, 0, 'grape')).toEqual([1, 3]);
  });

  it('green mangoes ripen under it now (they stood still before)', () => {
    expect(rack(night(evening({ mango: [3, 5] }), 'mango'), 0, 'mango')).toEqual([3, 4]);
    expect(rack(night(evening({ mango: [3, 5] }, BEFORE), 'mango'), 0, 'mango')).toEqual([3, 5]);
  });

  it('with no fruit named every die drops', () => {
    expect(rack(night(evening({ watermelon: [3, 3, 3] }), null), 0, 'watermelon')).toEqual([2, 2, 2]);
  });

  it('the suggestion counts only the dice the cloth would keep', () => {
    // One Soft grape against two Soft apples: the apples. Four Soft grapes save no more than two do, so two Soft apples
    // (dearer dice) are still the pick; before PLAN-179 the four grapes were.
    expect(shadePick(evening({ grape: [1], apple: [1, 1] }), 0)).toBe('apple');
    expect(shadePick(evening({ grape: [1, 1, 1, 1], apple: [1, 1] }), 0)).toBe('apple');
    expect(shadePick(evening({ grape: [1, 1, 1, 1], apple: [1, 1] }, BEFORE), 0)).toBe('grape');
  });

  it('the rack\'s own words follow it: a box under the cloth stays, the others drop', () => {
    const s = applyAction(evening({ apple: [1, 2, 3, 3] }), 0, { kind: 'shade', fruit: 'apple' });
    expect(nightSteps(s, 0, 'apple', 0)).toBe(0);
    expect(nightSteps(s, 0, 'apple', 1)).toBe(0);
    expect(nightSteps(s, 0, 'apple', 2)).toBe(1);
    expect(nightSteps(s, 0, 'grape', 0)).toBe(1);
    const old = applyAction(evening({ apple: [1, 2, 3, 3] }, BEFORE), 0, { kind: 'shade', fruit: 'apple' });
    expect(nightSteps(old, 0, 'apple', 2)).toBe(0);
  });
});

describe('PLAN-179: the rack at night follows the two-dice cloth', () => {
  it('the two oldest apples stay where they are; the others, and every other fruit, move down', async () => {
    const { shelfChips } = await import('../src/ui/tableModel');
    let s = table(oneFruitCard(config(3, 3), 2).name, [{ apple: [1, 2, 3, 3], grape: [4] }, {}, {}], person(0));
    s.players[0].trait = 'keeper';
    s = finishReveal(rush(s, {}));
    s = applyAction(s, 0, { kind: 'shade', fruit: 'apple' });
    const chips = (f: FruitId) => shelfChips(s, 0).find((g) => g.f === f)!.chips.map((c) => [c.pos! + 1, c.n, c.nextPos! + 1, c.words]);
    expect(chips('apple')).toEqual([[3, 2, 2, '2 tomorrow'], [2, 1, 2, 'stays 2'], [1, 1, 1, 'stays 1']]);
    expect(chips('grape')).toEqual([[4, 1, 3, '3 tomorrow']]);
    // What the chips show is what the night does.
    let n = s;
    for (const p of [0, 1, 2]) if (eveningOpen(n, p)) n = endEvening(n, p);
    expect(rack(n, 0, 'apple')).toEqual([1, 2, 2, 2]);
    expect(rack(n, 0, 'grape')).toEqual([3]);
  });
});
