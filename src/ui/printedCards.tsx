// PLAN-181 (the owner, 2026-12-18: "push the new events, favour and shopkeeper on the live game, make every customer
// cards clickable so players can click and view the actual physical card"). The Dice Market's printed card faces, as
// pictures of the cards themselves (public/art-ticket/print, 600 px wide webp):
//   customers/NN, guests/<name>, events/<id>, shopkeepers/<file>, favours/<file>, upgrades/<id>, orders/<name>
//       PLAN-184: the Illustrated Edition print for Dice Market 1.62.0 with orders on Days 3 and 5 (Fruit_Market_A4.pdf,
//       21 sheets, 183 cards): favours and upgrades in their three colours with bonus and payoff lines, and the eight
//       standing orders. (favours/scout is the 1.59 print's, for games under the rules before PLAN-182.)
// In a Dice Market the event, favour and shopkeeper cards are drawn as these printed faces (cards.tsx), with the card's
// words kept for a screen reader; a customer's poster card opens its printed card over the table (dicePoster.tsx).
// Only for show: no rule reads anything here.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { DICE_CUSTOMER_CARDS, FRUIT, RIVALS, lookOf, type FavourId, type FruitId, type UpgradeId } from '../engine/data';
import { CustomerTag, eventWords, type Quote } from './eventPrice';
import { TrapBox } from './focusTrap';
import { fx } from './fx';
import { GUEST_EVENT } from './deckArt';

const BASE = `${import.meta.env.BASE_URL ?? './'}art-ticket/print/`;
const slug = (key: string) => key.toLowerCase().replace(/ /g, '-');
const two = (n: number) => String(n).padStart(2, '0');

/** The printed cards' size in px (63 x 88 mm at 600 px wide). */
export const PRINT_SIZE = [600, 838] as const;

/** A customer's or a guest's printed card, or null for anyone without one (a standing order, a walk-in). */
export function printedCustomerArt(name: string, guest?: boolean): string | null {
  if (guest || name in GUEST_EVENT) return name in GUEST_EVENT ? `${BASE}guests/${slug(name)}.webp` : null;
  // the card's number in the deck (cards.tsx customerNumber): 1 to 48, as printed on the card
  const i = DICE_CUSTOMER_CARDS.findIndex((c) => c.name === name);
  return i >= 0 ? `${BASE}customers/${two(i + 1)}.webp` : null;
}

/** The events of the print, by the game's event id ('calm' is the Calm Day card). */
export const PRINTED_EVENTS: readonly string[] = [
  'calm', 'festival', 'superfood', 'mangoCraze', 'hotel', 'heatwave', 'blight', 'glut', 'goodHarvest', 'badHarvest', 'priceHike',
  'priceControls', 'inspector', 'strike', 'touristBus', 'monsoon', 'durian', 'kenduri', 'mangoWindfall', 'pasarMalam', 'bakeOff',
  'juiceStall', 'grapeSale', 'grapeShortage', 'grapeSupermarket', 'melonClearance', 'picnicCancelled', 'poorMelonHarvest',
  'melonFreight', 'pieStall', 'appleSale', 'appleImports', 'appleFreight', 'hotelDessert', 'mangoSale', 'mangoSlump',
  'mangoExport', 'quietMarket', 'wholesaleSale', 'resortPlatter', 'restaurantOrder',
];
const EVENT_SET = new Set(PRINTED_EVENTS);
/** An event's printed card (the redesign), or null for an event the print does not have. */
export const printedEventArt = (id: string): string | null => (EVENT_SET.has(id) ? `${BASE}events/${id}.webp` : null);

const FAVOUR_FILES: Partial<Record<FavourId, string>> = {
  gossip: 'gossip', freeFruit: 'free-fruit', priority: 'priority', scout: 'scout', fridge: 'fridge', taste: 'taste', ripe: 'ripe',
};
/** A favour's printed card: the Dice Market's (Favoured Trade is not in that deck). PLAN-184: the six of the colour
 *  deck, each with its colour and bonus line printed. */
export const printedFavourArt = (id: FavourId): string | null => (FAVOUR_FILES[id] ? `${BASE}favours/${FAVOUR_FILES[id]}.webp` : null);

const UPGRADE_FILES: Partial<Record<UpgradeId, string>> = {
  coldroom: 'coldroom', premium: 'premium', barrow: 'barrow', juicebar: 'juicebar', ripening: 'ripening', specialty: 'specialty',
};
/** PLAN-184: an upgrade's printed card (the Dice Market's six, in colours; the Order Book has none). */
export const printedUpgradeArt = (id: UpgradeId): string | null => (UPGRADE_FILES[id] ? `${BASE}upgrades/${UPGRADE_FILES[id]}.webp` : null);

/** PLAN-184: a standing order's printed card, by the order's name ("Cider Press"). */
export const printedOrderArt = (name: string): string => `${BASE}orders/${slug(name)}.webp`;

const SHOP_FILES = ['rosa', 'benny', 'chen', 'saleh', 'raj', 'kiran', 'pakdin', 'farah'] as const;
/** A shopkeeper's printed card, by avatar (RIVALS order). */
export function printedShopArt(avatar: string): string | null {
  const i = RIVALS.findIndex((r) => r.avatar === avatar);
  return i >= 0 && SHOP_FILES[i] ? `${BASE}shopkeepers/${SHOP_FILES[i]}.webp` : null;
}

/** A printed card face in place of a drawn card: the same card box (cards.css .cd, 63 x 88), the picture of the card,
 *  and the card's words for a screen reader (the picture itself is decorative to it). */
export function PrintedFace({ src, cls, title, text, eager, children }: {
  src: string; cls: string; title: string; text: string; eager?: boolean; children?: ComponentChildren;
}) {
  return (
    <article class={`cd cd-print ${cls}`} aria-label={title}>
      <img src={src} alt="" width={PRINT_SIZE[0]} height={PRINT_SIZE[1]} decoding="async" loading={eager ? 'eager' : 'lazy'} draggable={false} />
      <span class="cd-print-said">{text}</span>
      {children}
    </article>
  );
}

// ---------- a customer's printed card, opened over the table ----------

/** One fruit the customer wants today, at today's price for one die (the event counted; a guest's price is fixed). */
export interface TodayLine extends Quote { fruit: FruitId; qty: number }
/** What is open: whose card, and today's order. */
export interface PrintedOpen { name: string; guest: boolean; lines: TodayLine[] }

let current: PrintedOpen | null = null;
const listeners = new Set<(v: PrintedOpen | null) => void>();
/** Opens a customer's printed card over the table (PrintedCardHost draws it). */
export function showPrinted(v: PrintedOpen | null): void {
  current = v;
  for (const f of listeners) f(v);
}

const orderFruit = (l: TodayLine) => `${l.qty} ${(l.qty === 1 ? FRUIT[l.fruit].name : FRUIT[l.fruit].plural).toLowerCase()}`;

/** "Today: 2 grapes at $6 each · 1 apple at $8": today's order in words, under the printed card (its printed prices can
 *  differ: an event changes what customers pay). */
export function todayWords(lines: TodayLine[], guest: boolean): string {
  const parts = lines.filter((l) => l.qty > 0).map((l) => `${orderFruit(l)} at $${l.price}${l.qty > 1 ? ' each' : ''}${eventWords(l)}`);
  // PLAN-185 (UX review P0, the Hotel Chef): a guest pays your own price up to its set maximum, like any customer
  return parts.length ? `${guest ? 'Pays up to (no event changes it)' : 'Today, up to'}: ${parts.join(' · ')}` : '';
}

/** Keep the original printed art visible, with the current price directly below it. */
export function TodayPrices({ lines, guest }: Pick<PrintedOpen, 'lines' | 'guest'>) {
  const said = todayWords(lines, guest);
  if (!lines.some(l => l.beforeEvent !== undefined)) return <>{said}</>;
  return <span class="event-prices" role="img" aria-label={said}>
    <span>Today’s maximum per fruit</span>
    {lines.filter(l => l.qty > 0).map(l =>
      <span class="event-price-line" key={l.fruit}>
        <span>{orderFruit(l)}</span><CustomerTag quote={l} showPrevious />
      </span>)}
  </span>;
}

/** The printed card and today's order under it. */
export function PrintedCustomer({ name, guest, lines }: PrintedOpen) {
  const src = printedCustomerArt(name, guest);
  const title = lookOf(name).title;
  const said = todayWords(lines, guest);
  return (
    <div class="cd-pop-in cd-pop-print">
      {src
        ? <img class="cd-print-card" src={src} alt={`${title}'s printed card`} width={PRINT_SIZE[0]} height={PRINT_SIZE[1]} decoding="async" />
        : <b class="cd-print-none">{title}</b>}
      {said && <p class="cd-print-today"><TodayPrices lines={lines} guest={guest} /></p>}
      <small class="cd-pop-hint">Tap to close</small>
    </div>
  );
}

/** The one place a printed customer card opens (drawn once by the game's pop-ups, Popovers.tsx). A tap anywhere,
 *  Escape, Enter or Space closes it. */
export function PrintedCardHost() {
  const [open, setOpen] = useState<PrintedOpen | null>(current);
  useEffect(() => {
    listeners.add(setOpen);
    return () => { listeners.delete(setOpen); if (current) showPrinted(null); };
  }, []);
  if (!open) return null;
  const close = () => showPrinted(null);
  return (
    <TrapBox class="cd-pop" role="dialog" aria-modal="true" aria-label={`${lookOf(open.name).title}: printed card`} onEscape={close}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); } }}
      onClick={(e) => { e.stopPropagation(); fx.tap(); close(); }}>
      <PrintedCustomer {...open} />
    </TrapBox>
  );
}
