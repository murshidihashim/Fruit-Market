// How to play, the Dice Market's full rules: every detail, under the owner's one-page sheet (DiceGuide.tsx, PLAN-154),
// behind its "Every detail" button. Words only, after RULES.md's "Dice Market" section;
// every number comes from the mode's own settings (engine DICE_RULES) and the fruit data, so the page cannot drift.
import type { ComponentChildren } from 'preact';
import { FRUIT, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { LANES } from './boardModel';
import { diceCrowdWords, diceExtrasWords, diceFavourWords, diceMarketDays, diceOrderBidWords, diceOrderDeliverWords, diceOrderMangoWords, diceOrderStarWords, diceStartWords, diceWinWords } from './diceWords';

/** The number a fruit's die shows when the lorry brings it (its ripe days, and for a fruit that comes Green its green days). */
const arrives = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;
const cost = (f: FruitId): string => `${FRUIT[f].name} $${R.cost[f].fresh} / $${R.cost[f].okay} / $${R.cost[f].notso}${FRUIT[f].unripeSlots ? ` (Green $${R.cost[f].unripe})` : ''}`;
/** PLAN-148, nothing stays at the market overnight: a die is bought on the day it arrives, so Fresh (or Green), or Okay
 *  from the one lorry that brings its ripe fruit Okay. */
const costToday = (f: FruitId): string => (FRUIT[f].unripeSlots ? `${FRUIT[f].name} $${R.cost[f].unripe} (arrives Green)` : `${FRUIT[f].name} $${R.cost[f].fresh} (Okay $${R.cost[f].okay})`);
/** The stars of the guests an event brings, from the mode's settings. */
const guests = Object.entries(R.cardVp).map(([name, vp]) => `${name} ${vp}`).join(', ');

/** "Day 3 and Day 6". */
const dayList = (days: number[]): string => days.map((d) => `Day ${d}`).join(' and ');

/** PLAN-161: one part of the full rules, opened and closed by its heading (the heading stays an h3 for screen readers). */
function Sec({ t, open, children }: { t: string; open?: boolean; children: ComponentChildren }) {
  return <details class="ht-sec" open={open}><summary><h3 class="ht-h3">{t}</h3></summary>{children}</details>;
}

export function DiceHowTo() {
  const md = diceMarketDays();
  return (
    <>
      <p>A <b>Dice Market</b> is a 7-day game against the computers or in Pass &amp; Play. Every piece of fruit is a <b>die</b> on your rack.</p>
      <Sec t="Goal" open>
        <p><b>The most stars wins.</b> Every customer card prints 1, 2 or 3 stars. Fill a <b>whole</b> card and you keep it, with its stars. A standing order delivered in full gives {diceOrderStarWords()}. {diceWinWords()} Dice left at the end are worth nothing.</p>
      </Sec>
      <Sec t="Set-up">
        <p>Every game is the full game: <b>perks and favour cards</b>, <b>upgrades</b>, and <b>Market Days and standing orders</b> (the set-up has no switches for them). Stalls that buy later on Day 1 start with a little more cash (see Buy).</p>
      </Sec>
      <Sec t="The dice">
        <p>A die's number is the days it has left. {LANES.map((f) => `${FRUIT[f].name} arrives showing ${arrives(f)}`).join(', ')}. 3 or more is Fresh, 2 is Okay, 1 is Soft. A mango showing 5 or 4 is Green and cannot be sold yet.</p>
        <p>Every night each die drops by one. A die at 1 is gone the next morning. Your rack holds {R.rack} dice.</p>
      </Sec>
      <Sec t="Hidden racks">
        <p>Only you see your rack. The other stalls see <b>how many</b> dice you hold, not which fruit or how fresh. Everyone sees the market, each purchase as it is made, cash, stars, perks and upgrades,{R.hiddenFavours ? ' how many favour cards each stall holds (not which),' : ''} and every die once it is placed on a customer. In Pass &amp; Play, tap the cover to see your own rack.</p>
      </Sec>
      <Sec t="Buy">
        <p>In buying order, each stall buys up to {R.buy} dice. {R.marketCarry ? 'What a die costs, Fresh / Okay / Soft:' : 'What a die costs (only the Seconds Lorry brings Okay dice):'}</p>
        <ul>{LANES.map((f) => <li>{R.marketCarry ? cost(f) : costToday(f)}</li>)}</ul>
        <p>Each lorry brings the load on its card, and one more die of each fruit it carries except mango. {R.marketCarry ? 'Fruit nobody buys stays at the market, a day older and cheaper.' : 'Fruit nobody buys is taken away at night: each morning the market holds only that day\'s lorry load.'} {diceStartWords()} From Day 2 a stall with less than ${R.topUp} is topped up to ${R.topUp}.</p>
      </Sec>
      <Sec t="Customers">
        <p>{diceCrowdWords()} A card marked 3+ takes Fresh dice only, 2+ takes Fresh or Okay, 1+ takes any die. The price on a card is for <b>each</b> die. No customer wants a mango on Day 1 or 2.</p>
        {R.walkInsDown && <p>Walk-ins are <b>face down</b> while the stalls buy: a card's back shows only which fruits it wants, not how many, the price or the stars. They are turned face up when buying ends.</p>}
      </Sec>
      <Sec t="Offer">
        {R.offerTurns === 'once'
          ? <p>Each stall takes <b>one turn</b>, {R.offerOrder === 'reverse' ? <>the <b>last</b> buyer first and the first buyer last</> : 'in buying order'}. In your turn, place every die you want to offer, on as many customers as you like, then tap <b>Done</b>. Until then <b>Take back</b> lifts your last die off again. From the moment a die is placed, everyone sees it.</p>
          : <p>Going round in buying order, the stall whose turn it is places <b>one die</b> on a customer's card, or passes. A pass is final for the day. A placed die cannot be moved or taken back. From the moment it is placed, everyone sees it.</p>}
      </Sec>
      <Sec t="Price">
        <p>In secret, set <b>one price for each fruit</b> you offered: whole dollars, at least ${R.minAsk}. The same price goes for every customer. All prices are turned over together.</p>
        <p><b>Too dear.</b> A card never pays more than its own price for a die. Price a fruit above what a customer's card pays, and your dice of that fruit are not for sale to that customer: they do not count, are not sold, and come back to your rack. If none of your dice count, you have made no offer there.</p>
      </Sec>
      <Sec t="Rush">
        {R.selling === 'pooled'
          ? (
            <>
              <p>A customer buys from <b>every stall</b> that offered. For each fruit on the card it takes the dice it wants:</p>
              <ol>
                {R.pooledOrder === 'price'
                  ? <><li>the lowest price first (too-dear dice are never bought);</li><li>then the freshest (the highest number);</li></>
                  : <><li>the freshest first (the highest number);</li><li>then the lowest price (too-dear dice are never bought);</li></>}
                <li>then the Haggler perk;</li>
                <li>then the earlier place in today's buying order.</li>
              </ol>
              <p>Each die bought pays its own stall that stall's price and leaves its rack. Dice not bought go back, hidden again.</p>
              <p><b>The card.</b> When the dice bought fill the whole card, the stall that sold the <b>most dice</b> to that customer keeps the card and its stars. Level: the fresher dice sold, then the lower total paid, then the later buyer. A part order pays for each die and gives no stars.</p>
              {R.pooledOrder === 'price'
                ? <p><b>Example.</b> A customer wants 3 watermelons. Rosa offers a 4 and a 3 at $6, Raj a 4 at $5, Kiki two 2s at $4. The customer takes Kiki's two 2s (the lowest price), then Raj's 4. Kiki gets $8 and the card; Raj gets $5; Rosa's dice go back.</p>
                : <p><b>Example.</b> A customer wants 3 watermelons. Rosa offers a 4 and a 3 at $4, Raj a 4 at $5, Kiki three 2s. The customer takes Rosa's 4, Raj's 4, then Rosa's 3. Rosa gets $8 and the card; Raj gets $5.</p>}
            </>
          )
          : (
            <>
              <p>Each customer buys from <b>one stall</b>, the one with:</p>
              <ol>
                <li>the most dice offered (too-dear dice do not count);</li>
                <li>then the lowest total;</li>
                <li>then the highest total on its dice (the fresher dice);</li>
                <li>then the Haggler perk;</li>
                <li>then the earlier place in today's buying order.</li>
              </ol>
              <p>The winner is paid its total and those dice leave its rack. A whole card also gives the card and its stars; a part order pays cash only. Every other die goes back to its stall's rack, hidden again.</p>
            </>
          )}
        <p>{diceExtrasWords()}</p>
      </Sec>
      <Sec t="Events">
        <p>From Day 2 each morning turns over one event card for the day. It may change what the lorry brings, what dice cost, what customers pay, or bring a guest to the row. The card says exactly what it does; the event's name at the top of the screen opens it again.</p>
      </Sec>
      <Sec t="Market Days and standing orders">
        <p>{dayList(md.map((m) => m.day))} are Market Days. After the morning's news a <b>standing order</b> is turned over: one fruit, several dice, due on {dayList(md.map((m) => m.due))}.</p>
        <p><b>The bid.</b> {diceOrderBidWords()}</p>
        <p><b>The delivery.</b> {diceOrderDeliverWords()}</p>
        <p>{diceOrderMangoWords()}</p>
      </Sec>
      <Sec t="Stars">
        <p>Every card starts at {R.vp.base} star. Add {R.vp.big} for a big order (four fruits, or three of one kind), {R.vp.mangoes} for two or more mangoes, and {R.vp.fresh} for a Fresh-only card, up to {R.vp.max} stars. The stars are printed on the card. Guests an event brings: {guests}.</p>
      </Sec>
      <Sec t="Evening and night">
        <p>Play a favour card or build an upgrade if you can (upgrades are sold on the evenings of {dayList(md.map((m) => m.day))}). Then every die drops by one and Green mangoes ripen.</p>
      </Sec>
      <Sec t="Favour cards">
        <p>{diceFavourWords()}</p>
      </Sec>
    </>
  );
}
