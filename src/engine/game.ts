// Core rules (rules version 19). Every action takes a state and returns a new state
// (the input is never changed), so the UI can keep history and the whole game can be saved as JSON.
//
// A day: morning (event, top-up for a stall out of cash, lorry, tomorrow's strip; on a Market Day every stall bids
// for the standing order) ->
// buying (poorest first) -> customers arrive ->
// open stalls (each shop puts fruit out for sale; quantities become public together) -> pricing
// (one secret price per fruit, revealed together at the bell) -> ties (rules 18: a stall with a tied price may play
// Favoured Trade, in the open) -> sales (queue order, cheapest stall
// first, leftover demand spills to the next stall) -> evening (specialities after Market Days,
// evening favours; rules 19: every stall decides at the same time) -> night (fruit ages).

import { R7_FAVOURS } from './data';
import {
  BARROW_BUY, BARROW_SHELF, BASE_BUY, BASE_SHELF, CHARMER_DAILY_FAVOURS, CHARMER_START_FAVOURS, ALL_EVENT_CARDS, CUSTOMER_CARDS, EVENT_CARDS, FARMER_CARDS,
  FAVOUR_HAND_LIMIT, FAVOURS, FRUIT, FRUITS, GENEROUS_BONUS, JUICE_CAP, JUICE_TIP, JUICE_VALUE,
  LOCAL_FAVOURITE_TIP, MARKET_DAY_EVERY, MAX_STALLS, MIN_STALLS, NEST_EGG_BONUS, PULSE_MAX, PULSE_MIN, START_CASH, STREET_PRICE,
  CHARACTER_TRAIT, TRAIT_OFFER, TRAITS, UPGRADES, BIG_TABLE, MAX_UPGRADES, ORDER_CARDS, ORDER_LEAD, ROW_CAP,
  COLD_ORDER, FAVOUR_COLOUR, STANDARD_UPGRADES, UPGRADE_COLOUR, type Colour,
  GUEST_JOINS_FULL_ROW, NO_MANGO_DAYS, ORDER_BOOK_BONUS, SHARED_TIP, TOP_UP, DICE_CUSTOMER_CARDS,
  acceptsStage, deliveryPos, favourDeckFor, freshPos, lookOf, orderQty, prefOf, PREF_INFO, sharpEarsTip, stageAt, stakeFor, trackLength,
  type CustomerCard, type EventCard, type FarmerCard, type FavourId, type FruitId, type Pref, type Stage, type Stalls, type TraitId, type UpgradeId, type Want,
} from './data';
import { Rng } from './rng';

export type Level = 'easy' | 'normal' | 'hard';
export type Stock = Record<FruitId, number[]>;

export interface PlayerConfig {
  name: string; kind: 'human' | 'ai'; level?: Level; avatar: string; quip?: string;
  /** What this player's shopkeeper and stall wear (slot to look id). Only for show; the rules never read it. */
  look?: Record<string, string>;
  /** Dice Market 2.0, balance simulations only: the trading style a computer seat plays (see DICE_PROFILES in ai.ts).
   *  The app never sets it; the rules never read it. */
  diceProfile?: DiceProfile;
}

/** The trading styles a Dice Market simulation can give a computer seat (ai.ts says what each does). */
export type DiceProfile = 'aggressive' | 'premium' | 'discount' | 'mango' | 'diversifier' | 'planner' | 'adaptive' | 'dollar' | 'pauper' | 'tiebreak';

export interface GameConfig {
  /** New seven-day tables only. Existing matches without this flag finish on their original rules. */
  r7?: boolean;
  players: PlayerConfig[];
  days: number;
  unripe: boolean;
  upgrades: boolean;
  events: boolean;
  seed: number;
  /** Market Days on days 3, 6, 9 and 12 (a standing order each). On unless set to false. Rules 20: the switch no longer
   *  brings a Closing Day; the last day is an ordinary day whatever it says. */
  marketDays?: boolean;
  /** Core market (prototype A): no traits and no favour cards (switch upgrades off as well). */
  core?: boolean;
  /** Beginner option: one street price per fruit instead of each customer's own top price. */
  street?: boolean;
  /** Advanced option: market pulse markers move prices after shortages and gluts. */
  pulse?: boolean;
  /** Date key (YYYY-MM-DD) when this is a daily challenge. */
  daily?: string;
  /** PLAN-114: this daily challenge is the day's Market Sprint (3 days; `daily` holds its date). Read only by the app
   *  and the server's leaderboard, never by the rules. */
  sprint?: boolean;
  /** Dice Market 2.0 (it replaced the PLAN-137 trial): fruit is a die whose number is the days it has left (the shelf
   *  position plus one). Stalls place dice against customers in the open, one a turn, then each sets its secret prices
   *  (PLAN-145: one unit price per fruit kind it placed; before, one asking price per customer); a customer buys from
   *  one stall, and the stall with the most customer stars (VP) wins. Offline only. Absent or false, the game plays as
   *  it always has. */
  dice?: boolean;
  /** Dice Market 2.0: numbers to use instead of DICE_RULES for this game (a balance simulation's lever). Only the
   *  parts given are replaced; read through `diceRules`. Ignored outside a Dice Market. */
  diceRules?: DiceOverrides;
  /** Market League stage, when this game is part of the league. */
  league?: number;
  /** PLAN-115: a league stage's fixed set-up. Read only in a Market League game (see `stageSetup`); ignored otherwise. */
  stage?: StageSetup;
}

/**
 * PLAN-115: what a Market League stage fixes beyond the seed. It only chooses among cards the game already has, and
 * each part applies when it is given: a set-up without it plays as before.
 */
export interface StageSetup {
  /** The event card (EVENT_CARDS id) of each day from day 2; with this list, a day not in it has no event. */
  events?: Record<number, string>;
  /** The standing order (ORDER_CARDS name) announced on a Market Day; with this list, other Market Days have none. */
  orders?: Record<number, string>;
  /** Customers (CUSTOMER_CARDS names) who come on a day: the first is the expected customer, then the walk-ins. */
  crowd?: Record<number, string[]>;
  /** PLAN-118: the lorry (FARMER_CARDS name) of a day; a day not in it draws from the deck as usual. */
  lorry?: Record<number, string>;
  /** Computer seats that price every fruit $1 under the best top price they can see in today's row. */
  undercut?: number[];
  // PLAN-118: the stage options below. Each is set-up only, read through `stageSetup`, so every other mode ignores it.
  /** Each seat's cash when the stage opens (by seat; a seat left out starts as usual). */
  cash?: (number | undefined)[];
  /** Each seat's shelf when the stage opens: for a fruit, pieces at each shelf position, oldest first (the shape of a
   *  shelf: see `emptyStock`). A seat or fruit left out starts empty. */
  shelf?: (Partial<Record<FruitId, number[]>> | undefined)[];
  /**
   * Where the stage opens. `day`: the days before it are played out first by real game actions, every seat played by
   * the computer (see ai.ts `openStage`); the cash and shelf above are then set at that day's dawn and the stage's
   * record starts there. `at`: the step the person first sees: the morning (default), the standing-order bid, or
   * buying, with every stall ahead of the person in the line-up already done.
   */
  open?: { day?: number; at?: 'morning' | 'order' | 'buy' };
  /** The seat holding the first-player token (day 1's buying order starts there; otherwise drawn by the seed). */
  first?: number;
  /** Rule parts switched off for the stage: favour cards, perks, standing orders, upgrades. */
  off?: StagePart[];
  /** Rival habit: a computer seat that first buys `n` pieces of `fruit` each day it can (freshest ripe first). The
   *  habits act from the day the stage opens. */
  overbuy?: { seat: number; fruit: FruitId; n: number }[];
  /** Rival habit: computer seats that bid for every standing order at `price` a piece when they can pay the stake. */
  bidLow?: { seat: number; price: number }[];
}

/** PLAN-118: rule parts a stage may switch off. */
export type StagePart = 'favours' | 'perks' | 'orders' | 'upgrades';

/** The stage set-up in force: only in a Market League game (never in a Daily market). */
export const stageSetup = (c: GameConfig): StageSetup | undefined => (c.league !== undefined && !c.daily ? c.stage : undefined);
/** PLAN-118: is a rule part on? Always outside a Market League stage that switches it off. */
export const partOn = (c: GameConfig, part: StagePart): boolean => !stageSetup(c)?.off?.includes(part);
/** PLAN-118: the day a stage opens on (1 outside a stage that opens later). */
export const openDay = (c: GameConfig): number => Math.max(1, stageSetup(c)?.open?.day ?? 1);

export interface Stats {
  sold: number; spoiled: number; earned: number; spent: number; bestSale: number; favours: number;
  /** Favour cards this shop has played (for achievements; never read by the rules). */
  played?: FavourId[];
  /**
   * Pieces this shop's Juice Bar turned into juice overnight (for the morning card, the results and achievements;
   * never read by the rules). Optional so that older saves still load: they simply start counting from 0.
   */
  juiced?: number;
}

export interface Player extends PlayerConfig {
  cash: number;
  stock: Stock;
  favours: FavourId[];
  upgrades: UpgradeId[];
  boughtToday: number;
  /** What this shop paid for fruit today (for the day's ledger). */
  spentToday: number;
  favouredTrade: boolean;
  /** Shade Cloth: the fruit this shop keeps from ageing tonight (null: none). Chosen in the evening; reset each morning. */
  shade?: FruitId | null;
  /** PLAN-179, a Dice Market Charmer played by a person: the favour cards drawn and not yet chosen between, one list
   *  for each card earned (`charmerPick` cards in each). The stall keeps one of the first list with `keepFavour` in
   *  the evening; the rest go under the deck. Lights out keeps the suggested card of every list still open. Secret,
   *  like a hand (`hideDiceSecrets`). */
  favourOffer?: FavourId[][];
  /** PLAN-182, Specialty Stand: the fruit named when it was built (public). */
  specialty?: FruitId;
  /** PLAN-182: the day this stall played Taste Test (its sales that day pay the card's dollar). */
  tasteDay?: number;
  /** PLAN-182: the night (by its day) none of this stall's dice drop (Fridge's bonus line). */
  fridgeNight?: number;
  /** PLAN-182: dice this stall may buy today on top of its allowance (Priority's bonus line; set at nightfall). */
  extraBuy?: number;
  /** PLAN-182: the morning (by its day) this stall sees the walk-ins drawn for the day after (Gossip's bonus line). */
  gossipAhead?: number;
  stats: Stats;
  /** Merchant trait, picked from `traitOffer` on the first morning. */
  trait?: TraitId | null;
  traitOffer?: TraitId[];
  /** Specialities this shop may build tonight (empty on nights without a draft). */
  upgradeOffer?: UpgradeId[];
  /**
   * Rules 18: the pieces this stall took from the market today, one count per shelf space (the shape of its shelf).
   * Seen by every stall while it buys (DEC-107: the screen shows it only during buying); it stays in the public view,
   * for what a computer stall remembers, until it is cleared the next morning. Its older stock stays secret.
   */
  boughtFruit?: Crate;
  /** Dice Market 2.0: the customer cards this stall completed, in the order won. They are its score: see `vpOf`. */
  cards?: WonCard[];
}

/** Dice Market 2.0: a customer card a stall completed and keeps: the card's name, its stars and the day it was won. */
export interface WonCard { name: string; vp: number; day: number; guest?: boolean; /** PLAN-149: a standing order delivered in full (not a customer card). */ order?: boolean }

export interface Customer {
  id: number;
  name: string;
  wants: Want[];
  original: Want[];
  /** A walk-in: drawn a day early and shown face down (only the fruits on the back) until they arrive. */
  walkIn?: boolean;
  /** Players who have seen this face-down card: Gossip (every walk-in in tomorrow's queue) or Scout (one of today's). The card does not record which. */
  seenBy?: number[];
  /** Street-price option: this customer pays $2 more than the street price. */
  generous?: boolean;
  /** Freshness this customer accepts (Premium: Fresh only; Everyday: Fresh or Okay; Bargain: anything). Hidden while face down. */
  pref?: Pref;
  /** Dice Market 2.0: the stars (VP) printed on this card, for the stall that fills the whole card. Hidden while face down. */
  vp?: number;
  /** Dice Market 2.0: an event's guest (not a card of the customer deck). */
  guest?: boolean;
  /** Rules 14: this card is a standing order collected today: who holds it, its bid, the card's ceiling, and
   *  (rules 18) the stake the holder put down when it won. */
  order?: { holder: number; price: number; stake: number; ceiling: number };
}

/** PLAN-149, a Dice Market's standing order on its due day: the order's card, standing as an extra slot at the end of
 *  the row (it is not one of `rowCustomers`: it takes no part in the Price step or in any contest). Null: none today. */
export function diceOrderCard(s: GameState): Customer | null {
  return diceOn(s.config) ? servingCustomers(s).find((c) => c.order) ?? null : null;
}

/** One secret price per fruit (the fruit a shop put out for sale). */
export interface Post { fruit: FruitId; price: number }
/** How many of each fruit a shop puts out for sale today (public once every shop has opened). */
export type Stall = Partial<Record<FruitId, number>>;
/**
 * Rules 12: the exact pieces a shop put in its crate, one count per track position (oldest first), in the same shape
 * as its shelf. Only these pieces can sell today. Public once every shop has opened, like the counts in `stalls`.
 */
export type Crate = Partial<Record<FruitId, number[]>>;

/** PLAN-137: is this a Dice Market game? */
export const r7On = (c: GameConfig): boolean => c.dice === true && c.r7 === true;
export const diceOn = (c: GameConfig): boolean => c.dice === true;
/** PLAN-137: the number a fruit die shows at a shelf position: the days it has left (1 is its last day). */
export const dieAt = (pos: number): number => pos + 1;
/** The 11 events a Dice Market drew from before PLAN-149 (and still does with `fullEvents` off). With `fullEvents` on
 *  (the rule) the mode draws from all 20: the nine others come as `diceEvent` makes them. */
export const DICE_EVENTS: EventCard['id'][] = ['festival', 'superfood', 'mangoCraze', 'hotel', 'heatwave', 'priceHike', 'touristBus', 'monsoon', 'kenduri', 'pasarMalam', 'bakeOff'];
/** The favour card every Dice Market leaves in the box: Favoured Trade wins tied prices of the standard game, which
 *  the mode does not have. (PLAN-149: Scout is back in the deck, see `diceFavourOut`.) */
export const DICE_NO_FAVOURS: FavourId[] = ['favouredTrade'];
/** The stand-in for a favour card a view does not show (PLAN-149, `hiddenFavours`): a rival's hand in a view is this
 *  card as many times as the rival holds cards. Only the number means anything; the online room sends the same. */
export const FAVOUR_BACK: FavourId = 'priority';
/** A Dice Market state made by these rules carries this number (`GameState.diceVersion`). A Dice Market game saved in
 *  progress with another number (or none) was played under older rules and cannot be continued: see `staleDiceGame`.
 *  14: PLAN-174 (upgrades on sale every evening from Day 1 to the day before the last, still one an evening and two
 *  a stall).
 *  13: PLAN-173 (a deck of 40 event cards, six for each fruit and sixteen for the whole market; eleven of the first
 *  20 revised; the night hawker pays $2).
 *  12: PLAN-172 (the owner's economic rebalance: the mode's own lorry loads, eleven customer orders, Bargain and
 *  Premium prices apart, standing orders' highest bids $9, $11, $11 and $14).
 *  11: PLAN-171 (Grape replaces Blueberry and lasts 4 days; Watermelon lasts 3 days and costs $2 Fresh, $1 Okay; the
 *  lorries' grape and watermelon numbers swapped).
 *  10: PLAN-169 (no stars: the most cash wins; a filled card or a delivered standing order gives a favour card, with no
 *  daily or hand limit).
 *  9: PLAN-153 (a standing order's highest bid is $3 above the dearest customer card for its fruit).
 *  8: PLAN-152 (a customer takes the cheapest dice first, then the freshest).
 *  7: PLAN-151 (customer cards and guests pay $2 more a die; one customer fewer a day from 3 stalls).
 *  6: PLAN-150 (one Offer turn each, in reverse buying order; a customer buys from every stall, freshest first).
 *  5: PLAN-149 (leftover cash turns into stars at the end, starting cash by Day 1 buying order, all 20 events, and the
 *  parts the later steps of that package add).
 *  4: PLAN-147 and PLAN-148 (walk-ins face down while stalls buy; nothing stays at the market overnight).
 *  3: PLAN-145 (hidden racks, one price per fruit). 2: Dice Market 2.0. None: the trial.
 *  15: PLAN-175 (Bad Harvest halves the dice the lorry card shows, after the mode's extra die).
 *  16: PLAN-179 (the shopkeepers' perks: the Haggler before freshness, the Charmer's choice of two, Shade Cloth for
 *  two dice).
 *  17: PLAN-182 (upgrades and favour cards in three colours: Cold Room and Specialty Stand, payoff and bonus lines,
 *  Taste Test and Ripe and Ready, Scout out of the deck).
 *  18: PLAN-183 (standing orders on Days 3 and 5; Day 3's order is delivered on Day 5 while Day 5's is bid for). */
export const DICE_VERSION = 18;
/** PLAN-149: the first version whose finished games count leftover cash as stars (`cashPerStar`). A game finished
 *  under an earlier version keeps the result it ended with. */
const DICE_CASH_STARS_FROM = 5;

/** Dice Market 2.0: every number of the mode, in one place. A game may replace any of them through
 *  `GameConfig.diceRules` (see `diceRules`); nothing in the mode reads a number from anywhere else, except what a perk,
 *  upgrade or event card itself prints for every mode (upgrade costs, the nightly juice, an event's price change). */
export interface DiceSettings {
  /** Cash each stall starts with ... */
  startCash: number;
  /** PLAN-149: ... or, when this list is not empty, by its place in the Day 1 buying order (the first entry is the
   *  first buyer's; a place past the end of the list gets the last entry). Empty: every stall starts with `startCash`. */
  seatCash: number[];
  /** PLAN-169: are there stars in the mode? False (the rule): no card or standing order prints stars, the most cash at
   *  the end wins (level on cash: the win is shared), and a tie that went to the stall with fewer stars goes to the
   *  stall with less cash. True: stars as before (cards, orders and `cashPerStar`). */
  stars: boolean;
  /** PLAN-169: are favour cards limited (true: one a day, two for a Charmer, and a hand of `FAVOUR_HAND_LIMIT`, one
   *  more for a Charmer, as before)? False (the rule): every filled card gives one, and a hand holds any number. */
  favourLimits: boolean;
  /** PLAN-169: favour cards a standing order delivered in full gives its holder (1, the rule; 0 before). */
  orderFavours: number;
  /** PLAN-149: when the game ends, every whole this-many dollars a stall has left counts as one more star; the
   *  dollars left over after that are the first tie-break. 0: cash is not counted as stars (it only breaks ties). */
  cashPerStar: number;
  /** PLAN-149: does the mode draw from all 20 event cards (true) or only from the 11 of `DICE_EVENTS`? */
  fullEvents: boolean;
  /** PLAN-173: does the mode draw from its deck of 40 event cards (the 20 of EVENT_CARDS as `DICE_EVENT_REVISIONS`
   *  makes them, and DICE_EVENT_CARDS), each with its own days (`EventCard.days`)? Off: the 20 as before. */
  events40: boolean;
  /** PLAN-174: are upgrades on sale every evening (Day 1 to the day before the last), not only after Market Days? Still
   *  one an evening and MAX_UPGRADES a stall. */
  dailyUpgrades: boolean;
  /** PLAN-175: does Bad Harvest (an event's `supplyMult`) halve the dice the lorry brings as its card shows them, after
   *  `supplyShift`, as the events that halve one fruit do? Off: it halves the card's own load before the extra die. */
  harvestOnCard: boolean;
  /** PLAN-149, Health Inspector in this mode: the fine for each Soft die on a rack at dawn. */
  inspectorFine: number;
  /** PLAN-149, Price Controls in this mode: every customer card pays this much less for each die that day (never
   *  below $1). The card's printed limits are standard-game prices and are not used. */
  priceControls: number;
  /** PLAN-149, Lorry Breakdown in this mode: no lorry comes, and the dice nobody bought yesterday are still at the
   *  Wholesale Market, one step older (true). False: as the card prints, which with nothing kept overnight
   *  (`marketCarry` off) is an empty market. */
  breakdownKeeps: boolean;
  /** PLAN-149: is Scout in the favour deck (10 cards with it, 8 without)? It looks at one of today's walk-ins while
   *  stalls buy, so it is only ever in the deck when those are face down then (`walkInsDown`). */
  scout: boolean;
  /** PLAN-149: a rival's favour cards are secret: a view made for one stall (`publicView`) holds how many cards each
   *  rival has, never which, and no favour card a rival won today. False: the hands stand in every view, as before
   *  (only the screens kept them back). */
  hiddenFavours: boolean;
  /** PLAN-149, Sharp Ears: how many of tomorrow's walk-ins the stall looks at each evening (the standard game: 1). */
  earPeeks: number;
  /** PLAN-149, Premium Display: does it pay `premiumAsk` for the first Fresh die a customer buys from the stall only
   *  (true), or for every Fresh die (false)? ... */
  premiumFirst: boolean;
  /** ... and what it costs to build in this mode. The rule is the first die at $5; the other choice the owner was
   *  given, every Fresh die at $7, is `DICE_PREMIUM_DEAR`. */
  premiumCost: number;
  /** PLAN-149: does the mode have Market Days (every third day but the last: Days 3 and 6 of 7), each with a standing
   *  order to bid for? A game's own switch (`GameConfig.marketDays`) can still turn them off. */
  marketDays: boolean;
  /** PLAN-183: the days a Dice Market turns a standing order over (Market Days). Each order is due two days later, or
   *  on the last day if that comes first. Days 3 and 5 of 7: Day 3's order is due on Day 5, the morning Day 5's is bid
   *  for, so two orders can stand at once (`GameState.delivering`). Before PLAN-183: Days 3 and 6. */
  orderDays: readonly number[];
  /** PLAN-183: the Market Days a mango order may be turned over on (the printed mango orders say "Day 3 only"). On
   *  another day a mango card goes under the deck and the next is turned. */
  mangoOrderDays: readonly number[];
  /** PLAN-149, standing orders in this mode, by the order's fruit: the highest bid for a die (PLAN-153: $3 above the
   *  dearest customer card for the fruit, so an order can pay more than a customer) ... */
  orderCeiling: Record<FruitId, number>;
  /** ... the stake the winner puts down ... */
  orderStake: Record<FruitId, number>;
  /** ... and the stars a full delivery brings. */
  orderVp: Record<FruitId, number>;
  /** ... and what Nest Egg adds to it. */
  nestEgg: number;
  /** Favour cards the Charmer starts with in this mode. */
  charmerStart: number;
  /** PLAN-179, the Charmer: the cards it draws for each favour card it earns, keeping one; the others go under the deck
   *  (1: one card and no choice, as before). The cards it starts with are dealt singly. */
  charmerPick: number;
  /** PLAN-179, the Haggler: does it win a tied price before the numbers on the dice are compared (true, the rule), or
   *  only when price and number are both level (false, as before)? */
  hagglerFirst: boolean;
  /** PLAN-179, Shade Cloth: at most this many ripe dice of the named fruit sit the night out, the oldest first; its
   *  other dice age and its green mangoes ripen as any night (0: every die of the fruit sits out, as before). */
  shadeCap: number;
  /** PLAN-182: are the mode's upgrades and favour cards in three colours (Fresh, Bulk, Specialist)? On (the rule): the
   *  Cold Room and the Specialty Stand are on sale; a Premium Display with a Cold Room pays on every Fresh die; a Juice
   *  Bar tips on every die a Bargain customer buys and juices `juiceCartCap` with a Handcart; each favour card has a
   *  bonus line for a stall that owns an upgrade of its colour (`favourBonus`); Taste Test and Ripe and Ready join the
   *  deck. Off: as release 1.59. */
  colours: boolean;
  /** PLAN-182, Cold Room: at most this many dice showing 3 sit the night out (COLD_ORDER: mango first). */
  coldCap: number;
  /** PLAN-182, Specialty Stand: added for each die of the named fruit a customer or guest buys. */
  specialtyTip: number;
  /** PLAN-182: what a Juice Bar costs to build in this mode ($6 as its card prints before) ... */
  juiceCost: number;
  /** ... and, with `colours`, how many dice it juices a night with a Handcart (JUICE_CAP without one). */
  juiceCartCap: number;
  /** At dawn from day 2, a stall with less cash than this is brought up to it. */
  topUp: number;
  /** The lorry's printed load is multiplied by this (rounded up). 1: the printed load. */
  supplyMult: number;
  /** ... and then this many dice of each fruit are added (or, below 0, taken off; never below none). A fruit the lorry
   *  did not bring stays away. */
  supplyShift: Record<FruitId, number>;
  /** Added to what a customer card pays for a die of each fruit, after `priceTable` (never a guest's fixed price; never
   *  below $1). PLAN-151: $2 for every fruit (the rule); 0 before it. */
  priceShift: Record<FruitId, number>;
  /** The mode's own customer prices: for a fruit, what a Dice Market card pays in place of the standard card's price
   *  (standard price to Dice Market price). The cards of a Dice Market game carry these prices (see `customerCards`). */
  priceTable: Partial<Record<FruitId, Record<number, number>>>;
  /** What a guest an event brings pays for a die of each fruit (fixed: no event changes it). */
  guestPay: Record<FruitId, number>;
  /** What a die costs at the Wholesale Market, by fruit and freshness (`unripe`: a green die), before today's event
   *  and Bargain Hunter. */
  cost: Record<FruitId, Record<Stage, number>>;
  /** No die ever costs less than this. */
  minCost: number;
  /** Dice a stall may buy in a day, and with a Handcart (Big Basket adds one to either). */
  buy: number;
  handcartBuy: number;
  /** Dice a rack holds, and with a Handcart. */
  rack: number;
  handcartRack: number;
  /** The regular plus the walk-ins never pass the number of stalls plus this, whatever the event (a guest joins the end
   *  all the same). */
  rowExtra: number;
  /** PLAN-151: walk-ins taken off every day's crowd (before an event's change), at tables of `fewerFrom` stalls or more.
   *  1 (the rule): one customer fewer than the number of stalls; 0 before it. */
  fewerCustomers: number;
  /** PLAN-151: the smallest table `fewerCustomers` applies to. 3 (the rule): a 2-stall table keeps 2 customers a day. */
  fewerFrom: number;
  /** The lowest asking price for a customer. */
  minAsk: number;
  /** Premium Display: the highest asking price rises by this for each Fresh die offered (never for a guest). */
  premiumAsk: number;
  /** Juice Bar: paid on top of the asking price for each Okay or Soft die sold. */
  juiceTip: number;
  /** Tip Jar: paid for each customer card the stall completes. */
  tipJar: number;
  /** Sharp Ears: the once-a-day tip on a sale to a walk-in, at 2 stalls and at 3 or more. */
  sharpEars: { two: number; more: number };
  /** Pasar Malam: what the hawker pays for a die. */
  hawker: number;
  /** The stars on a customer card, by how hard its order is to fill: `base` for every card; plus `big` for a big order
   *  (four fruits, or three of one kind); plus `mangoes` for two or more mangoes; plus `fresh` for a Premium (Fresh only)
   *  card; never more than `max`. */
  vp: { base: number; big: number; mangoes: number; fresh: number; max: number };
  /** The stars on a card by its name, ahead of the rule above: the event guests, and any card a simulation names. */
  cardVp: Record<string, number>;
  /** Is the mode's own set of 12 extra customer cards in the deck (48 cards) or not (36)? */
  extraCards: boolean;
  /** PLAN-145: a stall's dice are hidden from the other stalls until it places them on a customer (how many it holds
   *  stays public). False: every rack stands open, as before. Only what a view holds changes (see `publicView`). */
  hiddenRacks: boolean;
  /** PLAN-147: today's walk-ins stay face down while the stalls buy (the back shows which fruits, not how many, the
   *  prices or the stars) and turn face up when buying ends, as in the standard game. False: face up from the morning,
   *  as before. */
  walkInsDown: boolean;
  /** PLAN-148: do the dice nobody bought stay at the Wholesale Market overnight (a day older, at that age's price)?
   *  False (the rule): the lorry takes them away each night, so a morning's market holds that day's delivery only.
   *  True: they stay and age with the night, as before. Nothing else changes: not the loads, the prices or the cash. */
  marketCarry: boolean;
  /** PLAN-145: in the Price step a stall sets one secret unit price for each fruit kind it placed today (`submitPrices`
   *  with `FruitPrices`); an offer's total is the sum of the unit prices of its dice. False: one asking price per
   *  customer (`submitAsks`), as before. */
  fruitPricing: boolean;
  /** PLAN-145, with `fruitPricing`: a card pays at most its own price for a die. 'out' (the rule): dice of a fruit the
   *  stall priced above the card's price are not eligible for that customer. 'cap' (simulations only): every die is
   *  eligible and is paid the lower of the unit price and the card's price. */
  ceiling: 'out' | 'cap';
  /** PLAN-150: how the Offer step goes round. 'once' (the rule): each stall takes one turn and places every die it
   *  wants to offer in it (on as many cards as it likes), then says it is done. 'rounds': one die a turn, round and
   *  round until every stall has passed, as before. */
  offerTurns: 'once' | 'rounds';
  /** PLAN-150: the order of the Offer step. 'reverse' (the rule): the last stall in today's buying order places first
   *  and the first buyer last. 'buying': in today's buying order, as before. */
  offerOrder: 'reverse' | 'buying';
  /** PLAN-150: how a customer buys. 'pooled' (the rule): for each fruit on the card the customer takes the dice it
   *  wants from every stall's eligible dice on its card, the freshest first, then the cheapest (then the Haggler, then
   *  the earlier stall in today's buying order); each die sold pays its own stall that stall's price. The card and its
   *  stars go to the stall that sold the most dice to it, and only when the card was filled in full. 'one': the
   *  customer buys from one stall only (most dice, lowest total, ...), as before. */
  selling: 'pooled' | 'one';
  /** PLAN-150, with 'pooled': how "freshest" is compared. 'number' (the rule): the number the die shows. 'stage': only
   *  Fresh, Okay or Soft, so a cheaper day-old Fresh die can come before a dearer new one (simulations). */
  pooledFresh: 'number' | 'stage';
  /** PLAN-152, with 'pooled': what a customer compares first between dice of a fruit. 'price' (the rule): the cheapest
   *  first, then the freshest. 'fresh': the freshest first, then the cheapest (PLAN-150 and PLAN-151). */
  pooledOrder: 'price' | 'fresh';
  /** PLAN-172: the mode's own lorry loads, by lorry card name: what the card prints for 2 to 6 stalls (before
   *  `supplyShift`), in place of the standard game's numbers. A card not named keeps the standard numbers. */
  lorries: Record<string, FarmerCard['table']>;
  /** PLAN-172: the mode's own orders, by customer card name: what the card wants at Dice Market prices (before
   *  `typeShift`), and the customer's type where it differs from the standard game's. A card not named keeps the
   *  standard order, priced by `priceTable` and `priceShift`. */
  cards: Record<string, { wants: Want[]; pref?: Pref }>;
  /** PLAN-172: added to what a card pays for a die, by the customer's type and the fruit (never a guest's fixed price;
   *  never below $1). The rule: Bargain $1 less for every fruit; Premium $1 more for watermelon, apple and mango. */
  typeShift: Partial<Record<Pref, Partial<Record<FruitId, number>>>>;
}

/** PLAN-172: a lorry card's printed loads for 2 to 6 stalls, each written grape/watermelon/apple/mango. */
function diceLorry(...rows: [string, string, string, string, string]): FarmerCard['table'] {
  const row = (t: string): Record<FruitId, number> => {
    const [grape, watermelon, apple, mango] = t.split('/').map(Number);
    return { grape, watermelon, apple, mango };
  };
  return { 2: row(rows[0]), 3: row(rows[1]), 4: row(rows[2]), 5: row(rows[3]), 6: row(rows[4]) };
}

export const DICE_RULES: DiceSettings = {
  startCash: 10,
  seatCash: [10, 11, 12, 12, 13, 13],
  stars: false,
  favourLimits: false,
  orderFavours: 1,
  cashPerStar: 10,
  fullEvents: true,
  events40: true,
  dailyUpgrades: true,
  harvestOnCard: true,
  inspectorFine: 1,
  priceControls: 1,
  breakdownKeeps: true,
  // PLAN-182: Scout is retired; Taste Test and Ripe and Ready join the deck (`colours`).
  scout: false,
  hiddenFavours: true,
  earPeeks: 2,
  premiumFirst: true,
  premiumCost: 5,
  marketDays: true,
  orderDays: [3, 5],
  mangoOrderDays: [3],
  orderCeiling: { grape: 9, watermelon: 11, apple: 11, mango: 14 },
  orderStake: { grape: 2, watermelon: 3, apple: 3, mango: 4 },
  orderVp: { grape: 2, watermelon: 2, apple: 2, mango: 3 },
  nestEgg: 3,
  charmerStart: 1,
  charmerPick: 2,
  hagglerFirst: true,
  shadeCap: 2,
  colours: true,
  coldCap: 2,
  specialtyTip: 1,
  juiceCost: 5,
  juiceCartCap: 4,
  topUp: 4,
  supplyMult: 1,
  supplyShift: { grape: 1, watermelon: 1, apple: 1, mango: 0 },
  priceShift: { grape: 2, watermelon: 2, apple: 2, mango: 2 },
  priceTable: {
    grape: { 4: 3, 5: 3, 6: 4 },
    watermelon: { 5: 4, 6: 4, 7: 5, 8: 5 },
    apple: { 5: 4, 6: 4, 7: 5, 8: 5 },
    mango: { 10: 6, 11: 7, 12: 7, 13: 8 },
  },
  guestPay: { grape: 7, watermelon: 8, apple: 8, mango: 12 },
  cost: {
    grape: { fresh: 2, okay: 1, notso: 1, unripe: 2 },
    // PLAN-171: the watermelon is fragile (3 days), so it is cheap to buy. A milder setting to try: fresh 3, okay 1.
    watermelon: { fresh: 2, okay: 1, notso: 1, unripe: 2 },
    apple: { fresh: 3, okay: 2, notso: 1, unripe: 3 },
    mango: { fresh: 4, okay: 3, notso: 2, unripe: 4 },
  },
  minCost: 1,
  buy: 4,
  handcartBuy: 5,
  rack: 8,
  handcartRack: 10,
  rowExtra: 2,
  fewerCustomers: 1,
  fewerFrom: 3,
  minAsk: 1,
  premiumAsk: 1,
  juiceTip: 1,
  tipJar: 2,
  sharpEars: { two: 1, more: 2 },
  hawker: 2,
  vp: { base: 1, big: 1, mangoes: 1, fresh: 1, max: 3 },
  cardVp: { 'Gym Club': 1, 'Wedding Caterer': 1, Bakery: 1, 'Hotel Chef': 2, Influencer: 2 },
  extraCards: true,
  hiddenRacks: true,
  walkInsDown: true,
  marketCarry: false,
  fruitPricing: true,
  ceiling: 'out',
  offerTurns: 'once',
  offerOrder: 'reverse',
  selling: 'pooled',
  pooledFresh: 'number',
  pooledOrder: 'price',
  // PLAN-172 (the owner's rebalance): the loads that arrive at 4 stalls are the owner's table; other tables take off the
  // same cut (a quarter of it at 2 stalls, three quarters at 3; halves rounded up), never below 1 printed die of a fruit
  // the card brings, nor a mango load below a standing order's size where it was not.
  lorries: {
    'Watermelon Lorry': diceLorry('1/4/1/1', '2/6/1/1', '3/8/2/1', '3/10/3/2', '4/13/3/2'),
    'Grape Lorry': diceLorry('3/1/1/1', '4/1/2/1', '6/2/2/2', '8/2/3/2', '11/3/3/3'),
    'Apple Lorry': diceLorry('1/2/3/1', '2/1/3/1', '3/2/5/1', '3/3/7/2', '4/4/10/2'),
    'Highland Apples': diceLorry('1/1/4/0', '1/1/4/0', '1/1/7/0', '2/2/9/0', '2/2/12/0'),
    'Mango Lorry': diceLorry('2/2/1/4', '2/1/1/4', '3/2/1/7', '3/3/2/9', '5/4/2/12'),
    'Mango Growers': diceLorry('2/2/2/3', '3/2/1/3', '3/3/2/4', '4/3/3/6', '5/5/4/9'),
    'Mango Season': diceLorry('1/2/1/3', '2/1/2/4', '3/3/2/6', '3/4/3/8', '4/6/3/11'),
    'Grapes and Melons': diceLorry('4/3/1/1', '4/4/1/1', '5/7/1/1', '7/8/2/2', '10/10/2/2'),
    'Grapes and Mangoes': diceLorry('2/1/1/3', '2/1/1/3', '5/1/1/4', '5/1/2/6', '8/2/2/9'),
    'Melons and Apples': diceLorry('1/3/3/1', '2/4/3/1', '2/6/5/1', '3/8/6/2', '3/10/8/2'),
    'Apples and Mangoes': diceLorry('1/1/3/3', '2/1/2/3', '2/1/5/4', '3/1/5/6', '3/2/7/9'),
    'Mixed Basket': diceLorry('2/2/2/2', '2/2/1/1', '3/3/3/2', '4/4/3/5', '5/5/5/6'),
    'Even Load': diceLorry('2/3/2/2', '2/2/2/3', '3/4/2/4', '4/4/3/5', '6/7/4/6'),
    'Farmer\'s Choice': diceLorry('2/2/2/3', '2/2/2/3', '4/3/2/4', '4/4/3/5', '6/5/4/8'),
    'Kampung Lorry': diceLorry('3/3/0/3', '2/3/0/3', '4/4/0/4', '5/5/0/5', '7/8/0/7'),
    'Small Load': diceLorry('1/1/1/1', '2/1/2/1', '2/2/2/2', '3/2/3/2', '4/3/3/3'),
    'Short Load': diceLorry('1/2/1/1', '2/1/1/1', '2/2/1/1', '3/2/2/2', '3/4/2/2'),
    'Convoy': diceLorry('3/3/3/1', '3/4/3/3', '5/5/4/4', '6/7/6/5', '8/8/7/7'),
    'Overstock': diceLorry('3/3/3/1', '3/3/3/1', '5/4/5/2', '6/5/7/3', '9/7/9/3'),
    'Seconds Lorry': diceLorry('3/3/2/1', '2/2/2/1', '3/4/3/2', '5/4/4/3', '7/7/5/3'),
  },
  // PLAN-172: eleven customers order differently in the Dice Market (Dice Market prices, before typeShift).
  cards: {
    'Robert': { wants: [{ fruit: 'grape', qty: 2, max: 5 }, { fruit: 'mango', qty: 2, max: 9 }] }, // Bobby Books
    'Daniel': { wants: [{ fruit: 'mango', qty: 1, max: 9 }, { fruit: 'apple', qty: 2, max: 6 }] }, // Dr Bubbles
    'Nurul': { wants: [{ fruit: 'watermelon', qty: 2, max: 7 }, { fruit: 'grape', qty: 1, max: 5 }] }, // Miss Marigold
    'Ahmad': { wants: [{ fruit: 'mango', qty: 3, max: 9 }], pref: 'everyday' }, // Captain Ahmad
    'Sarah': { wants: [{ fruit: 'grape', qty: 1, max: 5 }, { fruit: 'mango', qty: 2, max: 8 }], pref: 'bargain' }, // Lola Lens
    'Anna': { wants: [{ fruit: 'mango', qty: 2, max: 9 }, { fruit: 'grape', qty: 1, max: 6 }] }, // Anna the Artist
    'Vijay': { wants: [{ fruit: 'grape', qty: 2, max: 5 }, { fruit: 'apple', qty: 2, max: 7 }] }, // Otto Oddjob
    'Hui Min': { wants: [{ fruit: 'watermelon', qty: 3, max: 6 }] }, // Mina Moss
    'Rizal': { wants: [{ fruit: 'watermelon', qty: 1, max: 7 }, { fruit: 'grape', qty: 3, max: 5 }] }, // DJ Rizal
    'Ben': { wants: [{ fruit: 'watermelon', qty: 2, max: 7 }, { fruit: 'apple', qty: 1, max: 6 }] }, // Benny Bell
    'Aiman': { wants: [{ fruit: 'apple', qty: 2, max: 6 }, { fruit: 'grape', qty: 1, max: 5 }] }, // Coach Aiman
  },
  typeShift: { bargain: { grape: -1, watermelon: -1, apple: -1, mango: -1 }, premium: { watermelon: 1, apple: 1, mango: 1 } },
};

/** PLAN-169: what a game sets in `GameConfig.diceRules` to play with stars and limited favour cards, as release 1.52.1
 *  does (cards and standing orders print stars, leftover cash counts $10 a star; a favour card a day, two for a
 *  Charmer, a hand of 3 or 4; a standing order gives none). For tests and simulations. */
export const DICE_BEFORE_169 = { stars: true, favourLimits: true, orderFavours: 0 } as const;

/** PLAN-169: the favour cards a filled card (or, with `order`, a standing order delivered in full) gives in a Dice
 *  Market without stars (0 with stars, in a core game, or with the favour cards switched off). */
export function diceFavourGain(c: GameConfig, order = false): number {
  if (!diceOn(c) || diceRules(c).stars || c.core || !partOn(c, 'favours')) return 0;
  return order ? diceRules(c).orderFavours : 1;
}

/** PLAN-169: does this game score with stars? Only a Dice Market played with `stars` (rules before PLAN-169). */
export function starsOn(c: GameConfig): boolean {
  return diceOn(c) && diceRules(c).stars;
}

/** PLAN-150: what a game sets in `GameConfig.diceRules` to play the Offer step and the rush as release 1.42.0 does
 *  (one die a turn in buying order; a customer buys from one stall). For tests and simulations. */
export const DICE_BEFORE_150 = { offerTurns: 'rounds', offerOrder: 'buying', selling: 'one' } as const;

/** PLAN-152: what a game sets in `GameConfig.diceRules` to let a customer take the freshest dice first, as PLAN-150 and
 *  PLAN-151 do (the cheapest only breaks a tie). For tests and simulations. */
export const DICE_BEFORE_152 = { pooledOrder: 'fresh' } as const;

/** PLAN-153: what a game sets in `GameConfig.diceRules` to play with the standing orders' highest bids before it
 *  ($5, $6, $6 and $10 a die: at or below what a customer card pays since PLAN-151). For tests and simulations. */
/** PLAN-172: what a game sets in `GameConfig.diceRules` to play with the lorries, customer orders, prices and standing
 *  order bids of release 1.54.0 (the standard game's lorry numbers; every card as the standard game orders it, at the
 *  table's prices; the highest bids $9, $10, $10 and $13). For tests and simulations. */
export const DICE_BEFORE_172 = {
  lorries: {}, cards: {}, typeShift: {}, orderCeiling: { grape: 9, watermelon: 10, apple: 10, mango: 13 },
} as const;

/** PLAN-173: what a game sets in `GameConfig.diceRules` to play with the 20 event cards of release 1.55.0 (and the night
 *  hawker's $3). For tests and simulations. */
/** PLAN-174: upgrades only on the evenings after Market Days (Day 3 and Day 6), as in release 1.56.0. For tests and
 *  simulations. */
export const DICE_BEFORE_174 = { dailyUpgrades: false } as const;

/** PLAN-175: Bad Harvest halves the card's own load before the mode's extra die, as in release 1.57.0. For tests and
 *  simulations. */
export const DICE_BEFORE_175 = { harvestOnCard: false } as const;

/** PLAN-179: the shopkeepers' perks of release 1.58: the Haggler only when price and number are level, the Charmer
 *  with 2 cards to start and no choice, Shade Cloth for every die of a fruit. For tests and simulations. */
export const DICE_BEFORE_179 = { hagglerFirst: false, charmerStart: 2, charmerPick: 1, shadeCap: 0 } as const;

/** PLAN-182: the upgrades and favour cards of release 1.59: four upgrades with no colours, payoff or bonus lines, a
 *  $6 Juice Bar, and the favour deck with Scout and without Taste Test and Ripe and Ready. For tests and simulations. */
export const DICE_BEFORE_182 = { colours: false, scout: true, juiceCost: 6 } as const;

/** PLAN-183: standing orders on Days 3 and 6, as in release 1.62.0. For tests and simulations. */
export const DICE_BEFORE_183 = { orderDays: [3, 6], mangoOrderDays: [3, 6] } as const;

export const DICE_BEFORE_173 = { events40: false, hawker: 3 } as const;

/**
 * PLAN-173: what the deck of 40 changes on eleven of the first 20 cards (the rest come as `diceEvent` already makes
 * them). Every change uses an effect the cards already have. A field set to undefined is taken off the card.
 */
export const DICE_EVENT_REVISIONS: Partial<Record<EventCard['id'], Partial<EventCard>>> = {
  superfood: { title: 'Grape Health Trend' },
  bakeOff: { title: 'Bakery Rush' },
  mangoCraze: { price: { mango: 1 }, days: [3, 99] },
  mangoWindfall: { title: 'Ripe Mango Glut', days: [3, 99] },
  blight: { noFruit: undefined, halveFruit: ['apple'], price: { apple: 1 } },
  festival: { walkInTable: { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 } },
  touristBus: { walkInTable: { 2: 1, 3: 2, 4: 2, 5: 2, 6: 2 } },
  monsoon: { ageExtra: undefined, walkInTable: { 2: -1, 3: -1, 4: -1, 5: -2, 6: -2 } },
};

export const DICE_BEFORE_153 = { orderCeiling: { grape: 5, watermelon: 6, apple: 6, mango: 10 } } as const;

/** PLAN-151: what a game sets in `GameConfig.diceRules` to play with the customers and prices of PLAN-150 (cards and
 *  guests $2 cheaper a die; one customer per stall at every table). For tests and simulations. */
export const DICE_BEFORE_151 = {
  fewerCustomers: 0,
  priceShift: { grape: 0, watermelon: 0, apple: 0, mango: 0 },
  guestPay: { grape: 5, watermelon: 6, apple: 6, mango: 10 },
} as const;

/** PLAN-149: what a game sets in `GameConfig.diceRules` to play by the rules before that package's first step (cash
 *  only breaks ties, every stall starts with `startCash`, 11 events). For tests and simulations. */
export const DICE_BEFORE_149A = { seatCash: [] as number[], cashPerStar: 0, fullEvents: false } as const;

/** PLAN-149: ... and by the rules before its favour, perk and upgrade step (no Scout, favour hands in every view,
 *  Sharp Ears looks at one walk-in, a Premium Display pays for every Fresh die). */
export const DICE_BEFORE_149B = { scout: false, hiddenFavours: false, earPeeks: 1, premiumFirst: false, premiumCost: 5 } as const;
/** PLAN-149: ... and by the rules before its Market Day step (no Market Days and no standing orders). */
export const DICE_BEFORE_149C = { marketDays: false } as const;
/** PLAN-149: the other Premium Display the owner was offered, for simulations: $7 to build, paid for every Fresh die. */
export const DICE_PREMIUM_DEAR = { premiumFirst: false, premiumCost: 7 } as const;

/** PLAN-149: the favour cards this Dice Market leaves in the box: Favoured Trade always; Scout unless the rule has
 *  it and today's walk-ins are face down while stalls buy (face up it would have nothing to look at). */
export function diceFavourOut(r: DiceSettings): FavourId[] {
  return r.scout && r.walkInsDown ? DICE_NO_FAVOURS : [...DICE_NO_FAVOURS, 'scout'];
}

/** What an upgrade costs to build in this game: as its card prints, but for a Dice Market's Premium Display
 *  (`premiumCost`) and Juice Bar (PLAN-182, `juiceCost`). */
export function upgradeCost(c: GameConfig, u: UpgradeId): number {
  if (diceOn(c) && u === 'premium') return diceRules(c).premiumCost;
  if (diceOn(c) && u === 'juicebar') return diceRules(c).juiceCost;
  return UPGRADES[u].cost;
}

/** PLAN-182: does this game play the upgrades and favour cards in three colours? Only a Dice Market with `colours`. */
export function coloursOn(c: GameConfig): boolean {
  return diceOn(c) && !r7On(c) && diceRules(c).colours;
}

/** PLAN-182: is this upgrade sold in this game at all? The standard game: its five (STANDARD_UPGRADES). A Dice
 *  Market: those but the Order Book, and with `colours` the Cold Room and the Specialty Stand too. */
export function upgradeInGame(c: GameConfig, u: UpgradeId): boolean {
  // An online action names its upgrade in a word from a phone: only a card the game has.
  if (r7On(c) || !Object.prototype.hasOwnProperty.call(UPGRADES, u)) return false;
  if (!diceOn(c)) return STANDARD_UPGRADES.includes(u);
  if (u === 'orderbook') return false;
  return STANDARD_UPGRADES.includes(u) || diceRules(c).colours;
}

/** PLAN-182: the upgrades this game sells, in the order the screens list them (by colour in a Dice Market with
 *  colours: Fresh, Bulk, Specialist, the starter first). */
export function upgradesInGame(c: GameConfig): UpgradeId[] {
  if (coloursOn(c)) return ['coldroom', 'premium', 'barrow', 'juicebar', 'ripening', 'specialty'];
  return STANDARD_UPGRADES.filter((u) => upgradeInGame(c, u));
}

/** PLAN-182: does this stall own an upgrade of this colour? */
export function ownsColour(pl: Player, colour: Colour): boolean {
  return pl.upgrades.some((u) => UPGRADE_COLOUR[u] === colour);
}

/** PLAN-182: does favour card `id` played by `pl` count its bonus line (the stall owns an upgrade of its colour)? */
export function favourBonus(c: GameConfig, pl: Player, id: FavourId): boolean {
  const colour = FAVOUR_COLOUR[id];
  return coloursOn(c) && !!colour && ownsColour(pl, colour);
}

/** PLAN-182: the payoff line of a colour: the stall owns both upgrades of it (Fresh: a Premium Display that pays on
 *  every Fresh die; Bulk: a Juice Bar that juices `juiceCartCap`). */
export function payoffOn(c: GameConfig, pl: Player, colour: Colour): boolean {
  return coloursOn(c) && pl.upgrades.filter((u) => UPGRADE_COLOUR[u] === colour).length >= 2;
}

/** PLAN-182: does a Premium Display pay only for the first Fresh die of each customer (the rule, `premiumFirst`), or
 *  for every one (`premiumFirst` off, or with a Cold Room beside it)? */
function displayFirstOnly(c: GameConfig, pl: Player): boolean {
  return diceRules(c).premiumFirst && !payoffOn(c, pl, 'fresh');
}

/** PLAN-182: the favour deck of this game, before shuffling: the standard deck, and in a Dice Market less the cards it
 *  leaves out (`diceFavourOut`), with two Taste Tests and two Ripe and Readys when `colours` is on. */
export function favourPool(c: GameConfig): FavourId[] {
  if (r7On(c)) return R7_FAVOURS.flatMap(id => [id, id, id]);
  const base = favourDeckFor(c.players.length);
  if (!diceOn(c)) return base;
  const out = diceFavourOut(diceRules(c));
  return [...base.filter((f) => !out.includes(f)), ...(diceRules(c).colours ? (['taste', 'taste', 'ripe', 'ripe'] as FavourId[]) : [])];
}

/** PLAN-182, Specialty Stand: the extra a sale of these dice pays the stall (`specialtyTip` for each die of its named
 *  fruit). */
export function standTip(c: GameConfig, pl: Player, dice: { fruit: FruitId }[]): number {
  if (!coloursOn(c) || !pl.upgrades.includes('specialty') || !pl.specialty) return 0;
  return diceRules(c).specialtyTip * dice.filter((d) => d.fruit === pl.specialty).length;
}

/** PLAN-182, Taste Test: the extra a sale of these dice to customer `c` pays the stall on the day it played the card
 *  (`premiumAsk` for its first Fresh die; for every Fresh die with the bonus line). Never a guest. */
export function tasteTip(s: GameState, pl: Player, c: { guest?: boolean }, dice: { fruit: FruitId; pos: number }[]): number {
  if (c.guest || pl.tasteDay !== s.day) return 0;
  const fresh = dice.filter((d) => stageAt(d.fruit, d.pos) === 'fresh').length;
  return diceRules(s.config).premiumAsk * (favourBonus(s.config, pl, 'taste') ? fresh : Math.min(1, fresh));
}

/** PLAN-182, Juice Bar: its tip on a sale of these dice to customer `c`: `juiceTip` for each Okay or Soft die; with
 *  `colours`, for every die a Bargain customer buys. */
function juiceTipOf(c: GameConfig, cust: { pref?: Pref }, dice: { fruit: FruitId; pos: number }[]): number {
  const r = diceRules(c);
  if (r.colours && cust.pref === 'bargain') return r.juiceTip * dice.length;
  return r.juiceTip * dice.filter((d) => stageAt(d.fruit, d.pos) !== 'fresh').length;
}

/** Everything a sale paid on top of its price: juice, display and (PLAN-182) the Specialty Stand and Taste Test. */
export function saleExtras(x: { juice: number; premium?: number; stand?: number; taste?: number }): number {
  return x.juice + (x.premium ?? 0) + (x.stand ?? 0) + (x.taste ?? 0);
}

/** PLAN-182, Specialty Stand: the fruit a stall names when it builds one without naming it (a computer, or a person
 *  who did not choose): the fruit with the most ripe dice on its rack (ties: watermelon, grape, apple, mango). Not
 *  mango for a Ripening Room: that pair lost money in the research (REP-213). */
export function specialtyPick(s: GameState, p: number): FruitId {
  const pl = s.players[p];
  const order: FruitId[] = ['watermelon', 'grape', 'apple', 'mango'];
  const ripe = (f: FruitId) => pl.stock[f].slice(0, FRUIT[f].ripe.length).reduce((a, k) => a + k, 0);
  return order.reduce((b, f) => (ripe(f) > ripe(b) ? f : b), order[0]);
}

/** PLAN-149: the cash stall `place` in the Day 1 buying order (0 is the first buyer) starts with. */
export function diceStartCash(r: DiceSettings, place: number): number {
  return r.seatCash.length ? r.seatCash[Math.min(Math.max(0, place), r.seatCash.length - 1)] : r.startCash;
}

/** PLAN-149: an event card as a Dice Market plays it. The Health Inspector fines `inspectorFine` for each Soft die;
 *  Price Controls takes `priceControls` off what every card pays for a die (its printed limits belong to the standard
 *  game's prices); every other card is as printed (Lorry Breakdown: see `breakdownKeeps`). */
export function diceEvent(r: DiceSettings, card: EventCard): EventCard {
  const revised = r.events40 ? DICE_EVENT_REVISIONS[card.id] : undefined;
  if (revised) card = { ...card, ...revised };
  if (card.id === 'inspector') return { ...card, inspector: r.inspectorFine };
  if (card.id === 'priceControls') {
    const { maxPrice: _limits, ...rest } = card;
    return { ...rest, priceAll: -r.priceControls };
  }
  return card;
}

/** PLAN-145: are the stalls' uncommitted dice hidden from each other in this game? (Never outside a Dice Market.) */
export const rackHidden = (c: GameConfig): boolean => diceOn(c) && diceRules(c).hiddenRacks;
/** PLAN-145: does this game price by fruit kind (one unit price per fruit) in the Price step? False: one asking price
 *  per customer. (Never outside a Dice Market.) */
export const fruitPricingOn = (c: GameConfig): boolean => diceOn(c) && diceRules(c).fruitPricing;

/** What a game may replace in DICE_RULES: any top-level number, and any part of the cost table, the stars and the
 *  Sharp Ears tip. */
export type DiceOverrides = Partial<Omit<DiceSettings, 'cost' | 'vp' | 'cardVp' | 'sharpEars' | 'supplyShift' | 'priceShift' | 'guestPay' | 'orderCeiling' | 'orderStake' | 'orderVp'>> & {
  guestPay?: Partial<Record<FruitId, number>>;
  orderCeiling?: Partial<Record<FruitId, number>>;
  orderStake?: Partial<Record<FruitId, number>>;
  orderVp?: Partial<Record<FruitId, number>>;
  supplyShift?: Partial<Record<FruitId, number>>;
  priceShift?: Partial<Record<FruitId, number>>;
  cost?: Partial<Record<FruitId, Partial<Record<Stage, number>>>>;
  vp?: Partial<DiceSettings['vp']>;
  cardVp?: Record<string, number>;
  sharpEars?: Partial<DiceSettings['sharpEars']>;
};

/** The Dice Market numbers in force in this game: DICE_RULES, with whatever the game's set-up replaces. */
export function diceRules(c: GameConfig): DiceSettings {
  const o = c.diceRules;
  if (!o) return DICE_RULES;
  // One settings object for each set of replacements, however often the game's state is copied.
  let r = DICE_MERGED.get(o);
  if (r) return r;
  const key = JSON.stringify(o);
  r = DICE_MERGED_BY_TEXT.get(key);
  if (!r) {
    const cost = Object.fromEntries(FRUITS.map((f) => [f, { ...DICE_RULES.cost[f], ...o.cost?.[f] }])) as DiceSettings['cost'];
    r = {
      ...DICE_RULES, ...o, cost,
      supplyShift: { ...DICE_RULES.supplyShift, ...o.supplyShift },
      priceShift: { ...DICE_RULES.priceShift, ...o.priceShift },
      priceTable: Object.fromEntries(FRUITS.map((f) => [f, { ...DICE_RULES.priceTable[f], ...o.priceTable?.[f] }])),
      guestPay: { ...DICE_RULES.guestPay, ...o.guestPay },
      orderCeiling: { ...DICE_RULES.orderCeiling, ...o.orderCeiling },
      orderStake: { ...DICE_RULES.orderStake, ...o.orderStake },
      orderVp: { ...DICE_RULES.orderVp, ...o.orderVp },
      vp: { ...DICE_RULES.vp, ...o.vp },
      cardVp: { ...DICE_RULES.cardVp, ...o.cardVp },
      sharpEars: { ...DICE_RULES.sharpEars, ...o.sharpEars },
    };
    DICE_MERGED_BY_TEXT.set(key, r);
  }
  DICE_MERGED.set(o, r);
  return r;
}
const DICE_MERGED = new WeakMap<DiceOverrides, DiceSettings>();
const DICE_MERGED_BY_TEXT = new Map<string, DiceSettings>();

/** The guest today's event brings, if any, as the card that joins the row: in a Dice Market it pays the mode's own
 *  guest price for each fruit (DiceSettings.guestPay). */
export function eventGuest(s: GameState): CustomerCard | undefined {
  const extra = s.event?.extra;
  if (!extra || !diceOn(s.config)) return extra;
  const pay = diceRules(s.config).guestPay;
  return { ...extra, wants: extra.wants.map((w) => ({ ...w, max: pay[w.fruit] })) };
}

/** The stars (VP) a customer card prints in a Dice Market (see DiceSettings.vp and cardVp). */
export function cardVp(rules: DiceSettings, card: CustomerCard): number {
  if (!rules.stars) return 0; // PLAN-169
  const named = rules.cardVp[card.name];
  if (named !== undefined) return named;
  const mangoes = card.wants.reduce((a, w) => a + (w.fruit === 'mango' ? w.qty : 0), 0);
  const pieces = card.wants.reduce((a, w) => a + w.qty, 0);
  const kinds = new Set(card.wants.map((w) => w.fruit)).size;
  const v = rules.vp;
  return Math.min(v.max, v.base + (pieces >= 4 || (kinds === 1 && pieces >= 3) ? v.big : 0) + (mangoes >= 2 ? v.mangoes : 0) + ((card.pref ?? prefOf(card.name)) === 'premium' ? v.fresh : 0));
}

/** The customer deck of a game: the 36 cards; in a Dice Market its own 48 (unless the set-up leaves the extra 12 out).
 *  A deck holds indexes into this list. */
export function customerCards(c: GameConfig): CustomerCard[] {
  if (!diceOn(c)) return CUSTOMER_CARDS;
  const r = diceRules(c);
  let cards = DICE_PRICED.get(r);
  if (!cards) {
    // The mode's own prices: the same people and orders, each fruit paid by `priceTable` (and a simulation's `priceShift`).
    // PLAN-172: a card the mode orders differently (`cards`) carries its own order at Dice Market prices; then every
    // card's prices move by its customer's type (`typeShift`), never below $1.
    cards = (r.extraCards ? DICE_CUSTOMER_CARDS : CUSTOMER_CARDS).map((card) => {
      const own = r.cards[card.name];
      const pref = own?.pref ?? prefOf(card.name);
      const shift = r.typeShift[pref] ?? {};
      const wants = own ? own.wants : card.wants.map((w) => ({ ...w, max: (r.priceTable[w.fruit]?.[w.max] ?? w.max) + r.priceShift[w.fruit] }));
      return { ...card, pref, wants: wants.map((w) => ({ ...w, max: Math.max(1, w.max + (shift[w.fruit] ?? 0)) })) };
    });
    DICE_PRICED.set(r, cards);
  }
  return cards;
}
/** The priced card list of each set of Dice Market numbers, made once (`diceRules` must hand back the same object for the
 *  same game: see there). */
const DICE_PRICED = new WeakMap<DiceSettings, CustomerCard[]>();

/** Dice Market 2.0, the Offer step: one die a stall has placed against a customer, in the open. The die stays on the
 *  stall's rack (at `pos`) until it is sold; dice of a fruit at the same position are alike, so this names it fully. */
export interface Placement { player: number; customer: number; fruit: FruitId; pos: number }
/** Dice Market 2.0, the Price step: a stall's one asking price for everything it offered a customer. */
export interface Ask { customer: number; price: number }
/** PLAN-145, the Price step with `fruitPricing`: a stall's secret unit prices, one whole-dollar price for each fruit
 *  kind it placed today. The same price holds for every customer it offered that fruit to. */
export type FruitPrices = Partial<Record<FruitId, number>>;

/** What decided who a Dice Market customer bought from, in the order the rule looks: the most dice, the lowest asking
 *  price, the highest total on the dice, the Haggler, the earlier stall in today's buying order. 'alone': one offer. */
export type RushReason = 'alone' | 'quantity' | 'price' | 'freshness' | 'haggler' | 'order';
/** One stall's offer to a Dice Market customer as the rush found it. `why`: for the winner, what put it ahead of the
 *  runner-up; for any other stall, what put the winner ahead of it. */
export interface RushOffer {
  player: number; dice: { fruit: FruitId; pos: number }[]; count: number; ask: number;
  /** The total of the numbers on the offered dice. */
  total: number; won: boolean; why: RushReason;
  /** PLAN-145 (`fruitPricing`): the dice placed here that were too dear for this customer (the stall's unit price for
   *  the fruit is above the card's price). They are not in `dice`, `count`, `ask` or `total`, were not sold and went
   *  back to the rack. Absent when there are none. An offer with no eligible die at all is still listed (`count` 0,
   *  `ask` 0, never `won`; its `why` is 'quantity' behind a winner, 'alone' when nobody won) so a screen can say so. */
  out?: { fruit: FruitId; pos: number }[];
  /** PLAN-145 (`fruitPricing`): the stall's unit price for each fruit kind it placed on this customer, as it set it
   *  (`ask` is the sum over the eligible dice; under the 'cap' rule each die counts the lower of this and the card's
   *  price). */
  unit?: FruitPrices;
  /** PLAN-150 (`selling` 'pooled'): which of `dice` the customer bought (the rest went back to the rack). `won` is
   *  true when it is not empty; `why`, for an offer with dice left over, what put other stalls' dice ahead of them. */
  sold?: { fruit: FruitId; pos: number }[];
}
/** A Dice Market customer's whole result in the rush, in row order (`DayResult.rush`). */
export interface RushCard {
  customerId: number; name: string;
  /** The stars printed on the card. */
  vp: number;
  guest?: boolean;
  /** Every offer, the winner first, then by rank. Empty: nobody offered and the customer left. */
  offers: RushOffer[];
  /** The stall the customer bought from (null: none). */
  winner: number | null;
  /** What decided it (null without a winner). */
  reason: RushReason | null;
  /** The winner's asking price, which it was paid ... */
  paid: number;
  /** ... and what its Juice Bar added on top. */
  juice: number;
  /** PLAN-145 (`fruitPricing`): what the winner's Premium Display added on top (`premiumAsk` for each Fresh die sold;
   *  never from a guest). Absent when nothing. */
  premium?: number;
  /** PLAN-182: what the winner's Specialty Stand and Taste Test added on top. Absent when nothing. */
  stand?: number;
  taste?: number;
  /** Every piece on the card was filled by the winner: it keeps the card and its stars. */
  complete: boolean;
  /** Stars the winner got (0 for a part order). */
  vpAwarded: number;
  /** PLAN-150 (`selling` 'pooled'): every stall that sold to this customer, the one that keeps the card (`winner`, most
   *  dice sold) first, then by dice sold. Each was paid for its own dice: `paid` (its price for each die), `juice` and
   *  `premium` on top. The card's own `paid`, `juice` and `premium` are the winner's. Absent under the 'one' rule. */
  sales?: RushSale[];
}

/** PLAN-150: one stall's sale to a customer under the pooled rule. */
export interface RushSale {
  player: number; dice: { fruit: FruitId; pos: number }[]; paid: number; juice: number; premium: number;
  /** PLAN-182: the Specialty Stand's and Taste Test's extra (absent when nothing). */
  stand?: number; taste?: number;
}

/** PLAN-150: what stall `p` sold to a customer of the rush, under either rule (the pooled rule's `sales`; otherwise the
 *  winner's whole offer). Null when it sold nothing there. */
export function rushSaleOf(c: RushCard, p: number): RushSale | null {
  if (c.sales) return c.sales.find((x) => x.player === p) ?? null;
  if (c.winner !== p) return null;
  const o = c.offers.find((x) => x.player === p);
  return { player: p, dice: o?.dice ?? [], paid: c.paid, juice: c.juice, premium: c.premium ?? 0, ...(c.stand ? { stand: c.stand } : {}), ...(c.taste ? { taste: c.taste } : {}) };
}

/** PLAN-150: every stall's sale to a customer of the rush (the one that keeps the card first). */
export const rushSales = (c: RushCard): RushSale[] => c.sales ?? (c.winner === null ? [] : [rushSaleOf(c, c.winner)!]);

export interface Offer {
  /** Dice Market: this stall's offer fills the customer's whole card. */
  whole?: boolean;
  /** Only in a Dice Market result saved under the trial's rules (a finished game's history): what the offer paid at the
   *  card's prices. Dice Market 2.0 never sets it. */
  worth?: number;
  /** Dice Market 2.0: the stall's one asking price for the whole customer (the same on each of the card's lines), and
   *  whether the customer bought from it. `price` is then that asking price shared over its dice, rounded: for display
   *  and "best sale" only, never for money (see `DayResult.rush` for what was paid). */
  ask?: number;
  won?: boolean;
  player: number; qty: number; price: number; sold: number; freshness: number;
  /** Extra cash from a Juice Bar on older fruit (shown in the sale animation). */
  juice?: number;
  /** Had this fruit out for sale, but none fresh enough for this customer at its price. */
  tooOld?: boolean;
}
export interface LineResult { customerId: number; name: string; fruit: FruitId; want: number; max: number; offers: Offer[] }
export interface DayResult {
  lines: LineResult[];
  /** `choose` (PLAN-179): the cards a Charmer played by a person drew for this one and is still to choose between;
   *  `favour` is then the first of them and not yet in the hand. */
  favours: { player: number; customer: string; favour: FavourId; choose?: FavourId[] }[];
  happy: string[];
  leftAngry: string[];
  movedToWaiting: string[];
  income: number[];
  /** What each shop paid for fruit today. */
  spent: number[];
  /** Pasar Malam: what the night hawker paid each shop after the rush (pieces bought at the hawker price). */
  hawker?: { player: number; fruit: FruitId; price: number; /** Dice Market 2.0: the rack position of the die sold. */ pos?: number }[];
  /** Dice Market 2.0: each customer's result, in row order (the offers, who won and why, what was paid, the stars). */
  rush?: RushCard[];
  /** Sharp Ears: the tip from a peeked walk-in, by shop (rules 18: at most one a day). */
  earful?: { player: number; customer: string; tip: number }[];
  /** Tip Jar (rules 18): tips from customers who left with their whole order, by shop ($2 served alone, $1 shared). */
  tipJar?: { player: number; customer: string; tip: number }[];
  /** Rules 14: how today's standing order was filled (only on its due day). */
  order?: OrderResult;
}

/** A standing order (rules 14): announced on a Market Day morning, won by the lowest secret bid, due two days later. */
export interface Standing {
  /** Index into ORDER_CARDS. */
  card: number;
  fruit: FruitId;
  qty: number;
  /** The highest bid allowed. */
  ceiling: number;
  /** Rules 18: the card's stake. A stall needs this much cash to bid (half with an Order Book); the winner puts it down. */
  stake: number;
  /** The day the order is collected. */
  due: number;
  /** Each stall's secret bid per piece: null until it has bid, 'pass' if it did not want the order. */
  /** null: still deciding. In a view for another stall, a rival's price is 'in' (rules 17: who is bidding is public, the amount is not). */
  bids: (number | 'pass' | 'in' | null)[];
  /** The stall that won the order (null until the bids are in). */
  holder: number | null;
  /** The winning bid: what the holder is paid per piece. */
  price: number | null;
  /** Rules 18: what the holder put down when it won, held on the card until the due day. */
  staked?: number;
  /** PLAN-149, Dice Market: the stars a full delivery brings. */
  vp?: number;
}

export interface OrderResult {
  name: string; fruit: FruitId; qty: number; holder: number; price: number; ceiling: number;
  /** Pieces the holder delivered and what it was paid for each (its bid; $2 more with an Order Book). Rules 18: only
   *  the holder delivers, so this has at most one entry. */
  sales: { player: number; n: number; price: number }[];
  /** Pieces the holder did not deliver. */
  short: number;
  /** Rules 18: the stake that was held on the card ... */
  stake: number;
  /** ... and how much of it came back: all of it for a full delivery, nothing otherwise. */
  back: number;
  /** PLAN-149, Dice Market: the stars the order prints, the stars the holder got (0 unless it delivered every die),
   *  and the dice it delivered (they left its rack). */
  vp?: number;
  vpAwarded?: number;
  dice?: { fruit: FruitId; pos: number }[];
}

export interface DayRecord {
  day: number; lines: LineResult[]; income: number[]; cash: number[];
  /** The event card of the day, if any (for achievements and recaps). */
  event?: string;
  /**
   * Each stall's net change of cash on the day, as its takings show it (dayNet; REP-133 A-06: the results' "Best day"
   * used to count sales only). Records saved before 1.27.1 have none.
   */
  net?: number[];
  /** Dice Market 2.0: the day's customers as the rush settled them. */
  rush?: RushCard[];
  /** PLAN-149, Dice Market: how the standing order due that day was settled. */
  order?: OrderResult;
}

/**
 * A stall's net change of cash today, as of now: its cash against the day's start, with the dawn's Health Inspector
 * fine and out-of-cash top-up counted in (they come before the day's start is noted). Null before a day has started.
 * The takings' "up $X today" (story.ts dayLedger) and the day's record use this one sum.
 */
export function dayNet(s: GameState, p: number): number | null {
  const start = s.dayStartCash?.[p];
  if (start === undefined || !s.players[p]) return null;
  return s.players[p].cash - start - (s.dayFines?.[p] ?? 0) + (s.dayTopUps?.[p] ?? 0);
}

/** 'tie' (rules 18): prices and crates have flipped, and stalls holding Favoured Trade with a tied price decide, one
 *  at a time, whether to play it. The step exists only when some stall is eligible. */
export type Phase = 'morning' | 'order' | 'buy' | 'stall' | 'bid' | 'tie' | 'reveal' | 'evening' | 'over';

export interface GameState {
  config: GameConfig;
  rng: number;
  day: number;
  phase: Phase;
  players: Player[];
  market: Stock;
  farmerDeck: number[];
  customerDeck: number[];
  eventDeck: number[];
  favourDeck: FavourId[];
  event: EventCard | null;
  nextEvent: EventCard | null;
  delivery: Partial<Record<FruitId, number>>;
  deliveryUnripe: FruitId | null;
  /** Tomorrow's farmer card, drawn a day early and shown to everyone (null on the last day). */
  nextFarmer?: FarmerCard | null;
  /** The next expected customer (face up). */
  forecast: Customer | null;
  /** The next walk-ins, face down: before the crowd arrives these are today's; afterwards tomorrow's. */
  queue: Customer[];
  /** Rules 16: tomorrow's expected customer, drawn each morning so it shows while stalls buy (null otherwise). */
  nextForecast: Customer | null;
  /** Rules 16: tomorrow's walk-ins, face down, drawn each morning; they become `queue` when today's crowd arrives. */
  nextQueue: Customer[];
  firstMarket: Customer[];
  secondMarket: Customer[];
  firstPlayer: number;
  /** The stall that buys first tomorrow by a Priority card (null: none). Rules 19: while the evening lasts, the one
   *  earliest in today's line-up of the stalls that have played Priority (see `priorityPlayed`). */
  priorityNext: number | null;
  order: number[];
  turn: number;
  /**
   * Rules 19: in the evening every stall decides at the same time. Which stalls are done: a stall with nothing to
   * decide is done as the evening opens, any other once it says Lights out. Night falls when every stall is done. Only
   * set during the evening (a state saved before rules 19 has none: see `eveningDoneOf`).
   */
  eveningDone?: boolean[];
  /** Rules 19: the stalls that have played Priority this evening, in the order played. At nightfall the one earliest
   *  in today's line-up goes first tomorrow; every other Priority card played that evening goes back to its owner's
   *  hand, unused. Only set during the evening. */
  priorityPlayed?: number[];
  /** Rules 19: the stalls whose Priority card went back to the hand at the last nightfall, because a stall earlier in
   *  that day's line-up played one too (the morning says so). Absent when none did. */
  priorityBack?: number[];
  /** What each shop put out for sale today (null until it has opened its stall). */
  stalls: (Stall | null)[];
  /** Rules 12: which pieces each shop put in its crate (null until it has opened its stall). */
  crates?: (Crate | null)[];
  /** Rules 15: how many pieces each stall put out today, the one thing about a crate that is public before the bell.
   *  Only set on a view made for one stall (publicView), where the crates themselves are blank. */
  out?: (number | null)[];
  /** Each shop's secret prices (null until it has priced). */
  bids: (Post[] | null)[];
  /** Rules 18, the tie step: the stalls still to decide whether to play Favoured Trade, in today's buying order (the
   *  first is deciding now). In a view made for one stall only the stall deciding now is listed. */
  tieAsk?: number[];
  results: DayResult | null;
  /** Market pulse markers (advanced option). */
  pulse?: Record<FruitId, number>;
  /** One entry per finished day, for recaps. Presentation only. */
  history?: DayRecord[];
  /** Each shop's cash when the day began (for the day's net result). */
  dayStartCash?: number[];
  /** Health Inspector: what each shop was fined at the start of today (before buying). */
  dayFines?: number[];
  /** Rules 18, out of cash: what the market gave each stall at dawn today to bring it up to TOP_UP (0: nothing). */
  dayTopUps?: number[];
  /** Rules 18: pieces of a fruit the lorry brings green that arrived ripe today (Mango Windfall's extra mangoes). */
  deliveryRipe?: Partial<Record<FruitId, number>>;
  /** Rules 14: the standing order in play (null: none). */
  standing?: Standing | null;
  /** PLAN-183, Dice Market: an order won earlier and due today, moved here on the Market Day morning a new order is
   *  turned over (Day 3's order, due on Day 5, while Day 5's is bid for). Only its holder delivers it today; it goes
   *  at night. Null or absent on every other day. */
  delivering?: Standing | null;
  /** Rules 14: the standing-order deck (indexes into ORDER_CARDS). */
  orderDeck?: number[];
  /** The person's own moves in a daily challenge, so the server can replay the game to check the score. */
  moves?: Action[];
  /** Dice Market 2.0: set to DICE_VERSION when the game is made (see `staleDiceGame`). */
  diceVersion?: number;
  /** Dice Market 2.0, the Offer step: every die placed today, in the order placed. Public. Kept through the Price step
   *  and the rush (the reveal shows them); cleared when the reveal is finished. */
  placements?: Placement[];
  /** Dice Market 2.0, the Offer step: which stalls have passed (a pass is final for the day). Public. */
  offerPassed?: boolean[];
  /** Dice Market 2.0, the Offer step: the place in today's buying order (`order`) of the stall to place or pass now. */
  offerTurn?: number;
  /** Dice Market 2.0, the Price step: each stall's asking prices, one per customer it placed dice on (null: still
   *  deciding; a stall with no offer has an empty list from the start). Secret: in a view made for one stall
   *  (publicView) a rival's list is emptied until every price is in. */
  asks?: (Ask[] | null)[];
  /** PLAN-145, the Price step with `fruitPricing`: each stall's unit prices (null: still deciding; a stall with no
   *  offer has an empty set from the start). Secret exactly like `asks`: in a view made for one stall a rival's set is
   *  emptied until every price is in. `asks` is then worked out from it (each customer's total). */
  fruitAsks?: (FruitPrices | null)[];
  /** PLAN-145, hidden racks: how many dice each stall holds (green ones included). Public. Only set on a view made
   *  for one stall (publicView), where a rival's shelf shows just the dice it has placed. */
  rackCount?: number[];
  /** Dice Market 2.0: customer cards (indexes into `customerCards`) that came and were not completed. When the deck
   *  runs out they are shuffled to make a new one; a completed card is in neither (its winner keeps it). */
  customerDiscard?: number[];
  log: string[];
  nextId: number;
}

export class RuleError extends Error {}

// ---------- helpers ----------

export function emptyStock(unripe: boolean): Stock {
  const s = {} as Stock;
  for (const f of FRUITS) s[f] = new Array(trackLength(f, unripe)).fill(0);
  return s;
}

export function count(stock: Stock, f?: FruitId, ripeOnly = false): number {
  const fruits = f ? [f] : FRUITS;
  let n = 0;
  for (const fr of fruits) {
    const ripeLen = FRUIT[fr].ripe.length;
    stock[fr].forEach((c, i) => { if (!ripeOnly || i < ripeLen) n += c; });
  }
  return n;
}

/** Pieces a shelf holds. `c`: the game's set-up, so that a Dice Market reads its own numbers (the same by default). */
export function shelfSize(p: Player, c?: GameConfig): number {
  const barrow = p.upgrades.includes('barrow');
  if (c && diceOn(c)) return barrow ? diceRules(c).handcartRack : diceRules(c).rack;
  return barrow ? BARROW_SHELF : BASE_SHELF;
}

/** Pieces a stall may buy in a day. `c`: as for `shelfSize`. */
export function buyLimit(p: Player, c?: GameConfig): number {
  const barrow = p.upgrades.includes('barrow');
  const base = c && diceOn(c) ? (barrow ? diceRules(c).handcartBuy : diceRules(c).buy) : barrow ? BARROW_BUY : BASE_BUY;
  // PLAN-182: Priority's bonus line adds a die on the day it buys first.
  return base + (p.trait === 'basket' ? 1 : 0) + (c && diceOn(c) ? p.extraBuy ?? 0 : 0);
}

/** How many favour cards stall `p` may hold. PLAN-169: in a Dice Market without favour limits (`favourLimits` off, the
 *  rule), any number (Infinity). */
export function handLimit(p: Player, c?: GameConfig): number {
  if (c && r7On(c)) return 1;
  if (c && diceOn(c) && !diceRules(c).favourLimits) return Infinity;
  return FAVOUR_HAND_LIMIT + (p.trait === 'charmer' ? 1 : 0);
}

/** What this shop pays for one fruit at the market (a Bargain Hunter's first fruit each day is $1 off; rules 11: Big
 *  Basket's extra piece costs the normal price). Never below $1. A Ripening Room gives no discount (DEC-101). */
export function buyCost(s: GameState, p: number, f: FruitId, pos: number): number {
  const pl = s.players[p];
  const c = marketCost(s, f, pos);
  const floor = diceOn(s.config) ? diceRules(s.config).minCost : 1;
  return pl?.trait === 'bargain' && pl.boughtToday === 0 ? Math.max(floor, c - 1) : c;
}

/** The market's price for a piece today: the printed cost, plus the event's change for every fruit or (rules 18) for
 *  this fruit alone (Grape Glut). Never below $1. */
export function marketCost(s: GameState, f: FruitId, pos: number): number {
  const stage = stageAt(f, pos);
  // Dice Market 2.0: the mode's own cost table (a die that has aged at the market costs its freshness's price; the
  // Seconds Lorry's dice arrive Okay and so cost the Okay price, with no second discount).
  if (diceOn(s.config)) {
    const r = diceRules(s.config);
    return Math.max(r.minCost, r.cost[f][stage] + (s.event?.cost ?? 0) + (s.event?.costFruit?.[f] ?? 0));
  }
  return Math.max(1, FRUIT[f].cost[stage] + (s.event?.cost ?? 0) + (s.event?.costFruit?.[f] ?? 0));
}

export const marketDaysOn = (s: GameState): boolean => s.config.marketDays !== false && (!diceOn(s.config) || diceRules(s.config).marketDays) && partOn(s.config, 'orders');

/** The day a standing order announced on `day` is due: two days later; PLAN-149: in a Dice Market never after the
 *  last day (Day 6's order of a 7-day game is due on Day 7). */
export function orderDueDay(s: GameState, day = s.day): number {
  return diceOn(s.config) ? Math.min(day + ORDER_LEAD, s.config.days) : day + ORDER_LEAD;
}

/** PLAN-149: the stake stall `p` has standing on an order it holds (0: none). In a Dice Market it counts as cash the
 *  stall has when the dawn top-up is worked out. */
export function heldStake(s: GameState, p: number): number {
  const held = (o: Standing | null | undefined) => (o && o.holder === p ? o.staked ?? 0 : 0);
  // PLAN-183: on Day 5 a stall may hold two orders (the one due today and the one it has just won).
  return held(s.standing) + held(s.delivering);
}

/** Market Day: every 3rd day (never the last). Rules 14: it brings a standing order; the lorry still comes. */
export function isMarketDay(s: GameState, day = s.day): boolean {
  if (!marketDaysOn(s) || day >= s.config.days) return false;
  // PLAN-183: a Dice Market's own days (Days 3 and 5).
  return diceOn(s.config) ? diceRules(s.config).orderDays.includes(day) : day % MARKET_DAY_EVERY === 0;
}

/** Specialities are offered on the evening after each Market Day day (3, 6, 9, 12), whether or not Market Days are on.
 *  PLAN-174: in a Dice Market, every evening but the last. */
export function isDraftNight(s: GameState, day = s.day): boolean {
  const every = diceOn(s.config) && diceRules(s.config).dailyUpgrades;
  return !r7On(s.config) && s.config.upgrades && partOn(s.config, 'upgrades') && (every || day % MARKET_DAY_EVERY === 0) && day < s.config.days;
}

/** Everything added to a customer's price for this fruit today: the event and (option) the market pulse. Rules 20: the
 *  last day adds nothing (Closing Day and its $1 are gone). */
export function priceMod(s: GameState, f: FruitId): number {
  const e = s.event;
  return (e?.priceAll ?? 0) + (e?.price?.[f] ?? 0) + (s.config.pulse ? s.pulse?.[f] ?? 0 : 0);
}

/** A customer's top price for a fresh fruit today. */
export function effectiveMax(s: GameState, w: Want, generous?: boolean): number {
  // An event customer's printed price is final: today's event modifiers are not added a second time (rules 20: nothing
  // is added on the last day either).
  if (w.fixed) return Math.max(1, w.max);
  const base = s.config.street ? STREET_PRICE[w.fruit] + (generous ? GENEROUS_BONUS : 0) : w.max;
  return Math.max(1, base + priceMod(s, w.fruit));
}

/** The lowest price a shop may post (there is no floor). */
export function minPrice(_s: GameState, _f: FruitId): number {
  return 1;
}

/** The highest price a shop may post today (Price Controls day), otherwise no limit beyond $30. */
export function maxPrice(s: GameState, f: FruitId): number {
  return s.event?.maxPrice ? s.event.maxPrice[f] : 30;
}

/** Most a customer pays for this fruit at this position on the track (unripe can't be sold). */
export function capAt(f: FruitId, pos: number, max: number): number {
  const d = FRUIT[f].drop;
  if (pos >= d.length) return -1;
  return max - d[pos];
}

/** As capAt, for this shop: a Premium Display lets fresh fruit go $1 higher. Rules 18: never for a guest, whose price
 *  is fixed (`fixed`). */
export function capFor(pl: Player, f: FruitId, pos: number, max: number, fixed = false): number {
  const c = capAt(f, pos, max);
  return c > 0 && !fixed && pl.upgrades.includes('premium') && stageAt(f, pos) === 'fresh' ? c + 1 : c;
}

/** Customers currently in the market, in the order they are served (waiting longest first). */
export function servingCustomers(s: GameState): Customer[] {
  return [...s.secondMarket, ...s.firstMarket];
}

/** Today's ordinary customers: everyone in the row except a standing order (which buys by its own rule). */
export function rowCustomers(s: GameState): Customer[] {
  return servingCustomers(s).filter((c) => !c.order);
}

export function activePlayer(s: GameState): number {
  // Dice Market 2.0: in the Offer step, the stall whose turn it is to place a die or pass; in the Price step the stalls
  // decide at the same time and in secret, so the one named is simply the first in today's line-up still to decide.
  if (diceOn(s.config) && s.phase === 'stall') return s.order[s.offerTurn ?? -1] ?? -1;
  if (diceOn(s.config) && s.phase === 'bid') return lineUp(s).find((p) => s.asks?.[p] === null) ?? -1;
  if (s.phase === 'stall') return s.stalls.findIndex((x) => x === null);
  if (s.phase === 'bid') return s.bids.findIndex((b) => b === null);
  if (s.phase === 'tie') return s.tieAsk?.[0] ?? -1;
  // Rules 17: who is bidding is public, so computer stalls decide first and a person sees them before deciding.
  if (s.phase === 'order') {
    if (!s.standing) return -1;
    const open = (kind: 'ai' | 'human') => s.standing!.bids.findIndex((b, i) => b === null && s.players[i].kind === kind);
    const ai = open('ai');
    return ai >= 0 ? ai : open('human');
  }
  // Rules 19: in the evening every stall with something to decide does so at the same time. The one stall named here is
  // for code that needs one (pass-and-play hands the phone person by person; aiStep acts for it): a computer stall that
  // has not decided first, then a person, each in today's line-up, as in the standing-order bid.
  if (s.phase === 'evening') {
    const line = lineUp(s);
    const open = (kind: 'ai' | 'human') => line.find((p) => s.players[p]?.kind === kind && eveningOpen(s, p)) ?? -1;
    const ai = open('ai');
    return ai >= 0 ? ai : open('human');
  }
  if (s.phase === 'buy') return s.order[s.turn] ?? -1;
  return -1;
}

/** Today's line-up: the buying order set at dawn (every seat in seat order when there is none yet). */
function lineUp(s: GameState): number[] {
  return s.order.length ? s.order : s.players.map((_, i) => i);
}

/**
 * Rules 19: which stalls are done for the evening (see `eveningDone`). A state from before rules 19 has no such list
 * and is read the way it was played then: stalls before `turn` in the line-up have closed, the stall at `turn` is
 * deciding, and a later stall is done only if it has nothing to decide.
 */
function eveningDoneOf(s: GameState): boolean[] {
  if (s.eveningDone) return s.eveningDone;
  const line = lineUp(s);
  return s.players.map((_, p) => {
    const k = line.indexOf(p);
    return k < s.turn || (k > s.turn && !eveningChoice(s, p));
  });
}

/** Rules 19: is stall `p` still deciding this evening (it has not said Lights out)? */
export function eveningOpen(s: GameState, p: number): boolean {
  return s.phase === 'evening' && !!s.players[p] && !eveningDoneOf(s)[p];
}

/** Rules 19: why stall `p` cannot act in the evening now (null: it can, whatever the other stalls are doing). */
function eveningBlock(s: GameState, p: number): string | null {
  if (s.phase !== 'evening' || !s.players[p]) return 'Not your turn';
  return eveningDoneOf(s)[p] ? 'Your lights are already out' : null;
}

/** The stalls that have played Priority this evening (a state from before rules 19 records only the one it allowed). */
function priorityPlays(s: GameState): number[] {
  return s.priorityPlayed ?? (s.priorityNext !== null ? [s.priorityNext] : []);
}

/** Of these stalls, the one earliest in today's line-up. */
function earliest(s: GameState, ps: number[]): number {
  const line = lineUp(s);
  return ps.reduce((a, b) => (line.indexOf(b) < line.indexOf(a) ? b : a));
}

// ---------- pacing (no formulas: everything is printed or counted) ----------

/** 0 on the first day, 1 on the last. */
export function progress(s: GameState, day = s.day): number {
  return s.config.days <= 1 ? 1 : Math.min(1, (day - 1) / (s.config.days - 1));
}

/** Extra walk-ins for a change of `k`, scaled per 3 stalls: sign(k) x ceil(|k| x stalls / 3) (rules 11). */
export function scaledWalkIns(k: number, stalls: number): number {
  return k === 0 ? 0 : Math.sign(k) * Math.ceil((Math.abs(k) * stalls) / 3);
}
/** An event's walk-in change at this table: its own number for the table size (PLAN-173 `walkInTable`), else per 3 stalls. */
export function eventWalkIns(e: EventCard | null | undefined, stalls: number): number {
  return e?.walkInTable?.[stalls] ?? scaledWalkIns(e?.walkIns ?? 0, stalls);
}

/** Walk-ins on a day: stalls - 1, so the crowd is one customer per stall with the regular. Rules 14: the row never
 *  holds more than ROW_CAP customers, and Market Days no longer add walk-ins. Walk-in events add or remove walk-ins
 *  per 3 stalls; never below none. */
export function walkInsOn(s: GameState, day: number, event: EventCard | null): number {
  const n = s.players.length;
  void day;
  // Dice Market 2.0: one customer per stall (6 at 6 stalls); PLAN-151: `fewerCustomers` fewer from `fewerFrom` stalls;
  // then an event's change, within the row limit.
  if (diceOn(s.config)) {
    const r = diceRules(s.config);
    const fewer = n >= r.fewerFrom ? r.fewerCustomers : 0;
    return Math.max(0, Math.min(rowCap(s) - 1, n - 1 - fewer + eventWalkIns(event, n)));
  }
  return Math.max(0, Math.min(ROW_CAP - 1, Math.min(n, ROW_CAP) - 1 + eventWalkIns(event, n)));
}

/** The most customers in the row, a guest aside: ROW_CAP; in a Dice Market the number of stalls plus `rowExtra`. */
export function rowCap(s: GameState): number {
  return diceOn(s.config) ? s.players.length + diceRules(s.config).rowExtra : ROW_CAP;
}

/** Walk-ins arriving today (face down in the queue until the crowd comes). */
export function walkInsToday(s: GameState): number {
  return s.phase === 'morning' || s.phase === 'buy' ? s.queue.length : servingCustomers(s).filter((c) => c.walkIn).length;
}

/** Fruit the farmers bring for one fruit on a card: the number printed for this many stalls (2 to 6). */
export function printedSupply(card: FarmerCard, f: FruitId, shops: number): number {
  return card.table[Math.min(MAX_STALLS, Math.max(MIN_STALLS, shops)) as Stalls][f];
}

/** What a lorry card unloads of one fruit at a table of `shops` stalls on a day with this event: the printed amount, as
 *  the event changes it; in a Dice Market the mode's own load on top (`supplyMult`, then `supplyShift`; a fruit the
 *  lorry did not bring stays away). The one sum for the morning's unloading and for every screen that shows a load. */
export function lorryLoadOf(c: GameConfig, card: FarmerCard, e: EventCard | null | undefined, f: FruitId, shops: number): number {
  let n = printedSupply(card, f, shops) + eventSupply(e, f, shops);
  if (e?.noFruit === f) n = 0;
  // PLAN-175: in a Dice Market Bad Harvest halves the dice the lorry card shows (after the mode's extra die), so the
  // printed number is the one a table halves; before it, and in the standard game, the card's own load.
  const late = diceOn(c) && diceRules(c).harvestOnCard;
  if (e?.supplyMult && !late) n = Math.ceil(n * e.supplyMult);
  if (diceOn(c) && n > 0) n = Math.ceil(n * diceRules(c).supplyMult) + diceRules(c).supplyShift[f];
  if (e?.supplyMult && late) n = Math.ceil(n * e.supplyMult);
  // PLAN-173: one fruit halved (round up), or fewer of it per 3 stalls (still 1 if the lorry brings any), counted on
  // the dice the lorry brings, as its card shows them.
  if (e?.halveFruit?.includes(f)) n = Math.ceil(n / 2);
  if (e?.supplyLess?.[f] && n > 0) n = Math.max(1, n - Math.ceil((e.supplyLess[f]! * shops) / 3));
  return Math.max(0, n);
}

/** Extra fruit an event adds to today's delivery of one fruit (rules 11: per 2 stalls for one fruit, per 4 for all). */
export function eventSupply(e: EventCard | null | undefined, f: FruitId, shops: number): number {
  let n = 0;
  if (e?.supplyAll) n += e.supplyAll * Math.ceil(shops / 4);
  if (e?.supplyEach?.[f]) n += Math.ceil((e.supplyEach[f]! * shops) / 2);
  if (e?.supplyFour?.[f]) n += Math.ceil((e.supplyFour[f]! * shops) / 4);
  return n;
}

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

function withRng<T>(s: GameState, fn: (r: Rng) => T): T {
  const r = new Rng(s.rng);
  const out = fn(r);
  s.rng = r.state;
  return out;
}

function makeCustomer(s: GameState, card: CustomerCard, walkIn = false): Customer {
  // Rules 14: at a full table every customer wants one more of the first fruit on their card (never a guest).
  // Not in a Dice Market, where a card is filled by one stall alone and must stay within a day's buying.
  const wants = card.wants.map((w, i) => ({ ...w, qty: w.qty + (s.players.length >= BIG_TABLE && i === 0 && !w.fixed && !diceOn(s.config) ? 1 : 0) }));
  const c: Customer = { id: s.nextId++, name: card.name, wants, original: clone(wants), pref: card.pref ?? prefOf(card.name) };
  if (walkIn) { c.walkIn = true; c.seenBy = []; }
  if (diceOn(s.config)) c.vp = cardVp(diceRules(s.config), card);
  // Street prices: customers whose card pays well are "generous".
  if (wants.some((w) => w.max >= STREET_PRICE[w.fruit] + GENEROUS_BONUS)) c.generous = true;
  return c;
}

/** Rules 18: on the first NO_MANGO_DAYS days no customer wants a mango (every mango arrives green and needs two
 *  nights). Only when mangoes do arrive green: with unripe fruit switched off they can be sold on day 1. */
export function mangoFree(s: GameState, day: number): boolean {
  return s.config.unripe && day <= NO_MANGO_DAYS;
}

/** Draws the next customer card for `day`. Rules 18: for a mango-free day, a card that wants a mango goes to the
 *  bottom of the deck and another is drawn. */
function drawCustomer(s: GameState, walkIn = false, day = s.day): Customer | null {
  const named = scriptedCustomer(s, day);
  if (named) return makeCustomer(s, named, walkIn);
  const cards = customerCards(s.config);
  for (let skipped = 0; ; skipped++) {
    if (s.customerDeck.length === 0) {
      if (diceOn(s.config)) {
        // Dice Market 2.0: a completed card is kept by its winner, so the new deck is only the cards that came and
        // were not completed. With none of those either, nobody comes: the day simply has fewer customers.
        if (!s.customerDiscard?.length) return null;
        s.customerDeck = withRng(s, (r) => r.shuffle(s.customerDiscard ?? []));
        s.customerDiscard = [];
      } else {
        const inPlay = new Set([...s.firstMarket, ...s.secondMarket, ...s.queue, s.forecast, ...s.nextQueue, s.nextForecast].filter(Boolean).map((c) => c!.name));
        s.customerDeck = withRng(s, (r) => r.shuffle(CUSTOMER_CARDS.map((_, i) => i).filter((i) => !inPlay.has(CUSTOMER_CARDS[i].name))));
      }
    }
    const i = s.customerDeck.shift()!;
    const card = cards[i];
    if (mangoFree(s, day) && skipped < cards.length && card.wants.some((w) => w.fruit === 'mango')) { s.customerDeck.push(i); continue; }
    // PLAN-115: a customer a league stage names for a later day is kept back for that day.
    if (skipped < cards.length && keptBack(s, card.name, day)) { s.customerDeck.push(i); continue; }
    return makeCustomer(s, card, walkIn);
  }
}

/** Draws a customer into a list when the deck has one (a Dice Market deck can run out: see `drawCustomer`). */
function drawInto(s: GameState, list: Customer[], day: number) {
  const c = drawCustomer(s, true, day);
  if (c) list.push(c);
}

/** Puts a customer's card back under the deck (a walk-in an event or the row limit sent away). */
function underDeck(s: GameState, c: Customer) {
  const i = customerCards(s.config).findIndex((x) => x.name === c.name);
  if (i >= 0) s.customerDeck.push(i);
}

/** PLAN-115: the next customer a stage names for `day` who is not in the market already (taken out of the deck), or
 *  null when the stage names none or every one named has come. */
function scriptedCustomer(s: GameState, day: number): CustomerCard | null {
  const names = stageSetup(s.config)?.crowd?.[day];
  if (!names?.length) return null;
  const inPlay = new Set([...s.firstMarket, ...s.secondMarket, ...s.queue, s.forecast, ...s.nextQueue, s.nextForecast].filter(Boolean).map((c) => c!.name));
  const name = names.find((n) => !inPlay.has(n) && CUSTOMER_CARDS.some((c) => c.name === n));
  if (name === undefined) return null;
  const i = CUSTOMER_CARDS.findIndex((c) => c.name === name);
  const k = s.customerDeck.indexOf(i);
  if (k >= 0) s.customerDeck.splice(k, 1);
  return CUSTOMER_CARDS[i];
}

/** PLAN-115: does a league stage name this customer for a day after `day`? */
function keptBack(s: GameState, name: string, day: number): boolean {
  const crowd = stageSetup(s.config)?.crowd;
  return !!crowd && Object.entries(crowd).some(([d, names]) => Number(d) > day && names.includes(name));
}

/** PLAN-118: the lorry a League stage names for a day, or null. */
function scriptedFarmer(s: GameState, day: number): FarmerCard | null {
  const n = stageSetup(s.config)?.lorry?.[day];
  return n === undefined ? null : farmerCards(s.config).find((c) => c.name === n) ?? null;
}

function drawFarmer(s: GameState): FarmerCard {
  const cards = farmerCards(s.config);
  if (s.farmerDeck.length === 0) s.farmerDeck = withRng(s, (r) => r.shuffle(cards.map((_, i) => i)));
  return cards[s.farmerDeck.shift()!];
}

/** The lorry deck of a game: the 20 cards; in a Dice Market each with the mode's own loads where it has them
 *  (PLAN-172, `DiceSettings.lorries`). The same names, in the same order, so a deck of indexes reads either list. */
export function farmerCards(c: GameConfig): FarmerCard[] {
  if (!diceOn(c)) return FARMER_CARDS;
  const r = diceRules(c);
  let cards = DICE_LORRIES.get(r);
  if (!cards) {
    cards = FARMER_CARDS.map((card) => (r.lorries[card.name] ? { ...card, table: r.lorries[card.name] } : card));
    DICE_LORRIES.set(r, cards);
  }
  return cards;
}
const DICE_LORRIES = new WeakMap<DiceSettings, FarmerCard[]>();

/**
 * Rules 13: a walk-in event (Festival, Tourist Bus, Monsoon) changes the walk-ins already waiting face down on the
 * morning it is drawn: extra walk-ins join the end of the row face down; fewer means the last ones go back under the
 * customer deck.
 */
function joinWalkIns(s: GameState) {
  const k = eventWalkIns(s.event, s.players.length);
  for (let i = 0; i < k && s.queue.length < rowCap(s) - 1; i++) drawInto(s, s.queue, s.day);
  if (k < 0) for (const c of s.queue.splice(Math.max(0, s.queue.length + k))) underDeck(s, c);
}

/** Is this event in the game's deck? Every card, except in a Dice Market that keeps to its older 11 (`fullEvents` off). */
const inEventDeck = (c: GameConfig, id: EventCard['id']): boolean => !diceOn(c) || diceRules(c).fullEvents || DICE_EVENTS.includes(id);
/** PLAN-173: does this game draw from the Dice Market's deck of 40? */
const deckOf40 = (c: GameConfig): boolean => diceOn(c) && diceRules(c).events40;
/** A new shuffled event deck (indexes into ALL_EVENT_CARDS). The deck of 20 is shuffled as it always was. */
function newEventDeck(c: GameConfig, r: Rng, filterFirst: boolean): number[] {
  if (deckOf40(c)) return r.shuffle(ALL_EVENT_CARDS.map((_, i) => i));
  const all = EVENT_CARDS.map((_, i) => i);
  const keep = (i: number) => inEventDeck(c, EVENT_CARDS[i].id);
  return filterFirst ? r.shuffle(all.filter(keep)) : r.shuffle(all).filter(keep);
}
/** PLAN-173: may this card be today's event (deck of 40)? Its own days; never the Health Inspector on the last day; never
 *  a mango guest or a dearer mango on a mango-free day. */
function eventFits(s: GameState, e: EventCard): boolean {
  if (e.days && (s.day < e.days[0] || s.day > e.days[1])) return false;
  if (s.day === s.config.days && (e.inspector || e.id === 'inspector')) return false;
  if (mangoFree(s, s.day) && ((e.price?.mango ?? 0) > 0 || e.extra?.wants.some((w) => w.fruit === 'mango'))) return false;
  return true;
}

function drawEvent(s: GameState): EventCard {
  if (s.eventDeck.length === 0) s.eventDeck = withRng(s, (r) => newEventDeck(s.config, r, true));
  const card = ALL_EVENT_CARDS[s.eventDeck.shift()!];
  return diceOn(s.config) ? diceEvent(diceRules(s.config), card) : card;
}

/** Next favour card. When the deck runs out, the played cards are shuffled back in (cards still in hands stay there), as on a table. */
function drawFavour(s: GameState, drawn: FavourId[] = []): FavourId | null {
  if (s.favourDeck.length === 0) {
    // A Dice Market leaves some kinds of card in the box (`diceFavourOut`).
    const pool = favourPool(s.config);
    // PLAN-179: nor are the cards a Charmer is choosing between, or has just drawn (`drawn`), in the new deck.
    for (const held of [...s.players.flatMap((p) => [...p.favours, ...(p.favourOffer ?? []).flat()]), ...drawn]) {
      const k = pool.indexOf(held);
      if (k >= 0) pool.splice(k, 1);
    }
    s.favourDeck = withRng(s, (r) => r.shuffle(pool));
  }
  return s.favourDeck.shift() ?? null;
}

/** PLAN-179: the order a computer (and a person who does not choose) keeps a Charmer's drawn cards in: the first of
 *  these that was drawn. */
export const CHARMER_KEEPS: FavourId[] = ['freeFruit', 'fridge', 'priority', 'taste', 'ripe', 'gossip', 'scout', 'favouredTrade', 'freshen', 'peek', 'juice', 'handcart'];
/** Of these drawn cards, the place of the one `CHARMER_KEEPS` keeps. */
export function charmerKeep(cards: FavourId[]): number {
  let best = 0;
  cards.forEach((c, i) => { if (CHARMER_KEEPS.indexOf(c) < CHARMER_KEEPS.indexOf(cards[best])) best = i; });
  return best;
}

/**
 * A favour card earned in a Dice Market (a filled customer card, a standing order delivered in full). PLAN-179: a
 * Charmer draws `charmerPick` cards and keeps one; the others go under the deck. A computer keeps `charmerKeep`'s card
 * at once, and so does anybody on the last day (no evening follows); a person's cards wait in `favourOffer` until the
 * evening. Returns false when the deck had no card.
 */
function earnFavour(s: GameState, p: number, customer: string, res: DayResult): boolean {
  const pl = s.players[p];
  if (r7On(s.config) && s.day >= s.config.days) return false;
  const n = pl.trait === 'charmer' ? Math.max(1, diceRules(s.config).charmerPick) : 1;
  const drawn: FavourId[] = [];
  for (let k = 0; k < n; k++) { const f = drawFavour(s, drawn); if (f) drawn.push(f); }
  if (!drawn.length) return false;
  pl.stats.favours++;
  if (r7On(s.config)) {
    // Resolve a computer's draw immediately. A person chooses privately after the simultaneous
    // Rush, before ageing. Keep the actual hand separate from pending draws for deck accounting.
    const choices = [...pl.favours, ...drawn];
    if (pl.kind === 'human' && (pl.favourOffer?.length || new Set(choices).size > 1)) {
      (pl.favourOffer ??= []).push(drawn);
      res.favours.push({ player: p, customer, favour: drawn[0], choose: [...drawn] });
    } else {
      const keep = charmerKeep(choices);
      pl.favours = [choices[keep]];
      if (pl.trait === 'charmer') s.favourDeck.push(...choices.filter((_, i) => i !== keep));
      res.favours.push({ player: p, customer, favour: choices[keep] });
    }
    return true;
  }
  if (drawn.length > 1 && pl.kind !== 'ai' && s.day < s.config.days) {
    (pl.favourOffer ??= []).push(drawn);
    res.favours.push({ player: p, customer, favour: drawn[0], choose: [...drawn] });
    return true;
  }
  const keep = charmerKeep(drawn);
  pl.favours.push(drawn[keep]);
  s.favourDeck.push(...drawn.filter((_, i) => i !== keep));
  res.favours.push({ player: p, customer, favour: drawn[keep] });
  return true;
}

/** PLAN-179: why stall `p` cannot keep card `pick` of the cards it drew (null: it can). */
export function favourChoices(pl: Player, config: GameConfig): FavourId[][] {
  const offers = pl.favourOffer ?? [];
  if (!r7On(config) || !offers.length) return offers;
  return [[...pl.favours, ...offers[0]], ...offers.slice(1)];
}

export function canKeepFavour(s: GameState, p: number, pick: number): string | null {
  const turn = eveningBlock(s, p);
  if (turn) return turn;
  const offer = favourChoices(s.players[p], s.config)[0];
  if (!offer) return 'No cards to choose from';
  return Number.isInteger(pick) && pick >= 0 && pick < offer.length ? null : 'No such card';
}

/** PLAN-179: a Charmer keeps card `pick` of the first cards it drew and has not chosen between; the others go under
 *  the favour deck. */
export function keepFavour(state: GameState, p: number, pick: number): GameState {
  const why = canKeepFavour(state, p, pick);
  if (why) throw new RuleError(why);
  const s = clone(state);
  holdEvening(s);
  keepOffered(s, p, pick);
  return s;
}

/** Settles the first open list of stall `p`: card `pick` to the hand (the suggested card when not given), the rest
 *  under the deck; the day's record then names the card kept. */
function keepOffered(s: GameState, p: number, pick?: number) {
  const pl = s.players[p];
  const offer = favourChoices(pl, s.config)[0];
  if (!offer) return;
  pl.favourOffer?.shift();
  if (!pl.favourOffer!.length) delete pl.favourOffer;
  const keep = pick ?? charmerKeep(offer);
  if (r7On(s.config)) pl.favours = [offer[keep]];
  else pl.favours.push(offer[keep]);
  if (!r7On(s.config) || pl.trait === 'charmer') s.favourDeck.push(...offer.filter((_, i) => i !== keep));
  const line = s.results?.favours.find((x) => x.player === p && x.choose);
  if (line) { line.favour = offer[keep]; delete line.choose; }
}

/** Ages one fruit's track (oldest slot first) by `steps` nights, in place. Returns the pieces that fell off the end. */
function ageTrack(t: number[], steps: number): number {
  let spoiled = 0;
  for (let k = 0; k < steps; k++) {
    spoiled += t[0];
    for (let i = 0; i < t.length - 1; i++) t[i] = t[i + 1];
    t[t.length - 1] = 0;
  }
  return spoiled;
}

function age(stock: Stock, steps: number): number {
  return FRUITS.reduce((a, f) => a + ageTrack(stock[f], steps), 0);
}

function applyTrait(s: GameState, p: number, t: TraitId) {
  const pl = s.players[p];
  pl.trait = t;
  // PLAN-149: in a Dice Market the Nest Egg's bonus goes on top of the stall's own starting cash (by its place in the
  // Day 1 buying order).
  if (t === 'nestegg') pl.cash = diceOn(s.config) ? diceStartCash(diceRules(s.config), s.order.indexOf(p)) + diceRules(s.config).nestEgg : (stageCash(s, p) ?? START_CASH) + NEST_EGG_BONUS;
  if (t === 'charmer' && partOn(s.config, 'favours')) for (let k = 0; k < (diceOn(s.config) ? diceRules(s.config).charmerStart : CHARMER_START_FAVOURS); k++) { const f = drawFavour(s); if (f) pl.favours.push(f); }
  s.dayStartCash = s.players.map((x) => x.cash);
  s.log.push(`${pl.name} took the perk ${TRAITS[t].title}`);
}

// ---------- setup ----------

/** PLAN-118: the cash a League stage gives a seat when it opens, if it sets one. */
function stageCash(s: GameState, p: number): number | undefined {
  return s.day === openDay(s.config) ? stageSetup(s.config)?.cash?.[p] : undefined;
}

/**
 * PLAN-118: a League stage's set-up, checked before the game starts: cash of $0 or more, and a shelf that fits a
 * stall (its shape, whole pieces, no more than BASE_SHELF in all). Null when it is sound.
 */
export function validateStageSetup(c: GameConfig): string | null {
  const st = stageSetup(c);
  if (!st) return null;
  const n = c.players.length;
  const day = openDay(c);
  if (day > c.days) return 'The stage opens after its last day';
  if (st.first !== undefined && (!Number.isInteger(st.first) || st.first < 0 || st.first >= n)) return 'No such seat for the first-player token';
  for (const [p, cash] of (st.cash ?? []).entries()) if (cash !== undefined && (p >= n || !Number.isInteger(cash) || cash < 0)) return 'Bad starting cash';
  for (const [p, shelf] of (st.shelf ?? []).entries()) {
    if (!shelf) continue;
    if (p >= n) return 'Bad starting shelf';
    let pieces = 0;
    for (const [f, t] of Object.entries(shelf) as [FruitId, number[]][]) {
      if (!FRUIT[f] || t.length !== trackLength(f, c.unripe) || t.some((x) => !Number.isInteger(x) || x < 0)) return 'Bad starting shelf';
      pieces += t.reduce((a, x) => a + x, 0);
    }
    if (pieces > BASE_SHELF) return 'A starting shelf holds no more than a stall can';
  }
  return null;
}

/**
 * PLAN-118: on the dawn a League stage opens, each seat's cash and shelf are set as the stage says (before the day's
 * buying order is worked out, so the poorest stall still buys first). When the stage opens after day 1, its record
 * starts here: the earlier days' history and counts are cleared, so the stage's goals and results read its own days.
 */
function stageDawn(s: GameState) {
  const st = stageSetup(s.config);
  if (!st || s.day !== openDay(s.config)) return;
  s.players.forEach((pl, p) => {
    const cash = st.cash?.[p];
    if (cash !== undefined) pl.cash = cash;
    const shelf = st.shelf?.[p];
    if (shelf) {
      pl.stock = emptyStock(s.config.unripe);
      for (const f of FRUITS) if (shelf[f]) pl.stock[f] = [...shelf[f]!];
    }
  });
  if (s.day > 1) {
    s.history = [];
    s.players.forEach((pl) => { pl.stats = { sold: 0, spoiled: 0, earned: 0, spent: 0, bestSale: 0, favours: 0 }; });
    s.log.push(`Day ${s.day}: the stage opens.`);
  }
}

export function newGame(config: GameConfig): GameState {
  if (config.players.length < MIN_STALLS || config.players.length > MAX_STALLS) throw new RuleError(`A game needs ${MIN_STALLS} to ${MAX_STALLS} stalls`);
  const bad = validateStageSetup(config);
  if (bad) throw new RuleError(bad);
  const r = new Rng(config.seed || 1);
  const players: Player[] = config.players.map((pc) => ({
    ...pc,
    cash: diceOn(config) ? diceRules(config).startCash : START_CASH,
    stock: emptyStock(config.unripe),
    favours: [],
    upgrades: [],
    boughtToday: 0,
    spentToday: 0,
    favouredTrade: false,
    stats: { sold: 0, spoiled: 0, earned: 0, spent: 0, bestSale: 0, favours: 0 },
  }));
  const s: GameState = {
    config,
    rng: 0,
    day: 1,
    phase: 'morning',
    players,
    market: emptyStock(config.unripe),
    farmerDeck: r.shuffle(FARMER_CARDS.map((_, i) => i)),
    customerDeck: r.shuffle(customerCards(config).map((_, i) => i)),
    eventDeck: newEventDeck(config, r, false),
    // PLAN-182: with colours the deck is the mode's own pool; without, shuffled and thinned as before (old games replay).
    favourDeck: r7On(config) || coloursOn(config) ? r.shuffle(favourPool(config)) : r.shuffle(favourDeckFor(config.players.length)).filter((f) => !diceOn(config) || !diceFavourOut(diceRules(config)).includes(f)),
    event: null,
    nextEvent: null,
    delivery: {},
    deliveryUnripe: null,
    forecast: null,
    queue: [],
    nextForecast: null,
    nextQueue: [],
    firstMarket: [],
    secondMarket: [],
    firstPlayer: r.int(players.length),
    priorityNext: null,
    order: [],
    turn: 0,
    stalls: players.map(() => null),
    crates: players.map(() => null),
    bids: players.map(() => null),
    results: null,
    log: [],
    nextId: 1,
    history: [],
  };
  if (config.pulse) s.pulse = Object.fromEntries(FRUITS.map((f) => [f, 0])) as Record<FruitId, number>;
  if (diceOn(config)) {
    s.diceVersion = DICE_VERSION;
    s.customerDiscard = [];
    for (const pl of s.players) pl.cards = [];
  }
  // PLAN-118: a League stage may say who holds the first-player token (the seed's draw above is made all the same).
  const first = stageSetup(config)?.first;
  if (first !== undefined) s.firstPlayer = first;
  const perks = dealPerks(s, r);
  if (r7On(config)) {
    const saleh = perks.findIndex((t, i) => (t ?? (players[i].kind === 'ai' ? players[i].traitOffer?.[0] : undefined)) === 'nestegg');
    if (saleh >= 0) s.firstPlayer = (saleh + players.length - 2) % players.length;
  }
  s.rng = r.state;
  // Day 1's crowd: one expected customer (face up) and the walk-ins (face down).
  s.forecast = drawCustomer(s, false, 1);
  for (let i = 0; i < walkInsOn(s, 1, null); i++) drawInto(s, s.queue, 1);
  startDay(s);
  // PLAN-149, Dice Market: Day 1's buying order is now known, and each stall's starting cash goes by its place in it
  // (the later buyers start with a little more).
  if (diceOn(config)) {
    s.order.forEach((p, place) => { s.players[p].cash = diceStartCash(diceRules(config), place); });
    s.dayStartCash = s.players.map((p) => p.cash);
  }
  // A character's perk applies at once. Otherwise computer shops pick their trait straight away; people pick on the first morning.
  s.players.forEach((pl, i) => {
    const perk = perks[i];
    if (perk) applyTrait(s, i, perk);
    else if (pl.kind === 'ai' && pl.traitOffer?.length) applyTrait(s, i, pl.traitOffer[0]);
  });
  return s;
}

/**
 * The perks at set-up. Rules 5: a shopkeeper brings its own perk. Rules 20 (C-01): no two stalls ever hold the same
 * perk. A stall with no shopkeeper of its own (the person in the Daily market and the Market League, whose rivals are
 * shopkeepers) is dealt up to TRAIT_OFFER of the perks that no other stall holds or has been offered, never so many
 * that a stall dealt after it would get none; a computer stall is dealt one and keeps it. A second stall with the same
 * shopkeeper (only a hand-made set-up can have one) is dealt like a stall with none. Each deal still shuffles all eight
 * perks and leaves out the taken ones, so it draws on the seed as before rules 20. Returns each stall's own perk
 * (undefined: none, or one to pick from its offer); sets every stall's offer.
 */
function dealPerks(s: GameState, r: Rng): (TraitId | undefined)[] {
  const all = Object.keys(TRAITS) as TraitId[];
  const taken = new Set<TraitId>();
  // PLAN-118: a League stage may switch perks off; it then deals as the core market does (none).
  const noPerks = s.config.core || !partOn(s.config, 'perks');
  const own = s.players.map((pl): TraitId | undefined => {
    const t = noPerks ? undefined : CHARACTER_TRAIT[pl.avatar];
    if (t === undefined || taken.has(t)) return undefined;
    taken.add(t);
    return t;
  });
  const dealt = s.players.map((_, i) => !noPerks && own[i] === undefined);
  s.players.forEach((pl, i) => {
    pl.trait = null;
    pl.traitOffer = [];
    if (!dealt[i]) return;
    const free = r.shuffle([...all]).filter((t) => !taken.has(t));
    const later = dealt.slice(i + 1).filter(Boolean).length;
    pl.traitOffer = free.slice(0, pl.kind === 'ai' ? 1 : Math.max(1, Math.min(TRAIT_OFFER, free.length - later)));
    for (const t of pl.traitOffer) taken.add(t);
  });
  return own;
}

export function canPickTrait(s: GameState, p: number, t: TraitId): string | null {
  const pl = s.players[p];
  if (!pl || s.phase !== 'morning' || s.day !== 1) return 'Perks are picked on the first morning';
  if (pl.trait) return 'You already have a perk';
  if (!pl.traitOffer?.includes(t)) return 'That perk is not on offer';
  // Rules 20 (C-01): the deal never offers a perk another stall holds; this keeps it so.
  if (s.players.some((o, i) => i !== p && o.trait === t)) return 'Another stall has that perk';
  return null;
}

export function pickTrait(state: GameState, p: number, t: TraitId): GameState {
  const why = canPickTrait(state, p, t);
  if (why) throw new RuleError(why);
  const s = clone(state);
  applyTrait(s, p, t);
  return s;
}

/** Dawn of a day: today's event, the standing order, the inspection and top-ups, the lorries and tomorrow's crowd,
 *  then the buying order. The deck is drawn in this order, so a seed always gives the same day. */
function startDay(s: GameState) {
  s.phase = 'morning';
  stageDawn(s);
  drawTodaysEvent(s);
  // PLAN-149: nightfall left yesterday's unsold dice at the market, one step older, in case today is a Lorry Breakdown
  // (`breakdownKeeps`); on any other day the lorry has taken them away (PLAN-148).
  if (diceOn(s.config) && !diceRules(s.config).marketCarry && !(s.event?.noDelivery && diceRules(s.config).breakdownKeeps)) for (const f of FRUITS) s.market[f].fill(0);
  // PLAN-147: in a Dice Market today's walk-ins stay face down while stalls buy, as in the standard game. With the
  // switch off they are face up from the morning: every stall has seen each of today's walk-ins.
  if (diceOn(s.config) && !diceRules(s.config).walkInsDown) for (const c of s.queue) c.seenBy = s.players.map((_, i) => i);
  drawStanding(s);
  inspectAndTopUp(s);
  s.delivery = {};
  s.deliveryUnripe = null;
  delete s.deliveryRipe;
  // Today's lorry was announced yesterday. The lorry comes every day, Market Days too (rules 5). PLAN-118: a League
  // stage may name the lorry of a day.
  const card = scriptedFarmer(s, s.day) ?? s.nextFarmer ?? drawFarmer(s);
  s.nextFarmer = s.day < s.config.days ? scriptedFarmer(s, s.day + 1) ?? drawFarmer(s) : null;
  drawTomorrowsCrowd(s);
  if (card && !s.event?.noDelivery) unloadLorry(s, card);
  for (const p of s.players) {
    p.boughtToday = 0;
    p.spentToday = 0;
    p.favouredTrade = false;
    delete p.shade;
    delete p.boughtFruit;
    p.upgradeOffer = [];
  }
  s.dayStartCash = s.players.map((p) => p.cash);
  setBuyingOrder(s);
  s.turn = 0;
  s.stalls = s.players.map(() => null);
  s.crates = s.players.map(() => null);
  s.bids = s.players.map(() => null);
  s.results = null;
  if (diceOn(s.config)) clearOffers(s);
}

/** Today's event card: drawn this morning, or named by a League stage; then its walk-in change. */
function drawTodaysEvent(s: GameState) {
  s.event = null;
  // Rules 13: today's event is drawn this morning and never shown the day before. The Health Inspector is never the
  // last day's event.
  s.nextEvent = null;
  const script = stageSetup(s.config)?.events;
  if (s.day > 1 && s.config.events && script) {
    // PLAN-115: a league stage says which card comes on which day; the deck is not drawn.
    s.event = EVENT_CARDS.find((e) => e.id === script[s.day]) ?? null;
    joinWalkIns(s);
  } else if (s.day > 1 && s.config.events && deckOf40(s.config)) {
    // PLAN-173: a card that may not come today goes under the deck and the next is turned over.
    for (let tries = 0; tries < ALL_EVENT_CARDS.length; tries++) {
      s.event = drawEvent(s);
      if (eventFits(s, s.event)) break;
      s.eventDeck.push(ALL_EVENT_CARDS.findIndex((e) => e.id === s.event!.id));
    }
    joinWalkIns(s);
  } else if (s.day > 1 && s.config.events) {
    s.event = drawEvent(s);
    if (s.day === s.config.days && (s.event.inspector || s.event.id === 'inspector')) s.event = drawEvent(s);
    // Rules 18: Mango Craze is never the event of a mango-free day (its guest could not be served): the card goes to
    // the bottom of the deck and another is turned over.
    if (mangoFree(s, s.day) && s.event.id === 'mangoCraze') {
      s.eventDeck.push(EVENT_CARDS.findIndex((e) => e.id === 'mangoCraze'));
      s.event = drawEvent(s);
    }
    joinWalkIns(s);
  }
}

/** The Health Inspector's fines, then the market's top-up of an empty shelf. Both are public. */
function inspectAndTopUp(s: GameState) {
  // Health Inspector: at the start of the day, before anyone buys or discards, every shop pays for each soft piece.
  s.dayFines = s.players.map(() => 0);
  if (s.event?.inspector) {
    s.players.forEach((pl, i) => {
      const paid = Math.min(pl.cash, notSoCount(pl.stock) * s.event!.inspector!);
      pl.cash -= paid;
      pl.stats.spent += paid;
      s.dayFines![i] = paid;
      if (paid) s.log.push(`${pl.name} paid the Health Inspector $${paid}`);
    });
  }
  // Rules 18, out of cash: after the event and any inspection, and before anyone bids or buys, a stall with an empty
  // shelf (no piece at all, green included) and less than TOP_UP is topped up to TOP_UP by the market. It is public.
  s.dayTopUps = s.players.map(() => 0);
  if (s.day > 1) {
    s.players.forEach((pl, i) => {
      if (diceOn(s.config)) {
        // Dice Market 2.0: whatever is on its rack, a stall with less than `topUp` is brought up to it.
        // PLAN-149: a stake standing on an order is still the stall's money (it comes back with a full delivery), so
        // it counts as cash here: a stall cannot stake, be topped up and then take the stake back on top.
        const to = diceRules(s.config).topUp;
        const has = pl.cash + heldStake(s, i);
        if (has >= to) return;
        s.dayTopUps![i] = to - has;
        pl.cash += to - has;
        s.log.push(`${pl.name} had less than $${to}: topped up to $${to}`);
        return;
      }
      if (pl.cash >= TOP_UP || count(pl.stock) > 0) return;
      s.dayTopUps![i] = TOP_UP - pl.cash;
      pl.cash = TOP_UP;
      s.log.push(`${pl.name} had an empty shelf and less than $${TOP_UP}: topped up to $${TOP_UP}`);
    });
  }
}

/**
 * Rules 16: tomorrow's crowd is drawn this morning (after today's walk-in event), so the Tomorrow strip shows while
 * stalls buy: one expected customer face up, the walk-ins face down. Tomorrow's event is not known yet (rules 13): its
 * walk-in change is made on the morning it is drawn.
 */
function drawTomorrowsCrowd(s: GameState) {
  s.nextForecast = null;
  s.nextQueue = [];
  if (s.day < s.config.days) {
    s.nextForecast = drawCustomer(s, false, s.day + 1);
    for (let i = 0; i < walkInsOn(s, s.day + 1, null); i++) drawInto(s, s.nextQueue, s.day + 1);
    // PLAN-182, Gossip's bonus line: the stall sees these walk-ins as they are drawn.
    s.players.forEach((pl, p) => {
      if (pl.gossipAhead !== s.day) return;
      for (const c of s.nextQueue) c.seenBy = [...new Set([...(c.seenBy ?? []), p])];
      delete pl.gossipAhead;
    });
  }
}

/** Today's lorry puts its fruit on the market's tracks, as today's event changes it. */
function unloadLorry(s: GameState, card: FarmerCard) {
  const e = s.event;
  const shops = s.players.length;
  const unripe = s.config.unripe && card.unripe ? card.unripe : null;
  s.deliveryUnripe = unripe;
  for (const f of FRUITS) {
    const n = lorryLoadOf(s.config, card, e, f, shops);
    if (n <= 0) continue;
    s.delivery[f] = n;
    // Green fruit enters the top of its track; the Seconds Lorry fills each fruit's freshest Okay space.
    const pos = f === unripe ? s.market[f].length - 1 : deliveryPos(card, f);
    // Rules 18: an event's extra pieces of a fruit that arrives green come ripe, in the Fresh space (Mango Windfall:
    // "1 extra ripe mango").
    const ripe = f === unripe && e?.supplyEach?.[f] ? Math.min(n, eventSupply({ ...e, supplyAll: 0 }, f, shops)) : 0;
    s.market[f][pos] += n - ripe;
    if (ripe) {
      s.market[f][freshPos(f)] += ripe;
      (s.deliveryRipe ??= {})[f] = ripe;
    }
  }
}

/** Today's buying order. */
function setBuyingOrder(s: GameState) {
  const n = s.players.length;
  // Rules 10: the poorest shop buys first, then the rest follow clockwise from it. Ties for poorest go to the first
  // of them round the table from the first-player token. Day 1 simply starts at the token.
  const rota = Array.from({ length: n }, (_, i) => (s.firstPlayer + i) % n);
  if (r7On(s.config)) { s.order = rota; return; }
  const start = s.day === 1 ? rota[0] : rota.reduce((best, i) => (s.players[i].cash < s.players[best].cash ? i : best), rota[0]);
  s.order = Array.from({ length: n }, (_, i) => (start + i) % n);
  // Nest Egg: first in line on day 3, the first Market Day. Rules 18: a Priority card played the evening before goes
  // ahead of it, so on day 3 the Priority stall buys first and Nest Egg second.
  const egg = s.players.findIndex((p) => p.trait === 'nestegg');
  if (egg >= 0 && s.day === 3) s.order = [egg, ...s.order.filter((i) => i !== egg)];
  if (s.priorityNext !== null) {
    s.order = [s.priorityNext, ...s.order.filter((i) => i !== s.priorityNext)];
    s.priorityNext = null;
  }
}

// ---------- morning ----------

export function beginBuying(state: GameState): GameState {
  if (state.phase !== 'morning') throw new RuleError('Not morning');
  const s = clone(state);
  s.players.forEach((pl, i) => { if (pl.traitOffer?.length && !pl.trait) applyTrait(s, i, pl.traitOffer[0]); });
  // PLAN-149, Dice Market: a stall without the stake in cash cannot bid: it has passed from the start (cash is public).
  const o = s.standing;
  if (diceOn(s.config) && o && o.holder === null) {
    s.players.forEach((pl, i) => { if (o.bids[i] === null && pl.cash < orderStake(s, i)) o.bids[i] = 'pass'; });
    if (o.bids.every((b) => b !== null)) { awardOrder(s); return s; }
  }
  // Rules 14: a standing order announced this morning is bid for before anyone buys.
  s.phase = s.standing && s.standing.holder === null && s.standing.bids.some((b) => b === null) ? 'order' : 'buy';
  s.turn = 0;
  return s;
}

// ---------- standing orders (rules 14) ----------

/** On a Market Day morning a new standing order is announced, when its due day still falls inside the game. */
function drawStanding(s: GameState) {
  if (s.standing && s.standing.due < s.day) s.standing = null;
  if (s.delivering && s.delivering.due < s.day) s.delivering = null;
  if (diceOn(s.config)) { drawDiceStanding(s); return; }
  if (s.config.core || !isMarketDay(s) || s.day + ORDER_LEAD > s.config.days || s.standing) return;
  // PLAN-115: a league stage names the order of each Market Day it has one on (the deck is not drawn).
  const script = stageSetup(s.config)?.orders;
  const named = script ? ORDER_CARDS.findIndex((o) => o.name === script[s.day]) : -1;
  if (script && named < 0) return;
  let card = named;
  if (!script) {
    if (!s.orderDeck || s.orderDeck.length === 0) s.orderDeck = withRng(s, (r) => r.shuffle(ORDER_CARDS.map((_, i) => i)));
    card = s.orderDeck.shift()!;
  }
  const c = ORDER_CARDS[card];
  s.standing = { card, fruit: c.fruit, qty: orderQty(s.players.length), ceiling: c.ceiling, stake: c.stake, due: s.day + ORDER_LEAD, bids: s.players.map(() => null), holder: null, price: null };
}

/**
 * PLAN-149: a Dice Market's Market Day morning. The next card of the order deck is announced with the mode's own
 * numbers for its fruit (`orderCeiling`, `orderStake`, `orderVp`) and the standard number of dice (`orderQty`). It is
 * due two days later, or on the last day when that comes first (Day 6 of 7: the next day). A mango order is passed
 * over (the card goes under the deck and the next is turned) when it could not be met: with a one-day wait (a green
 * mango needs two nights), or when today's lorry does not bring as many mangoes as the order wants. Perks and favour
 * cards have nothing to do with it (the standard game's `core` switch is not read here).
 */
function drawDiceStanding(s: GameState) {
  if (!isMarketDay(s)) return;
  // PLAN-183: an order due today (Day 3's on Day 5) steps aside, so today's new order can be bid for alongside it.
  if (s.standing && s.standing.due === s.day && s.standing.holder !== null && !s.delivering) {
    s.delivering = s.standing;
    s.standing = null;
  }
  if (s.standing) return;
  const rules = diceRules(s.config);
  const n = s.players.length;
  const qty = orderQty(n);
  const due = orderDueDay(s);
  if (!s.orderDeck || s.orderDeck.length === 0) s.orderDeck = withRng(s, (r) => r.shuffle(ORDER_CARDS.map((_, i) => i)));
  // Today's lorry was announced yesterday, so its load is known before it is unloaded.
  const lorry = s.event?.noDelivery ? null : scriptedFarmer(s, s.day) ?? s.nextFarmer ?? null;
  const mangoes = lorry ? lorryLoadOf(s.config, lorry, s.event, 'mango', n) : 0;
  for (let k = s.orderDeck.length; k > 0; k--) {
    const card = s.orderDeck.shift()!;
    const c = ORDER_CARDS[card];
    if (c.fruit === 'mango' && (due - s.day < ORDER_LEAD || mangoes < qty || !rules.mangoOrderDays.includes(s.day))) { s.orderDeck.push(card); continue; }
    s.standing = { card, fruit: c.fruit, qty, ceiling: rules.orderCeiling[c.fruit], stake: rules.orderStake[c.fruit], due, bids: s.players.map(() => null), holder: null, price: null, vp: rules.stars ? rules.orderVp[c.fruit] : 0 };
    return;
  }
}

/** PLAN-183: the order to show as held: today's order once it has a holder, else one due today that was won earlier
 *  (Day 3's on the morning of Day 5, while Day 5's is still bid for). Null: no order is held. */
export function heldOrder(s: GameState): Standing | null {
  if (s.standing && s.standing.holder !== null) return s.standing;
  return s.delivering && s.delivering.holder !== null ? s.delivering : null;
}

/** The standing order a stall must fill today, if it holds one that is due. */
export function orderDueToday(s: GameState): Standing | null {
  const d = s.delivering;
  if (d && d.holder !== null && d.due === s.day) return d;
  return s.standing && s.standing.holder !== null && s.standing.due === s.day ? s.standing : null;
}

export function canBidOrder(s: GameState, p: number, price: number | null): string | null {
  const o = s.standing;
  if (s.phase !== 'order' || !o) return 'No standing order to bid for';
  // Rules 17: a stall may change its bid, or pass after all, for as long as another stall is still deciding.
  if (o.bids[p] !== null && !o.bids.some((b, i) => i !== p && b === null)) return 'Bidding is closed';
  if (price === null) return null;
  if (!Number.isInteger(price) || price < 1) return 'Bids start at $1';
  if (price > o.ceiling) return `The highest bid for this order is $${o.ceiling} a ${diceOn(s.config) ? 'die' : 'piece'}`;
  // Rules 18: the winner puts the stake down at once, so a stall may only bid with that much cash. Passing is always allowed.
  const stake = orderStake(s, p);
  if (s.players[p].cash < stake) return `You need $${stake} in cash to put down the stake`;
  return null;
}

/** Rules 18: what stall `p` puts down if it wins the standing order: the card's stake, halved (rounded down) with an Order Book. */
export function orderStake(s: GameState, p: number): number {
  return s.standing ? stakeFor(s.standing.stake, s.players[p].upgrades.includes('orderbook')) : 0;
}

/** A stall's bid for the standing order: its price per piece (secret), or null to pass. The lowest bid wins. */
export function bidOrder(state: GameState, p: number, price: number | null): GameState {
  const why = canBidOrder(state, p, price);
  if (why) throw new RuleError(why);
  const s = clone(state);
  const o = s.standing!;
  o.bids[p] = price === null ? 'pass' : price;
  if (o.bids.every((b) => b !== null)) awardOrder(s);
  return s;
}

function awardOrder(s: GameState) {
  const o = s.standing!;
  const bidders = o.bids.map((b, p) => ({ b, p })).filter((x): x is { b: number; p: number } => typeof x.b === 'number');
  if (bidders.length === 0) {
    s.log.push(`Nobody bid for ${ORDER_CARDS[o.card].title}'s standing order.`);
    s.standing = null;
  } else {
    // Lowest bid wins. Ties: an Order Book, then the earlier stall in today's buying order (the poorer one).
    // PLAN-149, Dice Market (no Order Book there): ties go to the stall with the fewest stars, then the buying order.
    // PLAN-169: with no stars, to the stall with less cash, then the buying order.
    const book = (p: number) => Number(s.players[p].upgrades.includes('orderbook'));
    const stars = (p: number) => (!diceOn(s.config) ? 0 : starsOn(s.config) ? vpOf(s, p) : s.players[p].cash);
    bidders.sort((a, b) => a.b - b.b || (r7On(s.config)
      ? s.order.indexOf(b.p) - s.order.indexOf(a.p)
      : book(b.p) - book(a.p) || stars(a.p) - stars(b.p) || s.order.indexOf(a.p) - s.order.indexOf(b.p)));
    o.holder = bidders[0].p;
    o.price = bidders[0].b;
    // Rules 18: the winner pays its stake the moment it wins. It is held on the card until the due day.
    const hp = s.players[o.holder];
    o.staked = Math.min(hp.cash, orderStake(s, o.holder));
    hp.cash -= o.staked;
    s.log.push(`${hp.name} won the standing order for ${ORDER_CARDS[o.card].title} at $${o.price} a ${diceOn(s.config) ? 'die' : 'piece'} and put down a $${o.staked} stake.`);
  }
  s.phase = 'buy';
  s.turn = 0;
}

/** Where a piece bought at market position `pos` goes on this shop's shelf: a Ripening Room puts green mangoes one night from ripe. */
export function shelfPos(pl: Player, f: FruitId, pos: number): number {
  const ripe = FRUIT[f].ripe.length;
  return pos > ripe && pl.upgrades.includes('ripening') ? ripe : pos;
}

// ---------- buying ----------

function requireActive(s: GameState, p: number, phase: Phase) {
  if (s.phase !== phase) throw new RuleError('Not now');
  if (activePlayer(s) !== p) throw new RuleError('Not your turn');
}

export function canBuy(s: GameState, p: number, f: FruitId, pos: number): string | null {
  const pl = s.players[p];
  if (s.phase !== 'buy' || activePlayer(s) !== p) return 'Not your turn';
  if ((s.market[f][pos] ?? 0) <= 0) return 'None left';
  if (pl.boughtToday >= buyLimit(pl, s.config)) return `You can only buy ${buyLimit(pl, s.config)} pieces a day`;
  if (count(pl.stock) >= shelfSize(pl, s.config)) return 'Your shelf is full';
  if (pl.cash < buyCost(s, p, f, pos)) return 'Not enough cash';
  return null;
}

export function buy(state: GameState, p: number, f: FruitId, pos: number): GameState {
  const why = canBuy(state, p, f, pos);
  if (why) throw new RuleError(why);
  const s = clone(state);
  const pl = s.players[p];
  const cost = buyCost(s, p, f, pos);
  s.market[f][pos]--;
  takeToShelf(pl, f, shelfPos(pl, f, pos));
  pl.cash -= cost;
  pl.stats.spent += cost;
  pl.spentToday += cost;
  pl.boughtToday++;
  return s;
}

/** Puts a piece taken from the market on a shop's shelf and notes it among today's purchases (rules 18: public until the bell). */
function takeToShelf(pl: Player, f: FruitId, at: number) {
  pl.stock[f][at]++;
  const t = ((pl.boughtFruit ??= {})[f] ??= new Array<number>(pl.stock[f].length).fill(0));
  t[at]++;
}

/** Rules 18: the pieces a stall took from the market today that are still on its shelf, in the shape of a shelf.
 *  This is what its rivals may know about its shelf from buying until the bell. */
export function boughtStock(pl: Player): Stock {
  const out = {} as Stock;
  for (const f of FRUITS) out[f] = pl.stock[f].map((n, i) => Math.min(n, pl.boughtFruit?.[f]?.[i] ?? 0));
  return out;
}

export function endBuyTurn(state: GameState, p: number): GameState {
  requireActive(state, p, 'buy');
  const s = clone(state);
  s.turn++;
  if (s.turn >= s.order.length) customersArrive(s);
  return s;
}

function customersArrive(s: GameState) {
  // Today's crowd: the expected customer, the walk-ins (turned face up) and any event customer.
  const arriving: Customer[] = [];
  if (s.forecast) arriving.push(s.forecast);
  for (const c of s.queue) arriving.push(c);
  // Rules 14: the row never passes ROW_CAP. A standing order collected today takes the place of the last walk-in (who
  // goes back under the deck). Rules 18: the cap counts the regular and the walk-ins; a guest joins the end of the row
  // even when it is full (the row is then six that day).
  // PLAN-149, Dice Market: the order's card is extra to the row (only its holder can serve it): no walk-in makes way.
  const due = orderDueToday(s);
  const extras = (s.event?.extra && !GUEST_JOINS_FULL_ROW ? 1 : 0) + (due && !diceOn(s.config) ? 1 : 0);
  while (arriving.length + extras > rowCap(s) && arriving.some((c) => c.walkIn)) underDeck(s, arriving.pop()!);
  const guest = eventGuest(s);
  if (guest) arriving.push({ ...makeCustomer(s, guest), ...(diceOn(s.config) ? { guest: true } : {}) });
  // The standing order stands at the front of the row and is served first.
  // PLAN-149, Dice Market: it stands at the end of the row instead, after any guest, and carries the order's stars.
  if (due) {
    const wants: Want[] = [{ fruit: due.fruit, qty: due.qty, max: due.price!, fixed: true }];
    if (diceOn(s.config)) arriving.push({ id: s.nextId++, name: ORDER_CARDS[due.card].name, wants, original: clone(wants), pref: 'everyday', vp: due.vp ?? 0, order: { holder: due.holder!, price: due.price!, stake: due.staked ?? 0, ceiling: due.ceiling } });
    else arriving.unshift({ id: s.nextId++, name: ORDER_CARDS[due.card].name, wants, original: clone(wants), pref: 'everyday', order: { holder: due.holder!, price: due.price!, stake: due.staked ?? 0, ceiling: due.ceiling } });
  }
  s.firstMarket = arriving;
  // Tomorrow's queue, drawn this morning (rules 16), moves up: one expected customer face up, the walk-ins face down.
  s.forecast = s.nextForecast;
  s.queue = s.nextQueue;
  s.nextForecast = null;
  s.nextQueue = [];
  s.phase = 'stall';
  // Dice Market 2.0: the Offer step. Nothing is put in a crate: stalls place dice against customers, in the open.
  if (diceOn(s.config)) { startOffers(s); return; }
  // Rules 18: a stall with no ripe fruit on its shelf has nothing to decide: it takes no stocking turn and is treated
  // as having put nothing out (so it takes no pricing turn either).
  const empty = s.players.map((pl) => count(pl.stock, undefined, true) === 0);
  s.stalls = empty.map((e) => (e ? {} : null));
  s.crates = empty.map((e) => (e ? {} : null));
  s.bids = s.players.map(() => null);
  if (s.stalls.every((x) => x !== null)) startPricing(s);
}

// ---------- favours ----------

export interface FavourArgs { fruit?: FruitId; pos?: number; /** Scout: the id of the face-down walk-in to look at. */ customer?: number }

export function favourTargets(pl: Player, id: FavourId): {fruit: FruitId; pos: number}[] {
  return FRUITS.flatMap(fruit => pl.stock[fruit].flatMap((n, pos) => {
    const grade = stageAt(fruit, pos);
    const legal = id === 'freshen' ? grade !== 'fresh' : id === 'juice' && (grade === 'okay' || grade === 'notso');
    return n > 0 && legal ? [{ fruit, pos }] : [];
  }));
}

export function canPlayFavour(s: GameState, p: number, idx: number): string | null {
  if (!s.players[p]?.favours[idx]) return 'No such card';
  // Rules 19: in the evening every stall that has not said Lights out may play its cards, at the same time.
  const turn = s.phase === 'evening' ? eveningBlock(s, p) : activePlayer(s) !== p ? 'Not your turn' : null;
  return turn ?? favourBlock(s, p, idx);
}

/** Why this shop's card cannot be played in this phase, leaving aside whose turn it is (null: it can be played). */
function favourBlock(s: GameState, p: number, idx: number): string | null {
  const pl = s.players[p];
  const id = pl.favours[idx];
  if (!id) return 'No such card';
  if (r7On(s.config)) {
    if (!R7_FAVOURS.some(card => card === id)) return 'This card belongs to an older game';
    if (s.phase !== 'buy' || pl.boughtToday) return 'Play before your first purchase';
    if (id === 'handcart' && count(pl.stock) >= shelfSize(pl, s.config)) return 'Your rack is full';
    if (id === 'peek' && s.queue.every(c => c.seenBy?.includes(p))) return 'No unseen walk-ins today';
    if ((id === 'freshen' || id === 'juice') && !favourTargets(pl, id).length) return 'No matching fruit on your rack';
  }
  const def = FAVOURS[id];
  // Rules 18: Favoured Trade is played in its own step after prices flip, by the stall being asked (decideTie). Its
  // card may be tapped then; at any other time it cannot be played.
  if (id === 'favouredTrade') return s.phase === 'tie' ? null : 'Play this after the prices flip, if one of your prices is tied';
  if (def.when !== s.phase) return `Play this ${def.when === 'buy' ? 'on your buying turn' : 'in the evening'}`;
  if (id === 'priority' && s.day >= s.config.days) return 'This is the last day';
  // Rules 19: any number of stalls may play Priority in the same evening (rules 18 refused a second one), one card each:
  // a second card of its own could only come back.
  if (id === 'priority' && priorityPlays(s).includes(p)) return 'You have already played Priority tonight';
  if (id === 'gossip' && (s.queue.length === 0 || s.queue.every((c) => c.seenBy?.includes(p)))) return 'No walk-ins left to look at';
  if (id === 'scout' && s.queue.every((c) => c.seenBy?.includes(p))) return 'No walk-ins left to look at';
  // S9 (PLAN-110): the free piece could not land (playFavour refuses it too); the card is not offered then.
  if (id === 'freeFruit' && count(pl.stock) >= shelfSize(pl, s.config)) return 'Your shelf is full';
  if (id === 'taste' && pl.tasteDay === s.day) return 'You have already played Taste Test today';
  if (id === 'ripe' && !greenOnRack(pl) && !(favourBonus(s.config, pl, 'ripe') && greenAtMarket(s) && count(pl.stock) < shelfSize(pl, s.config))) return 'You have no Green mangoes';
  return null;
}

/** PLAN-182: the freshest place of a fruit at the Wholesale Market that has a die (ripe first; null: none there). */
function bestMarketPos(s: GameState, f: FruitId): number | null {
  const ripe = FRUIT[f].ripe.length;
  for (let i = ripe - 1; i >= 0; i--) if ((s.market[f][i] ?? 0) > 0) return i;
  for (let i = ripe; i < s.market[f].length; i++) if ((s.market[f][i] ?? 0) > 0) return i;
  return null;
}

/** PLAN-182: Green mangoes on a rack. */
export function greenOnRack(pl: Player): number {
  return pl.stock.mango.slice(FRUIT.mango.ripe.length).reduce((a, k) => a + k, 0);
}

/** PLAN-182: is there a Green mango at the Wholesale Market? */
export function greenAtMarket(s: GameState): boolean {
  return s.market.mango.slice(FRUIT.mango.ripe.length).some((k) => k > 0);
}

export function playFavour(state: GameState, p: number, idx: number, args: FavourArgs = {}): GameState {
  const why = canPlayFavour(state, p, idx);
  if (why) throw new RuleError(why);
  // Rules 18: playing Favoured Trade from the hand is the asked stall's "play it" in the tie step.
  if (state.players[p].favours[idx] === 'favouredTrade') return decideTie(state, p, true);
  const s = clone(state);
  holdEvening(s);
  const pl = s.players[p];
  const id = pl.favours[idx];
  switch (id) {
    case 'handcart':
      pl.extraBuy = 1;
      break;
    case 'juice':
    case 'freshen': {
      const pick = favourTargets(pl, id).find(t => t.fruit === args?.fruit && t.pos === args?.pos);
      if (!pick) throw new RuleError('Choose an eligible fruit on your rack');
      pl.stock[pick.fruit][pick.pos]--;
      if (id === 'freshen') pl.stock[pick.fruit][2]++;
      else { pl.cash += 2; pl.stats.earned += 2; }
      break;
    }
    case 'gossip':
      // Only this shop learns what tomorrow's walk-ins want; everyone sees the card was played.
      for (const c of s.queue) c.seenBy = [...new Set([...(c.seenBy ?? []), p])];
      // PLAN-182, bonus line: tomorrow morning it also sees the walk-ins drawn for the day after.
      if (favourBonus(s.config, pl, 'gossip')) pl.gossipAhead = s.day + 1;
      break;
    case 'freeFruit': {
      const { fruit, pos } = args;
      if (!fruit || pos === undefined || (s.market[fruit][pos] ?? 0) <= 0) throw new RuleError('Pick a piece at the Wholesale Market');
      if (count(pl.stock) >= shelfSize(pl, s.config)) throw new RuleError('Your shelf is full');
      s.market[fruit][pos]--;
      takeToShelf(pl, fruit, shelfPos(pl, fruit, pos));
      // PLAN-182, bonus line: a second die of the same fruit (the same place, or else the freshest there is).
      if (favourBonus(s.config, pl, 'freeFruit') && count(pl.stock) < shelfSize(pl, s.config)) {
        const at = (s.market[fruit][pos] ?? 0) > 0 ? pos : bestMarketPos(s, fruit);
        if (at !== null) {
          s.market[fruit][at]--;
          takeToShelf(pl, fruit, shelfPos(pl, fruit, at));
        }
      }
      break;
    }
    case 'taste':
      pl.tasteDay = s.day;
      break;
    case 'ripe': {
      const L = FRUIT.mango.ripe.length;
      // PLAN-182, bonus line: first a Green mango from the market, free (not one of the day's buys).
      if (favourBonus(s.config, pl, 'ripe') && count(pl.stock) < shelfSize(pl, s.config)) {
        for (let q = s.market.mango.length - 1; q >= L; q--) {
          if (s.market.mango[q] <= 0) continue;
          s.market.mango[q]--;
          takeToShelf(pl, 'mango', shelfPos(pl, 'mango', q));
          break;
        }
      }
      // Every Green mango ripens now: it shows 3, the lowest Fresh number (the bought dice with it).
      const at = FRUIT.mango.ripe.indexOf('fresh');
      for (const tr of [pl.stock.mango, pl.boughtFruit?.mango]) {
        if (!tr) continue;
        for (let i = L; i < tr.length; i++) { tr[at] += tr[i]; tr[i] = 0; }
      }
      break;
    }
    case 'priority':
      // Rules 19: who goes first is settled at nightfall, by today's line-up (settlePriority). Until then the Tomorrow
      // strip shows the stall that would.
      s.priorityPlayed = [...priorityPlays(s), p];
      s.priorityNext = earliest(s, s.priorityPlayed);
      break;
    case 'peek':
    case 'scout': {
      // Only this shop sees the front of one walk-in who arrives today; everyone sees the card was played.
      const c = s.queue.find((q) => q.id === args.customer && !q.seenBy?.includes(p));
      if (!c) throw new RuleError('Pick a walk-in to look at');
      c.seenBy = [...(c.seenBy ?? []), p];
      break;
    }
    case 'fridge':
      // PLAN-182, bonus line: tonight none of the stall's dice drop.
      if (favourBonus(s.config, pl, 'fridge')) pl.fridgeNight = s.day;
      // Today's purchases move with the shelf, so what rivals saw bought still matches where the pieces are.
      for (const f of FRUITS) for (const t of [pl.stock[f], pl.boughtFruit?.[f]]) {
        if (!t) continue;
        const top = freshPos(f);
        for (let i = top - 1; i >= 0; i--) {
          t[i + 1] += t[i];
          t[i] = 0;
        }
      }
      break;
  }
  pl.favours.splice(idx, 1);
  // A Priority card counts as played once it is used, at nightfall (settlePriority): one that goes back was not.
  if (id !== 'priority') pl.stats.played = [...new Set([...(pl.stats.played ?? []), id])];
  s.log.push(`${pl.name} played ${FAVOURS[id].title}`);
  return s;
}

// ---------- open stalls ----------

/** Checks what a shop puts out for sale. Returns an error message or null. */
export function validateStall(s: GameState, p: number, stall: Stall): string | null {
  const pl = s.players[p];
  for (const [f, n] of Object.entries(stall) as [FruitId, number][]) {
    if (!FRUITS.includes(f)) return 'Unknown fruit';
    if (!Number.isInteger(n) || n < 0) return 'Whole numbers only';
    if (n > count(pl.stock, f, true)) return `You only have ${count(pl.stock, f, true)} ripe ${FRUIT[f].plural.toLowerCase()}`;
  }
  return null;
}

/** The oldest pieces on a shelf for these counts: how computer shops fill their crates, and the default (rules 12). */
export function oldestCrate(pl: Player, stall: Stall): Crate {
  const out: Crate = {};
  for (const f of FRUITS) {
    let n = stall[f] ?? 0;
    if (n <= 0) continue;
    const t = new Array(pl.stock[f].length).fill(0);
    for (let i = 0; i < FRUIT[f].ripe.length && n > 0; i++) { const k = Math.min(n, pl.stock[f][i]); t[i] = k; n -= k; }
    out[f] = t;
  }
  return out;
}

/** How many of each fruit a crate holds. */
export function crateCounts(c: Crate): Stall {
  const out: Stall = {};
  for (const [f, t] of Object.entries(c) as [FruitId, number[]][]) { const n = t.reduce((a, b) => a + b, 0); if (n > 0) out[f] = n; }
  return out;
}

/** Checks a crate against the shop's shelf: whole numbers, never more than it holds in a space, and no green fruit. */
export function validateCrate(s: GameState, p: number, c: Crate): string | null {
  const pl = s.players[p];
  for (const [f, t] of Object.entries(c) as [FruitId, number[]][]) {
    if (!FRUITS.includes(f)) return 'Unknown fruit';
    if (!Array.isArray(t) || t.length !== pl.stock[f].length) return 'Something went wrong. Try again.';
    for (let i = 0; i < t.length; i++) {
      const n = t[i];
      if (!Number.isInteger(n) || n < 0) return 'Whole numbers only';
      if (n > pl.stock[f][i]) return `You don't have that many ${FRUIT[f].plural.toLowerCase()} there`;
      if (n > 0 && i >= FRUIT[f].ripe.length) return 'Green fruit can\'t be sold yet';
    }
  }
  return null;
}

/**
 * Opens a shop's stall. Rules 12: `crate` names the exact pieces (a person's choice on the shelf); without it the
 * crate takes the oldest pieces for the counts in `stall` (computer shops, older clients).
 */
export function openStall(state: GameState, p: number, stall: Stall, crate?: Crate): GameState {
  // A Dice Market has no crate: its 'stall' step is the Offer step (placeDie, passOffer).
  if (diceOn(state.config)) throw new RuleError('Place your dice against the customers');
  requireActive(state, p, 'stall');
  const bad = crate ? validateCrate(state, p, crate) : validateStall(state, p, stall);
  if (bad) throw new RuleError(bad);
  const c = crate ?? oldestCrate(state.players[p], stall);
  const counts = crateCounts(c);
  const err = validateStall(state, p, counts);
  if (err) throw new RuleError(err);
  const s = clone(state);
  s.stalls[p] = counts;
  (s.crates ??= s.players.map(() => null))[p] = Object.fromEntries(Object.entries(c).filter(([, t]) => t.some((n) => n > 0))) as Crate;
  if (s.stalls.every((x) => x !== null)) startPricing(s);
  return s;
}

/** The pieces in a shop's crate today as a full shelf shape (zeros elsewhere); before it has opened, its whole shelf. */
export function crateStock(s: GameState, p: number): Stock {
  const pl = s.players[p];
  const c = s.crates?.[p] ?? (s.stalls[p] ? oldestCrate(pl, s.stalls[p]!) : null);
  if (!c) return pl.stock;
  const out = {} as Stock;
  for (const f of FRUITS) out[f] = c[f] ? [...c[f]!] : new Array(pl.stock[f].length).fill(0);
  return out;
}

/**
 * Rules 14: a shop's crate as the row of customers finds it, after a standing order collected today has taken its
 * pieces. Rules 18: the order takes pieces from its holder's crate only (Fresh or Okay, freshest first), so only the
 * holder's crate changes; a rival's is left alone. Without an order due it is the crate.
 */
export function rowStock(s: GameState, p: number): Stock {
  const due = orderDueToday(s);
  const mine = crateStock(s, p);
  if (!due || due.holder !== p || !s.crates || s.crates[p] === null) return mine;
  const f = due.fruit;
  const out = { ...mine, [f]: [...mine[f]] } as Stock;
  let need = due.qty;
  for (let pos = FRUIT[f].ripe.length - 1; pos >= 0 && need > 0; pos--) {
    if (stageAt(f, pos) === 'notso') continue;
    const take = Math.min(need, out[f][pos]);
    out[f][pos] -= take;
    need -= take;
  }
  return out;
}

/** Pieces of a fruit a shop has left for the row of customers today (see rowStock). */
export function rowCount(s: GameState, p: number, f: FruitId): number {
  return rowStock(s, p)[f].reduce((a, b) => a + b, 0);
}

/**
 * Rules 15: how many pieces a stall put out today (null until it has opened). Stalls are secret: from the moment every
 * stall is open until the bell, this number is all a rival may know about a crate.
 */
export function outCount(s: GameState, p: number): number | null {
  const known = s.out?.[p];
  if (known !== undefined && known !== null) return known;
  const st = s.stalls[p];
  return st ? FRUITS.reduce((a, f) => a + (st[f] ?? 0), 0) : null;
}

/**
 * Rules 15, secret stalls: the game as stall `seat` may see it. A rival's shelf is never shown (blank here). A rival's
 * crate is blank from stocking until the bell: while stalls are opening only whether it has opened is known, and once
 * every stall is open, how many pieces it holds (`out`). At the bell every crate opens with the prices. Buying is done
 * in the open, so with `memory` the rivals' shelves are kept, as a stall that watched every purchase and sale would
 * know them; a crate is never kept. Rules 18: what a stall bought today is public until the bell (`boughtFruit` stays
 * on every player in this view); with `memory` 'today' a rival's shelf holds just those pieces, as a stall that
 * remembers nothing older would know it. Everything the screen shows a person, and every computer stall's pricing,
 * starts from this view, so nothing secret can leak into either.
 */
export function publicView(state: GameState, seat: number, memory: boolean | 'today' = false): GameState {
  const s = clone(state);
  const bid = s.phase === 'bid';
  const shut = s.phase === 'stall' || bid;
  if (shut) s.out = s.players.map((_, i) => (bid ? outCount(state, i) : null));
  else delete s.out;
  // Rules 17: while the standing order is bid for, everyone sees who is bidding and who passed, never a rival's price.
  if (s.phase === 'order' && s.standing) s.standing.bids = s.standing.bids.map((b, i) => (i !== seat && typeof b === 'number' ? 'in' : b));
  // Rules 18, the tie step: who is being asked is public (as at a table); who will be asked next is not.
  if (s.tieAsk) s.tieAsk = s.tieAsk.slice(0, 1);
  s.players.forEach((pl, i) => {
    if (i === seat) return;
    // Dice Market: every stall's rack stands open on the table, so every shelf is public (PLAN-145: unless the racks
    // are hidden; `hideDiceSecrets` then blanks them).
    if (diceOn(s.config)) { /* the shelf is kept */ }
    else if (memory === 'today') pl.stock = boughtStock(pl);
    else if (!memory) for (const f of FRUITS) pl.stock[f] = pl.stock[f].map(() => 0);
    if (shut) {
      if (s.stalls[i]) s.stalls[i] = {};
      if (s.crates?.[i]) s.crates[i] = {};
    }
  });
  if (diceOn(s.config)) hideDiceSecrets(s, seat, memory);
  return s;
}

/**
 * Dice Market 2.0: what a view made for stall `seat` must not hold. Placements, racks, cash, the market and collected
 * cards are public. Secret: a rival's asking prices until every price is in (who has decided is public: a rival's
 * list is null while it decides and empty once it has); the order of every deck; and the front of a walk-in still
 * face down for this stall (only the fruit kinds on its back stay: no name, numbers, prices, type or stars).
 * PLAN-149 (`hiddenFavours`): and which favour cards a rival holds or won today (how many is public: `FAVOUR_BACK`).
 */
function hideDiceSecrets(s: GameState, seat: number, memory: boolean | 'today') {
  if (s.phase === 'bid' && s.asks) s.asks = s.asks.map((a, i) => (i === seat || a === null ? a : []));
  if (s.phase === 'bid' && s.fruitAsks) s.fruitAsks = s.fruitAsks.map((a, i) => (i === seat || a === null ? a : {}));
  if (rackHidden(s.config)) hideRacks(s, seat, memory);
  else delete s.rackCount;
  // A card still face down for this stall is folded into the deck list: otherwise the deck's contents alone would
  // name it (every card that is neither in the deck, in the row, discarded nor collected). The list is then "the
  // cards this stall has not seen the front of", in no order.
  const cards = customerCards(s.config);
  for (const c of [...s.queue, ...s.nextQueue]) {
    if (!c.walkIn || c.seenBy?.includes(seat)) continue;
    const i = cards.findIndex((x) => x.name === c.name);
    if (i >= 0) s.customerDeck.push(i);
  }
  s.customerDeck.sort((a, b) => a - b);
  s.customerDiscard?.sort((a, b) => a - b);
  // The game's random state fixes every later shuffle and draw: no view carries it.
  s.rng = 0;
  s.farmerDeck.sort((a, b) => a - b);
  s.eventDeck.sort((a, b) => a - b);
  // PLAN-149: ... and the order deck's: it would name the next Market Day's standing order.
  s.orderDeck?.sort((a, b) => a - b);
  if (diceRules(s.config).hiddenFavours) {
    // A rival's cards are folded into the deck list, as a face-down walk-in is: otherwise the deck's contents would
    // name them between them (at two stalls, exactly). The list is then "the favour cards this stall cannot see".
    s.players.forEach((pl, i) => {
      if (i === seat) return;
      s.favourDeck.push(...pl.favours);
      pl.favours = pl.favours.map(() => FAVOUR_BACK);
      // PLAN-179: the cards a Charmer is choosing between are as secret as its hand.
      if (pl.favourOffer) {
        s.favourDeck.push(...pl.favourOffer.flat());
        pl.favourOffer = pl.favourOffer.map((o) => o.map(() => FAVOUR_BACK));
      }
    });
    if (s.results) s.results.favours = s.results.favours.map((f) => (f.player === seat ? f : { player: f.player, customer: f.customer, favour: FAVOUR_BACK }));
  }
  s.favourDeck.sort();
  const back = (c: Customer): Customer => {
    if (!c.walkIn || c.seenBy?.includes(seat)) return c;
    // In the fixed order of the fruits, not the card's own: the printed order would narrow which card it is.
    const wants = FRUITS.filter((f) => c.wants.some((w) => w.fruit === f)).map((fruit) => ({ fruit, qty: 0, max: 0 }));
    return { id: c.id, name: '', wants, original: wants.map((w) => ({ ...w })), walkIn: true, seenBy: c.seenBy };
  };
  s.queue = s.queue.map(back);
  s.nextQueue = s.nextQueue.map(back);
}

/**
 * PLAN-145, hidden racks: a rival's dice are secret until it places them on a customer. In a view made for `seat`,
 * every other stall's shelf holds only the dice it has standing on customers (the Offer and Price steps; once the
 * rush is settled the dice that did not sell are back on its hidden rack, and what sold is in the results), and
 * `rackCount` says how many dice each stall really holds. Buying is done in the open: while stalls buy, what a rival
 * took today stays on show (`boughtFruit`); a view with `memory` keeps it all day and adds those dice to the shelf
 * (the larger of the two counts in each space), as a stall that watched today's buying would know them. Nothing older
 * is ever kept. The Shade Cloth's fruit is blanked too: it names a fruit the stall holds.
 */
function hideRacks(s: GameState, seat: number, memory: boolean | 'today') {
  s.rackCount = s.players.map((pl) => count(pl.stock));
  const offering = s.phase === 'stall' || s.phase === 'bid';
  s.players.forEach((pl, i) => {
    if (i === seat) return;
    const known = memory ? boughtStock(pl) : null;
    for (const f of FRUITS) pl.stock[f] = pl.stock[f].map((_, pos) => known?.[f][pos] ?? 0);
    if (offering) {
      const mine = (s.placements ?? []).filter((x) => x.player === i);
      for (const f of FRUITS) pl.stock[f] = pl.stock[f].map((n, pos) => Math.max(n, mine.filter((x) => x.fruit === f && x.pos === pos).length));
    }
    if (!memory && s.phase !== 'buy') delete pl.boughtFruit;
    if (pl.shade !== undefined) pl.shade = null;
  });
}

/** Fruit a shop has out for sale today. */
export function forSale(s: GameState, p: number, f: FruitId): number {
  return s.stalls[p]?.[f] ?? 0;
}

function startPricing(s: GameState) {
  s.phase = 'bid';
  // A shop with nothing out for sale has nothing to price.
  s.bids = s.players.map((_, p) => (FRUITS.some((f) => forSale(s, p, f) > 0) ? null : []));
  if (s.bids.every((b) => b !== null)) afterFlip(s);
}

// ---------- pricing ----------

/** Checks a shop's secret prices: one whole-dollar price for each fruit it put out. */
export function validatePrices(s: GameState, p: number, posts: Post[]): string | null {
  const seen = new Set<FruitId>();
  for (const b of posts) {
    if (!FRUITS.includes(b.fruit)) return 'Unknown fruit';
    if (seen.has(b.fruit)) return 'One price per fruit';
    seen.add(b.fruit);
    if (forSale(s, p, b.fruit) <= 0) return `You have no ${FRUIT[b.fruit].plural.toLowerCase()} in your crate`;
    if (!Number.isInteger(b.price)) return 'Whole numbers only';
    if (b.price < minPrice(s, b.fruit)) return 'Prices start at $1';
    if (b.price > maxPrice(s, b.fruit)) return `Price Controls: the most you can charge for ${FRUIT[b.fruit].plural.toLowerCase()} today is $${maxPrice(s, b.fruit)}`;
  }
  for (const f of FRUITS) if (forSale(s, p, f) > 0 && !seen.has(f)) return `Set a price for your ${FRUIT[f].plural.toLowerCase()}`;
  return null;
}

/** The Price step. Standard game: a shop's secret price per fruit it put out (`posts`). Dice Market with
 *  `fruitPricing` (PLAN-145): a stall's secret unit price per fruit kind it placed (`FruitPrices`; see
 *  `submitFruitPrices`). */
export function submitPrices(state: GameState, p: number, posts: Post[] | FruitPrices): GameState {
  if (!Array.isArray(posts)) return submitFruitPrices(state, p, posts);
  // A Dice Market takes no list of posts: its 'bid' step is one unit price per fruit kind placed (`FruitPrices`) or,
  // with `fruitPricing` off, one asking price per customer (submitAsks).
  if (fruitPricingOn(state.config)) throw new RuleError('Set a price for each fruit you offered');
  if (diceOn(state.config)) throw new RuleError('Set an asking price for each customer');
  requireActive(state, p, 'bid');
  const s = clone(state);
  const err = validatePrices(s, p, posts);
  if (err) throw new RuleError(err);
  s.bids[p] = posts.map((b) => ({ fruit: b.fruit, price: b.price }));
  if (s.bids.every((b) => b !== null)) afterFlip(s);
  return s;
}

// ---------- Dice Market 2.0: the Offer step, the Price step and the rush ----------
// After buying, the phases keep the standard game's names so the app's flow is the same:
//   'stall'  the Offer step. In today's buying order, round and round, the stall whose turn it is places ONE die from
//            its rack against one customer, or passes (final for the day). Everything is public as it happens.
//   'bid'    the Price step. Every stall with an offer secretly sets its prices. PLAN-145 (`fruitPricing`): one
//            whole-dollar unit price per fruit kind it placed, the same for every customer; a die priced above a
//            card's own price is not eligible for that customer (`ceiling` 'out'). With `fruitPricing` off: one
//            whole-dollar asking price per customer.
//   'reveal' the rush. Customers are settled one at a time in row order; each buys from one stall.

/** Empties the day's offer state (at dawn and when the reveal is finished). */
function clearOffers(s: GameState) {
  s.placements = [];
  s.offerPassed = s.players.map(() => false);
  delete s.offerTurn;
  delete s.asks;
  delete s.fruitAsks;
}

/** The Offer step opens: nobody has placed or passed; the first stall in today's buying order that can place is up. */
function startOffers(s: GameState) {
  clearOffers(s);
  nextOfferTurn(s, -1);
}

/**
 * The standard game's crate and price fields (`stalls`, `crates`, `bids`) hold nothing in a Dice Market. They are kept
 * in step with the mode's own state only so that code written for the standard flow reads the step correctly: a
 * stall's entry is null while it may still place (it has not passed) and empty once it has; its `bids` entry is null
 * while its asking prices are awaited and empty otherwise. The rules never read them in a Dice Market.
 */
function mirrorSteps(s: GameState) {
  const passed = s.offerPassed ?? s.players.map(() => true);
  const offering = s.phase === 'stall';
  s.stalls = s.players.map((_, p) => (offering && !passed[p] ? null : {}));
  s.crates = s.players.map((_, p) => (offering && !passed[p] ? null : {}));
  s.bids = s.players.map((_, p) => (s.phase === 'bid' && s.asks?.[p] === null ? null : []));
}

/** Moves the Offer step on from place `from` in the buying order: the next stall that has not passed and still has a
 *  legal placement is up. A stall with no legal placement is passed automatically (it can never get one back: what
 *  it may place depends only on its own rack and its own placements). When every stall has passed, the Price step
 *  begins. */
function nextOfferTurn(s: GameState, from: number) {
  const n = s.order.length;
  const passed = (s.offerPassed ??= s.players.map(() => false));
  // Every stall with nothing left to place is passed now, not when its turn comes round: the table sees it at once.
  s.players.forEach((_, p) => { if (!passed[p] && !canPlaceAny(s, p)) passed[p] = true; });
  // PLAN-150 (`offerOrder` 'reverse'): the turn goes from the last buyer towards the first. `from` -1 opens the step.
  const dir = diceRules(s.config).offerOrder === 'reverse' ? -1 : 1;
  const start = from < 0 ? (dir > 0 ? -1 : n) : from;
  for (let k = 1; k <= n; k++) {
    const at = (((start + dir * k) % n) + n) % n;
    const p = s.order[at];
    if (passed[p]) continue;
    s.offerTurn = at;
    mirrorSteps(s);
    return;
  }
  delete s.offerTurn;
  startAsks(s);
}

/** A stall's rack without the dice it has placed today: what it still has free to place (green dice included, though
 *  they cannot be placed). The shape of a shelf. */
export function freeDice(s: GameState, p: number): Stock {
  const out = {} as Stock;
  for (const f of FRUITS) out[f] = [...s.players[p].stock[f]];
  for (const x of s.placements ?? []) if (x.player === p) out[x.fruit][x.pos]--;
  return out;
}

/** The dice stall `p` has placed today, on every customer or on one. */
export function placedBy(s: GameState, p: number, customerId?: number): Placement[] {
  return (s.placements ?? []).filter((x) => x.player === p && (customerId === undefined || x.customer === customerId));
}

/** Today's customer with this id, if they are in the row. */
export function rowCustomer(s: GameState, customerId: number): Customer | undefined {
  return rowCustomers(s).find((c) => c.id === customerId);
}

/** PLAN-149: the cards dice can be placed on in the Offer step, in row order: today's customers, then the standing
 *  order due today (only its holder may place there). */
export function placeCards(s: GameState): Customer[] {
  const o = diceOrderCard(s);
  return o ? [...rowCustomers(s), o] : rowCustomers(s);
}
/** One of `placeCards` by its id. */
export function placeCard(s: GameState, customerId: number): Customer | undefined {
  return placeCards(s).find((c) => c.id === customerId);
}

/** PLAN-149: the dice stall `p` has placed on the standing order due today (none unless it holds it). */
export function orderPlaced(s: GameState, p: number): Placement[] {
  const o = diceOrderCard(s);
  return o ? placedBy(s, p, o.id) : [];
}

/** Why stall `p` may not place a die of fruit `f` at rack position `pos` against this customer, whoever's turn it is
 *  (null: it may). */
function placeBlock(s: GameState, p: number, customerId: number, f: FruitId, pos: number): string | null {
  const pl = s.players[p];
  const c = placeCard(s, customerId);
  if (!pl || !c) return 'That customer is not here today';
  // PLAN-149: only its holder delivers a standing order.
  if (c.order && c.order.holder !== p) return `Only ${s.players[c.order.holder]?.name ?? 'its holder'} can deliver this order`;
  if (!FRUITS.includes(f) || !Number.isInteger(pos) || pos < 0 || pos >= pl.stock[f].length) return 'No such die';
  if (freeDice(s, p)[f][pos] <= 0) return pl.stock[f][pos] > 0 ? 'That die is already placed' : 'You have no such die';
  if (pos >= FRUIT[f].ripe.length) return 'A green die can\'t be sold yet';
  const who = lookOf(c.name).title;
  const want = c.wants.reduce((a, w) => a + (w.fruit === f ? w.qty : 0), 0);
  if (want <= 0) return `${who} does not want ${FRUIT[f].plural.toLowerCase()}`;
  if (!acceptsStage(c.pref, stageAt(f, pos))) return `${who} takes ${PREF_INFO[c.pref ?? 'everyday'].short} only`;
  if (placedBy(s, p, customerId).filter((x) => x.fruit === f).length >= want) return `${who} wants only ${want} ${(want === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase()}`;
  return null;
}

/** The customers (ids, in row order) stall `p` could place this die against: it is free, ripe, of a freshness the
 *  customer accepts, and the stall has not already placed as many of that fruit as the customer wants. */
export function legalCustomers(s: GameState, p: number, f: FruitId, pos: number): number[] {
  if (!diceOn(s.config) || s.phase !== 'stall') return [];
  return placeCards(s).filter((c) => placeBlock(s, p, c.id, f, pos) === null).map((c) => c.id);
}

/** Does stall `p` have any legal placement left today? */
export function canPlaceAny(s: GameState, p: number): boolean {
  const free = freeDice(s, p);
  return FRUITS.some((f) => free[f].some((n, pos) => n > 0 && pos < FRUIT[f].ripe.length && placeCards(s).some((c) => placeBlock(s, p, c.id, f, pos) === null)));
}

export function canPlaceDie(s: GameState, p: number, customerId: number, f: FruitId, pos: number): string | null {
  if (!diceOn(s.config) || s.phase !== 'stall' || activePlayer(s) !== p) return 'Not your turn';
  return placeBlock(s, p, customerId, f, pos);
}

/** The Offer step: the stall whose turn it is places one die against one customer. */
export function placeDie(state: GameState, p: number, customerId: number, f: FruitId, pos: number): GameState {
  const why = canPlaceDie(state, p, customerId, f, pos);
  if (why) throw new RuleError(why);
  const s = clone(state);
  (s.placements ??= []).push({ player: p, customer: customerId, fruit: f, pos });
  // PLAN-150 (`offerTurns` 'once'): the stall keeps its turn and places as many dice as it likes, then says it is done
  // (`passOffer`). It keeps the turn with nothing left to place too, so it can still take a die back (`takeBackDie`).
  if (diceRules(s.config).offerTurns === 'once') { mirrorSteps(s); return s; }
  nextOfferTurn(s, s.offerTurn ?? -1);
  return s;
}

export function canPassOffer(s: GameState, p: number): string | null {
  return !diceOn(s.config) || s.phase !== 'stall' || activePlayer(s) !== p ? 'Not your turn' : null;
}

/** PLAN-150 (`offerTurns` 'once'): may stall `p` take back the die it placed last? Only in its own turn. */
export function canTakeBackDie(s: GameState, p: number): string | null {
  if (!diceOn(s.config) || s.phase !== 'stall' || activePlayer(s) !== p) return 'Not your turn';
  if (diceRules(s.config).offerTurns !== 'once') return 'A placed die stays where it is';
  return placedBy(s, p).length ? null : 'No die placed yet';
}

/** PLAN-150 (`offerTurns` 'once'): the stall whose turn it is takes back the die it placed last; it goes back on its
 *  rack and the stall carries on placing. */
export function takeBackDie(state: GameState, p: number): GameState {
  const why = canTakeBackDie(state, p);
  if (why) throw new RuleError(why);
  const s = clone(state);
  const at = s.placements!.map((x) => x.player).lastIndexOf(p);
  s.placements!.splice(at, 1);
  mirrorSteps(s);
  return s;
}

/** Lift one matching piece for a preview. Other copies on the same card, even identical ones, stay put. */
function liftOffer(s: GameState, p: number, from: number, fruit: FruitId, pos: number): GameState | null {
  if (canTakeBackDie(s, p) || !s.placements) return null;
  for (let i = s.placements.length - 1; i >= 0; i--) {
    const x = s.placements[i];
    if (x.player === p && x.customer === from && x.fruit === fruit && x.pos === pos) {
      return { ...s, placements: s.placements.filter((_, j) => j !== i) };
    }
  }
  return null;
}

/** A destination is checked as if this piece were back on its owner's rack. */
export function legalMoves(s: GameState, p: number, from: number, fruit: FruitId, pos: number): number[] {
  const lifted = liftOffer(s, p, from, fruit, pos);
  return lifted ? legalCustomers(lifted, p, fruit, pos).filter(id => id !== from) : [];
}

/** Reposition a piece in one action. A failed drop leaves every offer in place. */
function moveOffer(s: GameState, p: number, a: Extract<Action, { kind: 'moveOffer' }>): GameState {
  const lifted = liftOffer(s, p, a.from, a.fruit, a.pos);
  if (!lifted) throw new RuleError('That offer cannot be moved');
  if (a.customer === a.from) throw new RuleError('That fruit is already on this card');
  if (a.customer === null) return clone(lifted);
  return placeDie(lifted, p, a.customer, a.fruit, a.pos);
}

/** Apply the same checks as manual offers. Nothing is committed until every new piece fits. */
function addOffers(s: GameState, p: number, offers: Omit<Placement, 'player'>[]): GameState {
  if (canPassOffer(s, p) || diceRules(s.config).offerTurns !== 'once') throw new RuleError('Cannot add offers now');
  if (!Array.isArray(offers) || !offers.length || offers.length > count(freeDice(s, p), undefined, true)) {
    throw new RuleError('Check how many pieces are available');
  }
  for (const x of offers) {
    if (!x || typeof x !== 'object') throw new RuleError('Invalid offer');
    s = placeDie(s, p, x.customer, x.fruit, x.pos);
  }
  return s;
}

/** The Offer step: the stall whose turn it is passes. It places no more dice today. (PLAN-150, `offerTurns` 'once':
 *  this is "Done": the stall's one turn ends, with or without dice placed.) */
export function passOffer(state: GameState, p: number): GameState {
  const why = canPassOffer(state, p);
  if (why) throw new RuleError(why);
  const s = clone(state);
  (s.offerPassed ??= s.players.map(() => false))[p] = true;
  nextOfferTurn(s, s.offerTurn ?? -1);
  return s;
}

/** The Price step opens: a stall with no offer has nothing to price. With no offer at all the rush follows at once. */
function startAsks(s: GameState) {
  s.phase = 'bid';
  // (PLAN-149: dice standing on an order are not priced: a stall that placed nowhere else has nothing to decide.)
  s.asks = s.players.map((_, p) => (offerCustomers(s, p).length ? null : []));
  if (fruitPricingOn(s.config)) s.fruitAsks = s.asks.map((a) => (a === null ? null : {}));
  mirrorSteps(s);
  if (s.asks.every((a) => a !== null)) resolveDice(s);
}

/** The customers (ids, in row order) stall `p` has placed dice on today: it owes an asking price for each. */
export function offerCustomers(s: GameState, p: number): number[] {
  return rowCustomers(s).filter((c) => placedBy(s, p, c.id).length > 0).map((c) => c.id);
}

/** What a customer pays today for one die of a fruit on its card: the card's price with today's event (a guest's
 *  price is fixed). 0 when the fruit is not on the card. */
export function cardPrice(s: GameState, c: Customer, f: FruitId): number {
  const w = c.wants.find((x) => x.fruit === f);
  return w ? effectiveMax(s, w, c.generous) : 0;
}

/** The lowest asking price for a customer (PLAN-145, `fruitPricing`: the lowest unit price for a fruit). */
export function minAsk(s: GameState): number {
  return diceRules(s.config).minAsk;
}

/** The highest price stall `p` may ask this customer for what it has offered: the card's price today for each die
 *  placed; a Premium Display adds `premiumAsk` for each Fresh die (never for a guest). 0 with no offer. Only the
 *  one-price-per-customer rule (`fruitPricing` off) reads it; with `fruitPricing` see `fruitPriceMax` and `offerAt`. */
export function maxAsk(s: GameState, p: number, customerId: number): number {
  const c = rowCustomer(s, customerId);
  if (!c) return 0;
  const rules = diceRules(s.config);
  const display = !c.guest && s.players[p].upgrades.includes('premium') ? rules.premiumAsk : 0;
  const mine = placedBy(s, p, customerId);
  const fresh = mine.filter((x) => stageAt(x.fruit, x.pos) === 'fresh').length;
  return mine.reduce((a, x) => a + cardPrice(s, c, x.fruit), 0) + display * (displayFirstOnly(s.config, s.players[p]) ? Math.min(1, fresh) : fresh);
}

/** Checks a stall's asking prices: one whole-dollar price for each customer it placed dice on, from `minAsk` to
 *  `maxAsk`. Returns an error message or null. */
export function validateAsks(s: GameState, p: number, asks: Ask[]): string | null {
  const mine = offerCustomers(s, p);
  const seen = new Set<number>();
  for (const a of asks) {
    if (!mine.includes(a.customer)) return 'You placed no dice on that customer';
    if (seen.has(a.customer)) return 'One price per customer';
    seen.add(a.customer);
    const who = lookOf(rowCustomer(s, a.customer)?.name ?? '').title;
    if (!Number.isInteger(a.price)) return 'Whole dollars only';
    if (a.price < minAsk(s)) return `Asking prices start at $${minAsk(s)}`;
    const max = maxAsk(s, p, a.customer);
    if (a.price > max) return `The most ${who} pays for your offer is $${max}`;
  }
  for (const id of mine) if (!seen.has(id)) return `Set an asking price for ${lookOf(rowCustomer(s, id)?.name ?? '').title}`;
  return null;
}

export function canSubmitAsks(s: GameState, p: number, asks: Ask[]): string | null {
  if (!diceOn(s.config) || s.phase !== 'bid' || !s.asks || !s.players[p]) return 'Not now';
  if (fruitPricingOn(s.config)) return 'Set a price for each fruit you offered';
  if (s.asks[p] !== null) return 'Your prices are in';
  return validateAsks(s, p, asks);
}

/** The Price step (with `fruitPricing` off): stall `p`'s asking prices, in secret. They cannot be changed. Every stall still deciding may send
 *  its prices, in any order; when the last is in, all are shown together and the rush is settled. */
export function submitAsks(state: GameState, p: number, asks: Ask[]): GameState {
  const why = canSubmitAsks(state, p, asks);
  if (why) throw new RuleError(why);
  const s = clone(state);
  s.asks![p] = asks.map((a) => ({ customer: a.customer, price: a.price }));
  mirrorSteps(s);
  if (s.asks!.every((a) => a !== null)) resolveDice(s);
  return s;
}

// ----- PLAN-145: one unit price per fruit kind (`fruitPricing`) -----

/** The fruit kinds stall `p` has placed on customers today, in FRUITS order: it owes one unit price for each. */
export function priceFruits(s: GameState, p: number): FruitId[] {
  const mine = placedBy(s, p).filter((x) => rowCustomer(s, x.customer));
  return FRUITS.filter((f) => mine.some((x) => x.fruit === f));
}

/** The highest unit price stall `p` may set for a fruit: the highest price today among the customers it placed that
 *  fruit on (above a customer's own price its dice are not eligible there). 0 when it placed none. */
export function fruitPriceMax(s: GameState, p: number, f: FruitId): number {
  let top = 0;
  for (const x of placedBy(s, p)) {
    const c = x.fruit === f ? rowCustomer(s, x.customer) : undefined;
    if (c) top = Math.max(top, cardPrice(s, c, f));
  }
  return top;
}

/** Checks a stall's unit prices: one whole-dollar price for each fruit kind it placed today and for no other, from
 *  `minAsk` to `fruitPriceMax`. Returns an error message or null. */
export function validateFruitPrices(s: GameState, p: number, prices: FruitPrices): string | null {
  const mine = priceFruits(s, p);
  for (const [key, price] of Object.entries(prices)) {
    if (price === undefined) continue;
    const f = FRUITS.find((x) => x === key);
    if (!f) return 'Unknown fruit';
    const plural = FRUIT[f].plural.toLowerCase();
    if (!mine.includes(f)) return `You offered no ${plural} today`;
    if (typeof price !== 'number' || !Number.isInteger(price)) return 'Whole dollars only';
    if (price < minAsk(s)) return `Prices start at $${minAsk(s)}`;
    const max = fruitPriceMax(s, p, f);
    if (price > max) return `Nobody you offered ${plural} to pays more than $${max} for one`;
  }
  for (const f of mine) if (prices[f] === undefined) return `Set a price for your ${FRUIT[f].plural.toLowerCase()}`;
  return null;
}

/** What stall `p`'s offer to one customer comes to under a set of unit prices (see `offerAt`). */
export interface PricedOffer {
  /** The eligible dice: they count for quantity, total, freshness and filling the card, and are sold if the stall wins. */
  dice: { fruit: FruitId; pos: number }[];
  /** The dice too dear for this customer ('out' rule): not part of the offer; they go back to the rack. */
  out: { fruit: FruitId; pos: number }[];
  /** The offer's total: what the eligible dice cost the customer. */
  ask: number;
  /** What a Premium Display adds for the stall if it wins (not part of the total the customer compares). */
  premium: number;
  /** PLAN-182: what the Specialty Stand and Taste Test add if these dice sell (absent when nothing). */
  bonus?: number;
  /** The eligible dice fill every piece on the card. */
  complete: boolean;
}

/**
 * PLAN-145: stall `p`'s offer to a customer under these unit prices, from the dice it has placed there. A die of a
 * fruit priced above what the card pays for it today is not eligible (`ceiling` 'out'); under 'cap' every die is
 * eligible and counts the lower of the two prices. A fruit with no price given counts at its top price
 * (`fruitPriceMax`). Changes nothing: the screens and the computers use it to try prices out, and the rush settles by it.
 */
export function offerAt(s: GameState, p: number, customerId: number, prices: FruitPrices): PricedOffer {
  const offer: PricedOffer = { dice: [], out: [], ask: 0, premium: 0, complete: false };
  const c = rowCustomer(s, customerId);
  const pl = s.players[p];
  if (!c || !pl) return offer;
  const rules = diceRules(s.config);
  const display = !c.guest && pl.upgrades.includes('premium') ? rules.premiumAsk : 0;
  for (const x of placedBy(s, p, customerId)) {
    const top = cardPrice(s, c, x.fruit);
    const unit = prices[x.fruit] ?? fruitPriceMax(s, p, x.fruit);
    const die = { fruit: x.fruit, pos: x.pos };
    if (rules.ceiling === 'out' && unit > top) { offer.out.push(die); continue; }
    offer.dice.push(die);
    offer.ask += Math.min(unit, top);
    // PLAN-149 (`premiumFirst`): the display pays for the first Fresh die of the offer only (PLAN-182: every one with
    // a Cold Room).
    if (stageAt(x.fruit, x.pos) === 'fresh' && !(displayFirstOnly(s.config, pl) && offer.premium > 0)) offer.premium += display;
  }
  const bonus = standTip(s.config, pl, offer.dice) + tasteTip(s, pl, c, offer.dice);
  if (bonus) offer.bonus = bonus;
  const wants = c.wants.filter((w) => w.qty > 0);
  offer.complete = offer.dice.length > 0 && wants.every((w) => offer.dice.filter((d) => d.fruit === w.fruit).length === w.qty);
  return offer;
}

export function canSubmitPrices(s: GameState, p: number, prices: FruitPrices): string | null {
  if (!diceOn(s.config) || s.phase !== 'bid' || !s.asks || !s.players[p]) return 'Not now';
  if (!fruitPricingOn(s.config)) return 'Set an asking price for each customer';
  if (s.asks[p] !== null) return 'Your prices are in';
  return validateFruitPrices(s, p, prices);
}

/** The Price step with `fruitPricing`: stall `p`'s unit prices, in secret. They cannot be changed. Every stall still
 *  deciding may send its prices, in any order; when the last is in, all are shown together and the rush is settled.
 *  `asks[p]` is filled with each customer's total (0 when no die is eligible there), so "who has decided" reads as
 *  it always has. */
function submitFruitPrices(state: GameState, p: number, prices: FruitPrices): GameState {
  const why = canSubmitPrices(state, p, prices);
  if (why) throw new RuleError(why);
  const s = clone(state);
  const mine: FruitPrices = {};
  for (const f of priceFruits(s, p)) mine[f] = prices[f];
  (s.fruitAsks ??= s.players.map(() => null))[p] = mine;
  s.asks![p] = offerCustomers(s, p).map((id) => ({ customer: id, price: offerAt(s, p, id, mine).ask }));
  mirrorSteps(s);
  if (s.asks!.every((a) => a !== null)) resolveDice(s);
  return s;
}

/** Stall `p`'s unit price for a fruit (null: none, or hidden in this view). */
export function fruitAskOf(s: GameState, p: number, f: FruitId): number | null {
  return s.fruitAsks?.[p]?.[f] ?? null;
}

/** Stall `p`'s asking price for a customer (null: none, or hidden in this view). */
export function askOf(s: GameState, p: number, customerId: number): number | null {
  return s.asks?.[p]?.find((a) => a.customer === customerId)?.price ?? null;
}

/** A stall's stars from customers: the VP of the customer cards it completed. */
export function vpOf(s: GameState, p: number): number {
  return (s.players[p]?.cards ?? []).reduce((a, c) => a + c.vp, 0);
}

/** PLAN-149: the dollars that make one more star at the end of this game (0: cash is not counted as stars). A game
 *  finished under the rules before PLAN-149 keeps its result. */
export function cashPerStar(s: GameState): number {
  if (!starsOn(s.config)) return 0; // PLAN-169: no stars, so cash is never turned into them
  if (s.phase === 'over' && (s.diceVersion ?? 0) < DICE_CASH_STARS_FROM) return 0;
  return Math.max(0, Math.floor(diceRules(s.config).cashPerStar));
}

/** PLAN-149: the stars stall `p`'s leftover cash is worth: one for every whole `cashPerStar` dollars. Cash is counted
 *  once, when the game is over: 0 before that (see `cashStarsNow` for "if the game ended now"). */
export function cashStars(s: GameState, p: number): number {
  return s.phase === 'over' ? cashStarsNow(s, p) : 0;
}

/** PLAN-149: the stars stall `p`'s cash would be worth if the game ended now. */
export function cashStarsNow(s: GameState, p: number): number {
  const rate = cashPerStar(s);
  return rate > 0 ? Math.floor(Math.max(0, s.players[p]?.cash ?? 0) / rate) : 0;
}

/** PLAN-149: the dollars stall `p` has left once its cash has been counted as stars: the first tie-break. Before the
 *  game is over, all its cash. */
export function cashLeft(s: GameState, p: number): number {
  const cash = s.players[p]?.cash ?? 0;
  const rate = cashPerStar(s);
  return s.phase === 'over' && rate > 0 ? cash - cashStars(s, p) * rate : cash;
}

/** PLAN-149: a stall's score in a Dice Market: its stars from customers and, once the game is over, from its cash. */
export function starsOf(s: GameState, p: number): number {
  return vpOf(s, p) + cashStars(s, p);
}

/**
 * The rush of a Dice Market. Customers are settled one at a time in row order. Among the stalls with an offer on a
 * customer the winner has, in this order: the most dice offered; the lowest asking price; the highest total on its
 * offered dice; the Haggler perk; the earlier place in today's buying order. The customer buys from that one stall:
 * it is paid its asking price (a Juice Bar adds `juiceTip` for each Okay or Soft die) and its offered dice leave its
 * rack. When the winner filled every piece on the card it also keeps the card and its stars, a Tip Jar pays, and it
 * draws a favour card (within the daily and hand limits). Every other offer's dice stay on their owner's rack. Then,
 * on Pasar Malam, the hawker buys one die of each fruit a stall offered and did not sell: its oldest such die.
 *
 * PLAN-145 (`fruitPricing`): an offer is what `offerAt` makes of the stall's unit prices. Only its eligible dice count
 * (for quantity, total, freshness and filling the card) and are sold; dice too dear for the customer stay on the rack,
 * and an offer with no eligible die never wins. A Premium Display pays `premiumAsk` on top for each Fresh die sold
 * (never from a guest), outside the comparison like the Juice Bar's tip. A line of the record carries the unit price.
 */
function resolveDice(s: GameState) {
  const rules = diceRules(s.config);
  const res: DayResult = {
    lines: [], favours: [], happy: [], leftAngry: [], movedToWaiting: [],
    income: s.players.map(() => 0), spent: s.players.map((p) => p.spentToday), rush: [],
  };
  const placements = s.placements ?? [];
  /** Placements whose die was sold in the rush. */
  const sold = new Set<Placement>();
  const earTipped = new Set<number>();
  const pay = (p: number, n: number) => {
    const pl = s.players[p];
    pl.cash += n;
    pl.stats.earned += n;
    res.income[p] += n;
  };
  const tests: [RushReason, (a: RushOffer, b: RushOffer) => number][] = [
    ['quantity', (a, b) => b.count - a.count],
    ['price', (a, b) => a.ask - b.ask],
    ['freshness', (a, b) => b.total - a.total],
    ['haggler', (a, b) => Number(s.players[b.player].trait === 'haggler') - Number(s.players[a.player].trait === 'haggler')],
    ['order', (a, b) => s.order.indexOf(a.player) - s.order.indexOf(b.player)],
  ];
  const compare = (a: RushOffer, b: RushOffer) => { for (const [, t] of tests) { const d = t(a, b); if (d) return d; } return 0; };
  const decidedBy = (a: RushOffer, b: RushOffer): RushReason => tests.find(([, t]) => t(a, b) !== 0)?.[0] ?? 'order';
  const byFruit = fruitPricingOn(s.config);

  for (const c of rowCustomers(s)) {
    const wants = c.wants.filter((w) => w.qty > 0);
    const filled = (o: RushOffer) => wants.every((w) => o.dice.filter((d) => d.fruit === w.fruit).length === w.qty);
    const offers: RushOffer[] = [];
    /** `fruitPricing`: what each stall's Premium Display would add if it won this customer. */
    const premiums = new Map<number, number>();
    s.players.forEach((_, p) => {
      const mine = placements.filter((x) => x.player === p && x.customer === c.id);
      if (!mine.length) return;
      if (byFruit) {
        // A price is always in by now; a fruit without one counts at its top price, so a broken state still settles.
        const set = s.fruitAsks?.[p] ?? {};
        const unit: FruitPrices = {};
        for (const f of FRUITS) if (mine.some((x) => x.fruit === f)) unit[f] = set[f] ?? fruitPriceMax(s, p, f);
        const o = offerAt(s, p, c.id, unit);
        offers.push({ player: p, dice: o.dice, count: o.dice.length, ask: o.ask, total: o.dice.reduce((a, d) => a + dieAt(d.pos), 0), won: false, why: 'alone', ...(o.out.length ? { out: o.out } : {}), unit });
        if (o.premium) premiums.set(p, o.premium);
        return;
      }
      const dice = mine.map((x) => ({ fruit: x.fruit, pos: x.pos }));
      // A price is always in by now (the Price step waits for every stall with an offer); the top price stands in for
      // one that is missing, so a broken state still settles.
      offers.push({ player: p, dice, count: dice.length, ask: askOf(s, p, c.id) ?? maxAsk(s, p, c.id), total: dice.reduce((a, d) => a + dieAt(d.pos), 0), won: false, why: 'alone' });
    });
    if (rules.selling === 'pooled') {
      settlePooled(s, c, offers, premiums, placements, sold, earTipped, res, pay);
      continue;
    }
    offers.sort(compare);
    const card: RushCard = { customerId: c.id, name: c.name, vp: c.vp ?? 0, ...(c.guest ? { guest: true } : {}), offers, winner: null, reason: null, paid: 0, juice: 0, complete: false, vpAwarded: 0 };
    res.rush!.push(card);
    // An offer with no eligible die (`fruitPricing`: every die too dear) is listed last and never wins.
    const win = offers[0]?.count ? offers[0] : undefined;
    const complete = !!win && filled(win);
    // The lines of the day's record, one per fruit on the card, in the shape every mode's history has.
    const perDie = (o: RushOffer) => Math.max(1, Math.round(o.ask / o.count));
    /** What a line shows as an offer's price for a fruit: with `fruitPricing` the stall's unit price (what a die is
     *  paid: under 'cap' never above the card's price); otherwise the asking price shared over the dice. */
    const linePrice = (o: RushOffer, f: FruitId) => (byFruit ? Math.min(o.unit?.[f] ?? 0, rules.ceiling === 'cap' ? cardPrice(s, c, f) : Infinity) : perDie(o));
    for (const w of wants) {
      const line: LineResult = { customerId: c.id, name: c.name, fruit: w.fruit, want: w.qty, max: effectiveMax(s, w, c.generous), offers: [] };
      for (const o of offers) {
        const mine = o.dice.filter((d) => d.fruit === w.fruit);
        if (!mine.length) continue;
        const juice = o === win && s.players[o.player].upgrades.includes('juicebar') ? rules.juiceTip * mine.filter((d) => stageAt(d.fruit, d.pos) !== 'fresh').length : 0;
        line.offers.push({
          player: o.player, qty: mine.length, price: linePrice(o, w.fruit), sold: o === win ? mine.length : 0, freshness: Math.max(...mine.map((d) => d.pos)),
          ask: o.ask, won: o === win, ...(filled(o) ? { whole: true } : {}), ...(juice ? { juice } : {}),
        });
      }
      res.lines.push(line);
    }
    if (!win) continue;
    const pl = s.players[win.player];
    const premium = premiums.get(win.player) ?? 0;
    if (premium) card.premium = premium;
    win.won = true;
    win.why = offers.length > 1 ? decidedBy(win, offers[1]) : 'alone';
    for (const o of offers.slice(1)) o.why = decidedBy(win, o);
    card.winner = win.player;
    card.reason = win.why;
    card.paid = win.ask;
    card.juice = pl.upgrades.includes('juicebar') ? rules.juiceTip * win.dice.filter((d) => stageAt(d.fruit, d.pos) !== 'fresh').length : 0;
    // The winner's dice that sold: all it placed here, less (`fruitPricing`) the fruit kinds too dear for this customer.
    for (const x of placements) if (x.player === win.player && x.customer === c.id && !win.out?.some((d) => d.fruit === x.fruit && d.pos === x.pos)) sold.add(x);
    for (const d of win.dice) pl.stock[d.fruit][d.pos]--;
    for (const w of wants) w.qty -= win.dice.filter((d) => d.fruit === w.fruit).length;
    pay(win.player, card.paid + card.juice + premium);
    pl.stats.sold += win.count;
    pl.stats.bestSale = Math.max(pl.stats.bestSale, byFruit ? Math.max(...win.dice.map((d) => linePrice(win, d.fruit))) : perDie(win));
    // Sharp Ears: once a day, on a sale to a walk-in whose front the stall has seen, as the perk's text says. With
    // `walkInsDown` off every stall has seen each of today's walk-ins from dawn (`startDay`), so this is its first
    // sale to any walk-in. With it on (PLAN-147) the walk-ins turn face up for the table when buying ends but that
    // does not count as "seen": only a walk-in the stall itself looked at (its evening peek, or Gossip) tips it.
    if (c.walkIn && pl.trait === 'earful' && !earTipped.has(win.player) && c.seenBy?.includes(win.player)) {
      earTipped.add(win.player);
      const tip = s.players.length >= 3 ? rules.sharpEars.more : rules.sharpEars.two;
      pay(win.player, tip);
      (res.earful ??= []).push({ player: win.player, customer: c.name, tip });
    }
    if (!complete) continue;
    // A complete order: the card and its stars, the Tip Jar, a favour card.
    card.complete = true;
    card.vpAwarded = card.vp;
    (pl.cards ??= []).push({ name: c.name, vp: card.vp, day: s.day, ...(c.guest ? { guest: true } : {}) });
    res.happy.push(c.name);
    if (pl.trait === 'favourite') {
      pay(win.player, rules.tipJar);
      (res.tipJar ??= []).push({ player: win.player, customer: c.name, tip: rules.tipJar });
    }
    // PLAN-169: with no favour limits every filled card gives one, however many the stall holds or won today.
    if (!s.config.core && partOn(s.config, 'favours') && diceFavourRoom(s, pl, res, win.player)) {
      const fav = drawFavour(s);
      if (fav) {
        pl.favours.push(fav);
        pl.stats.favours++;
        res.favours.push({ player: win.player, customer: c.name, favour: fav });
      }
    }
  }
  // PLAN-149: the standing order due today is settled after the row (before the hawker: delivered dice are sold).
  settleDiceOrder(s, res, sold, pay);
  // Pasar Malam: one die of each fruit a stall offered today and did not sell, its oldest such die.
  if (s.event?.hawker) {
    s.players.forEach((pl, p) => {
      for (const f of FRUITS) {
        const unsold = placements.filter((x) => x.player === p && x.fruit === f && !sold.has(x));
        if (!unsold.length) continue;
        const pos = Math.min(...unsold.map((x) => x.pos));
        pl.stock[f][pos]--;
        pl.stats.sold++;
        pay(p, rules.hawker);
        (res.hawker ??= []).push({ player: p, fruit: f, price: rules.hawker, pos });
      }
    });
  }
  for (const c of rowCustomers(s)) if (c.wants.some((w) => w.qty > 0)) res.leftAngry.push(c.name);
  // The day's placements are settled: what was offered and sold is in `results.rush` from here on.
  s.placements = [];
  delete s.offerTurn;
  s.results = res;
  s.phase = 'reveal';
}

/** PLAN-150: the rank of a die in the pooled rush, freshest first: its number, or (`pooledFresh` 'stage') only
 *  Fresh, Okay or Soft. */
export function pooledFreshness(s: GameState, f: FruitId, pos: number): number {
  if (diceRules(s.config).pooledFresh === 'number') return dieAt(pos);
  const st = stageAt(f, pos);
  return st === 'fresh' ? 3 : st === 'okay' ? 2 : 1;
}

/**
 * PLAN-150 (`selling` 'pooled'): one customer of a Dice Market's rush. For each fruit on the card the customer takes,
 * from every stall's eligible dice on the card (`offers`: dice too dear for this customer are already out), as many as
 * it wants: the cheapest first (the stall's price for that fruit), then the freshest (`pooledFreshness`; PLAN-152; the
 * other way round with `pooledOrder` 'fresh'), then the
 * Haggler's, then the earlier stall in today's buying order. Each die sold leaves its stall's rack and pays that stall
 * its price; a Juice Bar adds `juiceTip` for each Okay or Soft die it sold, a Premium Display `premiumAsk` for its first
 * Fresh die sold (each Fresh die with `premiumFirst` off; never from a guest). When the card is filled in full, the
 * stall that sold the most dice to it keeps the card and its stars (ties: the higher total of the numbers on the dice
 * it sold, then the lower total it was paid, then the later stall in today's buying order), with the Tip Jar and a
 * favour card. A part order pays each die and no stars. Sharp Ears tips each stall it applies to.
 */
function settlePooled(
  s: GameState, c: Customer, offers: RushOffer[], premiums: Map<number, number>, placements: Placement[], sold: Set<Placement>,
  earTipped: Set<number>, res: DayResult, pay: (p: number, n: number) => void,
) {
  const rules = diceRules(s.config);
  const wants = c.wants.filter((w) => w.qty > 0);
  const card: RushCard = { customerId: c.id, name: c.name, vp: c.vp ?? 0, ...(c.guest ? { guest: true } : {}), offers, winner: null, reason: null, paid: 0, juice: 0, complete: false, vpAwarded: 0 };
  res.rush!.push(card);
  const haggler = (p: number) => Number(s.players[p].trait === 'haggler');
  const price = (o: RushOffer, f: FruitId) => Math.min(o.unit?.[f] ?? cardPrice(s, c, f), rules.ceiling === 'cap' ? cardPrice(s, c, f) : Infinity);
  for (const o of offers) o.sold = [];
  /** What decided between two dice of the same fruit (the first is ahead). */
  type DieTest = [RushReason, (a: { o: RushOffer; pos: number; f: FruitId }, b: { o: RushOffer; pos: number; f: FruitId }) => number];
  const fresher: DieTest = ['freshness', (a, b) => pooledFreshness(s, b.f, b.pos) - pooledFreshness(s, a.f, a.pos)];
  const cheaper: DieTest = ['price', (a, b) => price(a.o, a.f) - price(b.o, b.f)];
  // PLAN-152: the cheapest first, then the freshest ('price', the rule); or the freshest first ('fresh')
  const charm: DieTest = ['haggler', (a, b) => haggler(b.o.player) - haggler(a.o.player)];
  // PLAN-179 (`hagglerFirst`): at a level price the Haggler's dice go first, whatever their numbers; then the freshest.
  const dieTests: DieTest[] = [
    ...(rules.pooledOrder !== 'price' ? [fresher, cheaper] : rules.hagglerFirst ? [cheaper, charm, fresher] : [cheaper, fresher]),
    charm,
    ['order', (a, b) => (r7On(s.config) ? -1 : 1) * (s.order.indexOf(a.o.player) - s.order.indexOf(b.o.player))],
  ];
  const dieCompare = (a: Parameters<(typeof dieTests)[0][1]>[0], b: Parameters<(typeof dieTests)[0][1]>[0]) => {
    for (const [, t] of dieTests) { const d = t(a, b); if (d) return d; }
    // the same stall: its fresher die first (a tie here changes nothing)
    return b.pos - a.pos;
  };
  for (const w of wants) {
    const pool = offers.flatMap((o) => o.dice.filter((d) => d.fruit === w.fruit).map((d) => ({ o, pos: d.pos, f: d.fruit })));
    pool.sort(dieCompare);
    const taken = pool.slice(0, w.qty);
    for (const x of taken) x.o.sold!.push({ fruit: x.f, pos: x.pos });
    // An offer with dice left over: what put the last die taken from another stall ahead of its first die left.
    for (const x of pool.slice(w.qty)) {
      const last = taken.filter((y) => y.o !== x.o).pop();
      if (!last || x.o.why !== 'alone') continue;
      x.o.why = dieTests.find(([, t]) => t(last, x) !== 0)?.[0] ?? 'order';
    }
    const line: LineResult = { customerId: c.id, name: c.name, fruit: w.fruit, want: w.qty, max: effectiveMax(s, w, c.generous), offers: [] };
    for (const o of offers) {
      const mine = o.dice.filter((d) => d.fruit === w.fruit);
      if (!mine.length) continue;
      const n = o.sold!.filter((d) => d.fruit === w.fruit).length;
      const juice = n && s.players[o.player].upgrades.includes('juicebar') ? juiceTipOf(s.config, c, o.sold!.filter((d) => d.fruit === w.fruit)) : 0;
      line.offers.push({ player: o.player, qty: mine.length, price: price(o, w.fruit), sold: n, freshness: Math.max(...mine.map((d) => d.pos)), ask: o.ask, won: n > 0, ...(juice ? { juice } : {}) });
    }
    res.lines.push(line);
  }
  // Each stall's sale: its dice leave the rack and are paid at its prices.
  const sales: RushSale[] = [];
  for (const o of offers) {
    const got = o.sold!;
    o.won = got.length > 0;
    if (!got.length) continue;
    const pl = s.players[o.player];
    const paid = got.reduce((a, d) => a + price(o, d.fruit), 0);
    const juice = pl.upgrades.includes('juicebar') ? juiceTipOf(s.config, c, got) : 0;
    const fresh = got.filter((d) => stageAt(d.fruit, d.pos) === 'fresh').length;
    const display = !c.guest && pl.upgrades.includes('premium') ? rules.premiumAsk : 0;
    const premium = display * (displayFirstOnly(s.config, pl) ? Math.min(1, fresh) : fresh);
    // PLAN-182: the Specialty Stand's and Taste Test's extra.
    const stand = standTip(s.config, pl, got);
    const taste = tasteTip(s, pl, c, got);
    for (const d of got) {
      pl.stock[d.fruit][d.pos]--;
      const x = placements.find((y) => y.player === o.player && y.customer === c.id && y.fruit === d.fruit && y.pos === d.pos && !sold.has(y));
      if (x) sold.add(x);
    }
    for (const w of wants) w.qty -= got.filter((d) => d.fruit === w.fruit).length;
    pay(o.player, paid + juice + premium + stand + taste);
    pl.stats.sold += got.length;
    pl.stats.bestSale = Math.max(pl.stats.bestSale, ...got.map((d) => price(o, d.fruit)));
    sales.push({ player: o.player, dice: got, paid, juice, premium, ...(stand ? { stand } : {}), ...(taste ? { taste } : {}) });
    // Sharp Ears: once a day, on a sale to a walk-in whose front the stall has seen (as with one seller).
    if (c.walkIn && pl.trait === 'earful' && !earTipped.has(o.player) && c.seenBy?.includes(o.player)) {
      earTipped.add(o.player);
      const tip = s.players.length >= 3 ? rules.sharpEars.more : rules.sharpEars.two;
      pay(o.player, tip);
      (res.earful ??= []).push({ player: o.player, customer: c.name, tip });
    }
  }
  premiums.clear();
  if (!sales.length) return;
  // The card goes to the stall that sold the most dice to it.
  const numbers = (x: RushSale) => x.dice.reduce((a, d) => a + dieAt(d.pos), 0);
  const keepTests: [RushReason, (a: RushSale, b: RushSale) => number][] = [
    ['quantity', (a, b) => b.dice.length - a.dice.length],
    ['freshness', (a, b) => numbers(b) - numbers(a)],
    ['price', (a, b) => a.paid - b.paid],
    ['order', (a, b) => s.order.indexOf(b.player) - s.order.indexOf(a.player)],
  ];
  // R7 compares number sold, then reverse buying order. Freshness only breaks a sale tie.
  if (r7On(s.config)) keepTests.splice(1, 2);
  sales.sort((a, b) => { for (const [, t] of keepTests) { const d = t(a, b); if (d) return d; } return 0; });
  const top = sales[0];
  card.sales = sales;
  card.winner = top.player;
  card.reason = sales.length > 1 ? keepTests.find(([, t]) => t(top, sales[1]) !== 0)?.[0] ?? 'order' : offers.length > 1 ? 'quantity' : 'alone';
  card.paid = top.paid;
  card.juice = top.juice;
  if (top.premium) card.premium = top.premium;
  if (top.stand) card.stand = top.stand;
  if (top.taste) card.taste = top.taste;
  const win = offers.find((o) => o.player === top.player);
  if (win) win.why = card.reason;
  // The offers in the order of the result: the stall that keeps the card first, then the other sellers, then the rest.
  offers.sort((a, b) => {
    const ra = sales.findIndex((x) => x.player === a.player), rb = sales.findIndex((x) => x.player === b.player);
    return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) || s.order.indexOf(a.player) - s.order.indexOf(b.player);
  });
  if (!wants.every((w) => w.qty <= 0)) return;
  // The card is filled in full: the card and its stars, the Tip Jar, a favour card.
  const pl = s.players[top.player];
  card.complete = true;
  card.vpAwarded = card.vp;
  (pl.cards ??= []).push({ name: c.name, vp: card.vp, day: s.day, ...(c.guest ? { guest: true } : {}) });
  res.happy.push(c.name);
  if (pl.trait === 'favourite') {
    pay(top.player, rules.tipJar);
    (res.tipJar ??= []).push({ player: top.player, customer: c.name, tip: rules.tipJar });
  }
  // PLAN-169: with no favour limits every filled card gives one, however many the stall holds or won today.
  if (!s.config.core && partOn(s.config, 'favours') && diceFavourRoom(s, pl, res, top.player)) earnFavour(s, top.player, c.name, res);
}

/** May stall `p` (`pl`) draw a favour card for a filled card in a Dice Market? With `favourLimits` (before PLAN-169):
 *  only below its hand limit and its daily number (one, two for a Charmer). Without: always. */
function diceFavourRoom(s: GameState, pl: Player, res: DayResult, p: number): boolean {
  if (!diceRules(s.config).favourLimits) return true;
  const daily = pl.trait === 'charmer' ? CHARMER_DAILY_FAVOURS : 1;
  return pl.favours.length < handLimit(pl, s.config) && res.favours.filter((x) => x.player === p).length < daily;
}

/**
 * PLAN-149: a Dice Market's standing order on its due day. The dice its holder placed on the order's card leave the
 * rack and are paid the winning bid each (no event, Juice Bar or Premium Display changes that). Every die the order
 * wanted: the stake comes back and the holder keeps the order as a card with its stars (they count like a customer's;
 * it is not a customer, so no Tip Jar and no favour card). Fewer, or none: the stake is lost and there are no stars.
 * PLAN-169: no stars; a full delivery gives `orderFavours` favour cards (still no Tip Jar).
 */
function settleDiceOrder(s: GameState, res: DayResult, sold: Set<Placement>, pay: (p: number, n: number) => void) {
  const c = diceOrderCard(s);
  const o = orderDueToday(s);
  if (!c?.order || !o) return;
  const holder = c.order.holder;
  const pl = s.players[holder];
  const want = c.original[0].qty;
  const mine = (s.placements ?? []).filter((x) => x.player === holder && x.customer === c.id).slice(0, want);
  for (const x of mine) { sold.add(x); pl.stock[x.fruit][x.pos]--; }
  const n = mine.length;
  c.wants[0].qty = want - n;
  if (n) { pay(holder, n * c.order.price); pl.stats.sold += n; pl.stats.bestSale = Math.max(pl.stats.bestSale, c.order.price); }
  const full = n === want;
  const stake = c.order.stake;
  // The stake is the holder's own money coming back: cash, but not takings.
  if (full) pl.cash += stake;
  const vp = full ? c.vp ?? 0 : 0;
  if (full) (pl.cards ??= []).push({ name: c.name, vp, day: s.day, order: true });
  const favours = full && !(r7On(s.config) && s.day >= s.config.days) && !s.config.core && partOn(s.config, 'favours') ? diceRules(s.config).orderFavours : 0;
  for (let k = 0; k < favours; k++) if (!earnFavour(s, holder, c.name, res)) break;
  res.order = {
    name: c.name, fruit: o.fruit, qty: want, holder, price: c.order.price, ceiling: c.order.ceiling,
    sales: n ? [{ player: holder, n, price: c.order.price }] : [], short: want - n, stake, back: full ? stake : 0,
    vp: c.vp ?? 0, vpAwarded: vp, dice: mine.map((x) => ({ fruit: x.fruit, pos: x.pos })),
  };
  s.log.push(full ? `${pl.name} delivered the standing order in full: $${n * c.order.price}, the $${stake} stake back and ${starsOn(s.config) ? `${vp} stars` : `${favours} favour card${favours === 1 ? '' : 's'}`}` : `${pl.name} delivered ${n} of ${want} for the standing order and lost the $${stake} stake`);
}

/** A Dice Market game saved in progress under older rules of the mode: the trial's (no placements, asking prices or
 *  stars, and its crates mean nothing now) or Dice Market 2.0 before PLAN-145 (its prices and racks follow other
 *  rules). It cannot be continued; the app drops such a save when it loads (store.ts). A finished game, and every
 *  game of another mode, is not affected. */
export function staleDiceGame(g: GameState): boolean {
  return diceOn(g.config) && g.phase !== 'over' && g.diceVersion !== DICE_VERSION;
}

// ---------- ties (rules 18): Favoured Trade after the flip ----------

/** A price a stall posted that another stall also posted for the same fruit (both have that fruit out for sale). */
export interface TiedPrice { fruit: FruitId; price: number; rivals: number[] }

/** Stall `p`'s tied prices, once every price is in (empty before that). Prices and crates are public by then. */
export function tiedPrices(s: GameState, p: number): TiedPrice[] {
  if (s.bids.some((b) => b === null)) return [];
  const out: TiedPrice[] = [];
  for (const b of s.bids[p] ?? []) {
    const rivals = s.players.map((_, i) => i).filter((i) => i !== p && postedPrice(s, i, b.fruit) === b.price);
    if (rivals.length) out.push({ fruit: b.fruit, price: b.price, rivals });
  }
  return out;
}

/** May stall `p` play Favoured Trade in the tie step? It must hold the card and have a tied price. */
export function tieEligible(s: GameState, p: number): boolean {
  return s.players[p].favours.includes('favouredTrade') && tiedPrices(s, p).length > 0;
}

/**
 * Every price is in and the flip has happened: prices and crates are public. Rules 18: stalls that hold Favoured
 * Trade and have a tied price now decide, one at a time in today's buying order and in the open, whether to play it.
 * When no stall is eligible the step does not exist and the rush starts at once.
 */
function afterFlip(s: GameState) {
  const ask = s.order.filter((p) => tieEligible(s, p));
  if (ask.length === 0) { resolve(s); return; }
  s.phase = 'tie';
  s.tieAsk = ask;
}

/** The tie step: the stall being asked plays Favoured Trade (it wins every tied price today) or keeps the card. */
export function decideTie(state: GameState, p: number, play: boolean): GameState {
  requireActive(state, p, 'tie');
  const s = clone(state);
  const pl = s.players[p];
  if (play) {
    const idx = pl.favours.indexOf('favouredTrade');
    if (idx < 0) throw new RuleError('You have no Favoured Trade card');
    pl.favours.splice(idx, 1);
    pl.favouredTrade = true;
    pl.stats.played = [...new Set([...(pl.stats.played ?? []), 'favouredTrade' as FavourId])];
    s.log.push(`${pl.name} played ${FAVOURS.favouredTrade.title}`);
  }
  s.tieAsk = (s.tieAsk ?? []).slice(1);
  if (s.tieAsk.length === 0) {
    delete s.tieAsk;
    resolve(s);
  }
  return s;
}

/**
 * What each stall would take in today's rush as things stand: the posted prices, the crates and the Favoured Trade
 * cards played so far. For the tie step, when all of that is public (a computer stall weighs playing its card with
 * it). The game itself is not changed.
 */
export function rushIncome(state: GameState): number[] {
  const s = clone(state);
  resolve(s);
  return s.results!.income;
}

export function postedPrice(s: GameState, p: number, f: FruitId): number | null {
  return s.bids[p]?.find((b) => b.fruit === f)?.price ?? null;
}

/** Positions (oldest first) a shop would hand over for this customer at this price, up to `qty`. `fixed`: a guest's
 *  fixed price, which a Premium Display never raises (rules 18). */
export function eligible(pl: Player, stock: Stock, f: FruitId, qty: number, price: number, max: number, pref?: Pref, fixed = false): number[] {
  const out: number[] = [];
  const t = stock[f];
  const ripeLen = FRUIT[f].ripe.length;
  for (let i = 0; i < ripeLen && out.length < qty; i++) {
    if (capFor(pl, f, i, max, fixed) < price || !acceptsStage(pref, stageAt(f, i))) continue;
    for (let k = 0; k < t[i] && out.length < qty; k++) out.push(i);
  }
  return out;
}

/** Highest price this shop could ask a customer with this top price, with its current stock. */
export function bestCap(stock: Stock, f: FruitId, max: number, pl?: Player, pref?: Pref, fixed = false): number {
  const ripeLen = FRUIT[f].ripe.length;
  for (let i = ripeLen - 1; i >= 0; i--) if (stock[f][i] > 0 && acceptsStage(pref, stageAt(f, i))) return pl ? capFor(pl, f, i, max, fixed) : capAt(f, i, max);
  return 0;
}

/** The rush as it is worked out (resolve): today's result so far, each stall's crate and how much of each fruit is
 *  still in it, and the Sharp Ears stalls that have had today's tip (rules 18: at most one a day). */
interface Rush {
  s: GameState;
  res: DayResult;
  crates: Stock[];
  left: Record<FruitId, number>[];
  earTipped: Set<number>;
}

/** An offer while the rush is worked out, with the positions (oldest first) it would hand over. */
type LineOffer = Offer & { used: number[] };

function resolve(s: GameState) {
  const res: DayResult = {
    lines: [], favours: [], happy: [], leftAngry: [], movedToWaiting: [],
    income: s.players.map(() => 0), spent: s.players.map((p) => p.spentToday),
  };
  // Rules 12: each shop sells only the pieces in its crate, oldest of those first.
  const crates = s.players.map((_, p) => crateStock(s, p));
  const left = s.players.map((_, p) => Object.fromEntries(FRUITS.map((f) => [f, crates[p][f].reduce((a, b) => a + b, 0)])) as Record<FruitId, number>);
  const rush: Rush = { s, res, crates, left, earTipped: new Set<number>() };
  for (const c of servingCustomers(s)) serveCustomer(rush, c);
  if (s.event?.hawker) nightHawker(rush, s.event.hawker);
  if (s.config.pulse) updatePulse(s);
  // Rules 14: nobody waits overnight. A customer who did not get everything leaves.
  for (const c of rowCustomers(s)) if (c.wants.some((w) => w.qty > 0)) res.leftAngry.push(c.name);
  res.movedToWaiting = [];
  s.results = res;
  s.phase = 'reveal';
}

/** One customer of the rush, want by want: the offers, the sales, then a standing order's stake, or the tips and the
 *  favour card of a customer who leaves with everything. */
function serveCustomer(rush: Rush, c: Customer) {
  const { s, res } = rush;
  const suppliers = new Set<number>();
  let unitsToCustomer = 0;
  for (const w of c.wants) {
    if (w.qty <= 0) continue;
    // Rules 18: a standing order pays its holder the bid for each piece, and $2 more with an Order Book. No event
    // changes that.
    const orderPay = c.order ? c.order.price + (s.players[c.order.holder].upgrades.includes('orderbook') ? ORDER_BOOK_BONUS : 0) : 0;
    const max = c.order ? orderPay : effectiveMax(s, w, c.generous);
    const offers = c.order ? orderOffers(rush, c.order.holder, w, orderPay) : rushOffers(rush, c, w, max);
    const sold = sell(rush, c, w, offers, suppliers);
    unitsToCustomer += sold;
    res.lines.push({ customerId: c.id, name: c.name, fruit: w.fruit, want: w.qty, max, offers: offers.map(({ used: _u, ...o }) => o) });
    w.qty -= sold;
  }
  if (c.order) {
    settleOrder(rush, c, c.order);
    return;
  }
  // Sharp Ears: a walk-in this shop has peeked at tips it when the shop sells them anything. Rules 18: at most once a day.
  if (c.walkIn) sharpEarsTips(rush, c, suppliers);
  if (c.wants.every((w) => w.qty <= 0)) servedWhole(rush, c, suppliers, unitsToCustomer);
}

/**
 * Rules 14: a standing order takes Fresh or Okay pieces of its fruit, freshest first. Rules 18: from the holder's crate
 * only. Rivals' fruit is never taken and rivals are paid nothing; any unfilled part simply leaves.
 */
function orderOffers(rush: Rush, p: number, w: Want, pay: number): LineOffer[] {
  const { crates, left } = rush;
  const used: number[] = [];
  const most = Math.min(left[p][w.fruit], w.qty);
  for (let i = FRUIT[w.fruit].ripe.length - 1; i >= 0 && used.length < most; i--) {
    if (stageAt(w.fruit, i) === 'notso') continue;
    for (let k = 0; k < crates[p][w.fruit][i] && used.length < most; k++) used.push(i);
  }
  if (used.length > 0) return [{ player: p, qty: used.length, price: pay, sold: 0, freshness: Math.max(...used), used }];
  if (left[p][w.fruit] > 0) return [{ player: p, qty: 0, price: pay, sold: 0, freshness: 0, tooOld: true, used }];
  return [];
}

/** Every stall's offer to a customer for one want: its posted price and the pieces it would hand over, best first. */
function rushOffers(rush: Rush, c: Customer, w: Want, max: number): LineOffer[] {
  const { s, crates, left } = rush;
  const offers: LineOffer[] = [];
  s.players.forEach((pl, p) => {
    const price = postedPrice(s, p, w.fruit);
    if (price === null || left[p][w.fruit] <= 0) return;
    const used = eligible(pl, crates[p], w.fruit, Math.min(left[p][w.fruit], w.qty), price, max, c.pref, w.fixed);
    if (used.length === 0) {
      if (left[p][w.fruit] > 0) offers.push({ player: p, qty: 0, price, sold: 0, freshness: 0, tooOld: true, used });
      return;
    }
    offers.push({ player: p, qty: used.length, price, sold: 0, freshness: Math.max(...used), used });
  });
  const orderIdx = (p: number) => s.order.indexOf(p);
  const favoured = (a: number, b: number) => Number(s.players[b].favouredTrade) - Number(s.players[a].favouredTrade);
  const haggler = (a: number, b: number) => Number(s.players[b].trait === 'haggler') - Number(s.players[a].trait === 'haggler');
  // Cheapest first. Ties (rules 11): Favoured Trade, then fresher fruit, then a Haggler, then today's buying order
  // (the order was set at dawn, poorest first).
  offers.sort((a, b) => Number(!!a.tooOld) - Number(!!b.tooOld) || a.price - b.price || favoured(a.player, b.player)
    || b.freshness - a.freshness || haggler(a.player, b.player) || orderIdx(a.player) - orderIdx(b.player));
  return offers;
}

/** The offers in turn fill the want: each sale moves the pieces and pays the stall. Returns the pieces sold. */
function sell(rush: Rush, c: Customer, w: Want, offers: LineOffer[], suppliers: Set<number>): number {
  const { s, res, crates, left } = rush;
  let need = w.qty;
  for (const o of offers) {
    if (need <= 0 || o.tooOld) continue;
    const n = Math.min(need, o.qty);
    o.sold = n;
    need -= n;
    const pl = s.players[o.player];
    const sold = o.used.slice(0, n);
    for (const i of sold) { pl.stock[w.fruit][i]--; crates[o.player][w.fruit][i]--; }
    left[o.player][w.fruit] -= n;
    // Juice Bar: each older fruit sold (okay or not so) earns a juice tip as well. Rules 18: only for sales to
    // customers and guests in the rush, so not for a standing order's pieces (nor the night hawker).
    const juice = !c.order && pl.upgrades.includes('juicebar') ? JUICE_TIP * sold.filter((i) => stageAt(w.fruit, i) !== 'fresh').length : 0;
    if (juice) o.juice = juice;
    const gain = n * o.price + juice;
    pl.cash += gain;
    pl.stats.earned += gain;
    pl.stats.sold += n;
    pl.stats.bestSale = Math.max(pl.stats.bestSale, o.price);
    res.income[o.player] += gain;
    suppliers.add(o.player);
  }
  return w.qty - need;
}

/** Rules 18: a holder that delivered every piece gets its stake back at once; otherwise the stake is lost. There is no
 *  other fine. */
function settleOrder(rush: Rush, c: Customer, o: NonNullable<Customer['order']>) {
  const { s, res } = rush;
  const line = res.lines[res.lines.length - 1];
  const mine = line?.offers.find((x) => x.player === o.holder)?.sold ?? 0;
  const short = c.original[0].qty - mine;
  const hp = s.players[o.holder];
  const back = short === 0 ? o.stake : 0;
  hp.cash += back;
  if (!back) hp.stats.spent += o.stake;
  res.order = {
    name: c.name, fruit: c.original[0].fruit, qty: c.original[0].qty, holder: o.holder, price: o.price, ceiling: o.ceiling,
    sales: (line?.offers ?? []).filter((x) => x.sold > 0).map((x) => ({ player: x.player, n: x.sold, price: x.price })), short, stake: o.stake, back,
  };
  s.log.push(short === 0 ? `${hp.name} delivered the standing order in full and got the $${o.stake} stake back` : `${hp.name} delivered ${mine} of ${c.original[0].qty} for the standing order and lost the $${o.stake} stake`);
}

/** Sharp Ears: a walk-in a stall has peeked at tips it once it sells them anything (rules 18: one tip a day). */
function sharpEarsTips(rush: Rush, c: Customer, suppliers: Set<number>) {
  const { s, res, earTipped } = rush;
  for (const p of suppliers) {
    if (s.players[p].trait !== 'earful' || earTipped.has(p) || !c.seenBy?.includes(p)) continue;
    earTipped.add(p);
    const tip = sharpEarsTip(s.players.length);
    const pl = s.players[p];
    pl.cash += tip;
    pl.stats.earned += tip;
    res.income[p] += tip;
    (res.earful ??= []).push({ player: p, customer: c.name, tip });
  }
}

/** A customer who leaves with their whole order: the Tip Jar's tips, and a favour card for a stall that served them
 *  alone. */
function servedWhole(rush: Rush, c: Customer, suppliers: Set<number>, unitsToCustomer: number) {
  const { s, res } = rush;
  res.happy.push(c.name);
  // Tip Jar (rules 18): a customer who leaves with their whole order tips the Tip Jar stall if it sold them any of
  // it: LOCAL_FAVOURITE_TIP when it served them alone, SHARED_TIP when other stalls helped.
  for (const q of suppliers) {
    const tj = s.players[q];
    if (tj.trait !== 'favourite') continue;
    const tip = suppliers.size === 1 ? LOCAL_FAVOURITE_TIP : SHARED_TIP;
    tj.cash += tip;
    tj.stats.earned += tip;
    res.income[q] += tip;
    (res.tipJar ??= []).push({ player: q, customer: c.name, tip });
  }
  if (suppliers.size === 1 && unitsToCustomer > 0) {
    const p = [...suppliers][0];
    const pl = s.players[p];
    const daily = pl.trait === 'charmer' ? CHARMER_DAILY_FAVOURS : 1;
    // At most one favour card per shop per day, two for a Charmer (none in the core market).
    if (!s.config.core && partOn(s.config, 'favours') && pl.favours.length < handLimit(pl) && res.favours.filter((x) => x.player === p).length < daily) {
      const fav = drawFavour(s);
      if (fav) {
        pl.favours.push(fav);
        pl.stats.favours++;
        res.favours.push({ player: p, customer: c.name, favour: fav });
      }
    }
  }
}

/** Pasar Malam: after the rush the night hawker buys 1 of each fruit left in each stall's crate (oldest first), any
 *  freshness. */
function nightHawker(rush: Rush, price: number) {
  const { s, res, crates, left } = rush;
  s.players.forEach((pl, p) => {
    for (const f of FRUITS) {
      if (left[p][f] <= 0) continue;
      const i = crates[p][f].findIndex((c, k) => c > 0 && k < FRUIT[f].ripe.length);
      if (i < 0) continue;
      pl.stock[f][i]--;
      crates[p][f][i]--;
      left[p][f]--;
      pl.cash += price;
      pl.stats.earned += price;
      pl.stats.sold++;
      res.income[p] += price;
      (res.hawker ??= []).push({ player: p, fruit: f, price });
    }
  });
}

/** Market pulse: a shortage pushes a fruit's marker up $1, a glut (players + 1 ripe left at the market) down $1, else back toward 0. */
function updatePulse(s: GameState) {
  const pz = (s.pulse ??= Object.fromEntries(FRUITS.map((f) => [f, 0])) as Record<FruitId, number>);
  for (const f of FRUITS) {
    const short = servingCustomers(s).some((c) => c.wants.some((w) => w.fruit === f && w.qty > 0));
    const leftAtMarket = s.market[f].slice(0, FRUIT[f].ripe.length).reduce((a, b) => a + b, 0);
    const m = pz[f] ?? 0;
    pz[f] = short ? Math.min(PULSE_MAX, m + 1) : leftAtMarket >= s.players.length + 1 ? Math.max(PULSE_MIN, m - 1) : m > 0 ? m - 1 : m < 0 ? m + 1 : 0;
  }
}

/** Customers still standing in the market after the reveal (used by the UI while showing results). */
export function finishReveal(state: GameState): GameState {
  if (state.phase !== 'reveal') throw new RuleError('Nothing to reveal');
  const s = clone(state);
  if (s.results) {
    const income = s.results.income;
    s.history = [...(s.history ?? []), { day: s.day, lines: s.results.lines, income, cash: s.players.map((p) => p.cash), event: s.event?.id, net: s.players.map((_, p) => dayNet(s, p) ?? income[p]), ...(s.results.rush ? { rush: s.results.rush } : {}), ...(diceOn(s.config) && s.results.order ? { order: s.results.order } : {}) }];
  }
  if (diceOn(s.config)) {
    // Dice Market 2.0: a completed card stays with its winner. Every other card of the deck that came today goes to the
    // discard, to be drawn again when the deck runs out (a guest is not a card of the deck).
    const cards = customerCards(s.config);
    for (const c of servingCustomers(s)) {
      const i = cards.findIndex((x) => x.name === c.name);
      if (!c.guest && i >= 0 && !s.results?.rush?.find((r) => r.customerId === c.id)?.complete) (s.customerDiscard ??= []).push(i);
    }
    clearOffers(s);
  }
  s.secondMarket = [];
  s.firstMarket = [];
  if (s.standing && s.standing.due <= s.day) s.standing = null;
  if (s.delivering) s.delivering = null;
  if (s.day >= s.config.days) {
    // Rules 20: after the last rush the market simply closes. Fruit left on a shelf is worth nothing (no jam maker).
    s.phase = 'over';
    return s;
  }
  s.phase = 'evening';
  s.turn = 0;
  // Sharp Ears (rules 18): in the evening (or just before the night when no evening is held) the stall secretly peeks
  // at one of tomorrow's walk-ins it has not seen: the first in the queue. Before, it peeked when buying ended.
  // PLAN-149: in a Dice Market at `earPeeks` of them (the first ones in the queue).
  const peeks = diceOn(s.config) ? diceRules(s.config).earPeeks : 1;
  s.players.forEach((pl, p) => {
    if (pl.trait !== 'earful') return;
    for (let k = 0; k < peeks; k++) {
      const c = s.queue.find((q) => !q.seenBy?.includes(p));
      if (c) c.seenBy = [...(c.seenBy ?? []), p];
    }
  });
  if (isDraftNight(s)) dealUpgrades(s);
  // Rules 19: every stall with something to decide does so now, at the same time; a stall with nothing to decide is
  // done from the start. Night falls when every stall is done (at once, when none has a choice).
  s.priorityPlayed = [];
  s.eveningDone = s.players.map((_, p) => !eveningChoice(s, p));
  return settleEvening(s);
}

/**
 * Rules 18: does this stall have anything to decide this evening? An upgrade on offer that it can afford and has room
 * for, an evening favour card it can play (Priority, Gossip), or the Shade Cloth's choice of tonight's fruit (a person
 * names it in the evening; a computer shop picks at nightfall). Rules 19: a stall with no choice is done as the evening
 * opens; every other stall decides at the same time.
 */
export function eveningChoice(s: GameState, p: number): boolean {
  const pl = s.players[p];
  if (s.phase !== 'evening' || !pl) return false;
  if (isDraftNight(s) && pl.upgrades.length < MAX_UPGRADES && (pl.upgradeOffer ?? []).some((u) => pl.cash >= upgradeCost(s.config, u))) return true;
  if (pl.favours.some((id, i) => FAVOURS[id].when === 'evening' && favourBlock(s, p, i) === null)) return true;
  // PLAN-179: a Charmer with favour cards drawn and not yet chosen between.
  if (pl.favourOffer?.length) return true;
  return pl.trait === 'keeper' && pl.kind === 'human' && shelfSteps(s, pl) > 0 && count(pl.stock) > 0;
}

/** Rules 19: night falls once every stall is done for the evening. */
function settleEvening(s: GameState): GameState {
  return eveningDoneOf(s).every(Boolean) ? nightfall(s) : s;
}

/** Before a stall acts in the evening: a state saved before rules 19 is given its list of who is done (read the old
 *  way), so a stall that has just made its last choice still says Lights out for itself. */
function holdEvening(s: GameState) {
  if (s.phase !== 'evening') return;
  s.eveningDone ??= eveningDoneOf(s);
  s.priorityPlayed ??= priorityPlays(s);
}

/**
 * Rules 19, at nightfall: of the stalls that played Priority this evening, the one earliest in today's line-up buys
 * first tomorrow and its card is used; every other Priority card played goes back to its owner's hand. Returns the
 * stalls whose card went back.
 */
function settlePriority(s: GameState): number[] {
  const played = priorityPlays(s);
  delete s.priorityPlayed;
  if (!played.length) return [];
  const first = earliest(s, played);
  s.priorityNext = first;
  const winner = s.players[first];
  // PLAN-182, bonus line: one more die tomorrow.
  if (favourBonus(s.config, winner, 'priority')) winner.extraBuy = 1;
  winner.stats.played = [...new Set([...(winner.stats.played ?? []), 'priority' as const])];
  const back = played.filter((p) => p !== first);
  for (const p of back) {
    s.players[p].favours.push('priority');
    s.log.push(`${s.players[p].name}'s Priority card goes back to the hand: ${winner.name} is earlier in today's line-up and buys first tomorrow`);
  }
  return back;
}

// ---------- evening ----------

function dealUpgrades(s: GameState) {
  for (const pl of s.players) {
    // Rules 14: a stall has room for MAX_UPGRADES upgrades.
    const open = pl.upgrades.length >= MAX_UPGRADES ? [] : upgradesInGame(s.config).filter((u) => !pl.upgrades.includes(u));
    // Rules 17: every upgrade the stall has not built is on offer (as on the table, where all five piles are out).
    pl.upgradeOffer = open;
  }
}

export function canUpgrade(s: GameState, p: number, u: UpgradeId, fruit?: FruitId): string | null {
  const pl = s.players[p];
  if (!s.config.upgrades) return 'Upgrades are off';
  if (!upgradeInGame(s.config, u)) return 'Not in this game';
  if (fruit !== undefined && (u !== 'specialty' || !FRUITS.includes(fruit))) return 'Name a fruit only for a Specialty Stand';
  const turn = eveningBlock(s, p);
  if (turn) return turn;
  if (!isDraftNight(s)) return diceOn(s.config) && diceRules(s.config).dailyUpgrades ? 'No upgrades on the last evening' : 'Upgrades are offered after Market Days';
  if (pl.upgrades.includes(u)) return 'Already built';
  if (pl.upgrades.length >= MAX_UPGRADES) return `Your stall has room for ${MAX_UPGRADES} upgrades`;
  if (pl.upgradeOffer && !pl.upgradeOffer.includes(u)) return 'Not on offer tonight';
  if (pl.cash < upgradeCost(s.config, u)) return 'Not enough cash';
  return null;
}

export function buyUpgrade(state: GameState, p: number, u: UpgradeId, fruit?: FruitId): GameState {
  const why = canUpgrade(state, p, u, fruit);
  if (why) throw new RuleError(why);
  const s = clone(state);
  holdEvening(s);
  const pl = s.players[p];
  const cost = upgradeCost(s.config, u);
  pl.cash -= cost;
  pl.stats.spent += cost;
  pl.upgrades.push(u);
  // Ripening Room: green mangoes already on the shelf move up to one night from ripe.
  if (u === 'ripening') for (const f of FRUITS) {
    const t = pl.stock[f], ripe = FRUIT[f].ripe.length;
    for (let i = ripe + 1; i < t.length; i++) { t[ripe] += t[i]; t[i] = 0; }
  }
  // PLAN-182, Specialty Stand: the fruit named (the suggested one when none is).
  if (u === 'specialty') pl.specialty = fruit ?? specialtyPick(s, p);
  pl.upgradeOffer = []; // one upgrade after each Market Day
  s.log.push(`${pl.name} built an upgrade: ${UPGRADES[u].title}${u === 'specialty' ? ` (${FRUIT[pl.specialty!].name})` : ''}`);
  return s;
}

export function canShade(s: GameState, p: number, f: FruitId | null): string | null {
  const pl = s.players[p];
  if (!pl || pl.trait !== 'keeper') return 'Only a Shade Cloth stall can do that';
  const turn = eveningBlock(s, p);
  if (turn) return turn;
  if (f !== null && !FRUITS.includes(f)) return 'Unknown fruit';
  return null;
}

/** Shade Cloth: name the fruit that does not age on this shop's shelf tonight (null: none). */
export function setShade(state: GameState, p: number, f: FruitId | null): GameState {
  const why = canShade(state, p, f);
  if (why) throw new RuleError(why);
  const s = clone(state);
  holdEvening(s);
  s.players[p].shade = f;
  return s;
}

/**
 * The Shade Cloth's best fruit tonight: the one whose pieces lose the most value if they age (a step toward soft, or
 * spoiling), less what ageing would gain by ripening green fruit. Null when nothing would lose value. Computer shops
 * use it, and it is the suggestion for a person.
 */
export function shadePick(s: GameState, p: number): FruitId | null {
  const pl = s.players[p];
  const steps = shelfSteps(s, pl);
  if (steps <= 0) return null;
  let best: FruitId | null = null;
  let bestLoss = 0;
  // PLAN-179: a Shade Cloth for `cap` dice saves what its oldest `cap` ripe dice of the fruit would lose; greens ripen.
  const cap = shadeCap(s.config);
  for (const f of FRUITS) {
    const def = FRUIT[f];
    let loss = 0;
    const kept = cap > 0 ? shaded(pl.stock[f], f, cap) : null;
    pl.stock[f].forEach((all, i) => {
      const c = kept ? kept[i] : all;
      if (!c) return;
      const to = i - steps;
      if (i >= def.ripe.length) loss -= to < def.ripe.length ? c : 0; // green fruit that would ripen tonight
      else if (to < 0) loss += c * (def.cost.fresh + 1); // spoils
      else loss += c * (def.drop[to] - def.drop[i]);
    });
    if (loss > bestLoss) { bestLoss = loss; best = f; }
  }
  return best;
}

/** Lights out: stall `p` is done for the evening. Rules 19: night falls when every stall is. */
export function endEvening(state: GameState, p: number): GameState {
  const why = eveningBlock(state, p);
  if (why) throw new RuleError(why);
  const s = clone(state);
  holdEvening(s);
  // PLAN-179: cards a Charmer has not chosen between: the suggested one of each list is kept.
  while (s.players[p].favourOffer?.length) keepOffered(s, p);
  s.eveningDone![p] = true;
  return settleEvening(s);
}

function nightfall(s: GameState): GameState {
  // PLAN-182: a Priority bonus die is for the one day after the card is used.
  for (const pl of s.players) delete pl.extraBuy;
  const back = settlePriority(s);
  delete s.eveningDone;
  // PLAN-179: no Charmer's choice outlasts the evening (Lights out settles them; this is for a state that got here
  // another way).
  s.players.forEach((pl, p) => { while (pl.favourOffer?.length) keepOffered(s, p); });
  const heat = s.event?.ageExtra ?? 0;
  // Fruit nobody bought stays at the market and ages with the night, so tonight's event changes it as it changes a
  // shelf; what falls off the end is gone. PLAN-148: in a Dice Market the lorry takes it all away instead (whatever
  // tonight's event), unless the game keeps the older rule (`marketCarry`).
  // PLAN-149: tomorrow's event is not drawn yet. Should it be a Lorry Breakdown that keeps yesterday's dice
  // (`breakdownKeeps`), they are needed one step older (whatever tonight's event); `startDay` clears them otherwise.
  if (diceOn(s.config) && !diceRules(s.config).marketCarry) {
    if (diceRules(s.config).breakdownKeeps) age(s.market, 1);
    else for (const f of FRUITS) s.market[f].fill(0);
  } else age(s.market, Math.max(0, 1 + heat));
  // Shade Cloth: a computer shop (or a person who did not choose) shades the fruit with the most to lose.
  s.players.forEach((pl, p) => { if (pl.trait === 'keeper' && (pl.kind === 'ai' || pl.shade === undefined)) pl.shade = shadePick(s, p); });
  for (const pl of s.players) ageShop(s, pl);
  s.firstPlayer = (s.firstPlayer + 1) % s.players.length;
  s.day++;
  startDay(s);
  if (back.length) s.priorityBack = back;
  else delete s.priorityBack;
  return s;
}

// The night on one shop's shelf. ageShop (the rules) and nightOutlook / leavingTonight (the forecast the screens show)
// share shelfSteps, ageTrack and splitNight, so the forecast cannot drift from what the night really does.

/** What tonight does to a shop's shelf: pieces that spoil, and pieces its Juice Bar turns into juice instead. */
export interface NightOutlook { spoil: number; juice: number }

/** Nights a shop's fruit ages tonight: one; a Heatwave adds one; a Monsoon (ageExtra -1) stops all ageing. */
function shelfSteps(s: GameState, _pl: Player): number {
  return Math.max(0, 1 + (s.event?.ageExtra ?? 0));
}

/** Ages one shop's shelf by tonight's steps, in place; Shade Cloth pieces sit out. Returns the pieces that left, by fruit. */
function ageShelf(s: GameState, pl: Player, stock: Stock): Record<FruitId, number> {
  const steps = shelfSteps(s, pl);
  const out = {} as Record<FruitId, number>;
  const cap = shadeCap(s.config);
  const sitOut = nightKept(s, pl, stock);
  for (const f of FRUITS) {
    if (pl.trait === 'keeper' && pl.shade === f && cap <= 0) { out[f] = 0; continue; }
    // PLAN-179: up to `cap` ripe dice of the shaded fruit, the oldest first, sit the night out; PLAN-182: so do the
    // Cold Room's and (Fridge's bonus line) every ripe die. The rest age and greens ripen.
    const kept = sitOut[f];
    kept.forEach((k, i) => { stock[f][i] -= k; });
    out[f] = ageTrack(stock[f], steps);
    kept.forEach((k, i) => { stock[f][i] += k; });
  }
  return out;
}

/** The dice of each fruit that sit tonight out on this shelf, by position: a Shade Cloth's (PLAN-179), then (PLAN-182)
 *  a Cold Room's `coldCap` dice showing 3 (COLD_ORDER) among the rest; on a night of Fridge's bonus line, every ripe
 *  die. */
function nightKept(s: GameState, pl: Player, stock: Stock): Record<FruitId, number[]> {
  const out = {} as Record<FruitId, number[]>;
  const cap = shadeCap(s.config);
  for (const f of FRUITS) out[f] = pl.trait === 'keeper' && pl.shade === f && cap > 0 ? shaded(stock[f], f, cap) : stock[f].map(() => 0);
  if (!coloursOn(s.config)) return out;
  if (pl.fridgeNight === s.day) {
    for (const f of FRUITS) for (let i = 0; i < FRUIT[f].ripe.length; i++) out[f][i] = stock[f][i];
    return out;
  }
  if (pl.upgrades.includes('coldroom')) {
    let left = diceRules(s.config).coldCap;
    for (const f of COLD_ORDER) {
      const at = FRUIT[f].ripe.indexOf('fresh');
      const n = Math.min(left, stock[f][at] - out[f][at]);
      if (n <= 0) continue;
      out[f][at] += n;
      left -= n;
    }
  }
  return out;
}

/** PLAN-179: how many ripe dice of the fruit a Shade Cloth keeps from ageing (0: every die of it; always 0 in the
 *  standard game). */
export function shadeCap(c: GameConfig): number {
  return diceOn(c) ? diceRules(c).shadeCap : 0;
}

/** PLAN-179: of one fruit's track, the dice a Shade Cloth for `cap` dice keeps tonight, by position: ripe dice only,
 *  the oldest first. */
export function shaded(track: number[], f: FruitId, cap: number): number[] {
  const kept = track.map(() => 0);
  let left = cap;
  for (let i = 0; i < FRUIT[f].ripe.length && left > 0; i++) { kept[i] = Math.min(left, track[i]); left -= kept[i]; }
  return kept;
}

/** Of the pieces leaving a shelf tonight, a Juice Bar juices up to JUICE_CAP (PLAN-182: `juiceCartCap` with a Handcart
 *  beside it); the rest spoil. */
function splitNight(c: GameConfig, pl: Player, leaving: number): NightOutlook {
  const cap = payoffOn(c, pl, 'bulk') ? diceRules(c).juiceCartCap : JUICE_CAP;
  const juice = pl.upgrades.includes('juicebar') ? Math.min(cap, leaving) : 0;
  return { spoil: leaving - juice, juice };
}

function ageShop(s: GameState, pl: Player) {
  const left = ageShelf(s, pl, pl.stock);
  const { spoil, juice } = splitNight(s.config, pl, FRUITS.reduce((a, f) => a + left[f], 0));
  if (juice > 0) {
    pl.cash += JUICE_VALUE * juice;
    pl.stats.earned += JUICE_VALUE * juice;
    pl.stats.juiced = (pl.stats.juiced ?? 0) + juice;
    s.log.push(`${pl.name} juiced ${juice} ${juice === 1 ? 'piece' : 'pieces'}`);
  }
  pl.stats.spoiled += spoil;
}

/**
 * Ripe pieces of each fruit that leave shop `p`'s shelf tonight (spoiled or juiced), by the night's own steps. Nothing
 * when no night follows (the final day). Read in the evening it includes a Juice Bar built tonight; read at
 * the sales card of a draft night, an upgrade built afterwards can still change it.
 */
export function leavingTonight(s: GameState, p: number): Record<FruitId, number> {
  const pl = s.players[p];
  if (s.phase === 'over' || s.day >= s.config.days) return Object.fromEntries(FRUITS.map((f) => [f, 0])) as Record<FruitId, number>;
  // A Shade Cloth that has not chosen yet is forecast with its suggested fruit.
  const view = pl.trait === 'keeper' && pl.shade === undefined ? { ...pl, shade: shadePick(s, p) } : pl;
  return ageShelf(s, view, clone(pl.stock));
}

/** PLAN-185 (UX review 15): shop `p`'s shelf as it will stand tomorrow morning, by the night's own steps (the same
 *  as `leavingTonight`, which counts what leaves it). Today's shelf on the final day. */
export function shelfTomorrow(s: GameState, p: number): Stock {
  const pl = s.players[p];
  const stock = clone(pl.stock);
  if (s.phase === 'over' || s.day >= s.config.days) return stock;
  const view = pl.trait === 'keeper' && pl.shade === undefined ? { ...pl, shade: shadePick(s, p) } : pl;
  ageShelf(s, view, stock);
  return stock;
}

/** Tonight's forecast for shop `p`: how many pieces will spoil and how many its Juice Bar will juice (JUICE_VALUE each). */
export function nightOutlook(s: GameState, p: number): NightOutlook {
  const leaving = leavingTonight(s, p);
  return splitNight(s.config, s.players[p], FRUITS.reduce((a, f) => a + leaving[f], 0));
}

export function notSoCount(stock: Stock): number {
  let n = 0;
  for (const f of FRUITS) FRUIT[f].ripe.forEach((st, i) => { if (st === 'notso') n += stock[f][i]; });
  return n;
}

// ---------- end ----------

/** The stalls from first to last: most cash, then most fruit sold. Stalls level on both keep their seat order here,
 *  but they are not ranked against each other: see `winners` and `places`. Dice Market 2.0: most stars (VP), then
 *  most cash. PLAN-149: when the game is over every whole $10 of cash is one more star (`cashStars`) and the dollars
 *  left after that break ties (`cashLeft`); during the game cash is not counted as stars. */
export function ranking(s: GameState): number[] {
  const seats = s.players.map((_, i) => i);
  if (starsOn(s.config)) return seats.sort((a, b) => starsOf(s, b) - starsOf(s, a) || cashLeft(s, b) - cashLeft(s, a));
  // PLAN-169: a Dice Market without stars ranks by cash alone (level cash: a shared place).
  if (diceOn(s.config)) return seats.sort((a, b) => s.players[b].cash - s.players[a].cash);
  return seats.sort((a, b) => s.players[b].cash - s.players[a].cash || s.players[b].stats.sold - s.players[a].stats.sold);
}

/** Are two stalls level at the end: the same cash and the same number of fruit sold? In a Dice Market: the same stars
 *  and the same cash. */
function level(s: GameState, a: number, b: number): boolean {
  if (starsOn(s.config)) return starsOf(s, a) === starsOf(s, b) && cashLeft(s, a) === cashLeft(s, b);
  if (diceOn(s.config)) return s.players[a].cash === s.players[b].cash; // PLAN-169
  return s.players[a].cash === s.players[b].cash && s.players[a].stats.sold === s.players[b].stats.sold;
}

/** Rules 18: the stalls that win. Most cash wins; a tie goes to the stall that sold more fruit; stalls still tied
 *  share the win (there is no seat-number tie-break). Dice Market 2.0: most stars; a tie goes to the stall with more
 *  cash; stalls still tied share the win. PLAN-169 (no stars): most cash; level cash shares the win. */
export function winners(s: GameState): number[] {
  const order = ranking(s);
  return order.filter((i) => level(s, i, order[0]));
}

/** Each stall's finishing place by seat (1 is first). Stalls level (see `level`) share a place, and the next place is
 *  skipped (1, 1, 3). */
export function places(s: GameState): number[] {
  const order = ranking(s);
  const out = new Array<number>(s.players.length).fill(0);
  order.forEach((i, k) => { out[i] = k > 0 && level(s, i, order[k - 1]) ? out[order[k - 1]] : k + 1; });
  return out;
}

// ---------- actions as data ----------
// One entry point for every player decision, so the same code drives solo play and the
// online server. Each action is validated by the rule functions above.

export type Action =
  | { kind: 'begin' }
  | { kind: 'buy'; fruit: FruitId; pos: number }
  | { kind: 'endBuy' }
  | { kind: 'favour'; idx: number; args?: FavourArgs }
  | { kind: 'stall'; stall: Stall; crate?: Crate }
  // Standard game: a price per fruit put out (`posts`). Dice Market with `fruitPricing` (PLAN-145): a unit price per
  // fruit kind placed (`prices`). One or the other.
  | { kind: 'prices'; posts: Post[]; prices?: undefined }
  | { kind: 'prices'; prices: FruitPrices; posts?: undefined }
  | { kind: 'tie'; play: boolean }
  | { kind: 'finish' }
  | { kind: 'upgrade'; upgrade: UpgradeId; fruit?: FruitId }
  | { kind: 'endEvening' }
  | { kind: 'trait'; trait: TraitId }
  | { kind: 'shade'; fruit: FruitId | null }
  // PLAN-179: a Charmer keeps one of the favour cards it drew.
  | { kind: 'keep'; pick: number }
  | { kind: 'order'; price: number | null }
  // Dice Market 2.0: place one die against a customer; pass for the day; the secret asking prices (`fruitPricing` off).
  | { kind: 'place'; customer: number; fruit: FruitId; pos: number }
  | { kind: 'moveOffer'; from: number; customer: number | null; fruit: FruitId; pos: number }
  | { kind: 'addOffers'; offers: Omit<Placement, 'player'>[] }
  | { kind: 'passOffer' }
  // PLAN-150: take back the die placed last, in the stall's own Offer turn.
  | { kind: 'takeBack' }
  | { kind: 'asks'; asks: Ask[] };

export function applyAction(s: GameState, p: number, a: Action): GameState {
  switch (a.kind) {
    case 'begin': return beginBuying(s);
    case 'buy': return buy(s, p, a.fruit, a.pos);
    case 'endBuy': return endBuyTurn(s, p);
    case 'favour': return playFavour(s, p, a.idx, a.args ?? {});
    case 'stall': return openStall(s, p, a.stall, a.crate);
    case 'prices': return submitPrices(s, p, a.prices ?? a.posts);
    case 'tie': return decideTie(s, p, a.play);
    case 'finish': return finishReveal(s);
    case 'upgrade': return buyUpgrade(s, p, a.upgrade, a.fruit);
    case 'endEvening': return endEvening(s, p);
    case 'trait': return pickTrait(s, p, a.trait);
    case 'shade': return setShade(s, p, a.fruit);
    case 'keep': return keepFavour(s, p, a.pick);
    case 'order': return bidOrder(s, p, a.price);
    case 'place': return placeDie(s, p, a.customer, a.fruit, a.pos);
    case 'moveOffer': return moveOffer(s, p, a);
    case 'addOffers': return addOffers(s, p, a.offers);
    case 'passOffer': return passOffer(s, p);
    case 'takeBack': return takeBackDie(s, p);
    case 'asks': return submitAsks(s, p, a.asks);
  }
}
