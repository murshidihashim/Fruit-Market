// PLAN-182, Dice Market only: upgrades and favour cards in three colours (REP-213).
// - Six upgrades, two of each colour: Fresh (Cold Room $4, Premium Display $5), Bulk (Handcart $6, Juice Bar $5) and
//   Specialist (Ripening Room $4, Specialty Stand $5). A stall still has room for two, one an evening.
// - Payoff lines: a Premium Display beside a Cold Room pays on every Fresh die; a Juice Bar beside a Handcart juices up
//   to 4 dice a night. The Juice Bar also tips on every die a Bargain customer buys.
// - Favour deck of 12, two of each of six kinds: Scout retired, Taste Test and Ripe and Ready in. Each card has a bonus
//   line that counts while its player owns an upgrade of the card's colour.
// - Computers value a second upgrade of the colour they already own.
// The standard game is not touched. DICE_BEFORE_182 gives back release 1.59 (the old-rules replays in the other Dice
// test files carry it).
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { aiStep } from '../src/engine/ai';
import {
  COLD_ORDER, FAVOUR_COLOUR, FRUITS, JUICE_CAP, STANDARD_UPGRADES, UPGRADE_COLOUR, prefOf,
  type FavourId, type FruitId, type Pref, type UpgradeId,
} from '../src/engine/data';
import {
  CHARMER_KEEPS, DICE_BEFORE_182, DICE_RULES, DICE_VERSION, activePlayer, applyAction, beginBuying, buyLimit, canPlayFavour, canUpgrade,
  cardVp, coloursOn, customerCards, diceRules, emptyStock, endBuyTurn, endEvening, eveningOpen, favourBonus, favourPool, finishReveal,
  leavingTonight, newGame, nightOutlook, passOffer, payoffOn, placeDie, playFavour, specialtyPick, submitPrices, upgradeCost,
  upgradeInGame, upgradesInGame, type Customer, type GameConfig, type GameState, type RushSale,
} from '../src/engine/game';
import { AI_VERSION, PROTOCOL_VERSION, RULES_VERSION } from '../src/net/protocol';
import { FavourCard, UpgradeCard, toStaticHtml } from '../src/ui/cards';
import { setDiceMode } from '../src/ui/diceMode';
import { favourBonusLine, upgradePrice, upgradeText } from '../src/ui/diceWords';
import { EveningPanel } from '../src/ui/panel';

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: false, street: false, pulse: false, seed, dice: true, ...over,
});
const OLD: Partial<GameConfig> = { diceRules: DICE_BEFORE_182 };
type Dice = Partial<Record<FruitId, number[]>>;
function setRack(s: GameState, p: number, dice: Dice) {
  const stock = emptyStock(true);
  for (const f of FRUITS) for (const n of dice[f] ?? []) stock[f][n - 1]++;
  s.players[p].stock = stock;
}
/** The numbers on a stall's dice of a fruit, lowest first. */
const rack = (s: GameState, p: number, f: FruitId): number[] => s.players[p].stock[f].flatMap((n, pos) => Array.from({ length: n }, () => pos + 1));
/** A card of the mode's deck of this kind of customer that wants `qty` or more dice of one fruit alone (not mango). */
function oneFruitCard(c: GameConfig, qty: number, pref: Pref): { name: string; fruit: FruitId } {
  const card = customerCards(c).find((x) => {
    const w = x.wants.filter((y) => y.qty > 0);
    return w.length === 1 && w[0].qty >= qty && w[0].fruit !== 'mango' && prefOf(x.name) === pref;
  })!;
  return { name: card.name, fruit: card.wants.find((x) => x.qty > 0)!.fruit };
}
function customer(c: GameConfig, id: number, name: string): Customer {
  const card = customerCards(c).find((x) => x.name === name)!;
  const wants = card.wants.map((w) => ({ ...w }));
  return { id, name, wants, original: wants.map((w) => ({ ...w })), pref: prefOf(name), vp: cardVp(diceRules(c), card) };
}
const person = (n: number): Partial<GameConfig> => ({ players: config(n, 3).players.map((p, k) => (k === 0 ? { ...p, kind: 'human' as const } : p)) });
/** A day-1 table at the Offer step: one customer (id 101), these racks and upgrades, buying order 0, 1, 2, ... */
function table(name: string, racks: Dice[], ups: UpgradeId[][] = [], over: Partial<GameConfig> = {}): GameState {
  let s = structuredClone(beginBuying(newGame(config(racks.length, 3, { ...person(racks.length), ...over }))));
  s.order = racks.map((_, i) => i);
  s.turn = 0;
  s.event = null;
  s.forecast = customer(s.config, 101, name);
  s.queue = [];
  s.players.forEach((pl, p) => { pl.trait = null; pl.favours = []; pl.cash = DICE_RULES.startCash; pl.upgrades = [...(ups[p] ?? [])]; });
  racks.forEach((r, p) => setRack(s, p, r));
  for (const p of s.order) s = endBuyTurn(s, p);
  return s;
}
/** Stall 0 places these dice on customer 101 and asks $1 a die; the others pass. Returns stall 0's sale. */
function sell(s: GameState, dice: [FruitId, number][]): { s: GameState; sale: RushSale } {
  const plan = [...dice];
  for (let i = 0; i < 200 && s.phase === 'stall'; i++) {
    const p = activePlayer(s);
    const next = p === 0 ? plan.shift() : undefined;
    s = next ? placeDie(s, p, 101, next[0], next[1] - 1) : passOffer(s, p);
  }
  s = submitPrices(s, 0, Object.fromEntries([...new Set(dice.map((d) => d[0]))].map((f) => [f, 1])));
  expect(s.phase).toBe('reveal');
  const card = s.results!.rush!.find((c) => c.customerId === 101)!;
  const sale = (card.sales ?? []).find((x) => x.player === 0)!;
  expect(sale.dice).toHaveLength(dice.length);
  return { s, sale };
}
/** Stall 0 (a person) at the evening of Day 1 with this rack and these upgrades (nothing was offered or sold). */
function evening(dice: Dice, ups: UpgradeId[] = [], over: Partial<GameConfig> = {}): GameState {
  let s = table(oneFruitCard(config(3, 3), 2, 'everyday').name, [dice, {}, {}], [ups], over);
  for (let i = 0; i < 20 && s.phase === 'stall'; i++) s = passOffer(s, activePlayer(s));
  s = finishReveal(s);
  expect(s.phase).toBe('evening');
  return s;
}
/** Every stall says Lights out: the night falls and Day 2 begins. */
function night(s: GameState): GameState {
  for (const p of s.players.keys()) if (eveningOpen(s, p)) s = endEvening(s, p);
  expect(s.day).toBe(2);
  return s;
}
/** A buying turn of Day 1: the active stall holds this card and this rack. */
function buying(card: FavourId, dice: Dice, ups: UpgradeId[] = [], over: Partial<GameConfig> = {}): { s: GameState; p: number } {
  const s = structuredClone(beginBuying(newGame(config(3, 5, over))));
  const p = activePlayer(s);
  s.players[p].favours = [card];
  s.players[p].upgrades = ups;
  setRack(s, p, dice);
  return { s, p };
}

describe('PLAN-182: the settings and the version numbers', () => {
  it('colours on, Scout out, the new numbers; DICE_BEFORE_182 gives back release 1.59', () => {
    expect(DICE_RULES).toMatchObject({ colours: true, scout: false, coldCap: 2, specialtyTip: 1, juiceCost: 5, juiceCartCap: 4 });
    expect(diceRules(config(3, 1, OLD))).toEqual({ ...DICE_RULES, colours: false, scout: true, juiceCost: 6 });
    expect(coloursOn(config(3, 1))).toBe(true);
    expect(coloursOn(config(3, 1, OLD))).toBe(false);
    expect(coloursOn(config(3, 1, { dice: false }))).toBe(false);
  });
  it('the Dice Market version and the messages change; the rules and the computers of the standard game do not', () => {
    expect(DICE_VERSION).toBe(18); // PLAN-183 raised it from 17
    expect(PROTOCOL_VERSION).toBe(15); // Editable offers raised it from 14
    expect(RULES_VERSION).toBe(22);
    expect(AI_VERSION).toBe(10);
  });
});

describe('PLAN-182: the upgrades on sale', () => {
  it('six in three colours in a Dice Market, the starter first; four without colours; the standard five elsewhere', () => {
    expect(upgradesInGame(config(4, 1))).toEqual(['coldroom', 'premium', 'barrow', 'juicebar', 'ripening', 'specialty']);
    expect(upgradesInGame(config(4, 1)).map((u) => UPGRADE_COLOUR[u])).toEqual(['fresh', 'fresh', 'bulk', 'bulk', 'special', 'special']);
    expect(upgradesInGame(config(4, 1, OLD))).toEqual(['juicebar', 'barrow', 'premium', 'ripening']);
    expect(upgradesInGame(config(4, 1, { dice: false }))).toEqual(STANDARD_UPGRADES);
    expect(upgradeInGame(config(4, 1, { dice: false }), 'coldroom')).toBe(false);
    expect(upgradeInGame(config(4, 1), 'orderbook')).toBe(false);
  });
  it('a word that is no upgrade is refused, whatever the rules (an online message names it)', () => {
    for (const c of [config(3, 1), config(3, 1, OLD), config(3, 1, { dice: false })]) {
      for (const bad of ['toString', 'constructor', 'kiwi', '']) expect(upgradeInGame(c, bad as UpgradeId)).toBe(false);
    }
    const s = evening({});
    expect(canUpgrade(s, 0, 'toString' as UpgradeId)).toBe('Not in this game');
    expect(() => applyAction(s, 0, { kind: 'upgrade', upgrade: 'constructor' as UpgradeId })).toThrow('Not in this game');
  });
  it('what each costs: Juice Bar $5 (it was $6, and the standard card stays $6), Cold Room $4, Specialty Stand $5', () => {
    const c = config(3, 1);
    expect(upgradesInGame(c).map((u) => upgradeCost(c, u))).toEqual([4, 5, 6, 5, 4, 5]);
    expect(upgradeCost(config(3, 1, OLD), 'juicebar')).toBe(6);
    expect(upgradeCost(config(3, 1, { dice: false }), 'juicebar')).toBe(6);
  });
  it('without colours the Cold Room and the Specialty Stand cannot be built', () => {
    const s = evening({}, [], OLD);
    expect(canUpgrade(s, 0, 'coldroom')).toBe('Not in this game');
    expect(canUpgrade(s, 0, 'specialty')).toBe('Not in this game');
    expect(canUpgrade(s, 0, 'premium')).toBeNull();
  });
});

describe('PLAN-182: Cold Room keeps two dice showing 3 a night', () => {
  it('three Fresh watermelons: two stay at 3, one drops', () => {
    expect(rack(night(evening({ watermelon: [3, 3, 3] }, ['coldroom'])), 0, 'watermelon')).toEqual([2, 3, 3]);
    expect(rack(night(evening({ watermelon: [3, 3, 3] })), 0, 'watermelon')).toEqual([2, 2, 2]);
  });
  it('mango first, then watermelon, apple, grape; only dice showing 3', () => {
    expect(COLD_ORDER).toEqual(['mango', 'watermelon', 'apple', 'grape']);
    const s = night(evening({ grape: [3], apple: [3, 4], watermelon: [3], mango: [3, 5] }, ['coldroom']));
    expect(rack(s, 0, 'mango')).toEqual([3, 4]);
    expect(rack(s, 0, 'watermelon')).toEqual([3]);
    expect(rack(s, 0, 'apple')).toEqual([2, 3]);
    expect(rack(s, 0, 'grape')).toEqual([2]);
  });
  it('the forecast agrees: a Soft die still goes, a 3 kept does not', () => {
    const e = evening({ watermelon: [1, 3, 3, 3] }, ['coldroom']);
    expect(leavingTonight(e, 0).watermelon).toBe(1);
    expect(rack(night(e), 0, 'watermelon')).toEqual([2, 3, 3]);
  });
  it('beside a Shade Cloth the Cold Room keeps two more (a die under the cloth is not counted again)', () => {
    const e = evening({ watermelon: [3, 3, 3, 3, 3] }, ['coldroom']);
    e.players[0].trait = 'keeper';
    const s = night(applyAction(e, 0, { kind: 'shade', fruit: 'watermelon' }));
    expect(rack(s, 0, 'watermelon')).toEqual([2, 3, 3, 3, 3]);
  });
  it('nothing without colours, even on a stall that holds one', () => {
    expect(rack(night(evening({ watermelon: [3, 3, 3] }, ['coldroom'], OLD)), 0, 'watermelon')).toEqual([2, 2, 2]);
  });
});

describe('PLAN-182: what a sale pays on top', () => {
  const everyday = oneFruitCard(config(3, 3), 2, 'everyday');
  const bargain = oneFruitCard(config(3, 3), 2, 'bargain');
  const two = (f: FruitId): [FruitId, number][] => [[f, 3], [f, 3]];
  it('a Premium Display: the first Fresh die; beside a Cold Room, every Fresh die', () => {
    const f = everyday.fruit;
    expect(sell(table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['premium']]), two(f)).sale.premium).toBe(1);
    const both = table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['premium', 'coldroom']]);
    expect(payoffOn(both.config, both.players[0], 'fresh')).toBe(true);
    expect(sell(both, two(f)).sale.premium).toBe(2);
    expect(sell(table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['premium', 'coldroom']], OLD), two(f)).sale.premium).toBe(1);
  });
  it('a Juice Bar: every die a Bargain customer buys, Okay or Soft dice for anyone else; not before', () => {
    const f = bargain.fruit;
    expect(sell(table(bargain.name, [{ [f]: [3, 3] }, {}, {}], [['juicebar']]), two(f)).sale.juice).toBe(2);
    expect(sell(table(bargain.name, [{ [f]: [3, 3] }, {}, {}], [['juicebar']], OLD), two(f)).sale.juice).toBe(0);
    const g = everyday.fruit;
    expect(sell(table(everyday.name, [{ [g]: [3, 3] }, {}, {}], [['juicebar']]), two(g)).sale.juice).toBe(0);
  });
  it('a Specialty Stand: $1 for each die of its fruit, to customers and guests alike', () => {
    const f = everyday.fruit;
    const s = table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['specialty']]);
    s.players[0].specialty = f;
    const { s: after, sale } = sell(s, two(f));
    expect(sale.stand).toBe(2);
    const other = table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['specialty']]);
    other.players[0].specialty = FRUITS.find((x) => x !== f)!;
    expect(sell(other, two(f)).sale.stand).toBeUndefined();
    // the cash: $1 a die asked, and $2 from the stand
    expect(after.players[0].cash).toBe(DICE_RULES.startCash + 2 + 2);
  });
  it('Taste Test, on the day it is played: the first Fresh die; with a Fresh upgrade, every one', () => {
    const f = everyday.fruit;
    const s = table(everyday.name, [{ [f]: [3, 3] }, {}, {}]);
    s.players[0].tasteDay = s.day;
    expect(sell(s, two(f)).sale.taste).toBe(1);
    const bonus = table(everyday.name, [{ [f]: [3, 3] }, {}, {}], [['coldroom']]);
    bonus.players[0].tasteDay = bonus.day;
    expect(sell(bonus, two(f)).sale.taste).toBe(2);
    const yesterday = table(everyday.name, [{ [f]: [3, 3] }, {}, {}]);
    yesterday.players[0].tasteDay = yesterday.day - 1;
    expect(sell(yesterday, two(f)).sale.taste).toBeUndefined();
  });
});

describe('PLAN-182: Juice Bar beside a Handcart juices up to 4 a night', () => {
  it('five Soft dice: 4 juiced with a Handcart, 2 without', () => {
    const both = evening({ watermelon: [1, 1, 1, 1, 1] }, ['juicebar', 'barrow']);
    expect(nightOutlook(both, 0)).toEqual({ spoil: 1, juice: DICE_RULES.juiceCartCap });
    const s = night(both);
    expect(s.players[0].stats.juiced).toBe(4);
    expect(s.players[0].stats.spoiled).toBe(1);
    expect(nightOutlook(evening({ watermelon: [1, 1, 1, 1, 1] }, ['juicebar']), 0)).toEqual({ spoil: 5 - JUICE_CAP, juice: JUICE_CAP });
    expect(nightOutlook(evening({ watermelon: [1, 1, 1, 1, 1] }, ['juicebar', 'barrow'], OLD), 0)).toEqual({ spoil: 5 - JUICE_CAP, juice: JUICE_CAP });
  });
});

describe('PLAN-182: the Specialty Stand names its fruit', () => {
  it('a person names it; the card says it; the cost is paid', () => {
    const s = applyAction(evening({}), 0, { kind: 'upgrade', upgrade: 'specialty', fruit: 'grape' });
    expect(s.players[0].upgrades).toEqual(['specialty']);
    expect(s.players[0].specialty).toBe('grape');
    expect(s.players[0].cash).toBe(DICE_RULES.startCash - 5);
    expect(s.log[s.log.length - 1]).toMatch(/Specialty Stand \(Grapes?\)/);
  });
  it('a fruit is named only for a Specialty Stand, and only a real fruit', () => {
    const s = evening({});
    expect(canUpgrade(s, 0, 'premium', 'grape')).toBe('Name a fruit only for a Specialty Stand');
    expect(canUpgrade(s, 0, 'specialty', 'kiwi' as FruitId)).toBe('Name a fruit only for a Specialty Stand');
    expect(() => applyAction(s, 0, { kind: 'upgrade', upgrade: 'specialty', fruit: 'toString' as FruitId })).toThrow();
  });
  it('with no fruit named: the fruit with the most ripe dice (ties: watermelon, grape, apple, mango)', () => {
    expect(specialtyPick(evening({ grape: [3, 3], watermelon: [2] }), 0)).toBe('grape');
    expect(specialtyPick(evening({}), 0)).toBe('watermelon');
    expect(specialtyPick(evening({ apple: [3], mango: [3] }), 0)).toBe('apple');
    // Green mangoes are not ripe dice
    expect(specialtyPick(evening({ mango: [5, 5, 4], grape: [2] }), 0)).toBe('grape');
    const s = applyAction(evening({ apple: [3, 4] }), 0, { kind: 'upgrade', upgrade: 'specialty' });
    expect(s.players[0].specialty).toBe('apple');
  });
});

describe('PLAN-182: the favour deck', () => {
  it('12 cards, two of each of six kinds, at every table; the old deck without colours', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const want = ['freeFruit', 'freeFruit', 'fridge', 'fridge', 'gossip', 'gossip', 'priority', 'priority', 'ripe', 'ripe', 'taste', 'taste'];
      expect([...favourPool(config(n, 1))].sort()).toEqual(want);
      expect([...newGame(config(n, 9)).favourDeck].sort()).toEqual(want);
      expect([...newGame(config(n, 9, OLD)).favourDeck].sort()).toEqual(['freeFruit', 'freeFruit', 'fridge', 'fridge', 'gossip', 'gossip', 'priority', 'priority', 'scout', 'scout']);
    }
    expect(newGame(config(3, 9, { dice: false })).favourDeck).not.toContain('taste');
  });
  it('each card has a colour, and its bonus line counts with an upgrade of that colour (any one)', () => {
    expect(FAVOUR_COLOUR).toEqual({ fridge: 'fresh', taste: 'fresh', freeFruit: 'bulk', priority: 'bulk', gossip: 'special', ripe: 'special' });
    const c = config(3, 1);
    const s = newGame(c);
    const pl = s.players[0];
    const have = (ups: UpgradeId[]) => { pl.upgrades = ups; return (['fridge', 'taste', 'freeFruit', 'priority', 'gossip', 'ripe'] as FavourId[]).filter((id) => favourBonus(c, pl, id)); };
    expect(have([])).toEqual([]);
    expect(have(['premium'])).toEqual(['fridge', 'taste']);
    expect(have(['coldroom'])).toEqual(['fridge', 'taste']);
    expect(have(['juicebar'])).toEqual(['freeFruit', 'priority']);
    expect(have(['specialty', 'barrow'])).toEqual(['freeFruit', 'priority', 'gossip', 'ripe']);
    pl.upgrades = ['premium', 'ripening'];
    expect(favourBonus(config(3, 1, OLD), pl, 'fridge')).toBe(false);
  });
  it('the Charmer keeps the new cards before Gossip', () => {
    expect(CHARMER_KEEPS.indexOf('taste')).toBeLessThan(CHARMER_KEEPS.indexOf('gossip'));
    expect(CHARMER_KEEPS.indexOf('ripe')).toBeLessThan(CHARMER_KEEPS.indexOf('gossip'));
  });
});

describe('PLAN-182: the favour cards and their bonus lines', () => {
  it('Taste Test is played on a buying turn, once a day', () => {
    const { s, p } = buying('taste', {});
    const t = playFavour(s, p, 0);
    expect(t.players[p].tasteDay).toBe(t.day);
    t.players[p].favours = ['taste'];
    expect(canPlayFavour(t, p, 0)).toBe('You have already played Taste Test today');
  });
  it('Ripe and Ready: every Green mango shows 3 now', () => {
    const { s, p } = buying('ripe', { mango: [5, 4], grape: [2] });
    const t = playFavour(s, p, 0);
    expect(rack(t, p, 'mango')).toEqual([3, 3]);
    expect(rack(t, p, 'grape')).toEqual([2]);
  });
  it('Ripe and Ready with a Specialist upgrade: first a Green mango from the market, free', () => {
    const { s, p } = buying('ripe', { mango: [5] }, ['ripening']);
    s.market.mango = s.market.mango.map(() => 0);
    s.market.mango[4] = 2;
    const cash = s.players[p].cash;
    const t = playFavour(s, p, 0);
    expect(rack(t, p, 'mango')).toEqual([3, 3]);
    expect(t.market.mango[4]).toBe(1);
    expect(t.players[p].cash).toBe(cash);
    // without the upgrade: the market's mango stays
    const plain = buying('ripe', { mango: [5] });
    plain.s.market.mango = plain.s.market.mango.map(() => 0);
    plain.s.market.mango[4] = 2;
    expect(playFavour(plain.s, plain.p, 0).market.mango[4]).toBe(2);
  });
  it('Ripe and Ready needs a Green mango: on the rack, or (bonus line) at the market', () => {
    const none = buying('ripe', { grape: [3] });
    none.s.market.mango = none.s.market.mango.map(() => 0);
    expect(canPlayFavour(none.s, none.p, 0)).toBe('You have no Green mangoes');
    const market = buying('ripe', { grape: [3] }, ['specialty']);
    market.s.market.mango = market.s.market.mango.map(() => 0);
    expect(canPlayFavour(market.s, market.p, 0)).toBe('You have no Green mangoes');
    market.s.market.mango[3] = 1;
    expect(canPlayFavour(market.s, market.p, 0)).toBeNull();
    expect(rack(playFavour(market.s, market.p, 0), market.p, 'mango')).toEqual([3]);
  });
  it('Free Fruit with a Bulk upgrade: two dice of the same fruit', () => {
    for (const [ups, n] of [[[], 1], [['juicebar'], 2]] as [UpgradeId[], number][]) {
      const { s, p } = buying('freeFruit', {}, ups);
      s.market.apple = s.market.apple.map(() => 0);
      s.market.apple[5] = 3;
      const t = playFavour(s, p, 0, { fruit: 'apple', pos: 5 });
      expect(rack(t, p, 'apple')).toEqual(Array(n).fill(6));
      expect(t.market.apple[5]).toBe(3 - n);
    }
  });
  it('Fridge with a Fresh upgrade: tonight none of the stall\'s ripe dice drop', () => {
    const { s, p } = buying('fridge', { grape: [2] }, ['premium']);
    const t = playFavour(s, p, 0);
    expect(rack(t, p, 'grape')).toEqual([3]);
    expect(t.players[p].fridgeNight).toBe(t.day);
    expect(playFavour(buying('fridge', { grape: [2] }).s, p, 0).players[p].fridgeNight).toBeUndefined();
    // the night it is set for
    const e = evening({ grape: [3, 1], mango: [5] });
    e.players[0].fridgeNight = e.day;
    expect(leavingTonight(e, 0).grape).toBe(0);
    const n = night(e);
    expect(rack(n, 0, 'grape')).toEqual([1, 3]);
    expect(rack(n, 0, 'mango')).toEqual([4]);
  });
  it('Priority with a Bulk upgrade: one more die tomorrow, that day only', () => {
    for (const [ups, extra] of [[[], 0], [['barrow'], 1]] as [UpgradeId[], number][]) {
      let s = evening({}, ups);
      s.players[0].favours = ['priority'];
      s = playFavour(s, 0, 0);
      const base = buyLimit({ ...s.players[0], extraBuy: undefined }, s.config);
      s = night(s);
      expect(s.order[0]).toBe(0); // it buys first on Day 2
      expect(s.players[0].extraBuy ?? 0).toBe(extra);
      expect(buyLimit(s.players[0], s.config)).toBe(base + extra);
    }
  });
  it('Gossip with a Specialist upgrade: the next morning the stall also sees the walk-ins drawn for the day after', () => {
    for (const [ahead, seen] of [[false, false], [true, true]]) {
      const e = evening({}, ['ripening']);
      if (ahead) e.players[0].gossipAhead = e.day + 1;
      const s = night(e);
      expect(s.nextQueue.length).toBeGreaterThan(0);
      expect(s.nextQueue.every((c) => !!c.seenBy?.includes(0))).toBe(seen);
      expect(s.nextQueue.some((c) => c.seenBy?.includes(1))).toBe(false);
      expect(s.players[0].gossipAhead).toBeUndefined();
    }
  });
});

describe('PLAN-182: whole computer games', () => {
  /** Plays a computer game to the end; returns its final state. */
  const play = (c: GameConfig): GameState => {
    let s = newGame(c);
    for (let i = 0; i < 40000 && s.phase !== 'over'; i++) {
      if (s.phase === 'morning') { s = beginBuying(s); continue; }
      if (s.phase === 'reveal') { s = finishReveal(s); continue; }
      const next = aiStep(s);
      if (!next) throw new Error(`stuck in ${s.phase}`);
      s = next;
    }
    expect(s.phase).toBe('over');
    return s;
  };
  it('computers build pairs of a colour, name a fruit for every Specialty Stand, and never the Order Book', () => {
    let pairs = 0, built = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = play(config(4, seed, { marketDays: true }));
      for (const pl of s.players) {
        built += pl.upgrades.length;
        expect(pl.upgrades.length).toBeLessThanOrEqual(2);
        expect(pl.upgrades).not.toContain('orderbook');
        if (pl.upgrades.includes('specialty')) expect(FRUITS).toContain(pl.specialty);
        if (pl.upgrades.length === 2 && UPGRADE_COLOUR[pl.upgrades[0]] === UPGRADE_COLOUR[pl.upgrades[1]]) pairs++;
      }
    }
    expect(built).toBeGreaterThan(24);
    expect(pairs).toBeGreaterThan(0);
  });
  it('without colours no Cold Room, no Specialty Stand and no new favour card ever appears', () => {
    for (const seed of [1, 2]) {
      const s = play(config(4, seed, { marketDays: true, ...OLD }));
      for (const pl of s.players) {
        expect(pl.upgrades.filter((u) => u === 'coldroom' || u === 'specialty')).toEqual([]);
        expect(pl.stats.played ?? []).not.toContain('taste');
        expect(pl.stats.played ?? []).not.toContain('ripe');
      }
    }
  });
});

describe('PLAN-182: the cards and the evening sheet say what they do', () => {
  it('the upgrades: the payoff lines and the two new cards, in a Dice Market only', () => {
    setDiceMode(true);
    try {
      expect(upgradeText('premium')).toBe('+$1 on top of your price for the first Fresh die each customer buys from you. Never from a guest. With a Cold Room: every Fresh die.');
      expect(upgradeText('juicebar')).toMatch(/each die a Bargain customer \(1\+\) buys from you, and each Okay or Soft die others buy\..*\(4 with a Handcart\)\.$/);
      expect(upgradeText('coldroom')).toBe('Each night up to 2 of your dice showing 3 don\'t drop: mango first, then watermelon, apple, grape.');
      expect(upgradeText('specialty')).toBe('When you build it, name a fruit. +$1 for each die of that fruit a customer or guest buys from you.');
      expect(upgradePrice('juicebar')).toBe(5);
      const card = toStaticHtml(h(UpgradeCard, { id: 'coldroom' }));
      // PLAN-184: the printed card, its colour and words kept for a screen reader
      expect(card).toContain('Upgrade: Cold Room');
      expect(card).toContain('Fresh. $4 to build.');
      expect(card).toContain('col-fresh');
    } finally {
      setDiceMode(false);
    }
    expect(upgradeText('premium')).not.toMatch(/Cold Room/);
    expect(upgradePrice('juicebar')).toBe(6);
  });
  it('the favour cards: their colour and their bonus line, in a Dice Market only', () => {
    setDiceMode(true);
    try {
      const needs: Record<string, string> = { fridge: 'Fresh', taste: 'Fresh', freeFruit: 'Bulk', priority: 'Bulk', gossip: 'Specialist', ripe: 'Specialist' };
      for (const [id, colour] of Object.entries(needs)) expect(favourBonusLine(id as FavourId)?.needs).toBe(`With a ${colour} upgrade`);
      expect(favourBonusLine('scout')).toBeUndefined();
      const html = toStaticHtml(h(FavourCard, { id: 'ripe', hold: Infinity }));
      expect(html).toContain('Specialist. '); // PLAN-184: printed; the colour in the words for a screen reader
      expect(html).toContain('Every Green mango on your rack ripens now: it shows 3.');
      expect(html).toContain('With a Specialist upgrade: First take 1 Green mango from the market, free.');
    } finally {
      setDiceMode(false);
    }
    expect(favourBonusLine('ripe')).toBeUndefined();
  });
  it('the evening sheet offers the six in colour order, says which pairs with yours, and asks for the stand\'s fruit', () => {
    const s = evening({ grape: [3, 3] }, ['coldroom']);
    s.players[0].cash = 20;
    setDiceMode(true);
    try {
      const html = toStaticHtml(h(EveningPanel, { s, p: 0, onCard: () => undefined, pick: 'specialty', onPick: () => undefined, onFruit: () => undefined }));
      const at = (t: string) => html.indexOf(t);
      for (const t of ['Premium Display', 'Handcart', 'Juice Bar', 'Ripening Room', 'Specialty Stand']) expect(at(t)).toBeGreaterThan(-1);
      expect(at('Premium Display')).toBeLessThan(at('Handcart'));
      expect(at('Juice Bar')).toBeLessThan(at('Ripening Room'));
      expect(html).toContain('Fresh · pairs with yours');
      // the compact sheet hides the foot: a colour tag starts the text line, ticked when it pairs
      expect(html).toContain('<span class="uo-col" aria-hidden="true">✓ Fresh</span>');
      expect(html).toContain('<span class="uo-col" aria-hidden="true">Bulk</span>');
      expect(html).toContain('Tap a card to choose it. ✓ pairs with an upgrade you own.');
      expect(html).toContain('Name your Specialty Stand\'s fruit: +$1 for each die of it you sell. Suggested: grapes.');
    } finally {
      setDiceMode(false);
    }
  });
});
