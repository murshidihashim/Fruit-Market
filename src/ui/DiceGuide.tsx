// How to play, Quick ref (PLAN-161; before it the owner's one-page sheet, PLAN-154): the Dice Market's day at a glance,
// the page a game's menu opens on. One row for each step of the day, with the step's name as the game's step bar shows
// it, then the dice, the customers' marks and how to win. Every number the game sets is read from the mode's settings
// (engine DICE_RULES) and the fruit data, so the page cannot drift from the game; the steps of a day and the rush's order
// are the engine's (settlePooled). It reads no game in progress, so it shows nothing a player should not see.
import type { ComponentChildren } from 'preact';
import { FRUIT, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { FruitSvg } from './fruitIcons';
import { Gem, VpStar } from './gem';
import { diceMarketDays } from './diceWords';
import './diceGuide.css';

/** The fruits in the order the market's crates stand. */
const FRUITS: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
/** The number a fruit's die shows when the lorry brings it (a mango comes Green, so its green days count too). */
export const startsAt = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;
/** What a die costs on the day it arrives: Fresh, or Green for a fruit that comes Green. */
export const buysAt = (f: FruitId): number => (FRUIT[f].unripeSlots ? R.cost[f].unripe : R.cost[f].fresh);

/** The page's title and the line under it. */
export const GUIDE_TITLE = 'Fruit Market — How to Play';
export const GUIDE_TAG = 'Buy fruit, compete for customers and make money. Sell your fruits before they spoil!';

/** The order a customer buys dice in, from the engine's rule (settlePooled). */
export const RUSH_ORDER: string[] = [...(R.pooledOrder === 'price' ? ['lowest price', 'highest number'] : ['highest number', 'lowest price']), 'Haggler', 'earlier buyer'];
/** Who keeps a filled card (settlePooled's keep tests). */
export const KEEP_ORDER: string[] = ['most dice sold', 'higher numbers', 'lower total paid', 'later buyer'];

/** One step of the day: the step's tag as the game shows it, then its one or two lines. */
function Row({ step, children }: { step: string; children: ComponentChildren }) {
  return <li class="qr-row"><b class="dp-step qr-tag">{step}</b><div>{children}</div></li>;
}

export function DiceGuide() {
  const md = diceMarketDays();
  return (
    <div class="dg qr" data-a="quick-ref">
      <header class="qr-win">
        <h2>Most stars after Day 7 wins</h2>
        <p>Keep a filled customer card: its stars <VpStar /> · Every ${R.cashPerStar} left at the end: 1 <VpStar /> · Level: most leftover cash</p>
      </header>

      <ol class="qr-day" aria-label="A day">
        <Row step="Morning">Event and lorry. From Day 2 the poorest stall buys first.{R.walkInsDown ? ' Walk-ins stay face down until buying ends.' : ''}{md.length ? <> Days {md.map((m) => m.day).join(' & ')}: a standing order for secret bids.</> : null}</Row>
        <Row step="Buy">Up to <b>{R.buy}</b> dice a turn; your rack holds <b>{R.rack}</b>. {R.marketCarry ? '' : 'Unbought market dice are gone tonight.'}</Row>
        <Row step="Offer">One turn each, {R.offerOrder === 'reverse' ? <b>last buyer first</b> : 'in buying order'}. Right fruit, fresh enough, no more than wanted.</Row>
        <Row step="Price">One <b>secret</b> price per fruit, ${R.minAsk} to the card's price. Same price for every customer.</Row>
        <Row step="Rush">
          Buys by <b>{RUSH_ORDER.join(' → ')}</b>.<br />
          Card filled: <b>{KEEP_ORDER[0]}</b> keeps it <small>(then {KEEP_ORDER.slice(1).join(', ')})</small>. Part order: cash, no stars.
        </Row>
        <Row step="Evening">Play favour cards. {md.length ? <>Build an upgrade on Days {md.map((m) => m.day).join(' & ')}.</> : null}</Row>
        <Row step="Night">Unsold dice stay on your rack. Every die <b>−1</b>; below 1 it spoils.</Row>
      </ol>

      <section class="qr-box" aria-label="Dice">
        <h3 class="dg-h">Dice: the number is days left</h3>
        <div class="qr-fresh">
          <span class="dg-chip fresh">3+ Fresh</span><span class="dg-chip okay">2 Okay</span><span class="dg-chip soft">1 Soft</span><span class="dg-chip gone">0 Spoiled</span>
        </div>
        <div class="dg-fruits">
          {FRUITS.map((f) => (
            <div class="dg-fruit">
              <Gem f={f} pos={startsAt(f) - 1} size={30} />
              <b>{FRUIT[f].name}</b>
              <span class="dg-price">${buysAt(f)}</span>
              <small>arrives {startsAt(f)}{FRUIT[f].unripeSlots ? ', Green' : ''}</small>
            </div>
          ))}
        </div>
        <p class="dg-note dg-mango"><FruitSvg id="mango" size={16} alt="" /> Green mangoes can be sold from {FRUIT.mango.ripe.length}.</p>
      </section>

      <section class="qr-box" aria-label="Customers">
        <h3 class="dg-h">Customer marks: the lowest die they take</h3>
        <div class="qr-marks">
          <span><b>3+</b>Premium<small>Fresh only</small></span>
          <span><b>2+</b>Everyday<small>Fresh or Okay</small></span>
          <span><b>1+</b>Bargain<small>any die</small></span>
        </div>
      </section>
    </div>
  );
}
