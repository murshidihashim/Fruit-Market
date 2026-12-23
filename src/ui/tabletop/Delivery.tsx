import { FRUIT, type FruitId } from '../../engine/data';
import { isMarketDay } from '../../engine/game';
import { lorryLoad, todaysLoad, todaysLorry } from '../boardModel';
import { eventCardText } from '../cards';
import { fruitIcon, fruits } from './assets';
import { MarketPrices } from '../MarketPrices';
import { Print } from './Print';
import { printCard } from './printIndex';
import type { TableProps } from './types';
import './delivery.css';

function Week({ s }: Pick<TableProps, 's'>) {
  const days = Array.from({ length: s.config.days }, (_, i) => i + 1);
  return <div class="pc-week-track">
    <strong>Market week</strong>
    <ol class="pc-week" aria-label={`Day ${s.day} of ${s.config.days}`}>
      {days.map(d => {
        const market = isMarketDay(s, d);
        return <li key={d} class={market ? 'pc-market-day' : ''} aria-current={d === s.day ? 'date' : undefined}
          aria-label={`Day ${d}${market ? ', Market Day' : ''}`}><b>{d}</b></li>;
      })}
    </ol>
    {days.some(d => isMarketDay(s, d)) && <small>Market day</small>}
  </div>;
}

function quantities(load: Record<FruitId, number>) {
  return fruits.map(f => `${load[f]} ${(load[f] === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase()}`).join(', ');
}

function Totals({ label, load }: { label: string; load: Record<FruitId, number> }) {
  return <div class="pc-load" role="img" aria-label={`${label}, ${quantities(load)}`}>
    <strong>{label}</strong>
    {fruits.map(f => <span key={f}><img src={fruitIcon(f)} alt="" />{load[f]}</span>)}
  </div>;
}

export function Delivery({ s }: TableProps) {
  const stalls = s.players.length;
  const card = todaysLorry(s);
  const load = todaysLoad(s);
  const printed = card && lorryLoad(card, null, stalls, s.config);
  const adjusted = !printed || fruits.some(f => load[f] !== printed[f]);
  const next = s.phase !== 'over' && s.day < s.config.days ? s.nextFarmer : null;
  const tomorrow = next && lorryLoad(next, null, stalls, s.config);
  const event = s.event;
  const detail = event ? eventCardText(event) : s.config.events ? 'Nothing changes today.' : 'Events are off for this game.';
  const fullLoad = `${stalls} stalls. Today’s delivery includes ${quantities(load)}.`;
  return <>
    <Week s={s} />
    <aside class="pc-delivery" aria-label="Today's event and lorry">
      <Print class="pc-news-print" src={printCard('event', event?.id ?? 'calm')} label={event?.title ?? 'Calm Day'} detail={s.config.r7 ? <>{detail}<MarketPrices s={s} /></> : detail} />
      <div class="pc-lorry" data-a="lorry">
        {card ? <>
          <Print class="pc-lorry-print" src={printCard('lorry', card.name)} label={card.name} detail={fullLoad} />
          {/* The five rows of the 441 × 616 trimmed face run from y=185 to y=468. */}
          <i aria-hidden="true" class="pc-lorry-row" style={{ top: `${(185 + (stalls - 2) * 56.6) / 6.16}%` }} />
        </> : <>
          {/* Several loads coincide. Never assign a named face without a unique match. */}
          <Print class="pc-lorry-print" src={printCard('back', 'lorry')} label={event?.noDelivery ? 'No lorry today' : 'Today’s delivery'}
            detail={event?.noDelivery ? detail : fullLoad} />
          {event?.noDelivery && <b class="pc-no-delivery">No lorry today</b>}
        </>}
      </div>
      {adjusted && !event?.noDelivery && <Totals label="Today" load={load} />}
      {next && tomorrow && <div class="pc-delivery-next">
        <Print class="pc-load-print" src={printCard('lorry', next.name)} label={`Tomorrow’s lorry · ${next.name}`}
          detail={`${stalls} stalls. Before tomorrow’s event, expect ${quantities(tomorrow)}.`} />
        <Totals label="Next" load={tomorrow} />
      </div>}
    </aside>
  </>;
}
