// PLAN-146, the four selling screens (Offer, Price, Rush, Settled): the row of customer cards stands at the same place
// on each of them, with a zone of one height under every card; the cards never shrink (the row scrolls sideways); and
// what lies under the row is the step's own (the rivals' line, the price book, the price table, the standings).
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { aiActFor, aiStep, diceAction } from '../src/engine/ai';
import { DICE_BEFORE_169, DICE_BEFORE_172, DICE_BEFORE_173, DICE_BEFORE_174, DICE_BEFORE_175, DICE_BEFORE_179, DICE_BEFORE_182, DICE_BEFORE_183,
  DICE_BEFORE_150, DICE_BEFORE_151, activePlayer, applyAction, beginBuying, finishReveal, newGame, priceFruits, publicView, rowCustomers, rushSales,
  type GameConfig, type GameState, type RushOffer,
} from '../src/engine/game';
import { toStaticHtml } from '../src/ui/cards';
import { setDiceRush } from '../src/ui/diceRushShown';
import { LOST_SHORT, LOST_TAG, OfferLine, PricingLine, SELL, laneMode, lostShort, lostTag, sellBelow, sellSize, soldNeed, standWord, zoneLeast } from '../src/ui/diceSell';
import { DiceDay, TOO_DEAR, rackPerRow, rackTwoRails, scrollFor, sellLine } from '../src/ui/game/panels/DiceDay';
import { controller } from './table-controller';

vi.mock('preact/hooks', async (original) => ({
  ...(await original<typeof import('preact/hooks')>()),
  useState: <T,>(first: T | (() => T)) => [typeof first === 'function' ? (first as () => T)() : first, () => undefined],
  useEffect: () => undefined,
  useRef: <T,>(current: T) => ({ current }),
}));
beforeEach(() => setDiceRush(null));

const config = (n: number, seed: number, over: Partial<GameConfig> = {}): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: i === 0 ? 'human' as const : 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: false, core: true, street: false, pulse: false, seed, dice: true, ...over,
  // PLAN-169: these tests play the rules with stars (DICE_BEFORE_169) unless a test names its own
  diceRules: 'diceRules' in over && !over.diceRules ? undefined : { ...DICE_BEFORE_169, ...DICE_BEFORE_172, ...DICE_BEFORE_173, ...DICE_BEFORE_174, ...DICE_BEFORE_175, ...DICE_BEFORE_179, ...DICE_BEFORE_182, ...DICE_BEFORE_183, ...over.diceRules },
});

/** Plays every stall by the computer's own choices (the person's seat too) until `stop`. */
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

/** The four screens of one day, drawn for stall 0: Offer (its turn), Price (its prices to set), Rush (prices turned), Settled. */
function fourScreens(n: number, seed: number): Record<'offer' | 'price' | 'rush' | 'settled', { html: string; view: GameState }> {
  const price = playTo(config(n, seed), (s) => s.phase === 'bid' && s.asks?.[0] === null && priceFruits(s, 0).length > 0);
  const day = price.day;
  const offer = playTo(config(n, seed), (s) => s.day === day && s.phase === 'stall' && activePlayer(s) === 0 && (s.placements?.length ?? 0) > 0);
  const rush = playTo(config(n, seed), (s) => s.day === day && s.phase === 'reveal');
  const draw = (g: GameState, mine: boolean, at: number | null | undefined) => {
    const view = publicView(g, 0);
    if (at !== undefined) setDiceRush(at);
    const html = toStaticHtml(h(DiceDay, { s: view, c: controller(view, { viewer: 0, active: mine ? 0 : -1, activeHuman: mine, humans: [0], busy: at !== undefined && at !== null }) }));
    setDiceRush(null);
    return { html, view };
  };
  return { offer: draw(offer, true, undefined), price: draw(price, true, undefined), rush: draw(rush, false, 0), settled: draw(rush, false, null) };
}

const rowOf = (html: string) => /<div class="dp-row[^"]*" style="([^"]*)"/.exec(html)?.[1] ?? '';
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('the zone under the cards', () => {
  it('is as tall as the screen leaves, never less than the day\'s largest tray, never more than the most', () => {
    // a tall phone, four stalls: all the room down to the tallest thing that lies under the cards on any step
    const room = 844 - 351;
    const tall = sellSize(room, 4, 3);
    expect(tall.zone).toBe(room - sellBelow(4) - SELL.gap);
    expect(tall.long).toBe(false);
    expect(tall.die).toBe(20);
    // a short phone: the least, and the page scrolls
    const short = sellSize(640 - 281, 4, 3);
    expect(short.zone).toBe(zoneLeast(4, 3));
    expect(short.long).toBe(true);
    expect(short.die).toBe(14);
    // a tablet: no taller than the most
    expect(sellSize(1200, 4, 3).zone).toBe(SELL.zoneMax);
    // before the screen is measured: a fixed height, so nothing jumps between steps
    expect(sellSize(null, 4, 3)).toEqual(sellSize(null, 4, 3));
    expect(sellSize(null, 4, 3).long).toBe(false);
  });

  it('holds the tray of the largest card: two slots to a row, each a full tap target, under the rivals\' lines', () => {
    expect(SELL.slot).toBeGreaterThanOrEqual(44);
    for (const stalls of [2, 4, 6]) {
      for (const pieces of [1, 2, 3, 4]) {
        const rows = Math.ceil(pieces / 2);
        expect(zoneLeast(stalls, pieces)).toBeGreaterThanOrEqual(SELL.rival + SELL.trayHead + rows * SELL.slot);
        expect(sellSize(100, stalls, pieces).zone).toBeGreaterThanOrEqual(zoneLeast(stalls, pieces));
      }
    }
    // with five or six stalls the rivals get a second line
    expect(zoneLeast(6, 4)).toBeGreaterThan(zoneLeast(4, 4));
  });

  it('does not depend on the step: what lies under it is sized for the tallest of the four', () => {
    for (const stalls of [2, 3, 4, 5, 6]) {
      expect(sellBelow(stalls)).toBeGreaterThanOrEqual(18 + 116 + 34 + 30 + 68);
      expect(sellBelow(stalls)).toBeGreaterThanOrEqual(25 * stalls + 66);
      expect(sellBelow(stalls)).toBeGreaterThanOrEqual(28 * stalls + 68);
    }
  });

  it('draws the rush\'s lanes so that the card with the most offers shows every one of them', () => {
    expect(laneMode(211, 20, 1)).toBe('roomy');
    expect(laneMode(211, 20, 3)).toBe('roomy');
    expect(laneMode(250, 20, 4)).toBe('two');
    expect(laneMode(211, 20, 4)).toBe('one');
    expect(laneMode(142, 14, 2)).toBe('two');
    expect(laneMode(142, 14, 3)).toBe('one');
    expect(laneMode(211, 20, 6)).toBe('one');
    // one line a lane is 22px: six stalls fit the least zone
    expect(6 * 22).toBeLessThanOrEqual(zoneLeast(6, 4));
  });
});

describe('the same row of cards on all four steps', () => {
  for (const n of [2, 4, 6]) {
    it(`${n} stalls: the same cards in the same order, with a zone of the same height under each`, () => {
      const scr = fourScreens(n, 21);
      const cards = rowCustomers(scr.offer.view).map((c) => c.id);
      expect(cards.length).toBeGreaterThan(0);
      const style = rowOf(scr.offer.html);
      expect(style).toMatch(/--dp-zone:\d+px/);
      for (const k of ['offer', 'price', 'rush', 'settled'] as const) {
        const { html, view } = scr[k];
        expect(rowCustomers(view).map((c) => c.id)).toEqual(cards);
        // the row's own sizes (cards across, lines of fruit) are the same on every step; the zone's height is the
        // Offer step's while dice are offered and settled, one line in the Price step and a cell once the day is settled
        // (PLAN-186, the owner's UX mockups)
        expect(rowOf(html)).toBe(k === 'price' ? style.replace(/--dp-zone:\d+px/, '--dp-zone:52px') : k === 'settled' ? style.replace(/--dp-zone:\d+px/, '--dp-zone:64px') : style);
        const at = cards.map((id) => html.indexOf(`data-a="dd-c${id}"`));
        expect(at.every((i) => i >= 0)).toBe(true);
        expect([...at].sort((a, b) => a - b)).toEqual(at);
        expect(count(html, 'class="dp-zone"')).toBe(cards.length);
        // the cards never shrink: the row is the fixed-width one that scrolls
        expect(html).toMatch(/class="dp-row[^"]* fixed /);
        // no list of stalls on the selling screens (the header's pill opens it)
        expect(html).not.toContain('dice-stalls');
        expect(html).not.toContain('class="stalls');
      }
    });
  }

  it('each step lays its own things under the row, and only its own', () => {
    const scr = fourScreens(4, 21);
    const has = (html: string) => ({
      line: /class="sl-line[ "]/.test(html) || html.includes('data-a="turn-bar"'), rack: html.includes('class="sl-shelf"'), book: html.includes('class="sl-pb"'),
      lock: html.includes('data-a="dd-confirm"'), table: html.includes('class="sl-ptab'), all: html.includes('data-a="dd-skip"'),
      res: html.includes('class="sl-sum"'), go: html.includes('data-a="dd-continue"'), pass: html.includes('data-a="dd-pass"'),
    });
    expect(has(scr.offer.html)).toEqual({ line: true, rack: true, pass: true, book: false, lock: false, table: false, all: false, res: false, go: false });
    // (the Price step's line says which stalls have set their prices)
    expect(has(scr.price.html)).toEqual({ line: true, rack: false, pass: false, book: true, lock: true, table: false, all: false, res: false, go: false });
    expect(has(scr.rush.html)).toEqual({ line: false, rack: false, pass: false, book: false, lock: false, table: true, all: true, res: false, go: false });
    expect(has(scr.settled.html)).toEqual({ line: false, rack: false, pass: false, book: false, lock: false, table: false, all: false, res: true, go: true });
  });

  it('Offer: a tray under every card, "Your tray · N", with your dice and a place for the next; the rivals\' dice over it', () => {
    const { html, view } = fourScreens(4, 21).offer;
    for (const c of rowCustomers(view)) {
      const mine = view.placements?.filter((x) => x.player === 0 && x.customer === c.id).length ?? 0;
      expect(html).toMatch(new RegExp(`data-a="dd-tray-${c.id}"[^>]*><span class="sl-tray-hd"><b>Your tray · ${mine}</b>`));
    }
    // (PLAN-159) every stall is named in the offer-order bar over your rack, in buying order, with how many it offered
    for (const p of view.order) expect(html).toContain(`data-a="turn-${p}"`);
  });

  it('Rush and Settled: a lane for every offer before a customer is settled; after it, the sale and a tag for each stall that lost', () => {
    const { rush, settled } = fourScreens(6, 21);
    const cards = settled.view.results?.rush ?? [];
    expect(cards.some((r) => r.offers.length > 1)).toBe(true);
    for (const r of cards) {
      for (const o of r.offers) {
        expect(rush.html).toContain(`data-a="dd-of-${r.customerId}-${o.player}"`);
      }
      expect(rush.html).not.toContain(`data-a="dd-res-${r.customerId}"`);
      expect(settled.html.includes(`data-a="dd-res-${r.customerId}"`)).toBe(r.winner !== null);
      // (PLAN-186: a settled card's cell names the stalls that sold and what each took; why your own dice came back is
      // said under the row)
      for (const x of rushSales(r)) expect(settled.html).toContain(`+$${x.paid + x.juice + x.premium + (x.stand ?? 0) + (x.taste ?? 0)}`);
    }
    // nothing of who won before the customer is settled
    expect(rush.html).not.toContain('class="sl-lose');
    expect(rush.html).not.toContain('>Sold<');
  });
});

describe('the words and sums of the selling screens', () => {
  it('a losing offer\'s tag says why in two words; an offer with no die the customer buys is too dear', () => {
    const o = (why: RushOffer['why'], n: number): RushOffer => ({ player: 1, dice: [], count: n, ask: 4, total: 4, won: false, why });
    // PLAN-170: more dice never wins a die under the pooled rule, so that reason has no tag
    expect(lostTag(o('quantity', 2))).toBe('');
    expect(lostTag(o('price', 2))).toBe('Higher price');
    expect(lostTag(o('freshness', 2))).toBe('Less fresh');
    expect(lostTag(o('haggler', 2))).toBe('Haggler');
    expect(lostTag(o('order', 2))).toBe('Later buyer');
    expect(lostTag(o('price', 0))).toBe('Too pricey');
    expect(lostTag(o('price', 0)).toLowerCase()).toBe(TOO_DEAR);
    for (const w of Object.values(LOST_TAG)) expect(w.length).toBeLessThanOrEqual(12);
    // a zone with many stalls to name says it in one word (the full words stay as the tag's title and spoken name)
    expect(lostShort(o('quantity', 2))).toBe('');
    expect(lostShort(o('price', 2))).toBe('Pricier');
    expect(lostShort(o('price', 0))).toBe('Pricey');
    for (const w of Object.values(LOST_SHORT)) expect(w.length).toBeLessThanOrEqual(7);
  });

  it('how an offer stands against the rivals\' dice on its card', () => {
    expect(standWord(0, 3)).toBe('');
    expect(standWord(2, 3)).toBe('Fewer dice');
    expect(standWord(2, 2)).toBe('Level');
    expect(standWord(3, 2)).toBe('Most dice');
    expect(standWord(1, 0)).toBe('Most dice');
  });

  it('the line of the moment follows the rush customer by customer', () => {
    const view = fourScreens(4, 21).settled.view;
    const n = view.results?.rush?.length ?? 0;
    expect(sellLine(view, 0, false, false, 0)).toEqual({ step: 'Rush', text: 'Every price is turned over' });
    expect(sellLine(view, 0, false, false, 2)).toEqual({ step: 'Rush', text: `Customer 2 of ${n}` });
    expect(sellLine(view, 0, false, false, null)).toEqual({ step: 'Rush', text: `All ${n === 1 ? '1 customer' : `${n} customers`} settled` });
  });

  it('a settled card says what it needs of a zone: more with each stall that lost', () => {
    const cards = fourScreens(6, 21).settled.view.results?.rush ?? [];
    for (const r of cards) {
      expect(soldNeed(r)).toBeGreaterThan(0);
      expect(soldNeed({ ...r, offers: [...r.offers, ...r.offers] })).toBeGreaterThanOrEqual(soldNeed(r));
      expect(soldNeed(r, true)).toBeGreaterThanOrEqual(soldNeed(r));
    }
  });
});

describe('the rivals\' pricing line is one line that Lock prices never cuts', () => {
  it('two rivals are named; three or more are their marks with a tick or dots and a count', () => {
    const at = (n: number) => playTo(config(n, 3), (s) => s.phase === 'bid' && s.asks?.[0] === null);
    const two = toStaticHtml(h(PricingLine, { s: publicView(at(3), 0), viewer: 0, shared: false }));
    expect(two).toContain('class="sl-line "');
    for (const n of [4, 6]) {
      const html = toStaticHtml(h(PricingLine, { s: publicView(at(n), 0), viewer: 0, shared: false }));
      expect(html, `${n} stalls`).toContain('class="sl-line brief"');
      expect(html).toMatch(/still pricing|all set/);
      expect(count(html, 'class="sl-sr"')).toBe(n - 1);
    }
    expect(readFileSync('src/ui/diceSell.css', 'utf8')).toMatch(/\.sl-line\.brief \{[^}]*flex-wrap: nowrap[^}]*overflow: hidden/);
  });
});

describe('the Offer step\'s line of rivals is one line on every screen', () => {
  // The Offer step of release 1.42.0 (one die a turn): the line's lengths below were measured on it.
  const at = (n: number) => publicView(playTo(config(n, 3, { diceRules: { ...DICE_BEFORE_150, ...DICE_BEFORE_151 } }), (s) => s.phase === 'stall' && activePlayer(s) === 0), 0);
  const draw = (n: number, wide: number) => toStaticHtml(h(OfferLine, { s: at(n), viewer: 0, shared: false, placed: () => 1, wide }));
  it('the names are written out where they fit; otherwise each stall is its mark, its dice and a count of who still places', () => {
    const two = draw(3, 390);
    expect(two).toContain('class="sl-line one "');
    expect(two).toContain('placed 1');
    // four stalls on a narrow phone, and five or six stalls anywhere: the short form
    for (const [n, wide] of [[4, 344], [5, 366], [6, 366], [6, 536]] as const) {
      const html = draw(n, wide);
      expect(html, `${n} stalls at ${wide}`).toContain('class="sl-line one brief"');
      expect(count(html, 'class="sl-sr"')).toBe(n - 1);
      expect(html).toMatch(/\d placing|all passed/);
      expect(count(html, '×1')).toBe(n - 1);
    }
    expect(readFileSync('src/ui/diceSell.css', 'utf8')).toMatch(/\.sl-line\.one \{ flex-wrap: nowrap; overflow: hidden; \}/);
  });
});

describe('the Offer step\'s rack takes the room the zones leave', () => {
  it('two rails of larger dice where the screen has the room and the rack the places', () => {
    expect(rackTwoRails(true, 8, 366)).toBe(4);
    expect(rackTwoRails(true, 10, 366)).toBe(5);
    // a short screen (the page scrolls there), or a rack of four: one rail as before
    expect(rackTwoRails(false, 8, 366)).toBe(0);
    expect(rackTwoRails(true, 4, 366)).toBe(0);
    // every place of a rail is a full tap target
    for (const [slots, wide] of [[8, 344], [10, 344], [12, 366], [14, 344]] as const) {
      const per = rackTwoRails(true, slots, wide);
      if (per) expect((wide - 12) / per).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('the row scrolls sideways; the cards never shrink', () => {
  it('a card out of sight is brought wholly into the row, by the least scroll', () => {
    const row = { scrollLeft: 0, clientWidth: 380 };
    // in sight: nothing moves
    expect(scrollFor(row, { offsetLeft: 90, offsetWidth: 82 })).toBeNull();
    // cut off at the right: its right edge (and a little air) comes to the row's
    expect(scrollFor(row, { offsetLeft: 348, offsetWidth: 82 })).toBe(348 + 82 + 5 - 380);
    // cut off at the left
    expect(scrollFor({ scrollLeft: 200, clientWidth: 380 }, { offsetLeft: 174, offsetWidth: 82 })).toBe(169);
    expect(scrollFor({ scrollLeft: 40, clientWidth: 380 }, { offsetLeft: 0, offsetWidth: 82 })).toBe(0);
  });

  it('the rack shows as many places in a row as it has room for, each a full tap target', () => {
    expect(rackPerRow(390 - 24)).toBe(7);
    expect(rackPerRow(360 - 16)).toBe(6);
    expect(rackPerRow(200)).toBe(4);
    for (const w of [344, 366, 536]) expect(rackPerRow(w) * 44).toBeLessThanOrEqual(w);
  });
});
