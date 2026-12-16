// How to play, Quick ref (PLAN-161; before it the owner's one-page sheet, PLAN-154): the Dice Market's day at a glance,
// the page a game's menu opens on. One row for each step of the day, with the step's name as the game's step bar shows
// it, then the dice, the customers' marks and how to win. Every number the game sets is read from the mode's settings
// (engine DICE_RULES) and the fruit data, so the page cannot drift from the game; the steps of a day and the rush's order
// are the engine's (settlePooled). It reads no game in progress, so it shows nothing a player should not see.
import type { ComponentChildren } from 'preact';
import { FAVOUR_HAND_LIMIT, FRUIT, MAX_UPGRADES, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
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

/** One step of the day: its icon, its tag as the game shows it, and its essentials (numbers in bold). */
function Row({ icon, step, children }: { icon: IconName; step: string; children: ComponentChildren }) {
  return <li class="qr-row"><Icon name={icon} size={18} /><b class="dp-step qr-tag">{step}</b><span>{children}</span></li>;
}

/** A priority line: what decides first, then what breaks a tie, in order. */
function Order({ what, steps, kind = '' }: { what: string; steps: readonly string[]; kind?: string }) {
  return (
    <li class={`qr-ord ${kind}`}><b>{what}</b><span aria-label={`${what}: ${steps.join(', then ')}`}>{steps.map((x, i) => <>{i > 0 && <i aria-hidden="true">→</i>}<em class={i === 0 ? 'top' : ''}>{x}</em></>)}</span></li>
  );
}

/** A section of the player aid, lettered A to D. */
function Part({ k, title, children }: { k: string; title: string; children: ComponentChildren }) {
  return <section class="qr-part" aria-label={title}><h3 class="qr-h"><b>{k}</b>{title}</h3>{children}</section>;
}

export function DiceGuide() {
  const md = diceMarketDays();
  const days = md.map((m) => m.day).join(' & ');
  const dues = md.map((m) => m.due).join(' & ');
  return (
    <div class="dg qr" data-a="quick-ref">
      <Part k="1" title="Objective & scoring">
        <p class="qr-line"><b>Cash</b> buys fruit, upgrades and stakes. <b>Stars</b> win.</p>
        <p class="qr-score">
          <span><b>Completed cards</b> earn their stars</span><i>+</i>
          <span><b>every ${R.cashPerStar} left</b> = 1 <VpStar /></span>
        </p>
        <p class="qr-note">Most stars after Day 7 wins. Tie: most cash.</p>
      </Part>

      <Part k="2" title="Every morning">
        <ol class="qr-day qr-am" aria-label="Every morning">
          <Row icon="sun" step="Event">From Day 2: turn over the top event card</Row>
          <Row icon="crate" step="Lorry">Its card's fruit, +1 of most fruits, reaches the market</Row>
          <Row icon="cart" step="Customers">Regular face up{R.walkInsDown ? ' · walk-ins face down until buying ends' : ''} · tomorrow's strip shows next</Row>
        </ol>
      </Part>

      <Part k="3" title="Buy · Offer · Rush">
        <ol class="qr-day" aria-label="A day">
          <Row icon="cart" step="Buy">Up to <b>{R.buy}</b> dice · rack holds <b>{R.rack}</b></Row>
          <Row icon="crate" step="Offer"><b>1 turn</b> each · right fruit, fresh enough, ≤ wanted</Row>
          <Row icon="tag" step="Price">Then, in secret: <b>1 price</b> per fruit for every card you offered it to</Row>
          <Row icon="coin" step="Rush">Cheapest first · cash per die · <b>whole</b> order: card to most dice</Row>
          <Row icon="moon" step="Night">Unsold dice stay · every die <b>−1</b> · 0 thrown away · market cleared</Row>
        </ol>
      </Part>

      <Part k="4" title="Customers & freshness">
        <p class="qr-line"><b>Card</b> fruit and how many · price is the most they pay per die · <b>3+</b> Fresh only, <b>2+</b> Okay or better, <b>1+</b> any</p>
        <div class="qr-fresh">
          {([[3, 'fresh', '3+', 'Fresh'], [2, 'okay', '2', 'Okay'], [1, 'soft', '1', 'Soft']] as const).map(([n, k, num, w]) => (
            <span class={`qr-st ${k}`}><Gem f="watermelon" pos={n - 1} size={24} /><b>{num}</b><small>{w}</small></span>
          ))}
          <span class="qr-st gone"><i aria-hidden="true">✕</i><b>0</b><small>Thrown away</small></span>
        </div>
        <div class="qr-starts">
          {FRUITS.map((f) => (
            <span><Gem f={f} pos={startsAt(f) - 1} size={26} label={`${FRUIT[f].name}: arrives showing ${startsAt(f)}, costs $${buysAt(f)}`} /><small>{FRUIT[f].name} <b>${buysAt(f)}</b></small></span>
          ))}
        </div>
        <p class="qr-note">The number is the days left. Mango arrives green (5, 4); sells from {FRUIT.mango.ripe.length}.</p>
      </Part>

      <Part k="5" title="Market Days">
        <ul class="qr-md">
          <li><b>Standing order</b><span>Days {days}: secret bids, lowest wins and pays a stake now. Owe it on Day {dues}: all = bid × dice, stake back, stars; fewer = paid for those, stake lost.</span></li>
          <li><b>Upgrade</b><span>Evenings of Days {days}: build 1 (room for {MAX_UPGRADES}). Lasts all game.</span></li>
          <li><b>Favour card</b><span>Any day you keep a customer card (1 a day, hold {FAVOUR_HAND_LIMIT}). Play when the card says.</span></li>
        </ul>
      </Part>

      <Part k="6" title="Turn order & priorities">
        <ul class="qr-ords">
          <Order what="Buying" steps={['least cash', 'round the table']} />
          <Order what="Offering" steps={['last buyer', '…', 'first buyer']} />
          <Order what="Each die sold" steps={RUSH_ORDER} kind="sell" />
          <Order what="Card kept" steps={KEEP_ORDER} kind="card" />
        </ul>
        <p class="qr-note">Day 1's buying order is drawn at random.</p>
      </Part>
    </div>
  );
}
