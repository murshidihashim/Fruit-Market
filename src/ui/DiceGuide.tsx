// How to play (PLAN-154): the Dice Market's page, in the owner's own words (his "Fruit Market — How to Play" sheet).
// One page that scrolls: the morning, the four steps (Buy, Offer, Price, Rush), the night, the fruits, the customers,
// Market Days and how to win. Every number that the game itself sets is read from the mode's settings (engine
// DICE_RULES) and the fruit data, so the page cannot drift from the game; the words are the owner's.
// The full rules, every detail, stay a tap away under it (howtoDice.tsx).
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { FRUIT, type FruitId } from '../engine/data';
import { DICE_RULES as R } from '../engine/game';
import { FruitSvg } from './fruitIcons';
import { DiceHowTo } from './howtoDice';
import { diceMarketDays } from './diceWords';
import './diceGuide.css';
import { printCard } from './tabletop/printIndex';

/** The fruits in the order the owner's sheet lists them. */
const FRUITS: FruitId[] = ['grape', 'watermelon', 'apple', 'mango'];
/** The number a fruit's die shows when the lorry brings it (a mango comes Green, so its green days count too). */
export const startsAt = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;
/** What a die costs on the day it arrives: Fresh, or Green for a fruit that comes Green. */
export const buysAt = (f: FruitId): number => (FRUIT[f].unripeSlots ? R.cost[f].unripe : R.cost[f].fresh);
/** The highest number a mango shows while it is Green ("5 or 4"), and the number it is sellable from (3). */
const mangoGreen = (): number[] => Array.from({ length: FRUIT.mango.unripeSlots }, (_, i) => startsAt('mango') - i);
const mangoRipe = (): number => FRUIT.mango.ripe.length;

/** The page's title and the line under it. */
export const GUIDE_TITLE = 'Fruit Market — How to Play';
export const GUIDE_TAG = 'Buy fruit, compete for customers and make money. Sell your fruits before they spoil!';

/** A part of the day: its heading (a step number when it has one), its points, and the line in small print under them. */
function Step({ n, title, points, note }: { n?: number; title: string; points: ComponentChildren[]; note?: ComponentChildren }) {
  return (
    <section class={`dg-step${n ? '' : ' dg-time'}`}>
      <h3 class="dg-h">{n ? <span class="dg-n">{n}</span> : null}{title}</h3>
      <ul>{points.map((p) => <li>{p}</li>)}</ul>
      {note && <p class="dg-note">{note}</p>}
    </section>
  );
}

/** The customers' table: which freshness each kind takes (the cards mark it 3+, 2+ and 1+). */
const KINDS: { name: string; mark: string; takes: [boolean, boolean, boolean] }[] = [
  { name: 'Premium', mark: '3+', takes: [true, false, false] },
  { name: 'Everyday', mark: '2+', takes: [true, true, false] },
  { name: 'Bargain', mark: '1+', takes: [true, true, true] },
];

function QuickDay() {
  const steps = [
    ['Buy', `Play a Favour before buying. Normally buy up to ${R.buy} fruit. Your rack holds ${R.rack}. Reveal walk-ins after everyone buys.`],
    ['Offer', `${R.offerOrder === 'reverse' ? 'Last' : 'First'} buyer goes first. Place fruit on customers who want it. Rivals can compete for the same sale.`],
    ['Price', 'Pick one secret price per fruit type. Reveal everyone’s prices together.'],
    ['Rush', `Customers buy the ${R.pooledOrder === 'price' ? 'cheapest' : 'freshest'} eligible fruit first. Rosa wins price ties, then freshness, then Offer order. Most sold wins a filled card, with ties in Offer order.`],
  ];
  return (
    <>
      <header class="po-win">
        <div><h2>Most cash after<br />7 days wins.</h2><p>Compete for customers and sell your fruit before it spoils.</p></div>
        <img alt="" src={printCard('back', 'favour')} />
      </header>
      <section class="po-day">
        <h3>Morning</h3>
        <p>Check the event and unload the lorry. The first buyer moves clockwise each day. {R.walkInsDown && 'Keep walk-ins face down until buying ends.'}</p>
        {steps.map(([step, line], i) => <div key={step}><h4><span class="dg-n">{i + 1}</span>{step}</h4><p>{line}</p></div>)}
      </section>
      <details class="po-details">
        <summary>Evening and Market Days</summary>
        <p>Keep one Favour. Resolve Shopkeeper abilities, then age the rack. Fruit loses one point, or two in a Heatwave. Discard it at zero.</p>
        <p>On Days {diceMarketDays().map(m => m.day).join(' and ')}, bid for a standing order. The lowest bidder pays a deposit and must deliver two days later.</p>
      </details>
    </>
  );
}

export function DiceGuide({ portrait = false }: { portrait?: boolean; children?: ComponentChildren }) {
  const [more, setMore] = useState(false);
  const md = diceMarketDays();
  return (
    <div class="dg">
      {portrait ? <QuickDay /> : <>
      <header class="dg-top">
        <h2>{GUIDE_TITLE}</h2>
        <p class="dg-meta">2–6 players · 7 days · Most cash wins</p>
        <p class="dg-tag">{GUIDE_TAG}</p>
      </header>

      <Step title="Morning" points={[
        'Reveal today\'s event and unload the lorry.',
        'Check today\'s customers and their needs.',
        'Rotate the first buyer clockwise each day. Use your Favour before buying.',
      ]} note={R.walkInsDown ? 'Walk-ins remain face down until buying ends.' : undefined} />

      <Step n={1} title="Buy" points={[
        `Buy up to ${R.buy} fruits from the wholesale market.`,
        `Store up to ${R.rack} fruits on your private rack.`,
        'Once everyone finishes buying, reveal the walk-ins.',
      ]} note="Green event tags mean a lower cost or a higher customer limit. Red tags mean the reverse." />

      <Step n={2} title="Offer" points={[
        'Drag fruit to a card, or tap a fruit and then a highlighted card.',
        'Match the order and freshness. Auto offer fills open requests without moving your offers.',
        'Move fruit between cards or back to the rack until you finish. Rivals can offer to the same customer.',
      ]} note={`Take turns in ${R.offerOrder === 'reverse' ? 'reverse buying order' : 'buying order'}. Each fruit can only serve one customer.`} />

      <Step n={3} title="Price" points={[
        'Secretly set one selling price per fruit type.',
        'The same price applies to all your customers.',
        'Reveal everyone\'s prices together.',
      ]} note={`Charge at least $${R.minAsk}. Customers will not pay above their stated maximum.`} />

      <Step n={4} title="Rush" points={[
        R.pooledOrder === 'price' ? 'Customers buy the cheapest eligible fruits first.' : 'Customers buy the freshest eligible fruits first.',
        R.pooledOrder === 'price' ? 'On a tie Rosa sells first, then freshest fruit, then Offer order.' : 'If freshness ties, the cheapest fruit sells first.',
        'Collect payment for every fruit sold.',
        'If the entire order is fulfilled, the stall that sold the most fruits wins the customer card.',
      ]} note="Offer order breaks ties. Win a filled card to draw a Favour through Day 6. Partial orders pay cash only. Return unsold fruits to your rack." />

      <Step title="Night" points={[
        'Reduce every remaining fruit\'s number by 1.',
        'Remove spoiled fruits.',
        'Preview tomorrow\'s regular customer and lorry.',
      ]} note="Prepare for tomorrow and repeat!" />
      </>}

      <section class="dg-step dg-info">
        <h3 class="dg-h">Know your fruits</h3>
        <div class="dg-fruits">
          {FRUITS.map((f) => (
            <div class="dg-fruit">
              <FruitSvg id={f} size={30} alt="" />
              <b>{FRUIT[f].name}</b>
              <span class="dg-price">${buysAt(f)}</span>
              <small>Starts at {startsAt(f)}</small>
            </div>
          ))}
        </div>
        <div class="dg-fresh" aria-label="Freshness by number">
          <span class="dg-chip fresh">3+ Fresh</span>
          <span class="dg-chip okay">2 Okay</span>
          <span class="dg-chip soft">1 Soft</span>
          <span class="dg-chip gone">0 Spoiled</span>
        </div>
        <p class="dg-note dg-mango"><FruitSvg id="mango" size={18} alt="" /> Mangoes showing {mangoGreen().join(' or ')} are green. They become sellable at {mangoRipe()}.</p>
      </section>

      <section class="dg-step dg-info">
        <h3 class="dg-h">Know your customers</h3>
        <table class="dg-table">
          <thead><tr><th scope="col">Customer</th><th scope="col">Fresh</th><th scope="col">Okay</th><th scope="col">Soft</th></tr></thead>
          <tbody>
            {KINDS.map((k) => (
              <tr>
                <th scope="row">{k.name} <small>{k.mark}</small></th>
                {k.takes.map((y) => <td class={y ? 'yes' : 'no'} aria-label={y ? 'yes' : 'no'}>{y ? '✓' : '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {R.marketDays && (
        <section class="dg-step dg-info">
          <h3 class="dg-h">Market Days — Days {md.map((m) => m.day).join(' & ')}</h3>
          <p><b>Standing orders:</b> Secretly bid a selling price. Lowest bid wins, then Offer order. Deliver in full to reclaim your deposit. Day 5 deliveries also earn a Favour.</p>
          <p><b>Favours</b> · Hold one. Play it before buying and discard it. No new draws on Day 7.</p>
        </section>
      )}

      {/* PLAN-185 (UX review 23): who gets a sale and who keeps the card, kept apart, with one worked example */}
      <section class="dg-step dg-info dg-ref" data-a="guide-ref">
        <h3 class="dg-h">Who gets the sale?</h3>
        <ul>
          <li>For each fruit, the customer takes the cheapest dice first, never above the price on its card.</li>
          <li>Level on price: Rosa's dice first (Haggler), then the higher number, then the earlier stall in Offer order.</li>
        </ul>
        <p class="dg-note">Pastry Joyce wants 2 grapes at up to $6. You offer one grape at $5, Kiki one at $6: both sell, yours first. With only one place, yours sells for $5.</p>
        <h3 class="dg-h">Who keeps the card?</h3>
        <ul>
          <li>When the dice sold fill the whole card, the stall that sold it the most dice keeps it and draws a Favour through Day 6.</li>
          <li>If quantities tie, the earlier stall in Offer order keeps the card.</li>
        </ul>
        <p class="dg-note">Every stall is paid its own price for each die it sold, whoever keeps the card.</p>
      </section>
      <section class="dg-step dg-info dg-win">
        <h3 class="dg-h">How to win</h3>
        <ul class="dg-points">
          <li>Sell fruit for cash</li>
          <li>Play one Favour before you buy. Unused cards have no cash value.</li>
        </ul>
        <p class="dg-big">Most cash after Day 7 wins!</p>
        <p class="dg-note">If tied, the win is shared.</p>
      </section>

      <button type="button" class="btn wide dg-more" data-a="guide-more" aria-expanded={more} onClick={() => setMore((m) => !m)}>
        {more ? 'Hide the full rules' : 'Every detail: the full rules'}
      </button>
      {more && <section class="dg-full" data-a="guide-full"><DiceHowTo /></section>}
    </div>
  );
}
