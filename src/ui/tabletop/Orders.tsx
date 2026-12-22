import { useState } from 'preact/hooks';
import { acceptsStage, FRUIT, ORDER_CARDS, stageAt } from '../../engine/data';
import {
  canBidOrder, diceFavourGain, diceOrderCard, freeDice, isMarketDay, marketDaysOn, orderDueToday,
  orderStake, rackHidden, starsOn, vpOf, type GameState, type Standing,
} from '../../engine/game';
import { fx } from '../fx';
import { seatColor } from './assets';
import { Book, CardContest, useContest } from './contest';
import { Print } from './Print';
import { printCard } from './printIndex';
import type { TableProps } from './types';
import './orders.css';

const name = (o: Standing) => ORDER_CARDS[o.card].name;
const demand = (o: Standing) => `${o.qty} ${FRUIT[o.fruit].plural.toLowerCase()}`;
const who = ({ c, s, viewer }: TableProps, p: number) => !c.shared && p === viewer ? 'You' : s.players[p].name;
const fullBonus = (s: GameState, o: Standing) => {
  if (starsOn(s.config)) return o.vp ? ` + ${o.vp} stars` : '';
  const n = diceFavourGain(s.config, true);
  return n ? ` + ${n} Favour${n === 1 ? '' : 's'}` : '';
};

/** Cash has already moved when the bids flip. Compare pre-stake totals. */
function tieBreak(s: GameState, o: Standing) {
  if (o.holder === null || o.price === null) return '';
  const tied = s.order.filter(p => p !== o.holder && o.bids[p] === o.price);
  if (!tied.length) return '';
  const stars = starsOn(s.config);
  const winner = stars ? vpOf(s, o.holder) : s.players[o.holder].cash + (o.staked ?? o.stake);
  if (tied.some(p => (stars ? vpOf(s, p) : s.players[p].cash) === winner)) return 'Buying order broke the tie.';
  return stars ? 'Fewer stars broke the tie.' : 'Less cash broke the tie.';
}

// The local engine already has every bid during 'in'. Only public statuses may
// reach the screen until the controller actually turns over the prices.
function Bidders({ table, order, open }: { table: TableProps; order: Standing; open: boolean }) {
  return <div class="pc-bidders" aria-label={open ? 'Revealed bids' : 'Bid status'}>
    {table.s.order.map((p) => {
      const bid = order.bids[p];
      const status = bid === null ? 'Deciding' : bid === 'pass' ? 'Pass' : open && typeof bid === 'number' ? `$${bid}` : 'Bid in';
      return <span key={p} data-a={`ob-p${p}`} class={open && order.holder === p ? 'pc-bid-won' : ''}>
        <i style={{ background: seatColor(p) }} aria-hidden="true" />
        <b>{who(table, p)}</b>{status}
      </span>;
    })}
  </div>;
}

function OrderSlip({ table, order: o, auction }: { table: TableProps; order: Standing; auction: boolean }) {
  const { s, c, viewer } = table;
  const g = useContest();
  const stage = auction ? c.orderShow?.stage : undefined;
  const open = stage === 'up' || stage === 'paid';
  const hidden = auction && !open;
  const price = hidden ? null : o.price;
  const holder = hidden ? null : o.holder;
  const stake = holder === null ? o.stake : o.staked ?? o.stake;
  const due = o === orderDueToday(s);
  const card = due && (s.phase === 'stall' || s.phase === 'bid' || s.phase === 'reveal') ? diceOrderCard(s) : null;
  const count = s.results?.rush?.length ?? 0;
  const result = card && s.phase === 'reveal' && (g.settled || (g.at !== null && g.at > count)) ? s.results?.order : null;
  const ownRack = due && holder === viewer && !table.t.together && !c.handoffDue && !g.covered && !(c.shared && rackHidden(s.config));
  const ready = ownRack && ['morning', 'order', 'buy', 'stall'].includes(s.phase)
    ? freeDice(s, viewer)[o.fruit].reduce((n, qty, i) => n + (acceptsStage('everyday', stageAt(o.fruit, i)) ? qty : 0), 0)
    : null;
  const when = due ? 'Due today' : `Due Day ${o.due}`;
  const lead = holder !== null ? who(table, holder) : open ? 'No bids' : 'New order';
  const rate = price === null ? `Up to $${o.ceiling} each` : `$${price} each`;
  const bonus = fullBonus(s, o);
  const detail = `${when}. ${demand(o)}, Fresh or Okay. ${rate}. Deliver all ${o.qty} to get the $${stake} stake back${bonus}. A partial delivery earns the price per piece but loses the stake.`;
  return <section data-offer-target={card?.id} class={`pc-order-slip${due ? ' pc-due' : ''} ${card ? g.highlight(card) : ''}`} aria-label={`${name(o)}, ${when}`}>
    <div class="pc-order-header">
      <b>{result ? result.short ? 'Short delivery' : 'Delivered' : when}</b>
      <span title={lead}>{lead}</span>
    </div>
    <div class="pc-order-main">
      <Print src={printCard('order', name(o))} label={name(o)} class="pc-order-face" detail={detail} />
      <div class="pc-order-lines">
        <b>{name(o)}</b>
        <strong>{demand(o)}</strong>
        <span>Fresh or Okay · {o.fruit === 'mango' ? '2–3' : '2+'}</span>
        <span>{rate}</span>
        <span data-a={auction ? 'order-stake' : undefined}>
          {result ? `${result.qty - result.short} of ${result.qty} delivered` :
            holder === null || stage === 'up' ? `$${stake} stake` : `$${stake} held`}
        </span>
        {ready !== null && <strong>{ready} eligible on rack</strong>}
      </div>
    </div>
    {card ? <CardContest {...table} card={card} index={count} />
      : auction ? <Bidders table={table} order={o} open={open} />
      : <div class="pc-order-outcomes">
        <b>{price === null ? 'Lowest bid wins' : `All ${o.qty} pay $${price * o.qty}`}{bonus}</b>
        <span>{price === null ? 'The winner pays the stake.' : `Full delivery returns the $${stake} stake.`}</span>
        <span>{price === null ? 'Deliver in full to get it back.' : `${o.qty - 1} pay $${price * (o.qty - 1)} and lose the stake.`}</span>
      </div>}
  </section>;
}

export function Orders(table: TableProps) {
  const { c, s, t } = table;
  // Day 5 can have a due card and a new auction, even for the very same holder.
  // An all-pass auction has already left s.standing during its reveal.
  const next = c.orderShow?.order ?? s.standing;
  const later = Array.from({ length: Math.max(0, s.config.days - s.day) }, (_, i) => s.day + i + 1).find((d) => isMarketDay(s, d));
  if (!s.delivering && !next && (!marketDaysOn(s) || !later)) return null;
  return <aside class="pc-orders" aria-label="Standing orders">
    {s.delivering && <OrderSlip table={table} order={s.delivering} auction={false} />}
    {next && <OrderSlip table={table} order={next} auction={t.orderUp} />}
    {!s.delivering && !next && <div class="pc-orders-deck">
      <Print src={printCard('back', 'order')} label="Standing orders" class="pc-order-back"
        detail="Bid in secret on Market Day. The lowest bid wins. Deliver all the fruit on the due day to get the stake back." />
      <b>Next auction · Day {later}</b>
      <span>The lowest bid wins the order.</span>
    </div>}
  </aside>;
}

export function Auction(table: TableProps) {
  const { s, c, t } = table;
  const order = c.orderShow?.order ?? s.standing;
  if (!t.orderUp || !order) return null;
  // Reconnects and bid revisions start from this seat's last accepted bid.
  const saved = table.online && s.phase === 'order' ? order.bids[table.viewer] : null;
  return <Bid key={`${s.config.seed}/${s.day}/${t.orderSeat}/${order.card}/${saved}`} table={table} order={order} />;
}

function Bid({ table, order: o }: { table: TableProps; order: Standing }) {
  const { s, c, t, viewer, online } = table;
  const p = t.orderSeat;
  const stage = c.orderShow?.stage;
  const open = stage === 'up' || stage === 'paid';
  const privateSeat = !stage && p === viewer && !c.handoffDue && s.phase === 'order';
  const mine = privateSeat && !c.shared ? o.bids[p] : null;
  const again = online && mine !== null;
  const deciding = privateSeat && (t.ordering || again);
  const [draft, setDraft] = useState(() => typeof mine === 'number' ? mine : Math.max(1, o.ceiling - 2));
  const bid = Math.max(1, Math.min(draft, o.ceiling));
  const stake = deciding ? orderStake(s, p) : open ? o.staked ?? o.stake : o.stake;
  const short = deciding && s.players[p].cash < stake;
  const adjust = deciding && !short && !c.busy;
  const value = open ? o.price : deciding && !short ? bid : null;
  const send = (price: number | null) => {
    if (!deciding || c.busy || canBidOrder(s, p, price)) return;
    fx.card();
    c.act({ kind: 'order', price });
  };
  const label = open ? o.holder === null ? 'No winning bid' : 'Winning bid'
    : stage ? 'Bids sealed' : again ? (typeof mine === 'number' ? `Bid sent · $${mine} each` : 'Pass sent')
    : deciding && !short ? `Secret bid · $1 to $${o.ceiling} each` : 'Market Day auction';
  return <div class="pc-contest pc-auction" data-a="order-panel" data-stage={stage ?? 'bid'}>
    <Book dialId="ob" prices={value === null ? {} : { [o.fruit]: value }} label={label}
      step={adjust ? (_, delta) => { fx.tap(); setDraft(Math.min(o.ceiling, Math.max(1, bid + delta))); } : undefined}
      bounds={() => [1, o.ceiling]} />
    <div class="pc-decide pc-auction-choice">
      <b>{demand(o)} · Day {o.due}</b>
      {open ? <div role="status" class="pc-bid-message">
        {o.holder === null ? 'Everyone passed. No order awarded.' : <>
          <strong>{who(table, o.holder)} won at ${o.price} each.</strong>
          {tieBreak(s, o)}
          <span>${stake} stake {stage === 'paid' ? 'held on the order' : 'due now'}.</span>
          <span>All {o.qty} pay ${(o.price ?? 0) * o.qty} + ${stake} back{fullBonus(s, o)}.</span>
        </>}
      </div> : !deciding ? <div class="pc-bid-message" role="status">
        {stage === 'in' ? 'All bids are in. Turning them over…' : 'Waiting for the other stalls…'}
      </div> : <>
        {short ? <div class="pc-bid-message" role="status">{again ? 'Waiting for the other stalls…' :
          `The stake is $${stake}. You have $${s.players[p].cash}, so you can only pass.`}</div>
          : <div class="pc-bid-message">
            <span>{again ? 'You can change your bid while others decide.' :
              `Lowest bid wins. Ties go by ${starsOn(s.config) ? 'fewest stars' : 'least cash'}, then buying order.`}</span>
            <span>${s.players[p].cash - stake} left after the ${stake} stake.</span>
            <strong>All {o.qty} pay ${bid * o.qty} + ${stake} back{fullBonus(s, o)}.</strong>
            <span>{o.qty - 1} pay ${bid * (o.qty - 1)} and lose the stake.</span>
          </div>}
        <div class="pc-bid-actions">
          <button type="button" data-a="ob-pass" disabled={c.busy || mine === 'pass'} onClick={(e) => { e.stopPropagation(); send(null); }}>Pass</button>
          {!short && <button type="button" data-a="ob-bid" class="pc-confirm" disabled={!adjust || mine === bid}
            onClick={(e) => { e.stopPropagation(); send(bid); }}>{again ? 'Change to' : 'Bid'} ${bid}{!again && ' each'}</button>}
        </div>
      </>}
    </div>
  </div>;
}
