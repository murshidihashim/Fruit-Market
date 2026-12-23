import { FRUIT, type EventCard, type FruitId } from '../engine/data';
import { diceRules, marketCost, type GameState } from '../engine/game';
import { LANES } from './boardModel';
import './marketPrices.css';

export function eventCategories(e: EventCard | null): string[] {
  if (!e) return [];
  const labels: string[] = [];
  if (e.noDelivery || e.noFruit || e.supplyMult || e.supplyAll || e.supplyEach || e.supplyFour || e.halveFruit || e.supplyLess) labels.push('Delivery');
  if (e.cost || e.costFruit || e.noDelivery) labels.push('Wholesale');
  if (e.price || e.priceAll || e.maxPrice) labels.push('Customer limits');
  if (e.walkIns || e.walkInTable) labels.push('Crowd');
  if (e.ageExtra || e.inspector) labels.push('Freshness');
  if (e.extra) labels.push('Guest');
  if (e.hawker) labels.push('After Rush');
  return labels;
}

export function shiftLabel(s: GameState, f: FruitId) {
  const n = (s.event?.cost ?? 0) + (s.event?.costFruit?.[f] ?? 0);
  return n ? (n > 0 ? '+' : '−') + '$' + Math.abs(n) : '';
}

/** Public prices. The stall's own first-purchase discount appears only on its crate. */
export function MarketPrices({ s }: { s: GameState }) {
  const rates = diceRules(s.config).cost;
  const labels = eventCategories(s.event);
  return <div class="r7-price-sheet" data-a="market-prices">
    <strong>Wholesale · Day {s.day}</strong>
    <small>{labels.length ? labels.join(' · ') : 'Standard prices'}</small>
    <table aria-label="Today’s wholesale prices before personal discounts">
      <thead><tr><th>Fruit</th><th>Fresh</th><th>Okay</th><th>Soft</th><th>Green</th></tr></thead>
      <tbody>{LANES.map(f => <tr key={f}>
        <th>{FRUIT[f].name} <small>{shiftLabel(s, f)}</small></th>
        {(['fresh','okay','notso','unripe'] as const).map((grade, i) => {
          if (i === 3 && f !== 'mango') return <td key={grade}>—</td>;
          const price = marketCost(s, f, [2,1,0,3][i]);
          const base = rates[f][grade];
          return <td key={grade}><b data-event-price={price === base ? undefined : price < base ? 'market-down' : 'market-up'}>${price}</b></td>;
        })}
      </tr>)}</tbody>
    </table>
    <small>Per fruit, before personal discounts. Customer limits are separate.</small>
  </div>;
}
