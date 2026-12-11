// Dice Market 2.0: the screens of the Offer, Price and Rush steps (panels/DiceDay.tsx), what the table lays out for
// them (tableLayout.ts), the shared phone in the open Offer step (turn.ts, seats.ts), the mode's words (diceWords.ts,
// the set-up page), the market's trays and the results. Drawn without a browser, from real games; the rules themselves
// are tested in dice-market.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep, diceAction } from '../src/engine/ai';
import { DICE_EXTRA_CUSTOMERS, EVENT_CARDS, TRAITS, UPGRADES } from '../src/engine/data';
import {
  DICE_RULES, activePlayer, applyAction, beginBuying, finishReveal, newGame, offerCustomers, placedBy, publicView, ranking, rowCustomers, vpOf,
  type GameConfig, type GameState,
} from '../src/engine/game';
import { standing } from '../src/engine/story';
import { toStaticHtml, customerNumber, eventCardText } from '../src/ui/cards';
import { DICE_PORTRAIT, customerArt } from '../src/ui/deckArt';
import { setDiceMode } from '../src/ui/diceMode';
import { setDiceRush } from '../src/ui/diceRushShown';
import { traitText, upgradeText } from '../src/ui/diceWords';
import { DiceDay, LOST_WORD, REASON_WORD, cardPieces, offersOn, quickAsks, rushLineOf, rushTotals, stepLine } from '../src/ui/game/panels/DiceDay';
import { handOverAsk } from '../src/ui/game/panels/HandOver';
import { diceGameNumbers, diceMargin, finishWords } from '../src/ui/game/panels/Results';
import { handOverOf, turnOf } from '../src/ui/game/seats';
import { layoutOf, type LayoutFacts } from '../src/ui/game/tableLayout';
import { awaitsHandOver, openOffer } from '../src/ui/game/turn';
import { DICE_LINES, localGame } from '../src/ui/Setup';
import { diceMarketRows } from '../src/ui/table';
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

  it('the market keeps a row of cells for every two numbers its fullest tray holds', () => {
    const s = structuredClone(offer);
    s.market = { blueberry: [0, 0, 0], watermelon: [0, 0, 0, 0], apple: [0, 0, 0, 0, 0, 0], mango: [0, 0, 0, 0, 0] };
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
    expect(html).toContain('Your turn: tap a die, then a customer');
    expect(html).toMatch(/class="dd-die(?:(?! off)[^"])*"/);
    const rival = playTo(config(4, 21), (s) => s.phase === 'stall' && activePlayer(s) !== 0 && !s.offerPassed?.[0]);
    const rv = publicView(rival, 0);
    const waiting = toStaticHtml(h(DiceDay, { s: rv, c: controller(rv, { viewer: 0, active: activePlayer(rival), activeHuman: false, humans: [0] }) }));
    expect(waiting).not.toContain('data-a="dd-pass"');
    expect(waiting).toContain(`${rival.players[activePlayer(rival)].name} is placing`);
    expect(waiting).not.toMatch(/class="dd-die(?:(?! off)[^"])*"/);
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
    expect(html).toContain('price set');
  });

  it('the sheet has one row for each customer this stall offered to, from the least price to the most', () => {
    const p = activePlayer(price);
    const view = publicView(price, p);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: p, active: p, activeHuman: true, humans: [p] }) }));
    const rows = offerCustomers(view, p);
    expect(rows.length).toBeGreaterThan(0);
    for (const id of rows) expect(html).toContain(`data-a="dd-row-${id}"`);
    expect((html.match(/class="dd-row"/g) ?? []).length).toBe(rows.length);
    expect(html).toContain('data-a="dd-confirm"');
    expect(html).not.toContain('class="dd-board"');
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
    expect(handOverAsk(pricing)).toMatch(/asking prices/);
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
    expect(turned).not.toContain('class="dd-res');
    expect(turned).not.toContain('data-a="dd-continue"');
    // every asking price is on the table at that moment
    for (const r of view.results!.rush!) for (const o of r.offers) expect(turned).toContain(`asks $${o.ask}`);
    setDiceRush(null);
    const done = toStaticHtml(h(DiceDay, { s: view, c: { ...c, busy: false } }));
    expect(done).toContain('data-a="dd-continue"');
    expect((done.match(/class="dd-res /g) ?? []).length).toBe(view.results!.rush!.filter((r) => r.winner !== null).length);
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
    expect(text).toMatch(/most stars/);
    expect(text).toContain(`$${DICE_RULES.startCash}`);
    expect(text).toMatch(/one die/);
    expect(text).toMatch(/asking price/);
    expect(text).not.toMatch(/most money|go on sale|No price to set|\$15|takes unsold fruit away/);
    const cfg = localGame({ name: 'A', avatar: 'a' }, [{ kind: 'ai', level: 'normal', name: '' }], ['b'], ['B'], 10, 3, { perks: true, upgrades: true });
    expect(cfg).toMatchObject({ dice: true, days: 7 });
  });

  it('perks, upgrades and events say what they do in a Dice Market, and their standard words elsewhere', () => {
    setDiceMode(true);
    expect(traitText('nestegg')).toContain(`$${DICE_RULES.startCash + DICE_RULES.nestEgg} instead of $${DICE_RULES.startCash}`);
    expect(traitText('haggler')).toMatch(/level on dice, asking price and freshness/);
    expect(traitText('favourite')).toContain(`whole card you fill tips you $${DICE_RULES.tipJar}`);
    expect(upgradeText('premium')).toMatch(/ask \$1 more for each Fresh die/);
    expect(upgradeText('juicebar')).toMatch(/on top of your asking price/);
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
      expect(DICE_PORTRAIT[c.name]).toBeTruthy();
      expect(customerArt(c.name)).toMatch(/customers\/[a-z-]+\.svg$/);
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
