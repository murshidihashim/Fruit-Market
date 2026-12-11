// How to play: the Dice Market's own page. The seven pages of the book (HowToBook.tsx) teach the standard game; a Dice
// Market plays by other steps (Offer, Price, Rush) and another goal (stars), so the book opened from a Dice Market
// game shows this page, and the book's first page links to it. Words only, after RULES.md's "Dice Market" section;
// every number comes from the mode's own settings (engine DICE_RULES) and the fruit data, so the page cannot drift.
import { FRUIT, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { LANES } from './boardModel';

/** The number a fruit's die shows when the lorry brings it (its ripe days, and for a fruit that comes Green its green days). */
const arrives = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;
const cost = (f: FruitId): string => `${FRUIT[f].name} $${R.cost[f].fresh} / $${R.cost[f].okay} / $${R.cost[f].notso}${FRUIT[f].unripeSlots ? ` (Green $${R.cost[f].unripe})` : ''}`;
/** The stars of the guests an event brings, from the mode's settings. */
const guests = Object.entries(R.cardVp).map(([name, vp]) => `${name} ${vp}`).join(', ');

export const DICE_HOWTO_TITLE = 'Dice Market';

export function DiceHowTo() {
  return (
    <>
      <p>A <b>Dice Market</b> is a 7-day game against the computers or in Pass &amp; Play. Every piece of fruit is a <b>die</b> on your rack, and every rack is open to the table.</p>
      <h3 class="ht-h3">Goal</h3>
      <p><b>The most stars wins.</b> Every customer card prints 1, 2 or 3 stars. Fill a <b>whole</b> card and you keep it, with its stars. Level on stars: the most cash. Dice left at the end are worth nothing.</p>
      <h3 class="ht-h3">The dice</h3>
      <p>A die's number is the days it has left. {LANES.map((f) => `${FRUIT[f].name} arrives showing ${arrives(f)}`).join(', ')}. 3 or more is Fresh, 2 is Okay, 1 is Soft. A mango showing 5 or 4 is Green and cannot be sold yet.</p>
      <p>Every night each die drops by one. A die at 1 is gone the next morning. Your rack holds {R.rack} dice.</p>
      <h3 class="ht-h3">Buy</h3>
      <p>In buying order, each stall buys up to {R.buy} dice. What a die costs, Fresh / Okay / Soft:</p>
      <ul>{LANES.map((f) => <li>{cost(f)}</li>)}</ul>
      <p>Each lorry brings the load on its card, and one more die of each fruit it carries except mango. Fruit nobody buys stays at the market, a day older and cheaper. You start with ${R.startCash}; from Day 2 a stall with less than ${R.topUp} is topped up to ${R.topUp}.</p>
      <h3 class="ht-h3">Customers</h3>
      <p>One customer for each stall, before events. A card marked 3+ takes Fresh dice only, 2+ takes Fresh or Okay, 1+ takes any die. The price on a card is for <b>each</b> die. No customer wants a mango on Day 1 or 2.</p>
      <h3 class="ht-h3">Offer</h3>
      <p>Going round in buying order, the stall whose turn it is places <b>one die</b> on a customer's card, or passes. A pass is final for the day. A placed die cannot be moved or taken back. Everyone sees every die placed.</p>
      <h3 class="ht-h3">Price</h3>
      <p>In secret, set <b>one asking price</b> for each customer you offered to: the total for all your dice there. At least ${R.minAsk}, at most what the card pays for those dice. All prices are turned over together.</p>
      <h3 class="ht-h3">Rush</h3>
      <p>Each customer buys from <b>one stall</b>, the one with:</p>
      <ol>
        <li>the most dice offered;</li>
        <li>then the lowest asking price;</li>
        <li>then the highest total on its dice (the fresher dice);</li>
        <li>then the Haggler perk;</li>
        <li>then the earlier place in today's buying order.</li>
      </ol>
      <p>The winner is paid its asking price and its dice leave its rack. A whole card also gives the card and its stars; a part order pays cash only. Every other stall's dice stay on their racks.</p>
      <h3 class="ht-h3">Stars</h3>
      <p>Every card starts at {R.vp.base} star. Add {R.vp.big} for a big order (four fruits, or three of one kind), {R.vp.mangoes} for two or more mangoes, and {R.vp.fresh} for a Fresh-only card, up to {R.vp.max} stars. The stars are printed on the card. Guests an event brings: {guests}.</p>
      <h3 class="ht-h3">Evening and night</h3>
      <p>Play a favour card or build an upgrade if you can (upgrades are sold on Day 3 and Day 6). Then every die drops by one and Green mangoes ripen.</p>
    </>
  );
}
