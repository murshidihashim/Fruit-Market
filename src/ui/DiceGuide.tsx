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
import { Icon } from './icons';
import type { IconName } from './exchangeArt';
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

/** One step of the day: its icon, its tag as the game shows it, a few words, and its numbers as chips. */
function Row({ icon, step, chips, children }: { icon: IconName; step: string; chips?: ComponentChildren[]; children?: ComponentChildren }) {
  return (
    <li class="qr-row">
      <Icon name={icon} size={20} />
      <b class="dp-step qr-tag">{step}</b>
      <div>{chips && <span class="qr-chips">{chips.map((c) => <i>{c}</i>)}</span>}{children && <small>{children}</small>}</div>
    </li>
  );
}

/** A priority line: what decides first, then what breaks a tie, in order. */
function Order({ what, steps }: { what: string; steps: string[] }) {
  return (
    <li class="qr-ord"><b>{what}</b><span>{steps.map((x, i) => <>{i > 0 && <i aria-hidden="true">→</i>}<em class={i === 0 ? 'top' : ''}>{x}</em></>)}</span></li>
  );
}

export function DiceGuide() {
  const md = diceMarketDays().map((m) => m.day).join(' & ');
  return (
    <div class="dg qr" data-a="quick-ref">
      <header class="qr-win">
        <h2>Most stars after Day 7 wins</h2>
        <p><span>Filled card: its <VpStar /></span><span>Every ${R.cashPerStar} left: 1 <VpStar /></span><span>Tie: most cash</span></p>
      </header>

      <ol class="qr-day" aria-label="A day">
        <Row icon="sun" step="Morning" chips={md ? [`Days ${md}: standing order`] : undefined}>Event, lorry, today's customers.{R.walkInsDown ? ' Walk-ins face down until buying ends.' : ''}</Row>
        <Row icon="cart" step="Buy" chips={[<><b>{R.buy}</b> dice max</>, <>rack <b>{R.rack}</b></>]}>{R.marketCarry ? '' : 'Unbought market fruit is gone tonight.'}</Row>
        <Row icon="crate" step="Offer" chips={['1 turn each', R.offerOrder === 'reverse' ? 'last buyer first' : 'buying order']}>Right fruit, fresh enough, no more than wanted.</Row>
        <Row icon="tag" step="Price" chips={['1 secret price per fruit', `$${R.minAsk} to card price`]}>Same price for every customer.</Row>
        <Row icon="coin" step="Rush" chips={[`${RUSH_ORDER[0]} first`]}>Each die pays its stall. Filled card: most dice sold keeps it. Part order: cash only.</Row>
        <Row icon="lantern" step="Evening" chips={md ? ['favour cards', `upgrades Days ${md}`] : ['favour cards']} />
        <Row icon="moon" step="Night" chips={['every die −1', 'below 1: spoiled']}>Unsold dice stay on your rack.</Row>
      </ol>

      <section class="qr-box" aria-label="Who goes first">
        <h3 class="dg-h"><Icon name="scales" size={18} />Who goes first</h3>
        <ul class="qr-ords">
          <Order what="Buying" steps={['least cash', 'round the table']} />
          <Order what="Offering" steps={['last buyer', 'first buyer']} />
          <Order what="Each die sold" steps={RUSH_ORDER} />
          <Order what="Card kept" steps={KEEP_ORDER} />
        </ul>
        <p class="dg-note">Day 1's buying order is drawn at random.</p>
      </section>

      <section class="qr-box" aria-label="Dice and customers">
        <h3 class="dg-h">Dice: the number is days left</h3>
        <div class="qr-fresh">
          {([[3, 'fresh', '3+ Fresh'], [2, 'okay', '2 Okay'], [1, 'soft', '1 Soft']] as const).map(([n, k, w]) => <span class={`dg-chip ${k}`}><Gem f="watermelon" pos={n - 1} size={22} />{w}</span>)}
          <span class="dg-chip gone">0 Spoiled</span>
        </div>
        <div class="qr-marks">
          <span><b>3+</b>Premium<small>Fresh only</small></span>
          <span><b>2+</b>Everyday<small>Fresh or Okay</small></span>
          <span><b>1+</b>Bargain<small>any die</small></span>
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
    </div>
  );
}
