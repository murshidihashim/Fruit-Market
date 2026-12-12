// Dice Market 2.0: what a perk, an upgrade and an event card say in the mode, where its rules differ from the
// standard game's (data.ts holds the standard words). The game screen says which game is on the table (diceMode.ts),
// so the many places that print a card's words need no new parameter. Only words: every number comes from the mode's
// own settings (engine DICE_RULES), and no rule reads this file.
import { CHARMER_DAILY_FAVOURS, FAVOUR_HAND_LIMIT, JUICE_CAP, JUICE_VALUE, TRAITS, UPGRADES, type TraitId, type UpgradeId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { diceMode } from './diceMode';

export const DICE_TRAIT_TEXT: Partial<Record<TraitId, string>> = {
  haggler: 'When two offers to a customer are level on dice, price and freshness, the customer buys from you.',
  basket: 'Buy 1 extra die each day.',
  bargain: `Your first die each day costs $1 less (never below $${R.minCost}).`,
  favourite: `A customer whose whole card you fill tips you $${R.tipJar}.`,
  charmer: `Start with ${R.charmerStart} favour cards. Hold up to ${FAVOUR_HAND_LIMIT + 1}. Earn up to ${CHARMER_DAILY_FAVOURS} a day.`,
  // PLAN-149: starting cash goes by Day 1's buying order, so the Nest Egg is said as what it adds.
  nestegg: R.seatCash.length ? `Start with $${R.nestEgg} more. Buy first on Day 3.` : `Start with $${R.startCash + R.nestEgg} instead of $${R.startCash}. Buy first on Day 3.`,
  keeper: 'Each night, name 1 fruit. Your dice of it don\'t drop that night.',
  // PLAN-149: Sharp Ears looks at `earPeeks` walk-ins an evening in the mode.
  earful: `Each evening, look at ${R.earPeeks === 1 ? 'one' : R.earPeeks} of tomorrow's walk-ins. Once a day, a walk-in you have seen tips you $${R.sharpEars.more} when you sell to them ($${R.sharpEars.two} at 2 stalls).`,
};

export const DICE_UPGRADE_TEXT: Partial<Record<UpgradeId, string>> = {
  juicebar: `+$${R.juiceTip} on top of your price for each Okay or Soft die a customer buys from you. Each night up to ${JUICE_CAP} of your dice that would spoil become juice: $${JUICE_VALUE} each.`,
  barrow: `Buy up to ${R.handcartBuy} dice a day. Your rack holds ${R.handcartRack}.`,
  // PLAN-145 (one price for each fruit): the Premium Display raises no ceiling now; it pays on top, like the Juice Bar's tip.
  // PLAN-149 (`premiumFirst`): for the first Fresh die of each customer only.
  premium: R.fruitPricing
    ? (R.premiumFirst
      ? `+$${R.premiumAsk} on top of your price for the first Fresh die each customer buys from you. Never from a guest.`
      : `+$${R.premiumAsk} on top of your price for each Fresh die a customer buys from you. Never from a guest.`)
    : (R.premiumFirst
      ? `You may ask $${R.premiumAsk} more of a customer you offer a Fresh die. Never of a guest.`
      : `You may ask $${R.premiumAsk} more for each Fresh die you offer a customer. Never for a guest.`),
};

/** PLAN-149: what the How to play page says of the Premium Display and the Juice Bar in the Rush. */
export const diceExtrasWords = (): string => `A Premium Display pays $${R.premiumAsk} extra for ${R.premiumFirst ? 'the first Fresh die a customer buys from you' : 'each Fresh die you sell'} (never from a guest). A Juice Bar pays $${R.juiceTip} extra for each Okay or Soft die. Both are paid on top and are not part of the total the customer compares.`;

/** PLAN-149: what the How to play page says of favour cards in the mode. */
export const diceFavourWords = (): string => `With perks and favour cards on: fill a customer's whole card and you draw a favour card (1 a day; hold up to ${FAVOUR_HAND_LIMIT}). ${R.hiddenFavours ? 'Your cards are secret: the other stalls see how many you hold, not which. ' : ''}Each card says when it is played${R.scout && R.walkInsDown ? ". Scout, on your buying turn, turns one of today's face-down walk-ins over for you alone" : ''}.`;

/** PLAN-149: how the game is won, in one or two sentences: the stars, what leftover cash adds, the tie-break. */
export const diceWinWords = (): string => (R.cashPerStar > 0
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

/** What a guest pays for a die of a fruit in this mode (its price is fixed: no event changes it). */
const G = R.guestPay;

export const DICE_EVENT_TEXT: Record<string, string> = {
  // PLAN-149: the five guests pay the mode's own prices (the standard cards print the standard game's).
  superfood: `Customers pay $1 more for each blueberry. Guest: the Gym Club wants 2 blueberries, Fresh or Okay, and pays up to $${G.blueberry} for each.`,
  mangoCraze: `Customers pay $2 more for each mango. Guest: the Influencer wants 1 Fresh mango and pays up to $${G.mango}.`,
  hotel: `Guest: the Hotel Chef wants 1 apple ($${G.apple}), 1 watermelon ($${G.watermelon}) and 1 blueberry ($${G.blueberry}), Fresh or Okay.`,
  kenduri: `Guest: the Wedding Caterer wants 3 watermelons, Fresh or Okay, and pays up to $${G.watermelon} for each.`,
  bakeOff: `Customers pay $1 more for each apple. Guest: the Bakery wants 2 apples, Fresh or Okay, and pays up to $${G.apple} for each.`,
  // PLAN-149: the nine events back in the mode. Six as printed, in the mode's words ...
  durian: `Every die at the Wholesale Market costs $1 less (never below $${R.minCost}). Every customer pays $1 less for each die (never below $1).`,
  glut: `The lorry brings 1 extra blueberry for every 2 stalls (round up). A blueberry costs $1 less to buy (never below $${R.minCost}). Customers pay $1 less for each blueberry.`,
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

/** A perk's words for the game on the table. */
export const traitText = (id: TraitId): string => (diceMode() ? DICE_TRAIT_TEXT[id] : undefined) ?? TRAITS[id].text;
/** An upgrade's words for the game on the table. */
export const upgradeText = (id: UpgradeId): string => (diceMode() ? DICE_UPGRADE_TEXT[id] : undefined) ?? UPGRADES[id].text;
/** What an upgrade costs to build in the game on the table (engine `upgradeCost`, by the mode's own rule). */
export const upgradePrice = (id: UpgradeId): number => (diceMode() && id === 'premium' ? R.premiumCost : UPGRADES[id].cost);
/** The two big words on an upgrade's card for the game on the table, where the mode's differ (undefined: as printed). */
export const upgradeFigure = (id: UpgradeId): { big: string; small: string } | undefined => (diceMode() && id === 'premium'
  ? { big: `+$${R.premiumAsk}`, small: R.premiumFirst ? 'First Fresh die of a customer' : 'Each Fresh die sold' }
  : undefined);
/** An event's words for the game on the table. */
export const eventText = (e: { id?: string; text: string }): string => (diceMode() && e.id ? DICE_EVENT_TEXT[e.id] : undefined) ?? e.text;
