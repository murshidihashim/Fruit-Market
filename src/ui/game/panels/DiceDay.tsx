// Dice Market: the day's steps after buying, as one board under the Tomorrow strip and the line of the moment
// (PLAN-146, the approved "revision 4" drawings). The customers are the poster cards of the buying screens, in one row
// at one place from Offer to Settled; under each card lies a zone of one fixed height, and under the row what the step
// needs, down to the dock at the foot of the screen (the parts are in ../../diceSell.tsx):
//   Offer:   under each card the rivals' dice on it and your tray. You tap a die on your rack, the trays that can take
//            it light up, and a tap on one places it. Pass is final. Dock: your rack and Pass.
//   Price:   PLAN-145: under each card your dice there with the price of each and the total; under the row the price
//            book, one flip card for each fruit. Dock: Lock prices. (With `fruitPricing` off: the sheet of Dice Market
//            2.0, one total asking price for each customer, as it was.)
//   Rush:    every price turned over together (the Price each table), then the customers one at a time: under each card
//            the stalls' offers, then who sold, why the others lost, what was paid and the stars.
//   Settled: the day's standings and Continue.
// The stalls themselves are a sheet from the top bar's rank and cash (Game.tsx); no list of them lies on these screens.
// Everything drawn here comes from the game as this stall may see it (publicView): a rival's prices are not in it
// until the rush, and with hidden racks (PLAN-145) neither are a rival's dice that stand on no customer. Pure helpers
// are exported for tests.
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FRUITS, PREF_INFO, STAGE_WORD, lookOf, prefOf, stageAt, type FruitId, type Pref } from '../../../engine/data';
import {
  askOf, canTakeBackDie, diceFavourGain, ranking, rushSales, saleExtras, cardPrice, diceOrderCard, diceRules, freeDice, fruitPriceMax, fruitPricingOn, legalCustomers, maxAsk, minAsk, offerAt, orderDueToday, orderPlaced, placedBy, priceFruits, rackHidden, rowCustomers, shelfSize,
  validateAsks, validateFruitPrices,
  type Ask, type Customer, type FruitPrices, type GameState, type Placement, type PricedOffer, type RushCard, type RushReason,
} from '../../../engine/game';
import { customerArt, customerFocus, focusCss, guestArt, guestFocus } from '../../deckArt';
import { CardRow, PosterCard, posterLabel, posterLines, rowLines, type RowItem } from '../../dicePoster';
import { OrderLine, OrderPoster, OrderZone, orderFav, orderLabel, orderSettleWords } from '../../diceOrder';
import { DiceReward, hasStars, noRewardWords, rewardWords } from '../../diceReward';
import { useDiceRush } from '../../diceRushShown';
import {
  Dock, LaneZone, OfferZone, PriceTable, PriceZone, PricingLine, Quiet, RushProgress, SELL, dieWords, laneMode,
  rushExtras, sellSize, unitWords, type BoardOffer,
} from '../../diceSell';
import { fx } from '../../fx';
import { OfferedPiece, useOfferHand, type OfferHand } from '../../offerHand';
import { PREF_DIE } from '../../diceMode';
import { Swatch } from '../../ticket';
import { Gem, rackPieces } from '../../gem';
import { FruitSvg } from '../../fruitIcons';
import { TurnBar } from '../../diceTurns';
import { useMoreBelow } from '../moreBelow';
import type { GameController } from '../useGameController';
import '../../diceDay.css';
import { printCard } from '../../tabletop/printIndex';
import { CashTable, FruitTray, OfferDetails, PriceLeaves, Receipt, RushRack, fruitOnCard } from '../../portrait/Selling';

export { dieWords, rushExtras, unitWords };
export type { BoardOffer };

/** What a customer of each kind takes, as the lowest number a die may show, and in words. */
export const PREF_FROM: Record<Pref, string> = { premium: '3+', everyday: '2+', bargain: '1+' };
export const prefLine = (pref: Pref): string => `${PREF_INFO[pref].short} (dice showing ${pref === 'premium' ? '3 or more' : pref === 'everyday' ? '2 or more' : 'any number'})`;

/** The same in two words, for a card's head. */
export const PREF_SHORT: Record<Pref, string> = { premium: 'Fresh only', everyday: 'Fresh, Okay', bargain: 'Any die' };

/** Why the customer bought from the winner, in a few words. */
export const REASON_WORD: Record<RushReason, string> = {
  alone: 'the only offer', quantity: 'more dice', price: 'lower price', freshness: 'fresher dice', haggler: 'Haggler', order: 'turn priority',
};
/** The same from a losing stall's side. */
export const LOST_WORD: Record<RushReason, string> = {
  alone: '', quantity: '', price: 'asked more', freshness: 'older dice', haggler: 'no Haggler', order: 'turn priority',
};

/** PLAN-145: an offer with no die the customer may buy at the stall's prices. */
export const TOO_DEAR = 'too pricey';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
type Die = { fruit: FruitId; pos: number };
const fruitWord = (f: FruitId, n: number) => (n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase();
/** Dice by kind, in the fruits' order: "2 apples + 1 mango". */
export function diceByFruit(dice: Die[]): string {
  return FRUITS.map((f) => ({ f, n: dice.filter((d) => d.fruit === f).length })).filter((x) => x.n > 0).map((x) => `${x.n} ${fruitWord(x.f, x.n)}`).join(' + ');
}
/** More than one person plays on this phone (Pass & Play): everything on the shared board names its stall; nobody is "You". */
export const sharedPhone = (s: GameState): boolean => s.players.filter((p) => p.kind === 'human').length > 1;
/** `shared` (PLAN-167): a phone that more than one person plays on; online each phone is one person's. */
const who = (s: GameState, p: number, viewer: number, shared = sharedPhone(s)) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
const titleOf = (c: { name: string }) => lookOf(c.name).title;
/** PLAN-185: the short name a button can carry for a customer (or the order due today). */
function onlyName(s: GameState, id: number, order: Customer | null): string {
  const c = rowCustomers(s).find((x) => x.id === id) ?? (order && order.id === id ? order : null);
  return c ? (c.order ? 'your order' : titleOf(c)) : 'the lit tray';
}
/** PLAN-185 (UX review 21, 22): an order due today, as its holder places dice on it. */
export function orderDueWords(card: Customer, placed: number, qty: number): string {
  const f = card.original[0]?.fruit ?? card.wants[0]?.fruit;
  const stake = card.order?.stake ?? 0;
  const name = f ? FRUIT[f].name.toLowerCase() : 'die';
  const left = Math.max(0, qty - placed);
  if (!left) return `All ${qty} placed on your order. At the rush: $${qty * (card.order?.price ?? 0)}, your $${stake} stake back and a favour card.`;
  if (left === 1) return `${placed} of ${qty} on your order. One more ${name} returns your $${stake} stake and earns a favour card. You can still deliver short.`;
  return `Your order is the last card: ${placed} of ${qty} placed, ${left} to go. Short, and the $${stake} stake is lost.`;
}
/** How many pieces a card wants in all. */
export const cardPieces = (c: Customer): number => (c.original?.length ? c.original : c.wants).reduce((a, w) => a + w.qty, 0);

/** One stall's dice on a customer during the Offer and Price steps, in today's buying order. */
export function offersOn(s: GameState, customerId: number): BoardOffer[] {
  const all = (s.placements ?? []).filter((x) => x.customer === customerId);
  return s.order.filter((p) => all.some((x) => x.player === p)).map((p) => ({ player: p, dice: all.filter((x) => x.player === p).map(({ fruit, pos }) => ({ fruit, pos })) }));
}

/** The quick prices of a row on the price sheet: the least, about half, and the most (no repeats). */
export function quickAsks(min: number, max: number): number[] {
  return [...new Set([min, Math.max(min, Math.round(max / 2)), max])].filter((x) => x >= min && x <= max);
}

/** Each stall's day at the end of the rush: cash taken and stars won (PLAN-169: and favour cards won). */
export function rushTotals(s: GameState): { player: number; cash: number; vp: number; cards: number; fav: number }[] {
  const r = s.results;
  return s.order.map((p) => ({
    player: p, cash: r?.income[p] ?? 0,
    vp: (r?.rush ?? []).reduce((a, c) => a + (c.winner === p ? c.vpAwarded : 0), 0) + (r?.order?.holder === p ? r.order.vpAwarded ?? 0 : 0),
    cards: (r?.rush ?? []).filter((c) => c.winner === p && c.complete).length + (r?.order?.holder === p && r.order.short === 0 ? 1 : 0),
    fav: (r?.favours ?? []).filter((x) => x.player === p).length,
  }));
}

function CustFace({ name, guest, size }: { name: string; guest?: boolean; size: number }) {
  const src = guest ? guestArt(name) : customerArt(name);
  return (
    <span class="dd-face" style={`--s:${size}px`} aria-hidden="true">
      {src && <img src={src} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(guest ? guestFocus(name) : customerFocus(name)) }} />}
    </span>
  );
}

/** What a card says under its offers once its customer has been settled in the rush. */
export function rushLineOf(s: GameState, r: RushCard, viewer: number, shared = sharedPhone(s)): string {
  if (r.winner === null) return 'No offer. The customer left.';
  const name = who(s, r.winner, viewer, shared);
  const paid = `$${r.paid}${r.juice ? ` + $${r.juice} juice` : ''}${r.premium ? ` + $${r.premium} Premium Display` : ''}${r.stand ? ` + $${r.stand} Specialty Stand` : ''}${r.taste ? ` + $${r.taste} Taste Test` : ''}`;
  const reason = r.reason && r.reason !== 'alone' ? ` (${REASON_WORD[r.reason]})` : '';
  const gain = hasStars(s) ? plural(r.vpAwarded, 'star') : rewardWords(s, 0);
  const got = r.complete ? `whole card: ${gain}` : `part order: ${noRewardWords(s)}`;
  const back = r.offers.length > 1 || r.offers.some((o) => o.out?.length);
  // PLAN-150 (the pooled rule): the customer bought from several stalls; the one that sold the most keeps the card.
  const also = (r.sales ?? []).filter((x) => x.player !== r.winner);
  if (r.sales) {
    const rest = also.map((x) => `${who(s, x.player, viewer, shared)} $${x.paid + saleExtras(x)}`).join(', ');
    const keeps = r.complete ? `keeps the card: ${gain}` : `part order: ${noRewardWords(s)}`;
    return `${name} sold ${plural(r.offers.find((o) => o.player === r.winner)?.sold?.length ?? 0, 'die', 'dice')} for ${paid}${reason}${rest ? ` · also sold: ${rest}` : ''} · ${keeps}`;
  }
  return `${name} sold for ${paid}${reason} · ${got}${back ? ' · other dice go back' : ''}`;
}

/** My dice on a customer, drawn small (the price sheet and its spoken name). */
function MyDice({ dice }: { dice: Placement[] }) {
  return <span class="dd-my-dice" aria-hidden="true">{dice.map((d) => <Gem f={d.fruit} pos={d.pos} size={22} />)}</span>;
}

/** The Price step's private sheet: one row for each customer this stall offered to. */
function PriceSheet({ s, viewer, shared, onConfirm }: { s: GameState; viewer: number; /** A shared phone: the sheet names whose it is. */ shared: boolean; onConfirm: (asks: Ask[]) => void }) {
  const rows = rowCustomers(s).filter((c) => placedBy(s, viewer, c.id).length > 0);
  const min = minAsk(s);
  const [prices, setPrices] = useState<Record<number, number>>(() => Object.fromEntries(rows.map((c) => [c.id, maxAsk(s, viewer, c.id)])));
  const asks: Ask[] = rows.map((c) => ({ customer: c.id, price: prices[c.id] ?? maxAsk(s, viewer, c.id) }));
  const why = validateAsks(s, viewer, asks);
  const total = asks.reduce((a, x) => a + x.price, 0);
  // A row out of sight below must not be missed: while the list can still be scrolled down, a mark says so.
  const { list, below, measure } = useMoreBelow(String(rows.length));
  const set = (id: number, v: number, max: number) => { fx.tap(); setPrices((p) => ({ ...p, [id]: Math.max(min, Math.min(max, v)) })); };
  return (
    <div class={`dd-sheet ${rows.length > 2 ? 'tight' : ''}`} role="group" aria-label="Your asking prices, secret until every stall has set theirs">
      <div class="dd-sheet-hd">
        <b class="tk-label">{shared ? `${s.players[viewer]?.name}: your asking prices` : 'Your asking prices'}</b>
        <span>{rows.length > 2 ? `One total price for each of your ${rows.length} customers. Secret until all are in.` : 'One total price per customer. Secret until all are in. Most dice wins, then the lowest price.'}</span>
      </div>
      <div class="dd-rows-box">
      <div class="dd-rows" ref={list} onScroll={measure}>
        {rows.map((c) => {
          const mine = placedBy(s, viewer, c.id);
          const max = maxAsk(s, viewer, c.id);
          const v = prices[c.id] ?? max;
          const of = cardPieces(c);
          const whole = mine.length === of;
          const rivals = offersOn(s, c.id).filter((o) => o.player !== viewer);
          const most = Math.max(0, ...rivals.map((o) => o.dice.length));
          const rivalsLine = rivals.length
            ? `${rivals.map((o) => `${s.players[o.player]?.name}: ${plural(o.dice.length, 'die', 'dice')}`).join(', ')}${most > mine.length ? ' · more dice than you: you cannot win this one' : most === mine.length ? ' · level on dice: the lowest price wins' : ' · you have the most dice'}`
            : 'No rival offer';
          return (
            <div class="dd-row" data-a={`dd-row-${c.id}`}>
              <span class="dd-row-who">
                <CustFace name={c.name} guest={c.guest} size={34} />
                <span class="dd-id">
                  <span class="dd-name">{titleOf(c)}</span>
                  <span class="dd-sub">{whole ? <>Whole card <b class="dd-vp won"><DiceReward s={s} vp={c.vp ?? 0} /></b></> : `${mine.length} of ${of} · cash only`}</span>
                </span>
                <MyDice dice={mine} />
              </span>
              <span class="dd-row-rivals">{rivalsLine}</span>
              <span class="dd-row-set">
                <span class="dd-quick">
                  {quickAsks(min, max).map((q) => (
                    <button type="button" class={`dd-q ${q === v ? 'on' : ''}`} aria-pressed={q === v} aria-label={`Ask ${titleOf(c)} $${q}${q === max ? ', the most' : q === min ? ', the least' : ''}`}
                      onClick={() => set(c.id, q, max)}>${q}{q === max ? <small>max</small> : q === min ? <small>min</small> : null}</button>
                  ))}
                </span>
                <span class="dd-step" role="group" aria-label={`Asking price for ${titleOf(c)}: $${v}, from $${min} to $${max}`}>
                  <button type="button" class="dd-pm" aria-label={`$1 less for ${titleOf(c)}`} disabled={v <= min} onClick={() => set(c.id, v - 1, max)}>−</button>
                  <b class="dd-price" data-a={`dd-price-${c.id}`} aria-live="polite">${v}</b>
                  <button type="button" class="dd-pm" aria-label={`$1 more for ${titleOf(c)}`} disabled={v >= max} onClick={() => set(c.id, v + 1, max)}>+</button>
                </span>
              </span>
            </div>
          );
        })}
      </div>
      {below && <span class="dd-more" data-a="dd-more" aria-hidden="true">▼ more below</span>}
      </div>
      <button type="button" class="btn primary big dd-go" data-a="dd-confirm" disabled={!!why} title={why ?? undefined}
        onClick={(e) => { e.stopPropagation(); fx.card(); onConfirm(asks); }}>
        Lock prices <small class="dd-go-sub">{plural(rows.length, 'customer')} · asking ${total} in all</small>
      </button>
    </div>
  );
}

// ---------- PLAN-145: one price for each fruit ----------

/** Where the price panel starts: each fruit at the lowest price among the customers this stall placed it on, so no
 *  die is too dear for anyone until the stall chooses to ask more. */
export function startPrices(s: GameState, p: number): FruitPrices {
  const out: FruitPrices = {};
  const row = rowCustomers(s);
  for (const f of priceFruits(s, p)) {
    let low = fruitPriceMax(s, p, f);
    for (const x of placedBy(s, p)) {
      const c = x.fruit === f ? row.find((y) => y.id === x.customer) : undefined;
      if (c) low = Math.min(low, cardPrice(s, c, f));
    }
    out[f] = Math.max(minAsk(s), low);
  }
  return out;
}

/** One customer on the price panel: what this stall's offer to them comes to at the prices on the dials. */
export interface PriceLine {
  id: number; name: string; offer: PricedOffer;
  /** "2 apples + 1 mango" (the dice the customer may buy; empty when none). */
  dice: string;
  /** 'whole': fills the card (cash, stars and the card); 'part': cash only; 'none': every die is too dear. */
  state: 'whole' | 'part' | 'none';
  /** With no die too dear the offer would fill the card, and at these prices it does not. */
  fell: boolean;
  /** One sentence for each fruit that is too dear here: "Apples too dear for Gopal (pays $4): 2 dice come back". */
  dear: string[];
  /** The line as it is read out: "Mei Ling · 2 apples + 1 mango · $15". */
  text: string;
}

export function priceLines(s: GameState, p: number, prices: FruitPrices): PriceLine[] {
  const none: FruitPrices = Object.fromEntries(FRUITS.map((f) => [f, minAsk(s)]));
  return rowCustomers(s).filter((c) => placedBy(s, p, c.id).length > 0).map((c) => {
    const offer = offerAt(s, p, c.id, prices);
    const name = titleOf(c);
    const state = offer.dice.length === 0 ? 'none' as const : offer.complete ? 'whole' as const : 'part' as const;
    const dear = FRUITS.filter((f) => offer.out.some((d) => d.fruit === f)).map((f) => {
      const n = offer.out.filter((d) => d.fruit === f).length;
      return `${FRUIT[f].plural} too pricey for ${name} (pays $${cardPrice(s, c, f)}): ${n === 1 ? '1 die comes back' : `${n} dice come back`}`;
    });
    const dice = diceByFruit(offer.dice);
    return {
      id: c.id, name, offer, dice, state, dear, fell: state !== 'whole' && offerAt(s, p, c.id, none).complete,
      text: state === 'none' ? `${name} · no offer` : `${name} · ${dice} · $${offer.ask}`,
    };
  });
}

/** PLAN-185 (UX review 10, 11, 25, 26): one fruit in the Price step, as the contest stands: what each customer this
 *  stall placed it on pays at most and how many of its dice they would take at `price`, the rivals' dice of that
 *  fruit on those cards (never a price), and the places they fight for. */
export interface PriceContest {
  fruit: FruitId; price: number;
  rows: { name: string; max: number; mine: number; ok: number; pay: number }[];
  rivals: { name: string; n: number }[];
  /** Dice of this fruit offered by every stall on those cards, and the places those cards want. */
  offered: number; places: number;
  /** "Coach Aiman won't buy at $8: 1 apple returns to your rack." */
  dear: string[];
}
export function priceContest(s: GameState, p: number, f: FruitId, price: number): PriceContest {
  const row = rowCustomers(s);
  const rows: PriceContest['rows'] = [];
  const rivals = new Map<number, number>();
  let offered = 0, places = 0;
  const dear: string[] = [];
  for (const c of row) {
    const mine = placedBy(s, p, c.id).filter((x) => x.fruit === f).length;
    if (!mine) continue;
    const max = cardPrice(s, c, f);
    const ok = price <= max ? mine : 0;
    rows.push({ name: titleOf(c), max, mine, ok, pay: ok * price });
    if (!ok) dear.push(`${titleOf(c)} won't buy at $${price}: ${mine === 1 ? `1 ${FRUIT[f].name.toLowerCase()} returns` : `${mine} ${FRUIT[f].plural.toLowerCase()} return`} to your rack.`);
    places += (c.original?.length ? c.original : c.wants).filter((w) => w.fruit === f).reduce((a, w) => a + w.qty, 0);
    for (const o of offersOn(s, c.id)) {
      const n = o.dice.filter((d) => d.fruit === f).length;
      offered += n;
      if (o.player !== p && n) rivals.set(o.player, (rivals.get(o.player) ?? 0) + n);
    }
  }
  return {
    fruit: f, price, rows, offered, places, dear,
    rivals: [...rivals].map(([q, n]) => ({ name: s.players[q]?.name ?? 'A stall', n })),
  };
}

/** PLAN-185 (UX review 10 to 12, 25, 26): under the price book, each fruit's contest at the price on its dial. A
 *  possible receipt, never a sale: other stalls may still sell lower. */
export function PriceContests({ s, viewer, prices, locked }: { s: GameState; viewer: number; prices: FruitPrices; locked: boolean }) {
  const list = priceFruits(s, viewer).map((f) => priceContest(s, viewer, f, prices[f] ?? minAsk(s)));
  if (!list.length) return null;
  return (
    <div class="sl-contest" data-a="dd-contest" role="group" aria-label="How each of your prices stands">
      {list.map((k) => {
        const word = k.offered === 1 ? FRUIT[k.fruit].name.toLowerCase() : FRUIT[k.fruit].plural.toLowerCase();
        return (
          <section class={`sl-ct ${k.fruit}`} data-a={`dd-ct-${k.fruit}`}>
            <b class="sl-ct-hd"><FruitSvg id={k.fruit} size={14} alt="" /><span>{FRUIT[k.fruit].name} at ${k.price}{locked ? ' · locked' : ''}</span>
              <em>{`${k.offered} ${word} for ${plural(k.places, 'place')}`}</em></b>
            {k.rows.map((r) => (
              <span class={`sl-ct-r ${r.ok ? '' : 'dear'}`}>
                <span>{r.name} · up to ${r.max}</span>
                <b>{r.ok ? `${r.ok} eligible · $${r.pay}` : 'over limit · $0'}</b>
              </span>
            ))}
            <small>{k.rivals.length ? `${k.rivals.map((r) => `${r.name} ${r.n}`).join(' · ')} offered. Their prices are secret.` : 'No rival offers this fruit.'}</small>
            {k.dear.map((d) => <small class="sl-ct-over" role="note">{d}</small>)}
          </section>
        );
      })}
    </div>
  );
}

const COUNT_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/** PLAN-186 (the owner's UX mockups): a rival's dice of one fruit on the cards this stall offered it to, in words that
 *  give their numbers and never a price ("two at 2", "one at 3 and one at 2"). */
export function rivalDiceWords(s: GameState, p: number, rival: number, f: FruitId): string {
  const pos = new Map<number, number>();
  for (const c of rowCustomers(s)) {
    if (!placedBy(s, p, c.id).some((x) => x.fruit === f)) continue;
    for (const x of placedBy(s, rival, c.id)) if (x.fruit === f) pos.set(x.pos, (pos.get(x.pos) ?? 0) + 1);
  }
  return [...pos].sort((a, b) => a[0] - b[0]).map(([at, n]) => `${COUNT_WORD[n] ?? n} at ${at + 1}`).join(' and ');
}

/** The hint under one fruit of the price book: what goes wrong at this price (red), the contest for its places, or that
 *  every die of it qualifies (green). */
export function contestHint(k: PriceContest, locked: boolean): { text: string; tone: 'tip' | 'good' | 'bad' } {
  if (k.dear.length) return { text: k.dear.join(' '), tone: 'bad' };
  const word = (n: number) => (n === 1 ? FRUIT[k.fruit].name.toLowerCase() : FRUIT[k.fruit].plural.toLowerCase());
  if (k.rivals.length) return { text: `${k.offered} ${word(k.offered)} offered for ${plural(k.places, 'place')}. ${locked ? 'Waiting for the reveal.' : 'Other prices are secret.'}`, tone: 'tip' };
  const mine = k.rows.reduce((a, r) => a + r.mine, 0);
  return { text: `${mine === 1 ? `Your ${word(1)} qualifies` : `${mine === 2 ? 'Both' : `All ${COUNT_WORD[mine] ?? mine}`} ${word(mine)} qualify`}. ${locked ? 'Waiting for the reveal.' : 'Other stalls may still beat your price.'}`, tone: 'good' };
}

/**
 * PLAN-186 (the owner's UX mockups): the price book of the Price step. A dark band, "Your price book / Secret", then for
 * each fruit this stall offered: its name with − $5 + (or "$5 / Locked"), what each customer it stands on pays at most
 * and what they would take at that price, each rival's dice of that fruit there (never a price), and a hint.
 */
export function PriceBook({ s, viewer, shared, mine, prices, onSet }: {
  s: GameState; viewer: number; shared: boolean; mine: FruitId[]; prices: FruitPrices; onSet?: (f: FruitId, v: number) => void;
}) {
  const min = minAsk(s);
  const shown = FRUITS.filter((f) => mine.includes(f));
  return (
    <div class="sl-pb" data-a="dd-contest" role="group" aria-label={`${shared ? `${s.players[viewer]?.name}: your` : 'Your'} prices, secret until every stall has set theirs`}>
      <div class="sl-pb-hd"><b>{shared ? `${s.players[viewer]?.name}'s price book` : 'Your price book'}</b><i>/</i><b>Secret</b></div>
      {shown.map((f) => {
        const v = prices[f] ?? min;
        const max = fruitPriceMax(s, viewer, f);
        const k = priceContest(s, viewer, f, v);
        const word = FRUIT[f].plural.toLowerCase();
        const hint = contestHint(k, !onSet);
        const rivals = [...new Set(rowCustomers(s).flatMap((c) => (placedBy(s, viewer, c.id).some((x) => x.fruit === f) ? offersOn(s, c.id).filter((o) => o.player !== viewer && o.dice.some((d) => d.fruit === f)).map((o) => o.player) : [])))];
        return (
          <section class={`sl-pb-f ${f}`} data-a={`dd-ct-${f}`}>
            <div class="sl-pb-row" data-a={`dd-dial-${f}`}>
              <b class="sl-pb-name">{(k.rows.reduce((a, r) => a + r.mine, 0) === 1 ? FRUIT[f].name : FRUIT[f].plural)}</b>
              {onSet
                ? (
                  <span class="sl-pb-btns" role="group" aria-label={`Price for each of your ${word}: $${v}, from $${min} to $${max}`}>
                    <button type="button" data-a={`dd-less-${f}`} aria-label={`$1 less for ${word}`} disabled={v <= min} onClick={(e) => { e.stopPropagation(); onSet(f, v - 1); }}>−</button>
                    <b data-a={`dd-unit-${f}`} aria-live="polite">${v}</b>
                    <button type="button" data-a={`dd-more-${f}`} aria-label={`$1 more for ${word}`} disabled={v >= max} onClick={(e) => { e.stopPropagation(); onSet(f, v + 1); }}>+</button>
                  </span>
                )
                : <span class="sl-pb-lock" data-a={`dd-unit-${f}`}>${v}<i>/</i>Locked</span>}
            </div>
            {k.rows.map((r) => (
              <div class={`sl-pb-r ${r.ok ? '' : 'dear'}`}>
                <span>{r.name} · max ${r.max}</span>
                <b>{r.ok ? `${r.ok} eligible · $${r.pay}` : 'Over limit · $0'}</b>
              </div>
            ))}
            {rivals.map((q) => (
              <div class="sl-pb-r riv">
                <span>{s.players[q]?.name ?? 'A stall'} · {rivalDiceWords(s, viewer, q, f)}</span>
                <b>{k.rivals.find((x) => x.name === (s.players[q]?.name ?? 'A stall'))?.n ?? 0} offered</b>
              </div>
            ))}
            <div class={`sl-hint ${hint.tone}`} role={hint.tone === 'bad' ? 'note' : undefined}>{hint.text}</div>
          </section>
        );
      })}
    </div>
  );
}

/** PLAN-186 (the owner's UX mockups): what a stall took from one sale, everything on top included. */
const saleTake = (x: { paid: number; juice: number; premium: number; stand?: number; taste?: number }): number => x.paid + x.juice + x.premium + (x.stand ?? 0) + (x.taste ?? 0);

/** PLAN-186: a settled customer's cell under its card: who keeps the card and what each stall that sold took
 *  ("ROSA +$5"), or "No sale". */
export function SettledCell({ s, viewer, shared, r }: { s: GameState; viewer: number; shared: boolean; r: RushCard }) {
  const sales = rushSales(r);
  const name = (p: number) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
  const pricey = r.offers.filter((o) => (o.out?.length ?? 0) > 0).map((o) => name(o.player));
  const said = `${sales.length ? sales.map((x) => `${name(x.player)} +$${saleTake(x)}`).join(', ') : 'No sale'}${pricey.length ? `. Too pricey for this customer, back on the rack: ${pricey.join(', ')}` : ''}`;
  return (
    <div class={`sl-won ${sales.length ? '' : 'none'} ${sales.some((x) => x.player === viewer) ? 'me' : ''}`} data-a={r.winner !== null ? `dd-res-${r.customerId}` : undefined} role="img" aria-label={`${lookOf(r.name).title}: ${said}`}>
      {sales.length
        ? <>{sales.map((x, i) => (i === 0 ? <b>{name(x.player)} +${saleTake(x)}</b> : <small>{name(x.player)} +${saleTake(x)}</small>))}</>
        : <b>No sale</b>}
      {pricey.map((n) => <small class="sl-won-out">{n}: too pricey</small>)}
    </div>
  );
}

/** PLAN-186 (the owner's UX mockups): the customer being settled now, under the row: each stall's dice and price,
 *  the stall that sold first. */
export function RushNow({ s, viewer, shared, r }: { s: GameState; viewer: number; shared: boolean; r: RushCard }) {
  const cu = rowCustomers(s).find((x) => x.id === r.customerId);
  const wants = cu ? (cu.original?.length ? cu.original : cu.wants) : [];
  const pref = cu ? cu.pref ?? prefOf(cu.name) : undefined;
  const name = (p: number) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
  return (
    <div class="sl-now-p" data-a="dd-now" role="group" aria-label={`Settling ${lookOf(r.name).title}`}>
      <b class="sl-now-name">{lookOf(r.name).title}</b>
      {wants.length > 0 && <div class="sl-pb-r"><span>{wants.map((w) => `${w.qty} ${fruitWord(w.fruit, w.qty)}`).join(' and ')}{pref ? ` · ${PREF_DIE[pref]}` : ''}</span><b>{wants.map((w) => `up to $${cu ? cardPrice(s, cu, w.fruit) : 0}`).filter((x, i, a) => a.indexOf(x) === i).join(' · ')}</b></div>}
      {r.offers.map((o) => {
        const sold = rushSales(r).find((x) => x.player === o.player);
        const unit = o.unit ? Object.values(o.unit)[0] : undefined;
        return (
          <div class={`sl-now-r ${sold ? 'won' : ''}`} data-a={`dd-now-${o.player}`}>
            <span class="sl-now-who"><Swatch p={o.player} who={s.players[o.player]?.avatar} look={s.players[o.player]?.look} size={30} /><b>{name(o.player)}</b></span>
            <span class="sl-now-d">{[...o.dice, ...(o.out ?? [])].map((d) => <Gem f={d.fruit} pos={d.pos} size={24} />)}</span>
            <b class="sl-now-p-ask">{unit !== undefined ? `$${unit}` : `$${o.ask}`}</b>
          </div>
        );
      })}
      {!r.offers.length && <div class="sl-hint">Nobody offered. The customer leaves.</div>}
      {r.offers.length > 0 && <div class={`sl-hint ${rushSales(r).some((x) => x.player === viewer) ? 'good' : r.offers.some((o) => o.player === viewer) ? 'bad' : ''}`}>{rushLineOf(s, r, viewer, shared)}</div>}
    </div>
  );
}

/** PLAN-186 (the owner's UX mockups): the day settled, under the row: why your dice came back (or what sold), the
 *  customer cards won today, your sales and cash on a green band, and every other stall's cash in one line. */
export function RushSummary({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  const rush = s.results?.rush ?? [];
  const human = s.players[viewer]?.kind === 'human' && !(shared && s.players.filter((p) => p.kind === 'human').length > 1);
  const notes = human ? [...rushNotes(s, viewer)].sort((a, b) => Number(b.includes('came back')) - Number(a.includes('came back'))) : [];
  const income = s.results?.income[viewer] ?? 0;
  const name = (p: number) => (p === viewer && !shared ? 'You' : s.players[p]?.name ?? 'A stall');
  const won = rush.filter((r) => r.complete && r.winner !== null);
  const reward = (vp: number) => s.config.r7 && s.day === s.config.days ? 'Card' : (hasStars(s) ? `+${plural(vp, 'star')}` : `+${diceFavourGain(s.config, false)} favour`);
  const tone = notes.length ? 'bad' : income > 0 ? 'good' : 'tip';
  const first = notes[0] ?? (income > 0 ? `You sold $${income} today.` : 'You sold nothing today.');
  return (
    <div class="sl-sum" data-a="dd-mine">
      {human && <div class={`sl-hint ${tone}`} role="note">{first}{notes.length > 1 && <small>{notes.slice(1).join(' ')}</small>}</div>}
      <div class="sl-pb-hd sl-sum-hd"><b>Customer cards</b></div>
      {won.length
        ? won.map((r) => {
          const sale = rushSales(r)[0];
          const of = (rowCustomers(s).find((x) => x.id === r.customerId)?.original ?? []).reduce((a, w) => a + w.qty, 0) || sale?.dice.length || 0;
          return <div class="sl-pb-r"><span>{name(r.winner!)} · {sale?.dice.length ?? 0} of {of} at {lookOf(r.name).title.split(' ').slice(-1)[0]}</span><b>{reward(r.vpAwarded)}</b></div>;
        })
        : <div class="sl-pb-r"><span>No card was filled today</span><b>–</b></div>}
      {human && <div class="sl-sum-cash" data-a={`dd-tot-${viewer}`}><b>Your sales ${income}</b><i>/</i><b>Cash ${s.players[viewer]?.cash ?? 0}</b></div>}
      <div class="sl-sum-tot" role="list" aria-label="Every stall's cash">
        {ranking(s).filter((p) => !(human && p === viewer)).map((p, i) => <>{i > 0 && <i aria-hidden="true">·</i>}<span role="listitem" data-a={`dd-tot-${p}`}>{name(p)} ${s.players[p]?.cash ?? 0}</span></>)}
      </div>
    </div>
  );
}

/** PLAN-185 (UX review 13, 14): why this stall's dice came back from each customer of the rush, in words that name the
 *  stall that sold instead and the reason ("Rosa matched your $5. Haggler wins the tie."), and the card's keeper. */
export function rushNotes(s: GameState, viewer: number): string[] {
  const out: string[] = [];
  for (const r of s.results?.rush ?? []) {
    const mine = r.offers.find((o) => o.player === viewer);
    if (!mine) continue;
    const name = lookOf(r.name).title;
    const back = mine.dice.length - (mine.sold?.length ?? (mine.won ? mine.dice.length : 0));
    for (const d of mine.out ?? []) {
      const card = s.results?.lines.find((l) => l.customerId === r.customerId && l.fruit === d.fruit)?.max;
      out.push(`Your ${FRUIT[d.fruit].name.toLowerCase()} was above ${name}'s ${card ? `$${card}` : 'price'}: it came back.`);
    }
    if (back > 0) {
      const f = mine.dice.find((d) => !mine.sold?.some((x) => x.fruit === d.fruit && x.pos === d.pos))?.fruit ?? mine.dice[0]?.fruit;
      const what = f ? (back === 1 ? `Your ${FRUIT[f].name.toLowerCase()}` : `${back} of your ${FRUIT[f].plural.toLowerCase()}`) : `${back} dice`;
      const sellers = (r.sales ?? []).filter((x) => x.player !== viewer).map((x) => s.players[x.player]?.name ?? 'A stall');
      const by = sellers.length ? sellers.join(' and ') : 'another stall';
      const ask = f ? mine.unit?.[f] : undefined;
      const why = mine.why === 'price' ? `${by} sold cheaper${ask ? ` than your $${ask}` : ''}.`
        : mine.why === 'haggler' ? `${by} matched your ${ask ? `$${ask}` : 'price'}. Haggler wins the tie.`
          : mine.why === 'freshness' ? `${by} matched your ${ask ? `$${ask}` : 'price'} with fresher dice.`
            : mine.why === 'order' ? `Level on price and freshness: ${by} sold first by ${s.config.r7 ? 'Offer' : 'buying'} order.`
              : `${by} filled the card first.`;
      out.push(`${what} came back from ${name}. ${why}`);
    }
    if (r.complete && r.winner !== null && r.winner !== viewer && (mine.sold?.length ?? 0) > 0) {
      out.push(`${s.players[r.winner]?.name ?? 'A stall'} sold ${name} the most dice and keeps the card.`);
    }
  }
  return out;
}
/** PLAN-185 (UX review 14): this stall's day in one line, then why any of its dice came back. */
export function MyRush({ s, viewer, shared }: { s: GameState; viewer: number; shared: boolean }) {
  if (shared && s.players.filter((p) => p.kind === 'human').length > 1) return null;
  const notes = rushNotes(s, viewer);
  const income = s.results?.income[viewer] ?? 0;
  return (
    <div class="sl-mine" data-a="dd-mine" role="note">
      <b class="sl-mine-hd">{`Your sales $${income} · cash $${s.players[viewer]?.cash ?? 0}`}</b>
      {notes.map((n) => <small>{n}</small>)}
    </div>
  );
}

/** What a customer's line says of the rivals there: how many dice each has placed (never a price), and how this
 *  stall's offer stands against them. `mine`: the dice this stall's offer counts. */
export function rivalsLine(s: GameState, viewer: number, customerId: number, mine: number): string {
  const rivals = offersOn(s, customerId).filter((o) => o.player !== viewer);
  if (!rivals.length) return 'No rival offer';
  const most = Math.max(0, ...rivals.map((o) => o.dice.length));
  const stand = mine === 0 ? '' : most > mine ? ' · more dice than you: you cannot win this one' : most === mine ? ' · level on dice: the lowest price wins' : ' · you have the most dice';
  return `${rivals.map((o) => `${s.players[o.player]?.name}: ${plural(o.dice.length, 'die', 'dice')}`).join(', ')}${stand}`;
}

/** What the line over the board says: the step, and whose move it is. */
export function stepLine(s: GameState, viewer: number, myTurn: boolean, shared: boolean): { step: string; text: string } {
  const active = s.phase === 'stall' ? s.order[s.offerTurn ?? -1] : -1;
  const name = (p: number) => s.players[p]?.name ?? 'A stall';
  if (s.phase === 'stall') {
    // PLAN-186 (the owner's UX mockups): short lines, right-aligned in the step bar
    if (myTurn) {
      const placed = placedBy(s, viewer).length;
      const left = rackPieces(freeDice(s, viewer)).length;
      if (placed) return { step: 'Offer', text: `${placed} placed · ${left} on rack` };
      if (orderDueToday(s)?.holder === viewer) return { step: 'Offer', text: 'Order due today' };
      const first = (s.offerTurn ?? 0) === 0 || s.order.slice(0, s.offerTurn ?? 0).every((p) => p === viewer);
      return { step: 'Offer', text: shared ? `${name(viewer)} offers` : first ? 'You offer first' : 'Your turn to offer' };
    }
    // (your own turn is about to be handed to you: the board is still showing the last move)
    if (active === viewer && !shared) return { step: 'Offer', text: 'Your turn next' };
    return { step: 'Offer', text: active >= 0 ? `${name(active)} is placing` : 'Placing dice' };
  }
  if (s.phase === 'bid') {
    const left = s.order.filter((p) => s.asks?.[p] === null);
    if (myTurn) return { step: 'Price', text: fruitPricingOn(s.config) ? 'One secret price per fruit' : 'One secret price per customer' };
    if (s.asks?.[viewer] && left.length && !shared) return { step: 'Price', text: 'Your prices are locked' };
    return { step: 'Price', text: left.length ? `Waiting for ${left.map(name).join(', ')}` : 'Every price is in' };
  }
  return { step: 'Rush', text: 'Most dice wins, then the lowest price' };
}

/** The line of the moment on the selling screens: the step, whose move it is, and in the rush which customer is being
 *  settled (`at`: how far the rush has been shown; null once all of it has). */
export function sellLine(s: GameState, viewer: number, myTurn: boolean, shared: boolean, at: number | null): { step: string; text: string } {
  if (s.phase !== 'reveal') return stepLine(s, viewer, myTurn, shared);
  const n = s.results?.rush?.length ?? 0;
  if (at !== null && at > n) return { step: 'Rush', text: 'The standing order' };
  return { step: 'Rush', text: at === null ? `All ${plural(n, 'customer')} settled` : at === 0 ? 'Every price is turned over' : `Customer ${at} of ${n}` };
}

/** How many dice stand side by side on a rack `wide` px wide (each die's button is 44px and never narrower). */
export const rackPerRow = (wide: number): number => Math.max(4, Math.floor((wide - 36) / 45));

/** With room to spare the rack stands on two rails with larger dice: how many places a rail has (0: one rail, as on a
 *  short screen, or a rack too long for two rails of 58px places). */
export function rackTwoRails(roomy: boolean, slots: number, wide: number): number {
  const per = Math.ceil(slots / 2);
  return roomy && slots > 4 && per * 58 <= wide - 12 ? per : 0;
}

/** PLAN-185 (UX review 08): what happens after this stall's Done (the next stall offers, or prices come). */
function doneNext(s: GameState, viewer: number): string {
  const turn = s.offerTurn ?? -1;
  return s.order.slice(turn + 1).some((p) => p !== viewer && !s.offerPassed?.[p]) ? 'Other stalls offer next' : 'Prices come next';
}

/** PLAN-186 (the owner's UX mockups): "Keep both fruits": keeping the dice still on the rack, in words. */
function keepWords(n: number): string {
  return n === 1 ? 'Keep my fruit' : n === 2 ? 'Keep both fruits' : 'Keep my fruits';
}

/** PLAN-185 (UX review 09): why offering nothing costs something: the first die a customer would take, and what it
 *  shows tomorrow if it stays on the rack. */
function emptyWords(s: GameState, viewer: number): string {
  for (const d of rackPieces(freeDice(s, viewer))) {
    if (stageAt(d.f, d.pos) === 'unripe') continue;
    const takers = legalCustomers(s, viewer, d.f, d.pos);
    if (!takers.length) continue;
    const who = rowCustomers(s).find((c) => c.id === takers[0]);
    const name = who ? titleOf(who) : 'A customer';
    const others = takers.length > 1 ? ` (and ${plural(takers.length - 1, 'other')})` : '';
    const tonight = d.pos === 0 ? 'it spoils tonight' : `it drops to ${d.pos} tonight`;
    return `${name}${others} ${takers.length > 1 ? 'accept' : 'accepts'} your ${FRUIT[d.f].name.toLowerCase()}. Keeping it means ${tonight}.`;
  }
  return 'No customer takes your dice today. They stay on your rack.';
}

/** PLAN-186 (the owner's UX mockups): the hint over the Offer order, a whole sentence on what to do next or what just
 *  happened ('good': a die was just placed). */
export function offerHint(s: GameState, viewer: number, myTurn: boolean, sel: { f: FruitId; pos: number } | null, legal: number[], order: Customer | null, orderWords: string): { text: string; tone: 'tip' | 'good' | 'bad' } | null {
  const name = (id: number) => (order && order.id === id ? order.name : titleOf(rowCustomers(s).find((x) => x.id === id) ?? { name: '' }));
  const mine = placedBy(s, viewer);
  const last = mine[mine.length - 1];
  const rack = rackPieces(freeDice(s, viewer));
  const green = rack.filter((d) => stageAt(d.f, d.pos) === 'unripe');
  const greenWords = green.length ? ` Your ${green.length > 1 ? 'mangoes are' : 'mango is'} still green.` : '';
  const dieName = (f: FruitId, pos: number) => `${FRUIT[f].name} ${pos + 1}`;
  if (s.phase !== 'stall') return null;
  if (!myTurn) {
    if (!last) return null;
    return { text: `Your ${FRUIT[last.fruit].name.toLowerCase()} is on ${name(last.customer)}'s tray. Prices stay secret.`, tone: 'tip' };
  }
  if (sel) {
    return { text: legal.length === 1 ? `${dieName(sel.f, sel.pos)} is in your hand. Tap ${name(legal[0])}'s tray to place it.` : `${dieName(sel.f, sel.pos)} is in your hand. Tap one of ${legal.length} lit trays.`, tone: 'tip' };
  }
  if (orderWords) return { text: orderWords, tone: 'bad' };
  if (last) {
    const on = mine.filter((x) => x.customer === last.customer);
    const counts = FRUITS.filter((f) => on.some((x) => x.fruit === f)).map((f) => { const n = on.filter((x) => x.fruit === f).length; return `${n} ${fruitWord(f, n)}`; });
    const stays = green.length ? ` Your ${green.length > 1 ? 'mangoes stay' : 'mango stays'} on the rack.` : rack.length ? '' : ' Your rack is empty.';
    return { text: `${name(last.customer)} · ${counts.join(' and ')} offered.${stays}`, tone: 'good' };
  }
  return { text: rack.length ? `Pick a fruit from your rack.${greenWords}` : 'No dice on your rack today.', tone: 'tip' };
}

/**
 * The dock of the Offer step: your rack and Pass. Every free die is a button on your turn (a picked die stands on
 * mustard); the places still empty show as far as the first row has room. `cover` (PLAN-145, hidden racks on a shared
 * phone): the rack lies covered until the person whose rack it is taps it.
 */
function RackDock({ s, viewer, portrait, myTurn, hand, onPass, onTakeBack, armed, note, head, wide, cover, onShow, bar, only, onPlaceOnly, lit, onDisarm }: {
  s: GameState; viewer: number; portrait?: boolean; myTurn: boolean; hand: OfferHand;
  onPass: () => void; onTakeBack?: () => void; armed: boolean; note: string; head: string; wide: number; cover?: boolean; onShow?: () => void;
  /** PLAN-159: the turn bar, directly above the rack. */
  bar?: ComponentChildren;
  /** PLAN-185 (UX review 07): the one customer the picked die can go to (its name), and placing it there; `lit`: how
   *  many trays the picked die may go to. */
  only?: string | null; onPlaceOnly?: () => void; lit?: number;
  /** PLAN-185 (UX review 09): leaves the "offer nothing?" question without ending the turn. */
  onDisarm?: () => void;
}) {
  const sel = hand.selected;
  const moving = sel?.from !== undefined;
  if (cover) {
    const name = s.players[viewer]?.name ?? 'Next stall';
    return (
      <Dock cls={`rack covered ${myTurn ? 'turn' : ''}`}>
        {bar}
        <button type="button" class="sl-cover" data-a="dd-cover" aria-label={`${name}: tap to show your rack. Keep it from the other players.`}
          onClick={(e) => { e.stopPropagation(); fx.tap(); onShow?.(); }}>
          <b>{name}: tap to show your rack</b>
          <small>{myTurn ? 'Your turn. Only you should look.' : 'Only you should look.'}</small>
        </button>
      </Dock>
    );
  }
  // PLAN-159 (the owner: "players see the same shelf that they see during buying phase on the offer phase"): your rack
  // as the buying screen draws it (MyStall: your stall's awning, its line, the wooden rack with one place for each
  // die), its dice standing in the same order; here each die is a button. Take back and Done are the bar's two buttons,
  // where Undo and Done buying are while you buy.
  const free = freeDice(s, viewer);
  const dice = rackPieces(free).map((d, i, all) => ({ ...d, k: all.slice(0, i).filter((x) => x.f === d.f && x.pos === d.pos).length }));
  const placed = placedBy(s, viewer).length;
  const ripe = dice.filter(d => stageAt(d.f,d.pos) !== 'unripe').length;
  const passed = !!s.offerPassed?.[viewer];
  const once = diceRules(s.config).offerTurns === 'once';
  const slots = shelfSize(s.players[viewer], s.config);
  const room = Math.max(portrait ? slots : slots - placed, dice.length);
  // PLAN-162: who the rack waits for while it is not your turn (the room of the buttons holds it)
  const active = s.order[s.offerTurn ?? -1] ?? -1;
  // PLAN-185 (UX review 30): who is placing now and who follows (the stalls still to offer, in the Offer order)
  const turn = s.offerTurn ?? -1;
  const after = turn >= 0 ? s.order.slice(turn + 1).filter((p) => !s.offerPassed?.[p]).map((p) => (p === viewer ? 'you' : s.players[p]?.name ?? 'a stall')) : [];
  const nextWords = after.length ? ` · next ${after.slice(0, 2).join(', then ')}${after.length > 2 ? '…' : ''}` : ' · prices come next';
  const waitingFor = myTurn ? '' : active === viewer ? 'Your turn next…' : active >= 0 ? `${s.players[active]?.name ?? 'A stall'} is placing${nextWords}` : 'Waiting…';
  void wide;
  return (
    <Dock cls={`rack shelfy ${myTurn ? 'turn' : ''}`}>
      {bar}
      <section class="sl-shelf" data-offer-rack="" aria-label={head}>
        <div class="sl-shelf-hd">
          <b class="tk-label">{head} · {dice.length}/{slots}</b>
          {/* PLAN-186 (the owner's UX mockups): what the rack is doing at the right; the hint over the order says the rest */}
          <em class="sl-rk-st">{sel && myTurn ? portrait ? FRUIT[sel.fruit].name + ' selected' : '1 selected' : portrait && !placed && dice.length ?
            ripe + ' ripe' + (ripe < dice.length ? ' · ' + (dice.length-ripe) + ' green' : '') : `${placed} placed`}</em>
          <small class="sl-sr" role="status">{note}</small>
        </div>
        <div class="dice-shelf">
          <div class="dice-rack mine sl-pick" style={`--g:38px;--slots:${room}`} role="group" aria-label={`${head}: ${dice.length ? plural(dice.length, 'die', 'dice') : 'no dice'} not placed, ${placed} placed`}>
            <i class="dice-rack-back" aria-hidden="true" />
            <span class="dice-rack-row">
              {dice.map((d) => {
                const green = stageAt(d.f, d.pos) === 'unripe';
                const takers = myTurn && !green ? legalCustomers(s, viewer, d.f, d.pos).length : 0;
                const on = !!sel && !moving && sel.fruit === d.f && sel.pos === d.pos && d.k === (sel.copy ?? 0);
                const off = !myTurn || green || takers === 0;
                const why = green ? 'green, not ripe yet' : passed ? 'you passed' : !myTurn ? 'not your turn' : takers === 0 ? 'no customer takes it today' : `${plural(takers, 'customer')} would take it`;
                return (
                  <button type="button" key={`${d.f}-${d.pos}-${d.k}`} class={`dice-rack-pc sl-die ${on ? 'on' : ''} ${green ? 'green' : ''} ${off ? 'off' : ''}`} data-a={`dd-die-${d.f}-${d.pos}`}
                    aria-pressed={on} aria-disabled={off} aria-label={`${dieWords(d.f, d.pos)}: ${why}`}
                    onPointerDown={e => { if (!off) hand.begin(e, { fruit:d.f, pos:d.pos, copy:d.k }); }}
                    onClick={(e) => { e.stopPropagation(); if (off) return; fx.tap(); hand.select(on ? null : { fruit:d.f, pos:d.pos, copy:d.k }); }}>
                    <Gem f={d.f} pos={d.pos} size={38} stand />
                  </button>
                );
              })}
              {Array.from({ length: room - dice.length }, () => <span class="dice-rack-pc empty" aria-hidden="true" />)}
            </span>
            <i class="dice-rack-lip" aria-hidden="true" />
          </div>
          {!portrait && !dice.length && <span class="sl-rack-none">{placed ? 'Every die is placed.' : 'No dice on your rack.'}</span>}
        </div>
      </section>
      {/* PLAN-162 (the owner): while another stall places its dice, the buttons' room holds who is placing, so the rack
          stays where it will be on your turn */}
      {!myTurn && waitingFor && <div class="sl-rk-btns sl-rk-wait"><div class="sl-wait" role="status">{waitingFor}</div></div>}
      {/* PLAN-185 (UX review 09): offering nothing while a die could go somewhere is asked once, with a clear way back */}
      {myTurn && once && armed && !sel && (
        <div class="sl-ask-sheet" data-a="dd-ask-sheet" onClick={(e) => { e.stopPropagation(); fx.tap(); onDisarm?.(); }}>
          <div class="sl-rk-ask" role="alertdialog" aria-modal="true" aria-label="Offer nothing?" data-a="dd-ask" onClick={(e) => e.stopPropagation()}>
            <b>Offer nothing?</b>
            <p>{emptyWords(s, viewer)}</p>
            <button type="button" class="sl-btn primary" data-a="dd-ask-back" onClick={(e) => { e.stopPropagation(); fx.tap(); onDisarm?.(); }}>Back to my rack</button>
            <button type="button" class="sl-btn sl-ask-keep" data-a="dd-ask-keep" onClick={(e) => { e.stopPropagation(); onPass(); }}>{keepWords(dice.length)}</button>
          </div>
        </div>
      )}
      {/* PLAN-185 (UX review 07): with a die picked, the next move is to place it or to put it back */}
      {myTurn && once && sel && (
        <div class="sl-rk-btns">
          <button type="button" class="sl-btn sl-back" data-a="dd-cancel" aria-label="Put the picked die back" onClick={(e) => { e.stopPropagation(); fx.tap(); hand.select(null); }}>Cancel</button>
          {moving ? <button type="button" class="sl-btn primary" data-a="dd-return" onClick={e => { e.stopPropagation(); hand.place(null); }}>
            Return to rack
          </button> : only
            ? (
              <button type="button" class="sl-btn primary" data-a="dd-place-only" aria-label={`Place the picked die with ${only}`} onClick={(e) => { e.stopPropagation(); onPlaceOnly?.(); }}>
                {only === 'your order' ? 'Place on your order' : portrait ? 'Place on ' + only : `Place with ${only}`}<small>{only === 'your order' ? 'Your order takes it' : 'Only eligible customer'}</small>
              </button>
            )
            : (
              <button type="button" class="sl-btn primary" data-a="dd-place-pick" disabled aria-label={`Tap one of the ${lit ?? 0} lit trays to place the die`}>
                Choose a tray<small>{`${plural(lit ?? 0, 'customer')} take${(lit ?? 0) === 1 ? 's' : ''} it`}</small>
              </button>
            )}
        </div>
      )}
      {myTurn && !(once && sel) && (
        <div class="sl-rk-btns">
          {once && (
            <button type="button" class="sl-btn sl-back" data-a="dd-back" aria-label="Take back the die you placed last" disabled={!!canTakeBackDie(s, viewer)}
              onClick={(e) => { e.stopPropagation(); onTakeBack?.(); }}>
              {portrait ? 'Take back' : 'Undo'}
            </button>
          )}
          {once && <button type="button" class="sl-btn sl-auto" data-a="dd-auto" disabled={!hand.canAuto}
            title="Offer remaining eligible fruit. Review before finishing." onClick={e => { e.stopPropagation(); hand.auto(); }}>Auto offer</button>}
          {once
            // PLAN-150: one turn each: the stall places every die it wants, then says it is done
            ? (
              <button type="button" class="sl-btn primary sl-pass" data-a="dd-pass" aria-label={placed ? `Done: offer these ${plural(placed, 'die', 'dice')} and end your turn` : 'Offer nothing today and end your turn'}
                onClick={(e) => { e.stopPropagation(); onPass(); }}>
                {placed ? `Done offering · ${placed}` : 'Offer nothing'}<small>{placed ? doneNext(s, viewer) : dice.length ? `${keepWords(dice.length)} on the rack` : 'Nothing to offer today'}</small>
              </button>
            )
            : (
              <button type="button" class={`sl-btn primary sl-pass ${armed ? 'armed' : ''}`} data-a="dd-pass" aria-label={armed ? 'Confirm: pass, and place no more dice today' : 'Pass: place no more dice today'}
                onClick={(e) => { e.stopPropagation(); onPass(); }}>
                {armed ? 'Sure? Pass' : 'Pass'}
              </button>
            )}
        </div>
      )}
    </Dock>
  );
}

/** Where the row must scroll to so that a card's column stands whole in it (null: it already does). */
export function scrollFor(row: { scrollLeft: number; clientWidth: number }, col: { offsetLeft: number; offsetWidth: number }, pad = 5): number | null {
  const left = col.offsetLeft - pad, right = col.offsetLeft + col.offsetWidth + pad;
  if (left < row.scrollLeft) return Math.max(0, left);
  if (right > row.scrollLeft + row.clientWidth) return right - row.clientWidth;
  return null;
}

/** Scrolls the row so that the column stands whole in it (at once with reduced motion). */
function bringIn(row: HTMLElement | null, col: HTMLElement | null | undefined): void {
  const to = row && col ? scrollFor(row, { offsetLeft: col.offsetLeft - row.offsetLeft, offsetWidth: col.offsetWidth }) : null;
  if (!row || to === null) return;
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  row.scrollTo({ left: to, behavior: calm ? 'auto' : 'smooth' });
}
/** The columns of the row to look at (a lit tray in the Offer step, this stall's own offers in the Price step) that are
 *  out of sight to its left and to its right. */
function litOutside(row: HTMLElement | null): { l: HTMLElement[]; r: HTMLElement[] } {
  const out = { l: [] as HTMLElement[], r: [] as HTMLElement[] };
  if (row) for (const col of Array.from(row.querySelectorAll<HTMLElement>('.dp-col.lit, .dp-col.own'))) {
    const mid = col.offsetLeft - row.offsetLeft + col.offsetWidth / 2;
    if (mid < row.scrollLeft) out.l.push(col);
    else if (mid > row.scrollLeft + row.clientWidth) out.r.push(col);
  }
  return out;
}

/**
 * The board and its dock. `s` is the game as `viewer` may see it.
 */
export function DiceDay({ s, c, portrait = false }: { s: GameState; c: GameController; portrait?: boolean }) {
  const { viewer } = c;
  const beat = useDiceRush();
  // Between receiving the result and playing the bell, and between the last
  // beat and release, a null counter alone does not mean the Rush is over.
  const done = s.phase === 'reveal' && beat === null && !c.busy && (!portrait || c.revealDone);
  const lastBeat = useRef<number | null>(null);
  const at = beat ?? (portrait && s.phase === 'reveal' && !done ? lastBeat.current : null);
  useEffect(() => { lastBeat.current = s.phase === 'reveal' ? at : null; }, [s.phase, at]);
  const [peek, inspect] = useState<{ id: number; key: string } | null>(null);
  const [standings, setStandings] = useState<number | null>(null);
  const peekKey = [s.phase, s.day, viewer].join('-');
  const accounts = portrait && done && standings === s.day;
  const [armed, setArmed] = useState(false);
  // PLAN-186 (the owner's UX mockups, frame 21): on the due day the Offer step opens on your order; "Return to row"
  const [rowView, setRowView] = useState<string>('');
  const shared = c.shared;
  const human = s.players[viewer]?.kind === 'human';
  const mine = c.activeHuman && c.active === viewer && !c.busy && !c.handoffDue;
  const myTurn = s.phase === 'stall' && mine;
  const pricing = s.phase === 'bid' && mine;
  // PLAN-145, hidden racks on a shared phone: the rack of the person whose turn it is lies covered until they tap it,
  // and is covered again as soon as the phone is another person's (`shownTo` is then no longer the viewer).
  const [shownTo, setShownTo] = useState<number | null>(null);
  const cover = shared && human && rackHidden(s.config) && s.phase === 'stall' && shownTo !== viewer;
  const byFruit = fruitPricingOn(s.config);
  const hand = useOfferHand(s, viewer, myTurn && !cover, c.act, () => setArmed(false));
  const sel = hand.selected ? { f: hand.selected.fruit, pos: hand.selected.pos } : null;
  const moving = hand.selected?.from !== undefined;
  const { legal, place } = hand;
  const key = `${s.day}-${s.phase}-${s.placements?.length ?? 0}-${s.offerTurn ?? -1}`;
  const last = useRef(key);
  if (last.current !== key) { last.current = key; if (armed) setArmed(false); }
  // An armed Pass falls back by itself, so a later tap is never read as its confirmation.
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  // ----- the prices on the book (PLAN-145): this stall's own for the day, from where no die is too dear -----
  const bookKey = `${s.day}-${viewer}`;
  const [book, setBook] = useState<{ k: string; v: FruitPrices }>({ k: '', v: {} });
  const myFruits = byFruit && (s.phase === 'bid') ? priceFruits(s, viewer) : [];
  const first = pricing && byFruit ? startPrices(s, viewer) : {};
  const dial: FruitPrices = Object.fromEntries(myFruits.map((f) => [f, (book.k === bookKey ? book.v[f] : undefined) ?? first[f] ?? minAsk(s)]));
  // the prices this stall's zones are worked out at: the book's while it prices, then what it locked
  const prices: FruitPrices | null = !byFruit || s.phase !== 'bid' ? null : pricing ? dial : s.asks?.[viewer] ? s.fruitAsks?.[viewer] ?? null : null;
  const put = (f: FruitId, v: number) => {
    fx.tap();
    setBook({ k: bookKey, v: { ...dial, [f]: Math.max(minAsk(s), Math.min(fruitPriceMax(s, viewer, f), v)) } });
  };

  // ----- the cards: today's row; in the rush each with its result -----
  const customers = rowCustomers(s);
  const rush = s.phase === 'reveal' ? s.results?.rush ?? [] : null;
  const cards: { c: Customer; r?: RushCard; i: number }[] = customers.map((cu) => ({ c: cu, r: rush?.find((x) => x.customerId === cu.id), i: rush ? rush.findIndex((x) => x.customerId === cu.id) : -1 }));
  // (a customer the rush settled who is no longer in the row keeps a card: what the result still knows of it)
  rush?.forEach((r, i) => { if (!cards.some((x) => x.c.id === r.customerId)) cards.push({ c: { id: r.customerId, name: r.name, wants: [], original: [], vp: r.vp, guest: r.guest }, r, i }); });
  const stageOf = (i: number): 'wait' | 'now' | 'done' => (at === null ? (portrait && !done ? 'wait' : 'done') : i < at - 1 ? 'done' : i === at - 1 ? 'now' : 'wait');
  const opened = !!rush && (at !== null || done);
  const detail = peek?.key === peekKey ? cards.find(x => x.c.id === peek.id) : undefined;

  // ----- sizes: the zones take the height the screen leaves under the cards, the same on every step -----
  const stalls = s.players.length;
  // PLAN-149: the standing order due today stands as one more card at the end of the row (it is no customer: only its
  // holder places dice there, it has no price to set, and the rush settles it after the customers).
  const orderCard = s.phase === 'reveal' ? null : diceOrderCard(s);
  const orderRes = s.phase === 'reveal' ? s.results?.order ?? null : null;
  const orderQty = orderCard ? cardPieces(orderCard) : orderRes?.qty ?? 0;
  const pieces = Math.max(1, ...cards.map((x) => cardPieces(x.c)));
  const [fit, setFit] = useState<{ room: number | null; wide: number }>({ room: null, wide: 390 });
  const root = useRef<HTMLDivElement | null>(null);
  const fitNow = useRef(fit);
  const measure = () => {
    const el = root.current;
    const card = el?.querySelector('.dp-card');
    if (!el || !card || typeof window === 'undefined') return;
    const r = card.getBoundingClientRect();
    const next = { room: Math.round(window.innerHeight - (r.top + window.scrollY) - r.height), wide: el.clientWidth };
    if (next.room === fitNow.current.room && next.wide === fitNow.current.wide) return;
    fitNow.current = next;
    setFit(next);
  };
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [s.day, cards.length, orderQty]);
  const size = sellSize(fit.room, stalls, Math.max(pieces, orderQty), !!(orderCard || orderRes));
  // (the rivals' lines keep one height all through the Offer step, so a tray never moves as dice are placed)
  // PLAN-155: the rivals' dice have all the zone over the tray, so they are drawn as large as it allows (rivalFit)
  // PLAN-186 (the owner's UX mockups): the rivals' cell takes about two fifths of the zone, your tray the rest
  const rivalRoom = human ? Math.round(size.zone * 0.42) : size.zone - 4;
  const lanes = laneMode(size.zone, size.die, Math.max(1, ...(rush ?? []).map((r) => r.offers.length)));

  // ----- the row scrolls sideways with more cards than fit: the card being settled is brought into view, and while a
  // die is picked the trays it may go to that are out of sight are counted at the row's edges -----
  const row = useRef<HTMLDivElement | null>(null);
  const [edge, setEdge] = useState<{ l: number; r: number }>({ l: 0, r: 0 });
  const selKey = sel ? `${sel.f}-${sel.pos}` : '';
  const legalKey = legal.join(',');
  useEffect(() => {
    const el = row.current;
    const count = () => {
      const lit = litOutside(el);
      setEdge((was) => (was.l === lit.l.length && was.r === lit.r.length ? was : { l: lit.l.length, r: lit.r.length }));
    };
    count();
    if (!el) return;
    el.addEventListener('scroll', count, { passive: true });
    return () => el.removeEventListener('scroll', count);
  }, [selKey, legalKey, cards.length, s.phase]);
  useEffect(() => {
    if (s.phase === 'reveal' && at) bringIn(row.current, row.current?.querySelector<HTMLElement>('.dp-col.now'));
    // the Price step opens on this stall's first offer, wherever in the row it stands
    if (s.phase === 'bid') bringIn(row.current, row.current?.querySelector<HTMLElement>('.dp-col.own'));
  }, [at, s.phase]);
  const toLit = (side: 'l' | 'r') => {
    const lit = litOutside(row.current)[side];
    fx.tap();
    bringIn(row.current, side === 'l' ? lit[lit.length - 1] : lit[0]);
  };

  // PLAN-185 (UX review 08, 09): Done with dice placed ends the turn at once; offering nothing while a die could go to a
  // customer asks once (Back to my rack / Keep my dice)
  const couldOffer = hand.canAuto;
  const pass = () => {
    if (!armed && placedBy(s, viewer).length === 0 && couldOffer) { fx.tap(); setArmed(true); return; }
    fx.card();
    setArmed(false);
    c.act({ kind: 'passOffer' });
  };
  // PLAN-150: in its one Offer turn a stall may take back the die it placed last
  const takeBack = () => {
    fx.tap();
    setArmed(false);
    hand.select(null);
    c.act({ kind: 'takeBack' });
  };
  const passed = !!s.offerPassed?.[viewer];
  const head = shared && rackHidden(s.config) ? `${s.players[viewer]?.name}'s rack` : 'Your rack';
  const placedN = placedBy(s, viewer).length;
  const offered = placedN ? ` · ${plural(placedN, 'die', 'dice')} already offered` : '';
  const myOrder = !!orderCard?.order && orderCard.order.holder === viewer && human;
  const orderLeft = myOrder ? Math.max(0, orderQty - orderPlaced(s, viewer).length) : 0;
  // PLAN-185 (UX review 06, 07, 21): say what the picked die can do, why a die cannot be placed, and what an order due
  // today still needs
  const greenNote = rackPieces(freeDice(s, viewer)).some((d) => stageAt(d.f, d.pos) === 'unripe') ? ' Green mangoes can\'t be sold yet.' : '';
  const orderNote = myOrder && orderCard ? orderDueWords(orderCard, orderPlaced(s, viewer).length, orderQty) : '';
  const note = moving ? 'Move this piece to a highlighted card or return it to your rack.' : myTurn ? (sel ? (legal.length === 1 ? `${dieWords(sel.f, sel.pos)}: only ${titleOf(rowCustomers(s).find((x) => x.id === legal[0]) ?? { name: orderCard?.name ?? '' })} takes it` : `${dieWords(sel.f, sel.pos)}: tap one of ${legal.length} lit trays`)
      : orderLeft ? orderNote : `Pick a die from your rack${offered}.${greenNote}`)
    : passed ? (diceRules(s.config).offerTurns === 'once' ? (shared ? 'Done for today' : 'You are done for today') : shared ? 'Passed for today' : 'You have passed for today') : s.phase === 'stall' ? `Wait for your turn${offered}` : '';

  // With one asking price for each customer (the older rule) the Price step is the sheet it was.
  if (pricing && !byFruit) {
    return (
      <div class="sl sl-sheet" data-a="dice-day">
        <div class="dd"><PriceSheet key={`ps-${s.day}-${viewer}`} s={s} viewer={viewer} shared={shared} onConfirm={(asks) => c.act({ kind: 'asks', asks })} /></div>
      </div>
    );
  }

  const hint = human && !cover ? offerHint(s, viewer, myTurn, sel, legal, orderCard, orderLeft ? orderNote : '') : null;
  const lines = s.phase === 'bid' && prices ? priceLines(s, viewer, prices) : [];
  const live = lines.filter((l) => l.state !== 'none');
  const why = pricing ? validateFruitPrices(s, viewer, dial) : null;
  const items: RowItem[] = cards.map(({ c: cu, r, i }) => {
    const of = cardPieces(cu) || (r ? Math.max(1, ...r.offers.map((o) => o.dice.length + (o.out?.length ?? 0))) : 1);
    const title = titleOf(cu);
    const pays = (f: FruitId) => posterLines(s, cu).find((l) => l.fruit === f)?.price;
    if (portrait && byFruit) {
      const stage = r ? stageOf(i) : '';
      const served = !!r && stage !== 'wait';
      const offers = r ? fruitOnCard(s, r, opened, served) : offersOn(s, cu.id);
      const lit = legal.includes(cu.id);
      const own = offers.some(o => o.player === viewer);
      const onPlace = lit ? () => place(cu.id) : undefined;
      return {
        key: cu.id, cls: [stage, lit ? 'lit' : '', own ? 'own' : ''].join(' '),
        card: <PosterCard s={s} c={cu} anchor={'dd-c' + cu.id} onTap={onPlace} state={lit ? 'legal' : ''}
          label={lit ? 'Place your fruit on ' + posterLabel(s,cu) : undefined} />,
        zone: <FruitTray s={s} card={cu} viewer={viewer} shared={shared} offers={offers} r={r} served={served} done={done}
          hand={hand.editable ? hand : undefined} showSlot={myTurn && !cover} onPlace={onPlace} inspect={() => inspect({ id:cu.id, key:peekKey })} />,
      };
    }
    if (r) {
      const stage = stageOf(i);
      const settled = stage !== 'wait';
      const label = `${posterLabel(s, cu)}${settled ? ` ${rushLineOf(s, r, viewer, shared)}` : ''}`;
      return {
        key: cu.id, cls: `${stage} ${stage === 'now' ? 'now' : ''}`,
        card: <PosterCard s={s} c={cu} anchor={`dd-c${cu.id}`} label={label} />,
        zone: (
          <div class={`sl-z rush ${stage}`}>
            {stage === 'now' && <div class="sl-now" aria-hidden="true">Settling now</div>}
            {settled
              ? <SettledCell s={s} viewer={viewer} shared={shared} r={r} />
              : <LaneZone s={s} viewer={viewer} shared={shared} r={r} of={of} mode={lanes} die={size.die} pays={pays} />}
          </div>
        ),
      };
    }
    const offers = offersOn(s, cu.id);
    if (s.phase === 'bid') {
      const placed = placedBy(s, viewer, cu.id).map(({ fruit, pos }) => ({ fruit, pos }));
      const l = lines.find((x) => x.id === cu.id);
      const rivals = offers.filter((o) => o.player !== viewer);
      const said = l
        ? [l.text, ...l.dear, l.fell ? (l.state === 'none' ? `No offer to ${l.name} at these prices` : `Now a part order for ${l.name}: cash only, ${noRewardWords(s)}`) : '',
          l.state === 'whole' ? `whole card, ${rewardWords(s, cu.vp ?? 0)}` : l.state === 'part' ? 'part order' : TOO_DEAR,
          l.offer.premium > 0 ? `Premium Display: +$${l.offer.premium} if you win` : '', l.offer.bonus ? `Specialty Stand and Taste Test: up to +$${l.offer.bonus}` : '', rivalsLine(s, viewer, cu.id, l.offer.dice.length)].filter(Boolean).join('. ')
        : `${title}: ${placed.length ? `${diceByFruit(placed)}, ${askOf(s, viewer, cu.id) !== null || s.asks?.[viewer] ? 'price set' : 'no price yet'}` : 'no offer from you'}. ${rivalsLine(s, viewer, cu.id, placed.length)}`;
      return {
        key: cu.id, cls: placed.length ? 'own' : '',
        card: <PosterCard s={s} c={cu} anchor={`dd-c${cu.id}`} />,
        // PLAN-186 (the owner's UX mockups): with one price per fruit, a card's cell says only whether your dice are on it
        // ("Yours ×1"); the price book under the row has the rest
        zone: byFruit
          ? <div class={`sl-z price sl-pc ${placed.length ? 'own' : ''} ${l?.state === 'none' ? 'dear' : ''}`} data-a={`dd-line-${cu.id}`} role="img" aria-label={said}>{placed.length ? `Yours ×${placed.length}` : 'No offer'}</div>
          : <div class="sl-z price"><PriceZone s={s} viewer={viewer} shared={shared} c={cu} title={title} of={of} placed={placed} offer={l?.offer ?? null} prices={prices} rivals={rivals} die={size.die} label={said} total={askOf(s, viewer, cu.id)} /></div>,
      };
    }
    const ok = legal.includes(cu.id);
    return {
      key: cu.id, cls: `${ok ? 'lit' : ''} ${sel && !ok ? 'off' : ''}`,
      card: <PosterCard s={s} c={cu} anchor={`dd-c${cu.id}`} onTap={ok ? () => place(cu.id) : undefined} label={ok ? `Place the die on ${posterLabel(s, cu)}` : undefined} state={ok ? 'legal' : ''} />,
      zone: (
        <div class="sl-z offer">
          <OfferZone hand={hand.editable ? hand : undefined} s={s} viewer={viewer} shared={shared} c={{ id: cu.id, title }} of={of} offers={offers} mine={human} lit={ok} off={!!sel && !ok} room={Math.max(SELL.rival, rivalRoom)} onPlace={ok ? () => place(cu.id) : undefined} />
        </div>
      ),
    };
  });
  if (orderCard?.order) {
    const o = orderCard.order;
    const f = orderCard.original[0]?.fruit ?? orderCard.wants[0]?.fruit;
    const placed = orderPlaced(s, o.holder).map(({ fruit, pos }) => ({ fruit, pos }));
    const ok = legal.includes(orderCard.id);
    const due = orderDueToday(s); // PLAN-183: on Day 5 the order due is Day 3's, not the one just turned over
    const said = due ? orderLabel(s, due) : orderCard.name;
    if (f) items.push({
      key: orderCard.id, cls: `do-col ${ok ? 'lit' : ''} ${sel && !ok ? 'off' : ''}`,
      card: <OrderPoster name={orderCard.name} fruit={f} qty={orderQty} price={`$${o.price}`} vp={orderCard.vp ?? 0} fav={orderFav(s)} held={placed.length} id={orderCard.id} anchor="dd-order"
        onTap={ok ? () => place(orderCard.id) : undefined} state={ok ? 'legal' : ''} label={ok ? `Place the die on your order. ${said}` : said} />,
      zone: s.phase === 'bid' && byFruit
        ? <div class={`sl-z price sl-pc ${placed.length ? 'own' : ''}`} role="img" aria-label={`${said}: ${placed.length} of ${orderQty} placed, at $${o.price} each`}>{placed.length ? `Order ${placed.length}/${orderQty}` : 'No dice'}</div>
        : (
          <div class={`sl-z do-z ${s.phase === 'bid' ? 'price' : 'offer'}`}>
            <OrderZone hand={hand.editable && o.holder === viewer ? hand : undefined} s={s} viewer={viewer} shared={shared} holder={o.holder} price={o.price} qty={orderQty} placed={placed} step={s.phase === 'bid' ? 'price' : 'offer'}
              lit={ok} off={!!sel && !ok} onPlace={ok ? () => place(orderCard.id) : undefined} />
          </div>
        ),
    });
  }
  if (orderRes && rush) {
    const stage = stageOf(rush.length);
    items.push({
      key: 'order', cls: `do-col ${stage} ${stage === 'now' ? 'now' : ''}`,
      card: <OrderPoster name={orderRes.name} fruit={orderRes.fruit} qty={orderRes.qty} price={`$${orderRes.price}`} vp={orderRes.vp ?? 0} fav={orderFav(s)} held={stage === 'wait' ? orderRes.qty - orderRes.short : 0} anchor="dd-order"
        label={`Standing order: ${orderRes.name}. ${stage === 'wait' ? 'Settled after the customers.' : orderSettleWords(s, orderRes, viewer, shared)}`} />,
      zone: (
        <div class={`sl-z do-z rush ${stage}`}>
          {stage === 'now' && <div class="sl-now" aria-hidden="true">Settling now</div>}
          <OrderZone s={s} viewer={viewer} shared={shared} holder={orderRes.holder} price={orderRes.price} qty={orderRes.qty} placed={[]} step="rush" result={orderRes} stage={stage} />
        </div>
      ),
    });
  }
  const steps = (rush?.length ?? 0) + (orderRes ? 1 : 0);
  const edgeWord: [string, string] = s.phase === 'bid' ? ['offer of yours', 'offers of yours'] : ['lit tray', 'lit trays'];
  const left = s.phase === 'bid' ? s.order.filter((p) => s.asks?.[p] === null) : [];
  const focusKey = `${s.day}-${viewer}`;
  const focus = myOrder && myTurn && !!orderCard?.order && rowView !== focusKey && !cover;
  const orderSlots = focus && orderCard?.order ? (() => {
    const o = orderCard.order!;
    const f = orderCard.original[0]?.fruit ?? orderCard.wants[0]?.fruit;
    const placed = orderPlaced(s, viewer);
    const ok = legal.includes(orderCard.id);
    return (
      <div class="sl-of" data-offer-target={orderCard.id} data-a="dd-order-focus">
        <div class="sl-of-row"><span>Today's customers · {customers.length}</span>
          <button type="button" class="de-all" data-a="dd-row" onClick={(e) => { e.stopPropagation(); fx.tap(); setRowView(focusKey); }}>Return to row ›</button></div>
        {portrait && <img class="pt-order-print" src={printCard('order',orderCard.name)} alt={orderCard.name} />}
        <div class="sl-pb-hd"><b>{orderCard.name}</b><i>/</i><b>Due now</b></div>
        <div class="sl-pb-r"><span>{f ? FRUIT[f].plural : 'Dice'} · 2+</span><b>{placed.length} / {orderQty} placed</b></div>
        {ok
          ? (
            <button type="button" class="sl-tray lit sl-of-slots" data-a={`dd-tray-${orderCard.id}`} aria-label={`Place the picked die on your order: ${placed.length} of ${orderQty} placed`} onClick={(e) => { e.stopPropagation(); place(orderCard.id); }}>
              {placed.map((x) => portrait ? <span data-offer={[orderCard.id,viewer,x.fruit,x.pos].join(':')}><Gem f={x.fruit} pos={x.pos} size={38} stand /></span> : <Gem f={x.fruit} pos={x.pos} size={44} />)}<span class="sl-here">+</span>
            </button>
          )
          : (
            <div class="sl-of-slots" role="group" aria-label={`Your order: ${placed.length} of ${orderQty} placed`}>
              {placed.map((x,i) => <OfferedPiece hand={hand} from={orderCard.id} fruit={x.fruit} pos={x.pos} copy={i}>
                <span data-offer={[orderCard.id,viewer,x.fruit,x.pos].join(':')}><Gem f={x.fruit} pos={x.pos} size={portrait ? 38 : 44} stand={portrait} /></span>
              </OfferedPiece>)}{placed.length < orderQty && <span class="sl-slot next" />}
            </div>
          )}
        <div class="sl-pb-r"><span>Order · ${o.price} each</span><b>${placed.length * o.price}</b></div>
      </div>
    );
  })() : null;
  const status = sel ? FRUIT[sel.f].name + ' · ' + STAGE_WORD[stageAt(sel.f,sel.pos)] :
    myTurn ? placedN ? placedN + ' fruit offered' : 'Your turn to offer' : (s.placements?.length ?? 0) + ' fruit on the table';
  const showSales = portrait && byFruit;
  const caps = portrait && sel && legal.length <= 2 ? customers.filter(x => legal.includes(x.id)).map(x =>
    titleOf(x) + ' up to $' + cardPrice(s,x,sel.f)) : [];
  const pageHint = moving ? (legal.length ? 'Choose a highlighted card or return this fruit to your rack.' : 'No other card accepts this fruit. Return it to your rack or cancel.') :
    caps.length && caps.length === legal.length ? caps.join(' · ') :
    sel && portrait ? 'Tap one of the ' + legal.length + ' highlighted trays.' :
    myTurn && placedN && !orderLeft && hand.editable ? 'Drag your fruit between cards or tap a piece to move it.' : hint?.text;
  const Scroll = portrait ? 'div' : Fragment;
  return (
    <div class={`sl sl-${s.phase} ${!portrait && size.long ? 'sl-long' : ''} ${stalls > 4 ? 'sl-many' : ''} die${size.die}`} data-a="dice-day"
      ref={(el) => { root.current = el; if (el) measure(); }}>
      {detail && <OfferDetails s={s} viewer={viewer} shared={shared} card={detail.c} r={detail.r} open={opened}
        offers={detail.r ? fruitOnCard(s,detail.r,opened,false) : offersOn(s,detail.c.id)}
        served={!!detail.r && stageOf(detail.i) !== 'wait'} close={() => inspect(null)} />}
      <Scroll {...(portrait ? { class:'pt-sell-page' } : {})}>
      {accounts ? <CashTable s={s} viewer={viewer} shared={shared} /> : orderSlots ?? <div class="sl-cards">
        {items.length
          ? <CardRow items={items} pageSize={portrait ? 3 : 4} lines={Math.max(rowLines(s, cards.map((x) => x.c)), orderCard || orderRes ? 1 : 0)} zone={showSales ? 131 : s.phase === 'bid' && byFruit ? 52 : done ? 64 : size.zone} label={orderCard || orderRes ? "Today's customers and the dice offered to them, then the standing order due today" : "Today's customers and the dice offered to them"} cls={edge.r > 0 ? 'counted' : ''} rowRef={(el) => { row.current = el; }} />
          : <Quiet a="No customers today" />}
        {edge.l > 0 && <button type="button" class="sl-edge l" data-a="dd-edge-l" aria-label={`${plural(edge.l, ...edgeWord)} to the left: show`} onClick={(e) => { e.stopPropagation(); toLit('l'); }}><i aria-hidden="true">◀</i>{edge.l}</button>}
        {edge.r > 0 && <button type="button" class="sl-edge r" data-a="dd-edge-r" aria-label={`${plural(edge.r, ...edgeWord)} to the right: show`} onClick={(e) => { e.stopPropagation(); toLit('r'); }}>{edge.r}<i aria-hidden="true">▶</i></button>}
      </div>}
      <div class="sl-under">
        {hint && <div class={`sl-hint ${hint.tone}`} role="status" data-a="dd-hint">{portrait && <b>{status}</b>}{pageHint}</div>}
        <div class="sl-grow" />
        {s.phase === 'bid' && byFruit && myFruits.length > 0 && (pricing || prices) && (
          showSales ? <PriceLeaves s={s} viewer={viewer} shared={shared} mine={myFruits} prices={pricing ? dial : prices ?? {}} onSet={pricing ? put : undefined}
            amount={live.reduce((a,l) => a + l.offer.ask,0)} excludes={f => priceContest(s,viewer,f,(pricing ? dial : prices)?.[f] ?? minAsk(s)).rows.filter(x => !x.ok).map(x => x.name)} /> :
          <PriceBook s={s} viewer={viewer} shared={shared} mine={myFruits} prices={pricing ? dial : prices ?? {}} onSet={pricing ? put : undefined} />
        )}
        {s.phase === 'bid' && (!showSales || !myFruits.length || !prices) && <PricingLine s={s} viewer={viewer} shared={shared} />}
        {rush && showSales && !accounts && <Receipt s={s} viewer={viewer} shared={shared} at={at} total={steps} done={done} r={at ? rush[at-1] : undefined} />}
        {rush && !showSales && !done && byFruit && !(at !== null && at >= 1 && at <= rush.length) && <PriceTable s={s} viewer={viewer} shared={shared} />}
        {rush && !showSales && !done && at !== null && at >= 1 && at <= rush.length && <RushNow s={s} viewer={viewer} shared={shared} r={rush[at - 1]} />}
        {done && (!showSales || accounts) && <OrderLine s={s} viewer={viewer} shared={shared} />}
        {done && (!showSales || accounts) && <RushSummary s={s} viewer={viewer} shared={shared} />}
      </div>
      </Scroll>
      {s.phase === 'stall' && human && <RackDock s={s} portrait={portrait} viewer={viewer} myTurn={myTurn} hand={hand} onPass={pass} onTakeBack={takeBack} armed={armed} note={note} head={head}
        wide={fit.wide} cover={cover} onShow={() => setShownTo(viewer)} bar={<TurnBar s={s} viewer={viewer} step="offer" now={null} shared={shared} />}
        only={legal.length === 1 ? onlyName(s, legal[0], orderCard) : null} onPlaceOnly={legal.length === 1 ? () => place(legal[0]) : undefined} lit={legal.length} onDisarm={() => setArmed(false)} />}
      {s.phase === 'bid' && (
        <Dock>
          {pricing
            ? (
              <button type="button" class="sl-btn primary" data-a="dd-confirm" disabled={!!why} title={why ?? undefined} onClick={(e) => { e.stopPropagation(); fx.card(); c.act({ kind: 'prices', prices: dial }); }}>
                Lock prices{(!showSales || !myFruits.length) && <small>{live.length ? `up to $${live.reduce((a, l) => a + l.offer.ask, 0)} if sold` : myOrder && orderPlaced(s, viewer).length ? 'your order needs no price' : 'no offer at these prices'}</small>}
              </button>
            )
            : <div class="sl-wait" role="status">{left.length ? `${s.asks?.[viewer] ? 'Your prices are locked · ' : ''}Waiting for ${left.map((p) => who(s, p, viewer, shared)).join(', ')}…` : 'Every price is in'}</div>}
        </Dock>
      )}
      {rush && showSales && !accounts && <Dock cls="rack shelfy">
        <RushRack s={s} viewer={viewer} shared={shared} done={done} />
        <div class="sl-rk-btns">
          {done ? <button type="button" class="sl-btn primary" data-a="dd-continue" onClick={e => {e.stopPropagation(); setStandings(s.day);}}>View standings</button>
            : <button type="button" class="sl-btn primary" data-a="dd-skip" onClick={e => { e.stopPropagation(); c.hurry(); }}>Settle all</button>}
        </div>
      </Dock>}
      {rush && !showSales && !done && <Dock><RushProgress at={at} n={steps} order={!!orderRes} onAll={at !== null ? () => c.hurry() : undefined} /></Dock>}
      {done && (!showSales || accounts) && (
        <Dock>
          {/* PLAN-167: online, the day moves on once every person has pressed it; until then, who it waits for */}
          {c.votedMe
            ? <div class="sl-wait waiting-dots" role="status" data-a="dd-waiting">Waiting for {c.waitingFor(c.humansNotVoted)}</div>
            : (
              <button type="button" class="sl-btn primary" data-a="dd-continue" onClick={(e) => { e.stopPropagation(); c.proceed(); }}>
                {s.day >= s.config.days ? 'See the results' : 'Continue to evening'}<small>{s.day >= s.config.days ? 'The market closes' : 'Review your rack'}</small>
              </button>
            )}
        </Dock>
      )}
    </div>
  );
}
