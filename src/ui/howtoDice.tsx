// How to play, the Dice Market's full rules: every detail, under the owner's one-page sheet (DiceGuide.tsx, PLAN-154),
// behind its "Every detail" button. Words only, after RULES.md's "Dice Market" section;
// every number comes from the mode's own settings (engine DICE_RULES) and the fruit data, so the page cannot drift.
import { FRUIT, FAVOURS, R7_FAVOURS, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { LANES } from './boardModel';
import { diceCrowdWords, diceMarketDays, diceOrderBidWords, diceOrderDeliverWords, diceOrderMangoWords, diceStartWords, diceWinWords } from './diceWords';

/** The number a fruit's die shows when the lorry brings it (its ripe days, and for a fruit that comes Green its green days). */
const arrives = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;
const cost = (f: FruitId): string => `${FRUIT[f].name} $${R.cost[f].fresh} / $${R.cost[f].okay} / $${R.cost[f].notso}${FRUIT[f].unripeSlots ? ` (Green $${R.cost[f].unripe})` : ''}`;
/** PLAN-148, nothing stays at the market overnight: a die is bought on the day it arrives, so Fresh (or Green), or Okay
 *  from the one lorry that brings its ripe fruit Okay. */

/** "Day 3 and Day 6". */
const dayList = (days: number[]): string => days.map((d) => `Day ${d}`).join(' and ');

export function DiceHowTo() {
  const md = diceMarketDays();
  return (
    <>
      <p>A <b>Dice Market</b> is a 7-day game against computers, in Pass &amp; Play or in a private room. Every piece of fruit is a <b>die</b> on your rack.</p>
      <h3 class="ht-h3">Goal</h3>
      <p><b>The most cash wins.</b> {diceWinWords()} Unsold fruit has no cash value.</p>
      <h3 class="ht-h3">Set-up</h3>
      <p>Start at a random stall. When Saleh plays, start two seats counterclockwise from him so he buys first on Day 3. Each morning the first buyer moves one seat clockwise. Buy clockwise, then offer in reverse.</p>
      <h3 class="ht-h3">The dice</h3>
      <p>A die's number is the days it has left. {LANES.map((f) => `${FRUIT[f].name} arrives showing ${arrives(f)}`).join(', ')}. 3 or more is Fresh, 2 is Okay, 1 is Soft. A mango showing 5 or 4 is Green and cannot be sold yet.</p>
      <p>Every night each die drops by one. A die at 1 is gone the next morning. Your rack holds {R.rack} dice.</p>
      <h3 class="ht-h3">Hidden racks</h3>
      <p>Only you see your rack. The other stalls see <b>how many</b> dice you hold, not which fruit or how fresh. Everyone sees the market, each purchase as it is made, cash, perks,{R.hiddenFavours ? ' how many favour cards each stall holds (not which),' : ''} and every die once it is placed on a customer. In Pass &amp; Play, tap the cover to see your own rack.</p>
      <h3 class="ht-h3">Buy</h3>
      <p>Play your Favour before buying. Buy up to {R.buy} fruit and hold up to {R.rack}. Standard wholesale prices below are for Fresh, Okay and Soft fruit. The daily Event changes only the prices marked. Minimum $1.</p>
      <ul>{LANES.map((f) => <li>{cost(f)}</li>)}</ul>
      <p>{diceStartWords()} Each Lorry unloads the row for your stall count. A Lorry Breakdown leaves yesterday’s remaining supply one step older. From Day 2, pay any inspection fine first. If cash plus stakes falls below ${R.topUp}, the bank pays the difference.</p>
      <h3 class="ht-h3">Customers</h3>
      <p>{diceCrowdWords()} A card marked 3+ takes Fresh dice only, 2+ takes Fresh or Okay, 1+ takes any die. The price on a card is for <b>each</b> die. No customer wants a mango on Day 1 or 2.</p>
      {R.walkInsDown && <p>Walk-ins are <b>face down</b> while the stalls buy: a card's back shows only which fruits it wants, not how many or the price. They are turned face up when buying ends.</p>}
      <h3 class="ht-h3">Offer</h3>
      {R.offerTurns === 'once'
        ? <p>Each stall takes <b>one turn</b>, {R.offerOrder === 'reverse' ? <>the <b>last</b> buyer first and the first buyer last</> : 'in buying order'}. In your turn, place every die you want to offer, on as many customers as you like, then tap <b>Done</b>. Until then <b>Take back</b> lifts your last die off again. From the moment a die is placed, everyone sees it.</p>
        : <p>Going round in buying order, the stall whose turn it is places <b>one die</b> on a customer's card, or passes. A pass is final for the day. A placed die cannot be moved or taken back. From the moment it is placed, everyone sees it.</p>}
      <h3 class="ht-h3">Price</h3>
      <p>In secret, set <b>one price for each fruit</b> you offered: whole dollars, at least ${R.minAsk}. The same price goes for every customer. All prices are turned over together.</p>
      <p><b>Too pricey.</b> A card never pays more than its own price for a die. Price a fruit above what a customer's card pays, and your dice of that fruit are not for sale to that customer: they do not count, are not sold, and come back to your rack. If none of your dice count, you have made no offer there.</p>
      <h3 class="ht-h3">Rush</h3>
      {R.selling === 'pooled'
        ? (
          <>
            <p>A customer buys from <b>every stall</b> that offered. For each fruit on the card it takes the dice it wants:</p>
            <ol>
              {R.pooledOrder !== 'price'
                ? <><li>the freshest first (the highest number);</li><li>then the lowest price (too-pricey dice are never bought);</li><li>then the Haggler perk;</li></>
                : R.hagglerFirst
                ? <><li>the lowest price first (too-pricey dice are never bought);</li><li>then the Haggler perk;</li><li>then the freshest (the highest number);</li></>
                : <><li>the lowest price first (too-pricey dice are never bought);</li><li>then the freshest (the highest number);</li><li>then the Haggler perk;</li></>}
              <li>then the earliest stall in Offer order.</li>
            </ol>
            <p>Each die bought pays its own stall that stall's price and leaves its rack. Dice not bought go back, hidden again.</p>
            <p><b>The card.</b> Most fruit sold wins a completed Customer or Guest. If tied, the earlier stall in Offer order wins. On Days 1–6 the winner draws a Favour. Partial orders still pay sellers.</p>
            {R.pooledOrder === 'price'
              ? <p><b>Example.</b> A customer wants 3 watermelons. Rosa offers two 3s at $6, Raj a 3 at $5, Kiki two 2s at $4. The customer takes Kiki's two 2s (the lowest price), then Raj's 3. Kiki gets $8 and the card; Raj gets $5; Rosa's dice go back.</p>
              : <p><b>Example.</b> A customer wants 3 grapes. Rosa offers a 4 and a 3 at $4, Raj a 4 at $5, Kiki three 2s. The customer takes Rosa's 4, Raj's 4, then Rosa's 3. Rosa gets $8 and the card; Raj gets $5.</p>}
          </>
        )
        : (
          <>
            <p>Each customer buys from <b>one stall</b>, the one with:</p>
            <ol>
              <li>the most dice offered (too-pricey dice do not count);</li>
              <li>then the lowest total;</li>
              <li>then the highest total on its dice (the fresher dice);</li>
              <li>then the Haggler perk;</li>
              <li>then the earlier place in today's buying order.</li>
            </ol>
            <p>The winner is paid its total and those dice leave its rack. A whole card also gives the card and a favour card; a part order pays cash only. Every other die goes back to its stall's rack, hidden again.</p>
          </>
        )}
      <p>Kiki collects ${R.tipJar} for each Customer or Guest she keeps. No tip for Standing Orders.</p>
      <h3 class="ht-h3">Events</h3>
      <p>From Day 2 each morning turns over one event card for the day. It may change what the lorry brings, what dice cost, what customers pay, or bring a guest to the row. The card says exactly what it does; the event's name at the top of the screen opens it again.</p>
      <h3 class="ht-h3">Market Days and standing orders</h3>
      <p>With Market Days on, {dayList(md.map((m) => m.day))} are Market Days. After the morning's news a <b>standing order</b> is turned over: one fruit, several dice, due on {dayList(md.map((m) => m.due))}.</p>
      <p><b>The bid.</b> {diceOrderBidWords()}</p>
      <p><b>The delivery.</b> {diceOrderDeliverWords()}</p>
      <p>{diceOrderMangoWords()}</p>
      <h3 class="ht-h3">Evening and night</h3>
      <p>Resolve any card choices and Shopkeeper abilities. Turn unprotected fruit down one point, or two during Heatwave. Remove any fruit that drops below 1. Skip the evening on Day 7.</p>
      <h3 class="ht-h3">Favour cards</h3>
      <p>Keep one secret Favour. Win a completed card or deliver a full Standing Order through Day 6 to draw. If you have a card, choose one to keep. Ah Chen starts with one and draws two each time he earns a Favour. He keeps one in total and returns the others under the deck.</p>
      <p>Play before your first purchase, then discard. Shuffle discards when the deck runs out. Use a saved Favour on Day 7, when there are no further draws.</p>
      <ul>{R7_FAVOURS.map(id => <li key={id}><b>{FAVOURS[id].title}</b> · {FAVOURS[id].text}</li>)}</ul>
    </>
  );
}
