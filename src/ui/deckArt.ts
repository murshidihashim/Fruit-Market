// The card pictures, one file each in public/art-ticket, which the browser loads as an image when a picture is first
// shown (nothing is bundled into the code or put into the page). PLAN-180: the customers, guests, events, shopkeepers
// and the Dice Market's five favours are the owner's Illustrated Edition paintings (webp, taken from the print
// Fruit_Market_A4.pdf, Dice Market 1.59.0); the small square shopkeeper faces (avatars/) are cut from those
// shopkeeper paintings. PLAN-184: the standing-order clients, the six Dice Market upgrades, Taste Test and Ripe and
// Ready are paintings too (from the 1.62 print). The Order Book, Favoured Trade and the deck backs keep the flat SVG
// drawings of PLAN-083 (sources in docs/studio/art-drafts/cards-18). Keys are the hidden code keys (data.ts); the names players see come from the game data,
// never from the art.
import { ALL_EVENT_CARDS, DICE_CUSTOMER_CARDS, ORDER_CARDS, RIVALS, type FavourId, type UpgradeId } from '../engine/data';

const BASE = `${import.meta.env.BASE_URL ?? './'}art-ticket/`;

/** Shopkeeper art files, in RIVALS order (Rosa, Uncle Benny, Ah Chen, Saleh, Raj, Kiki, Pak Din, Farah). */
const SHOP_FILES = ['rosa', 'benny', 'chen', 'saleh', 'raj', 'kiran', 'pakdin', 'farah'] as const;

/** The event each guest comes with (PLAN-180: a guest now has its own painting; this says which event brings it). */
export const GUEST_EVENT: Record<string, string> = {
  Influencer: 'mangoCraze', 'Gym Club': 'superfood', 'Hotel Chef': 'hotel', 'Wedding Caterer': 'kenduri', Bakery: 'bakeOff',
  // PLAN-173: the Dice Market's five further guests, each in its own event's picture.
  'Juice Stall': 'juiceStall', 'Pie Stall': 'pieStall', 'Pastry Chef': 'hotelDessert', 'Resort Chef': 'resortPlatter', Restaurant: 'restaurantOrder',
};

/**
 * Characters or events with no picture yet (by key: event id, avatar or guest name). Their cards show "Art coming" or a
 * plain silhouette, never someone else's picture. Empty: every card of the rules 18 set is drawn; kept for new cards.
 */
export const ART_COMING: ReadonlySet<string> = new Set<string>([]);
const slug = (key: string) => key.toLowerCase().replace(/ /g, '-');
/** All 48 customers have their own picture: the 36 of the standard deck and the Dice Market's 12 (cards 37 to 48,
 *  drawn by docs/studio/art-drafts/cards-18/dice_customers.py; until then they borrowed one of the 36). */
const CUSTOMER_KEYS = new Set(DICE_CUSTOMER_CARDS.map((c) => c.name));
// Standing orders (rules 14) stand in the row like customers, so they have a card picture too: their client's place.
const ORDER_KEYS = new Set(ORDER_CARDS.map((c) => c.name));
// Every event of either deck: the first 20 and the Dice Market's 20 (PLAN-173, drawn by dice_events.py).
const EVENT_IDS = new Set<string>(ALL_EVENT_CARDS.map((e) => e.id).filter((id) => !ART_COMING.has(id)));

/** A customer's card picture, or a standing-order client's; null for anyone without one (guests, the walk-in). */
export function customerArt(key: string): string | null {
  return CUSTOMER_KEYS.has(key) ? `${BASE}customers/${slug(key)}.webp` : ORDER_KEYS.has(key) ? `${BASE}orders/${slug(key)}.webp` : null;
}

/** A shopkeeper's art file key ('rosa', 'benny', ...) by avatar, or null for anyone else. */
export function shopFile(avatar: string): string | null {
  const i = RIVALS.findIndex((r) => r.avatar === avatar);
  return i >= 0 ? SHOP_FILES[i] ?? null : null;
}

/** A shopkeeper at their stall (the shopkeeper card's picture). */
export function shopScene(avatar: string): string | null {
  const f = shopFile(avatar);
  return f ? `${BASE}scenes/${f}.webp` : null;
}

/** A shopkeeper's small square face (best for small sizes). */
export function shopBadge(avatar: string): string | null {
  const f = shopFile(avatar);
  return f ? `${BASE}avatars/${f}.webp` : null;
}

/** The picture on the morning's "Calm Day" card (a day with no event; not a card in the deck). */
export const CALM_ART = `${BASE}events/calm.webp`;

/** An event card's picture. */
export function eventArt(id: string): string | null {
  return EVENT_IDS.has(id) ? `${BASE}events/${id}.webp` : null;
}

/** A guest's own picture (PLAN-180; it used to borrow its event's scene). */
export function guestArt(name: string): string | null {
  return name in GUEST_EVENT ? `${BASE}guests/${slug(name)}.webp` : null;
}

const FAVOUR_FILES: Record<FavourId, string> = {
  gossip: 'gossip', freeFruit: 'free-fruit', priority: 'priority', scout: 'scout', favouredTrade: 'favoured-trade', fridge: 'fridge',
  handcart: 'handcart', freshen: 'fridge', peek: 'gossip', juice: 'juice-bar',
  taste: 'taste-test', ripe: 'ripe-and-ready',
};
/** The favour cards drawn rather than painted: Favoured Trade (PLAN-184 painted Taste Test and Ripe and Ready). */
const DRAWN_FAVOURS: FavourId[] = ['favouredTrade'];
/** A favour card's picture: a painting for the Dice Market's five (PLAN-180); the others a drawing. */
export function favourArt(id: FavourId): string {
  if (id === 'handcart' || id === 'juice') return upgradeArt(id === 'handcart' ? 'barrow' : 'juicebar');
  return `${BASE}favours/${FAVOUR_FILES[id]}.${DRAWN_FAVOURS.includes(id) ? 'svg' : 'webp'}`;
}

const UPGRADE_FILES: Record<UpgradeId, string> = {
  juicebar: 'juice-bar', barrow: 'handcart', premium: 'premium-display', ripening: 'ripening-room', orderbook: 'order-book',
  coldroom: 'cold-room', specialty: 'specialty-stand',
};
/** An upgrade card's picture. */
export function upgradeArt(id: UpgradeId): string {
  // PLAN-184: painted, but for the standard game's Order Book
  return `${BASE}upgrades/${UPGRADE_FILES[id]}.${id === 'orderbook' ? 'svg' : 'webp'}`;
}

/** The six decks with a pattern back (DEC-096). The customer deck has its own back, which shows the fruit wanted. */
export type DeckId = 'lorry' | 'event' | 'favour' | 'upgrade' | 'shopkeeper' | 'order';
const TILE_FILES: Record<DeckId, string> = {
  lorry: 'lorry', event: 'event', favour: 'favour', upgrade: 'upgrade', shopkeeper: 'shopkeeper', order: 'standing-order',
};
/** A deck's back tile: its mark, repeated across the back in a darker tone of the deck's colour. */
export function tileArt(deck: DeckId): string {
  return `${BASE}tiles/${TILE_FILES[deck]}.svg`;
}

// ---------- focus points ----------
// Where the subject is in each picture, as percentages of its width and height. A frame narrower or flatter than the
// picture is cropped round this point (CSS object-position), so the face or the subject stays in view. Checked in
// every frame a picture is used in (PLAN-083): the full cards, the phone cards, the row's tickets at every width, the
// rush card and the small portraits.

export type Focus = readonly [x: number, y: number];
/** PLAN-180: where each painting's subject is (the face, a little above the eyes), read off a 10% grid. The paintings
 *  are about twice as wide as tall; a narrower frame is cut round this point. */
const CUSTOMER_FOCUS: Record<string, Focus> = {
  ahmad: [40, 32], aiman: [42, 30], aisyah: [45, 30], anna: [52, 30], bala: [42, 35], ben: [50, 45], chong: [33, 28],
  daniel: [47, 35], dayang: [43, 40], devi: [52, 40], esther: [42, 30], faizal: [55, 35], farid: [43, 35],
  fatimah: [47, 35], gopal: [53, 32], grace: [50, 35], hadi: [42, 35], hafiz: [52, 35], hana: [55, 35],
  'hock-seng': [48, 28], 'hui-min': [43, 30], ismail: [42, 30], 'jia-wen': [48, 35], john: [42, 40], joyce: [48, 30],
  kamal: [48, 30], kenji: [45, 28], kumar: [43, 35], lakshmi: [43, 32], leela: [43, 32], lina: [48, 35],
  marcus: [55, 35], 'mei-ling': [45, 35], mira: [47, 32], nurul: [47, 32], osman: [44, 32], priya: [37, 38],
  'rara-jenab': [40, 30], ravi: [53, 35], rizal: [55, 35], robert: [50, 35], sarah: [33, 38], siti: [53, 32],
  tan: [52, 35], vijay: [48, 40], 'wei-jie': [48, 38], yuki: [37, 35], zul: [48, 45],
};
/** Each shopkeeper's face in their painting (by art file; some paintings show a second person). */
const SHOP_FOCUS: Record<string, Focus> = {
  rosa: [42, 38], benny: [47, 35], chen: [33, 35], saleh: [50, 32], raj: [30, 38], kiran: [29, 40], pakdin: [35, 40], farah: [27, 40],
};
const ORDER_FOCUS: Record<string, Focus> = {
  'airline-caterer': [44, 60], 'beach-resort': [50, 62], 'cider-press': [52, 52], 'company-picnic': [58, 52],
  'pie-factory': [46, 58], 'royal-banquet': [50, 60], 'school-canteen': [50, 52], 'smoothie-stand': [58, 55],
};
const EVENT_FOCUS: Record<string, Focus> = {
  calm: [55, 45], festival: [55, 40], superfood: [50, 40], mangoCraze: [35, 40], hotel: [50, 45], heatwave: [50, 45],
  blight: [40, 45], glut: [55, 40], goodHarvest: [35, 45], badHarvest: [55, 40], priceHike: [25, 45], priceControls: [40, 40],
  inspector: [50, 40], strike: [50, 45], touristBus: [65, 45], monsoon: [30, 45], durian: [50, 40], kenduri: [45, 40],
  mangoWindfall: [80, 35], pasarMalam: [45, 40], bakeOff: [35, 40],
  juiceStall: [45, 40], grapeSale: [55, 45], grapeShortage: [50, 50], grapeSupermarket: [30, 45],
  melonClearance: [40, 45], picnicCancelled: [30, 45], poorMelonHarvest: [20, 40], melonFreight: [45, 45],
  pieStall: [35, 40], appleSale: [50, 45], appleImports: [45, 40], appleFreight: [50, 40],
  hotelDessert: [45, 45], mangoSale: [30, 40], mangoSlump: [25, 40], mangoExport: [65, 40],
  quietMarket: [30, 40], wholesaleSale: [50, 45], resortPlatter: [35, 40], restaurantOrder: [40, 35],
};
/** Each guest's face in its own painting. */
const GUEST_FOCUS: Record<string, Focus> = {
  Influencer: [35, 35], 'Gym Club': [55, 35], 'Hotel Chef': [55, 35], 'Wedding Caterer': [50, 40], Bakery: [35, 35],
  'Juice Stall': [40, 35], 'Pie Stall': [45, 35], 'Pastry Chef': [45, 35], 'Resort Chef': [45, 35], Restaurant: [50, 35],
};
const FAVOUR_FOCUS: Record<FavourId, Focus> = {
  gossip: [45, 40], freeFruit: [50, 45], priority: [35, 45], scout: [30, 40], favouredTrade: [26, 50], fridge: [30, 40],
  handcart: [48, 45], freshen: [30, 40], peek: [45, 40], juice: [50, 72],
  taste: [50, 50], ripe: [50, 50],
};
const UPGRADE_FOCUS: Record<UpgradeId, Focus> = {
  juicebar: [50, 72], barrow: [48, 45], premium: [50, 42], ripening: [50, 55], orderbook: [55, 50],
  coldroom: [50, 50], specialty: [50, 45],
};

/** A customer's or standing-order client's focus point. */
export function customerFocus(key: string): Focus {
  return ORDER_KEYS.has(key) ? ORDER_FOCUS[slug(key)] ?? [50, 50] : CUSTOMER_FOCUS[slug(key)] ?? [50, 40];
}
export const shopFocus = (avatar: string): Focus => SHOP_FOCUS[shopFile(avatar) ?? ''] ?? [50, 40];
export const eventFocus = (id: string): Focus => EVENT_FOCUS[id] ?? [50, 50];
export const guestFocus = (name: string): Focus => GUEST_FOCUS[name] ?? [50, 50];
export const favourFocus = (id: FavourId): Focus => FAVOUR_FOCUS[id];
export const upgradeFocus = (id: UpgradeId): Focus => UPGRADE_FOCUS[id];
/** A focus point as a CSS object-position value. */
export const focusCss = (f: Focus): string => `${f[0]}% ${f[1]}%`;
