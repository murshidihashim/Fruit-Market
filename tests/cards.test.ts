import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { h, type FunctionComponent } from 'preact';
import {
  ALL_EVENT_CARDS, CHARACTER_TRAIT, CUSTOMER_CARDS, DICE_CUSTOMER_CARDS, CUSTOMER_LOOKS, EVENT_CARDS, FARMER_CARDS, FAVOUR_HAND_LIMIT, FAVOURS, FRUIT, FRUITS, ORDER_CARDS,
  PREF_INFO, RIVALS, TRAITS, UPGRADES, lookOf, orderQty, prefOf,
  type FavourId, type FruitId, type Stage, type Stalls, type UpgradeId,
} from '../src/engine/data';
import { Logo } from '../src/ui/art';
import { LANES } from '../src/ui/boardModel';
import {
  CardArt, DeckBack, EventBack, FavourCard, Gazette, HOLD_NOTE, LorryCard, ONE_LINE_MIN, OrderCard, PAY_WORD, StallSign, TradingCard, TradingCardBack,
  UPGRADE_FIGURE, UpgradeCard, customerNumber, eventCardText, prefClass, toStaticHtml,
} from '../src/ui/cards';
import { capsWidth, fitTitle, titleLines } from '../src/ui/cardType';
import {
  ART_COMING, CALM_ART, GUEST_EVENT, customerArt, customerFocus, eventArt, eventFocus, favourArt, favourFocus, guestArt, guestFocus, shopBadge,
  shopFocus, shopScene, tileArt, upgradeArt, upgradeFocus, type DeckId, type Focus,
} from '../src/ui/deckArt';
import { cardChips, newsChips } from '../src/ui/eventChips';
import { FruitSvg, fruitSvgString, fruitSvgUrl } from '../src/ui/fruitIcons';
import { CustomerWide, EventTicket, FavourChip, FavourMini, LorryTicket, OrderTicket } from '../src/ui/phoneCards';
import { Ticket, TicketBack, dotsNeed } from '../src/ui/ticket';

// The card system (PLAN-083, the rules 18 card set): the cards are drawn to the approved designs
// (docs/studio/review-18/mockups) from the game's data. The pictures are files in public/art-ticket (PLAN-180: the
// Illustrated Edition paintings as webp, the rest SVG drawings); the owner's earlier illustrations stay in public/art.
const file = (url: string | null) => (url ? `public/${url.slice(url.search(/art(-ticket)?\//))}` : '');
// The props are checked against the component's own (NoInfer), so a literal such as 'stripes' keeps its type.
const html = <P extends object>(c: FunctionComponent<P>, props: NoInfer<P>) => toStaticHtml(h(c, props));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
/** What a player can see or hear on a card: its text, alt text and labels. */
const seen = (s: string) => [...s.matchAll(/>([^<]+)</g), ...s.matchAll(/(?:alt|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(' | ');
const srcs = (s: string) => [...s.matchAll(/src="([^"]*)"/g)].map((m) => m[1]);
const GUESTS = ALL_EVENT_CARDS.flatMap((e) => (e.extra ? [e.extra] : []));
const STAGES: Stage[] = ['fresh', 'okay', 'notso', 'unripe'];
const FAV = Object.keys(FAVOURS) as FavourId[];
const UPS = Object.keys(UPGRADES) as UpgradeId[];
const DECKS: DeckId[] = ['lorry', 'event', 'favour', 'upgrade', 'shopkeeper', 'order'];
const two = (n: number) => String(n).padStart(2, '0');

describe('card picture files (PLAN-083)', () => {
  /** Every picture the game's data points at, with what it is for. */
  const used: [string, string | null][] = [
    ...DICE_CUSTOMER_CARDS.map((c): [string, string | null] => [`customer ${c.name}`, customerArt(c.name)]),
    ...GUESTS.map((g): [string, string | null] => [`guest ${g.name}`, guestArt(g.name)]),
    ...ALL_EVENT_CARDS.map((e): [string, string | null] => [`event ${e.id}`, eventArt(e.id)]),
    ['Calm Day', CALM_ART],
    ...RIVALS.flatMap((r): [string, string | null][] => [[`shopkeeper scene ${r.name}`, shopScene(r.avatar)], [`shopkeeper face ${r.name}`, shopBadge(r.avatar)]]),
    ...ORDER_CARDS.map((o): [string, string | null] => [`standing-order client ${o.name}`, customerArt(o.name)]),
    ...FAV.map((id): [string, string | null] => [`favour ${id}`, favourArt(id)]),
    ...UPS.map((id): [string, string | null] => [`upgrade ${id}`, upgradeArt(id)]),
    ...DECKS.map((d): [string, string | null] => [`back tile ${d}`, tileArt(d)]),
  ];

  it('every customer, guest, event, shopkeeper, standing-order client, favour, upgrade and deck back has a picture file on disk', () => {
    const missing = used.filter(([, url]) => !url || !existsSync(file(url))).map(([what]) => what);
    expect(missing).toEqual([]);
    // 48 customers (36 + the Dice Market's 12), 10 guests, 40 events and Calm Day, 8 scenes and 8 faces, 8 clients, 8 favours
    // and 7 upgrades (PLAN-182: the Dice Market's Taste Test, Ripe and Ready, Cold Room and Specialty Stand), 6 tiles
    expect(used).toHaveLength(48 + 10 + 40 + 1 + 16 + 8 + 12 + 7 + 6);
    expect(file(customerArt('John'))).toBe('public/art-ticket/customers/john.webp');
    expect(file(customerArt('Pie Factory'))).toBe('public/art-ticket/orders/pie-factory.webp'); // PLAN-184: painted
    expect([...ART_COMING]).toEqual([]); // every card of the set is drawn
  });

  it('each character and card has its own picture, guests too (PLAN-180)', () => {
    // R7 carries over these four illustrations. They never occur twice in one deck.
    expect(favourArt('freshen')).toBe(favourArt('fridge'));
    expect(favourArt('peek')).toBe(favourArt('gossip'));
    expect(favourArt('handcart')).toBe(upgradeArt('barrow'));
    expect(favourArt('juice')).toBe(upgradeArt('juicebar'));
    const own = used.filter(([key]) => !/^favour (freshen|peek|handcart|juice)$/.test(key)).map(([, url]) => url);
    expect(new Set(own).size).toBe(own.length);
    for (const g of GUESTS) expect(guestArt(g.name), g.name).toMatch(/\/guests\/[a-z-]+\.webp$/);
    for (const g of GUESTS) expect(GUEST_EVENT[g.name], g.name).toBeTruthy();
  });

  it('the art folder holds no picture that nothing uses', () => {
    const dir = 'public/art-ticket';
    // (print/: the Dice Market's printed card faces, PLAN-181; checked by tests/dice-plan181.test.ts)
    const onDisk = readdirSync(dir).filter((d) => d !== 'print').flatMap((d) => readdirSync(join(dir, d)).map((f) => `${dir}/${d}/${f}`)).sort();
    expect(onDisk).toEqual([...new Set(used.map(([, url]) => file(url)))].sort());
  });

  it('the Illustrated Edition paintings are webp; the Order Book, Favoured Trade and deck backs stay SVG (PLAN-180, PLAN-184)', () => {
    // PLAN-184: standing orders, the six Dice Market upgrades, Taste Test and Ripe and Ready are painted (the 1.62 print)
    const drawn = (what: string) => /^back tile /.test(what) || ['favour favouredTrade', 'upgrade orderbook'].includes(what);
    for (const [what, url] of used) expect(url, what).toMatch(drawn(what) ? /\.svg$/ : /\.webp$/);
  });

  it('the owner\'s earlier illustrations are kept in public/art', () => {
    for (const c of CUSTOMER_CARDS) expect(existsSync(file(customerArt(c.name)).replace('art-ticket/', 'art/').replace(/\.svg$/, '.webp')), c.name).toBe(true);
  });

  it('every picture has a focus point inside it', () => {
    const points: [string, Focus][] = [
      ...DICE_CUSTOMER_CARDS.map((c): [string, Focus] => [c.name, customerFocus(c.name)]),
      ...ORDER_CARDS.map((o): [string, Focus] => [o.name, customerFocus(o.name)]),
      ...GUESTS.map((g): [string, Focus] => [g.name, guestFocus(g.name)]),
      ...ALL_EVENT_CARDS.map((e): [string, Focus] => [e.id, eventFocus(e.id)]),
      ['calm', eventFocus('calm')],
      ...RIVALS.map((r): [string, Focus] => [r.name, shopFocus(r.avatar)]),
      ...FAV.map((id): [string, Focus] => [id, favourFocus(id)]),
      ...UPS.map((id): [string, Focus] => [id, upgradeFocus(id)]),
    ];
    for (const [what, [x, y]] of points) {
      expect(x, what).toBeGreaterThanOrEqual(0);
      expect(x, what).toBeLessThanOrEqual(100);
      expect(y, what).toBeGreaterThanOrEqual(0);
      expect(y, what).toBeLessThanOrEqual(100);
    }
    // PLAN-180: every painted customer has its own point, on the face (in the middle third across, the upper half down).
    for (const c of DICE_CUSTOMER_CARDS) {
      const [x, y] = customerFocus(c.name);
      expect(x, c.name).toBeGreaterThanOrEqual(30);
      expect(x, c.name).toBeLessThanOrEqual(60);
      expect(y, c.name).toBeLessThanOrEqual(50);
    }
  });

  it('missing art says so and never borrows a picture', () => {
    const s = html(CardArt, { src: null, alt: 'Somebody', w: 10, h: 10 });
    expect(s).toContain('Art coming');
    expect(s).not.toContain('<img');
  });

  it('pictures load lazily with a fixed size, cropped round their focus point', () => {
    const s = html(CardArt, { src: 'x.svg', alt: 'A', w: 600, h: 400, focus: [50, 40] as const });
    expect(s).toMatch(/<img [^>]*width="600" height="400"[^>]*decoding="async" loading="lazy"/);
    expect(s).toContain('object-position:50% 40%');
  });
});

describe('fruit icons', () => {
  it('draws every fruit at every freshness, each one different', () => {
    const drawn = new Set<string>();
    for (const f of FRUITS) for (const s of STAGES) {
      const svg = fruitSvgString(f, s, 40);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 32 32" width="40" height="40">.*<\/svg>$/);
      expect(svg.match(/<(path|circle|ellipse)\b/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
      drawn.add(svg);
      const img = html(FruitSvg, { id: f, stage: s, size: 28 });
      expect(img).toContain(`src="${fruitSvgUrl(f, s)}"`);
      expect(img).toMatch(/^<img [^>]*width="28" height="28"[^>]*alt="[^"]+"/);
    }
    expect(drawn.size).toBe(FRUITS.length * STAGES.length);
  });
});

describe('customer cards (the Main board)', () => {
  it('a card shows the number, the type, the approved name, the picture, the quirk and a price tag for each fruit', () => {
    CUSTOMER_CARDS.forEach((c, i) => {
      const s = html(TradingCard, { who: c.name, wants: c.wants });
      const look = lookOf(c.name);
      expect(customerNumber(c.name)).toBe(i + 1);
      expect(s).toContain(`<b>${two(i + 1)}</b> · Customer`);
      expect(s).toContain(`<span>${PREF_INFO[prefOf(c.name)].title}</span>`);
      expect(s).toContain(`>${look.title}</strong>`);
      expect(s).toContain(esc(look.quirk));
      for (const w of c.wants) expect(s).toContain(`<b class="cd-tag">$${w.max}</b>`);
      expect(s).toContain(`src="${customerArt(c.name)}"`);
      expect(s).toContain(`alt="${look.title}"`);
    });
  });

  it('the fruit rows are in the board\'s lane order, with one picture of the fruit for each piece (PLAN-135)', () => {
    for (const c of CUSTOMER_CARDS) {
      const s = html(TradingCard, { who: c.name, wants: c.wants });
      const rows = [...s.matchAll(/<li class="ln-([a-z]+)">.*?<\/li>/g)];
      const order = [...c.wants].sort((a, b) => LANES.indexOf(a.fruit) - LANES.indexOf(b.fruit));
      expect(rows.map((m) => m[1]), c.name).toEqual(order.map((w) => w.fruit));
      rows.forEach((m, k) => {
        // three apples wanted is three apples drawn, and nothing else stands for a piece: no dots, no lone picture in front
        expect(m[0].match(/class="x-fruit"/g) ?? [], c.name).toHaveLength(order[k].qty);
        expect(m[0], c.name).not.toContain('<i></i>');
        expect(m[0], c.name).toMatch(/^<li class="ln-[a-z]+"><span class="cd-dots cd-pcs" role="img" aria-label="\d+ [^"]+">/);
      });
    }
    // Cowboy Jack's card lists the apple first; the card draws the watermelon first.
    expect(CUSTOMER_CARDS[0].wants.map((w) => w.fruit)).toEqual(['apple', 'watermelon']);
    expect([...html(TradingCard, { who: 'John', wants: CUSTOMER_CARDS[0].wants }).matchAll(/<li class="ln-([a-z]+)">/g)].map((m) => m[1])).toEqual(['watermelon', 'apple']);
  });

  it('one legend row: Fresh, Okay at $1 less, Soft at $2 less; a freshness the customer will not buy is greyed', () => {
    const legend = (who: string) => html(TradingCard, { who, wants: CUSTOMER_CARDS[0].wants }).match(/<div class="cd-leg".*?<\/div>/)![0];
    const premium = legend('Ravi');
    const everyday = legend('John');
    const bargain = legend('Kumar');
    for (const l of [premium, everyday, bargain]) {
      expect(l.match(/<span/g)).toHaveLength(3);
      expect(l).toContain(`−$${FRUIT.apple.drop[1]}`);
      expect(l).toContain(`−$${FRUIT.apple.drop[0]}`);
    }
    expect(premium.match(/cd-lamp off/g)).toHaveLength(2);
    expect(everyday.match(/cd-lamp off/g)).toHaveLength(1);
    expect(bargain).not.toContain('cd-lamp off');
    // PLAN-123: the spoken legend says what the lamps show (a Premium card takes no Okay fruit, so it does not say Okay pays less)
    expect(everyday).toContain('Everyday: Fresh, or Okay for $1 less. No Soft.');
    expect(premium).toContain('Premium: Fresh only.');
    expect(bargain).toContain('Bargain: Fresh, Okay for $1 less, or Soft for $2 less.');
  });

  it('the top and bottom bars take the customer type\'s colour (PLAN-106): the card, the rush\'s card and the row\'s ticket, a guest too; never a face-down card or a standing order', () => {
    const PREFS = ['premium', 'everyday', 'bargain'] as const;
    const classes = (s: string) => s.match(/^<article class="([^"]*)"/)![1].split(' ');
    for (const c of [...CUSTOMER_CARDS, ...GUESTS]) {
      const p = prefOf(c.name);
      const guest = GUESTS.includes(c);
      const card = html(TradingCard, { who: c.name, wants: c.wants, guest });
      expect(classes(card), c.name).toContain(prefClass(p));
      for (const q of PREFS) if (q !== p) expect(card).not.toContain(prefClass(q));
      expect(classes(html(CustomerWide, { who: c.name, lines: c.wants })), c.name).toContain(prefClass(p));
      expect(classes(html(Ticket, { who: c.name, lines: c.wants })), c.name).toContain(prefClass(p));
    }
    // Every type is on the cards, and each has its own class.
    expect(new Set(CUSTOMER_CARDS.map((c) => prefOf(c.name)))).toEqual(new Set(PREFS));
    expect(new Set(PREFS.map(prefClass)).size).toBe(3);
    // A face-down card gives nothing away, its colour included; a standing order in the row keeps the black bars.
    const fruits: FruitId[] = ['apple', 'mango'];
    for (const s of [html(TradingCardBack, { fruits }), html(TicketBack, { fruits, label: 'Walk-in' })]) expect(s).not.toMatch(/pref-/);
    const o = ORDER_CARDS[0];
    expect(html(CustomerWide, { who: o.name, order: true, lines: [{ fruit: o.fruit, qty: 4, max: 9 }] })).not.toMatch(/pref-/);
    expect(html(Ticket, { who: o.name, order: true, lines: [{ fruit: o.fruit, qty: 4, max: 9 }] })).not.toMatch(/pref-/);
  });

  // Every customer and guest card has the same picture box, whatever the number of fruits it wants (PLAN-106): one
  // height in the card's own unit, never grown or shrunk, and one rule that sizes it. Read in the browser on the built
  // page (scripts/style-checks.cjs, "every customer card has the same picture box", PLAN-130).

  it('a special guest is marked as one, has no number and uses its event\'s picture', () => {
    for (const g of GUESTS) {
      const s = html(TradingCard, { who: g.name, wants: g.wants, guest: true });
      expect(s).toContain('<span>Guest</span>');
      expect(s).not.toContain('· Customer');
      expect(s).toContain(`src="${guestArt(g.name)}"`);
      expect(s).toContain(`>${lookOf(g.name).title}</strong>`);
      expect(s.match(/<li class="ln-/g)).toHaveLength(g.wants.length);
    }
  });

  it('a face-down card shows only which fruit is wanted, in four fixed squares: no name, picture, type, number, amount or price', () => {
    const names = Object.entries(CUSTOMER_LOOKS).flatMap(([k, l]) => [k, l.title]);
    for (const c of CUSTOMER_CARDS) {
      const fruits: FruitId[] = c.wants.map((w) => w.fruit);
      const s = html(TradingCardBack, { fruits });
      for (const n of names) expect(seen(s)).not.toMatch(new RegExp(`\\b${n}\\b`));
      expect(seen(s)).not.toMatch(/\$|shopper|premium|everyday|bargain|fresh|okay|\d/i);
      expect(s).not.toMatch(/art-ticket|art\/|\.webp|\.svg"/);
      // Four squares, one per fruit in the lane order; the wanted ones hold that fruit's icon, the others nothing.
      const squares = [...s.matchAll(/<span class="cd-sq( on)?">(.*?)<\/span>/g)];
      expect(squares).toHaveLength(4);
      squares.forEach((m, k) => {
        const want = fruits.includes(LANES[k]);
        expect(!!m[1], `${c.name} ${LANES[k]}`).toBe(want);
        expect(m[2], `${c.name} ${LANES[k]}`).toBe(want ? html(FruitSvg, { id: LANES[k], size: 58, alt: '' }) : '');
      });
      expect(s).toContain('>Wants<');
      expect(s).toContain('Customer');
    }
    // The same back whatever the amounts and the order on the card.
    const back = (fruits: FruitId[]) => html(TradingCardBack, { fruits });
    expect(back(['apple', 'watermelon'])).toBe(back(['watermelon', 'apple', 'apple']));
  });
});

describe('design A cards: shopkeeper, event, lorry, favour, upgrade, standing order', () => {
  it('a shopkeeper\'s card shows the name, the picture, the perk and its rule from the game data', () => {
    RIVALS.forEach((r, i) => {
      const t = TRAITS[CHARACTER_TRAIT[r.avatar]];
      const s = html(StallSign, { avatar: r.avatar });
      expect(s).toContain('<span>Shopkeeper</span>');
      expect(s).toContain(`<b>No ${two(i + 1)}</b>`);
      expect(s).toContain(`>${esc(r.name)}</strong>`);
      expect(s).toContain(`<small>Perk</small><b>${t.title}</b>`);
      expect(s).toContain(esc(t.text));
      expect(s).toContain(`src="${shopScene(r.avatar)}"`);
      expect(s).toContain(`alt="${r.name}"`);
      // The footer is the game's name, centred (the owner, PLAN-106; it said "Your perk all game").
      expect(s).toContain('<footer class="cd-ft cd-ft-c"><span>Fruit Market</span></footer>');
      expect(s).not.toMatch(/your perk/i);
    });
  });

  it('marks the card chosen, a card another stall has taken, and the stall sheet\'s pattern when it is known', () => {
    const s = html(StallSign, { avatar: RIVALS[0].avatar, takenBy: 'Player 2', selected: false });
    expect(s).toContain('is-taken');
    expect(s).toContain('Taken by Player 2');
    expect(s).not.toContain('is-selected');
    const mine = html(StallSign, { avatar: RIVALS[0].avatar, selected: true, pattern: 'stripes' as const });
    expect(mine).toContain('is-selected');
    expect(mine).toContain('stripes<i class="cd-sw pat-stripes">');
    expect(mine).not.toContain('No 01');
  });

  it('every event card shows its number, title, picture, the event text and a number block for what it changes', () => {
    EVENT_CARDS.forEach((e, i) => {
      const s = html(Gazette, { event: e });
      expect(s).toContain('<span>Event</span>');
      expect(s).toContain(`<b>No ${two(i + 1)}</b>`);
      expect(s).toContain(`>${e.title}</strong>`);
      expect(s).toContain(`<p class="cd-txt">${esc(eventCardText(e))}</p>`);
      expect(s).toContain(`src="${eventArt(e.id)}"`);
      // One box for each thing the event changes, side by side (Price Controls: a box for each fruit's limit).
      const chips = cardChips(e);
      expect(chips.length, e.id).toBeGreaterThan(0);
      expect(s.match(/class="cd-blk /g), e.id).toHaveLength(chips.length);
      expect(s).toContain(e.maxPrice ? '<div class="cd-two cd-lims">' : '<div class="cd-two cd-fx">');
      if (!e.maxPrice) {
        expect(chips.length, e.id).toBeLessThanOrEqual(2); // two boxes share a row
        for (const c of chips) expect(s).toContain(`<b>${c.big}</b></span><small>${c.small}</small>`);
      }
    });
    // The event's picture and its boxes are one size on every card, in the card's own unit, and a box is half the row,
    // also alone: read in the browser on the built page (scripts/style-checks.cjs, "an event card one picture size, one
    // box height", PLAN-130).
  });

  it('an event title is on one line, as large as fits, in a box of one height (PLAN-106)', () => {
    for (const e of EVENT_CARDS) {
      const s = html(Gazette, { event: e });
      const size = Number(s.match(/<strong class="cd-ttl" style="--ts:([\d.]+)">/)![1]);
      expect(size, e.id).toBe(fitTitle(e.title, 220, 31, ONE_LINE_MIN).size);
      expect(titleLines(e.title, size, 220 * 0.98), e.id).toBe(1);
      expect(size, e.id).toBeGreaterThanOrEqual(16); // the longest, Monsoon Downpour, still well above the card's small print
      expect(size, e.id).toBeLessThanOrEqual(31);
    }
    expect(fitTitle('Heatwave', 220, 31, ONE_LINE_MIN)).toEqual({ size: 31, lines: 1 });
    // its box: one height in the card's unit, the title in its middle on one line (scripts/style-checks.cjs, "a title of
    // one line", PLAN-130)
  });

  it('an event that brings a guest only names it; the guest\'s own card says what it wants (PLAN-106)', () => {
    const said = Object.fromEntries(EVENT_CARDS.filter((e) => e.extra).map((e) => [e.id, eventCardText(e)]));
    expect(said).toEqual({
      superfood: 'Customers pay $1 more for each grape. The Gym Club joins the row.',
      mangoCraze: 'Customers pay $2 more for each mango. The Influencer joins the row.',
      hotel: 'The Hotel Chef joins the row.',
      kenduri: 'The Wedding Caterer joins the row.',
      bakeOff: 'Customers pay $1 more for each apple. The Bakery joins the row.',
    });
    for (const e of EVENT_CARDS) {
      if (!e.extra) { expect(eventCardText(e), e.id).toBe(e.text); continue; }
      // The data's guest sentence is the last one, and it is the only part left out; its name is the guest's own.
      const at = e.text.indexOf('Guest:');
      expect(at, e.id).toBeGreaterThanOrEqual(0);
      expect(e.text.slice(at).match(/\.(\s|$)/g), e.id).toHaveLength(1);
      expect(eventCardText(e).startsWith(e.text.slice(0, at).trim()), e.id).toBe(true);
      expect(eventCardText(e), e.id).toContain(`${lookOf(e.extra.name).title} joins the row.`);
      expect(eventCardText(e), e.id).not.toMatch(/\$\d+(?!\smore|\sless)|wants|Fresh/);
      // The morning's card says the same.
      expect(html(EventTicket, { card: e, n: 1, art: eventArt(e.id), focus: eventFocus(e.id), chips: newsChips(e) })).toContain(`<p class="wc-txt">${esc(eventCardText(e))}</p>`);
    }
    // A text without a guest sentence (an older save's) is left as it is.
    expect(eventCardText({ text: 'Something else.', extra: { name: 'Gym Club' } })).toBe('Something else.');
  });

  it('a price on an event has a badge on its left that says whose price it is, from the field the event changes (PLAN-106)', () => {
    for (const e of EVENT_CARDS) {
      // What the data says each figure is: customers' prices or the Wholesale Market's, in the order the figures come.
      const want: string[] = [];
      if (e.priceAll) want.push('customer');
      for (const f of LANES) if (e.price?.[f]) want.push('customer');
      if (e.cost) want.push('market');
      for (const f of LANES) if (e.costFruit?.[f]) want.push('market');
      if (e.maxPrice) for (const f of LANES) if (e.maxPrice[f]) want.push('customer');
      const chips = cardChips(e);
      expect(chips.flatMap((c) => (c.pay ? [c.pay] : [])), e.id).toEqual(want);
      // Every price the event changes is on its card (REP-122 C-06: Grape Glut's price at the Wholesale Market).
      expect(newsChips(e).filter((c) => c.pay).length, e.id).toBe(e.maxPrice ? 1 : want.length);
      // On the card: a box with a price has its badge right before its figure; a box without one has none.
      const s = html(Gazette, { event: e });
      const boxes = s.split('<div class="cd-blk ').slice(1);
      expect(boxes.length, e.id).toBe(chips.length);
      boxes.forEach((b, k) => {
        const pay = chips[k].pay;
        if (!pay) { expect(b, `${e.id} ${k}`).not.toContain('cd-pb'); return; }
        expect(b, `${e.id} ${k}`).toContain(`<span class="cd-pb cd-pb-${pay}" role="img" aria-label="${PAY_WORD[pay]}"><svg`);
        if (!e.maxPrice) expect(b, `${e.id} ${k}`).toMatch(new RegExp(`<span class="cd-fig"><span class="cd-pb cd-pb-${pay}"[^>]*><svg.*?</svg></span><b>`));
      });
      // No word tag is left.
      expect(s).not.toMatch(/>(Market|Customer)<|cd-pay/);
    }
    // Every event and its badges, as the owner was shown them.
    const badges = Object.fromEntries(EVENT_CARDS.map((e) => [e.id, cardChips(e).flatMap((c) => (c.pay ? [`${c.pay} ${c.big}`] : []))]));
    expect(badges).toEqual({
      festival: ['customer +$1'], superfood: ['customer +$1'], mangoCraze: ['customer +$2'], hotel: [], heatwave: ['customer +$2'],
      blight: ['customer +$2'], glut: ['customer −$1', 'market −$1'], goodHarvest: ['customer −$1'], badHarvest: ['customer +$1'], priceHike: ['market +$1'],
      priceControls: ['customer $7', 'customer $5', 'customer $10', 'customer $6'], inspector: [], strike: [], touristBus: [], monsoon: [],
      durian: ['customer −$1', 'market −$1'], kenduri: [], mangoWindfall: ['customer −$2'], pasarMalam: [], bakeOff: ['customer +$1'],
    });
  });

  it('the number blocks quote only figures the event really has', () => {
    const numbers = (v: unknown, out = new Set<number>()): Set<number> => {
      if (typeof v === 'number') out.add(Math.abs(v));
      else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbers(x, out));
      return out;
    };
    for (const e of EVENT_CARDS) {
      const have = numbers(e);
      for (const c of [...cardChips(e), ...newsChips(e)]) for (const m of c.big.matchAll(/\d+/g)) expect(have.has(Number(m[0])), `${e.id}: ${c.big}`).toBe(true);
      // A box about one fruit carries that fruit's icon and lane colour.
      for (const c of cardChips(e)) if (c.fruit) expect(html(Gazette, { event: e })).toContain(`cd-blk-f ln-${c.fruit}`);
    }
    // Price Controls prints each fruit's limit.
    const pc = EVENT_CARDS.find((e) => e.id === 'priceControls')!;
    expect(cardChips(pc).map((c) => [c.fruit, c.big])).toEqual(LANES.map((f) => [f, `$${pc.maxPrice![f]}`]));
    expect([...html(Gazette, { event: pc }).matchAll(/<div class="cd-blk cd-blk-f ln-([a-z]+)"[^>]*>.*?<b>([^<]*)<\/b><\/div>/g)].map((m) => [m[1], m[2]]))
      .toEqual(LANES.map((f) => [f, `≤$${pc.maxPrice![f]}`]));
  });

  it('a lorry card carries the pieces for every table size in the four lanes, and boxes the table\'s row', () => {
    for (const card of FARMER_CARDS) {
      const s = html(LorryCard, { card, stalls: 4 });
      expect(s).toContain('<span>Lorry</span><span>Pieces by stalls</span>');
      expect(s).toContain(`>${esc(card.name)}</strong>`);
      const cells = [...s.matchAll(/<span class="cd-ly-n ln-([a-z]+)([^"]*)">(\d+)<\/span>/g)];
      expect(cells).toHaveLength(5 * 4);
      cells.forEach((m, k) => {
        const n = (2 + Math.floor(k / 4)) as Stalls;
        const f = LANES[k % 4];
        expect(m[1]).toBe(f);
        expect(Number(m[3]), `${card.name} ${n} stalls ${f}`).toBe(card.table[n][f]);
        expect(m[2].includes(' on'), `${card.name} ${n}`).toBe(n === 4);
      });
      expect(s).toContain('<span class="cd-ly-l on">4</span>');
      expect(s).toContain('Mangoes arrive green');
      expect(s.includes('Other fruit arrives Okay')).toBe(!!card.okay);
    }
    // A card that is not in a game boxes no row; a solo table uses the smallest row the card prints.
    expect(html(LorryCard, { card: FARMER_CARDS[0] })).not.toMatch(/cd-ly-[ln][^"]* on"/);
    expect(html(LorryCard, { card: FARMER_CARDS[0], stalls: 1 })).toContain('<span class="cd-ly-l on">2</span>');
  });

  it('a favour card shows its name, picture, when it is played, its text and the hand limit', () => {
    for (const id of FAV) {
      const d = FAVOURS[id];
      const s = html(FavourCard, { id });
      expect(s).toContain('<span>Favour</span><span>Keep secret</span>');
      expect(s).toContain(`>${d.title}</strong>`);
      expect(s).toContain(`<p class="cd-txt">${esc(d.text).replace(/'/g, '\'')}</p>`);
      expect(s).toContain(`src="${favourArt(id)}"`);
      expect(s).toContain({ evening: 'In the evening', buy: 'On your buying turn', tie: 'After the prices flip' }[d.when]);
      // REP-122 S15: a card nobody holds (the printed card) gives both limits; a card in a hand gives its holder's own.
      expect(s).toContain(`<span>${HOLD_NOTE}</span></footer>`);
      expect(html(FavourCard, { id, hold: FAVOUR_HAND_LIMIT })).toContain(`<span>Hold up to ${FAVOUR_HAND_LIMIT}</span></footer>`);
      expect(html(FavourCard, { id, hold: FAVOUR_HAND_LIMIT + 1 })).toContain(`<span>Hold up to ${FAVOUR_HAND_LIMIT + 1}</span></footer>`);
    }
    expect(HOLD_NOTE).toBe('Hold 3 (Charmer 4)');
    expect(TRAITS.charmer.text).toContain(`Hold up to ${FAVOUR_HAND_LIMIT + 1}.`);
    // The phone's card is opened from its holder's hand, so it gives the holder's limit (game.ts handLimit).
    // PLAN-169: the game's own limit, which a Dice Market without limits gives as "No hand limit".
    expect(readFileSync('src/ui/game/panels/Popovers.tsx', 'utf8')).toContain('<FavourCard id={id} hold={handLimit(s.players[actor], s.config)} eager />');
    expect(html(FavourCard, { id: 'gossip', hold: Infinity })).toContain('<span>No hand limit</span></footer>');
  });

  it('an upgrade card is labelled "Upgrade" and shows its name, picture, cost and text', () => {
    for (const id of UPS) {
      const d = UPGRADES[id];
      const s = html(UpgradeCard, { id });
      expect(s).toContain('<span>Upgrade</span><span>Build once</span>');
      expect(seen(s)).not.toMatch(/stall upgrade/i);
      expect(s).toContain(`>${d.title}</strong>`);
      expect(s).toContain(`<b>$${d.cost}</b><small>To build</small>`);
      expect(s).toContain(`<p class="cd-txt">${esc(d.text)}</p>`);
      expect(s).toContain(`src="${upgradeArt(id)}"`);
      expect(s).toContain('Room for two');
      // The figure in the black block is a number the card's own text states.
      const fig = UPGRADE_FIGURE[id].big.replace(/^\+/, '').replace(/ night$/, '');
      expect(d.text.replace('one night', '1 night'), id).toContain(fig);
    }
  });

  it('a standing order\'s card shows the client, the fruit and pieces, the highest bid and the stake', () => {
    for (const o of ORDER_CARDS) {
      const s = html(OrderCard, { card: o, qty: orderQty(4) });
      expect(s).toContain('<span>Standing order</span><span>Due in 2 days</span>');
      expect(s).toContain(`>${o.title}</strong>`);
      expect(s).toContain(esc(o.quirk));
      expect(s).toContain(`cd-want ln-${o.fruit}`);
      // PLAN-135: a picture of the fruit for each piece, each on its paper disc; no dots
      expect(s.match(/<span class="cd-ic"><img class="x-fruit"/g)).toHaveLength(orderQty(4));
      expect(s).not.toContain('<i></i>');
      expect(s).toContain(`<b>$${o.ceiling}</b><small>Highest bid, each</small>`);
      expect(s).toContain(`<b>$${o.stake}</b><small>Stake</small>`);
      expect(s).toContain('Deliver all 4 and the stake comes back');
      expect(s).not.toContain('<img class="x-art'); // design A's standing order has no picture; the bid's card shows the client
    }
    const won = html(OrderCard, { card: ORDER_CARDS[0], qty: 3, due: 'Due today', bid: 7, stake: 3 });
    expect(won).toContain('<span>Due today</span>');
    expect(won).toContain('<b>$7</b><small>Winning bid, each</small>');
    expect(won).toContain('<b>$3</b><small>Stake</small>');
    // The deck's own card says how many pieces each table size asks for.
    expect(html(OrderCard, { card: ORDER_CARDS[0] })).toContain('3 at 2–3 · 4 at 4 · 5 at 5–6 stalls');
  });

  it('the six pattern backs show the deck\'s tile and its name, and not how many cards it holds (PLAN-106)', () => {
    const NAME: Record<DeckId, string> = { lorry: 'Lorry', event: 'Event', favour: 'Favour', upgrade: 'Upgrade', shopkeeper: 'Shopkeeper', order: 'Standing order' };
    for (const d of DECKS) {
      const s = html(DeckBack, { deck: d });
      expect(s).toContain(`cd-bk cd-bk-${d}`);
      expect(s).toContain(`background-image:url(${tileArt(d)})`);
      expect(s).toContain('>Fruit Market<');
      expect(s).toContain(`>${NAME[d]}<`);
      expect(seen(s)).not.toMatch(/deck of|kinds|\d/i);
      expect(s).not.toContain('<img'); // a back shows no card's picture
    }
    const order: DeckId = 'order';
    const event: DeckId = 'event';
    expect(html(DeckBack, { deck: order })).toContain('>Standing order<');
    expect(html(EventBack, {})).toBe(html(DeckBack, { deck: event }));
  });
});

describe('titles fit their cards (cardType.ts)', () => {
  // Design A: 220 units wide, 31 on one line or 25 on two (a lorry: 21). The customer card: 228 wide, 26 or 21.
  const A: [string, string][] = [
    ...EVENT_CARDS.map((e): [string, string] => ['event', e.title]), ...RIVALS.map((r): [string, string] => ['shopkeeper', r.name]),
    ...FAV.map((id): [string, string] => ['favour', FAVOURS[id].title]), ...UPS.map((id): [string, string] => ['upgrade', UPGRADES[id].title]),
    ...ORDER_CARDS.map((o): [string, string] => ['order', o.title]),
  ];
  const NAMES = [...CUSTOMER_CARDS.map((c) => lookOf(c.name).title), ...GUESTS.map((g) => lookOf(g.name).title)];

  it('every title is set on one line as large as fits, or on two lines, never more', () => {
    for (const [kind, t] of A) {
      const f = fitTitle(t, 220, 31, 25);
      expect(f.lines, `${kind} ${t}`).toBeLessThanOrEqual(2);
      expect(f.size, `${kind} ${t}`).toBeGreaterThanOrEqual(f.lines === 1 ? 25 : 22);
      expect(f.size, `${kind} ${t}`).toBeLessThanOrEqual(31);
      expect(capsWidth(t) * f.size <= 220 || f.lines === 2, `${kind} ${t}`).toBe(true);
      expect(titleLines(t, f.size, 220), `${kind} ${t}`).toBe(f.lines);
    }
    for (const c of FARMER_CARDS) expect(titleLines(c.name, 21, 220), c.name).toBeLessThanOrEqual(2);
    for (const t of NAMES) {
      const f = fitTitle(t, 228, 26, 21);
      expect(f.lines, t).toBeLessThanOrEqual(2);
      expect(f.size, t).toBeGreaterThanOrEqual(21);
      expect(titleLines(t, f.size, 228), t).toBe(f.lines);
    }
  });

  it('short titles are large, long ones take two lines (the approved cards)', () => {
    expect(fitTitle('Heatwave', 220, 31, 25)).toEqual({ size: 31, lines: 1 });
    expect(fitTitle('Pak Din', 220, 31, 25)).toEqual({ size: 31, lines: 1 });
    expect(fitTitle('Juice Bar', 220, 31, 25)).toEqual({ size: 31, lines: 1 });
    expect(fitTitle('Favoured Trade', 220, 31, 25)).toEqual({ size: 25, lines: 2 });
    expect(fitTitle('The Pie Factory', 220, 31, 25)).toEqual({ size: 25, lines: 2 });
    expect(fitTitle('Firefighter Osman', 228, 26, 21)).toEqual({ size: 21, lines: 2 });
    expect(fitTitle('Professor Fatimah', 228, 26, 21).lines).toBe(2);
    expect(fitTitle('The Wedding Caterer', 228, 26, 21).lines).toBe(2);
    // A letter the width table does not know is counted as the widest, so the title can only come out smaller.
    expect(capsWidth('Ñ')).toBe(1);
  });
});

describe('the cards at phone size (phoneCards.tsx, ticket.tsx)', () => {
  it('a ticket in the row shows the number, the name, the picture, each fruit in lane order with today\'s price, and the legend', () => {
    CUSTOMER_CARDS.forEach((c, i) => {
      const s = html(Ticket, { who: c.name, lines: c.wants });
      expect(s).toContain(`<b>${two(i + 1)} </b>${lookOf(c.name).title}</header>`);
      expect(s).toContain(`src="${customerArt(c.name)}"`);
      const order = [...c.wants].sort((a, b) => LANES.indexOf(a.fruit) - LANES.indexOf(b.fruit));
      expect([...s.matchAll(/<div class="tkc-rw ln-([a-z]+)">/g)].map((m) => m[1]), c.name).toEqual(order.map((w) => w.fruit));
      for (const w of c.wants) expect(s).toContain(`<b>$${w.max}</b>`);
      expect(s.match(/class="tkc-lamp( off)?"/g)).toHaveLength(3);
      // Both ways of showing the amount are there; the stylesheet shows the dots when the ticket is wide enough.
      // PLAN-135: a picture of the fruit for each piece (no dots, no lone picture in front), and one picture with "×N" for a narrow ticket
      for (const row of s.match(/<div class="tkc-rw [^"]*">.*?<\/div>/g) ?? []) {
        const n = Number(row.match(/×(\d+)<\/em>/)![1]);
        expect(row.match(/<span class="tkc-dots">(.*?)<\/span>/)![1].match(/class="x-fruit"/g), c.name).toHaveLength(n);
        expect(row.match(/<em class="tkc-n">(.*?)<\/em>/)![1].match(/class="x-fruit"/g), c.name).toHaveLength(1);
        expect(row, c.name).not.toContain('<i></i>');
        expect(row, c.name).toMatch(/^<div class="tkc-rw [^"]*"><span class="tkc-q"/);
      }
      expect((s.match(/×(\d+)<\/em>/g) ?? []).map((m) => Number(m.match(/\d+/)![0])), c.name).toEqual(order.map((w) => w.qty));
    });
    for (const g of GUESTS) expect(html(Ticket, { who: g.name, lines: g.wants })).toContain(`<header class="tkc-hd">${lookOf(g.name).title}</header>`);
    // A standing order collected today stands in the row too: its client's picture, and a legend that is not a price key.
    for (const o of ORDER_CARDS) {
      const s = html(Ticket, { who: o.name, lines: [{ fruit: o.fruit, qty: 4, max: o.ceiling }], order: true });
      expect(s).toContain(`src="${customerArt(o.name)}"`);
      expect(s).toContain('aria-label="Takes Fresh or Okay fruit at its price"');
      expect(s).not.toContain('pays $');
    }
  });

  it('a ticket knows how wide it must be for its dots: more pieces and longer prices need more room', () => {
    const one = dotsNeed([{ qty: 1, max: 5 }]);
    const three = dotsNeed([{ qty: 3, max: 5 }]);
    const dear = dotsNeed([{ qty: 3, max: 13 }]);
    const most = dotsNeed([{ qty: 4, max: 13 }]);
    expect(one.roomy).toBeLessThan(three.roomy);
    expect(three.roomy).toBeLessThan(dear.roomy);
    expect(one.tight).toBeLessThan(one.roomy);
    // Four tickets across a 390 px phone are 83.75 px inside their borders. PLAN-135: three pictures fit beside a
    // one-figure price and beside "$13"; four pictures and "$13" do not, so that ticket says "×4".
    expect(three.roomy).toBeLessThanOrEqual(83.75);
    expect(dear.roomy).toBeLessThanOrEqual(83.75);
    expect(most.roomy).toBeGreaterThan(83.75);
    expect(html(Ticket, { who: 'John', lines: CUSTOMER_CARDS[0].wants })).toMatch(/style="--nr:\d+;--nt:\d+"/);
  });

  it('a face-down ticket shows only which fruit is wanted, in four fixed squares', () => {
    for (const c of CUSTOMER_CARDS) {
      const fruits = c.wants.map((w) => w.fruit);
      const s = html(TicketBack, { fruits, label: 'Walk-in' });
      expect(seen(s)).not.toMatch(/\$|\d|premium|everyday|bargain/i);
      expect(seen(s)).not.toContain(lookOf(c.name).title);
      expect(s).not.toMatch(/art-ticket|\.svg"|\.webp/);
      const squares = [...s.matchAll(/<span class="(on)?">/g)];
      expect(squares).toHaveLength(4);
      squares.forEach((m, k) => expect(!!m[1], `${c.name} ${LANES[k]}`).toBe(fruits.includes(LANES[k])));
      expect(srcs(s)).toEqual(LANES.filter((f) => fruits.includes(f)).map((f) => fruitSvgUrl(f)));
    }
  });

  it('the morning\'s event card shows the picture, the title, what it changes and the text, and no tagline (DEC-087)', () => {
    EVENT_CARDS.forEach((e, i) => {
      const s = html(EventTicket, { card: e, n: i + 1, art: eventArt(e.id), focus: eventFocus(e.id), chips: newsChips(e) });
      expect(s).toContain(`<b>No ${two(i + 1)}</b>`);
      expect(s).toContain(`<b class="wc-ttl">${e.title}</b>`);
      expect(s).toContain(`<p class="wc-txt">${esc(eventCardText(e))}</p>`);
      expect(e.flavour, e.id).toBeUndefined();
      expect(s).not.toContain('wc-flavour');
      expect(s.match(/class="wc-chip"/g)).toHaveLength(newsChips(e).length);
      // A price has the printed card's badge on its left (PLAN-106).
      for (const c of newsChips(e)) expect(s, e.id).toContain(`<span class="wc-chip">${c.pay ? `<span class="cd-pb cd-pb-${c.pay}" role="img" aria-label="${PAY_WORD[c.pay]}">` : '<b>'}`);
      expect(s).toContain(`src="${eventArt(e.id)}"`);
      expect(s).toContain('Lasts until night');
    });
    // A Calm Day is not a card of the deck: no number, no footer.
    const calm = html(EventTicket, { card: { id: 'calm', title: 'Calm Day', text: 'No event today.' }, art: CALM_ART, focus: eventFocus('calm'), chips: [] });
    expect(calm).not.toContain('No 0');
    expect(calm).not.toContain('Lasts until night');
  });

  it('the morning\'s lorry card shows only what it unloads at this table: the table\'s row, or a "Today" row when an event changed the load or the card is not known', () => {
    const card = FARMER_CARDS[0];
    const plain = html(LorryTicket, { card, stalls: 4, green: 'mango', ripeIn: 2 });
    expect(plain).toContain(`<b>Today</b> · ${card.name}`);
    expect(plain).toContain('<span class="wc-lt-l on">4 stalls</span>');
    // No other table size (the owner, 2026-11-13): one row of four numbers, this table's.
    for (const n of [2, 3, 5, 6]) expect(plain).not.toContain(`${n} stalls`);
    expect(plain.match(/wc-lt-l/g)).toHaveLength(1);
    expect([...plain.matchAll(/wc-lt-n ln-([a-z]+) on[^"]*">(\d+)</g)].map((m) => [m[1], Number(m[2])])).toEqual(LANES.map((f) => [f, card.table[4][f]]));
    expect(plain).not.toContain('>Today</span>');
    expect(plain).toContain('Mangoes arrive green · Ripe in 2 nights');
    const today = { grape: 9, watermelon: 4, mango: 2, apple: 0 };
    const changed = html(LorryTicket, { card, stalls: 4, today, green: 'mango', ripeIn: 2 });
    expect(changed).not.toContain('stalls</span>');
    expect(changed).toContain('<span class="wc-lt-l on">Today</span>');
    expect([...changed.matchAll(/wc-lt-n ln-([a-z]+) on[^"]*">(\d+)</g)].map((m) => [m[1], Number(m[2])])).toEqual(LANES.map((f) => [f, today[f]]));
    expect(changed.match(/wc-lt-n /g)).toHaveLength(4);
    // A table larger or smaller than the card prints uses the nearest row it has.
    expect(html(LorryTicket, { card, stalls: 7, green: null, ripeIn: 0 })).toContain('<span class="wc-lt-l on">6 stalls</span>');
    const unknown = html(LorryTicket, { card: null, stalls: 3, today, green: 'mango', ripeIn: 2 });
    expect(unknown).toContain('<b>Today</b></span>');
    expect(unknown).not.toContain('stalls</span>');
    expect(unknown.match(/wc-lt-n /g)).toHaveLength(4);
  });

  it('the bid\'s order card, the rush\'s customer card, the upgrade offers and the favour cards show the card\'s own data and picture', () => {
    const o = ORDER_CARDS[4];
    const order = html(OrderTicket, { card: o, qty: 4, due: 5, day: 3, ceiling: o.ceiling, stake: o.stake });
    expect(order).toContain('<b>Due in 2 days</b> · Day 5');
    expect(order).toContain(`>${o.title}</b>`);
    expect(order).toContain(`src="${customerArt(o.name)}"`);
    expect(order).toContain('4 Apples · Fresh or Okay');
    expect(order).toContain(`<b>$${o.ceiling}</b><span>Highest bid, each</span>`);
    expect(order).toContain(`<b>$${o.stake}</b><span>Stake</span>`);

    const c = CUSTOMER_CARDS[23];
    const rush = html(CustomerWide, { who: c.name, lines: c.wants, now: 'apple' });
    expect(rush).toContain('<b>24</b> · Customer');
    expect(rush).toContain(`>${lookOf(c.name).title}</b>`);
    expect(rush).toContain('<div class="wc-rw ln-watermelon later">');
    expect(rush).toContain('<div class="wc-rw ln-apple">');
    expect(rush).toContain(`src="${customerArt(c.name)}"`);
    expect(html(CustomerWide, { who: o.name, order: true, lines: [{ fruit: o.fruit, qty: 4, max: 9 }] })).toContain('<span>Standing order</span><span>Due today</span>');

    for (const id of FAV) {
      const mini = html(FavourMini, { id, ready: true, onOpen: () => undefined });
      expect(mini).toMatch(/^<button type="button" class="fav ready"/);
      expect(mini).toContain(`src="${favourArt(id)}"`);
      expect(mini).toContain(`Play ${FAVOURS[id].title}`);
      expect(html(FavourMini, { id, onOpen: () => undefined })).not.toContain('fav-play');
      const chip = html(FavourChip, { id, onOpen: () => undefined });
      expect(chip).toMatch(/^<button type="button" class="favchip"/);
      expect(chip).toContain(`aria-label="Favour card: ${FAVOURS[id].title}"`);
      expect(chip).toContain(`src="${favourArt(id)}"`);
    }
  });
});

describe('the game is called Fruit Market', () => {
  it('no card, back or wordmark says "Exchange" or "Gazette" (the owner retired both names), and no card has an emoji', () => {
    const all = [
      html(Logo, { size: 120 }),
      ...CUSTOMER_CARDS.map((c) => html(TradingCard, { who: c.name, wants: c.wants })),
      ...GUESTS.map((g) => html(TradingCard, { who: g.name, wants: g.wants, guest: true })),
      html(TradingCardBack, { fruits: CUSTOMER_CARDS[0].wants.map((w) => w.fruit) }),
      ...RIVALS.map((r) => html(StallSign, { avatar: r.avatar })),
      ...EVENT_CARDS.map((e) => html(Gazette, { event: e })),
      ...FARMER_CARDS.map((c) => html(LorryCard, { card: c, stalls: 4 })),
      ...FAV.map((id) => html(FavourCard, { id })),
      ...UPS.map((id) => html(UpgradeCard, { id })),
      ...ORDER_CARDS.map((o) => html(OrderCard, { card: o, qty: 4 })),
      ...DECKS.map((d) => html(DeckBack, { deck: d })),
    ];
    for (const s of all) {
      expect(seen(s)).not.toMatch(/exchange|gazette/i);
      expect(seen(s)).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(html(Logo, { size: 120 })).toContain('>Fruit Market</b>');
  });
});
