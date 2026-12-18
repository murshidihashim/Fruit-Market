// PLAN-177 (owner's refined customer card, 18 Dec 2026): one template draws every Dice Market customer and guest, on
// screen and in print. The bar says the type and what it takes ("2+ Fresh or Okay"); the name, the picture, one line;
// the order rows with each die wanted and a price box ("Max price / fruit"; a guest's gold box, "Fixed price / fruit",
// and the event it comes with); the card's number at the foot. Types and prices are the mode's own (customerCards,
// guestPay). The walk-in back says "Reveal after buying". The pictures show grapes where they showed blueberries.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { ALL_EVENT_CARDS, PREF_INFO, lookOf, prefOf } from '../src/engine/data';
import { DICE_RULES, customerCards, diceEvent, type GameConfig } from '../src/engine/game';
import { DICE_TAKES, DiceCustomerCard, TradingCard, TradingCardBack, customerNumber, toStaticHtml } from '../src/ui/cards';
import { PREF_DIE, setDiceMode } from '../src/ui/diceMode';

const config: GameConfig = {
  players: Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice: true,
};
const prices = (s: string) => [...s.matchAll(/class="cd-dc-price">\$(\d+)</g)].map((m) => Number(m[1]));

describe('PLAN-177: the Dice Market customer card', () => {
  afterEach(() => setDiceMode(false));
  it('all 48 customers: their type and what it takes, name, line, the mode\'s prices in the lanes\' order, their number', () => {
    const cards = customerCards(config);
    expect(cards).toHaveLength(48);
    for (const c of cards) {
      const s = toStaticHtml(h(DiceCustomerCard, { who: c.name, wants: c.wants, pref: c.pref }));
      const pref = c.pref!;
      expect(s).toContain(`>${PREF_INFO[pref].title}<`);
      expect(s).toContain(`<i>${PREF_DIE[pref]}</i>${DICE_TAKES[pref]}`);
      expect(s).toContain(`>${lookOf(c.name).title}<`);
      expect(s).toContain('Max price / fruit');
      expect(prices(s).sort()).toEqual(c.wants.map((w) => w.max).sort());
      expect(s).toContain(`<span>${String(customerNumber(c.name)).padStart(2, '0')}</span>`);
    }
  });
  it('the 10 guests: their type from the event card, the fixed price, the event as the mode names it, no number', () => {
    const guests = ALL_EVENT_CARDS.filter((e) => e.extra);
    expect(guests).toHaveLength(10);
    for (const e of guests) {
      const g = e.extra!;
      const s = toStaticHtml(h(DiceCustomerCard, { who: g.name, wants: g.wants.map((w) => ({ ...w, max: DICE_RULES.guestPay[w.fruit] })), guest: true }));
      expect(s).toContain('cd-dc-guest');
      expect(s).toContain(`<b>Guest</b> · ${PREF_INFO[g.pref ?? prefOf(g.name)].title}`);
      expect(s).toContain('Max price / fruit · set'); // PLAN-185: was "Fixed price / fruit"
      expect(s).toContain(`Comes with ${diceEvent(DICE_RULES, e).title}`);
    }
    const juice = ALL_EVENT_CARDS.find((e) => e.id === 'juiceStall')!.extra!;
    expect(toStaticHtml(h(DiceCustomerCard, { who: juice.name, wants: juice.wants, guest: true }))).toContain('Any freshness');
  });
  it('in a Dice Market every screen that draws a customer card draws this one, with the mode\'s type; the back says when it turns', () => {
    expect(toStaticHtml(h(TradingCard, { who: 'Ahmad', wants: [{ fruit: 'mango', qty: 3, max: 9 }] }))).not.toContain('cd-dc');
    expect(toStaticHtml(h(TradingCardBack, { fruits: ['grape'] }))).toContain('Turns face up at stocking');
    setDiceMode(true);
    const s = toStaticHtml(h(TradingCard, { who: 'Ahmad', wants: [{ fruit: 'mango', qty: 3, max: 9 }] }));
    expect(s).toContain('cd-dc');
    expect(s).toContain('>Everyday<'); // PLAN-172: Captain Ahmad is Everyday in the mode
    expect(toStaticHtml(h(TradingCardBack, { fruits: ['grape'] }))).toContain('Reveal after buying');
  });
  it('no picture shows a blueberry any more (grape replaced it in 1.54.0)', () => {
    const root = 'public/art-ticket';
    for (const dir of readdirSync(root)) for (const f of readdirSync(join(root, dir)).filter((x) => x.endsWith('.svg'))) {
      expect(readFileSync(join(root, dir, f), 'utf8'), `${dir}/${f}`).not.toContain('cy="54" r="40" fill="#3558a2"');
    }
  });
});
