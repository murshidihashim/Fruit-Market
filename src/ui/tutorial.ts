// The first-game coach: one short tip per new situation, shown once, never blocking the board, and the first Market
// Day evening's pop-up (when it shows is decided here; FirstTime.tsx draws it).
import { FAVOURS } from '../engine/data';
import { DICE_RULES, activePlayer, canPlayFavour, canUpgrade, diceOn, isDraftNight, marketDaysOn, type GameState } from '../engine/game';
import { diceMarketDays } from './diceWords';
import { TIE_ORDER_CARD } from './rulesText';

const KEY = 'fm.tutorial';

export interface Tip { id: string; title: string; text: string }

// The wording follows the glossary (DEC-087) and rules 20. There is no tip for picking a perk: the picker's own card
// says the same sentence (ids already kept on a phone, 'trait' among them, are harmless).
export const TIPS: Tip[] = [
  { id: 'morning', title: 'Morning', text: 'Each morning starts with today’s news and the lorry. Today’s customers are at the top, under tomorrow’s. Tap Start buying.' },
  { id: 'buy', title: 'Your turn to buy', text: 'Tap a fruit to buy, freshest at the top. Buy what the customers want. Fresher costs more, but customers pay more for it.' },
  { id: 'bought', title: 'On your shelf', text: 'It\'s on your shelf. Tap Done buying when you\'re finished.' },
  { id: 'stall', title: 'Fill your crate', text: 'Tap + beside a row to put that piece in your crate. Only pieces in your crate can sell today. Rivals see how many, not which fruit.' },
  { id: 'bid', title: 'Secret prices', text: 'Set a price for each fruit with − and +. You see how many pieces each rival has in their crate, not which fruit. Prices and crates open at the bell. The cheapest stall sells first.' },
  { id: 'reveal', title: 'The rush', text: `Each customer bought from the cheapest stall with fruit fresh enough for their price. Ties: ${TIE_ORDER_CARD} in today's buying.` },
  // The words for a stall that is not known; tipFor says what this evening offers the stall deciding (eveningTip).
  { id: 'evening', title: 'Evening', text: 'If you can, play a favour card or build an upgrade. Then tap Lights out, and night falls.' },
  { id: 'day2', title: 'From Day 2', text: 'From now on the poorest stall buys first, then the others clockwise. Most cash after the last day wins.' },
];

// Dice Market 2.0 has its own coach: the day's steps (Offer, Price, Rush) and the goal (stars) are not the standard
// game's, so none of the tips above would be true there. Each tip is kept under its own id ('dice-' + the moment), so
// a phone that has finished the standard coach still gets these in its first Dice Market game, and the other way
// round; Skip tutorial ends both.
const DICE = 'dice-';
export const DICE_TIPS: Tip[] = [
  // PLAN-149: starting cash goes by Day 1's buying order, which the first morning's tip says where that is so.
  { id: `${DICE}morning`, title: 'Morning', text: `Each morning starts with today’s news and the lorry. Today’s customers are at the top, under tomorrow’s.${new Set(DICE_RULES.seatCash).size > 1 ? ' Stalls that buy later today start with a little more cash.' : ''} Tap Start buying.` },
  { id: `${DICE}buy`, title: 'Your turn to buy', text: `Tap a price tag in the market to buy that die. Its number is the days it has left${DICE_RULES.marketCarry ? '; older dice cost less' : '. What nobody buys today is gone tomorrow'}. Tap a customer to see what the card costs to fill: ${DICE_RULES.stars ? 'fill a whole card and you win its stars' : 'fill a whole card and you get a favour card'}.${DICE_RULES.walkInsDown ? ' A walk-in is face down until buying ends: its back shows only the fruits it wants.' : ''}` },
  { id: `${DICE}bought`, title: 'On your rack', text: 'It\'s on your rack. Rivals saw you buy it; after today they see only how many dice you hold. Tap Done buying when you\'re finished. Your cash, top right, opens the list of stalls.' },
  { id: `${DICE}stall`, title: 'Offer your dice', text: DICE_RULES.offerTurns === 'once'
    ? `Your one turn to offer: tap a die on your rack, then a tray that lights up under a customer. Place as many as you like; Take back lifts the last one off. Tap Done when you are finished. ${DICE_RULES.pooledOrder === 'price' ? 'Dice at a lower price sell first; fresher dice break a level price.' : 'Fresh dice sell first.'}`
    : 'Tap a die on your rack, then a tray that lights up under a customer. One die a turn, and it stays where you put it. The stall that offers a customer the most dice wins them. Pass when you are done for today.' },
  { id: `${DICE}bid`, title: 'Secret prices', text: 'Set one price for each fruit you offered. It is the same for every customer, and each customer\'s total is worked out for you. Price a fruit above what a card pays and those dice come back unsold. Rivals see your prices only at the rush.' },
  { id: `${DICE}reveal`, title: 'The rush', text: DICE_RULES.selling === 'pooled'
    ? `Each customer buys from every stall: ${DICE_RULES.pooledOrder === 'price' ? 'the dice at the lowest price first, then the freshest' : 'the freshest dice first, then the lowest price'}. Each die pays its own stall. When the card is filled, the stall that sold the most dice keeps it and draws a favour card. Dice not bought go back to their rack.`
    : 'Each customer buys from one stall: the most dice, then the lowest total, then the fresher dice. Fill the whole card and you keep it, with a favour card. Dice that lose go back to their rack.' },
  { id: `${DICE}evening`, title: 'Evening', text: 'If you can, play a favour card or build an upgrade. Then tap Lights out, and night falls.' },
  { id: `${DICE}day2`, title: 'From Day 2', text: `From now on the poorest stall buys first, then the others clockwise. When the last day ends, the most cash wins.${DICE_RULES.stars ? (DICE_RULES.cashPerStar > 0 ? ` Every $${DICE_RULES.cashPerStar} you have left then is 1 more star.` : ' Level on stars, the most cash.') : ' Level on cash: the win is shared.'}` },
];

function load(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; }
}

export function markSeen(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set([...load(), id])])); } catch { /* storage blocked: the tip may show again next game */ }
}

/** Turn the coach off for good: every later tip stays hidden until the tutorial is replayed from Settings. */
export function skipTutorial() {
  // ('day2' is what a phone from before PLAN-113 keeps for this; 'off' also ends the tips on a phone that had the guided
  // first sale, FIRST_SALE_DONE.)
  markSeen('day2');
  markSeen('off');
}

/** PLAN-161, How to play's Practice: the Dice Market's first-game tips show again in the next Dice Market game. The
 *  standard game's tips keep what this phone has seen ('off' goes, so 'day2' still ends those). */
export function replayDiceTips() {
  const keep = load().filter((id) => !id.startsWith(DICE) && id !== 'off');
  if (load().includes('off')) keep.push('day2');
  try { localStorage.setItem(KEY, JSON.stringify([...new Set(keep)])); } catch { /* storage blocked: every tip shows anyway */ }
}

export function resetTutorial() {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked: no tip was kept as seen, so every tip shows anyway */ }
}

/**
 * The evening tip for stall `p` (REP-122 C-14, S16): only what this evening really offers it, and what tonight does to
 * fruit. Since rules 19 a stall gets an evening only when it has something to decide, so the first one may be for an
 * upgrade alone, or a favour card alone; a Heatwave night ages fruit 2 steps and a Monsoon Downpour night not at all
 * (game.ts shelfSteps).
 */
export function eveningTip(s: GameState, p: number): string {
  const pl = s.players[p];
  if (!pl) return TIPS.find((t) => t.id === 'evening')!.text;
  const favour = pl.favours.some((id, i) => FAVOURS[id].when === 'evening' && canPlayFavour(s, p, i) === null);
  const upgrade = (pl.upgradeOffer ?? []).some((u) => canUpgrade(s, p, u) === null);
  const what = favour && upgrade ? 'Play a favour card or build an upgrade now, or both.'
    : favour ? 'You can play a favour card now, or keep it.'
    // (a Dice Market sells upgrades on those evenings whether or not its Market Days are on)
    : upgrade ? (diceOn(s.config) && !marketDaysOn(s) ? 'You can build 1 upgrade now.' : 'After a Market Day you can build 1 upgrade now.')
    : pl.trait === 'keeper' ? 'Name the fruit your Shade Cloth keeps from ageing tonight.'
    // PLAN-179: a Charmer with two favour cards drawn has that choice, whatever else the evening holds
    : pl.favourOffer?.length ? 'Keep one of the favour cards you drew.'
    : 'Make your choices for tonight.';
  const steps = Math.max(0, 1 + (s.event?.ageExtra ?? 0));
  const night = diceOn(s.config)
    ? (steps === 0 ? 'No die drops tonight.' : `Tonight every die drops by ${steps}.`)
    : steps === 0 ? 'No fruit ages tonight.' : steps === 1 ? 'Tonight all fruit ages one step.' : `Tonight all fruit ages ${steps} steps.`;
  return `${what} Then tap Lights out. ${night}`;
}

/** PLAN-149: the Day 2 tip of a Dice Market with Market Days on also says when they are and what they bring. */
export function diceDay2Tip(marketDays: boolean): string {
  const base = DICE_TIPS.find((t) => t.id === `${DICE}day2`)!.text;
  if (!marketDays) return base;
  const md = diceMarketDays();
  const days = md.map((m) => `Day ${m.day}`).join(' and ');
  return base.replace('When the last day ends', `${days} ${md.length === 1 ? 'is a Market Day' : 'are Market Days'}: bid in secret for a standing order, then deliver it on its due day for cash and a favour card. When the last day ends`);
}

/** The mark a phone kept once it had played the guided first sale to the bell (PLAN-113; the owner removed the guided
 *  sale in 1.31.2). A phone that has it still gets the tips for buying, the shelf, the crate and prices from Day 2 on
 *  (tipFor), as the guided sale had done those steps for it on Day 1. Its other mark, 'firstsale-skip', changes nothing. */
export const FIRST_SALE_DONE = 'firstsale';

/** The tip for this moment, if the player hasn't seen it yet. */
export function tipFor(s: GameState, ctx: { myBuyTurn: boolean; boughtToday: number; pricing: boolean; picker: boolean; evening: boolean }): Tip | null {
  const seen = load();
  if (seen.includes('off')) return null;
  // On a phone that had a guided first sale (FIRST_SALE_DONE) the tips for the steps it did on Day 1 (buying, the
  // shelf, the crate, prices) are still to come, each at its moment from Day 2 on; otherwise the Day 2 tip is the last.
  const dice = diceOn(s.config);
  if (dice ? seen.includes(`${DICE}day2`) : seen.includes('day2') && !seen.includes(FIRST_SALE_DONE)) return null;
  const pick = (id: string) => (dice ? (seen.includes(DICE + id) ? null : DICE_TIPS.find((t) => t.id === DICE + id)!) : seen.includes(id) ? null : TIPS.find((t) => t.id === id)!);
  if (ctx.picker) return null;
  if (s.phase === 'morning' && s.day === 1) return pick('morning');
  if (s.phase === 'buy' && ctx.myBuyTurn) return ctx.boughtToday > 0 ? pick('bought') : pick('buy');
  if (ctx.pricing) return s.phase === 'stall' ? pick('stall') : pick('bid');
  if (s.phase === 'reveal' && s.day === 1) return pick('reveal');
  if (ctx.evening) {
    // The coach is offline only, where the evening's active stall is the person deciding now (Game.tsx).
    // PLAN-128: on the first Market Day evening the Market Day pop-up comes first; this tip follows once it is read.
    if (marketDayIntro(s, activePlayer(s))) return null;
    const tip = pick('evening');
    return tip && { ...tip, text: eveningTip(s, activePlayer(s)) };
  }
  if (s.day >= 2 && s.phase === 'morning') {
    const tip = pick('day2');
    return tip && dice ? { ...tip, text: diceDay2Tip(marketDaysOn(s)) } : tip;
  }
  return null;
}

// ---------- PLAN-128: the first Market Day evening ----------

/** The mark kept with the tips once the Market Day pop-up has been read: it does not show again on this phone. */
export const MARKET_DAY_SEEN = 'marketday';

/**
 * Is this the moment for the Market Day pop-up (FirstTime.tsx MarketDayPopup)? Stall `p`'s own evening after a Market
 * Day (the evening upgrades are offered: isDraftNight), the first on this phone, with the tips on (Skip tutorial turns
 * them off: the 'off' mark). The caller asks only while `p`'s evening sheet is up, so online it never holds up anyone
 * else: every stall decides its evening at the same time.
 */
export function marketDayIntro(s: GameState, p: number): boolean {
  // (a Dice Market has no Market Days: its upgrade evenings are covered by its own evening tip)
  if (s.phase !== 'evening' || !s.players[p] || !isDraftNight(s) || diceOn(s.config)) return false;
  const seen = load();
  return !seen.includes('off') && !seen.includes(MARKET_DAY_SEEN);
}

/** The Market Day pop-up has been read. */
export const marketDayRead = () => markSeen(MARKET_DAY_SEEN);
