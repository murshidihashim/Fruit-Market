// The cards at the sizes the phone shows them (PLAN-083), drawn to the approved phone screens
// (docs/studio/review-18/mockups: Morning, Rush, Standing-Order, Evening). The full cards are in cards.tsx; the small
// customer tickets of the row are in ticket.tsx. Each has a black strip that says what it is, the picture cropped
// round its focus point, and the same numbers, names and text as the full card. Drawing only. Styles: cards.css.
import type { ComponentChildren } from 'preact';
import {
  FAVOURS, FRUIT, PREF_INFO, acceptsStage, lookOf, prefOf,
  type FarmerCard, type FavourDef, type FavourId, type FruitId, type OrderCard as OrderDef,
} from '../engine/data';
import { Coin } from './art';
import { LANES } from './boardModel';
import {
  ART_SIZE, CardArt, FAVOUR_WHEN, PayBadge, byLane, customerNumber, eventCardText, laneClass, lorryNotes, lorryRow, prefClass, prefWords,
  type CardLine,
} from './cards';
import {
  GUEST_EVENT, customerArt, customerFocus, favourArt, favourFocus, guestArt, guestFocus, type Focus,
} from './deckArt';
import type { NewsChip } from './eventChips';
import { FruitSvg } from './fruitIcons';
import { OKAY_LESS, SOFT_LESS } from './stageWords';
import { PREF_DIE, PREF_DIE_WORDS, diceMode } from './diceMode';
import { favourBonusLine, favourColour, favourText } from './diceWords';

const two = (n: number) => String(n).padStart(2, '0');
const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');
const piecesOf = (n: number, f: FruitId) => `${n} ${n === 1 ? FRUIT[f].name : FRUIT[f].plural}`;

/** PLAN-135: the pieces a customer or a standing order wants, one picture of the fruit each; `got` marks those handed over. */
function Pieces({ fruit, n, label, got = 0 }: { fruit: FruitId; n: number; label: string; got?: number }) {
  return <span class="wc-dots wc-pcs" role="img" aria-label={label}>{Array.from({ length: n }, (_, i) => <FruitSvg id={fruit} size={20} alt="" class={i < got ? 'got' : undefined} />)}</span>;
}

// ---------- the morning: today's event ----------

/** What the morning's news prints: an event card, or the "Calm Day" of a day without one. `extra`: the guest an event
 *  brings (its words then say only that the guest joins the row: cards.tsx eventCardText). */
export interface NewsCard { id: string; title: string; text: string; flavour?: string; extra?: { name: string } }

/**
 * Today's event as the morning shows it: the picture beside the title, what it changes on mustard chips (a money
 * figure with the printed card's badge), then the card's words (cards.tsx eventCardText). `n`: the card's number in the event deck (a Calm Day is not a card, so it has none). `children`:
 * anything more the morning adds under the text (the price limits of Price Controls).
 */
export function EventTicket({ card, n, art, focus, chips, children }: {
  card: NewsCard; n?: number; art: string | null; focus: Focus; chips: NewsChip[]; children?: ComponentChildren;
}) {
  return (
    <article class="wc wc-event">
      <header class="wc-kind"><span>Event</span>{n !== undefined && n > 0 && <span><b>{`No ${two(n)}`}</b></span>}</header>
      <div class="wc-body">
        <CardArt class="wc-evpic" src={art} alt="" w={ART_SIZE.event[0]} h={ART_SIZE.event[1]} eager focus={focus} />
        <div class="wc-main">
          <b class="wc-ttl">{card.title}</b>
          {chips.map((c) => <span class="wc-chip">{c.pay && <PayBadge pay={c.pay} />}<b>{c.big}</b>{c.small}</span>)}
          {card.flavour && <span class="wc-flavour">{card.flavour}</span>}
          <p class="wc-txt">{eventCardText(card)}</p>
          {children}
        </div>
      </div>
      {n !== undefined && n > 0 && <footer class="wc-foot">Lasts until night</footer>}
    </article>
  );
}

// ---------- the morning: today's lorry ----------

/**
 * Today's lorry as the morning shows it: one row of its lanes, what it unloads at this table (the owner, 2026-11-13:
 * only the row that applies; the printed card, cards.tsx LorryCard, keeps every table size). `card`: today's lorry
 * card, when it is known (boardModel.todaysLorry). `today`: what was really unloaded, given when an event changed the
 * load or the card is not known; that row is then labelled "Today" in place of the card's row for this table.
 */
export function LorryTicket({ card, stalls, today, green, ripeIn }: {
  card: FarmerCard | null; stalls: number; today?: Record<FruitId, number>;
  /** The fruit that arrives green today (null: none), and how many nights it takes to ripen. */
  green: FruitId | null; ripeIn: number;
}) {
  const on = lorryRow(stalls);
  const load = today ?? (card ? card.table[on] : null);
  const said = LANES.map((f) => piecesOf(load ? load[f] : 0, f).toLowerCase()).join(', ');
  // What arrives green and when it ripens, then the Seconds Lorry's word on the rest.
  const [first, ...rest] = card ? lorryNotes(card) : green ? [`${FRUIT[green].plural} arrive green`] : [];
  const notes = [first, green ? `Ripe in ${ripeIn} nights` : '', ...rest].filter(Boolean);
  return (
    <article class="wc wc-lorry">
      <header class="wc-kind"><span>Lorry</span><span><b>Today</b>{card ? ` · ${card.name}` : ''}</span></header>
      <div class="wc-lt" role="img" aria-label={`Today's delivery${card ? ` (${card.name})` : ''}: ${said}`}>
        <span />
        {LANES.map((f) => <span class={`wc-lt-h ${laneClass(f)}`}><FruitSvg id={f} size={14} alt="" /></span>)}
        {load && [
          <span class="wc-lt-l on">{today ? 'Today' : `${on} stalls`}</span>,
          ...LANES.map((f) => <span class={cx('wc-lt-n', laneClass(f), 'on', !load[f] && 'nil')}>{load[f]}</span>),
        ]}
      </div>
      {notes.length > 0 && <footer class="wc-foot">{notes.join(' · ')}</footer>}
    </article>
  );
}

// ---------- a standing order, at the bid ----------

/** A standing order as the bid shows it: the client's picture, what it wants, the highest bid allowed and the stake.
 *  `held`: the winner's stake has been put down, so its coins lie on the card (PLAN-084). */
export function OrderTicket({ card, qty, due, day, ceiling, stake, held }: {
  card: OrderDef; qty: number; due: number; day: number; ceiling: number; stake: number; held?: boolean;
}) {
  const left = due - day;
  return (
    <article class="wc wc-order">
      <header class="wc-kind"><span>Standing order</span><span><b>{left <= 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : `Due in ${left} days`}</b>{` · Day ${due}`}</span></header>
      <div class="wc-body">
        <CardArt class="wc-sqpic" src={customerArt(card.name)} alt="" w={ART_SIZE.customer[0]} h={ART_SIZE.customer[1]} eager focus={customerFocus(card.name)} />
        <div class="wc-main">
          <b class="wc-ttl wc-ttl-o">{card.title}</b>
          <span class={`wc-rw ${laneClass(card.fruit)}`}><Pieces fruit={card.fruit} n={qty} label={piecesOf(qty, card.fruit)} /></span>
          <span class="wc-lab">{`${piecesOf(qty, card.fruit)} · Fresh or Okay`}</span>
        </div>
      </div>
      <div class="wc-stats">
        <div class="wc-stat"><b>{`$${ceiling}`}</b><span>Highest bid, each</span></div>
        <div class={cx('wc-stat', 'y', held && 'held')} data-a="order-stake"><b>{`$${stake}`}</b><span>{held ? 'Stake held' : 'Stake'}</span>{held && <i class="wc-coins" aria-hidden="true"><Coin size={16} /><Coin size={16} /><Coin size={16} /></i>}</div>
      </div>
      <footer class="wc-foot">Lowest bid wins · No favour card · No tips</footer>
    </article>
  );
}

// ---------- a customer, in the rush ----------

/**
 * A customer as the rush shows them: the heading, the picture, each fruit they came for today with its price tag, and
 * the legend. `now`: the fruit being served; the other rows are greyed. `order`: a standing order collected today
 * (it takes Fresh or Okay pieces at its bid, so its legend has no price steps). A line's `got`: the pieces handed
 * over so far; its `done`: the fruit has been bought (the row is ticked).
 */
export function CustomerWide({ who, lines, now, order }: { who: string; lines: (CardLine & { got?: number })[]; now?: FruitId; order?: boolean }) {
  const look = lookOf(who);
  const guest = !!GUEST_EVENT[who];
  const num = guest || order ? undefined : customerNumber(who);
  const pref = prefOf(who);
  const [w, h] = ART_SIZE[guest ? 'event' : 'customer'];
  const okay = order || acceptsStage(pref, 'okay');
  const soft = !order && acceptsStage(pref, 'notso');
  return (
    <article class={cx('wc', 'wc-cust', !order && prefClass(pref), guest && 'guest')}>
      <header class="wc-kind">
        <span>{num !== undefined ? <><b>{two(num)}</b>{' · Customer'}</> : order ? 'Standing order' : guest ? 'Guest' : 'Customer'}</span>
        <span>{order ? 'Due today' : PREF_INFO[pref].title}</span>
      </header>
      <div class="wc-body">
        <CardArt class="wc-custpic" src={guest ? guestArt(who) : customerArt(who)} alt="" w={w} h={h} eager focus={guest ? guestFocus(who) : customerFocus(who)} />
        <div class="wc-main">
          <b class="wc-ttl wc-ttl-c">{look.title}</b>
          {byLane(lines).map((x) => (
            <div class={cx('wc-rw', laneClass(x.fruit), now !== undefined && x.fruit !== now && 'later', x.done && 'done')}>
              <Pieces fruit={x.fruit} n={x.qty} label={piecesOf(x.qty, x.fruit)} got={x.got} />
              <b class="wc-tag">{`$${x.max}`}</b>
            </div>
          ))}
        </div>
      </div>
      {diceMode() && !order ? <div class="wc-leg" role="img" aria-label={PREF_DIE_WORDS[pref]}><i class="wc-lamp dice-sq dice-wide">{PREF_DIE[pref]}</i><span>dice</span></div> : <div class="wc-leg" role="img" aria-label={order ? 'Takes Fresh or Okay fruit at its price' : prefWords(pref)}>
        <i class="wc-lamp">F</i>
        <i class={cx('wc-lamp', !okay && 'off')}>O</i>{!order && <span class={okay ? '' : 'no'}>{`−$${OKAY_LESS}`}</span>}
        <i class={cx('wc-lamp', !soft && 'off')}>S</i>{!order && <span class={soft ? '' : 'no'}>{`−$${SOFT_LESS}`}</span>}
      </div>}
    </article>
  );
}

// ---------- the evening: the favour cards you hold ----------

/** When a favour card you hold is played, on its band as the evening shows it: the approved Evening board's words
 *  ("Play in the evening"). The printed card says it under "When to play" (cards.tsx FAVOUR_WHEN), and is unchanged. */
export const FAVOUR_BAND: Record<FavourDef['when'], string> = { ...FAVOUR_WHEN, evening: 'Play in the evening' };

/**
 * A favour card you hold, as the evening shows it. The whole card is one button: it opens the card, where it can be
 * played. `ready`: it can be played at this step, so the card says "Play" at its foot.
 */
export function FavourMini({ id, ready, bonus: on, onOpen, act = 'Play' }: { id: FavourId; ready?: boolean; onOpen: () => void; act?: string;
  /** PLAN-182: the holder owns an upgrade of the card's colour, so its bonus line counts. */
  bonus?: boolean }) {
  const d = FAVOURS[id];
  const bonus = favourBonusLine(id);
  return (
    <button type="button" class={cx('fav', ready && 'ready', favourColour(id) && `col-${favourColour(id)}`)} onClick={onOpen} aria-label={`Favour card: ${d.title}. ${FAVOUR_BAND[d.when]}. ${favourText(id)}${bonus ? ` ${bonus.needs}: ${bonus.text}` : ''}`}>
      <span class="fav-kind"><span>Favour</span><b>Secret</b></span>
      <CardArt class="fav-pic" src={favourArt(id)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} focus={favourFocus(id)} />
      <span class="fav-nm">{d.title}</span>
      <span class="fav-when">{FAVOUR_BAND[d.when]}</span>
      <span class="fav-tx">{favourText(id)}</span>
      {bonus && on && <span class="fav-bonus">{`Bonus: ${bonus.text}`}</span>}
      {ready && <span class="fav-play">{`${act} ${d.title}`}</span>}
    </button>
  );
}

/** A favour card you hold, on the shelf dock: a slip with the card's picture and name. Tap it to open the card. */
export function FavourChip({ id, usable, onOpen }: { id: FavourId; usable?: boolean; onOpen: () => void }) {
  const d = FAVOURS[id];
  return (
    <button type="button" class={cx('favchip', usable && 'usable')} onClick={onOpen} title={favourText(id)} aria-label={`Favour card: ${d.title}`}>
      <CardArt class="favchip-pic" src={favourArt(id)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} eager focus={favourFocus(id)} />
      <span>{d.title}</span>
    </button>
  );
}
