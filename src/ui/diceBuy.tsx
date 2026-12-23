// PLAN-146, Dice Market: the buying side of the day (the approved "revision 4" drawings, buy.html).
//   DiceCustomers  today's customers as poster cards while the stalls buy. Tap one to see what it costs to fill; under
//                  each card a band says what your rack holds of it. Nothing is drawn over the art.
//   DiceCrates     the Wholesale Market as wooden produce crates under a navy awning: how many are wanted in a row above
//                  the awning (one pill over each crate, by the customers), the dice and how many are left inside, and a price tag pinned at the bottom (mustard: tap to buy one;
//                  dark with a lock: not now; "sold out"). A fruit with dice of two ages has a compartment for each,
//                  side by side; with three ages or more each is a low row, so that no crate grows taller.
//   BuyingOrder    who buys first today, as a panel under the market while the lorry unloads (and only then).
//   BuyStrip       one line between the crates and your rack while the stalls buy: what each rival bought this morning
//                  (a small shape for each die, never a rack) and whose turn it is.
// Everything is drawn from the game as the stall on this phone may see it (publicView): a rival's purchases are in it
// while the stalls buy and blank afterwards. Pure helpers are exported for tests. Styles: diceBuy.css.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FRUITS, lookOf, prefOf, trackSlots, type FruitId } from '../engine/data';
import { buyLimit, count, diceRules, dieAt, eventGuest, shelfSize, type Customer, type GameState, type Stock } from '../engine/game';
import { LANES, pulse, shownColumn } from './boardModel';
import { shownCash, useCashShown } from './cashShown';
import { CardRow, PickIcon, printedTable, PosterBack, PosterCard, cardHold, posterLabel, posterLines, rowLines, type RowItem } from './dicePoster';
import { eventTag, eventWords, wholesalePrice } from './eventPrice';
import { marketChipFruit, marketChips } from './eventChips';
import { shownToken } from './firstShown';
import { FruitSvg } from './fruitIcons';
import { nth } from './game/pricingTable';
import { Gem } from './gem';
import { Icon } from './icons';
import { shownAvatar } from './looks';
import { useStockShown, shownStock } from './stockShown';
import { isReduced } from './motion';
import { STAGE_WORD } from './stageWords';
import { deliveryBoxes } from './tableModel';
import { boughtNote } from './rackWords';
import { heldBuyer, shownBought, shownBoughtCount } from './tableShown';
import { Swatch } from './ticket';
import { fruitIcon, pieceImage } from './tabletop/assets';
import { printedCustomerArt, showPrinted } from './printedCards';
import './diceBuy.css';

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const ordOf = (k: number): string => ORD[k] ?? nth(k + 1);

// ---------- the customer picked on the buying screen ----------

let picked: number | null = null;
const listeners = new Set<() => void>();
/** The customer whose card is tapped on the buying screen (null: none). Only for show. */
export const dicePick = (): number | null => picked;
export function setDicePick(id: number | null): void {
  if (picked === id) return;
  picked = id;
  listeners.forEach((l) => l());
}
/** Redraws the component when another card is picked; returns the pick. */
export function useDicePick(): number | null {
  const [, set] = useState(0);
  useEffect(() => {
    const l = () => set((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return picked;
}

// ---------- today's customers ----------

/** Today's customers before they arrive, in the order they will stand in the row: the expected customer, the walk-ins,
 *  an event's guest (the same order the standard table's row uses). */
export function buyingRow(s: GameState): Customer[] {
  const extra = eventGuest(s);
  const guest: Customer[] = extra ? [{ id: -1, name: extra.name, wants: extra.wants, original: extra.wants, pref: prefOf(extra.name), guest: true }] : [];
  return [...s.secondMarket, ...s.firstMarket, ...(s.forecast ? [s.forecast] : []), ...s.queue, ...guest];
}

/** PLAN-164: the row at night: tomorrow's cards (from tonight's table without today's event, as the morning draws them),
 *  each walking in from its chip as the night's slide starts. The row keeps the room the buying screen gives it. */
export function NightCustomers({ s, night }: { s: GameState; night: NightRow }) {
  const items: RowItem[] = night.cards.map(({ c, up }) => (night.ms === null
    ? { key: `w${c.id}`, cls: 'dz-wait', card: up ? <PosterCard s={s} c={c} /> : <PosterBack c={c} /> }
    : { key: c.id, walk: { id: c.id, ms: night.ms, ref: night.walkIn }, card: up ? <PosterCard s={s} c={c} /> : <PosterBack c={c} /> }));
  return (
    <div class="dz-cust">
      <div class={`dz-label ${night.ms === null ? 'dz-wait' : ''}`}><b class="tk-label">Today's customers</b><small>price is per piece</small></div>
      <CardRow pageSize={printedTable ? 3 : 4} items={items} lines={rowLines(s, night.cards.filter((x) => x.up).map((x) => x.c))} zone="none" label="Tomorrow's customers, walking in" />
    </div>
  );
}

/**
 * Whether a card of today's row is drawn face up for stall `me` (null: nobody's stall, as on a shared phone before it
 * is handed over). A walk-in is face up for the stall looking, or once every stall has seen it (buying has ended; with
 * `walkInsDown` off, from the morning). With nobody looking only the second counts: the view then holds the card's
 * back alone, and drawing a front from it would show numbers the card does not have.
 */
export function cardUp(s: GameState, c: Customer, me: number | null): boolean {
  return !s.queue.includes(c) || (me !== null && !!c.seenBy?.includes(me)) || c.seenBy?.length === s.players.length;
}

/**
 * Today's customers while the stalls buy. `me`: the stall whose rack the bands and ticks speak of (null: nobody's, as
 * on a shared phone before it is handed over). `canPick`: a tap on a card picks it (the buying step).
 */
/** PLAN-164: tomorrow's customers at night, walking from the Tomorrow strip into the row on the buying screen (Game.tsx):
 *  `cards` with whether each is face up, `ms` the walk (null at dusk: they wait, out of sight, in their places), and
 *  `walkIn` (table.tsx) to send a card off as it is drawn. */
export interface NightRow { cards: { c: Customer; up: boolean }[]; ms: number | null; walkIn: (el: HTMLElement | null) => void }

export function DiceCustomers({ s, me, canPick, onScout }: { s: GameState; me: number | null; canPick: boolean; onScout?: (id: number) => void }) {
  useStockShown();
  const pick = useDicePick();
  const cards = buyingRow(s);
  const up = (c: Customer) => cardUp(s, c, me);
  const stock: Stock | null = me !== null && s.players[me] ? shownStock(me, s.players[me].stock) : null;
  const sel = canPick ? cards.find((c) => c.id === pick && up(c)) ?? null : null;
  // a pick does not outlive its screen
  useEffect(() => { if (!canPick && picked !== null) setDicePick(null); }, [canPick]);
  const holds = cards.map((c) => (stock && up(c) ? cardHold(s, c, stock) : null));
  // PLAN-165 (the owner, 2026-12-16): "in the buying phase, remove the cost and how much does it pay per card box, this
  // is to make it fit in one page without scrolling": no box under the cards (a picked card still lights the crates it
  // needs), so the row is as tall in the morning, at night and while the stalls buy
  const items: RowItem[] = cards.map((c, i) => {
    if (!up(c)) {
      const back = <PosterBack c={c} label={printedTable ? `Walk-in ${s.queue.indexOf(c) + 1}` : 'Walk-in'} />;
      return { key: c.id, card: onScout
        ? <button type="button" class="dz-scout" aria-label="A walk-in, face down. Tap to look at it" onClick={(e) => { e.stopPropagation(); onScout(c.id); }}>{back}</button>
        : back };
    }
    const said = `${posterLabel(s, c)}${holds[i]?.have ? ` Your rack holds ${holds[i]!.have} of its ${holds[i]!.of} pieces.` : ''}${canPick ? (sel === c ? ' Picked: the crates it needs are lit.' : ' Tap to light the crates it needs.') : ''}`;
    return {
      key: c.id, cls: sel === c ? 'sel' : '',
      card: <PosterCard s={s} c={c} held={holds[i]?.by} anchor={c.id > 0 ? `c${c.id}` : undefined} label={said} state={sel === c ? 'sel' : ''} pressed={canPick ? sel === c : undefined}
        onTap={canPick ? () => {
          setDicePick(sel === c ? null : c.id);
          if (printedTable && printedCustomerArt(c.name, c.guest)) {
            showPrinted({ name: c.name, guest: !!c.guest, lines: posterLines(s, c) });
          }
        } : undefined}
        mark={s.queue.includes(c) ? <i class="dz-walk" title="Walk-in"><Icon name="ear" size={13} /></i> : undefined} />,
    };
  });
  const lines = rowLines(s, cards.filter(up));
  // PLAN-156 (the owner, 2026-12-14): no "yellow ticks = pieces on your rack" line
  const hint = !canPick ? 'price is per piece' : 'tap one to light the crates it needs';
  return (
    <div class="dz-cust">
      <div class="dz-label"><b class="tk-label">Today's customers</b><small>{hint}</small></div>
      <CardRow items={items} lines={lines} zone="none" label="Today's customers" pageSize={printedTable ? 3 : 4} cls={lines > 2 ? 'tall' : ''} />
    </div>
  );
}

// ---------- the Wholesale Market ----------

/** A compartment of a crate: the dice of one fruit showing one number. */
export interface Comp { f: FruitId; pos: number; n: number; coming: number; fresh: boolean; green: boolean }
/** The compartments of a fruit's crate: one for each number its dice show (the freshest first), or the one its lorry
 *  fills when the crate is empty. `due`: dice still on today's lorry. */
export function crateComps(s: GameState, f: FruitId, market: Stock, due?: Stock | null): Comp[] {
  const view = market === s.market ? s : { ...s, market };
  const today = new Set(deliveryBoxes(s).filter((c) => c.f === f).map((c) => c.pos));
  const col = shownColumn(view, f);
  const live = col.filter(({ pos, n }) => n > 0 || (due?.[f]?.[pos] ?? 0) > 0);
  const boxes = live.length ? live : col.filter(({ pos }) => !!trackSlots(f).find((t) => t.pos === pos)?.entry).slice(0, 1);
  return boxes.map(({ pos, n }) => ({ f, pos, n, coming: due?.[f]?.[pos] ?? 0, fresh: today.has(pos), green: pos >= FRUIT[f].ripe.length }));
}
/** The word on a compartment: today's delivery, dice left from an earlier day, green (with the day it is ripe when the
 *  crate holds green dice of two ages), or nothing to sell. */
export function compWord(s: GameState, c: Comp, split: boolean): string {
  if (c.n + c.coming === 0) return 'None';
  if (c.green) return split ? `Ripe D${s.day + c.pos - (FRUIT[c.f].ripe.length - 1)}` : 'Green';
  return c.fresh ? 'Today' : 'Older';
}

/** What the awning's right end says. */
export interface AwnPill { kind: 'soon' | 'lit' | 'wait' | 'stop'; text: string }

function Lock() {
  return <svg class="dk-lock" viewBox="0 0 12 14" width="11" height="13" aria-hidden="true"><path d="M3.2 6V4.2a2.8 2.8 0 0 1 5.6 0V6" fill="none" stroke="currentColor" stroke-width="1.8" /><rect x="1.2" y="6" width="9.6" height="7" rx="1.4" fill="currentColor" /></svg>;
}

/** PLAN-164: the night's slide as the night's script sets it (table.tsx ShelfNight): undefined by day, null at dusk,
 *  its length in ms while it plays, 'done' once it is over. */
export type CrateNight = number | 'done' | null | undefined;
/** PLAN-164: how long one crate's dice take to lift off, and the most time between two crates (ms, normal speed; the
 *  owner's night extract, evening-animation.html). Every crate is cleared within the night's slide. */
export const CLEAR = { each: 450, gap: 120 } as const;

/** PLAN-164 (the owner): the market's leftover dice lift off their crates one crate after another, within the night's
 *  slide (`ms`), each crate then reads "Cleared"; `n` crates hold dice. Returns how many have been cleared so far. */
export function useClearing(root: { current: HTMLElement | null }, night: CrateNight): number {
  const [cleared, setCleared] = useState(0);
  const outs = useRef<Animation[][]>([]);
  const seen = useRef(0);
  useLayoutEffect(() => {
    if (night === undefined || night === null) { seen.current = 0; setCleared(0); return; }
    if (night === 'done') return;
    const el = root.current;
    const comps = el ? Array.from(el.querySelectorAll<HTMLElement>('[data-clear]')) : [];
    if (!el || !comps.length || isReduced() || typeof el.animate !== 'function') { setCleared(comps.length); return; }
    const each = Math.min(CLEAR.each, night / 2);
    const gap = comps.length > 1 ? Math.max(0, Math.min(CLEAR.gap, (night - each) / (comps.length - 1))) : 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    outs.current = [];
    comps.forEach((comp) => {
      const i = Number(comp.dataset.clear);
      outs.current[i] = Array.from(comp.querySelectorAll<HTMLElement>('.dk-stack, .dk-n')).map((x) => x.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-16px) scale(0.7)' }],
        { duration: each, delay: i * gap, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' }));
      timers.push(setTimeout(() => setCleared((n) => Math.max(n, i + 1)), i * gap + each));
    });
    return () => { timers.forEach(clearTimeout); outs.current.forEach((a) => a?.forEach((x) => x.cancel())); outs.current = []; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the clearing starts once, as the slide is given its length
  }, [night]);
  // a crate just cleared: its count and its faint die come back, as an empty crate's
  useLayoutEffect(() => {
    const el = root.current;
    for (let i = seen.current; i < cleared; i++) {
      const parts = outs.current[i];
      if (!parts || !el) continue;
      parts.forEach((x) => x.cancel());
      outs.current[i] = [];
      el.querySelectorAll<HTMLElement>(`[data-clear="${i}"] :is(.dk-stack, .dk-n)`).forEach((x) => { if (typeof x.animate === 'function') x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); });
    }
    seen.current = cleared;
  }, [cleared, root]);
  return cleared;
}

/** PLAN-185 (UX review 02, 03): today's demand for a fruit in the words of the market: the number the face-up cards
 *  want, and "walk-in" for a face-down card that wants it (its number is hidden): "3 + walk-in", "walk-in", "none today". */
export function wantWords({ demand, more }: { demand: number; more: boolean }): string {
  return demand ? `${demand}${more ? ' + walk-in' : ' wanted'}` : more ? 'walk-in' : 'none today';
}

/**
 * The Wholesale Market in a Dice Market. `shut`: the lorry is still unloading (nothing can be bought, the tags are
 * blank grey). `lit`: the fruit a picked customer still needs. `lorry`: drawn on the awning. The names other parts of
 * the table find a box by (`m-fruit-pos`, `mk-fruit`, `truck`) are kept. `night` (PLAN-164): the market is closed for
 * the night and the dice nobody bought are cleared, crate by crate, as the night's slide plays (`cleared`: how many
 * crates holding dice have been, useClearing; no hooks here: the print kit draws this as it stands).
 */
export function DiceCrates({ s, p, market, due, free, onPick, canPick, why, onPulse, shut, lit, pill, lorry, foot, night, cleared = 0 }: {
  s: GameState; p: number; market: Stock; due?: Stock | null; free?: boolean; onPick?: (f: FruitId, pos: number) => void; canPick?: (f: FruitId, pos: number) => boolean;
  why?: (f: FruitId, pos: number) => string | null; onPulse?: () => void; shut?: boolean; lit?: FruitId[]; pill?: AwnPill | null;
  lorry?: preact.ComponentChildren; foot?: preact.ComponentChildren; night?: CrateNight; cleared?: number;
}) {
  const pz = pulse(s);
  const chips = marketChips(s.event);
  const turn = printedTable && !shut && onPick && !pill ? 'Your turn' : null;
  // the compartments still holding dice, numbered in the order they are cleared
  let k = 0;
  return (
    <div class={`dk-market ${shut ? 'shut' : ''} ${night !== undefined ? 'dk-night' : ''}`}>
      {/* how many are wanted today: one pill a fruit in a row of their own above the market, next to the customers who
          want them, each over its crate (the owner, 2026-12-14, PLAN-156). Each is a button that opens today's demand. */}
      <div class="dk-wants">
        {LANES.map((f) => {
          const want = pz[FRUITS.indexOf(f)];
          return (
            <button type="button" class={`dk-pill ${f} ${want.demand === 0 && !want.more ? 'zero' : ''}`} data-a={`mk-${f}`} disabled={!onPulse} onClick={(e) => { e.stopPropagation(); onPulse?.(); }}
              aria-label={`${FRUIT[f].plural}: ${wantWords(want)} wanted today${want.more ? ' (a walk-in\'s number is hidden until buying ends)' : ''}`}>
              <i>{printedTable ? <img src={fruitIcon(f)} width={16} height={16} alt="" /> : <FruitSvg id={f} size={13} alt="" />}</i>
              <span>{printedTable ? `${want.more ? want.demand ? want.demand + '+' : '?' : want.demand} wanted` : wantWords(want)}</span>
            </button>
          );
        })}
      </div>
      <div class="dk-awning">
        <b data-a="truck">{printedTable ? 'Wholesale market' : 'Wholesale Market'}</b>
        <span class="dk-awn-how">Tap a price to buy</span>
        {lorry}
        {turn ? <span class="dk-awn-pill" role="status">{turn}</span> : pill ? <span class={`dk-awn-pill ${pill.kind}`} role="status">{pill.kind !== 'lit' && <Lock />}{pill.text}</span>
          : chips.slice(0, 1).map((c) => <span class={`dk-awn-pill chip ${c.up ? 'up' : 'down'}`}>{c.text}{c.fruit && <FruitSvg id={c.fruit} size={12} alt={marketChipFruit(c.fruit)} />}</span>)}
      </div>
      <div class="dk-crates">
        {LANES.map((f) => {
          const comps = crateComps(s, f, market, due).map((c) => {
            const at = c.n + c.coming > 0 && night !== undefined ? k++ : -1;
            // PLAN-164: a compartment cleared tonight holds nothing
            const gone = at >= 0 && (night === 'done' || at < cleared);
            return { ...c, at, gone, all: gone ? 0 : c.n + c.coming };
          });
          const rows = comps.length > 2;
          const split = comps.length === 2;
          const none = comps.every((c) => c.all === 0);
          return (
            <div class={`dk-crate ${f} ${split ? 'split' : ''} ${rows ? 'rows' : ''} ${none ? 'out' : ''} ${lit?.includes(f) ? 'need' : ''} c${Math.min(comps.length, 4)}`}>
              <div class="dk-comps">
                {comps.map((c) => {
                  const { pos, coming, all, gone } = c;
                  const n = gone ? 0 : c.n;
                  const ok = !shut && !!onPick && n > 0 && (!canPick || canPick(f, pos));
                  const quote = wholesalePrice(s, p, f, pos, free);
                  const cost = quote.price;
                  const tag = all ? eventTag(quote, 'market') : undefined;
                  const tagWords = free ? 'Free' : '$' + cost + (tag ? eventWords(quote) : '');
                  const stage = shownColumn(s, f).find((x) => x.pos === pos)?.stage ?? 'fresh';
                  const left = gone ? 'cleared tonight' : coming ? (n ? `${n} here, ${coming} more on today's lorry` : `${coming} on today's lorry`) : n ? `${n} left${c.fresh || c.green ? '' : ', from an earlier day'}` : 'sold out';
                  const no = shut ? 'The market opens in a moment' : !ok && n > 0 ? why?.(f, pos) ?? null : null;
                  const word = compWord(s, gone ? { ...c, n: 0, coming: 0 } : c, split || rows);
                  return (
                    <button type="button" class={`dk-comp ${ok ? 'pick' : all > 0 ? 'lock' : 'none'} ${c.green ? 'green' : c.fresh || all === 0 ? 'new' : 'old'} ${n === 0 && coming > 0 ? 'due' : ''}`}
                      data-a={`m-${f}-${pos}`} data-clear={c.at >= 0 ? c.at : undefined} disabled={!ok} onClick={(e) => { e.stopPropagation(); if (ok) onPick!(f, pos); }}
                      aria-label={`${FRUIT[f].name} die showing ${dieAt(pos)}${c.green ? ', green' : `, ${STAGE_WORD[stage]}`}, ${tagWords}, ${left}${no ? `. ${no}` : ''}${ok ? '. Tap to buy one' : ''}`} title={no ?? undefined}>
                      <span class="dk-in" aria-hidden="true">
                        {(split || rows) && <i class="dk-lab">{word}</i>}
                        <span class={`dk-stack ${all > 1 ? 'more' : ''}`} data-crate={`${f}-${pos}`}>
                          {printedTable && all > 0
                            ? <img class="dice-gem" src={pieceImage(f, pos + 1)} alt="" draggable={false} width={rows ? 18 : split ? 26 : 39} />
                            : <Gem f={f} pos={pos} size={rows ? 18 : split ? 26 : 34} ghost={all === 0} />}
                        </span>
                        <span class={`dk-n ${all > 9 ? 'wide' : ''}`}><b>{all}</b><small>left</small></span>
                      </span>
                      <span class="dk-tag" aria-hidden="true" data-event-price={tag}>
                        {gone ? 'Cleared' : all === 0 ? 'Sold out' : free ? 'Free' : <>
                          {ok && !tag && <i class="dk-plus">+</i>}
                          {!ok && !shut && <Lock />}{s.config.r7 && tag && <del class="r7-tag-old">${quote.beforeEvent}</del>}${cost}
                        </>}
                      </span>
                    </button>
                  );
                })}
              </div>
              {foot && f === LANES[0] && <span class="dice-sr" role="status">{foot}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The turns whose page has been brought down to the price tags (once each: after that the page is the player's). */
let broughtDown = '';

/** Where "price tags below" stands over your rack so that it covers no price tag in view: `spans` are the tags in the
 *  band it would lie in, as [left, right]; `from`..`to` is the market's width. The widest free stretch takes it: the
 *  whole pill where 190px are free, a shorter one from 92px, the arrow alone from 48px (the pill's middle, and how much
 *  of it is drawn). With no free stretch that wide the whole pill stands in the middle, as it did. */
export function belowSpot(spans: [number, number][], from: number, to: number): { x: number; form: 'full' | 'short' | 'arrow' } {
  const mid = Math.round((from + to) / 2);
  if (!spans.length) return { x: mid, form: 'full' };
  const cut = [...spans].sort((a, b) => a[0] - b[0]);
  let at = from;
  let best: [number, number] = [from, from];
  for (const [l, r] of [...cut, [to, to] as [number, number]]) {
    if (l - 4 - at > best[1] - best[0]) best = [at, l - 4];
    at = Math.max(at, r + 4);
  }
  const wide = best[1] - best[0];
  if (wide < 48) return { x: mid, form: 'full' };
  return { x: Math.round((best[0] + best[1]) / 2), form: wide >= 190 ? 'full' : wide >= 92 ? 'short' : 'arrow' };
}

/**
 * A screen too short for the whole market (the page scrolls there). As this stall's buying turn starts the page is
 * brought down once, so that every price tag and the line of what the rivals bought are in view (`turn` names the
 * turn). If the page is scrolled back up, a button over the rack says that price tags lie under it and brings them
 * back; it stands where it covers no price tag. It is drawn only on this stall's buying turn.
 */
export function TagsBelow({ turn }: { turn: string }) {
  const [at, setAt] = useState<{ gap: number; top: number; x: number; form: 'full' | 'short' | 'arrow' }>({ gap: 0, top: 0, x: 0, form: 'full' });
  // leaving the table (Home, a new game) forgets the turn, so coming back to it brings the page down again
  useEffect(() => () => { broughtDown = ''; }, []);
  useEffect(() => {
    const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const measure = () => {
      const crates = document.querySelector('.dk-crates');
      const rack = document.querySelector('.dice-table > .my-stall');
      if (!crates || !rack) return;
      const box = crates.getBoundingClientRect();
      const top = Math.round(rack.getBoundingClientRect().top);
      const gap = Math.max(0, Math.round(box.bottom) - top);
      const spans: [number, number][] = [];
      for (const tag of crates.querySelectorAll('.dk-tag')) {
        const r = tag.getBoundingClientRect();
        if (r.bottom > top - 50 && r.top < top - 6) spans.push([r.left, r.right]);
      }
      const spot = belowSpot(spans, box.left, box.right);
      setAt((was) => (was.gap === gap && was.top === top && was.x === spot.x && was.form === spot.form ? was : { gap, top, ...spot }));
    };
    measure();
    // the turn starts: down to the tags, once (the table has settled by the next frame)
    const down = () => {
      if (broughtDown === turn) return;
      broughtDown = turn;
      const page = document.documentElement;
      if (page.scrollHeight - window.innerHeight > 4) window.scrollTo({ top: page.scrollHeight, behavior: calm() ? 'auto' : 'smooth' });
    };
    const soon = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(down) : 0;
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    const crates = document.querySelector('.dk-crates');
    const seen = crates && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (crates && seen) seen.observe(crates);
    return () => {
      if (soon && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(soon);
      window.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); seen?.disconnect();
    };
  }, [turn]);
  if (at.gap < 12) return null;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <button type="button" class={`dk-below ${at.form}`} data-a="dice-tags-below" style={`top:${at.top - 50}px;left:${at.x}px`} aria-label="Price tags below: show them"
      onClick={(e) => { e.stopPropagation(); window.scrollTo({ top: document.documentElement.scrollHeight, behavior: calm ? 'auto' : 'smooth' }); }}>
      <span><i aria-hidden="true">▼</i>{at.form !== 'arrow' && (at.form === 'full' ? ' Price tags below' : ' Tags')}</span>
    </button>
  );
}

/** What the awning says to the stall on this phone while the stalls buy (null: nothing to say; today's price change
 *  shows there instead). `mine`: this stall may buy now. `sel`: the customer picked. */
export function awnPill(s: GameState, viewer: number, opening: boolean, mine: boolean, sel: Customer | null, now: number | null): AwnPill | null {
  if (opening || s.phase !== 'buy') return { kind: 'soon', text: 'Opening soon' };
  const pl = s.players[viewer];
  if (!mine) {
    const who = now !== null && now !== viewer ? s.players[now]?.name : null;
    return who ? { kind: 'wait', text: `${who}${who.endsWith('s') ? '\'' : '\'s'} turn` } : null;
  }
  if (pl && pl.boughtToday >= buyLimit(pl, s.config)) return { kind: 'stop', text: 'Limit reached' };
  if (pl && count(pl.stock) >= shelfSize(pl, s.config)) return { kind: 'stop', text: 'Rack full' };
  if (sel) return { kind: 'lit', text: `Lit = ${lookOf(sel.name).title.split(' ').pop()} needs it` };
  return null;
}

// ---------- who buys first (while the lorry unloads) ----------

/**
 * Today's buying order as a panel: every stall in the order it buys in, the first on mustard, this phone's stall with
 * a dashed frame. It is drawn only while the lorry unloads. The First token's own beat (firstShown.ts) is kept: until
 * the token has landed the panel does not say who buys first.
 */
export function BuyingOrder({ s, viewer, named }: { s: GameState; viewer: number; /** A shared phone: nobody is "You". */ named: boolean }) {
  useCashShown();
  const token = shownToken(s);
  const list = s.order.filter((p) => !!s.players[p]);
  const first = token.landed ? list[0] : token.at;
  // PLAN-149: on Day 1 each stall's cash under its place is its starting cash, which goes by the buying order.
  const seatCash = s.day === 1 && new Set(diceRules(s.config).seatCash.slice(0, list.length)).size > 1;
  const who = token.landed && list.length ? (list[0] === viewer && !named ? 'You buy first' : `${s.players[list[0]].name} buys first`) : 'Who buys first';
  return (
    <div class={`dz-order n${list.length}`} role="group" aria-label={`Buying order: ${list.map((p, k) => `${ordOf(k)} ${p === viewer && !named ? 'you' : s.players[p].name}${seatCash ? `, starts with $${s.players[p].cash}` : ''}`).join(', ')}${seatCash ? '. Later buyers start with more cash' : ''}`}>
      <h3><b>Buying order</b><small>{seatCash ? 'later buyers: more cash' : 'no. 1 picks first'}</small></h3>
      <div class="dz-steps" aria-hidden="true">
        {list.map((p, k) => {
          const pl = s.players[p];
          return (
            <div class={`dz-step ${first === p ? 'first' : ''} ${p === viewer && !named ? 'me' : ''}`} data-a={first === p ? 'first-token' : undefined}>
              <b>{ordOf(k)}</b>
              <Swatch p={p} who={p === viewer ? shownAvatar(s.players, p) : pl.avatar} look={pl.look} size={32} />
              <span>{p === viewer && !named ? 'You' : pl.name}</span>
              <small>${shownCash(p, pl.cash)}</small>
            </div>
          );
        })}
      </div>
      <div class="dz-order-ft"><span>{who}…</span></div>
    </div>
  );
}

// ---------- what the rivals bought this morning ----------

/** The dice a stall bought today, one mark for each, in the board's lane order (green mangoes pale). Read from the
 *  stall's public purchases, which the game shows while the stalls buy and blanks afterwards. */
export function picksOf(s: GameState, p: number): { f: FruitId; green: boolean; pos: number }[] {
  if (s.phase !== 'buy') return [];
  const b = s.players[p]?.boughtFruit;
  if (!b) return [];
  return LANES.flatMap((f) => {
    const t = b[f] ?? [];
    const n = shownBought(p, f, t.reduce((a, x) => a + x, 0));
    return t.flatMap((qty, pos) => Array.from({ length: qty }, () => ({ f, pos, green: pos >= FRUIT[f].ripe.length }))).reverse().slice(0, n);
  });
}
const picksWords = (picks: { f: FruitId; green: boolean }[]): string => (picks.length
  ? LANES.map((f) => ({ f, n: picks.filter((x) => x.f === f).length })).filter((x) => x.n).map((x) => `${x.n} ${(x.n === 1 ? FRUIT[x.f].name : FRUIT[x.f].plural).toLowerCase()}`).join(', ')
  : 'nothing');

/** The strip's parts: the stall buying now (when it is not this phone's), the rivals that have bought, the rivals
 *  still to buy. In today's buying order. */
export interface StripNow { live: number | null; done: number[]; next: number[] }
export function stripOf(s: GameState, viewer: number, now: number | null): StripNow {
  const at = now === null ? s.turn : s.order.indexOf(now);
  const rivals = s.order.filter((p) => p !== viewer && !!s.players[p]);
  return {
    live: now !== null && now !== viewer ? now : null,
    done: rivals.filter((p) => s.order.indexOf(p) < at),
    next: rivals.filter((p) => s.order.indexOf(p) > at),
  };
}

/**
 * The rival activity strip. PLAN-155: every stall in sight, nothing to swipe: a stall shows its place, face, what it
 * bought and its cash (the name is in its label), and the line wraps to a second row when it is full. `now`: the stall buying, as
 * the table shows it (a stall whose dice are still travelling counts as buying). Never a rival's rack: only what it
 * bought this morning, and its cash.
 */
export function BuyStrip({ s, viewer, now }: { s: GameState; viewer: number; now: number | null }) {
  useCashShown();
  const { live, done, next } = stripOf(s, viewer, now ?? heldBuyer() ?? null);
  const face = (p: number, size: number) => <Swatch p={p} who={s.players[p].avatar} look={s.players[p].look} size={size} />;
  const marks = (p: number) => {
    const picks = picksOf(s, p);
    return picks.length ? <span class="dz-picks">{picks.map((x) => <PickIcon f={x.f} green={x.green} />)}</span> : <span class="dz-nopick">nothing</span>;
  };
  return (
    <div class="dz-strip" role="group" aria-label="What the other stalls bought this morning">
      {live !== null && (
        <span class="dz-live" data-a={`p${live}`} role="status" aria-label={`${s.players[live].name} is buying: ${picksWords(picksOf(s, live))} so far`}>
          {face(live, 22)}<b>{s.players[live].name}</b><em>is buying:</em>{picksOf(s, live).length > 0 ? marks(live) : <span class="dz-dots" aria-hidden="true">…</span>}
          <span class="dz-count" aria-hidden="true">{shownBoughtCount(live, s.players[live].boughtToday) > 0 && `+${shownBoughtCount(live, s.players[live].boughtToday)}`}</span>
        </span>
      )}
      <span class="dz-run" role="group" tabIndex={0} aria-label="The stalls that have bought and the stalls still to buy">
        {done.map((p) => (
          <span class="dz-done" data-a={`p${p}`} role="img" aria-label={`${ordOf(s.order.indexOf(p))}, ${s.players[p].name}: bought ${picksWords(picksOf(s, p))}, $${shownCash(p, s.players[p].cash)} left`}>
            <i class="dz-ord">{ordOf(s.order.indexOf(p))}</i>{face(p, 22)}{marks(p)}<b class="dz-cash" data-a={`p${p}-cash`}>${shownCash(p, s.players[p].cash)}</b>
          </span>
        ))}
        {next.length > 0 && (
          <span class="dz-next" aria-label={`${done.length > 0 || live !== null ? 'Then' : 'To buy'}: ${next.map((p) => `${ordOf(s.order.indexOf(p))} ${s.players[p].name}`).join(', ')}`}>
            <span aria-hidden="true">{done.length > 0 || live !== null ? 'then' : 'to buy'}</span>
            {next.map((p) => <span class="dz-nx" aria-hidden="true"><b>{ordOf(s.order.indexOf(p))}</b>{face(p, 20)}</span>)}
          </span>
        )}
        {!done.length && !next.length && live === null && <span class="dz-next">No other stall buys today</span>}
      </span>
    </div>
  );
}

// ---------- your rack's heading while you buy ----------

/** The line over your rack while the stalls buy: how many of today's dice you have bought and the cash you have left
 *  (one mustard pill once the day's limit is reached, as in the drawings). */
export function RackBuyHead({ s, p, mine }: { s: GameState; p: number; mine: boolean }) {
  useCashShown();
  const pl = s.players[p];
  if (!pl) return null;
  const limit = buyLimit(pl, s.config);
  const bought = shownBoughtCount(p, pl.boughtToday);
  const cash = shownCash(p, pl.cash);
  const full = bought >= limit;
  if (printedTable) return <span class="dz-rackhd pt-bought">{bought} of {limit} bought</span>;
  return (
    <span class={`dz-rackhd ${mine ? 'turn' : ''}`}>
      {/* PLAN-186 (the owner's UX mockups): "$12 LEFT" at the rack's right; how many are bought is in the step bar */}
      <span class="dice-sr">{`Bought ${bought} of ${limit}`}</span>
      <span class={`dz-left ${full ? 'full' : ''}`} role="img" aria-label={`Cash left: $${cash}`}><em>left</em><b>${cash}</b></span>
    </span>
  );
}

// ---------- the step bar's words while the stalls buy ----------

/** What the step bar says from the morning to the last stall's purchase. `opening`: the lorry is unloading; `mine`:
 *  this stall may buy now; `now`: the stall buying, as the table shows it; `shared`: a shared phone (nobody is "You"). */
export function buyLine(s: GameState, viewer: number, o: { opening: boolean; mine: boolean; now: number | null; shared: boolean }): { step: string; text: string; turn: boolean } {
  if (s.phase === 'morning') return { step: 'Morning', text: `Day ${s.day} · customers, event and lorry`, turn: false };
  if (o.opening || s.phase !== 'buy') return { step: 'Lorry', text: 'Unloading · the market opens in a moment', turn: false };
  const pl = s.players[viewer];
  if (o.mine && pl) {
    const limit = buyLimit(pl, s.config);
    const b = pl.boughtToday;
    // PLAN-156: the owner, 2026-12-14: no "tap a price tag to buy that die"
    // PLAN-186 (the owner's UX mockups): "Your turn · 2 of 5 bought"
    return { step: 'Buy', text: `${o.shared ? `${pl.name}'s turn` : 'Your turn'} · ${b} of ${limit} bought`, turn: true };
  }
  const who = o.now !== null ? s.players[o.now]?.name ?? null : null;
  if (o.now === viewer && !o.shared) return { step: 'Buy', text: 'Your turn next', turn: false };
  const at = s.order.indexOf(viewer);
  const nowAt = o.now === null ? s.turn : s.order.indexOf(o.now);
  const word = o.shared || at < 0 ? '' : at < nowAt ? 'you are done' : at === nowAt + 1 ? 'you buy next' : `you buy ${nth(at + 1)}`;
  return { step: 'Buy', text: who ? `${who} is buying${word ? ` · ${word}` : ''}` : 'Buying', turn: false };
}

/** PLAN-146, Dice Market: under "Waiting for …", who buys after that stall (from the buying order, which everyone sees). */
export function thenBuys(s: GameState, buyer: number): string {
  const at = s.order.indexOf(buyer);
  const next = at < 0 ? [] : s.order.slice(at + 1).map((p) => s.players[p]?.name ?? '').filter((n) => n !== '');
  return next.length === 0 ? 'selling starts after' : `then ${next.length > 2 ? `${next.length} more stalls buy` : `${next.join(' and ')} ${next.length > 1 ? 'buy' : 'buys'}`} · selling starts after`;
}

/** PLAN-186 (the owner's UX mockups, frames 02 to 04): the hint under the market on your buying turn: what today's
 *  purchases become (green), or that the walk-ins show only their fruit until buying ends. */
export function buyHint(s: GameState, p: number): { text: string; tone: 'tip' | 'good' } {
  const note = shownBoughtCount(p, s.players[p]?.boughtToday ?? 0) > 0 ? boughtNote(s, p) : '';
  if (note) return { text: `Bought today: ${note}.`, tone: 'good' };
  if (s.queue.some((c) => !c.seenBy?.includes(p))) return { text: 'Walk-in cards show fruit types only. Quantities are still hidden.', tone: 'tip' };
  return { text: 'Tap a price to buy a die. Tap a customer to light the crates they need.', tone: 'tip' };
}
