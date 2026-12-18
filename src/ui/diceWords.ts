// Dice Market 2.0: what a perk, an upgrade and an event card say in the mode, where its rules differ from the
// standard game's (data.ts holds the standard words). The game screen says which game is on the table (diceMode.ts),
// so the many places that print a card's words need no new parameter. Only words: every number comes from the mode's
// own settings (engine DICE_RULES), and no rule reads this file.
import { ALL_EVENT_CARDS, CHARMER_DAILY_FAVOURS, COLOUR_NAME, EVENT_CARDS, FAVOURS, FAVOUR_COLOUR, FAVOUR_HAND_LIMIT, FRUIT, JUICE_CAP, JUICE_VALUE, ORDER_LEAD, TRAITS, UPGRADES, UPGRADE_COLOUR, type Colour, type EventCard, type FavourId, type FruitId, type TraitId, type UpgradeId } from '../engine/data';
import { DICE_RULES as R, diceEvent } from '../engine/game';
import { diceMode } from './diceMode';

export const DICE_TRAIT_TEXT: Partial<Record<TraitId, string>> = {
  // PLAN-179 (`hagglerFirst`): at a level price the Haggler's dice sell first, before freshness is compared.
  haggler: R.hagglerFirst
    ? 'When your price is level with a rival\'s, the customer buys your dice first, before freshness is compared.'
    : 'When two offers to a customer are level on dice, price and freshness, the customer buys from you.',
  basket: 'Buy 1 extra die each day.',
  bargain: `Your first die each day costs $1 less (never below $${R.minCost}).`,
  favourite: `A customer whose whole card you fill tips you $${R.tipJar}.`,
  charmer: R.favourLimits
    ? `Start with ${R.charmerStart} favour cards. Hold up to ${FAVOUR_HAND_LIMIT + 1}. Earn up to ${CHARMER_DAILY_FAVOURS} a day.`
    // PLAN-179 (`charmerPick`): one card to start, and a choice of two for every card earned.
    : `Start with ${R.charmerStart} favour card${R.charmerStart === 1 ? '' : 's'}.${R.charmerPick > 1 ? ` Whenever you earn a favour card, draw ${R.charmerPick === 2 ? 'two' : R.charmerPick} and keep one.` : ''}`,
  // PLAN-149: starting cash goes by Day 1's buying order, so the Nest Egg is said as what it adds.
  nestegg: R.seatCash.length ? `Start with $${R.nestEgg} more. Buy first on Day 3.` : `Start with $${R.startCash + R.nestEgg} instead of $${R.startCash}. Buy first on Day 3.`,
  // PLAN-179 (`shadeCap`): the cloth covers two ripe dice, not every die of the fruit.
  keeper: R.shadeCap > 0
    ? `Each night, name 1 fruit. Up to ${R.shadeCap} of your ripe dice of it, the oldest first, don't drop that night.`
    : 'Each night, name 1 fruit. Your dice of it don\'t drop that night.',
  // PLAN-149: Sharp Ears looks at `earPeeks` walk-ins an evening in the mode.
  earful: `Each evening, look at ${R.earPeeks === 1 ? 'one' : R.earPeeks} of tomorrow's walk-ins. Once a day, a walk-in you have seen tips you $${R.sharpEars.more} when you sell to them ($${R.sharpEars.two} at 2 stalls).`,
};

export const DICE_UPGRADE_TEXT: Partial<Record<UpgradeId, string>> = {
  // PLAN-182 (`colours`): the Juice Bar also tips on every die a Bargain customer buys, and juices more with a Handcart.
  juicebar: R.colours
    ? `+$${R.juiceTip} on top of your price for each die a Bargain customer (1+) buys from you, and each Okay or Soft die others buy. Each night up to ${JUICE_CAP} dice that would spoil become juice, $${JUICE_VALUE} each (${R.juiceCartCap} with a Handcart).`
    : `+$${R.juiceTip} on top of your price for each Okay or Soft die a customer buys from you. Each night up to ${JUICE_CAP} of your dice that would spoil become juice: $${JUICE_VALUE} each.`,
  barrow: `Buy up to ${R.handcartBuy} dice a day. Your rack holds ${R.handcartRack}.`,
  // PLAN-145 (one price for each fruit): the Premium Display raises no ceiling now; it pays on top, like the Juice Bar's tip.
  // PLAN-149 (`premiumFirst`): for the first Fresh die of each customer only.
  premium: (R.fruitPricing
    ? (R.premiumFirst
      ? `+$${R.premiumAsk} on top of your price for the first Fresh die each customer buys from you. Never from a guest.`
      : `+$${R.premiumAsk} on top of your price for each Fresh die a customer buys from you. Never from a guest.`)
    : (R.premiumFirst
      ? `You may ask $${R.premiumAsk} more of a customer you offer a Fresh die. Never of a guest.`
      : `You may ask $${R.premiumAsk} more for each Fresh die you offer a customer. Never for a guest.`))
    // PLAN-182 (`colours`): the payoff line of the Fresh pair.
    + (R.colours && R.premiumFirst ? ' With a Cold Room: every Fresh die.' : ''),
  // PLAN-182: the two new upgrades (only in a game with `colours`).
  coldroom: `Each night up to ${R.coldCap} of your dice showing 3 don't drop: mango first, then watermelon, apple, grape.`,
  specialty: `When you build it, name a fruit. +$${R.specialtyTip} for each die of that fruit a customer or guest buys from you.`,
};

/** PLAN-182: favour cards' words in a Dice Market with `colours` (dice, not pieces), where they differ. */
export const DICE_FAVOUR_TEXT: Partial<Record<FavourId, string>> = {
  freeFruit: 'Take 1 die from the Wholesale Market for free. It does not count toward the dice you may buy today.',
  fridge: 'Every ripe die on your rack goes up 1 (never above its fruit\'s top). Green mangoes do not change.',
};

/** PLAN-182: each favour card's bonus line, for a stall that owns an upgrade of the card's colour. */
export const DICE_FAVOUR_BONUS: Partial<Record<FavourId, string>> = {
  fridge: 'Tonight none of your ripe dice drop either.',
  taste: 'Every Fresh die pays $1 more, not only the first.',
  freeFruit: 'Take 2 dice of the same fruit.',
  priority: 'You may also buy 1 more die tomorrow.',
  gossip: 'Tomorrow morning you also see the walk-ins who come the day after.',
  ripe: 'First take 1 Green mango from the market, free.',
};

/** PLAN-182: does the game on the table play the upgrades and favour cards in colours? */
export const coloursShown = (): boolean => diceMode() && R.colours;
/** PLAN-182: an upgrade's or a favour card's colour in the game on the table (undefined: none, or no colours). */
export const upgradeColour = (id: UpgradeId): Colour | undefined => (coloursShown() ? UPGRADE_COLOUR[id] : undefined);
export const favourColour = (id: FavourId): Colour | undefined => (coloursShown() ? FAVOUR_COLOUR[id] : undefined);
/** A favour card's words for the game on the table. */
export const favourText = (id: FavourId): string => (coloursShown() ? DICE_FAVOUR_TEXT[id] : undefined) ?? FAVOURS[id].text;
/** PLAN-182: a favour card's bonus line, with what it needs ("With a Fresh upgrade"), in the game on the table. */
export const favourBonusLine = (id: FavourId): { needs: string; text: string } | undefined => {
  const c = favourColour(id);
  const text = DICE_FAVOUR_BONUS[id];
  return c && text ? { needs: `With a ${COLOUR_NAME[c]} upgrade`, text } : undefined;
};
/** PLAN-182: a colour's name ("Fresh") for a label. */
export const colourName = (c: Colour): string => COLOUR_NAME[c];

/** PLAN-149: what the How to play page says of the Premium Display and the Juice Bar in the Rush. PLAN-182: with
 *  colours, also the Specialty Stand and Taste Test, and the two payoff lines. */
export const diceExtrasWords = (): string => (R.colours
  ? `A Premium Display pays $${R.premiumAsk} extra for ${R.premiumFirst ? 'the first Fresh die a customer buys from you (never from a guest); beside a Cold Room, for every Fresh die' : 'each Fresh die you sell (never from a guest)'}. A Juice Bar pays $${R.juiceTip} extra for each Okay or Soft die, and for every die a Bargain customer buys. A Specialty Stand pays $${R.specialtyTip} extra for each die of its fruit; Taste Test pays $${R.premiumAsk} extra for the first Fresh die each customer buys from you on the day it is played. All are paid on top and are not part of the total the customer compares.`
  : `A Premium Display pays $${R.premiumAsk} extra for ${R.premiumFirst ? 'the first Fresh die a customer buys from you' : 'each Fresh die you sell'} (never from a guest). A Juice Bar pays $${R.juiceTip} extra for each Okay or Soft die. Both are paid on top and are not part of the total the customer compares.`);

/** PLAN-182: what the How to play page says of the three colours of upgrades and favour cards. */
export const diceColourWords = (): string[] => {
  const cost = (id: UpgradeId) => `${UPGRADES[id].title} $${id === 'premium' ? R.premiumCost : id === 'juicebar' ? R.juiceCost : UPGRADES[id].cost}`;
  return [
    `Upgrades come in three colours, two of each: Fresh (${cost('coldroom')}, ${cost('premium')}), Bulk (${cost('barrow')}, ${cost('juicebar')}) and Specialist (${cost('ripening')}, ${cost('specialty')}). A stall has room for two, one an evening.`,
    `Own both upgrades of a colour and the second one's payoff line counts: a Premium Display beside a Cold Room pays on every Fresh die, and a Juice Bar beside a Handcart turns up to ${R.juiceCartCap} dice into juice a night. A Specialty Stand names its fruit when it is built.`,
    'Favour cards come in the same colours, two of each kind. Each has a bonus line that counts while you own an upgrade of its colour: Fridge and Taste Test (Fresh), Free Fruit and Priority (Bulk), Gossip and Ripe and Ready (Specialist).',
  ];
};

/** PLAN-149: what the How to play page says of favour cards in the mode. */
export const diceFavourWords = (): string => `With perks and favour cards on: ${R.favourLimits
  ? `fill a customer's whole card and you draw a favour card (1 a day; hold up to ${FAVOUR_HAND_LIMIT})`
  : `every customer's whole card you fill gives you a favour card${R.orderFavours > 0 ? ', and so does a standing order delivered in full' : ''}. There is no daily limit and no hand limit; when the deck runs out, the played cards are shuffled back in`}. ${R.hiddenFavours ? 'Your cards are secret: the other stalls see how many you hold, not which. ' : ''}Each card says when it is played${R.scout && R.walkInsDown ? ". Scout, on your buying turn, turns one of today's face-down walk-ins over for you alone" : ''}.`;

/** PLAN-149: how the game is won, in one or two sentences: the stars, what leftover cash adds, the tie-break.
 *  PLAN-169: without stars, the most cash wins and level cash shares the win. */
export const diceWinWords = (): string => (!R.stars
  ? 'The most cash at the end of Day 7 wins. Level cash: the win is shared.'
  : R.cashPerStar > 0
  ? `When the game ends, every $${R.cashPerStar} you have left is 1 more star. Equal stars: the most cash left over after that.`
  : 'Equal stars: the most cash.');

/** PLAN-149: the starting cash in a sentence: one sum, or by place in Day 1's buying order ("first $10, second $11,
 *  third and fourth $12, fifth and sixth $13"). */
export function diceStartWords(seat: number[] = R.seatCash, flat: number = R.startCash): string {
  if (!seat.length || seat.every((x) => x === seat[0])) return `Every stall starts with $${seat[0] ?? flat}.`;
  const place = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
  const groups: { places: string[]; cash: number }[] = [];
  seat.slice(0, place.length).forEach((cash, i) => {
    const last = groups[groups.length - 1];
    if (last && last.cash === cash) last.places.push(place[i]);
    else groups.push({ places: [place[i]], cash });
  });
  return `Starting cash goes by Day 1's buying order: ${groups.map((g) => `${g.places.join(' and ')} $${g.cash}`).join(', ')}.`;
}

// ---------- PLAN-149: Market Days and standing orders ----------

/** The Dice Market's length (Setup.tsx DICE_DAYS; said here so the words need not load the set-up page). */
const WEEK = 7;
/** The Market Days of a game `days` long and the day each one's order is due. PLAN-183: the mode's own days, Day 3
 *  (due Day 5) and Day 5 (due Day 7); before it, Day 3 and Day 6 (due Day 7). */
export function diceMarketDays(days: number = WEEK): { day: number; due: number }[] {
  return R.orderDays.filter((d) => d < days).map((d) => ({ day: d, due: Math.min(d + ORDER_LEAD, days) }));
}
/** PLAN-183: the Market Day whose new order is turned over on the day an earlier one is due (Day 5), if any. */
export function diceOrderOverlap(days: number = WEEK): { day: number; due: number } | null {
  const md = diceMarketDays(days);
  return md.find((m) => md.some((x) => x.due === m.day)) ?? null;
}
const andList = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** A number for each fruit, said by its groups: "$5 for grapes, $6 for watermelons and apples, $10 for mangoes". */
function byFruitWords(n: Record<FruitId, number>, unit: (v: number) => string): string {
  const order: FruitId[] = ['grape', 'watermelon', 'apple', 'mango'];
  const groups: { v: number; fruits: FruitId[] }[] = [];
  for (const f of order) { const g = groups.find((x) => x.v === n[f]); if (g) g.fruits.push(f); else groups.push({ v: n[f], fruits: [f] }); }
  return groups.map((g) => `${unit(g.v)} for ${andList(g.fruits.map((f) => FRUIT[f].plural.toLowerCase()))}`).join(', ');
}
/** The stars a full delivery brings, in words: "2 stars (3 for a mango order)". PLAN-169: without stars, the favour
 *  cards it gives ("a favour card"). */
export function diceOrderStarWords(): string {
  if (!R.stars) return R.orderFavours === 1 ? 'a favour card' : `${R.orderFavours} favour cards`;
  const base = R.orderVp.apple;
  const odd = (Object.keys(R.orderVp) as FruitId[]).filter((f) => R.orderVp[f] !== base);
  return `${base} stars${odd.length ? ` (${odd.map((f) => `${R.orderVp[f]} for a ${FRUIT[f].name.toLowerCase()} order`).join(', ')})` : ''}`;
}
/** The set-up page's line for the third switch: Market Days and standing orders in three sentences. */
export function diceMarketDayWords(days: number = WEEK): string {
  const md = diceMarketDays(days);
  return `Market Days (${andList(md.map((m) => `Day ${m.day}`))}): a standing order is turned over. Stalls bid for it in secret, a price for each die; the lowest bid wins and puts down a stake. On the due day (${andList(md.map((m) => `Day ${m.due}`))}) the winner alone places dice on the order. All of them: the bid for each die, the stake back and ${diceOrderStarWords()}.`;
}
/** How to play, standing orders: the bid ... */
export const diceOrderBidWords = (): string => `Every stall with the stake in cash names, in secret, a price for each die: whole dollars from $1 up to the card's limit (${byFruitWords(R.orderCeiling, (v) => `$${v}`)}). Or it passes. The lowest bid wins. Level bids: the stall with ${R.stars ? 'fewer stars' : 'less cash'}, then the earlier in today's buying order. The winner puts down the stake at once (${byFruitWords(R.orderStake, (v) => `$${v}`)}). A stake that is held still counts as your cash when the morning top-up is worked out.`;
/** ... the delivery ... */
export const diceOrderDeliverWords = (): string => `On the due day the order is one more card at the end of the row. Only its holder places dice on it, in its Offer turn like on any card: Fresh or Okay dice of its fruit. Order dice get no price in the Price step, and no rival can take the order. Every die it wants: you are paid your bid for each die, the stake comes back, and you win ${diceOrderStarWords()}. Fewer: your bid for each die delivered, ${R.stars ? 'no stars' : 'no favour card'}, and the stake is lost.${overlapWords()}`;
/** PLAN-183: one sentence on Day 5, when one order is delivered and the next is bid for ('' when no days overlap). */
function overlapWords(): string {
  const o = diceOrderOverlap();
  return o ? ` On Day ${o.day} two orders stand at once: the one turned over on Day ${o.day - ORDER_LEAD} is delivered, and the new one is bid for that morning.` : '';
}
/** ... and when a mango order is passed over. */
export const diceOrderMangoWords = (): string => {
  // PLAN-183: a mango order comes only on the days its printed card names (Day 3 only); before it, the last Market Day
  // was too short for a Green mango (two nights to ripen).
  const md = diceMarketDays();
  const only = md.filter((m) => R.mangoOrderDays.includes(m.day) && m.due - m.day >= ORDER_LEAD).map((m) => `Day ${m.day}`);
  const days = only.length && only.length < md.length ? `A mango order comes only on ${only.join(' and ')}: on another Market Day the card is passed over and the next one turned. It is also passed over` : 'A mango order is passed over, and the next card turned,';
  return `${days} when that day's lorry brings fewer mangoes than the order wants.`;
};

/** PLAN-151: today's crowd before events, in words: "One customer for each stall, one fewer from 3 stalls (2 customers
 *  at 2 stalls, 3 at 4, 5 at 6), before events." */
export function diceCrowdWords(): string {
  const cut = R.fewerCustomers;
  if (!cut) return 'One customer for each stall, before events.';
  const at = (n: number) => n - (n >= R.fewerFrom ? cut : 0);
  return `One customer for each stall, ${cut === 1 ? 'one' : cut} fewer from ${R.fewerFrom} stalls (${at(2)} customers at 2 stalls, ${at(4)} at 4, ${at(6)} at 6), before events.`;
}

/** What a guest pays for a die of a fruit in this mode (its price is fixed: no event changes it). */
const G = R.guestPay;

export const DICE_EVENT_TEXT: Record<string, string> = {
  // PLAN-149: the five guests pay the mode's own prices (the standard cards print the standard game's).
  superfood: `Customers pay $1 more for each grape. Guest: the Gym Club wants 2 grapes, Fresh or Okay, and pays up to $${G.grape} for each.`,
  mangoCraze: `Customers pay $2 more for each mango. Guest: the Influencer wants 1 Fresh mango and pays up to $${G.mango}.`,
  hotel: `Guest: the Hotel Chef wants 1 apple ($${G.apple}), 1 watermelon ($${G.watermelon}) and 1 grape ($${G.grape}), Fresh or Okay.`,
  kenduri: `Guest: the Wedding Caterer wants 3 watermelons, Fresh or Okay, and pays up to $${G.watermelon} for each.`,
  bakeOff: `Customers pay $1 more for each apple. Guest: the Bakery wants 2 apples, Fresh or Okay, and pays up to $${G.apple} for each.`,
  // PLAN-149: the nine events back in the mode. Six as printed, in the mode's words ...
  durian: `Every die at the Wholesale Market costs $1 less (never below $${R.minCost}). Every customer pays $1 less for each die (never below $1).`,
  glut: `The lorry brings 1 extra grape for every 2 stalls (round up). A grape costs $1 less to buy (never below $${R.minCost}). Customers pay $1 less for each grape.`,
  blight: 'The lorry brings no apples. Customers pay $2 more for each apple.',
  goodHarvest: 'The lorry brings 1 extra die of each fruit for every 4 stalls (round up). Every customer pays $1 less for each die (never below $1).',
  badHarvest: 'The lorry brings half the load on its card (round up). Every customer pays $1 more for each die.',
  mangoWindfall: 'The lorry brings 1 extra ripe mango for every 2 stalls (round up). Customers pay $2 less for each mango.',
  // ... and three with a meaning of their own here (engine `diceEvent`, `breakdownKeeps`).
  inspector: `Before buying, pay $${R.inspectorFine} for each Soft die (a die showing 1) on your rack, never more than your cash. Never on the last day.`,
  priceControls: `Today every customer pays $${R.priceControls} less for each die (never below $1).`,
  ...(R.breakdownKeeps && !R.marketCarry ? { strike: 'No lorry today. The dice nobody bought yesterday are still at the Wholesale Market, one step older.' } : {}),
  priceHike: 'Every die at the Wholesale Market costs $1 more today.',
  festival: `Every customer pays $1 more for each die. Add 1 walk-in (2 at 4 to 6 stalls). The row holds at most ${R.rowExtra} customers more than there are stalls.`,
  touristBus: `Add 2 walk-ins (3 at 4 stalls, 4 at 5 or 6 stalls). The row holds at most ${R.rowExtra} customers more than there are stalls.`,
  // PLAN-148: nothing stays at the Wholesale Market overnight, so the Monsoon's night is about the racks only.
  ...(R.marketCarry ? {} : { monsoon: 'Remove 1 walk-in (2 at 4 to 6 stalls). No fruit ages tonight.' }),
  pasarMalam: `After the rush, the night hawker pays $${R.hawker} for one die of each fruit a stall offered today and did not sell (its oldest).`,
};

// PLAN-173: the deck of 40 revises eleven of the first 20; these are their words (the 20 new cards print their own).
if (R.events40) Object.assign(DICE_EVENT_TEXT, {
  mangoCraze: `Customers pay $1 more for each mango. Guest: the Influencer wants 1 Fresh mango and pays up to $${G.mango}. Only from Day 3.`,
  mangoWindfall: 'The lorry brings 1 extra ripe mango for every 2 stalls (round up). Customers pay $2 less for each mango (never below $1). Only from Day 3.',
  blight: 'The lorry brings half the apples on its card (round up). Customers pay $1 more for each apple.',
  festival: `Every customer pays $1 more for each die. Add 1 walk-in. The row holds at most ${R.rowExtra} customers more than there are stalls.`,
  touristBus: `Add 2 walk-ins (1 at 2 stalls). The row holds at most ${R.rowExtra} customers more than there are stalls.`,
  monsoon: 'Remove 1 walk-in (2 at 5 or 6 stalls).',
} satisfies Record<string, string>);

/** A perk's words for the game on the table. */
export const traitText = (id: TraitId): string => (diceMode() ? DICE_TRAIT_TEXT[id] : undefined) ?? TRAITS[id].text;
/** An upgrade's words for the game on the table. */
export const upgradeText = (id: UpgradeId): string => (diceMode() ? DICE_UPGRADE_TEXT[id] : undefined) ?? UPGRADES[id].text;
/** What an upgrade costs to build in the game on the table (engine `upgradeCost`, by the mode's own rule). */
export const upgradePrice = (id: UpgradeId): number => (diceMode() && id === 'premium' ? R.premiumCost : diceMode() && id === 'juicebar' ? R.juiceCost : UPGRADES[id].cost);
/** The two big words on an upgrade's card for the game on the table, where the mode's differ (undefined: as printed). */
export const upgradeFigure = (id: UpgradeId): { big: string; small: string } | undefined => {
  if (!diceMode()) return undefined;
  if (id === 'premium') return { big: `+$${R.premiumAsk}`, small: R.premiumFirst ? 'First Fresh die of a customer' : 'Each Fresh die sold' };
  if (id === 'juicebar' && R.colours) return { big: `+$${R.juiceTip}`, small: 'Each Bargain, Okay or Soft die' };
  if (id === 'coldroom') return { big: `${R.coldCap}`, small: 'Dice showing 3 kept a night' };
  if (id === 'specialty') return { big: `+$${R.specialtyTip}`, small: 'Each die of your fruit' };
  return undefined;
};
/** PLAN-173: the event cards of the game on the table, as its players see them: in a Dice Market its deck of 40 (the
 *  first 20 as the mode makes them, titles included); otherwise the 20. */
export const shownEvents = (): EventCard[] => (diceMode() && R.events40 ? ALL_EVENT_CARDS.map((e) => diceEvent(R, e)) : EVENT_CARDS);
/** One event card by its code key, as `shownEvents` shows it (any card of any deck, for a game saved earlier). */
export const shownEvent = (id: string): EventCard | undefined => {
  const e = ALL_EVENT_CARDS.find((c) => c.id === id);
  return e && diceMode() ? diceEvent(R, e) : e;
};
/** An event's words for the game on the table. */
export const eventText = (e: { id?: string; text: string }): string => (diceMode() && e.id ? DICE_EVENT_TEXT[e.id] : undefined) ?? e.text;
