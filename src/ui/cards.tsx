// The card system (PLAN-083, the rules 18 card set): one set of cards for the app and the print kit, drawn to the
// designs the owner approved (docs/studio/review-18/mockups).
//   TradingCard       a customer or a special guest: a heading bar in the customer type's colour, a picture of one
//                     size, the fruit rows with a price tag, one legend bar
//   TradingCardBack   a face-down customer: four fixed fruit squares, filled for the fruit wanted, nothing else
//   Gazette           an event            \
//   LorryCard         a lorry              |  design A, "Ticket": a small spaced label and number, a thick rule, a big
//   StallSign         a shopkeeper         |  title, a full-width picture with a perforated edge, coloured number
//   FavourCard        a favour card        |  blocks, the card's text and a dashed red footer
//   UpgradeCard       a stall upgrade      |
//   OrderCard         a standing order    /
//   DeckBack          the pattern back of the six decks above (EventBack is the event deck's)
// A card is 252 units wide and 352 tall (63 x 88 mm). Set --card-w on the card or a parent and the whole card scales;
// every length in cards.css is a number of those units. Names, numbers and text come from the game data (data.ts),
// never from the art. The smaller versions the phone shows are in phoneCards.tsx and ticket.tsx. Styles: cards.css.
import { PREF_DIE, PREF_DIE_WORDS, diceMode } from './diceMode';
import { colourName, eventText, favourBonusLine, favourColour, favourText, upgradeColour, upgradeFigure, upgradePrice, upgradeText } from './diceWords';
import type { ComponentChildren, FunctionComponent } from 'preact';
import { isValidElement } from 'preact';
import {
  BARROW_BUY, CHARACTER_TRAIT, DICE_CUSTOMER_CARDS, ALL_EVENT_CARDS, FAVOUR_HAND_LIMIT, FAVOURS, FRUIT, JUICE_TIP,
  MAX_STALLS, MAX_UPGRADES, MIN_STALLS, ORDER_BOOK_BONUS, ORDER_LEAD, PREF_INFO, RIVALS, TRAITS, UPGRADES, acceptsStage, lookOf, orderQty,
  prefOf,
  type EventCard, type FarmerCard, type FavourDef, type FavourId, type FruitId, type OrderCard as OrderDef, type Pref, type Stalls,
  type TraitId, type UpgradeId, type Stage, FARMER_CARDS, STAGE_WORD, deliveryPos, trackLength,
} from '../engine/data';
import { DICE_RULES, diceEvent } from '../engine/game';
import { LANES } from './boardModel';
import { fitTitle } from './cardType';
import {
  CALM_ART, customerArt, customerFocus, eventArt, eventFocus, favourArt, favourFocus, focusCss, guestArt, guestFocus, shopFocus, shopScene, tileArt,
  upgradeArt, upgradeFocus, type DeckId, type Focus,
} from './deckArt';
import { cardChips, type Pay } from './eventChips';
import { FruitSvg } from './fruitIcons';
import { PrintedFace, printedEventArt, printedFavourArt, printedOrderArt, printedShopArt, printedUpgradeArt } from './printedCards';
import { OKAY_LESS, SOFT_LESS } from './stageWords';

/** Pixel sizes of the picture files in public/art-ticket (for width and height, so nothing jumps while loading). */
export const ART_SIZE = {
  // PLAN-180: the Illustrated Edition paintings (customers and guests, events, shopkeepers)
  customer: [716, 354],
  event: [800, 316],
  scene: [716, 354],
  badge: [181, 181],
  small: [300, 150],
} as const;

const two = (n: number) => String(n).padStart(2, '0');
const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');
/** A fruit's lane class: it sets the lane's colour and the colour of ink that reads on it (cards.css). */
export const laneClass = (f: FruitId) => `ln-${f}`;
/** Things with a fruit, in the order of the board's lanes: grape, watermelon, mango, apple. */
export const byLane = <T extends { fruit: FruitId }>(xs: T[]): T[] => [...xs].sort((a, b) => LANES.indexOf(a.fruit) - LANES.indexOf(b.fruit));

/** A card picture, cropped round its focus point. Missing art shows a plain "Art coming" panel, never another character's picture. */
export function CardArt({ src, alt, w, h, class: cls, eager, focus }: {
  src: string | null; alt: string; w: number; h: number; class?: string;
  /** Load straight away (for a card that is on screen from the start). Default: lazy. */
  eager?: boolean;
  /** Where the subject is (deckArt.ts): a frame narrower or flatter than the picture keeps this point in view. */
  focus?: Focus;
}) {
  if (!src) {
    return <div class={cx('x-art', 'x-art-missing', cls)} role="img" aria-label={alt ? `${alt}: art coming` : 'Art coming'}>Art coming</div>;
  }
  return (
    <img class={cx('x-art', cls)} src={src} width={w} height={h} alt={alt} decoding="async" loading={eager ? 'eager' : 'lazy'} draggable={false}
      style={focus ? { objectPosition: focusCss(focus) } : undefined} />
  );
}

/** A customer's number in the deck (1 to 36; the Dice Market's own cards are 37 to 48), or undefined for guests and
 *  anyone else. */
export function customerNumber(key: string): number | undefined {
  const i = DICE_CUSTOMER_CARDS.findIndex((c) => c.name === key);
  return i >= 0 ? i + 1 : undefined;
}

/** The width of a card's title line, in card units: design A has 13 units of padding, the customer card 9. */
const TITLE_BOX = 252 - 6 - 26;
const NAME_BOX = 252 - 6 - 18;
/** The smallest size fitTitle tries on one line; every event title fits on one line well above it. */
export const ONE_LINE_MIN = 8;
/** A title's size as a style (cards.css reads --ts). */
const titleSize = (text: string, box: number, big: number, small: number) => ({ '--ts': fitTitle(text, box, big, small).size });

/** Freshness a customer buys, as the three lamps of the legend: which are lit (the engine's own rule, acceptsStage). */
const buys = (pref: Pref): { okay: boolean; soft: boolean } => ({ okay: acceptsStage(pref, 'okay'), soft: acceptsStage(pref, 'notso') });

/**
 * PLAN-123: a customer type's legend in words, read from the same lamps the card lights, so what is said and what is
 * drawn agree: "Premium: Fresh only.", "Everyday: Fresh, or Okay for $1 less. No Soft.", "Bargain: Fresh, Okay for $1
 * less, or Soft for $2 less." (It used to say "Okay fruit pays $1 less" on a Premium card, which takes no Okay fruit.)
 */
export function prefWords(pref: Pref): string {
  const b = buys(pref);
  const title = PREF_INFO[pref].title;
  if (!b.okay) return `${title}: Fresh only.`;
  if (!b.soft) return `${title}: Fresh, or Okay for $${OKAY_LESS} less. No Soft.`;
  return `${title}: Fresh, Okay for $${OKAY_LESS} less, or Soft for $${SOFT_LESS} less.`;
}

/** PLAN-135: the pieces a customer wants, one picture of the fruit each (three apples wanted is three apples drawn).
 *  It keeps the dots' class, so How to play still points at it for "how many". */
function Pieces({ fruit, n, label }: { fruit: FruitId; n: number; label: string }) {
  return <span class="cd-dots cd-pcs" role="img" aria-label={label}>{Array.from({ length: n }, () => <FruitSvg id={fruit} size={22} alt="" />)}</span>;
}
const piecesOf = (n: number, f: FruitId) => `${n} ${n === 1 ? FRUIT[f].name : FRUIT[f].plural}`;

/** One fruit a card asks for. `done`: already bought (a customer in the row whose order for it is filled). */
export interface CardLine { fruit: FruitId; qty: number; max: number; done?: boolean }

/** The one legend row of a customer card: Fresh, Okay at $1 less, Soft at $2 less; a freshness this customer will not
 *  buy is greyed out. */
export function PrefLegend({ pref, class: cls }: { pref: Pref; class?: string }) {
  const b = buys(pref);
  if (diceMode()) return <div class={cx('cd-leg dice-leg', cls)} role="img" aria-label={PREF_DIE_WORDS[pref]}><span><i class="cd-lamp dice-sq dice-wide">{PREF_DIE[pref]}</i>dice</span></div>;
  return (
    <div class={cx('cd-leg', cls)} role="img" aria-label={prefWords(pref)}>
      <span><i class="cd-lamp">F</i></span>
      <span class={b.okay ? '' : 'no'}><i class={cx('cd-lamp', !b.okay && 'off')}>O</i>{`−$${OKAY_LESS}`}</span>
      <span class={b.soft ? '' : 'no'}><i class={cx('cd-lamp', !b.soft && 'off')}>S</i>{`−$${SOFT_LESS}`}</span>
    </div>
  );
}

/** The class that colours a customer card's top and bottom bars by the customer's type (cards.css .pref-*). */
export const prefClass = (p: Pref) => `pref-${p}`;

/**
 * A customer's card. `who` is the hidden code key; the name shown is lookOf(who).title. `wants` are the rows to print,
 * with the prices to show (pass the day's prices if the screen shows those); they are drawn in the board's lane order.
 * `guest`: a special guest (an event's customer), who has no number and borrows its event's picture.
 * `bigTable`: the printed card only (PLAN-111): the fruit that gets one more piece at a full table is marked "+1 at
 * N stalls" on its own row, since the rows print in lane order and the card's first fruit is not always the top row.
 * The app never passes it: on screen the number already includes the extra piece.
 */
export function TradingCard({ who, wants, n, guest, eager, bigTable, class: cls }: {
  who: string; wants: CardLine[]; n?: number; guest?: boolean; eager?: boolean; bigTable?: { fruit: FruitId; stalls: number }; class?: string;
}) {
  // PLAN-177: a Dice Market draws its own customer card
  if (diceMode()) return <DiceCustomerCard who={who} wants={wants} n={n} guest={guest} pref={DICE_RULES.cards[who]?.pref} eager={eager} class={cls} />;
  const look = lookOf(who);
  const pref = prefOf(who);
  const num = guest ? undefined : n ?? customerNumber(who);
  const [w, h] = ART_SIZE[guest ? 'event' : 'customer'];
  return (
    <article class={cx('cd', 'cd-m', 'cd-cust', prefClass(pref), guest && 'cd-guest', cls)}>
      <header class="cd-kind">
        <span>{num !== undefined ? <><b>{two(num)}</b>{' · Customer'}</> : 'Guest'}</span>
        <span>{PREF_INFO[pref].title}</span>
      </header>
      <strong class="cd-name" style={titleSize(look.title, NAME_BOX, 26, 21)}>{look.title}</strong>
      <div class="cd-mpic">
        <CardArt src={guest ? guestArt(who) : customerArt(who)} alt={look.title} w={w} h={h} eager={eager} focus={guest ? guestFocus(who) : customerFocus(who)} />
      </div>
      <p class="cd-quirk">{look.quirk}</p>
      <ul class="cd-rows">
        {byLane(wants).map((x) => (
          <li class={cx(laneClass(x.fruit), x.done && 'done')}>
            <Pieces fruit={x.fruit} n={x.qty} label={piecesOf(x.qty, x.fruit)} />
            {bigTable?.fruit === x.fruit && <i class="cd-plus">{`+1 at ${bigTable.stalls} stalls`}</i>}
            <b class="cd-tag">{`$${x.max}`}</b>
          </li>
        ))}
      </ul>
      <PrefLegend pref={pref} />
    </article>
  );
}

/** PLAN-177: what a customer type takes, in the words of the Dice Market's card header (owner's choice: "Any freshness"). */
export const DICE_TAKES: Record<Pref, string> = { premium: 'Fresh only', everyday: 'Fresh or Okay', bargain: 'Any freshness' };

/**
 * PLAN-177 (owner's refined customer card, 18 Dec 2026): a Dice Market customer or guest. A bar in the type's colour
 * with the type on the left and what it takes on the right ("2+ Fresh or Okay"), the name in title case on one line,
 * the picture, one line about them, then the order: one row per fruit with a picture of each die wanted and a rounded
 * price box ("Max price / fruit"; PLAN-185: a guest's gold box says "Max price / fruit · set": no event changes it, and like
 * any customer it pays the seller's own price up to it). The card's number sits small in the
 * bottom corner; a guest names the event it comes with. `pref`: the type in this mode (customerCards), when it is not
 * the name's own. `event`: a guest's event title.
 */
export function DiceCustomerCard({ who, wants, n, guest, pref: own, event, eager, class: cls }: {
  who: string; wants: CardLine[]; n?: number; guest?: boolean; pref?: Pref; event?: string; eager?: boolean; class?: string;
}) {
  const look = lookOf(who);
  // a guest is its event's customer: its type and the event's name come from the event card, as the mode words it
  const from = guest ? ALL_EVENT_CARDS.find((e) => e.extra?.name === who) : undefined;
  const pref = own ?? from?.extra?.pref ?? prefOf(who);
  const comes = event ?? (from ? diceEvent(DICE_RULES, from).title : undefined);
  const num = guest ? undefined : n ?? customerNumber(who);
  const [w, h] = ART_SIZE[guest ? 'event' : 'customer'];
  const rows = byLane(wants);
  return (
    <article class={cx('cd', 'cd-dc', prefClass(pref), guest && 'cd-dc-guest', rows.length > 2 && 'cd-dc-3', cls)}>
      <header class="cd-dc-bar">
        <span>{guest && <><b>Guest</b>{' · '}</>}{PREF_INFO[pref].title}</span>
        <span><i>{PREF_DIE[pref]}</i>{DICE_TAKES[pref]}</span>
      </header>
      <strong class="cd-dc-name" style={titleSize(look.title, NAME_BOX, 22, ONE_LINE_MIN)}>{look.title}</strong>
      <div class="cd-dc-pic">
        <CardArt src={guest ? guestArt(who) : customerArt(who)} alt={look.title} w={w} h={h} eager={eager} focus={guest ? guestFocus(who) : customerFocus(who)} />
      </div>
      <p class="cd-dc-quirk">{look.quirk}</p>
      <div class="cd-dc-order">
        <div class="cd-dc-heads"><span>Order</span><span>{guest ? 'Max price / fruit · set' : 'Max price / fruit'}</span></div>
        <ul class="cd-dc-rows">
          {rows.map((x) => (
            <li class={cx(laneClass(x.fruit), x.done && 'done')}>
              <Pieces fruit={x.fruit} n={x.qty} label={piecesOf(x.qty, x.fruit)} />
              <b class="cd-dc-price">{`$${x.max}`}</b>
            </li>
          ))}
        </ul>
      </div>
      <footer class="cd-dc-ft">{guest ? <><span>{comes ? `Comes with ${comes}` : ''}</span><span>Guest</span></> : <><span /><span>{num !== undefined ? two(num) : ''}</span></>}</footer>
    </article>
  );
}

/**
 * The back of a customer card, for a face-down walk-in. One design for every customer: four fixed squares, one per
 * fruit in the board's lane order, filled for each fruit the card wants. It takes no name on purpose, so it cannot
 * show a name, type, number, amount, price or picture, and no portrait is loaded until the card is turned face up.
 */
export function TradingCardBack({ fruits, class: cls }: { fruits: FruitId[]; class?: string }) {
  const wanted = LANES.filter((f) => fruits.includes(f));
  return (
    <article class={cx('cd', 'cd-m', 'cd-custback', cls)} role="img"
      aria-label={`A customer, face down${wanted.length ? `. Wants ${wanted.map((f) => FRUIT[f].name.toLowerCase()).join(', ')}` : ''}`}>
      <header class="cd-kind"><span>Customer</span><span><b>Walk-in</b></span></header>
      <div class="cd-wants">
        <span class="cd-wants-h">Wants</span>
        <div class="cd-sqs">
          {LANES.map((f) => <span class={cx('cd-sq', wanted.includes(f) && 'on')}>{wanted.includes(f) && <FruitSvg id={f} size={58} alt="" />}</span>)}
        </div>
      </div>
      <footer class="cd-foot">{diceMode() ? 'Reveal after buying' : 'Turns face up at stocking'}</footer>
    </article>
  );
}

// ---------- design A, "Ticket" ----------

/** Whose price a money figure on an event is, in words (a badge's label for a screen reader, the player aid's key). */
export const PAY_WORD: Record<Pay, string> = { market: 'A price at the Wholesale Market', customer: 'What customers pay' };

/** A crate of fruit and a customer's face, drawn small for the badges (one colour: the badge's ink, with cut-outs in
 *  the badge's colour). REP-122 C-08: the market's badge was a lorry, which the morning card also draws for today's
 *  delivery; a crate of fruit is a price at the Wholesale Market and nothing else. */
function PayIcon({ pay }: { pay: Pay }) {
  return pay === 'market'
    ? (
      <svg class="cd-pb-i" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="4.2" cy="5.2" r="2.5" /><circle cx="8" cy="4.4" r="2.8" /><circle cx="11.8" cy="5.2" r="2.5" />
        <path d="M0.4 8.6h15.2v7H0.4z" /><path class="w" d="M0.4 10.4h15.2v0.8H0.4zM0.4 13h15.2v0.8H0.4z" />
      </svg>
    )
    : (
      <svg class="cd-pb-i" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7.5" />
        <circle class="w" cx="5.4" cy="6.3" r="1.3" /><circle class="w" cx="10.6" cy="6.3" r="1.3" />
        <path class="w" d="M4.2 9.6Q8 14 11.8 9.6Q8 11.6 4.2 9.6z" />
      </svg>
    );
}

/** The badge on the left of an event's money figure (PLAN-106, the owner's second look): a small square with a crate of
 *  fruit (slate) for a price at the Wholesale Market, or a customer's face (ink) for what customers pay. Both colours are
 *  neutral (REP-122 C-08: the face was on the Everyday teal, which read as "Everyday customers"). The Wholesale Market's
 *  own price chip in the game carries the same crate. */
export function PayBadge({ pay }: { pay: Pay }) {
  return <span class={`cd-pb cd-pb-${pay}`} role="img" aria-label={PAY_WORD[pay]}><PayIcon pay={pay} /></span>;
}

/**
 * The boxes under an event's picture, side by side (cardChips): one box for each thing the event changes, every box the
 * same size on every event card (half the row; a card with one box has one half-width box). A box about one fruit is in
 * that fruit's lane colour; a price has its badge on its left. Price Controls has a row of four boxes of the same height,
 * one for each fruit's limit, its badge beside the fruit.
 */
function Boxes({ event }: { event: EventCard }) {
  const chips = cardChips(event);
  if (!chips.length) return null;
  if (event.maxPrice) {
    return (
      <div class="cd-two cd-lims">
        {chips.map((c) => (
          <div class={cx('cd-blk', 'cd-blk-f', c.fruit && laneClass(c.fruit))} role="img" aria-label={`${c.fruit ? FRUIT[c.fruit].name : ''}: ${c.small} ${c.big}`}>
            <span class="cd-fig">{c.fruit && <span class="cd-ic"><FruitSvg id={c.fruit} size={17} alt="" /></span>}{c.pay && <PayBadge pay={c.pay} />}</span>
            <b>{`≤${c.big}`}</b>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div class="cd-two cd-fx">
      {chips.map((c) => (
        <div class={cx('cd-blk', c.fruit ? `cd-blk-f ${laneClass(c.fruit)}` : 'cd-blk-k')}>
          {c.fruit && <span class="cd-ic"><FruitSvg id={c.fruit} size={17} alt={FRUIT[c.fruit].name} /></span>}
          <span class="cd-blk-t"><span class="cd-fig">{c.pay && <PayBadge pay={c.pay} />}<b>{c.big}</b></span><small>{c.small}</small></span>
        </div>
      ))}
    </div>
  );
}

/**
 * An event's words on its card and the morning's (the owner, PLAN-106): an event that brings a guest says only that the
 * guest joins the row, by the guest's name; the guest's own card says what it wants and pays. Every other sentence is
 * the event's own (data.ts), which the guidebook prints in full. A text without a "Guest:" sentence is left as it is.
 */
export function eventCardText(e: { id?: string; text: string; extra?: { name: string } }): string {
  // (a Dice Market's own words for an event whose rule differs there: diceWords.ts)
  const text = eventText(e);
  const at = text.indexOf('Guest:');
  if (!e.extra || at < 0) return text;
  return [text.slice(0, at).trim(), `${lookOf(e.extra.name).title} joins the row.`].filter(Boolean).join(' ');
}

/** A design A card's label line, rule and title. `right`: the number or the short note beside the label. `oneLine`: the
 *  title is on one line, as large as fits up to `big` (an event card). */
function Head({ label, right, title, big = 31, small = 25, oneLine }: { label: string; right?: ComponentChildren; title: string; big?: number; small?: number; oneLine?: boolean }) {
  return (
    <>
      <div class="cd-top"><span>{label}</span>{right}</div>
      <i class="cd-rule" />
      <strong class="cd-ttl" style={titleSize(title, TITLE_BOX, big, oneLine ? ONE_LINE_MIN : small)}>{title}</strong>
    </>
  );
}

/** A design A card's picture, edge to edge, with the perforated edge under it. */
function Pic({ src, alt, size, focus, eager, tall }: { src: string | null; alt: string; size: readonly [number, number]; focus: Focus; eager?: boolean; tall?: boolean }) {
  return (
    <div class={cx('cd-pic', tall && 'cd-pic-l')}>
      <CardArt src={src} alt={alt} w={size[0]} h={size[1]} eager={eager} focus={focus} />
      <i class="cd-perf" />
    </div>
  );
}

/** An event card. `n` is its number (default: its place in the event deck, 1 to 20). The title is on one line and the
 *  picture is one size on every event card (PLAN-106). The text is the event text from data.ts (eventCardText). */
export function Gazette({ event, n, eager, class: cls }: { event: EventCard; n?: number; eager?: boolean; class?: string }) {
  const num = n ?? ALL_EVENT_CARDS.findIndex((e) => e.id === event.id) + 1;
  // PLAN-181: a Dice Market shows the printed event card (printedCards.tsx), its words kept for a screen reader
  const printed = diceMode() ? printedEventArt(event.id) : null;
  if (printed) {
    return <PrintedFace src={printed} cls={cx('cd-event', cls)} eager={eager} title={`Event${num > 0 ? ` ${two(num)}` : ''}: ${event.title}`}
      text={`${eventCardText(event)} Lasts until night.`} />;
  }
  return (
    <article class={cx('cd', 'cd-a', 'cd-event', cls)}>
      <Head label="Event" right={num > 0 && <b>{`No ${two(num)}`}</b>} title={event.title} oneLine />
      <Pic src={eventArt(event.id)} alt={event.title} size={ART_SIZE.event} focus={eventFocus(event.id)} eager={eager} tall />
      <Boxes event={event} />
      <p class="cd-txt">{eventCardText(event)}</p>
      <footer class="cd-ft"><span>Lasts until night</span></footer>
    </article>
  );
}

/** PLAN-164 (the owner, 2026-12-16: "the card drawn on day 1 is always the calm day card"): the Calm Day as a printed
 *  card of the event deck, drawn and turned over on a morning with no event (Day 1: the rules draw no event that day).
 *  It has no number: it is not one of the deck's event cards, and it changes nothing. */
export function CalmCard({ text, eager, class: cls }: { text: string; eager?: boolean; class?: string }) {
  const printed = diceMode() ? printedEventArt('calm') : null;
  if (printed) return <PrintedFace src={printed} cls={cx('cd-event', 'cd-calm', cls)} eager={eager} title="Event: Calm Day" text={`${text} Lasts until night.`} />;
  return (
    <article class={cx('cd', 'cd-a', 'cd-event', 'cd-calm', cls)}>
      <Head label="Event" title="Calm Day" oneLine />
      <Pic src={CALM_ART} alt="Calm Day" size={ART_SIZE.event} focus={eventFocus('calm')} eager={eager} tall />
      <p class="cd-txt">{text}</p>
      <footer class="cd-ft"><span>Lasts until night</span></footer>
    </article>
  );
}

/** Table sizes a lorry card prints, 2 to 6 stalls. */
const SIZES = Array.from({ length: MAX_STALLS - MIN_STALLS + 1 }, (_, i) => (MIN_STALLS + i) as Stalls);
/** The row of a lorry card a table uses: its own size, kept within the sizes the card prints. */
export const lorryRow = (stalls: number): Stalls => Math.min(MAX_STALLS, Math.max(MIN_STALLS, stalls)) as Stalls;
/** A lorry card's footer: what arrives green, and the Seconds Lorry's word on the rest. */
export function lorryNotes(card: Pick<FarmerCard, 'unripe' | 'okay'>): string[] {
  return [card.unripe ? `${FRUIT[card.unripe].plural} arrive green` : '', card.okay ? (card.unripe ? 'Other fruit arrives Okay' : 'Fruit arrives Okay') : ''].filter(Boolean);
}

/**
 * A lorry card: its lanes carry the pieces it brings for every table size. `stalls`: this table's size, whose row is
 * boxed (leave it out for a card that is not in a game). `count`: what arrives at each table size, where a game mode
 * adds to the printed load (PLAN-158, the Dice Market's morning: the card shows what really comes); the printed row
 * when left out.
 */
export function LorryCard({ card, stalls, count, class: cls }: { card: FarmerCard; stalls?: number; count?: (n: Stalls, f: FruitId) => number; class?: string }) {
  const on = stalls === undefined ? undefined : lorryRow(stalls);
  const at = (n: Stalls, f: FruitId) => (count ? count(n, f) : card.table[n][f]);
  const row = (n: Stalls) => LANES.map((f) => piecesOf(at(n, f), f).toLowerCase()).join(', ');
  const said = on ? `With ${on} stalls: ${row(on)}` : SIZES.map((n) => `${n} stalls: ${row(n)}`).join('. ');
  const notes = lorryNotes(card);
  return (
    <article class={cx('cd', 'cd-a', 'cd-lorry', cls)}>
      <Head label="Lorry" right={<span>Pieces by stalls</span>} title={card.name} big={21} small={21} />
      <div class="cd-ly" role="img" aria-label={`${card.name}. ${said}`}>
        <span class="cd-ly-s">Stalls</span>
        {LANES.map((f) => <span class={`cd-ly-h ${laneClass(f)}`}><b><FruitSvg id={f} size={22} alt="" /></b></span>)}
        {SIZES.map((n) => [
          <span class={cx('cd-ly-l', n === on && 'on')}>{n}</span>,
          ...LANES.map((f) => <span class={cx('cd-ly-n', laneClass(f), n === on && 'on', !at(n, f) && 'nil')}>{at(n, f)}</span>),
        ])}
        <span class="cd-ly-e" />
        {LANES.map((f) => <span class={`cd-ly-e ${laneClass(f)}`} />)}
      </div>
      {notes.length > 0 && <footer class="cd-ft">{notes.map((t) => <span>{t}</span>)}</footer>}
    </article>
  );
}

/** PLAN-176: the die a lorry's fruit arrives on and its freshness word: a Green mango on its far Green space, the Seconds
 *  Lorry's ripe fruit on its freshest Okay space, every other fruit on its first Fresh space (the engine's deliveryPos). */
export function lorryArrival(card: Pick<FarmerCard, 'unripe' | 'okay'>, f: FruitId): { die: number; stage: Stage } {
  if (card.unripe === f) return { die: trackLength(f, true), stage: 'unripe' };
  return { die: deliveryPos(card, f) + 1, stage: card.okay ? 'okay' : 'fresh' };
}

/** PLAN-176: a lorry card's number in the deck, 1 to 20, in the order of FARMER_CARDS (the same names in every mode). */
export const lorryNo = (card: Pick<FarmerCard, 'name'>): number | undefined => {
  const i = FARMER_CARDS.findIndex((c) => c.name === card.name);
  return i < 0 ? undefined : i + 1;
};

/**
 * PLAN-176: the Dice Market's lorry card, one template for the app and the printed deck (owner's brief, 18 Dec 2026: a
 * delivery manifest). A quiet green label and the card's number, the name on one line in a box of one height (so the
 * table is in the same place on every card), the table of dice that arrive at 2 to 6 stalls under the fruit icons, the
 * die and freshness each fruit arrives at, and the Seconds Lorry's Okay band. `count`: the dice that arrive (the
 * engine's lorryLoadOf; the card's own load when left out). `stalls`: this table's size, whose row is boxed and the
 * others dimmed (leave it out for the printed card). `no`: the card's number in the deck.
 */
export function DiceLorryCard({ card, count, stalls, no, class: cls }: {
  card: FarmerCard; count?: (n: Stalls, f: FruitId) => number; stalls?: number; no?: number; class?: string;
}) {
  const on = stalls === undefined ? undefined : lorryRow(stalls);
  const at = (n: Stalls, f: FruitId) => (count ? count(n, f) : card.table[n][f]);
  const row = (n: Stalls) => LANES.map((f) => piecesOf(at(n, f), f).toLowerCase()).join(', ');
  const said = on ? `With ${on} stalls: ${row(on)}` : SIZES.map((n) => `${n} stalls: ${row(n)}`).join('. ');
  const arrive = LANES.map((f) => ({ f, ...lorryArrival(card, f) }));
  const note = arrive.map((a) => `${FRUIT[a.f].plural} arrive ${STAGE_WORD[a.stage]}, showing ${a.die}`).join('. ');
  const ripe = arrive.find((a) => a.stage !== 'unripe');
  return (
    <article class={cx('cd', 'cd-dl', on !== undefined && 'cd-dl-hl', cls)} role="img" aria-label={`Lorry card ${card.name}. ${said}. ${note}.`}>
      <div class="cd-dl-top" aria-hidden="true">
        <span><svg class="cd-dl-mark" viewBox="0 0 48 42"><path d="M2 11h27v22H2zM31 17h9l6 8v8H31z" /><circle cx="11" cy="35" r="6" /><circle cx="37" cy="35" r="6" /></svg>Lorry</span>
        {no !== undefined && <b>{`No ${two(no)}`}</b>}
      </div>
      <i class="cd-dl-rule" aria-hidden="true" />
      <strong class="cd-dl-name" style={titleSize(card.name, TITLE_BOX, 25, ONE_LINE_MIN)} aria-hidden="true">{card.name}</strong>
      <div class="cd-dl-t" aria-hidden="true">
        <span class="cd-dl-sh"><b>{`${MIN_STALLS}–${MAX_STALLS}`}</b>Stalls</span>
        {LANES.map((f) => <span class={`cd-dl-fh ${laneClass(f)}`}><b><FruitSvg id={f} size={20} alt="" /></b></span>)}
        {SIZES.map((n, i) => [
          <span class={cx('cd-dl-s', i % 2 === 1 && 'alt', n === on && 'on')}>{n}</span>,
          ...LANES.map((f, j) => <span class={cx('cd-dl-n', laneClass(f), i % 2 === 1 && 'alt', n === on && 'on', j === LANES.length - 1 && 'end', !at(n, f) && 'nil')}>{at(n, f)}</span>),
        ])}
      </div>
      <div class="cd-dl-arr" aria-hidden="true">
        <span class="cd-dl-k">Delivers<br />at</span>
        {arrive.map((a) => <span class={`cd-dl-a st-${a.stage}`}><i>{a.die}</i>{STAGE_WORD[a.stage]}</span>)}
      </div>
      {card.okay && ripe && (
        <div class="cd-dl-alert" aria-hidden="true">
          <i>{ripe.die}</i>
          <span>{`Other fruit arrives ${STAGE_WORD.okay}`}<small>{`Set them to ${ripe.die}. ${card.unripe ? `${FRUIT[card.unripe].plural} still arrive ${STAGE_WORD.unripe}.` : ''}`}</small></span>
        </div>
      )}
    </article>
  );
}

/** PLAN-176: the back of every Dice Market lorry card: the deck's green lorry pattern and a paper band. Shows no load. */
export function DiceLorryBack({ class: cls }: { class?: string }) {
  return (
    <article class={cx('cd-bk', 'cd-bk-lorry', 'cd-dlb', cls)} role="img" aria-label="Lorry card, face down" style={{ backgroundImage: `url(${tileArt('lorry')})` }}>
      <div class="cd-band">
        <span class="cd-sm">Fruit Market</span>
        <i class="cd-dl-rule" />
        <svg class="cd-dlb-mark" viewBox="0 0 48 42" aria-hidden="true"><path d="M2 11h27v22H2zM31 17h9l6 8v8H31z" /><circle cx="11" cy="35" r="6" /><circle cx="37" cy="35" r="6" /></svg>
        <span class="cd-dlb-wd">Lorry</span>
        <span class="cd-dlb-sub">Wholesale delivery</span>
      </div>
    </article>
  );
}

/** The six stall-sheet patterns of the printed game (the same names as ticket.tsx PATTERNS). */
export type StallPattern = 'stripes' | 'dots' | 'checks' | 'zigzag' | 'bars' | 'diamonds';

/**
 * A shopkeeper's card, by avatar key. `selected`: picked by this player. `takenBy`: the name of the stall that already
 * took this character (shown as a stamp). `pattern`: the stall sheet this shopkeeper sits at, when that is known (the
 * card then shows it; otherwise it shows the shopkeeper's number).
 */
export function StallSign({ avatar, pattern, selected, takenBy, eager, perkText, printed: asPrint, class: cls }: {
  avatar: string; pattern?: StallPattern; selected?: boolean; takenBy?: string; eager?: boolean; class?: string;
  /** The perk's words when they are not the standard game's (the set-up page with Dice Market chosen). */
  perkText?: (id: TraitId) => string | undefined;
  /** PLAN-181: draw the Dice Market's printed card (default: in a Dice Market game). */
  printed?: boolean;
}) {
  const i = RIVALS.findIndex((x) => x.avatar === avatar);
  const name = RIVALS[i]?.name ?? 'Shopkeeper';
  const traitId = CHARACTER_TRAIT[avatar];
  const trait = traitId ? TRAITS[traitId] : undefined;
  const printed = (asPrint ?? diceMode()) ? printedShopArt(avatar) : null;
  if (printed) {
    return (
      <PrintedFace src={printed} cls={cx('cd-keeper', selected && 'is-selected', takenBy && 'is-taken', cls)} eager={eager}
        title={`Shopkeeper ${i >= 0 ? two(i + 1) : ''}: ${name}`}
        text={trait && traitId ? `Perk: ${trait.title}. ${perkText?.(traitId) ?? trait.text}` : ''}>
        {takenBy && <span class="cd-taken">{`Taken by ${takenBy}`}</span>}
      </PrintedFace>
    );
  }
  const right = pattern ? <span class="cd-pat">{pattern}<i class={`cd-sw pat-${pattern}`} /></span> : i >= 0 && <b>{`No ${two(i + 1)}`}</b>;
  return (
    <article class={cx('cd', 'cd-a', 'cd-keeper', selected && 'is-selected', takenBy && 'is-taken', cls)}>
      <Head label="Shopkeeper" right={right} title={name} />
      <Pic src={shopScene(avatar)} alt={name} size={ART_SIZE.scene} focus={shopFocus(avatar)} eager={eager} tall />
      {trait && <div class="cd-two"><div class="cd-blk cd-blk-y"><small>Perk</small><b>{trait.title}</b></div></div>}
      {trait && traitId && <p class="cd-txt">{perkText?.(traitId) ?? trait.text}</p>}
      <footer class="cd-ft cd-ft-c"><span>Fruit Market</span></footer>
      {takenBy && <span class="cd-taken">{`Taken by ${takenBy}`}</span>}
    </article>
  );
}

/** When a favour card is played, in the words of its blue block. */
export const FAVOUR_WHEN: Record<FavourDef['when'], string> = { evening: 'In the evening', buy: 'On your buying turn', tie: 'After the prices flip' };

/** The hand limit on a favour card nobody holds (the printed card): the Charmer holds one more (REP-122 S15). */
export const HOLD_NOTE = `Hold ${FAVOUR_HAND_LIMIT} (Charmer ${FAVOUR_HAND_LIMIT + 1})`;

/** A favour card. `hold`: how many favour cards its holder may hold (game.ts handLimit), when the card is in a stall's
 *  hand; without it the footer gives both limits, as on the printed card (S15). */
export function FavourCard({ id, hold, eager, class: cls }: { id: FavourId; hold?: number; eager?: boolean; class?: string }) {
  const d = FAVOURS[id];
  // PLAN-182: in a Dice Market with colours the card has a colour, and a bonus line for a stall with an upgrade of it.
  const colour = favourColour(id);
  const bonus = favourBonusLine(id);
  // PLAN-181: a Dice Market shows the printed favour card (it has no hand limit: "No hand limit" is printed on it).
  // PLAN-184: the print of 1.62.0 has all six in their colours with the bonus line, so they are printed again.
  const printed = diceMode() ? printedFavourArt(id) : null;
  if (printed) {
    return <PrintedFace src={printed} cls={cx('cd-favour', colour && `col-${colour}`, cls)} eager={eager} title={`Favour: ${d.title}`}
      text={`${colour ? `${colourName(colour)}. ` : ''}${FAVOUR_WHEN[d.when]}. ${favourText(id)}${bonus ? ` ${bonus.needs}: ${bonus.text}` : ''} Keep secret. Discard after use.`} />;
  }
  return (
    <article class={cx('cd', 'cd-a', 'cd-favour', colour && `col-${colour}`, cls)}>
      <Head label={colour ? `Favour · ${colourName(colour)}` : 'Favour'} right={<span>Keep secret</span>} title={d.title} />
      <Pic src={favourArt(id)} alt="" size={ART_SIZE.small} focus={favourFocus(id)} eager={eager} />
      <div class="cd-two"><div class="cd-blk cd-blk-b"><small>When to play</small><b>{hold === 1 ? 'Before buying' : FAVOUR_WHEN[d.when]}</b></div></div>
      <p class="cd-txt">{favourText(id)}</p>
      {bonus && <p class="cd-bonus"><b>{bonus.needs}:</b> {bonus.text}</p>}
      <footer class="cd-ft"><span>Discard after use</span><span>{hold === undefined ? HOLD_NOTE : Number.isFinite(hold) ? `Hold up to ${hold}` : 'No hand limit'}</span></footer>
    </article>
  );
}

/**
 * The figure in an upgrade card's black block: the one number the card is about, with a caption in the words of the
 * card's own text (data.ts UPGRADES). The numbers are the rules' own constants.
 */
export const UPGRADE_FIGURE: Record<UpgradeId, { big: string; small: string }> = {
  juicebar: { big: `+$${JUICE_TIP}`, small: 'Each Okay or Soft piece sold' },
  barrow: { big: `${BARROW_BUY}`, small: 'Pieces a day' },
  premium: { big: '+$1', small: 'On a Fresh piece' },
  ripening: { big: '1 night', small: 'Green mangoes ripen' },
  orderbook: { big: `+$${ORDER_BOOK_BONUS}`, small: 'Each piece you deliver' },
  // PLAN-182: Dice Market only (diceWords upgradeFigure gives their words there).
  coldroom: { big: '2', small: 'Dice showing 3 kept a night' },
  specialty: { big: '+$1', small: 'Each die of your fruit' },
};
const WORDS = ['none', 'one', 'two', 'three', 'four'];

/** A stall upgrade's card. The label is "Upgrade" (DEC-091). */
export function UpgradeCard({ id, eager, class: cls }: { id: UpgradeId; eager?: boolean; class?: string }) {
  const d = UPGRADES[id];
  const fig = upgradeFigure(id) ?? UPGRADE_FIGURE[id];
  // PLAN-182: in a Dice Market with colours the card says its colour.
  const colour = upgradeColour(id);
  // PLAN-184: a Dice Market in colours shows the printed upgrade card (cost, colour and payoff line printed on it).
  const printed = colour ? printedUpgradeArt(id) : null;
  if (printed) {
    return <PrintedFace src={printed} cls={cx('cd-upgrade', `col-${colour}`, cls)} eager={eager} title={`Upgrade: ${d.title}`}
      text={`${colourName(colour!)}. $${upgradePrice(id)} to build. ${upgradeText(id)} Build any evening but the last. Room for ${WORDS[MAX_UPGRADES] ?? MAX_UPGRADES}.`} />;
  }
  return (
    <article class={cx('cd', 'cd-a', 'cd-upgrade', colour && `col-${colour}`, cls)}>
      <Head label={colour ? `Upgrade · ${colourName(colour)}` : 'Upgrade'} right={<span>Build once</span>} title={d.title} />
      <Pic src={upgradeArt(id)} alt="" size={ART_SIZE.small} focus={upgradeFocus(id)} eager={eager} />
      <div class="cd-two">
        <div class="cd-blk cd-blk-y cd-blk-cost"><b>{`$${upgradePrice(id)}`}</b><small>To build</small></div>
        <div class="cd-blk cd-blk-k"><b>{fig.big}</b><small>{fig.small}</small></div>
      </div>
      <p class="cd-txt">{upgradeText(id)}</p>
      <footer class="cd-ft"><span>{colour ? 'Build in the evening' : 'After a Market Day'}</span><span>{`Room for ${WORDS[MAX_UPGRADES] ?? MAX_UPGRADES}`}</span></footer>
    </article>
  );
}

/** "3 at 2–3 · 4 at 4 · 5 at 5–6": how many pieces a standing order wants at each table size (data.ts orderQty). */
function orderSizes(): string {
  const by = new Map<number, number[]>();
  for (const n of SIZES) by.set(orderQty(n), [...(by.get(orderQty(n)) ?? []), n]);
  return [...by].map(([q, ns]) => `${q} at ${ns.length > 1 ? `${ns[0]}–${ns[ns.length - 1]}` : ns[0]}`).join(' · ');
}

/**
 * A standing order's card. In a game: `qty` pieces (a picture of the fruit each), `due` (the words beside the label), and once the
 * bids are in, `bid` (the winning price) and `stake` (what the holder put down). Without them the card is the deck's
 * own: the pieces for each table size, the highest bid allowed and the card's stake.
 */
export function OrderCard({ card, qty, due, bid, stake, class: cls }: {
  card: OrderDef; qty?: number; due?: string; bid?: number; stake?: number; class?: string;
}) {
  // PLAN-184: a Dice Market shows the printed order card, with today's numbers under it once the order is won.
  if (diceMode()) {
    const said = bid !== undefined ? `${qty !== undefined ? `${piecesOf(qty, card.fruit)} · ` : ''}winning bid $${bid} each · stake $${stake ?? card.stake}${due ? ` · ${due.toLowerCase()}` : ''}` : '';
    const face = <PrintedFace src={printedOrderArt(card.name)} cls={cx('cd-order', !said && cls)} title={`Standing order: ${card.title}`}
      text={`${card.quirk} ${said ? `${said}.` : `Highest bid $${card.ceiling} a die, stake $${card.stake}.`} Lowest bid wins and pays the stake. Deliver every die and the stake comes back with a favour card. Fall short and it's lost. No tips.`} />;
    return said ? <div class={cx('cd-print-wrap', cls)}>{face}<p class="cd-print-today" aria-hidden="true">{said}</p></div> : face;
  }
  return (
    <article class={cx('cd', 'cd-a', 'cd-order', cls)}>
      <Head label="Standing order" right={<span>{due ?? `Due in ${ORDER_LEAD} days`}</span>} title={card.title} small={25} />
      <div class={`cd-want ${laneClass(card.fruit)}`}>
        {/* PLAN-135: in a game, a picture of the fruit for each piece (each on its paper disc, so a grape shows on the
            blue band); the card as a definition keeps one picture and the sizes in words */}
        {qty !== undefined
          ? <span class="cd-dots cd-pcs" role="img" aria-label={piecesOf(qty, card.fruit)}>{Array.from({ length: qty }, () => <span class="cd-ic"><FruitSvg id={card.fruit} size={17} alt="" /></span>)}</span>
          : <><span class="cd-ic"><FruitSvg id={card.fruit} size={17} alt={FRUIT[card.fruit].name} /></span><span class="cd-want-t">{`${orderSizes()} stalls`}</span></>}
        <span class="cd-want-l" role="img" aria-label="Fresh or Okay"><i class="cd-lamp">F</i><i class="cd-lamp">O</i></span>
      </div>
      <div class="cd-two">
        <div class="cd-blk cd-blk-o"><b>{`$${bid ?? card.ceiling}`}</b><small>{bid !== undefined ? 'Winning bid, each' : 'Highest bid, each'}</small></div>
        <div class="cd-blk cd-blk-y"><b>{`$${stake ?? card.stake}`}</b><small>Stake</small></div>
      </div>
      <p class="cd-quirk">{card.quirk}</p>
      <p class="cd-txt">{`Lowest bid wins and pays the stake. Deliver ${qty !== undefined ? `all ${qty}` : 'every piece'} and the stake comes back. Fall short and it's lost.`}</p>
      <footer class="cd-ft"><span>No favour card</span><span>No tips</span></footer>
    </article>
  );
}

// ---------- pattern backs (DEC-096) ----------

/** Each deck's name on its back, and the size its name is set at. A back does not say how many cards the deck holds
 *  (the owner, PLAN-106). */
const DECKS: Record<DeckId, { name: string; size: number }> = {
  lorry: { name: 'Lorry', size: 34 },
  event: { name: 'Event', size: 34 },
  favour: { name: 'Favour', size: 34 },
  upgrade: { name: 'Upgrade', size: 32 },
  shopkeeper: { name: 'Shopkeeper', size: 25 },
  order: { name: 'Standing order', size: 27 },
};

/** A deck's back: its tile repeated in a darker tone of the deck's colour, with a paper band for the game's name, a
 *  rule and the deck's name. `wide`: the band on a card that is wider than it is tall (the morning's news, face down). */
export function DeckBack({ deck, wide, class: cls }: { deck: DeckId; wide?: boolean; class?: string }) {
  const d = DECKS[deck];
  return (
    <article class={cx('cd-bk', `cd-bk-${deck}`, wide && 'cd-bk-wide', cls)} role="img" aria-label={`${d.name} card, face down`}
      style={{ backgroundImage: `url(${tileArt(deck)})` }}>
      <div class="cd-band">
        <span class="cd-sm">Fruit Market</span>
        <i class="cd-rl" />
        <span class="cd-wd" style={{ '--ts': d.size }}>{d.name}</span>
      </div>
    </article>
  );
}

/** The one shared back of every event card (the print kit and the morning flip in the game). */
export function EventBack({ class: cls, wide }: { class?: string; wide?: boolean }) {
  return <DeckBack deck="event" wide={wide} class={cls} />;
}

// ---------- static HTML (print kit, previews, tests) ----------

const VOID = new Set(['area', 'base', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr', 'image', 'path', 'circle', 'ellipse', 'rect', 'use']);
const ENUMERATED = new Set(['draggable', 'spellcheck', 'contenteditable']);
const SKIP = new Set(['children', 'key', 'ref', 'dangerouslySetInnerHTML']);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kebab = (k: string) => (k.startsWith('--') ? k : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`));

function attr(name: string, value: unknown): string {
  if (SKIP.has(name) || /^on[A-Z]/.test(name) || value === null || value === undefined) return '';
  const n = name === 'className' ? 'class' : name;
  if (typeof value === 'boolean') return value ? ` ${n}` : ENUMERATED.has(n) ? ` ${n}="false"` : '';
  if (n === 'style' && typeof value === 'object') {
    const css = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${kebab(k)}:${typeof v === 'number' && !k.startsWith('--') ? `${v}px` : String(v)}`).join(';');
    return css ? ` style="${esc(css)}"` : '';
  }
  return ` ${n}="${esc(String(value))}"`;
}

/** Render cards (or any hook-free Preact tree) to an HTML string, for the print kit and tests. */
export function toStaticHtml(node: ComponentChildren): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'bigint') return esc(String(node));
  if (Array.isArray(node)) return node.map(toStaticHtml).join('');
  if (!isValidElement(node)) return '';
  const { type, props } = node;
  if (typeof type !== 'string') {
    if (typeof type.prototype?.render === 'function') throw new Error('toStaticHtml renders function components only');
    // Checked above: a component without a render method is a function component.
    return toStaticHtml((type as FunctionComponent)(props));
  }
  const p = props as Record<string, unknown>;
  const open = `<${type}${Object.entries(p).map(([k, v]) => attr(k, v)).join('')}`;
  if (VOID.has(type)) return `${open}/>`;
  const inner = p.dangerouslySetInnerHTML as { __html?: string } | undefined;
  return `${open}>${inner?.__html ?? toStaticHtml(props.children)}</${type}>`;
}
