import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { h } from 'preact';
import { ALL_EVENT_CARDS, DICE_CUSTOMER_CARDS, RIVALS, lookOf, type FavourId } from '../src/engine/data';
import { CalmCard, FavourCard, Gazette, StallSign, toStaticHtml } from '../src/ui/cards';
import { GUEST_EVENT } from '../src/ui/deckArt';
import { setDiceMode } from '../src/ui/diceMode';
import {
  PRINTED_EVENTS, PrintedCustomer, printedCustomerArt, printedEventArt, printedFavourArt, printedShopArt, todayWords,
} from '../src/ui/printedCards';

// PLAN-181: the Dice Market's printed card faces in the game. Customers and guests open their printed card (the
// Illustrated Edition print, 1.59.0); events, favours and shopkeepers are drawn as the redesigned printed faces.
const file = (url: string | null) => (url ? `public/${url.slice(url.indexOf('art-ticket/'))}` : '');
const srcs = (s: string) => [...s.matchAll(/src="([^"]*)"/g)].map((m) => m[1]);

/** The names printed on the 48 customer cards and the 10 guest cards, in card order (read off Fruit_Market_A4.pdf). */
const PRINTED_CUSTOMERS = ['Cowboy Jack', 'Bobby Books', 'Dr Bubbles', 'Rara Jenab', 'Zara Zapp', 'Ravi Rocket', 'Coral Mei', 'Postman Pip',
  'Madam Siti', 'Magic Kumar', 'Rockstar Grace', 'Professor Pebble', 'Inspector Wei', 'Miss Marigold', 'Dr Priya', 'Captain Ahmad', 'Lola Lens',
  'Grandpa Tan', 'Miss Cha-Cha', 'Sleepy Zul', 'Anna the Artist', 'Otto Oddjob', 'Mina Moss', 'Firefighter Osman', 'Marina Wen', 'DJ Rizal',
  'Devi Bloom', 'Marcus Hook', 'Professor Fatimah', 'Benny Bell', 'Akira Swift', 'Hadi Hammer', 'Baker Lakshmi', 'Kenji Kaze', 'Herbalist Mira',
  'Uncle Hock Seng', 'Coach Aiman', 'Busker Bala', 'Trader Chong', 'Chef Dayang', 'Nurse Esther', 'Farmer Faizal', 'Driver Gopal', 'Teacher Hana',
  'Captain Ismail', 'Pastry Joyce', 'Kamal the Tailor', 'Auntie Leela'];

afterEach(() => setDiceMode(false));

describe('PLAN-181: printed card files', () => {
  it('every customer opens its own printed card, by its printed number', () => {
    expect(DICE_CUSTOMER_CARDS.map((c) => lookOf(c.name).title)).toEqual(PRINTED_CUSTOMERS);
    for (const [i, c] of DICE_CUSTOMER_CARDS.entries()) {
      const url = printedCustomerArt(c.name);
      expect(url).toMatch(new RegExp(`print/customers/${String(i + 1).padStart(2, '0')}\\.webp$`));
      expect(existsSync(file(url)), c.name).toBe(true);
    }
    expect(readdirSync('public/art-ticket/print/customers')).toHaveLength(48);
  });
  it('every guest has its printed card; standing orders and unknown names have none', () => {
    for (const g of Object.keys(GUEST_EVENT)) expect(existsSync(file(printedCustomerArt(g, true))), g).toBe(true);
    expect(readdirSync('public/art-ticket/print/guests')).toHaveLength(10);
    expect(printedCustomerArt('Nobody')).toBeNull();
  });
  it('the 40 events and the Calm Day, the 5 Dice Market favours and the 8 shopkeepers have printed faces', () => {
    expect([...PRINTED_EVENTS].sort()).toEqual(['calm', ...ALL_EVENT_CARDS.map((e) => e.id)].sort());
    for (const id of PRINTED_EVENTS) expect(existsSync(file(printedEventArt(id))), id).toBe(true);
    // the print numbers the events in the deck's own order (No 01 Festival ... No 40 Restaurant Fruit Order)
    expect(PRINTED_EVENTS.slice(1)).toEqual(ALL_EVENT_CARDS.map((e) => e.id));
    for (const id of ['gossip', 'freeFruit', 'priority', 'scout', 'fridge'] as FavourId[]) expect(existsSync(file(printedFavourArt(id))), id).toBe(true);
    expect(printedFavourArt('favouredTrade')).toBeNull();
    for (const r of RIVALS) expect(existsSync(file(printedShopArt(r.avatar))), r.name).toBe(true);
    // and the folder holds nothing else
    // PLAN-184 added the upgrades and standing orders of the 1.62 print
    expect(readdirSync('public/art-ticket/print')).toEqual(['customers', 'events', 'favours', 'guests', 'orders', 'shopkeepers', 'upgrades']);
    expect(readdirSync('public/art-ticket/print/events')).toHaveLength(41);
    expect(readdirSync('public/art-ticket/print/favours')).toHaveLength(7); // PLAN-184: Taste Test and Ripe and Ready added (Scout kept for older rules)
    expect(readdirSync('public/art-ticket/print/shopkeepers')).toHaveLength(8);
  });
});

describe('PLAN-181: cards in a Dice Market', () => {
  const festival = ALL_EVENT_CARDS[0];
  it('an event, the Calm Day and a shopkeeper are the printed faces, with their words kept for a screen reader; a favour is drawn in its colour', () => {
    setDiceMode(true);
    const ev = toStaticHtml(h(Gazette, { event: festival }));
    expect(srcs(ev)).toEqual([printedEventArt('festival')]);
    expect(ev).toContain('aria-label="Event 01: Festival"');
    expect(ev).toContain('Lasts until night.');
    expect(srcs(toStaticHtml(h(CalmCard, { text: 'Day 1 has no event. Nothing changes today.' })))).toEqual([printedEventArt('calm')]);
    // PLAN-184: the 1.62 print has the favour cards in colours with their bonus lines, so they are printed again; the
    // colour and the words stay for a screen reader
    const fav = toStaticHtml(h(FavourCard, { id: 'fridge' }));
    expect(srcs(fav)).toEqual([printedFavourArt('fridge')]);
    expect(fav).toContain('col-fresh');
    expect(fav).toContain('With a Fresh upgrade');
    const shop = toStaticHtml(h(StallSign, { avatar: RIVALS[0].avatar, takenBy: 'Kiki' }));
    expect(srcs(shop)).toEqual([printedShopArt(RIVALS[0].avatar)]);
    expect(shop).toContain('Taken by Kiki');
  });
  it('the standard game keeps its drawn cards', () => {
    setDiceMode(false);
    expect(srcs(toStaticHtml(h(Gazette, { event: festival })))).not.toContain(printedEventArt('festival'));
    expect(srcs(toStaticHtml(h(FavourCard, { id: 'scout' })))).not.toContain(printedFavourArt('scout'));
    expect(srcs(toStaticHtml(h(StallSign, { avatar: RIVALS[0].avatar })))).not.toContain(printedShopArt(RIVALS[0].avatar));
    // the set-up page asks for the printed card itself when the Dice Market is chosen
    expect(srcs(toStaticHtml(h(StallSign, { avatar: RIVALS[0].avatar, printed: true })))).toEqual([printedShopArt(RIVALS[0].avatar)]);
  });
  it("a customer's printed card shows today's order under it", () => {
    const name = DICE_CUSTOMER_CARDS[4].name;
    const out = toStaticHtml(h(PrintedCustomer, { name, guest: false, lines: [{ fruit: 'watermelon', qty: 3, price: 9 }] }));
    expect(srcs(out)).toEqual([printedCustomerArt(name)]);
    expect(out).toContain('Today, up to: 3 watermelons at $9 each'); // PLAN-185
    expect(todayWords([{ fruit: 'grape', qty: 2, price: 7 }], true)).toBe('Pays up to (no event changes it): 2 grapes at $7 each'); // PLAN-185
    expect(todayWords([{ fruit: 'apple', qty: 1, price: 8 }, { fruit: 'grape', qty: 0, price: 5 }], false)).toBe('Today, up to: 1 apple at $8') // PLAN-185;
  });
});
