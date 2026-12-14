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

/** The fruits in the order the owner's sheet lists them. */
const FRUITS: FruitId[] = ['blueberry', 'watermelon', 'apple', 'mango'];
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

/** One small star, as the cards draw it (the interface has no emoji). */
function StarMark() {
  return (
    <svg class="dg-star" width="14" height="14" viewBox="0 0 20 20" role="img" aria-label="star">
      <path d="M10 1.8 12.5 7.1 18.3 7.8 14 11.8 15.2 17.6 10 14.7 4.8 17.6 6 11.8 1.7 7.8 7.5 7.1Z" />
    </svg>
  );
}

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

export function DiceGuide() {
  const [more, setMore] = useState(false);
  const md = diceMarketDays();
  return (
    <div class="dg">
      <header class="dg-top">
        <h2>{GUIDE_TITLE}</h2>
        <p class="dg-meta">2–6 players · 7 days · Most stars wins</p>
        <p class="dg-tag">{GUIDE_TAG}</p>
      </header>

      <Step title="Morning" points={[
        'Reveal today\'s event and unload the lorry.',
        'Check today\'s customers and their needs.',
        'From Day 2, the poorest stall buys first, followed clockwise.',
      ]} note={R.walkInsDown ? 'Walk-ins remain face down until buying ends.' : undefined} />

      <Step n={1} title="Buy" points={[
        `Buy up to ${R.buy} fruits from the wholesale market.`,
        `Store up to ${R.rack} fruits on your private rack.`,
        'Once everyone finishes buying, reveal the walk-ins.',
      ]} note="Buy for today or stock up for future customers." />

      <Step n={2} title="Offer" points={[
        'Place your fruits on the customers you want to serve.',
        'Match their requested fruits, quantities and freshness.',
        'You may compete with other stalls for the same customer.',
      ]} note={`Take turns in ${R.offerOrder === 'reverse' ? 'reverse buying order' : 'buying order'}. Each fruit can only serve one customer.`} />

      <Step n={3} title="Price" points={[
        'Secretly set one selling price per fruit type.',
        'The same price applies to all your customers.',
        'Reveal everyone\'s prices together.',
      ]} note={`Charge at least $${R.minAsk}. Customers will not pay above their stated maximum.`} />

      <Step n={4} title="Rush" points={[
        R.pooledOrder === 'price' ? 'Customers buy the cheapest eligible fruits first.' : 'Customers buy the freshest eligible fruits first.',
        R.pooledOrder === 'price' ? 'If prices tie, the freshest fruit sells first.' : 'If freshness ties, the cheapest fruit sells first.',
        'Collect payment for every fruit sold.',
        'If the entire order is fulfilled, the stall that sold the most fruits wins the customer card.',
      ]} note="Incomplete orders pay cash but award no stars. Return unsold fruits to your rack." />

      <Step title="Night" points={[
        'Reduce every remaining fruit\'s number by 1.',
        'Remove spoiled fruits.',
        'Preview tomorrow\'s regular customer and lorry.',
      ]} note="Prepare for tomorrow and repeat!" />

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
          <p><b>Standing orders:</b> Secretly bid a selling price. The lowest bidder wins and pays a deposit. Complete the order by its deadline to earn cash, stars and your deposit back.</p>
          <p><b>Upgrades:</b> Purchase one stall upgrade in the evening to improve your business.</p>
        </section>
      )}

      <section class="dg-step dg-info dg-win">
        <h3 class="dg-h">How to win</h3>
        <ul class="dg-points">
          <li>Customer card stars <StarMark /></li>
          <li>Standing-order stars <StarMark /></li>
          <li>Every ${R.cashPerStar} remaining = 1 <StarMark /></li>
        </ul>
        <p class="dg-big">Most stars after Day 7 wins!</p>
        <p class="dg-note">If tied, most leftover cash wins.</p>
      </section>

      <button type="button" class="btn wide dg-more" data-a="guide-more" aria-expanded={more} onClick={() => setMore((m) => !m)}>
        {more ? 'Hide the full rules' : 'Every detail: the full rules'}
      </button>
      {more && <section class="dg-full" data-a="guide-full"><DiceHowTo /></section>}
    </div>
  );
}
