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
  nestegg: `Start with $${R.startCash + R.nestEgg} instead of $${R.startCash}. Buy first on Day 3.`,
  keeper: 'Each night, name 1 fruit. Your dice of it don\'t drop that night.',
  earful: `Each evening, look at one of tomorrow's walk-ins. Once a day, a walk-in you have seen tips you $${R.sharpEars.more} when you sell to them ($${R.sharpEars.two} at 2 stalls).`,
};

export const DICE_UPGRADE_TEXT: Partial<Record<UpgradeId, string>> = {
  juicebar: `+$${R.juiceTip} on top of your price for each Okay or Soft die a customer buys from you. Each night up to ${JUICE_CAP} of your dice that would spoil become juice: $${JUICE_VALUE} each.`,
  barrow: `Buy up to ${R.handcartBuy} dice a day. Your rack holds ${R.handcartRack}.`,
  // PLAN-145 (one price for each fruit): the Premium Display raises no ceiling now; it pays on top, like the Juice Bar's tip.
  premium: R.fruitPricing
    ? `+$${R.premiumAsk} on top of your price for each Fresh die a customer buys from you. Never from a guest.`
    : `You may ask $${R.premiumAsk} more for each Fresh die you offer a customer. Never for a guest.`,
};

export const DICE_EVENT_TEXT: Record<string, string> = {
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
/** An event's words for the game on the table. */
export const eventText = (e: { id?: string; text: string }): string => (diceMode() && e.id ? DICE_EVENT_TEXT[e.id] : undefined) ?? e.text;
