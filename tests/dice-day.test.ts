// Dice Market 2.0: the screens of the Offer, Price and Rush steps (panels/DiceDay.tsx), what the table lays out for
// them (tableLayout.ts), the shared phone in the open Offer step (turn.ts, seats.ts), the mode's words (diceWords.ts,
// the set-up page), the market's trays and the results. Drawn without a browser, from real games; the rules themselves
// are tested in dice-market.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep, diceAction } from '../src/engine/ai';
import { DICE_EXTRA_CUSTOMERS, EVENT_CARDS, FRUIT, FRUITS, TRAITS, UPGRADES } from '../src/engine/data';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182,
  DICE_BEFORE_150, DICE_BEFORE_151, DICE_RULES, activePlayer, applyAction, beginBuying, cardPrice, count, finishReveal, freeDice, fruitPriceMax, newGame, offerAt, offerCustomers, placedBy, priceFruits,
  publicView, ranking, rowCustomers, validateFruitPrices, vpOf,
  type FruitPrices, type GameConfig, type GameState, type RushCard,
} from '../src/engine/game';
import { standing } from '../src/engine/story';
import { toStaticHtml, customerNumber, eventCardText } from '../src/ui/cards';
import { customerArt } from '../src/ui/deckArt';
import { setDiceMode } from '../src/ui/diceMode';
import { setDiceRush } from '../src/ui/diceRushShown';
import { traitText, upgradeText } from '../src/ui/diceWords';
import { hiddenRackWords } from '../src/ui/gem';
import {
  DiceDay, LOST_WORD, REASON_WORD, TOO_DEAR, cardPieces, diceByFruit, offersOn, priceLines, quickAsks, rivalsLine, rushExtras, rushLineOf, rushTotals, sellLine, startPrices,
  stepLine, unitWords,
} from '../src/ui/game/panels/DiceDay';
import { handOverAsk } from '../src/ui/game/panels/HandOver';
import { diceGameNumbers, diceMargin, finishWords } from '../src/ui/game/panels/Results';
import { handOverOf, turnOf } from '../src/ui/game/seats';
import { layoutOf, type LayoutFacts } from '../src/ui/game/tableLayout';
import { awaitsHandOver, openOffer } from '../src/ui/game/turn';
import { DICE_LINES, localGame } from '../src/ui/Setup';
import { RivalDrop, Stalls, diceMarketRows, rackNote } from '../src/ui/table';
import { controller } from './table-controller';

// The screens are drawn here as plain HTML, once, with no page under them: each piece of state is its first value and
// nothing runs afterwards.
vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));

/** `people` persons first, then computers. */
const config = (n: number, seed: number, people = 1, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: i < people ? 'human' as const : 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-150: this file tests release 1.42.0's Offer step and rush (tests/dice-plan150.test.ts has the new ones)
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_150, ...DICE_BEFORE_151, ...over.diceRules },
});

/** Plays every stall by the computer's own choices (a person's seat too) until `stop`. */
function playTo(cfg: GameConfig, stop: (s: GameState) => boolean): GameState {
  let s = newGame(cfg);
  for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
    if (stop(s)) return s;
    if (s.phase === 'morning') { s = beginBuying(s); continue; }
    if (s.phase === 'reveal') { s = finishReveal(s); continue; }
    const p = activePlayer(s);
    const a = (s.phase === 'stall' || s.phase === 'bid') && p >= 0 ? diceAction(s, p) : null;
    const next = a ? applyAction(s, p, a) : p >= 0 ? aiActFor(s, p) : aiStep(s);
    if (!next) throw new Error(`nothing to play at ${s.phase}`);
    s = next;
  }
  if (stop(s)) return s;
  throw new Error('never reached');
}

const facts = (over: Partial<LayoutFacts> = {}): LayoutFacts => ({
  busy: false, myBidTurn: false, humans: [0], handedTo: null, bell: null, rung: false, show: null, revealDone: false,
  active: 0, activeHuman: false, viewer: 0, actor: 0, orderShow: null, night: false, rival: null, ...over,
});

const offer = playTo(config(4, 21), (s) => s.phase === 'stall' && (s.placements?.length ?? 0) >= 3);
const price = playTo(config(4, 21), (s) => s.phase === 'bid' && s.asks?.some((a) => a !== null && a.length > 0) === true && s.asks.some((a) => a === null));
const rush = playTo(config(4, 21), (s) => s.phase === 'reveal' && (s.results?.rush ?? []).some((c) => c.winner !== null));
const over = playTo(config(4, 21), (s) => s.phase === 'over');

describe('Dice Market 2.0: what the table lays out from the Offer step to the end of the rush', () => {
  it('the board lies in the middle; no stocking sheet, round table or bottom bar', () => {
    for (const s of [offer, price, rush]) {
      const t = layoutOf(publicView(s, 0), facts({ active: activePlayer(s) }), false, false, -1);
      expect(t).toMatchObject({ dice: true, middle: null, tableOn: false, bar: false });
    }
    const buy = playTo(config(4, 21), (s) => s.phase === 'buy');
    expect(layoutOf(publicView(buy, 0), facts(), false, false, -1)).toMatchObject({ dice: false, bar: true });
    // the night lies over everything, as in every game
    expect(layoutOf(publicView(rush, 0), facts({ night: true }), false, false, -1)).toMatchObject({ dice: false, middle: 'night' });
    // a standard game never has the board
    const std = playTo(config(3, 5, 1, { dice: undefined }), (s) => s.phase === 'stall');
    expect(layoutOf(publicView(std, 0), facts(), false, false, -1).dice).toBe(false);
  });

  it('PLAN-183: the person whose Offer turn it is gets the "Offer your dice" tip (the Offer step is played in the open)', () => {
    const seat = activePlayer(offer);
    const mine = layoutOf(publicView(offer, seat), facts({ active: seat, viewer: seat, actor: seat, activeHuman: true }), false, false, -1);
    expect(mine.coach?.id).toBe('dice-stall');
    expect(mine.coach?.title).toBe('Offer your dice');
    // not while a computer stall offers, and never online
    expect(layoutOf(publicView(offer, seat), facts({ active: seat, viewer: seat, activeHuman: false }), false, false, -1).coach?.id).not.toBe('dice-stall');
    expect(layoutOf(publicView(offer, seat), facts({ active: seat, viewer: seat, actor: seat, activeHuman: true }), true, false, -1).coach).toBeNull();
  });

  it('the market keeps a row of cells for every two numbers its fullest tray holds', () => {
    const s = structuredClone(offer);
    s.market = { grape: [0, 0, 0], watermelon: [0, 0, 0, 0], apple: [0, 0, 0, 0, 0, 0], mango: [0, 0, 0, 0, 0] };
    expect(diceMarketRows(s)).toBe(1);
    s.market.apple = [1, 0, 2, 0, 4, 3];
    expect(diceMarketRows(s)).toBe(2);
    s.market.apple = [1, 1, 2, 1, 4, 3];
    expect(diceMarketRows(s)).toBe(3);
  });
});

describe('Dice Market 2.0: the Offer step on the board', () => {
  it('every stall\'s dice on a card are drawn with that stall, in buying order', () => {
    const view = publicView(offer, 0);
    for (const c of rowCustomers(view)) {
      const on = offersOn(view, c.id);
      expect(on.map((o) => o.player)).toEqual(view.order.filter((p) => placedBy(view, p, c.id).length > 0));
      on.forEach((o) => expect(o.dice).toHaveLength(placedBy(view, o.player, c.id).length));
    }
    expect(rowCustomers(view).reduce((a, c) => a + offersOn(view, c.id).reduce((b, o) => b + o.dice.length, 0), 0)).toBe(offer.placements!.length);
  });

  it('on your turn the rack\'s dice are buttons and Pass is offered; on a rival\'s turn neither acts', () => {
    const mine = playTo(config(4, 21), (s) => s.phase === 'stall' && activePlayer(s) === 0);
    const view = publicView(mine, 0);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: 0, active: 0, activeHuman: true, humans: [0] }) }));
    expect(html).toContain('data-a="dd-pass"');
    // (PLAN-146: the line of the moment is drawn over the board, by the table; a die goes to a lit tray)
    expect(sellLine(view, 0, true, false, null).text).toBe('Your turn: tap a die, then a lit tray');
    expect(html).toMatch(/class="dice-rack-pc sl-die(?![-\w])(?:(?! off)[^"])*"/);
    const rival = playTo(config(4, 21), (s) => s.phase === 'stall' && activePlayer(s) !== 0 && !s.offerPassed?.[0]);
    const rv = publicView(rival, 0);
    const waiting = toStaticHtml(h(DiceDay, { s: rv, c: controller(rv, { viewer: 0, active: activePlayer(rival), activeHuman: false, humans: [0] }) }));
    expect(waiting).not.toContain('data-a="dd-pass"');
    expect(sellLine(rv, 0, false, false, null).text).toContain(`${rival.players[activePlayer(rival)].name} is placing`);
    expect(waiting).toContain('offering'); // (PLAN-159: the offer-order bar marks the stall placing now)
    expect(waiting).toMatch(/class="dice-rack-pc sl-die/);
    expect(waiting).not.toMatch(/class="dice-rack-pc sl-die(?![-\w])(?:(?! off)[^"])*"/);
  });

  it('a card says its stars, its prices, which dice it takes, and how much of it each stall has filled', () => {
    const view = publicView(offer, 0);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: 0, active: activePlayer(offer), activeHuman: false, humans: [0] }) }));
    for (const c of rowCustomers(view)) {
      expect(html).toContain(`data-a="dd-c${c.id}"`);
      for (const o of offersOn(view, c.id)) expect(html).toContain(`${o.dice.length} of ${cardPieces(c)} pieces`);
    }
    expect(html).toMatch(/\d stars? for the whole card/);
    expect(html).toContain('dice showing');
  });
});

describe('Dice Market 2.0: the Price step is secret', () => {
  it('a rival\'s asking prices are not in what a stall is given, so the board cannot print them', () => {
    const done = price.asks!.findIndex((a) => a !== null && a.length > 0);
    const other = price.players.findIndex((_, p) => p !== done);
    const view = publicView(price, other);
    expect(view.asks![done]).toEqual([]);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: other, active: activePlayer(price), activeHuman: false, humans: [other] }) }));
    for (const a of price.asks![done]!) expect(html).not.toContain(`asks $${a.price}`);
    // (PLAN-146: the line over the main button says which stalls have set their prices, never a price)
    expect(html).toContain('aria-label="prices set"');
  });

  it('with one asking price per customer (PLAN-145 set-up A) the sheet has one row for each customer this stall offered to, from the least price to the most', () => {
    const old = playTo(config(4, 21, 1, { diceRules: { fruitPricing: false, hiddenRacks: false } }), (s) => s.phase === 'bid' && s.asks?.some((a) => a === null) === true);
    const p = activePlayer(old);
    const view = publicView(old, p);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [p] }) }));
    const rows = offerCustomers(view, p);
    expect(rows.length).toBeGreaterThan(0);
    for (const id of rows) expect(html).toContain(`data-a="dd-row-${id}"`);
    expect((html.match(/class="dd-row"/g) ?? []).length).toBe(rows.length);
    expect(html).toContain('data-a="dd-confirm"');
    expect(html).not.toContain('class="dd-board"');
    expect(html).not.toContain('dd-dial');
    expect(stepLine(view, p, true, false).text).toBe('Set one price for each customer');
    expect(quickAsks(1, 12)).toEqual([1, 6, 12]);
    expect(quickAsks(1, 1)).toEqual([1]);
    expect(quickAsks(1, 2)).toEqual([1, 2]);
  });

  it('a shared phone: no hand-over in the open Offer step, a hand-over before each person\'s prices', () => {
    const two = playTo(config(3, 9, 2), (s) => s.phase === 'stall' && s.players[activePlayer(s)]?.kind === 'human');
    expect(openOffer(two)).toBe(true);
    expect(awaitsHandOver(two, null)).toBe(false);
    expect(handOverOf(two, turnOf(two, null, false), true, null, false, false).needHandoff).toBe(false);
    const pricing = playTo(config(3, 9, 2), (s) => s.phase === 'bid' && s.players[activePlayer(s)]?.kind === 'human');
    const who = activePlayer(pricing);
    const otherPerson = who === 0 ? 1 : 0;
    expect(openOffer(pricing)).toBe(false);
    expect(awaitsHandOver(pricing, otherPerson)).toBe(true);
    expect(handOverOf(pricing, turnOf(pricing, null, false), true, otherPerson, false, false).needHandoff).toBe(true);
    expect(handOverOf(pricing, turnOf(pricing, null, false), true, who, false, false).needHandoff).toBe(false);
    expect(handOverAsk(pricing)).toBe('Your turn to set your prices. Keep them to yourself.');
    expect(handOverAsk({ ...pricing, config: { ...pricing.config, diceRules: { fruitPricing: false } } })).toMatch(/asking prices/);
    // a standard game's stocking step is still handed over
    const std = playTo(config(3, 9, 2, { dice: undefined }), (s) => s.phase === 'stall');
    expect(openOffer(std)).toBe(false);
    expect(awaitsHandOver(std, null)).toBe(true);
  });
});

describe('Dice Market 2.0: the rush on the board', () => {
  it('each customer says who sold, for how much and why, the stars, and that the other dice go back', () => {
    const view = publicView(rush, 0);
    for (const r of view.results!.rush!) {
      const line = rushLineOf(view, r, 0);
      if (r.winner === null) { expect(line).toMatch(/left/); continue; }
      expect(line).toContain(`$${r.paid}`);
      expect(line).toContain(r.complete ? 'whole card' : 'part order');
      if (r.reason && r.reason !== 'alone') expect(line).toContain(REASON_WORD[r.reason]);
      if (r.offers.length > 1) expect(line).toContain('other dice go back');
    }
    expect(Object.values(REASON_WORD).every((w) => w.length > 0)).toBe(true);
    expect(LOST_WORD.price).toBe('asked more');
  });

  it('nothing of a customer still to come is settled on the board; once the rush is over everything is, with the day\'s totals', () => {
    const view = publicView(rush, 0);
    const c = controller(view, { viewer: 0, active: -1, activeHuman: false, humans: [0], busy: true });
    setDiceRush(0);
    const turned = toStaticHtml(h(DiceDay, { s: view, c }));
    expect(turned).toContain('Every price is turned over');
    expect(turned).not.toContain('data-a="dd-res-');
    expect(turned).not.toContain('class="sl-lose');
    expect(turned).not.toContain('data-a="dd-continue"');
    // every asking price is on the table at that moment
    for (const r of view.results!.rush!) for (const o of r.offers) expect(turned).toContain(o.count ? `asks $${o.ask}` : TOO_DEAR);
    setDiceRush(null);
    const done = toStaticHtml(h(DiceDay, { s: view, c: { ...c, busy: false } }));
    expect(done).toContain('data-a="dd-continue"');
    expect((done.match(/data-a="dd-res-/g) ?? []).length).toBe(view.results!.rush!.filter((r) => r.winner !== null).length);
    // PLAN-146: the day's standings, a row for each stall, only once the day is settled
    expect(turned).not.toContain('class="sl-res');
    for (const p of view.order) expect(done).toContain(`data-a="dd-tot-${p}"`);
    const totals = rushTotals(view);
    expect(totals.map((t) => t.player)).toEqual(view.order);
    totals.forEach((t) => {
      expect(t.cash).toBe(view.results!.income[t.player]);
      expect(t.vp).toBe(view.results!.rush!.reduce((a, r) => a + (r.winner === t.player ? r.vpAwarded : 0), 0));
    });
  });

  it('the line over the board names the step', () => {
    expect(stepLine(publicView(offer, 0), 0, false, false).step).toBe('Offer');
    expect(stepLine(publicView(price, 0), 0, false, false).step).toBe('Price');
    expect(stepLine(publicView(rush, 0), 0, false, false).step).toBe('Rush');
  });
});

describe('Dice Market 2.0: the words of the mode', () => {
  it('the set-up page states the new rules, and none of the trial\'s', () => {
    const text = DICE_LINES.join(' ');
    expect(text).toMatch(/most cash/); // PLAN-169
    expect(text).not.toMatch(/\bstars?\b/);
    expect(text).toContain(`$${DICE_RULES.startCash}`);
    expect(text).toMatch(/one die/);
    expect(text).toMatch(/one price for each fruit/);
    expect(text).toMatch(/how many dice you hold/);
    expect(text).not.toMatch(/asking price|open to the table/);
    expect(text).not.toMatch(/most money|go on sale|No price to set|\$15|takes unsold fruit away/);
    const cfg = localGame({ name: 'A', avatar: 'a' }, [{ kind: 'ai', level: 'normal', name: '' }], ['b'], ['B'], 10, 3, { perks: true, upgrades: true });
    expect(cfg).toMatchObject({ dice: true, days: 7 });
  });

  it('perks, upgrades and events say what they do in a Dice Market, and their standard words elsewhere', () => {
    setDiceMode(true);
    // PLAN-149: starting cash goes by Day 1's buying order, so the Nest Egg says what it adds
    expect(traitText('nestegg')).toBe(`Start with $${DICE_RULES.nestEgg} more. Buy first on Day 3.`);
    // PLAN-179: the Haggler before freshness, the Charmer's choice of two, Shade Cloth for two dice
    expect(traitText('haggler')).toBe('When your price is level with a rival\'s, the customer buys your dice first, before freshness is compared.');
    expect(traitText('charmer')).toBe('Start with 1 favour card. Whenever you earn a favour card, draw two and keep one.');
    expect(traitText('keeper')).toBe('Each night, name 1 fruit. Up to 2 of your ripe dice of it, the oldest first, don\'t drop that night.');
    expect(traitText('favourite')).toContain(`whole card you fill tips you $${DICE_RULES.tipJar}`);
    // PLAN-145: the Premium Display raises no ceiling now; it pays on top, like the Juice Bar's tip
    expect(upgradeText('premium')).toBe(`+$${DICE_RULES.premiumAsk} on top of your price for the first Fresh die each customer buys from you. Never from a guest. With a Cold Room: every Fresh die.`);
    // PLAN-182 (colours): the Juice Bar also tips on every die a Bargain customer buys
    expect(upgradeText('juicebar')).toMatch(/on top of your price for each die a Bargain customer \(1\+\) buys from you, and each Okay or Soft die others buy/);
    expect(upgradeText('ripening')).toBe(UPGRADES.ripening.text);
    const festival = EVENT_CARDS.find((e) => e.id === 'festival')!;
    expect(eventCardText(festival)).not.toMatch(/5 customers/);
    expect(eventCardText(EVENT_CARDS.find((e) => e.id === 'pasarMalam')!)).toMatch(/offered today and did not sell/);
    setDiceMode(false);
    expect(traitText('nestegg')).toBe(TRAITS.nestegg.text);
    expect(upgradeText('premium')).toBe(UPGRADES.premium.text);
    expect(eventCardText(festival)).toBe(festival.text);
  });

  it('each of the mode\'s own 12 customers has a face, a title and a number', () => {
    for (const c of DICE_EXTRA_CUSTOMERS) {
      expect(customerArt(c.name)).toMatch(new RegExp(`art-ticket/customers/${c.name.toLowerCase()}\\.webp$`));
      expect(customerNumber(c.name)).toBeGreaterThan(36);
    }
    expect(customerNumber('John')).toBe(1);
  });
});

describe('Dice Market 2.0: the end of the game', () => {
  it('the count is in stars, then cash; each stall\'s numbers come from the days\' results', () => {
    const order = ranking(over);
    for (let k = 1; k < order.length; k++) expect(vpOf(over, order[k - 1])).toBeGreaterThanOrEqual(vpOf(over, order[k]));
    const words = finishWords(over, 0);
    expect(words.margin).toBe(diceMargin(over, order, words.shared));
    expect(words.margin).toMatch(/star|Level on stars/);
    over.players.forEach((pl, p) => {
      const n = diceGameNumbers(over, p);
      expect(n.cards).toBe((pl.cards ?? []).length);
      expect(n.dice).toBeGreaterThanOrEqual(n.cards + n.part);
    });
    expect(standing(over, order[0]).text).not.toMatch(/\$\d+ ahead of/);
  });
});

// ---------- PLAN-145: hidden racks, and one price for each fruit ----------

/** The same game with every rival's dice that stand on no customer swapped for as many Soft grapes: what `keep`
 *  may see of the table must not change. */
function scrambled(s: GameState, keep: number): { s: GameState; moved: number } {
  const x = structuredClone(s);
  let moved = 0;
  x.players.forEach((pl, i) => {
    if (i === keep) return;
    const free = freeDice(x, i);
    let n = 0;
    for (const f of FRUITS) free[f].forEach((k, pos) => { n += k; pl.stock[f][pos] -= k; });
    pl.stock.grape[0] += n;
    moved += n;
  });
  return { s: x, moved };
}

const stallsHtml = (view: GameState, viewer: number) => {
  setDiceMode(true);
  const html = toStaticHtml(h(Stalls, { s: view, viewer, boards: {}, open: null, onOpen: () => undefined, onClose: () => undefined, off: [] }));
  setDiceMode(false);
  return html;
};
const FACE = /data-a="rack-(grape|watermelon|apple|mango)-/;

describe('PLAN-145: a rival\'s rack is hidden', () => {
  it('a hidden rack says how many dice it holds, and nothing else', () => {
    expect([0, 1, 5].map(hiddenRackWords)).toEqual(['no dice', '1 die, hidden', '5 dice, hidden']);
    expect(rackNote(offer)).toBe('The rack is hidden: you see how many dice it holds, and each die once it is placed on a customer. Prices stay secret until the rush.');
    expect(rackNote({ ...offer, config: { ...offer.config, diceRules: { hiddenRacks: false, fruitPricing: false } } })).toBe('The rack is open to all; asking prices stay secret until the rush.');
  });

  it('the stall list draws one blank die for each die a rival holds; your own rack stays open to you', () => {
    const view = publicView(offer, 0);
    const html = stallsHtml(view, 0);
    offer.players.forEach((pl, p) => {
      if (p !== 0) expect(html).toContain(`${pl.name}'s rack: ${hiddenRackWords(count(pl.stock))}`);
    });
    const rivals = offer.players.reduce((a, pl, p) => a + (p === 0 ? 0 : count(pl.stock)), 0);
    expect(rivals).toBeGreaterThan(0);
    expect((html.match(/data-a="rack-blank"/g) ?? []).length).toBe(rivals);
    // the only dice drawn with a face are this stall's own
    expect((html.match(new RegExp(FACE.source, 'g')) ?? []).length).toBe(count(offer.players[0].stock));
    expect(html).toContain('A rival\'s rack is hidden');
    // with open racks (set-up A) every die is drawn, as before
    const open: GameState = { ...offer, config: { ...offer.config, diceRules: { hiddenRacks: false } } };
    const was = stallsHtml(publicView(open, 0), 0);
    expect(was).not.toContain('rack-blank');
    expect((was.match(new RegExp(FACE.source, 'g')) ?? []).length).toBe(offer.players.reduce((a, pl) => a + count(pl.stock), 0));
  });

  it('nothing on the table changes when a rival\'s unplaced dice are other dice: the list, the board, a rival\'s pop-up', () => {
    const other = scrambled(offer, 0);
    expect(other.moved).toBeGreaterThan(0);
    const a = publicView(offer, 0), b = publicView(other.s, 0);
    expect(stallsHtml(b, 0)).toBe(stallsHtml(a, 0));
    const board = (v: GameState) => toStaticHtml(h(DiceDay, { s: v, c: controller(v, { viewer: 0, active: activePlayer(offer), activeHuman: false, humans: [0] }) }));
    expect(board(b)).toBe(board(a));
    const drop = (v: GameState) => toStaticHtml(h(RivalDrop, { s: v, p: 1, onClose: () => undefined }));
    expect(drop(b)).toBe(drop(a));
    expect(drop(a)).toContain(`Rack: ${hiddenRackWords(count(offer.players[1].stock))}`);
    expect(drop(a)).not.toMatch(FACE);
    // (the check bites: with open racks the list does change)
    const open = (s: GameState): GameState => ({ ...s, config: { ...s.config, diceRules: { hiddenRacks: false } } });
    expect(stallsHtml(publicView(open(other.s), 0), 0)).not.toBe(stallsHtml(publicView(open(offer), 0), 0));
  });

  it('a shared phone: the rack of the person whose turn it is lies covered until they tap it, and no rack stands open in the list', () => {
    const two = playTo(config(3, 9, 2), (s) => s.phase === 'stall' && s.players[activePlayer(s)]?.kind === 'human');
    const p = activePlayer(two);
    const view = publicView(two, p);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [0, 1] }) }));
    expect(html).toContain('data-a="dd-cover"');
    expect(html).toContain(`${two.players[p].name}: tap to show your rack`);
    expect(html).not.toContain('class="sl-die');
    expect(html).not.toContain('data-a="dd-pass"');
    const list = stallsHtml(view, p);
    expect(list).not.toMatch(FACE);
    expect((list.match(/data-a="rack-blank"/g) ?? []).length).toBe(two.players.reduce((a, pl) => a + count(pl.stock), 0));
    // one person against computers needs no cover; nor does a shared phone with open racks
    const solo = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [p] }) }));
    expect(solo).not.toContain('dd-cover');
    expect(solo).toContain('data-a="dd-pass"');
    const openView = publicView({ ...two, config: { ...two.config, diceRules: { hiddenRacks: false } } }, p);
    expect(toStaticHtml(h(DiceDay, { s: openView, c: controller(openView, { viewer: p, active: p, activeHuman: true, humans: [0, 1] }) }))).not.toContain('dd-cover');
  });
});

describe('PLAN-145: one price for each fruit', () => {
  it('the words: dice by kind and prices by fruit, in the fruits\' order', () => {
    expect(diceByFruit([{ fruit: 'mango', pos: 2 }, { fruit: 'apple', pos: 3 }, { fruit: 'apple', pos: 1 }])).toBe('2 apples + 1 mango');
    expect(diceByFruit([{ fruit: 'grape', pos: 0 }])).toBe('1 grape');
    expect(unitWords({ mango: 7, apple: 4 })).toBe('apple $4, mango $7');
  });

  it('the panel has four places in the fruits\' order, a dial for each fruit placed, and starts where no die is too dear', () => {
    const p = activePlayer(price);
    const view = publicView(price, p);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [p] }) }));
    const at = FRUITS.map((f) => html.indexOf(`data-a="dd-dial-${f}"`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const mine = priceFruits(view, p);
    expect(mine.length).toBeGreaterThan(0);
    expect((html.match(/class="sl-fc-flat">not offered</g) ?? []).length).toBe(FRUITS.length - mine.length);
    const start = startPrices(view, p);
    expect(Object.keys(start).sort()).toEqual([...mine].sort());
    expect(validateFruitPrices(view, p, start)).toBeNull();
    for (const f of mine) {
      expect(html).toContain(`data-a="dd-unit-${f}" aria-live="polite">$${start[f]}<`);
      expect(html).toContain(`from $${DICE_RULES.minAsk} to $${fruitPriceMax(view, p, f)}`);
    }
    const lines = priceLines(view, p, start);
    expect(lines.map((l) => l.id)).toEqual(offerCustomers(view, p));
    for (const l of lines) {
      const o = offerAt(view, p, l.id, start);
      expect(l.dear).toEqual([]);
      expect(o.out).toEqual([]);
      expect(l.text).toBe(`${l.name} · ${diceByFruit(o.dice)} · $${o.ask}`);
      expect(l.state).toBe(o.complete ? 'whole' : 'part');
      expect(html).toContain(`data-a="dd-line-${l.id}"`);
      // a rival's dice are counted on the line; a price of theirs never is
      expect(rivalsLine(view, p, l.id, o.dice.length)).not.toContain('$');
    }
    expect(html).toContain('data-a="dd-confirm"');
    expect(html).not.toContain('class="dd-board"');
    expect(html).not.toContain('data-a="dd-row-');
    expect(stepLine(view, p, true, false).text).toBe('Set one price for each fruit');
  });

  it('a fruit priced above a card\'s own price: the line says which dice come back, and what is left of the offer', () => {
    // a stall that placed one fruit on customers who pay different prices for it
    const split = (s: GameState, p: number) => priceFruits(s, p).find((f) => new Set(placedBy(s, p).filter((x) => x.fruit === f)
      .map((x) => cardPrice(s, rowCustomers(s).find((c) => c.id === x.customer)!, f))).size > 1);
    let found: { s: GameState; p: number } | null = null;
    for (let seed = 1; seed <= 60 && !found; seed++) {
      try {
        const s = playTo(config(4, seed), (x) => x.phase === 'bid' && x.players.some((_, p) => x.asks?.[p] === null && !!split(x, p)));
        found = { s, p: s.players.findIndex((_, p) => s.asks?.[p] === null && !!split(s, p)) };
      } catch (e) {
        if (!(e instanceof Error) || e.message !== 'never reached') throw e;
      }
    }
    expect(found).not.toBeNull();
    const { s, p } = found!;
    const view = publicView(s, p);
    const f = split(view, p)!;
    const prices: FruitPrices = { ...startPrices(view, p), [f]: fruitPriceMax(view, p, f) };
    expect(validateFruitPrices(view, p, prices)).toBeNull();
    const lines = priceLines(view, p, prices);
    const dear = lines.filter((l) => l.dear.length > 0);
    expect(dear.length).toBeGreaterThan(0);
    for (const l of dear) {
      const c = rowCustomers(view).find((x) => x.id === l.id)!;
      const n = placedBy(view, p, c.id).filter((x) => x.fruit === f).length;
      expect(l.dear).toEqual([`${FRUIT[f].plural} too pricey for ${l.name} (pays $${cardPrice(view, c, f)}): ${n === 1 ? '1 die comes back' : `${n} dice come back`}`]);
      expect(l.offer.out).toHaveLength(n);
      expect(l.state).not.toBe('whole');
      if (l.offer.dice.length === 0) { expect(l.state).toBe('none'); expect(l.text).toBe(`${l.name} · no offer`); }
    }
    // the customer who pays the top price still takes the fruit
    expect(lines.some((l) => l.offer.dice.some((d) => d.fruit === f))).toBe(true);
  });

  it('the rush turns every stall\'s prices over, marks dice that were too dear, and says the Premium Display\'s bonus like the Juice Bar\'s tip', () => {
    const view = publicView(rush, 0);
    const c = controller(view, { viewer: 0, active: -1, activeHuman: false, humans: [0], busy: true });
    setDiceRush(0);
    const turned = toStaticHtml(h(DiceDay, { s: view, c }));
    setDiceRush(null);
    const priced = view.order.filter((p) => Object.keys(view.fruitAsks?.[p] ?? {}).length > 0);
    expect(priced.length).toBeGreaterThan(0);
    for (const p of priced) {
      expect(turned).toContain(`data-a="dd-units-${p}"`);
      expect(turned).toContain(`: ${unitWords(view.fruitAsks![p]!)}"`);
    }
    for (const r of view.results!.rush!) for (const o of r.offers) expect(turned).toContain(`Prices: ${unitWords(o.unit!)}`);
    // a customer where one stall's dice were too dear, and the winner had a Premium Display
    const card = view.results!.rush!.find((r) => r.winner !== null)!;
    const first = card.offers[0];
    const made: RushCard = { ...card, premium: 2, offers: [{ ...first, dice: [], count: 0, ask: 0, total: 0, won: false, why: 'quantity', out: first.dice }, ...card.offers.slice(1)] };
    expect(rushLineOf(view, made, 0)).toContain(`$${card.paid}${card.juice ? ` + $${card.juice} juice` : ''} + $2 Premium Display`);
    expect(rushLineOf(view, made, 0)).toContain('other dice go back');
    expect(rushExtras(made)).toBe(card.juice + 2);
    const shown: GameState = { ...view, results: { ...view.results!, rush: view.results!.rush!.map((r) => (r === card ? made : r)) } };
    const done = toStaticHtml(h(DiceDay, { s: shown, c: { ...c, busy: false } }));
    expect(done).toContain('Too pricey for this customer, back on the rack');
    expect(done).toContain('>Too pricey<');
    expect(done).toContain(`back · ${TOO_DEAR}`);
    expect(done).toContain(`+$${card.paid + card.juice + 2}`);
    expect(done).toContain('$2 display');
  });
});
