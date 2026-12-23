import { diceOrderCard } from '../engine/game';
// PLAN-149, Dice Market: Market Days and standing orders on the mode's own screens.
//   OrderPoster   the order as a poster card (dicePoster.css), on mustard with an ORDER tag, so it is never taken for a
//                 customer: what it wants, the price for one die (the highest bid allowed until it is won), 2+, its stars.
//   DiceBid       the Market Day morning's bid, in the board's place under the step bar: the order and its facts, who is
//                 bidding (never a rival's price), what this stall can get by the due day, and in the dock the secret
//                 price for one die with Pass and Bid. Once every bid is in they are turned over on the same board.
//   HeldStrip     one line under the step bar from the bid to the due day: who holds the order, at what price, due when.
//   MarketDayNotes  the morning's lines: Market Day and the order to bid for; an order held; an order due today.
//   OrderZone     under the order's card on its due day: the holder's tray in the Offer step (only the holder places
//                 there), no price in the Price step, and in the Rush what was delivered and paid.
// Everything here draws what it is given: the game as the stall on this phone may see it (a rival's bid is 'in' until
// every bid is in). Words and numbers are pure functions, exported for tests. Styles: diceOrder.css.
import { useState } from 'preact/hooks';
import { FRUIT, ORDER_CARDS, acceptsStage, deliveryPos, stageAt, type FruitId } from '../engine/data';
import {
  buyCost, buyLimit, count, diceFavourGain, heldOrder, isDraftNight, isMarketDay, lorryLoadOf, orderDueDay, orderDueToday, orderStake, shelfPos, shelfSize, vpOf,
  type GameState, type OrderResult, type Player, type Standing,
} from '../engine/game';
import { customerArt, customerFocus, focusCss } from './deckArt';
import type { OrderShow } from './game/dayBeats';
import { FruitSvg } from './fruitIcons';
import { FavourGains, Gem, VpStars } from './gem';
import { DiceReward, hasStars, rewardWords } from './diceReward';
import { OfferedPiece, type OfferHand } from './offerHand';
import { RewardFoot } from './diceSell';
import { TrapBox } from './focusTrap';
import { OrderDeck, OrderDraw } from './orderCards';
import { shownAvatar } from './looks';
import { tonightNote } from './rackWords';
import { Swatch } from './ticket';
import { printCard } from './tabletop/printIndex';
import { fruits, pieceImage } from './tabletop/assets';
import './diceOrder.css';
import './portrait/later.css';

const portrait = import.meta.env.MODE !== 'single';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** PLAN-169: the favour cards an order's poster draws in place of stars (undefined: a game with stars). */
export const orderFav = (s: GameState, due = s.day): number | undefined => (hasStars(s) ? undefined : s.config.r7 && due >= s.config.days ? 0 : diceFavourGain(s.config, true));
/** "4 watermelon dice", "1 apple die". */
export const orderDice = (f: FruitId, n: number): string => `${n} ${FRUIT[f].name.toLowerCase()} ${n === 1 ? 'die' : 'dice'}`;
/** The order's client: "Company Picnic". */
export const orderName = (o: Pick<Standing, 'card'>): string => ORDER_CARDS[o.card]?.name ?? 'Standing order';
/** "today", "tomorrow", "on Day 5". */
export const dueWord = (s: GameState, due: number): string => (due <= s.day ? 'today' : due === s.day + 1 ? 'tomorrow' : `on Day ${due}`);
const seat = (p: number) => `sl-s${((p % 6) + 6) % 6}`;
const nameOf = (s: GameState, p: number, viewer: number, shared: boolean) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
function Av({ s, p, viewer, size = 18 }: { s: GameState; p: number; viewer: number; size?: number }) {
  const pl = s.players[p];
  return <Swatch p={p} who={p === viewer ? shownAvatar(s.players, p) : pl?.avatar} look={pl?.look} size={size} />;
}

// ---------- the order as a card ----------

/**
 * The order's poster card. `price`: what is printed beside the dice ("$3" once it is won, "≤$6" while it is bid for).
 * `onTap`: the card is a button (the holder places the picked die on it). `held`: how many of its dice are covered.
 * `fav` (PLAN-169, a game without stars): the favour cards a full delivery gives, drawn in place of the stars.
 */
export function OrderPoster({ name, fruit, qty, price, vp, fav, held = 0, onTap, state = '', label, anchor, id }: {
  name: string; fruit: FruitId; qty: number; price: string; vp: number; fav?: number; held?: number; onTap?: () => void; state?: string; label: string; anchor?: string; id?: number;
}) {
  const src = customerArt(name);
  const face = portrait && printCard('order', name);
  const inner = face ? <>
    <img class="pt-order-face" src={face} alt={name} />
    <span class="pt-order-caption"><i class="do-tag">Order</i> {qty}×{price} · 2+</span>
  </> : (
    <>
      <span class="dp-name"><span>{name}</span></span>
      <span class="dp-art">
        {src && <img src={src} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(customerFocus(name)) }} />}
        <i class="do-tag" aria-hidden="true">Order</i>
      </span>
      <span class="dp-pips">
        <span class={`dp-pip ${qty > 3 ? 'many' : ''}`}>
          <span class="dp-pcs">
            {qty > 3
              ? <><i class={`dp-pc ${held >= qty ? 'has' : ''}`}><FruitSvg id={fruit} size={15} alt="" /></i><em>×{qty}</em></>
              : Array.from({ length: qty }, (_, i) => <i class={`dp-pc ${i < held ? 'has' : ''}`}><FruitSvg id={fruit} size={15} alt="" /></i>)}
          </span>
          <b>{price}</b>
        </span>
      </span>
      <span class="dp-ft"><b title="Takes Fresh or Okay dice">2+</b><i class="dp-stars">{fav === undefined ? <VpStars n={vp} /> : <FavourGains n={fav} />}</i></span>
    </>
  );
  const cls = `dp-card do-card ${face ? 'pt-order-card' : ''} ${state}`;
  if (onTap) return <button type="button" class={cls} data-a={anchor} data-c={id} aria-label={label} onClick={(e) => { e.stopPropagation(); onTap(); }}>{inner}</button>;
  return <div class={cls} data-a={anchor} data-c={id} role="img" aria-label={label}>{inner}</div>;
}

/** The order's spoken name while it is bid for. */
export function orderLabel(s: GameState, o: Standing): string {
  return `Standing order: ${orderName(o)} wants ${orderDice(o.fruit, o.qty)}, Fresh or Okay, ${dueWord(s, o.due)}. Bids up to $${o.ceiling} a die. Stake $${o.stake}. ${s.config.r7 && o.due >= s.config.days ? 'Stake returned' : cap(rewardWords(s, o.vp ?? 0, true))} for delivering all of them.`;
}

// ---------- what a stall can get by the due day ----------

/** Will a die at rack position `pos` still be one the order takes (Fresh or Okay) on the due day? `from`: the day it is
 *  on the rack from. Tonight drops as today's event says, each later night by one; a Shade Cloth can keep the fruit. */
function readyBy(s: GameState, pl: Player, f: FruitId, pos: number, from: number, due: number): boolean {
  let at = pos;
  if (pl.trait !== 'keeper') for (let d = from; d < due; d++) at -= d === s.day ? Math.max(0, 1 + (s.event?.ageExtra ?? 0)) : 1;
  return at >= 0 && acceptsStage('everyday', stageAt(f, at));
}

export interface OrderGet {
  /** Dice on the rack that will still do on the due day. */
  rack: number;
  /** Dice at the Wholesale Market today that will, and what the cheapest of them costs this stall (null: none). */
  market: number; from: number | null;
  /** Tomorrow's lorry: dice that will do (null: no lorry is known, or the order is due before it comes). */
  lorry: number | null;
  /** Lorries between now and the due day whose load is not known yet. */
  unknown: number;
  /** The most this stall could deliver if every unknown lorry brought plenty: what it has, and its buys each day. */
  most: number;
}

/** What stall `p` can get of the order's fruit by its due day, from what everyone can see: its own rack, today's
 *  market and tomorrow's lorry. A die bought on the due day itself can still be delivered that day. */
export function orderGet(s: GameState, p: number, o: Standing): OrderGet {
  const pl = s.players[p];
  const f = o.fruit;
  const limit = buyLimit(pl, s.config);
  const rack = pl.stock[f].reduce((a, n, pos) => a + (n > 0 && readyBy(s, pl, f, pos, s.day, o.due) ? n : 0), 0);
  let market = 0;
  let from: number | null = null;
  (s.market[f] ?? []).forEach((n, pos) => {
    if (n <= 0 || !readyBy(s, pl, f, shelfPos(pl, f, pos), s.day, o.due)) return;
    market += n;
    const c = buyCost(s, p, f, pos);
    from = from === null ? c : Math.min(from, c);
  });
  const card = s.nextFarmer ?? null;
  let lorry: number | null = null;
  if (card && o.due >= s.day + 1 && s.day < s.config.days) {
    const green = !!s.config.unripe && card.unripe === f;
    const pos = green ? s.market[f].length - 1 : deliveryPos(card, f);
    lorry = readyBy(s, pl, f, shelfPos(pl, f, pos), s.day + 1, o.due) ? lorryLoadOf(s.config, card, null, f, s.players.length) : 0;
  }
  const unknown = Math.max(0, o.due - s.day - 1);
  const most = rack + Math.min(limit, market) + Math.min(limit, lorry ?? 0) + unknown * limit;
  return { rack, market, from, lorry, unknown, most };
}

/** The same in one line: "Your rack 1 · today's market 4 (from $3) · tomorrow's lorry 9". */
export function orderGetWords(o: Standing, g: OrderGet, shared = false): string {
  return [
    `${shared ? 'Rack' : 'Your rack'} ${g.rack}`,
    `today's market ${g.market}${g.from !== null ? ` (from $${g.from})` : ''}`,
    ...(g.lorry !== null ? [`tomorrow's lorry ${g.lorry}`] : []),
    ...(g.unknown > 0 ? [`Day ${o.due}'s lorry not known yet`] : []),
  ].join(' · ');
}

/** A warning when the order cannot be filled from what is in sight (null: it can, or it may). */
export function orderShortWords(o: Standing, g: OrderGet): string | null {
  return g.most < o.qty ? `You can get at most ${g.most} of the ${o.qty} by Day ${o.due}. Fewer than ${o.qty} delivered loses the stake.` : null;
}

// ---------- the bid ----------

/** What a bid means for this stall, in three lines. */
export function bidLines(s: GameState, p: number, o: Standing, bid: number): { k: string; v: string }[] {
  const stake = orderStake(s, p) || o.stake;
  const gain = s.config.r7 && o.due >= s.config.days ? 'nothing more' : rewardWords(s, o.vp ?? 0, true);
  const none = hasStars(s) ? 'No stars' : 'No favour card';
  return [
    // PLAN-185 (UX review 18, 19): the cash left to buy with, then full and one-short in dollars; the stake that comes
    // back is not revenue, and a lost stake is counted once
    { k: 'If you win', v: `You put down the $${stake} stake now and have $${Math.max(0, s.players[p].cash - stake)} left to buy fruit.` },
    { k: `All ${o.qty}`, v: gain === 'nothing more' ? `$${bid * o.qty} + the $${stake} stake back.` : `$${bid * o.qty} + the $${stake} stake back and ${gain}.` },
    { k: 'One short', v: `${o.qty - 1} delivered: $${bid * (o.qty - 1)}. ${none}, and the $${stake} stake is lost.` },
  ];
}

/** A stall may only bid with the stake in cash: the words when it cannot (null: it can). */
export function stakeShort(s: GameState, p: number, o: Standing): string | null {
  const stake = orderStake(s, p) || o.stake;
  const cash = s.players[p]?.cash ?? 0;
  return cash < stake ? `The stake is $${stake} and you have $${cash}, so you can only pass.` : null;
}

/** What a stall has done about the order, as the list of bidders says it (never a rival's price before the bids are in). */
export function bidState(b: Standing['bids'][number]): 'wait' | 'pass' | 'in' {
  return b === null ? 'wait' : b === 'pass' ? 'pass' : 'in';
}
const STATE_WORD = { wait: 'deciding…', pass: 'passed', in: 'bid in' } as const;

/** Who won, once the bids are turned over, and why when the lowest bids were level (fewer stars, then the buying order;
 *  PLAN-169, without stars: less cash, then the buying order). */
export function bidResultWords(s: GameState, viewer: number, shared: boolean, o: Standing): string {
  if (o.holder === null || o.price === null) return `Nobody bid. ${orderName(o)}'s order is put away.`;
  const who = nameOf(s, o.holder, viewer, shared);
  const won = `${who} won the order at $${o.price} a die and put down the $${o.staked ?? o.stake} stake. Due ${dueWord(s, o.due)}.`;
  const tied = o.bids.map((b, i) => (i !== o.holder && b === o.price ? i : -1)).filter((i) => i >= 0);
  if (!tied.length) return won;
  if (s.config.r7) return won + ' Offer order broke the tie.';
  const stars = hasStars(s);
  // The engine compares cash before taking the winner's stake.
  const winner = stars ? vpOf(s, o.holder) : s.players[o.holder].cash + (o.staked ?? o.stake);
  const fewer = tied.every((i) => (stars ? vpOf(s, i) : s.players[i].cash) > winner);
  return `${won} Level at $${o.price}: ${fewer ? (stars ? 'the stall with fewer stars wins' : 'the stall with less cash wins') : 'the stall earlier in today\'s buying order wins'}.`;
}

/** A stall that had less than the stake in cash was passed over before the bidding (cash is public): was `p` one?
 *  Read after the bids are turned over: only the winner's cash has changed since. */
export function stakeMissed(s: GameState, p: number, o: Standing): boolean {
  return o.bids[p] === 'pass' && o.holder !== p && (s.players[p]?.cash ?? 0) < o.stake;
}
/** The same for the stall on this phone, in a sentence (null: it could bid, or the phone is shared). */
export function stakeMissWords(s: GameState, viewer: number, shared: boolean, o: Standing): string | null {
  if (shared || !stakeMissed(s, viewer, o)) return null;
  return `You could not bid: the stake is $${o.stake} and you have $${s.players[viewer].cash}.`;
}

/** The step bar's words while the order is bid for. */
export function bidLine(s: GameState, p: number, o: { ordering: boolean; shown: boolean; shared: boolean }): { step: string; text: string; turn: boolean } {
  // PLAN-186 (the owner's UX mockups, frame 19): "MARKET DAY · Day 3 · Secret bid"
  if (o.shown) return { step: 'Market Day', text: 'The bids are turned over', turn: false };
  if (o.ordering) return { step: 'Market Day', text: o.shared ? `${s.players[p]?.name}: secret bid` : `Day ${s.day} · Secret bid`, turn: true };
  return { step: 'Market Day', text: 'The stalls are bidding', turn: false };
}

/**
 * The bid board. `p`: the stall it is drawn for. `ordering`: that stall bids now (otherwise the computers are deciding,
 * or the phone is on its way to the next person). `shown`: every bid is in and they are being turned over (the game
 * has moved on, so the order drawn is the one kept in `shown`). `shared`: a shared phone, where nobody is "You".
 */
export function DiceBid({ s, p, ordering, shown, shared, onBid }: {
  s: GameState; p: number; ordering: boolean; shown?: OrderShow | null; shared: boolean; onBid: (price: number | null) => void;
}) {
  const o = shown?.order ?? s.standing;
  const mine = o?.bids[p] ?? null;
  const [v, setV] = useState(() => (typeof mine === 'number' ? mine : Math.max(1, (o?.ceiling ?? 3) - 2)));
  if (!o) return null;
  const open = !!shown && shown.stage !== 'in';
  const short = shown ? null : stakeShort(s, p, o);
  const get = orderGet(s, p, o);
  const warn = shown ? null : orderShortWords(o, get);
  const stake = shown ? o.staked ?? o.stake : orderStake(s, p) || o.stake;
  const paid = shown?.stage === 'paid';
  const days = o.due - s.day;
  // While the bids lie face down or are turned over every stall is listed; while this stall decides, the others.
  const list = shown ? s.order.filter((i) => !!s.players[i]) : s.players.map((_, i) => i).filter((i) => i !== p);
  const bid = Math.max(1, Math.min(o.ceiling, v));
  if (portrait) {
    const due = orderDueToday(s);
    const pl = s.players[p];
    const yourTurn = ordering && !shown && !short;
    const gain = s.config.r7 && o.due >= s.config.days ? 'nothing more' : rewardWords(s, o.vp ?? 0, true);
    const qty = due ? readyFruit(s, p, due) : 0;
    const showRack = !!pl && pl.kind === 'human' && (!shared || yourTurn);
    const slots = showRack ? shelfSize(pl, s.config) : 0;
    const stock = showRack ? fruits.flatMap(f => pl.stock[f].flatMap((n, pos) => Array.from({ length:n }, () => ({f, pos})))) : [];
    const title = open ? (o.holder === null ? 'Everyone passed' : 'Order awarded')
      : yourTurn ? 'Bid or pass' : shown ? 'Bids sealed' : 'Standing order';
    return <TrapBox role="dialog" aria-modal="true" aria-label={'Standing order · ' + orderName(o)}
      class={`sl do-bid pt-bidding ${shown ? 'shown' : ''}`} data-a="order-panel" data-stage={shown ? shown.stage : 'bid'}>
      <div class="do-main" key={shown ? 'reveal' : 'bid'}>
        <section class="pt-order pt-bid-card">
          <header><OrderDeck /><div>
            <b>Standing order · Due Day {o.due}</b>
            <h2>{title}</h2>
          </div></header>
          <OrderDraw order={o} stage={shown?.stage} />
          <div>
            <h3>{orderName(o)}</h3>
            <b>{orderDice(o.fruit, o.qty)} · Up to ${o.ceiling} a die</b>
            <span data-a="order-stake">Fresh or Okay · ${stake} stake</span>
            {yourTurn && <div class="pt-bid-steps" role="group" aria-label="Your secret bid per fruit">
              <button type="button" data-a="ob-less" aria-label="Bid $1 less" disabled={bid <= 1} onClick={e => {e.stopPropagation(); setV(bid - 1);}}>−</button>
              <b data-a="ob-price" aria-live="polite">${bid} each</b>
              <button type="button" data-a="ob-more" aria-label="Bid $1 more" disabled={bid >= o.ceiling} onClick={e => {e.stopPropagation(); setV(bid + 1);}}>+</button>
            </div>}
            {open && <strong role="status">{bidResultWords(s,p,shared,o)} {stakeMissWords(s,p,shared,o)}</strong>}
          </div>
          <footer>
            <b>{open ? 'Bids revealed' : 'Who is bidding'}</b>
            {list.map(i => {
              const value = o.bids[i];
              return <span key={i} class={open && i === o.holder ? 'pt-bid-winner' : ''} data-a={`ob-p${i}`}>
                {paid && i === o.holder && <img data-held-order={o.card} src={printCard('order',orderName(o))} alt="" />}
                {nameOf(s,i,p,shared)} {open ? (typeof value === 'number' ? '$' + value + (o.holder === i ? ' wins' : '') : stakeMissed(s,i,o) ? 'no stake' : 'passed') : STATE_WORD[bidState(value)]}</span>;
            })}
          </footer>
        </section>
        {yourTurn && <div class="pt-bid-info">
          <b>Lowest bid wins.</b> ${pl.cash - stake} left after stake.
          <div>All {o.qty} · ${o.qty * bid} + stake back{gain === 'nothing more' ? '' : ' + ' + gain}</div>
          <div>Only {o.qty - 1} · ${(o.qty - 1) * bid} and lose the stake</div>
          <div>Secret bids · {s.config.r7 ? 'Offer order breaks ties' : 'No upgrade bonuses'}</div>
          {warn && <strong role="note">{warn}</strong>}
        </div>}
        {due && due.holder !== null && due.price !== null &&
          <section class="pt-order due">
            <img class="pt-print" src={printCard('order',orderName(due))} alt="" />
            <div>
              <b>Due today · {orderName(due)}</b>
              <span>{nameOf(s,due.holder,p,shared)} · {due.qty} {FRUIT[due.fruit].plural.toLowerCase()} at ${due.price} each</span>
              <span>Fresh or Okay · ${due.staked ?? due.stake} held</span>
            </div>
          </section>}
      </div>
      <div class="sl-dock do-dock">
        {showRack && <>
          <div class="pt-order-inventory"><b>Your rack · {stock.length} / {slots}</b>
            {due?.holder === p && <strong>{qty} of {due.qty} {FRUIT[due.fruit].plural.toLowerCase()} ready</strong>}</div>
          <div class="pt-bid-rack" style={{gridTemplateColumns:`repeat(${slots}, minmax(0, 1fr))`}}>
            {Array.from({length:slots}, (_,i) => stock[i] ? <img src={pieceImage(stock[i].f,stock[i].pos+1)} alt={FRUIT[stock[i].f].name + ' ' + (stock[i].pos+1)} /> : <i />)}
          </div>
        </>}
        {shown || !ordering ? <div class="sl-wait" role="status">{open
          ? o.holder === null ? 'Nobody bid' : nameOf(s,o.holder,p,shared) + ' won at $' + o.price + ' each'
          : shown ? 'Turning over the bids…' : 'Waiting for the other stalls'}</div>
          : <>{short && <p class="do-short">{short}</p>}<div class="do-btns">
            <button type="button" class="sl-btn" data-a="ob-pass" onClick={e => {e.stopPropagation(); onBid(null);}}>Pass</button>
            {!short && <button type="button" class="sl-btn primary" data-a="ob-bid" onClick={e => {e.stopPropagation(); onBid(bid);}}>Bid ${bid} per {FRUIT[o.fruit].name.toLowerCase()}</button>}
          </div></>}
      </div>
    </TrapBox>;
  }
  return (
    <div class={`sl do-bid ${shown ? 'shown' : ''} n${s.players.length}`} data-a="order-panel" data-stage={shown ? shown.stage : 'bid'}>
      <div class={`do-main ${ordering && !shown && !short ? 'paged' : ''}`}>
        <div class="do-top">
          <OrderPoster name={orderName(o)} fruit={o.fruit} qty={o.qty} price={o.price !== null && open ? `$${o.price}` : `≤$${o.ceiling}`} vp={o.vp ?? 0} fav={orderFav(s, o.due)} label={orderLabel(s, o)} />
          <dl class="do-facts">
            <div><dt>Wants</dt><dd>{orderDice(o.fruit, o.qty)}<small>Fresh or Okay (2 or more)</small></dd></div>
            <div><dt>Due</dt><dd>Day {o.due}<small>{days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}</small></dd></div>
            <div><dt>Highest bid</dt><dd>${o.ceiling} a die</dd></div>
            <div class={`do-stake ${paid ? 'held' : ''}`} data-a="order-stake"><dt>Stake</dt><dd>${stake}<small>{paid ? 'held on the card' : 'the winner pays it now'}</small></dd></div>
            <div class="do-win"><dt>All {o.qty}</dt><dd>{s.config.r7 && o.due >= s.config.days ? <small>Stake back</small> : <><span class="do-stars" role="img" aria-label={rewardWords(s, o.vp ?? 0, true)}><DiceReward s={s} vp={o.vp ?? 0} order /></span><small>and the stake back</small></>}</dd></div>
          </dl>
        </div>
        <div class="do-sec">
          <b class="tk-label">{open ? 'The bids' : 'Who is bidding'}</b>
          <ul class={`do-bidders ${open ? 'open' : ''}`} aria-label={open ? 'The bids' : 'Who is bidding. The prices are secret'}>
            {list.map((i) => {
              const b = o.bids[i];
              const st = bidState(b);
              const won = open && o.holder === i;
              return (
                <li class={`${seat(i)} st-${st} ${won ? 'won' : ''} ${i === p && !shared ? 'me' : ''}`} data-a={`ob-p${i}`}>
                  <Av s={s} p={i} viewer={p} />
                  <span class="do-who"><b>{nameOf(s, i, p, shared)}</b>
                    {open ? <span>{typeof b === 'number' ? <><b class="do-n">${b}</b>{won ? ' wins' : ''}</> : stakeMissed(s, i, o) ? 'no stake' : 'passed'}</span> : <span>{STATE_WORD[st]}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        {shown
          ? <p class={`do-result ${open ? '' : 'hid'}`} role="status">{open ? [bidResultWords(s, p, shared, o), stakeMissWords(s, p, shared, o)].filter(Boolean).join(' ') : ''}</p>
          : ordering && !short ? <BidPage s={s} p={p} o={o} bid={bid} setV={setV} shared={shared} />
          : ordering && (
            <>
              <div class="do-get">
                <b class="tk-label">{FRUIT[o.fruit].plural} that will still do on Day {o.due}</b>
                <span>{orderGetWords(o, get, shared)}</span>
                {warn && <span class="do-warn" role="note">{warn}</span>}
              </div>
              {!short && (
                <dl class="do-lines">
                  {bidLines(s, p, o, bid).map((l) => <div><dt>{l.k}</dt><dd>{l.v}</dd></div>)}
                </dl>
              )}
            </>
          )}
      </div>
      {!shown && (
        <div class={`sl-dock do-dock ${ordering ? 'turn' : ''}`}>
          {!ordering ? <div class="sl-wait waiting-dots" role="status">{mine === null ? 'The other stalls bid first' : 'Waiting for the other stalls'}</div>
            : short ? (
              <>
                <p class="do-short" role="note">{short}</p>
                <button type="button" class="sl-btn primary" data-a="ob-pass" onClick={(e) => { e.stopPropagation(); onBid(null); }}>Pass</button>
              </>
            ) : (
              <>
                <div class="do-btns">
                  <button type="button" class="sl-btn" data-a="ob-pass" onClick={(e) => { e.stopPropagation(); onBid(null); }}>Pass</button>
                  <button type="button" class="sl-btn primary" data-a="ob-bid" onClick={(e) => { e.stopPropagation(); onBid(bid); }}>Bid ${bid} each<small>Secret until everyone responds</small></button>
                </div>
              </>
            )}
        </div>
      )}
    </div>
  );
}

/**
 * PLAN-186 (the owner's UX mockups, frame 19): a Market Day's bid while this stall decides, as one page: the order's
 * picture, its name and due day, what it wants and its limits, the bid per die with − and +, what winning means
 * (all delivered, one short) and a hint with the cash left to buy with.
 */
function BidPage({ s, p, o, bid, setV, shared }: { s: GameState; p: number; o: Standing; bid: number; setV: (v: number) => void; shared: boolean }) {
  const stake = orderStake(s, p) || o.stake;
  const days = o.due - s.day;
  const art = customerArt(orderName(o));
  const gain = s.config.r7 && o.due >= s.config.days ? 'nothing more' : rewardWords(s, o.vp ?? 0, true);
  const left = Math.max(0, s.players[p].cash - stake);
  const word = FRUIT[o.fruit].name.toLowerCase();
  const get = orderGet(s, p, o);
  const warn = orderShortWords(o, get);
  return (
    <div class="do-page">
      {art && <img class="do-art" src={art} alt="" decoding="async" draggable={false} />}
      <div class="do-title"><h2>{orderName(o)}</h2><span class="do-day">Day {o.due}</span></div>
      <div class="sl-pb-r"><span>{o.qty} {FRUIT[o.fruit].plural.toLowerCase()} · 2+</span><b>Fresh or Okay</b></div>
      <div class="sl-pb-r"><span>Maximum ${o.ceiling} each</span><b data-a="order-stake">Stake ${stake}</b></div>
      <div class="sl-pb-row do-stepper" role="group" aria-label={`${shared ? `${s.players[p]?.name}: your` : 'Your'} secret bid for each ${word}: $${bid}, from $1 to $${o.ceiling}`}>
        <b class="sl-pb-name">Bid per {word}</b>
        <span class="sl-pb-btns">
          <button type="button" data-a="ob-less" aria-label="Bid $1 less" disabled={bid <= 1} onClick={(e) => { e.stopPropagation(); setV(bid - 1); }}>−</button>
          <b data-a="ob-price" aria-live="polite">${bid}</b>
          <button type="button" data-a="ob-more" aria-label="Bid $1 more" disabled={bid >= o.ceiling} onClick={(e) => { e.stopPropagation(); setV(bid + 1); }}>+</button>
        </span>
      </div>
      <p class="do-p">Lowest bid wins. The winner puts down ${stake}.</p>
      <div class="sl-pb-r"><span>All {o.qty} delivered</span><b>${bid * o.qty} + stake back</b></div>
      <div class="sl-pb-r"><span>{o.qty - 1} delivered</span><b>${bid * (o.qty - 1)} · lose stake</b></div>
      <div class={`sl-hint ${warn ? 'bad' : ''}`}>{`If you win, you'll have $${left} left to buy fruit.${gain === 'nothing more' ? '' : ` Full delivery also earns ${gain}.`}`}{warn && <small class="do-warn-l">{warn}</small>}</div>
      <p class="do-due">{days <= 1 ? 'Due tomorrow' : `Due in ${days === 2 ? 'two' : days} days`} · {s.config.r7 ? 'Fresh or Okay fruit' : 'no upgrade bonuses'}</p>
    </div>
  );
}

// ---------- the order between the bid and the due day ----------

/** Who holds the order and what it means, as one sentence (null: no order is held). */
export function heldWords(s: GameState, viewer: number, shared: boolean): string | null {
  const o = heldOrder(s);
  if (!o || o.holder === null || o.price === null) return null;
  const mine = o.holder === viewer && !shared;
  const who = s.players[o.holder]?.name ?? 'A stall';
  return `${mine ? 'You hold' : `${who} holds`} ${orderName(o)}'s order: ${orderDice(o.fruit, o.qty)} at $${o.price} a die, due ${dueWord(s, o.due)}. The $${o.staked ?? 0} stake is held until then.`;
}

function readyFruit(s: GameState, p: number, order: Standing) {
  return s.players[p].stock[order.fruit].reduce((total, n, pos) =>
    total + (acceptsStage('everyday',stageAt(order.fruit,pos)) ? n : 0), 0);
}

/** The held order in one line under the step bar: what, when, who and at what price. */
export function HeldStrip({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const due = orderDueToday(s);
  const notice = portrait && s.phase === 'buy' ? due ?? heldOrder(s) : null;
  if (notice && notice.holder !== null) {
    const mine = !shared && notice.holder === viewer;
    return <div class="do-held pt-order-strip" role="note" data-a="order-held">
      <img class="pt-print" src={printCard('order',orderName(notice))} alt="" />
      <span><b>{orderName(notice)} · {mine && due ? Math.min(readyFruit(s,viewer,notice),notice.qty) + ' of ' : ''}{notice.qty} {FRUIT[notice.fruit].plural.toLowerCase()}</b>
        <small>{mine ? 'You hold' : nameOf(s,notice.holder,viewer,shared) + ' holds'} · ${notice.price} a die · ${notice.staked ?? 0} held</small></span>
      <strong>{due ? 'Due today' : 'Day ' + notice.due}</strong>
    </div>;
  }
  const o = heldOrder(s);
  const said = heldWords(s, viewer, shared);
  if (!o || o.holder === null || !said || s.phase === 'over') return null;
  const mine = o.holder === viewer && !shared;
  return (
    <div class={`do-held ${mine ? 'mine' : ''} ${o.due === s.day ? 'due' : ''}`} role="note" aria-label={said} data-a="order-held">
      <b class="do-held-k" aria-hidden="true">Order</b>
      <span class="do-held-w" aria-hidden="true"><FruitSvg id={o.fruit} size={15} alt="" />×{o.qty}<em>due {o.due === s.day ? 'today' : `Day ${o.due}`}</em></span>
      <span class="do-held-who" aria-hidden="true"><Av s={s} p={o.holder} viewer={viewer} size={18} /><b>{nameOf(s, o.holder, viewer, shared)}</b> ${o.price} a die</span>
      <span class="do-held-st" aria-hidden="true">stake ${o.staked ?? 0}</span>
    </div>
  );
}

// ---------- the morning's lines ----------

export interface DayNote { key: string; tag: string; text: string }

/** What the morning says of Market Days and orders: today is one (and what is bid for), an order is due today. */
export function marketDayNotes(s: GameState, viewer: number, shared: boolean): DayNote[] {
  const out: DayNote[] = [];
  const o = s.standing;
  if (isMarketDay(s)) {
    const build = isDraftNight(s) ? ' Upgrades are sold this evening.' : '';
    const me = shared ? undefined : s.players[viewer];
    const short = o && o.holder === null && me && me.cash < o.stake ? ` You have $${me.cash}, less than the stake, so you cannot bid.` : '';
    out.push(o && o.holder === null
      ? { key: 'market', tag: 'Market Day', text: `${orderName(o)} wants ${orderDice(o.fruit, o.qty)} ${dueWord(s, o.due)}. Bids up to $${o.ceiling} a die, in secret, after the news. Stake $${o.stake}.${short}${build}` }
      : { key: 'market', tag: 'Market Day', text: `No standing order today.${build}` });
  }
  // PLAN-185 (UX review 27): an event that ages the dice faster tonight leads with what it does to this stall's rack
  const me2 = shared ? undefined : s.players[viewer];
  if (me2 && (s.event?.ageExtra ?? 0) > 0 && count(me2.stock) > 0) {
    const night = tonightNote(s, viewer).replace(/^Tonight · /, '');
    if (night) out.unshift({ key: 'rack', tag: 'Your rack', text: `Tonight every die ages ${1 + (s.event?.ageExtra ?? 0)} steps: ${night}.` });
  }
  // PLAN-183: on Day 5 the order due today is Day 3's, beside the new one just turned over.
  const d = orderDueToday(s);
  if (d && d.holder !== null && d.price !== null) {
    const mine = d.holder === viewer && !shared;
    out.push({ key: 'due', tag: 'Order due', text: `${mine ? 'You deliver' : `${s.players[d.holder]?.name} delivers`} ${orderDice(d.fruit, d.qty)} to ${orderName(d)} today at $${d.price} a die: its card is at the end of the row.` });
  }
  return out;
}

/** The lines as the morning sheet draws them. */
export function MarketDayNotes({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const notes = marketDayNotes(s, viewer, shared);
  if (!notes.length) return null;
  return <div class="do-notes">{notes.map((n) => <p class={`do-note ${n.key}`} key={n.key} data-a={`md-${n.key}`}><b>{n.tag}</b><span>{n.text}</span></p>)}</div>;
}

/** Tomorrow's news for the Tomorrow strip: a Market Day, and the day its order would be due. */
export function marketDayAhead(s: GameState): { due: number } | null {
  return s.day < s.config.days && isMarketDay(s, s.day + 1) ? { due: orderDueDay(s, s.day + 1) } : null;
}

// ---------- the due day ----------

export interface OrderDie { fruit: FruitId; pos: number }

/** What the rush did with the order, in one sentence (the card's spoken result and the day's order line). */
export function orderSettleWords(s: GameState, r: OrderResult, viewer: number, shared: boolean): string {
  const who = nameOf(s, r.holder, viewer, shared);
  const n = r.qty - r.short;
  if (n === 0) return `${who} delivered none of the ${r.qty}. The $${r.stake} stake is lost.`;
  const pay = n * r.price;
  const stars = hasStars(s);
  if (r.short === 0) {
    const gain = stars ? plural(r.vpAwarded ?? 0, 'star') : rewardWords(s, 0, true);
    return gain === 'nothing more' ? `${who} delivered all ${r.qty}: $${pay} and the $${r.stake} stake back.` : `${who} delivered all ${r.qty}: $${pay}, the $${r.stake} stake back and ${gain}.`;
  }
  return `${who} delivered ${n} of ${r.qty}: $${pay}. ${stars ? 'No stars' : 'No favour card'}, and the $${r.stake} stake is lost.`;
}

/** The order's line under the day's standings. */
export function OrderLine({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const r = s.results?.order;
  if (!r) return null;
  const full = r.short === 0;
  return (
    <div class={`do-line ${seat(r.holder)} ${full ? 'full' : 'lost'}`} role="note" data-a="order-line" aria-label={`Standing order. ${orderSettleWords(s, r, viewer, shared)}`}>
      {portrait ? <img class="pt-print pt-delivered" src={printCard('order',r.name)} alt={r.name} /> : <b class="do-held-k" aria-hidden="true">Order</b>}
      <Av s={s} p={r.holder} viewer={viewer} size={18} />
      <span aria-hidden="true">{orderSettleWords(s, r, viewer, shared)}</span>
    </div>
  );
}

/**
 * Under the order's card on its due day. Offer: the holder's tray (a button while the picked die may go there); for
 * the other stalls, whose order it is and the dice delivered so far. Price: the same dice and "no price" (the order
 * pays the winning bid). Rush: the dice wait until the customers are settled (`stage` 'wait'), then what was paid.
 */
export function OrderZone({ s, viewer, shared, holder, price, qty, placed, step, lit, off, onPlace, result, stage, hand }: {
  hand?: OfferHand;
  s: GameState; viewer: number; shared: boolean; holder: number; price: number; qty: number; placed: OrderDie[];
  step: 'offer' | 'price' | 'rush'; lit?: boolean; off?: boolean; onPlace?: () => void; result?: OrderResult; stage?: 'wait' | 'now' | 'done';
}) {
  const mine = holder === viewer && s.players[viewer]?.kind === 'human';
  const whose = mine && !shared ? 'Your order' : `${s.players[holder]?.name}'s order`;
  if (step === 'rush' && result && stage !== 'wait') {
    const n = result.qty - result.short;
    const full = result.short === 0;
    return (
      <div class={`sl-sold do-sold ${full ? 'full' : 'lost'}`} role="group" aria-label={orderSettleWords(s, result, viewer, shared)} data-a="order-result">
        {n > 0
          ? <div class={`sl-zs ${mine && !shared ? 'me' : ''}`}><span class="sl-lr"><Av s={s} p={holder} viewer={viewer} size={17} /><b class="sl-gain">+${n * result.price}</b></span><span class="do-n-of">{n} of {result.qty}</span></div>
          : <div class="do-none"><Av s={s} p={holder} viewer={viewer} size={17} /><b>None</b></div>}
        {/* PLAN-170: the stake under the box, what the order gave at the foot of the tray */}
        <div class={`sl-extra ${full ? '' : 'do-lost'}`} aria-hidden="true">{full ? `+$${result.back} stake back` : `−$${result.stake} stake lost`}</div>
        <RewardFoot s={s} viewer={viewer} p={full ? holder : null} vp={result.vpAwarded ?? 0} order />
      </div>
    );
  }
  const dice = step === 'rush' ? result?.dice ?? [] : placed;
  const slots = Array.from({ length: qty }, (_, k) => dice[k] ?? null);
  const head = <span class="sl-tray-hd"><b>{step === 'offer' && mine ? 'Tray' : 'Dice'}</b><span>{dice.length} of {qty}</span></span>;
  const tray = (
    <>
      {head}
      <span class="sl-slots" aria-hidden={!hand || lit}>
        {slots.map((d, k) => {
          const id = diceOrderCard(s)?.id;
          const gem = d && (portrait ? <img draggable={false} src={pieceImage(d.fruit,d.pos+1)} alt="" /> : <Gem f={d.fruit} pos={d.pos} size={34} />);
          return <span class={`sl-slot ${d ? 'full' : k === dice.length ? 'next' : ''}`} data-offer={d && id !== undefined ? [id,holder,d.fruit,d.pos].join(':') : undefined}>
            {d && hand && !lit && id !== undefined ? <OfferedPiece hand={hand} from={id} fruit={d.fruit} pos={d.pos} copy={k}>{gem}</OfferedPiece> : gem}
          </span>;
        })}
      </span>
    </>
  );
  const said = `${whose}: ${dice.length} of ${qty} dice placed. ${mine && !shared ? 'Only you place dice here' : `Only ${s.players[holder]?.name} places dice here`}. It pays $${price} a die, with no price to set.`;
  return (
    <div class={`sl-oz do-oz ${off ? 'off' : ''} ${step}`}>
      <div class="do-oz-hd">
        <span class={`do-oz-who ${seat(holder)}`}>{mine && !shared ? <b>Your order</b> : <><Av s={s} p={holder} viewer={viewer} size={17} /><b>{s.players[holder]?.name}</b></>}</span>
        {/* one short line: the column is a quarter or a fifth of a phone wide, and a second line pushed into the tray */}
        <small>{step === 'offer' ? (mine && !shared ? 'Only you' : 'Holder only') : step === 'price' ? 'Fixed price' : 'Settled last'}</small>
      </div>
      {step === 'offer' && mine && lit && onPlace
        ? <button type="button" class="sl-tray lit" data-a="dd-tray-order" aria-label={`${orderName(orderDueToday(s) ?? { card: -1 })}: place the picked die on your order. ${dice.length} of ${qty} placed`} onClick={(e) => { e.stopPropagation(); onPlace(); }}>{tray}</button>
        : <div class="sl-tray" data-a="dd-tray-order" role={hand ? "group" : "img"} aria-label={said}>{tray}</div>}
    </div>
  );
}
