// Decision panels: price cards for setting secret prices and upgrade cards for the evening.
// (A rival's stall opens below their seat; see RivalDrop in table.tsx.)
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { boxOf } from './anim';
import { believe, planPrices } from '../engine/ai';
import { FAVOURS, FRUIT, FRUITS, MAX_UPGRADES, UPGRADES, UPGRADE_COLOUR, acceptsStage, lookOf, stageAt, type FavourId, type FruitId, type TraitId, type UpgradeId } from '../engine/data';
import {
  canPlayFavour, canUpgrade, charmerKeep, count, crateCounts, diceRules, favourBonus, forSale, handLimit, isDraftNight, maxPrice, minPrice, nightOutlook, rowCount, shadeCap, shadePick, shelfSize,
  specialtyPick, upgradesInGame, validatePrices, type Crate, type Customer, type GameState, type Post,
} from '../engine/game';
import { closingNote, heatwaveLine, tonightText } from '../engine/story';
import { tagOf } from '../net/looks';
import { Coin, Face, Fruit } from './art';
import {
  SEEN_WALK_IN, buyerCap, buyersFor, customersWanted, nextLorryName, orderDueFor, orderPay, orderTakesPos, orderTitle, orderWanted, stallWantText, LANES,
} from './boardModel';
import { ART_SIZE, CardArt, UpgradeCard } from './cards';
import { upgradeArt, upgradeFocus } from './deckArt';
import { STAGE_LETTER, STAGE_WORD } from './ticket';
import { diceMode, pieceMark } from './diceMode';
import { colourName, upgradeColour, upgradePrice, upgradeText } from './diceWords';
import { Gem } from './gem';
import { Icon, type IconName } from './icons';
import { FavourMini } from './phoneCards';
import { TIE_ORDER, TIE_ORDER_CARD } from './rulesText';
import { nth, pricingTable } from './game/pricingTable';
import { freshWarn, nightSteps, tonightWord } from './game/tonight';
import { noteOffer } from './game/dayBeats';
import { priorityNote } from './game/evening';
import { drawCloser, useReach, type Holding } from './game/reach';
import { daySoldLine } from './game/dayWords';
import { MarketDayPopup } from './FirstTime';
import { marketDayIntro, marketDayRead } from './tutorial';

// ---------- favour cards ----------

export function FavourRow({ s, p, phase, onCard }: { s: GameState; p: number; phase: string; onCard: (i: number) => void }) {
  const pl = s.players[p];
  if (!pl.favours.length) return null;
  return (
    <div class="fav-row">
      {pl.favours.map((id: FavourId, i) => <FavourMini id={id} ready={FAVOURS[id].when === phase && !canPlayFavour(s, p, i)} bonus={favourBonus(s.config, pl, id)} onOpen={() => onCard(i)} />)}
    </div>
  );
}

// ---------- stocking: fill your crate (PLAN-085, the approved Stocking screen) ----------
// Stocking and pricing are two steps of the one sheet that stays on the table from stocking to the day's takings
// (game/panels/DaySheet.tsx holds the sheet and its state). The views here are drawn from their state alone (no
// hooks, so tests can draw them); each has its own main button, which takes the action bar's place.

/** Where filling your stall starts: nothing out (owner's choice, PLAN-061); you add each piece yourself. */
export function startingCrate(s: GameState, p: number): Crate {
  const pl = s.players[p];
  return Object.fromEntries(FRUITS.map((f) => [f, new Array<number>(pl.stock[f].length).fill(0)])) as Crate;
}

/**
 * The crate "Auto load" fills (the owner, 2026-11-13): for every fruit wanted today, as many pieces as are wanted
 * (the shelf row's "N wanted"), or every ripe piece on the shelf when there are fewer. Pieces already in the crate
 * count towards it and stay where they are. The pieces added are the oldest a customer who wants that fruit would take
 * (oldest first is the game's own way to fill a crate, rules 12), so nothing goes out that nobody would buy. A fruit
 * nobody wants is left on the shelf. Your own crate only: nothing here looks at a rival.
 * S2 (PLAN-107): on its due day the standing order you hold is filled first, the way the rush fills it: from the
 * crate, Fresh or Okay pieces, freshest first. Pieces already in the crate go to it first; then the freshest such
 * pieces on the shelf are added for it, up to what it asks. The customers' pieces come after, as above.
 */
export function autoCrate(s: GameState, p: number, crate: Crate): Crate {
  const pl = s.players[p];
  const out = Object.fromEntries(FRUITS.map((f) => [f, pl.stock[f].map((_, pos) => crate[f]?.[pos] ?? 0)])) as Record<FruitId, number[]>;
  for (const f of FRUITS) {
    const buyers = buyersFor(s, f);
    const t = out[f];
    let inCrate = t.reduce((a, n) => a + n, 0);
    // The standing order takes its pieces from the crate before any customer is served.
    let order = orderWanted(s, p, f);
    for (let pos = t.length - 1; pos >= 0 && order > 0; pos--) {
      if (!orderTakesPos(f, pos)) continue;
      const from = Math.min(order, t[pos]);
      order -= from;
      inCrate -= from;
      const k = Math.min(order, (pl.stock[f][pos] ?? 0) - t[pos]);
      if (k > 0) { t[pos] += k; order -= k; }
    }
    let need = customersWanted(s, p, f) - inCrate;
    for (let pos = 0; pos < FRUIT[f].ripe.length && need > 0; pos++) {
      if (!buyers.some((x) => acceptsStage(x.c.pref, stageAt(f, pos)))) continue;
      const k = Math.min(need, (pl.stock[f][pos] ?? 0) - t[pos]);
      if (k <= 0) continue;
      t[pos] += k;
      need -= k;
    }
  }
  return out;
}

/** The name of a box of the shelf: its fruit and its place ("apple-2"). A piece in the crate carries it, so it knows
 *  which row it came from. */
export const boxKey = (f: FruitId, pos: number) => `${f}-${pos}`;

/** What a row of the shelf says under "2 on shelf": who wants it, what an older piece loses, what tonight does to it. */
export function shelfRowText(s: GameState, p: number, f: FruitId, pos: number): string {
  const stage = stageAt(f, pos);
  const night = tonightWord(s, p, f, pos);
  if (stage === 'unripe') {
    const nights = pos - FRUIT[f].ripe.length + 1;
    const g = `Still ${STAGE_WORD.unripe}`;
    return night.text === 'ripe tomorrow' ? `${g} · ripe tomorrow` : nightSteps(s, p, f, pos) === 1 ? `${g} · ripe in ${nights} nights` : g;
  }
  const drop = FRUIT[f].drop[pos] ?? 0;
  const best = Math.max(0, ...buyersFor(s, f).map((x) => x.max));
  // S2: on its due day a row the standing order takes from says so first. The order pays its own price whatever the
  // freshness, so the customers' price words follow only when customers want the fruit too.
  const customers = customersWanted(s, p, f) > 0;
  const forOrder = orderWanted(s, p, f) > 0 && orderTakesPos(f, pos);
  return [
    stallWantText(s, p, f, pos),
    diceMode() ? '' : drop ? (customers || !forOrder ? `${STAGE_WORD[stage]} sells $${drop} less` : '') : customers ? `best price $${best}` : '',
    night.text === 'juice tonight' ? night.text : '',
  ].filter(Boolean).join(' · ');
}

/**
 * PLAN-123 (finding 3): a shelf row's count in the same words on screen and in its spoken label. The crate is filled
 * from the shelf, so a piece in the crate is still one you own: "1 owned" beside "1 in crate" (the − and + say the
 * crate's part; the spoken label also says how many stay on the shelf), never "1 on shelf" beside "1 in crate" for one
 * piece. `k`: how many are in the crate (null: green, not for sale).
 */
export function ownedLine(n: number, k: number | null): string {
  return k === null ? `${n} owned · not ripe` : `${n} owned`;
}
export function rowWords(f: FruitId, word: string, n: number, k: number | null): string {
  return `${FRUIT[f].name}, ${word}: ${n} owned${k === null ? ', not ripe yet' : `, ${k} in your crate, ${n - k} stay on your shelf`}`;
}

/** PLAN-123: what tonight costs a row, as a tag that stands out: it spoils tonight, or (a Fresh piece) it is Okay
 *  tomorrow and Premium customers stop buying it. Null when neither. */
export function rowWarn(s: GameState, p: number, f: FruitId, pos: number) {
  const w = freshWarn(s, p, f, pos);
  return w ? <em class={`ds-warn ${w.bad ? 'bad' : ''}`}>{w.text}</em> : null;
}

/**
 * Stocking, drawn from its state: your crate with the pieces in it, then one row for every box of your shelf that
 * holds fruit, with − and + on the ripe ones; green fruit is shown but is not for sale. `landed`: the pieces drawn in
 * the crate (a piece on its way there is drawn when it lands; without it, every piece of `crate`). `waiting`: your
 * stall is open and the rivals are still opening theirs, so nothing can be changed.
 */
export function StallPanelView({ s, p, crate, landed, waiting, onStep }: {
  s: GameState; p: number; crate: Crate; landed?: Crate; waiting?: boolean;
  onStep: (f: FruitId, pos: number, d: number, row?: Element | null) => void;
}) {
  const pl = s.players[p];
  const counts = crateCounts(crate);
  const total = FRUITS.reduce((a, f) => a + (counts[f] ?? 0), 0);
  const ripe = count(pl.stock, undefined, true);
  // The last day: anything left tonight is worth $0 (rules 20: no jam maker).
  const note = s.day >= s.config.days ? closingNote(s, p)?.stocking ?? null : null;
  // One row for every box of your shelf that holds fruit: the board's lane order, the freshest box first.
  const rows = LANES.flatMap((f) => pl.stock[f].map((n, pos) => ({ f, pos, n, stage: stageAt(f, pos) })).filter((x) => x.n > 0).reverse());
  const drawn = landed ?? crate;
  const pieces = LANES.flatMap((f) => (drawn[f] ?? []).flatMap((n, pos) => Array.from({ length: n }, () => ({ f, pos, stage: stageAt(f, pos) }))).reverse());
  return (
    <div class={`ds-stock stall-panel ${waiting ? 'waiting' : ''}`}>
      {/* The heading and your crate stay in view while a long shelf scrolls under them. */}
      <div class="ds-stick">
        <div class="ds-lab-row"><b class="ds-lab">Fill your crate</b><span>{`${total} of ${ripe} ripe in your crate`}</span></div>
        <div class="ds-crate" id="my-crate" aria-label={`Your crate: ${total} in it`}>
          <i class="ds-sw" aria-hidden="true" /><span class="ds-lab">Your crate</span>
          <span class="ds-pcs">
            {pieces.length ? pieces.map((x) => <span class={`crate-piece ds-pcx st-${x.stage}`} data-box={boxKey(x.f, x.pos)}>{diceMode() ? <Gem f={x.f} pos={x.pos} size={24} /> : <><Fruit id={x.f} size={18} stage={x.stage} /><i class={`ds-lamp st-${x.stage}`}>{pieceMark(x.stage, x.pos)}</i></>}</span>)
              : total === 0 && <span class="ds-none">empty</span>}
          </span>
        </div>
      </div>
      {note && <div class="ds-info warn">{note}</div>}
      {ripe === 0 && <div class="ds-info">You have no ripe fruit to sell today.</div>}
      <div class={`ds-rows ${rows.length > 4 ? 'many' : ''}`}>
        {rows.map(({ f, pos, n, stage }) => {
          const k = crate[f]?.[pos] ?? 0;
          const sell = stage !== 'unripe';
          const word = STAGE_WORD[stage];
          return (
            <div class={`ds-srow ${f} ${sell ? '' : 'off'} ${k ? 'in' : ''}`} data-box={boxKey(f, pos)} aria-label={rowWords(f, word, n, sell ? k : null)}>
              <div class="ds-info-cell">
                {diceMode() ? <Gem f={f} pos={pos} size={40} /> : <><i class={`ds-lamp lg st-${stage}`} aria-hidden="true">{pieceMark(stage, pos)}</i><Fruit id={f} size={26} stage={stage} /></>}
                <span class="ds-txt"><b>{ownedLine(n, sell ? k : null)}</b><span>{shelfRowText(s, p, f, pos)}</span>{rowWarn(s, p, f, pos)}</span>
              </div>
              {sell && !waiting && (
                <span class="mini-step">
                  <button type="button" class="ds-st" aria-label={`One less ${word} ${FRUIT[f].name.toLowerCase()}`} disabled={k <= 0} onClick={(e) => onStep(f, pos, -1, e.currentTarget.closest('.ds-srow'))}>−</button>
                  <b class="ds-amt"><span>{k}</span><small>in crate</small></b>
                  <button type="button" class="ds-st" aria-label={`One more ${word} ${FRUIT[f].name.toLowerCase()}`} disabled={k >= n} onClick={(e) => onStep(f, pos, 1, e.currentTarget.closest('.ds-srow'))}>+</button>
                </span>
              )}
              {sell && waiting && <b class="ds-amt still"><span>{k}</span><small>in crate</small></b>}
            </div>
          );
        })}
      </div>
      <div class="ds-note">
        <b class="ds-lab">Only the crate sells today</b>
        <span>Your crate is filled from your shelf. Pieces in it still take their shelf space ({count(pl.stock)} of {shelfSize(pl)} used).</span>
        <span>Rivals see how many pieces are in your crate, but not which fruit or your price.</span>
      </div>
    </div>
  );
}

/** Stocking's buttons, in the action bar's place: "Auto load" (what is wanted, autoCrate; greyed when the crate
 *  already holds it) beside the main button. S2: `stake`, the stake of a standing order this stall holds and could
 *  deliver today: with an empty crate the button then says what that costs, never "Sell nothing today". */
export function StallBar({ total, onSubmit, onAuto, stake }: { total: number; onSubmit: () => void; onAuto?: (() => void) | null; stake?: number }) {
  return (
    <div class="pp-lock">
      <div class="tk-pair">
        {onAuto !== undefined && (
          <button type="button" class="btn ghost tk-auto" disabled={!onAuto} onClick={onAuto ?? undefined}>Auto load <small class="btn-sub">what's wanted</small></button>
        )}
        <button type="button" class="btn primary big wide tk-go" onClick={onSubmit}>
          {/* PLAN-123: the step this button leads to is secret pricing, so it says so (it said "Open my stall") */}
          {total ? <>Set secret prices <small class="btn-sub">{total} out</small></>
            : stake !== undefined ? <>Deliver nothing today <small class="btn-sub">${stake} stake lost</small></>
            : 'Sell nothing today'}
        </button>
      </div>
    </div>
  );
}

/** S2: the stake of the standing order stall `p` holds and could deliver today (its shelf has a piece the order
 *  takes), or undefined. */
export function stakeAtRisk(s: GameState, p: number): number | undefined {
  const o = orderDueFor(s, p);
  return o && orderWanted(s, p, o.fruit) > 0 ? o.staked ?? o.stake : undefined;
}

// ---------- pricing (PLAN-085, the approved Pricing screen) ----------

/** Prices pre-filled from the planner for every fruit you put out. */
export function startingPrices(s: GameState, p: number): Record<string, number> {
  const plan = planPrices(s, p).posts;
  return Object.fromEntries(FRUITS.filter((f) => forSale(s, p, f) > 0).map((f) => [f, plan.find((b) => b.fruit === f)?.price ?? minPrice(s, f)]));
}

/** The prices as they would be sealed now: one for each fruit put out, never over today's limit. */
export function postsOf(s: GameState, p: number, vals: Record<string, number>): Post[] {
  return FRUITS.filter((f) => forSale(s, p, f) > 0).map((f) => ({ fruit: f, price: Math.min(vals[f] ?? minPrice(s, f), maxPrice(s, f)) }));
}

/** How the game breaks a tie, and where this stall stands in today's line-up (the last of the tie-breaks), in one line
 *  (the pricing sheet at the round table). */
export function tieOrderLine(s: GameState, p: number): string {
  const at = s.order.indexOf(p);
  return `Ties: ${TIE_ORDER}.${at >= 0 ? ` You bought ${nth(at + 1)}.` : ''}`;
}

/**
 * Pricing, the sheet that slides up from the foot of the round table (PLAN-099, flow A), drawn from its state (no
 * hooks, so tests can draw it): one row for each fruit in your crate with the freshness of its pieces, what is wanted,
 * the best price, and its own − and +; then how a tie falls, and a reminder when you hold Favoured Trade. The crates
 * round the table above it show the rest: yours with your tags as you set them, the rivals' as face-down squares.
 * Rules 15: the rivals' crates are shut, so "wanted" and "best price" are worked out on the same guess the suggested
 * prices use (engine/ai believe: only how many pieces each rival put out), never on a rival's real crate or price.
 */
export function PriceSheetView({ s, p, vals, notice, onPrice, onNotice }: {
  s: GameState; p: number; vals: Record<string, number>; notice: boolean;
  onPrice: (f: FruitId, price: number) => void; onNotice: (open: boolean) => void;
}) {
  const pl = s.players[p];
  const mine = pricingTable(s, p).seats.find((x) => x.me);
  const fruits = LANES.filter((f) => forSale(s, p, f) > 0);
  const b = believe(s, p, false);
  // S2: on its due day the standing order takes its pieces from the crate before any customer, and pays its own price
  // for each, whatever price is set here. A note under the rows says so; a row's words are about the rest.
  const o = orderDueFor(s, p);
  const toOrder = o ? forSale(s, p, o.fruit) - rowCount(s, p, o.fruit) : 0;
  const orderNote = o && toOrder > 0 ? orderPriceNote(orderTitle(o), toOrder, forSale(s, p, o.fruit), orderPay(s, p, o)) : null;
  return (
    <div class="ps-in">
      <div class="ps-head">
        <b class="ds-lab">Your secret prices</b>
        <button type="button" class="pp-info" aria-label="How the bell works" onClick={() => onNotice(true)}>i</button>
        <span>One price for each fruit</span>
      </div>
      {fruits.length === 0 && <div class="ds-info">Your crate is empty today.</div>}
      <div class={`ps-rows n${fruits.length}`}>
        {fruits.map((f) => {
          const price = Math.min(vals[f] ?? minPrice(s, f), maxPrice(s, f));
          const lo = minPrice(s, f);
          const lines = buyersFor(b, f);
          const top = Math.max(0, ...lines.map((x) => buyerCap(b, p, f, x).cap));
          const best = Math.max(0, ...lines.map((x) => x.max));
          const hi = Math.min(maxPrice(s, f), Math.max(1, top) + 2);
          const wanted = lines.reduce((a, x) => a + x.w.qty, 0);
          const dots = mine?.fruits.find((x) => x.f === f)?.dots ?? [];
          const out = forSale(s, p, f);
          const word = dots[0] && dots[0] !== 'fresh' ? STAGE_WORD[dots[0]] : '';
          const ordered = o && o.fruit === f ? toOrder : 0;
          const yours = ordered ? 'the rest' : 'yours';
          const said = o && ordered && ordered >= out ? `${ordered} for ${orderTitle(o)}`
            : !lines.length ? (ordered ? 'Nobody wants the rest' : 'Nobody wants these today')
            : top <= 0 ? `${wanted} wanted · nobody takes ${yours}`
            : `${wanted} wanted · best price $${best}${top !== best && word && !ordered ? `, so $${top} for ${word.charAt(0).toUpperCase()}${word.slice(1)}` : top !== best ? `, $${top} for ${yours}` : ''}`;
          return (
            <div class={`ps-row ${f}`} role="group" aria-label={`Price for your ${FRUIT[f].plural.toLowerCase()}`}>
              <div class="ps-info">
                <div class="ds-out">
                  <Fruit id={f} size={18} /><b>{out} out</b>
                  {dots.map((st) => <i class={`ds-lamp st-${st}`} aria-hidden="true">{STAGE_LETTER[st]}</i>)}
                  {out > dots.length && <em>+{out - dots.length}</em>}
                </div>
                <span>{said}</span>
              </div>
              <span class="ds-dial">
                <button type="button" class="ds-st" aria-label={`Lower the price of ${FRUIT[f].plural}`} disabled={price <= lo} onClick={(e) => { e.stopPropagation(); onPrice(f, price - 1); }}>−</button>
                <span class={`ds-tag tg-${tagOf(pl.look)}`} role="img" aria-label={`$${price}`}><span class="ds-tag-face pc-num">${price}</span></span>
                <button type="button" class="ds-st" aria-label={`Raise the price of ${FRUIT[f].plural}`} disabled={price >= hi} onClick={(e) => { e.stopPropagation(); onPrice(f, price + 1); }}>+</button>
              </span>
            </div>
          );
        })}
      </div>
      {orderNote && <p class="ps-note ps-order">{orderNote}</p>}
      {fruits.length > 0 && <p class="ps-note">{tieOrderLine(s, p)}</p>}
      {/* Rules 18: Favoured Trade is not played with the prices. A holder with a tied price is asked after the flip. */}
      {pl.favours.includes('favouredTrade') && fruits.length > 0 && <p class="ps-note ps-fav"><b class="ds-kind">Favour</b><span>You hold Favoured Trade. If you tie, you'll be asked after the prices flip.</span></p>}
      {notice && <BellNotice onClose={() => onNotice(false)} />}
    </div>
  );
}

/** S2: the pricing sheet's note on a standing order's due day: its holder's pieces go to the order at the order's own
 *  price, whatever price is set for the fruit, which is for the pieces left over. */
export function orderPriceNote(title: string, toOrder: number, out: number, pay: number): string {
  const rest = out - toOrder;
  return `${title} takes ${rest ? toOrder : `all ${toOrder}`} at $${pay} each, whatever price you set.${rest ? ` Your price is for the other ${rest}.` : ''}`;
}

/** Pricing's main button, at the foot of the pricing sheet: it seals the prices and rings the bell. `sealed`: the bell
 *  has been rung and the sheet is sliding away; nothing can be pressed. */
export function PriceBar({ s, p, vals, sealed, onSubmit }: { s: GameState; p: number; vals: Record<string, number>; sealed?: boolean; onSubmit: (posts: Post[]) => void }) {
  const posts = postsOf(s, p, vals);
  const error = validatePrices(s, p, posts);
  return (
    <div class="pp-lock">
      {error && <div class="error">{error}</div>}
      <button type="button" class="btn primary big wide tk-go" disabled={!!error || sealed} onClick={(e) => { e.stopPropagation(); onSubmit(posts); }}>Ring the bell <small class="btn-sub">seal {posts.length} {posts.length === 1 ? 'price' : 'prices'}</small></button>
    </div>
  );
}

/** "The Bell" (PLAN-059): the market's notice of how the bell works, in the crier's words. */
export function BellNotice({ onClose }: { onClose: () => void }) {
  const lines: [IconName, string][] = [
    ['tag', 'Set one price for each fruit in your crate.'],
    ['hourglass', 'Prices stay secret until the bell.'],
    ['crate', 'Crates stay shut until the bell. You only see how many pieces are in each.'],
    ['coin', 'The lowest price sells first.'],
    ['scales', `Ties: ${TIE_ORDER_CARD}.`],
    ['heart', 'Serve a customer’s whole order by yourself to earn a favour card.'],
  ];
  return (
    <div class="bell-notice" role="dialog" aria-modal="true" aria-label="The Bell" onClick={onClose}>
      <div class="bn-card" onClick={(e) => e.stopPropagation()}>
        <i class="bn-pin l" /><i class="bn-pin r" />
        <span class="bn-ban">THE BELL</span>
        <ul class="bn-rules">
          {lines.map(([icon, text]) => <li><span class="bn-badge"><Icon name={icon} size={18} /></span>{text}</li>)}
        </ul>
        <button type="button" class="btn primary wide" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

// ---------- evening ----------

export const UP_ICON: Record<UpgradeId, IconName> = { barrow: 'handcart', premium: 'signboard', juicebar: 'juicer', ripening: 'sun', orderbook: 'fv_favouredTrade', coldroom: 'coolroom', specialty: 'stand' };
export const TRAIT_ICON: Record<TraitId, IconName> = { haggler: 'scales', basket: 'crate', bargain: 'tag', charmer: 'heart', favourite: 'star', nestegg: 'egg', keeper: 'moon', earful: 'ear' };

/** A small number in words, as the evening says it ("room for two"). */
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five'];
const inWords = (n: number) => WORDS[n] ?? String(n);

/** The offers tonight, in the order they are laid out, the cheapest first: every upgrade the stall has not built
 *  (none when it is full). PLAN-182: with colours, by colour (Fresh, Bulk, Specialist; the two of a colour side by
 *  side, as the game lists them). */
export function offersTonight(s: GameState, p: number): UpgradeId[] {
  const pl = s.players[p];
  const all = upgradesInGame(s.config);
  const offers = pl.upgradeOffer ?? all.filter((u) => !pl.upgrades.includes(u));
  if (upgradeColour(all[0])) return all.filter((u) => offers.includes(u));
  return [...offers].sort((a, b) => upgradePrice(a) - upgradePrice(b));
}

/** PLAN-182: what an offer's foot says of its colour: "Fresh", or "Fresh · pairs with yours" when the stall owns the
 *  other upgrade of that colour (its payoff line, and the favour cards' bonus lines it already has). */
export function colourFoot(s: GameState, p: number, u: UpgradeId): string | null {
  const c = upgradeColour(u);
  if (!c) return null;
  return pairsWithYours(s, p, u) ? `${colourName(c)} · pairs with yours` : colourName(c);
}

/** PLAN-182: does stall `p` own the other upgrade of `u`'s colour (so building `u` completes a pair)? */
const pairsWithYours = (s: GameState, p: number, u: UpgradeId): boolean => s.players[p].upgrades.some((x) => x !== u && UPGRADE_COLOUR[x] === UPGRADE_COLOUR[u]);

/** PLAN-182: the offer's colour as a short tag, for the compact evening sheet where the foot is hidden: "Fresh", or
 *  "✓ Fresh" when it pairs with an upgrade the stall owns. */
export function colourTag(s: GameState, p: number, u: UpgradeId): string | null {
  const c = upgradeColour(u);
  if (!c) return null;
  return pairsWithYours(s, p, u) ? `✓ ${colourName(c)}` : colourName(c);
}

/** PLAN-155: under the Dice Market's grid of offers (all in sight): only the room a stall has. PLAN-182: and what the
 *  tick on a colour tag means, when an offer has one. */
export const roomHint = (pairs = false): string => `A stall has room for ${inWords(MAX_UPGRADES)}. Tap a card to choose it.${pairs ? ' ✓ pairs with an upgrade you own.' : ''}`;

/** Under the row of offers: which ones lie past the first two, to the right ("Swipe for Premium Display $5 and Handcart $6"). */
export function swipeHint(offers: UpgradeId[]): string {
  const more = offers.slice(2).map((u) => `${UPGRADES[u].title} $${upgradePrice(u)}`);
  const list = more.length > 1 ? `${more.slice(0, -1).join(', ')} and ${more[more.length - 1]}` : more[0];
  return `${list ? `Swipe for ${list}. ` : ''}A stall has room for ${inWords(MAX_UPGRADES)}.`;
}

/**
 * An upgrade on offer, as a card you choose: label, picture, name, cost and the card's text. Tap it to choose it;
 * the evening's main button then builds it. `why`: the reason it cannot be built now (it is then greyed and says so).
 */
function UpgradePick({ id, chosen, why, foot, tag, onPick, onOpen }: { id: UpgradeId; chosen: boolean; why: string | null; onPick?: () => void;
  /** PLAN-182: the offer's colour, said at its foot when it can be built (colourFoot). */
  foot?: string | null;
  /** PLAN-182: the offer's colour as a short tag before its text, shown when the sheet is compact (colourTag). */
  tag?: string | null;
  /** Opens the whole card. An offer that cannot be built is never chosen, but a tap still opens it to be read (PLAN-090). */
  onOpen?: () => void }) {
  const d = UPGRADES[id];
  const colour = upgradeColour(id);
  return (
    <button type="button" class={['uo uo-pick', chosen ? 'sel' : '', colour ? `col-${colour}` : ''].filter(Boolean).join(' ')} data-up={id} aria-pressed={chosen} disabled={why ? !onOpen : !onPick}
      aria-disabled={why ? 'true' : undefined} onClick={why ? onOpen : onPick}
      aria-label={`Upgrade: ${d.title}, $${upgradePrice(d.id)}${foot ? `, ${foot}` : ''}. ${upgradeText(d.id)}${why ? ` ${why}.` : ''}`}>
      <span class="uo-kind">Upgrade</span>
      <CardArt class="uo-pic" src={upgradeArt(id)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} focus={upgradeFocus(id)} />
      <b class="uo-nm">{d.title}</b>
      <span class="uo-cost">{`$${upgradePrice(d.id)}`}</span>
      <span class="uo-tx">{tag && <span class="uo-col" aria-hidden="true">{tag}</span>}{upgradeText(d.id)}</span>
      <span class="uo-ft">{why ?? foot ?? 'Build once'}</span>
    </button>
  );
}

/**
 * Tomorrow in one line: the expected customer and what they want at their printed price, any walk-in whose front
 * this stall has seen (Gossip, Sharp Ears: for this stall only), how many walk-ins are still face down, and the lorry.
 */
export function EveningTomorrow({ s, p }: { s: GameState; p: number }) {
  const seen = s.queue.filter((c) => c.seenBy?.includes(p));
  const hidden = s.queue.length - seen.length;
  const lorry = nextLorryName(s);
  if (!s.forecast && !s.queue.length && !lorry) return null;
  const who = (c: Customer, heard: boolean) => (
    <span class={`ev-who ${heard ? 'heard' : ''}`} title={heard ? SEEN_WALK_IN : undefined}
      aria-label={`${lookOf(c.name).title} wants ${c.wants.map((w) => `${w.qty} ${FRUIT[w.fruit].plural} at $${w.max}`).join(' and ')}`}>
      <Face who={c.name} size={22} />
      {c.wants.map((w) => <span aria-hidden="true"><Fruit id={w.fruit} size={14} />{w.qty} at ${w.max}</span>)}
    </span>
  );
  const rest = [hidden > 0 ? `+ ${hidden} walk-in${hidden === 1 ? '' : 's'}` : '', lorry ?? ''].filter(Boolean).join(' · ');
  return (
    <div class="ev-tomorrow" aria-label="Tomorrow">
      <b class="tk-label">Tomorrow</b>
      {s.forecast && who(s.forecast, false)}
      {seen.map((c) => who(c, true))}
      {rest && <span class="ev-rest">{rest}</span>}
    </div>
  );
}

/**
 * The evening, as the approved Evening screen (PLAN-084): the day's money in the heading, tonight's warning, the
 * upgrade offers as cards in a row (after a Market Day), Shade Cloth's fruit, the favour cards you hold, and tomorrow
 * in one line. Drawn from its state alone (no hooks, so tests can draw it). `pick`: the offer chosen to build; the
 * button that builds it is the evening's main button (EveningSheet), not a button on every card.
 */
export function EveningPanel({ s, p, onCard, onShade, onKeep, pick = null, onPick, onOpen, fruit = null, onFruit }: {
  s: GameState; p: number; onUpgrade?: (u: UpgradeId, fruit?: FruitId) => void; onCard: (i: number) => void;
  /** PLAN-182: the fruit named for a chosen Specialty Stand (null: the suggested one, `specialtyPick`). */
  fruit?: FruitId | null; onFruit?: (f: FruitId) => void;
  /** Opens an offer's whole card (one that cannot be built now). */
  onOpen?: (u: UpgradeId) => void;
  /** Shade Cloth (rules 11): name the fruit that does not age tonight (null: none). */
  onShade?: (f: FruitId | null) => void;
  /** PLAN-179, a Dice Market Charmer: keep this one of the favour cards drawn; the others go under the deck. */
  onKeep?: (pick: number) => void;
  pick?: UpgradeId | null; onPick?: (u: UpgradeId | null) => void;
}) {
  const pl = s.players[p];
  // Tonight follows the night's own rules (a Heatwave, a Monsoon, the Juice Bar): "3 spoil tonight, 2 become juice (+$4)".
  const night = nightOutlook(s, p);
  const tonight = tonightText(night);
  const heat = heatwaveLine(s, p);
  // Only juice money tonight is good news: the card turns green; anything spoiling or a Heatwave keeps it a warning.
  const good = night.spoil === 0 && !heat;
  const offers = isDraftNight(s) ? offersTonight(s, p) : [];
  // Rules 19: where Priority stands tonight, when several stalls may play it (who buys first, or that a card goes back).
  const first = priorityNote(s, p);
  return (
    <div class="evening-panel">
      <header class="ev-head"><b>Evening</b><span>{daySoldLine(s, p)}</span></header>
      {(tonight || heat) && (
        <div class={`info-card ${good ? 'good' : 'warn'}`}>
          {tonight && <div>{tonight}</div>}
          {heat && <div>{heat}</div>}
        </div>
      )}
      {isDraftNight(s) && (
        <section class="ev-sec">
          <div class="ev-lab"><b class="tk-label">{offers.length ? 'Build one upgrade tonight' : 'Your upgrades'}</b><span>Built {pl.upgrades.length} of {MAX_UPGRADES}</span></div>
          {/* The offers as cards in a row that swipes sideways: tap one to choose it, then build it with the main button. */}
          {offers.length > 0 && (
            <div class={`uo-row ${s.config.dice ? 'uo-grid' : ''}`} role="group" aria-label="Upgrades on offer">
              {offers.map((u) => <UpgradePick id={u} chosen={pick === u} why={canUpgrade(s, p, u)} foot={colourFoot(s, p, u)} tag={colourTag(s, p, u)} onPick={onPick ? () => onPick(pick === u ? null : u) : undefined} onOpen={onOpen ? () => onOpen(u) : undefined} />)}
            </div>
          )}
          {pick === 'specialty' && onFruit && <SpecialtyPick s={s} p={p} fruit={fruit} onFruit={onFruit} />}
          {offers.length > 0 && <p class="ev-hint">{s.config.dice ? roomHint(offers.some((u) => colourTag(s, p, u)?.startsWith('✓'))) : swipeHint(offers)}</p>}
          {pl.upgrades.length > 0 && <div class="owned-row">Built: {pl.upgrades.map((u) => <span class="chip"><Icon name={UP_ICON[u]} size={16} /> {UPGRADES[u].title}{u === 'specialty' && pl.specialty ? ` (${FRUIT[pl.specialty].plural})` : ''}</span>)}</div>}
        </section>
      )}
      {pl.trait === 'keeper' && onShade && <ShadePick s={s} p={p} onShade={onShade} />}
      {pl.favourOffer?.length && onKeep ? <KeepPick offers={pl.favourOffer} onKeep={onKeep} /> : null}
      {(pl.favours.length > 0 || first) && (
        <section class="ev-sec">
          <div class="ev-lab"><b class="tk-label">Your favours</b><span>{Number.isFinite(handLimit(pl, s.config)) ? `${pl.favours.length} of ${handLimit(pl, s.config)} held` : `${pl.favours.length} held`}</span></div>
          <FavourRow s={s} p={p} phase="evening" onCard={onCard} />
          {first && <p class="ev-hint" role="status">{first}</p>}
        </section>
      )}
      <EveningTomorrow s={s} p={p} />
    </div>
  );
}

/** PLAN-182, the Specialty Stand: name its fruit before building it. Until you choose, the suggested fruit (the one
 *  you hold most ripe dice of; engine specialtyPick) is named. */
export function SpecialtyPick({ s, p, fruit, onFruit }: { s: GameState; p: number; fruit: FruitId | null; onFruit: (f: FruitId) => void }) {
  const chosen = fruit ?? specialtyPick(s, p);
  return (
    <section class="ev-sec ev-shade ev-specialty">
      <p class="ev-hint">{`Name your Specialty Stand's fruit: +$${diceRules(s.config).specialtyTip} for each die of it you sell.${fruit === null ? ` Suggested: ${FRUIT[chosen].plural.toLowerCase()}.` : ''}`}</p>
      <div class="seg small shade-pick" role="radiogroup" aria-label="The Specialty Stand's fruit">
        {LANES.map((f) => (
          <button type="button" role="radio" aria-checked={chosen === f} class={chosen === f ? 'on' : ''} aria-label={FRUIT[f].plural} onClick={() => onFruit(f)}>
            <Fruit id={f} size={20} /><small>{FRUIT[f].plural}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

/** PLAN-179, a Dice Market Charmer: the favour cards drawn for one card earned; tap the one to keep. The card kept
 *  at Lights out, if none is chosen, is the game's suggestion and is named. */
export function KeepPick({ offers, onKeep }: { offers: FavourId[][]; onKeep: (pick: number) => void }) {
  const offer = offers[0];
  const rest = offers.length - 1;
  return (
    <section class="ev-sec ev-keep">
      <div class="ev-lab"><b class="tk-label">Keep one favour card</b><span>{rest > 0 ? `${rest} more to choose after this` : `Drawn ${offer.length}`}</span></div>
      <div class="fav-row" role="group" aria-label="Favour cards you drew: keep one">
        {offer.map((id, i) => <FavourMini id={id} ready act="Keep" onOpen={() => onKeep(i)} />)}
      </div>
      <p class="ev-hint" role="status">Tap the card you keep; the other goes under the deck. Only you see these choices. Lights out without choosing keeps {FAVOURS[offer[charmerKeep(offer)]].title}.</p>
    </section>
  );
}

/** Shade Cloth: pick tonight's fruit. Until you choose, the suggested fruit (the one with most to lose) is used. */
export function ShadePick({ s, p, onShade }: { s: GameState; p: number; onShade: (f: FruitId | null) => void }) {
  const pl = s.players[p];
  const chosen = pl.shade === undefined ? shadePick(s, p) : pl.shade;
  // The evening sheet covers the shelf, so each fruit's button says what you hold of it (owner, 2026-11-24).
  const hold = (f: FruitId) => shadeHold(s, p, f);
  return (
    <section class="ev-sec ev-shade">
      <div class="ev-lab"><b class="tk-label">Shade Cloth</b></div>
      <p class="ev-hint">{shadeCap(s.config) > 0 ? `Pick a fruit: up to ${shadeCap(s.config)} of your ripe dice of it, the oldest first, don't drop tonight.` : 'Pick a fruit: your pieces of it don\'t age tonight.'}{pl.shade === undefined && chosen ? ` Suggested: ${FRUIT[chosen].plural.toLowerCase()}.` : ''}</p>
      <div class="seg small shade-pick" role="radiogroup" aria-label="Fruit to keep from ageing tonight">
        {LANES.map((f) => (
          <button type="button" role="radio" aria-checked={chosen === f} class={chosen === f ? 'on' : ''} aria-label={`${FRUIT[f].plural}: ${hold(f).said}`} onClick={() => onShade(f)}>
            <Fruit id={f} size={20} /><b>{hold(f).count}</b><small class={hold(f).spoil ? 'bad' : ''}>{hold(f).note}</small>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={chosen === null} class={chosen === null ? 'on' : ''} onClick={() => onShade(null)}>None</button>
      </div>
    </section>
  );
}

/**
 * What this stall holds of a fruit tonight, for the Shade Cloth buttons: the pieces, and what the night would do to
 * them without the cloth (how many spoil, or the freshest word they keep). Uses the night's own step (one, more in a
 * Heatwave, none in a Monsoon), as tonight.ts does for a fruit that is not shaded.
 */
export function shadeHold(s: GameState, p: number, f: FruitId): { count: number; spoil: number; note: string; said: string } {
  const pl = s.players[p];
  const steps = Math.max(0, 1 + (s.event?.ageExtra ?? 0));
  const ripe = FRUIT[f].ripe.length;
  let count = 0, spoil = 0;
  pl.stock[f].forEach((c, i) => { if (!c) return; count += c; if (i < ripe && i - steps < 0) spoil += c; });
  if (!count) return { count, spoil, note: 'none', said: 'none held' };
  if (spoil) return { count, spoil, note: `${spoil} spoil`, said: `${count} held, ${spoil} spoil tonight without the cloth` };
  const best = pl.stock[f].reduce((b, c, i) => (c && (b < 0 || i > b) ? i : b), -1);
  const word = STAGE_WORD[stageAt(f, best)];
  return { count, spoil, note: word, said: `${count} held, the freshest ${word}` };
}

/** What the evening sheet keeps while it is away for a moment (the table is busy for a frame or two after a choice,
 *  and the sheet is drawn afresh): the offer chosen and how far the sheet was scrolled, for this stall's evening. */
export interface EveningKept { key: string; pick: UpgradeId | null; scroll: number }
let kept: EveningKept | null = null;
/**
 * The note taken at a choice or a scroll. Only the sheet on the table speaks (`el`): one that has left is scrolled
 * once more as its picture slides away (sheet.ts), and by then it has no place to tell, so the note stays as it was.
 */
export function eveningKept(was: EveningKept | null, key: string, pick: UpgradeId | null, el: { scrollTop: number } | null): EveningKept | null {
  return el ? { key, pick, scroll: el.scrollTop } : was;
}

/** How many steps closer the evening sheet may be drawn before it scrolls (sheets.css, data-tight). */
export const EVENING_STEPS = 4;
/** How much taller the bar is with two buttons in it (sheets.css, data-two): the room kept for the second one. */
const TWO_BUTTONS = 54;
/**
 * How much the evening sheet holds. Its parts are spread to fill the sheet (tomorrow's line lies at its foot), so the
 * sheet's own measure never says how much room is left over: that is taken off here, from the parts themselves.
 */
function eveningHolds(el: HTMLElement): Holding {
  return {
    clientHeight: el.clientHeight,
    get scrollHeight() {
      const panel = el.firstElementChild;
      if (!(panel instanceof HTMLElement)) return el.scrollHeight;
      const st = getComputedStyle(panel);
      let used = (parseFloat(st.paddingTop) || 0) + (parseFloat(st.paddingBottom) || 0) + (parseFloat(st.rowGap) || 0) * Math.max(0, panel.children.length - 1);
      for (const part of Array.from(panel.children)) used += part.getBoundingClientRect().height;
      return el.scrollHeight - Math.max(0, panel.clientHeight - used);
    },
  };
}

/**
 * The evening's sheet on the game table (PLAN-084): the evening laid over everything under the top bar, with its
 * buttons in the action bar's place. One main button: it builds the chosen upgrade ("Build Order Book · $3", beside
 * "Lights out without building"), or, with nothing chosen, it is "Lights out". The evening never ends by itself.
 */
export function EveningSheet({ s, p, onUpgrade, onCard, onShade, onKeep, onDone }: {
  s: GameState; p: number; onUpgrade: (u: UpgradeId, fruit?: FruitId) => void; onCard: (i: number) => void;
  onShade?: (f: FruitId | null) => void;
  onKeep?: (pick: number) => void;
  /** Lights out: this stall's evening is over. */
  onDone: () => void;
}) {
  const key = `${s.config.seed}:${s.day}:${p}`;
  const [pick, setPick] = useState<UpgradeId | null>(() => (kept?.key === key ? kept.pick : null));
  // PLAN-182: the Specialty Stand's fruit, once named (null: the suggested one).
  const [fruit, setFruit] = useState<FruitId | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // Only an offer that can be built now stays chosen (the cash or the offers may have changed).
  const chosen = pick && isDraftNight(s) && offersTonight(s, p).includes(pick) && canUpgrade(s, p, pick) === null ? pick : null;
  // A night with more to show than the sheet holds is drawn closer, a step at a time (sheets.css, data-tight), before
  // it scrolls. While an offer can still be chosen, room is kept for the second button, so choosing one never changes
  // the step. A night that still scrolls says so at its foot (data-more) until its end is in view.
  const canBuild = isDraftNight(s) && offersTonight(s, p).some((u) => canUpgrade(s, p, u) === null);
  const more = () => { const el = root.current; if (el) el.toggleAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 4); };
  useReach(root, 'bar', true, true, (el) => { drawCloser(el, eveningHolds(el), EVENING_STEPS, canBuild && !chosen ? TWO_BUTTONS : 0); more(); });
  useLayoutEffect(more, [chosen]);
  const keep = (next: UpgradeId | null) => { kept = eveningKept(kept, key, next, root.current); };
  useLayoutEffect(() => {
    // Back after a moment away: at the place it was scrolled to.
    if (kept?.key === key && kept.scroll > 0 && root.current) root.current.scrollTop = kept.scroll;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- scrolled back once, as the sheet comes back to the table
  }, []);
  // Drawn compact (the closest step), an offer shows one line of its text: choosing it opens its whole card.
  const [open, setOpen] = useState<UpgradeId | null>(null);
  // PLAN-128: the first Market Day evening on this phone opens with a pop-up that explains it (FirstTime.tsx).
  const [intro, setIntro] = useState(() => marketDayIntro(s, p));
  const choose = (u: UpgradeId | null) => {
    setPick(u);
    keep(u);
    if (u && root.current?.dataset.tight === String(EVENING_STEPS)) setOpen(u);
  };
  const build = () => {
    if (!chosen) return;
    // Where the card lies now: it travels from there to the stall once it is built (dayBeats.tsx).
    noteOffer(p, chosen, boxOf(root.current?.querySelector(`[data-up="${chosen}"]`)));
    keep(null);
    onUpgrade(chosen, chosen === 'specialty' ? fruit ?? specialtyPick(s, p) : undefined);
  };
  return (
    <>
      {/* With an upgrade chosen the bar holds two buttons. It grows upward over the sheet's foot, never downward:
          the table's rows under the sheet keep their places (sheets.css, data-two). */}
      <div class="mid-panel mid-evening fm-sheet sh-evening" data-two={chosen ? '' : undefined} ref={root} onScroll={() => { keep(chosen); more(); }}>
        <EveningPanel s={s} p={p} onCard={(i) => { keep(chosen); onCard(i); }} onShade={onShade ? (f) => { keep(chosen); onShade(f); } : undefined} onKeep={onKeep ? (i) => { keep(chosen); onKeep(i); } : undefined} pick={chosen} onPick={choose} onOpen={setOpen} fruit={fruit} onFruit={setFruit} />
        <i class="ev-more" aria-hidden="true" />
      </div>
      <EveningBar chosen={chosen} fruit={chosen === 'specialty' ? fruit ?? specialtyPick(s, p) : undefined} onBuild={build} onDone={onDone} cash={s.players[p].cash} built={s.players[p].upgrades.length} />
      {intro && <MarketDayPopup s={s} p={p} offers={isDraftNight(s) ? offersTonight(s, p) : []} onDone={() => { marketDayRead(); setIntro(false); }} />}
      {open && <UpgradeOpen s={s} p={p} open={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The evening's one main button, in the action bar's place: "Build Order Book · $3" beside "Lights out without
 *  building" once an upgrade is chosen, otherwise "Lights out". Only the main button is a `.btn` (the browser tests
 *  press that one). The evening never ends by itself. */
export function EveningBar({ chosen, fruit, onBuild, onDone, cash, built }: {
  chosen: UpgradeId | null; fruit?: FruitId; onBuild: () => void; onDone: () => void;
  /** PLAN-185 (UX review 16): the stall's cash and the upgrades it has, for the line under Build. */
  cash?: number; built?: number;
}) {
  return (
    <div class="pp-lock ev-lock" data-two={chosen ? '' : undefined}>
      {chosen ? (
        <>
          {/* PLAN-185 (UX review 16): the cash before and after, and whether it fills the last slot */}
          <button type="button" class="btn primary wide big" onClick={onBuild}>Build {UPGRADES[chosen].title}{fruit ? ` (${FRUIT[fruit].plural})` : ''} · ${upgradePrice(chosen)}
            {cash !== undefined && <small class="btn-sub">{`$${cash} → $${cash - upgradePrice(chosen)}${(built ?? 0) + 1 >= MAX_UPGRADES ? ' · fills your last slot' : ''}`}</small>}</button>
          <button type="button" class="ev-out" onClick={onDone}>Lights out without building</button>
        </>
      ) : <button type="button" class="btn primary wide big" onClick={onDone}>Lights out <small class="btn-sub">next day</small></button>}
    </div>
  );
}

/** The whole card of a compact offer, opened over the table like a favour card, with why it cannot be built now in the
 *  game's words (as an opened favour card says why it cannot be played). A tap beside it closes it too. */
export function UpgradeOpen({ s, p, open, onClose }: { s: GameState; p: number; open: UpgradeId; onClose: () => void }) {
  const why = canUpgrade(s, p, open);
  return (
    <div class="cd-pop ev-card" role="dialog" aria-label={`Upgrade: ${UPGRADES[open].title}`} onClick={onClose}>
      <div class="cd-pop-in" onClick={(e) => e.stopPropagation()}>
        <UpgradeCard id={open} eager />
        {why && <p class="cd-pop-why">{why}</p>}
        <div class="cd-pop-btns"><button type="button" class="btn ghost" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

export { Coin };
