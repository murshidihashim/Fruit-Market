// Table animations: the lorry, buying, the customers' arrival, selling and nightfall.
// Each one returns when its animation has finished. They only draw; they never change the game.
// Every length is named in ../motion.ts (BEAT); pauses to read use A.hold, which reduced motion keeps.
import { FAVOURS, FRUITS, JUICE_VALUE, stageAt, type FruitId } from '../../engine/data';
import { diceOn, leavingTonight, marketCost, nightOutlook, shelfPos, type GameState } from '../../engine/game';
import { Coin, Fruit } from '../art';
import { portraitTable, purchaseJourney } from '../portrait/flights';
import * as A from '../anim';
import { laneClass } from '../cards';
import { holdCash, payCash, shiftCash, shownCash } from '../cashShown';
import { landPiece, liftPiece, payShown, releaseRush, serveLine, showFavour } from '../rushShown';
import { releaseStock, sellStock, stockHeld } from '../stockShown';
import { deliveryBoxes } from '../tableModel';
import { unloadLorry } from './lorryMotion';
import { countMarket, holdCards, shiftBought, shiftMarket, shiftShelf, turnCard } from '../tableShown';
import { fx } from '../fx';
import { endWalk } from '../table';
import { FavourMark } from './panels/RushTable';
import { built, firstInLine, firstMoved, fitTag, playedLabel } from './dayBeats';
import { MAX_COINS, MAX_PIECES, rushCards, type RushBlock, type RushCard, type ShowState } from './rush';

// ---------- the lorry ----------

/** Buying is about to start: the lanes are held back at what they held before today's lorry (tableShown.ts), so a
 *  box's number counts up only as its crate lands. Called before the new state is drawn. */
export function holdDelivery(g: GameState) {
  for (const c of deliveryBoxes(g)) shiftMarket(c.f, c.pos, -c.n);
}

/**
 * The lorry unloads (PLAN-085; flow study D3), played as buying starts: it drives in beside the market's label
 * (table.tsx Lorry; the stylesheet moves it, over the same length), one crate for each fruit slides to that fruit's
 * entry box, a little apart, and the box's number counts up as its crate lands. About 1.2 s. A tap shows the full
 * lanes at once; with reduced motion nothing travels and the numbers are simply there.
 */
export async function delivery(g: GameState) {
  if (g.phase !== 'buy') return;
  const crates = deliveryBoxes(g);
  if (!crates.length) return;
  fx.card();
  if (diceOn(g.config) && import.meta.env.MODE !== 'single' && typeof document !== 'undefined') return unloadLorry(crates);
  await A.wait(A.BEAT.lorry.drive);
  await Promise.all(crates.map((c, i) => A.fly(['lorry', 'truck'], [`m-${c.f}-${c.pos}`, `mk-${c.f}`, 'truck'], <span class="tb-crate"><Fruit id={c.f} size={16} stage={c.stage} /></span>, {
    delay: i * A.BEAT.lorry.gap, duration: A.BEAT.lorry.crate, path: 'low', swell: false,
  }).then(() => countMarket(c.f, c.pos, c.n))));
}

// ---------- buying ----------

/** Pieces that left a box of the market (n above 0) or came back to it (below 0) between two states. */
export interface Deal { f: FruitId; pos: number; n: number }
export function dealsOf(prev: GameState, next: GameState): Deal[] {
  const out: Deal[] = [];
  for (const f of FRUITS) for (let pos = 0; pos < next.market[f].length; pos++) {
    const n = (prev.market[f][pos] ?? 0) - next.market[f][pos];
    if (n) out.push({ f, pos, n });
  }
  return out;
}

/** At most this many copies travel for the pieces of one box; the last one carries the rest. */
const MAX_PER_BOX = 5;

/** Whose pieces move between two states of a buying turn: the stall whose turn it was (buying is done in the open). */
const buyerOf = (prev: GameState, next: GameState): number => (prev.phase === 'buy' && next.day === prev.day ? prev.order[prev.turn] ?? -1 : -1);

/**
 * A buying step is about to be shown (a purchase, a rival's whole turn, pieces taken back): the table is held back at
 * what it was (tableShown.ts, cashShown.ts), so that a box's number changes as a piece lifts out of it, and the shelf,
 * the stall's "bought today" marks and its cash as the piece lands. Called before the new state is drawn. `viewer`:
 * the stall this screen draws a shelf for (a rival's shelf is never drawn).
 */
export function holdDeals(prev: GameState, next: GameState, viewer: number) {
  const p = buyerOf(prev, next);
  const deals = p >= 0 ? dealsOf(prev, next) : [];
  if (!deals.length) return;
  const portrait = diceOn(next.config) && !!portraitTable();
  for (const d of deals) {
    shiftMarket(d.f, d.pos, d.n);
    shiftBought(p, d.f, -d.n);
    if (p === viewer) shiftShelf(p, d.f, portrait ? shelfPos(prev.players[p], d.f, d.pos) : d.pos, -d.n);
  }
  holdCash(prev.players.map((pl) => pl.cash));
}

/** A sum shared out over parts by their weights, in whole dollars that add up to the sum. */
export function shareOut(sum: number, weights: number[]): number[] {
  const all = weights.reduce((a, w) => a + w, 0);
  let left = sum;
  let rest = all;
  return weights.map((w) => {
    const part = rest > 0 ? Math.round(left * w / rest) : 0;
    left -= part;
    rest -= w;
    return part;
  });
}

/**
 * What changed between two states, as travel (PLAN-085; flow study D3). Buying: each piece lifts out of its box and
 * travels in a low arc to that fruit's place on the buyer's stall (your shelf, or a rival's box). PLAN-123 (finding 2):
 * everything a piece changes is committed together as it lifts off: the box's number, the shelf, the "bought today"
 * marks (and so the purchases still allowed) and the cash. The piece's travel then shows where it went, and the place
 * it lands on swells. A rival's whole turn arrives as one step and is one beat: its pieces leave a little apart, and
 * each one's numbers change as it leaves. Pieces taken back travel the other way, their numbers likewise at lift-off.
 */
export async function moves(prev: GameState, next: GameState, viewer = -1) {
  const jobs: Promise<void>[] = [];
  const p = buyerOf(prev, next);
  const deals = p >= 0 ? dealsOf(prev, next) : [];
  const pieces = deals.flatMap((d) => {
    const k = Math.min(Math.abs(d.n), MAX_PER_BOX);
    return Array.from({ length: k }, (_, i) => ({ d, copy: i, carries: i === k - 1 ? Math.abs(d.n) - (k - 1) : 1 }));
  });
  if (pieces.length) {
    const portrait = diceOn(next.config) && !!portraitTable();
    // What the stall paid (or got back), shared over the pieces by what each box costs.
    const paid = prev.players[p].cash - next.players[p].cash;
    const shares = shareOut(Math.abs(paid), pieces.map((x) => x.carries * marketCost(prev, x.d.f, x.d.pos)));
    const gap = p === viewer ? A.BEAT.piece.gap : A.BEAT.rival.gap;
    pieces.forEach((x, i) => {
      const { f, pos } = x.d;
      const node = <Fruit id={f} size={26} stage={stageAt(f, pos)} />;
      const box = [`m-${f}-${pos}`, `mk-${f}`];
      const place = [`p${p}-${f}`, `p${p}`];
      const o = { delay: i * gap, duration: A.FEEL.travel, path: 'low' as const };
      const take = x.d.n > 0;
      const by = take ? x.carries : -x.carries;
      const onRack = portrait ? shelfPos(prev.players[p], f, pos) : pos;
      // One commit for the piece: every number it changes, in the same frame.
      const commit = () => {
        shiftMarket(f, pos, -by);
        shiftBought(p, f, by);
        if (p === viewer) shiftShelf(p, f, onRack, by);
        if (shares[i]) shiftCash(p, paid > 0 ? -shares[i] : shares[i]);
        if (!portrait && take && paid > 0 && shares[i] && p === viewer) A.floatText(`p${p}-cash`, `−$${shares[i]}`);
      };
      const flight = portrait ? purchaseJourney({ f, pos, onRack, take, player:p, viewer, delay:o.delay,
        stock:(take ? next : prev).players[viewer]?.stock, copy:x.copy }, commit) : undefined;
      jobs.push(flight ?? (take ? A.fly(box, place, node, { ...o, onLift: commit }) : A.fly(place, box, node, { ...o, onLift: commit })));
    });
    fx.buy();
  }
  // Rules 19: the computers' evening is one step, so several stalls may build and play cards in it. Each stall's beat
  // runs at the same time as the others', each label on its own stall.
  const evening = next.phase === 'evening' && next.day === prev.day;
  next.players.forEach((pl, i) => {
    const before = prev.players[i];
    const builtNow = pl.upgrades.length > before.upgrades.length;
    // The card played is named as the game says it aloud (its log), not from the hand that held it: online a rival's
    // hand is only stand-ins (PLAN-091). When nothing public names it, the label says only that a card was played.
    const fewer = pl.favours.length < before.favours.length;
    const cards = playedLabel(prev, next, i);
    if (cards) {
      fx.card();
      // A stall that also built names its cards on the upgrade's label (one label for each stall).
      if (!builtNow) {
        const t = A.tag(`p${i}`, cards, 'favour');
        if (evening) fitTag(t, i);
        // A pause to read. In the evening the whole beat stays under a second (PLAN-084); with reduced motion, when
        // nothing else shows what happened, the label is held for the full pause.
        jobs.push((evening && !A.isReduced() ? A.hold(A.BEAT.evening.label) : A.hold(A.BEAT.label.read)).then(() => t.remove()));
      }
    }
    // An upgrade built (PLAN-084): its price travels to the market as coins and, for your own, the card travels from
    // its offer to your stall, where its mark lands on the shelf dock (dayBeats.tsx).
    if (builtNow) jobs.push(built(i, pl.upgrades[pl.upgrades.length - 1], cards));
    const gained = pl.cash - before.cash;
    if (gained > 0 && fewer) A.floatText(`p${i}-cash`, `+$${gained}`);
  });
  // Priority played (PLAN-084): that stall's mark goes to the front of tomorrow's line (rules 19: or a card from a stall
  // earlier in today's line-up takes it there).
  if (firstMoved(prev, next)) jobs.push(firstInLine(next, next.priorityNext!));
  await Promise.all(jobs);
}

// ---------- the customers arrive ----------

/** The walk-ins that arrive face down on this screen as the last stall finishes buying (a card this player has
 *  already seen with Gossip or Scout is face up for them, and is not turned). */
export function arriving(prev: GameState, next: GameState, viewer: number): number[] {
  if (prev.phase !== 'buy' || next.phase === 'buy' || next.day !== prev.day) return [];
  const here = new Set(next.firstMarket.map((c) => c.id));
  return prev.queue.filter((c) => here.has(c.id) && !c.seenBy?.includes(viewer)).map((c) => c.id);
}

/** The customers are about to arrive: these walk-ins stay face down until their card is turned. Called before the
 *  new state is drawn. */
export function holdArrival(ids: number[]) {
  holdCards(ids);
  // Where each card lies in the row now (PLAN-090): a card that gets a new place when the standing order's card is
  // dealt to the front slides there, measured here before the row changes.
  rowWas = null;
  if (!ids.length) return;
  rowWas = new Map();
  for (const el of rowCards()) { const box = A.boxOf(el); if (box && el.dataset.c) rowWas.set(el.dataset.c, box); }
}

/** Where each customer's card lay in the row before the customers arrived, by the customer's id (data-c, table.tsx). */
let rowWas: Map<string, A.Box> | null = null;
const rowCards = (): HTMLElement[] => (typeof document === 'undefined' ? [] : [...document.querySelectorAll<HTMLElement>('.street > .cust[data-c]')]);

/**
 * The customers arrive (PLAN-085; flow study D3): the walk-in cards turn face up one after another, a little apart,
 * each in a card's turn (its back turns away, then its face shows; the stylesheet draws both halves at the same
 * speed). The standing order's card is dealt to the front of the row meanwhile. About 0.6 s; a tap hurries it; with
 * reduced motion the cards are simply face up.
 */
export async function arrive(ids: number[]) {
  const was = rowWas;
  rowWas = null;
  if (!ids.length) return;
  // A card whose place in the row has changed slides to it from where it lay (the shared slide: position only).
  if (was) {
    for (const el of rowCards()) {
      const from = el.dataset.c ? was.get(el.dataset.c) : undefined;
      const at = A.boxOf(el);
      if (from && at && Math.abs(from.left - at.left) >= 1) A.flipFrom(el, { ...at, left: from.left }, { duration: A.FEEL.travel });
    }
  }
  fx.card();
  const half = A.FEEL.turn / 2;
  await Promise.all(ids.map(async (id, i) => {
    await A.wait(i * A.BEAT.arrive.gap);
    turnCard(id, 'out');
    await A.wait(half);
    turnCard(id, 'up');
    await A.wait(half);
  }));
}

/** Pays a stall on the table (cashShown.ts: its total counts up), and keeps the count so the rush can wait for it to end. */
type Pay = (player: number, amount: number) => void;
/** True the first time it is asked about a payment (by its name), false after: each payment of the rush is shown once,
 *  whether its coin lands or Skip settles it first (PLAN-123: a coin still in the air as Skip settles its customer must
 *  not pay the stall a second time). */
type Once = (key: string) => boolean;

/** A thing on the round table (panels/RushTable.tsx), or null when it is not on the screen. */
const onTable = (sel: string): Element | null => document.querySelector(`.rush-table ${sel}`);
/** A stall's crate on the round table, by its name on the table. */
const crateOf = (player: number) => `rt-crate-${player}`;

/**
 * One fruit a customer came for, as travel (DEC-109, the round table): the pieces go from each selling stall's crate
 * to the customer in the middle, the cheapest stall first, and the coins come back from the customer to that stall:
 * to your cash in the top bar, or to a rival's crate. A piece leaves its crate as it lifts off and a dot on the
 * customer fills as it lands; the stall's cash counts up, its shelf drops and its crate says what it was paid as its
 * first coin lands. When everything has landed the fruit's offers are marked (rushShown.ts).
 */
async function sellBlock(card: RushCard, b: RushBlock, viewer: number, pay: Pay, once: Once) {
  const r = A.BEAT.rush;
  const jobs: Promise<void>[] = [];
  const want = `.rt-cust .rt-w.${laneClass(b.fruit)}`;
  const to = onTable(want) ?? 'rs-card';
  let sent = 0;
  for (const row of b.rows) {
    if (!row.sold) continue;
    const pieces = Math.min(row.sold, MAX_PIECES);
    let last = 0;
    for (let k = 0; k < pieces; k++) {
      last = sent * r.pieceGap;
      // A big sale is drawn as four pieces: the last one carries the pieces not drawn as well.
      const carries = k === pieces - 1 ? 1 + row.sold - pieces : 1;
      const pos = row.used?.[k];
      const from = [...(pos === undefined ? [] : [`rt-pc-${row.player}-${b.fruit}-${pos}`]), `rt-pcs-${row.player}`, crateOf(row.player)];
      jobs.push(A.fly(from, onTable(`${want} .rt-dots i:nth-child(${sent + 1})`) ?? to, <Fruit id={b.fruit} size={24} stage={row.pieces?.[k] ?? row.freshest ?? undefined} />, {
        delay: last, duration: A.FEEL.travel, path: 'low', swell: false,
        onLift: () => liftPiece(card.customerId, b.fruit, row.player, carries),
        onLand: () => landPiece(card.customerId, b.fruit, carries),
      }));
      sent++;
    }
    // The coins leave the customer as the stall's last piece lands.
    const cash = row.player === viewer ? `p${viewer}-cash` : crateOf(row.player);
    for (let k = 0; k < Math.min(row.sold, MAX_COINS); k++) {
      jobs.push(A.fly(to, cash, <Coin size={k ? 20 : 24} />, {
        delay: last + A.FEEL.travel + k * r.coinGap, duration: A.FEEL.coin, path: 'low',
        // This customer's payment lands now, so the stall's total climbs here and not before, and the pieces leave its
        // shelf; your own cash says what came in, as it says what a purchase cost (PLAN-123).
        onLand: k ? undefined : () => {
          if (!once(saleKey(card, b, row.player))) return;
          fx.coin();
          pay(row.player, row.paid);
          if (row.player === viewer) A.floatText(cash, `+$${row.paid}`);
          sellStock(row.player, b.fruit, row.sold);
          payShown(card.customerId, b.fruit, row.player);
        },
      }));
    }
  }
  await Promise.all(jobs);
  serveLine(card.customerId, b.fruit);
}

/**
 * What comes with the customer and not with a fruit, shown while the result is read: a tip or a standing order's stake
 * as a coin from the customer to the stall, and a favour card won for serving the whole order alone, which slides from
 * the customer's picture to the crate of the stall that won it (face up to this stall, face down to every other).
 */
async function gifts(card: RushCard, viewer: number, pay: Pay, once: Once) {
  const from = onTable('.rt-cust .rt-pic') ?? 'rs-card';
  const jobs = card.extras.map((x, i) => A.fly(from, x.player === viewer ? `p${viewer}-cash` : crateOf(x.player), <Coin size={24} />, {
    duration: A.FEEL.coin, path: 'low', onLand: () => { if (once(extraKey(card, i))) { fx.coin(); pay(x.player, x.amount); } },
  }));
  const f = card.favour;
  if (f) {
    fx.card();
    // The card lands on the stall's crate, where it then lies (panels/RushTable.tsx).
    jobs.push(A.fly(from, [`rt-fav-${f.player}`, crateOf(f.player)], <FavourMark id={f.id} />, { duration: A.BEAT.rush.favour, path: 'low', swell: false, onLand: () => showFavour(card.customerId, f.player) }));
  }
  await Promise.all(jobs);
}

/** The names of a rush's payments (Once): a stall's money for one fruit of a customer, and money that comes with the customer. */
const saleKey = (card: RushCard, b: RushBlock, player: number) => `${card.customerId}:${b.fruit}:${player}`;
const extraKey = (card: RushCard, i: number) => `${card.customerId}:extra:${i}`;

/** One fruit whose sale is not played (Skip, reduced motion): every stall that sold is simply paid and the sale is shown. */
function settleBlock(card: RushCard, b: RushBlock, pay: Pay, once: Once) {
  for (const row of b.rows) {
    if (!row.sold || !once(saleKey(card, b, row.player))) continue;
    pay(row.player, row.paid);
    sellStock(row.player, b.fruit, row.sold);
    payShown(card.customerId, b.fruit, row.player);
  }
  serveLine(card.customerId, b.fruit);
}

/** A customer whose sales are not played (Skip, reduced motion): every fruit not shown yet is settled, and what comes
 *  with the customer is paid. `favour`: the favour card won is shown as well (false: the caller shows it). */
function settle(card: RushCard, pay: Pay, once: Once) {
  for (const b of card.blocks) settleBlock(card, b, pay, once);
  card.extras.forEach((x, i) => { if (once(extraKey(card, i))) pay(x.player, x.amount); });
  if (card.favour) showFavour(card.customerId, card.favour.player);
}

/** The rush now playing on this screen (each reveal takes the next number) and how to cut it short. */
let rushRun = 0;
let cutRush: (() => void) | null = null;

/**
 * "Skip to the end" (PLAN-123), and the last customer's "End of Day" button: the rush settles at once into its end.
 * The customer in the middle and every customer still to come are paid and shown served in the same moment, the
 * customer leaves the middle, and the buttons go with them, so nothing can be pressed twice while it settles. The
 * pieces and coins still in the air fade out where they are. It only changes what this screen draws: the game paid
 * every sale at the bell.
 */
export function skipRush() {
  A.hurryUp();
  releaseStock();
  cutRush?.();
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    document.querySelectorAll<HTMLElement>('.sprite.mv').forEach((el) => { el.style.opacity = '0'; });
  }
}

/** The game table is left (Home, another mode) while a rush plays: that rush stops where it stands and changes
 *  nothing more on any screen, so the next table does not see its labels, sounds or totals (PLAN-123). */
export function stopRush() {
  rushRun++;
  cutRush?.();
  cutRush = null;
}

/** How long "No sales today" stays up, in ms at normal speed. */
export const NO_SALES_READ = A.BEAT.bell.noSales;
/** The bell's travel (flow study D3; PLAN-099; PLAN-123): the bell swings in the middle of the round table, then every
 *  crate's lid lifts at the same moment and every piece and price tag turns face up together. The same length at any
 *  number of stalls (`_stalls` is kept so callers need not change). */
export const bellOpening = (_stalls: number) => A.BEAT.bell.swing + A.BEAT.bell.lid + A.FEEL.turn;
/** The whole bell untouched, in ms at normal speed: the travel and the pause to read. Two seconds. */
export const bellLength = (stalls: number) => bellOpening(stalls) + A.BEAT.bell.read;

/** The bell while it rings: how many seats have opened so far, clockwise from this stall's (0 while it swings); null
 *  when it is not ringing. */
export type BellShow = number | null;

/**
 * The bell (rules 15; PLAN-085; at the round table, PLAN-099): the bell swings and sounds in the middle of the table,
 * then (PLAN-123: the signature moment, every price revealed at once, as the rules have it) every crate opens together:
 * its lid lifts, its face-down squares turn into its pieces and its price tags turn face up (panels/RushTable.tsx
 * draws them), then a pause to read with every offer still and open. The sound is one:
 * the player's own bell, rung by the game table as the bell first shows (useGameController.ts setBell; PLAN-091), so
 * nothing here makes a sound. With reduced motion nothing travels: every crate is open at once and the reading pause
 * is kept. A tap ends the bell where it stands: every crate is shown open and the pause is over.
 */
export async function bellRings(g: GameState, setBell?: (open: BellShow) => void) {
  const n = g.players.length;
  // Reduced motion: every row is open in one and the same frame (stepping through the rows without a pause still
  // drew them over a few frames), and the pause to read is kept.
  if (A.isReduced()) {
    setBell?.(n);
    await A.hold(A.BEAT.bell.read);
    return;
  }
  setBell?.(0);
  await A.wait(A.BEAT.bell.swing);
  setBell?.(n);
  if (A.hurried()) return;
  await A.wait(A.BEAT.bell.lid + A.FEEL.turn);
  if (A.hurried()) return;
  await A.hold(A.BEAT.bell.read);
}

// ---------- Favoured Trade (rules 18): the question under the open rows, and the card played ----------

/** Kept out of sight until the card has landed on the tag: the stamp of a Favoured Trade just played (daysheet.css). */
const HOLD_STAMP = 'fm-hold-stamp';
const holdStamp = (on: boolean) => { if (typeof document !== 'undefined') document.documentElement?.classList?.toggle(HOLD_STAMP, on); };

/** The stall that has just answered the Favoured Trade question, and whether it played the card (null: not such a step). */
export function tieAnswer(prev: GameState, next: GameState): { p: number; played: boolean } | null {
  const p = prev.phase === 'tie' ? prev.tieAsk?.[0] : undefined;
  if (p === undefined || next.day !== prev.day) return null;
  return { p, played: !prev.players[p].favouredTrade && !!next.players[p]?.favouredTrade };
}

/**
 * Before the answer is shown: when the card is played, the place it lies now is noted (the question's heading, in the
 * middle of the round table, PLAN-099; the stall's crate when the question is not on this screen), and its stamp is
 * held back until the card has landed on the tag. Returns the place to travel from. `_viewer`: the stall this screen
 * belongs to (every stall reads the question in the middle now).
 */
export function tieFrom(a: { p: number; played: boolean }, _viewer: number): A.Box | null {
  if (!a.played || typeof document === 'undefined') return null;
  holdStamp(true);
  return A.boxOf(document.querySelector('[data-a="tie-kind"]') ?? document.querySelector(`[data-a="rt-crate-${a.p}"] .rt-who`));
}

/**
 * Favoured Trade played by stall `p`: the card slides from where it lay to the stall's tied price tag on its crate and
 * stamps it (the stamp shows as it lands), then a pause. The rush follows; the bell is not shown again. With reduced
 * motion nothing travels: the card's name is shown over the stall's crate for a pause to read.
 */
export async function tiePlayed(p: number, from: A.Box | null): Promise<void> {
  if (typeof document === 'undefined') { holdStamp(false); return; }
  const tag = document.querySelector(`[data-a^="rt-tag-${p}-"].tie`);
  let spot: HTMLElement | null = null;
  if (from) {
    // The question has left the table by now: a place that is not drawn stands in for where the card lay.
    spot = document.createElement('i');
    spot.setAttribute('aria-hidden', 'true');
    spot.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;visibility:hidden;pointer-events:none`;
    document.body.appendChild(spot);
  }
  fx.card();
  const label = A.isReduced() ? A.tag(`rt-crate-${p}`, FAVOURS.favouredTrade.title, 'favour') : null;
  try {
    await A.fly(spot ?? `rt-crate-${p}`, tag ?? `rt-crate-${p}`, <FavourMark id="favouredTrade" />, { duration: A.FEEL.travel, path: 'low', swell: false, onLand: () => holdStamp(false) });
    document.querySelectorAll(`[data-a^="rt-tag-${p}-"].tie`).forEach((el) => A.pulse(el.getAttribute('data-a') ?? ''));
    await A.wait(A.BEAT.tie.stamp);
    await A.hold(A.isReduced() ? A.BEAT.label.read : A.BEAT.tie.pause);
  } finally {
    holdStamp(false);
    spot?.remove();
    label?.remove();
  }
}

/** `rung`: the bell has already rung today (the Favoured Trade step came between), so it is not shown again. `shared`:
 *  several people share this phone, so the result lines name every stall and say "You" to nobody. */
/** What one customer's turn at the round table works with: the stall the table is drawn for, how a payment is shown
 *  (once), what the rush shows while it is not cut short, and the customers served so far. */
interface RushRun {
  viewer: number;
  pay: Pay;
  once: Once;
  show: (a: ShowState | null) => void;
  going: () => boolean;
  served: number[];
}

/** One customer at the table, from the row to the middle and back. */
async function serve(card: RushCard, base: Omit<ShowState, 'stage' | 'at'>, r: RushRun): Promise<void> {
  const { viewer, pay, once, show, going, served } = r;
  const last = Math.max(0, card.blocks.length - 1);
  // With reduced motion nothing travels: each fruit's tags are shown with its result and held to be read, then the
  // customer with their result.
  const still = A.isReduced();
  if (still) {
    for (let k = 0; k < last && going(); k++) {
      settleBlock(card, card.blocks[k], pay, once);
      show({ ...base, stage: 'rows', at: k });
      await A.hold(A.BEAT.rush.read);
    }
    if (!going()) return;
    settle(card, pay, once);
  } else {
    show({ ...base, stage: 'in', at: 0 });
    fx.card();
    await A.wait(A.BEAT.rush.cardIn);
    for (let k = 0; k <= last && going(); k++) {
      show({ ...base, stage: 'rows', at: k });
      fx.tap();
      await A.wait(k ? A.BEAT.rush.fruit : A.BEAT.rush.rows);
      if (card.blocks[k] && going()) await sellBlock(card, card.blocks[k], viewer, pay, once);
    }
  }
  if (!going()) return;
  show({ ...base, stage: 'result', at: last });
  await A.frame();
  if (!going()) return;
  await Promise.all([still ? null : gifts(card, viewer, pay, once), A.hold(A.BEAT.rush.read)]);
  if (!going()) return;
  served.push(card.customerId);
  show({ ...base, stage: 'out', at: last, served: [...served] });
  // The customer's way back to the row, and one frame more so that its last frame is drawn before they are taken away.
  await A.wait(A.BEAT.rush.cardOut);
  await A.frame();
}

/** Money that was not paid customer by customer (Pasar Malam's night hawker) lands last, as a bonus over the stall's
 *  cash, once every customer's payment has been counted. */
async function payLeftOver(g: GameState): Promise<void> {
  let tipped = false;
  g.players.forEach((pl, p) => {
    const tip = pl.cash - shownCash(p, pl.cash);
    if (tip <= 0) return;
    tipped = true;
    A.floatText(`p${p}-cash`, `+$${tip} bonus`);
    void payCash(p, tip);
  });
  if (tipped) { fx.coin(); await A.hold(A.BEAT.label.bonus); }
}

export async function reveal(g: GameState, viewer: number, setShow: (a: ShowState | null) => void, setBell?: (open: BellShow) => void, rung = false, shared = false): Promise<number[]> {
  const r = g.results!;
  // What each stall was shown being paid by the customers, returned when the rush ends (tests hold it to the day's
  // income at every speed, with a tap, with Skip and with reduced motion).
  const out = g.players.map(() => 0);
  // This rush's number: a later rush, or the table being left, makes it stale, and a stale rush draws nothing more.
  const run = ++rushRun;
  const live = () => run === rushRun;
  if (!r.lines.some((l) => l.offers.length > 0)) {
    const t = A.tag('street', 'No sales today', 'big');
    // A pause to read, so it is kept with reduced motion (PLAN-081: it used to shrink to a twentieth of a second).
    await A.hold(NO_SALES_READ);
    t.remove();
    return out;
  }
  // The bell (rules 15): every row opens with its prices, stall by stall, and stays long enough to read; then the
  // rush starts.
  if (!rung) await bellRings(g, setBell);
  if (!live()) return out;
  setBell?.(null);
  // A tap on the table ends the bell and nothing more: the rush then starts at its own pace. Skip hurries the whole
  // rush; it also lets the shelves go, which tells the two apart.
  if (A.hurried() && stockHeld()) A.resetHurry();
  // The round table (DEC-109): each customer in the order they are served comes from the row to the middle, every
  // stall's crate turns its price tag to the fruit they want, fruit by fruit, the sales travel, the result is read for
  // about a second and the customer goes back. A tap moves on to the next customer at once; Skip settles the customer
  // in the middle and the rest at once, without showing them (skipRush).
  const cards = rushCards(g, viewer, shared);
  const served: number[] = [];
  // Every payment's count, so that what is left over at the end is worked out once all of them have been counted.
  const counting: Promise<void>[] = [];
  const pay: Pay = (player, amount) => { if (!live()) return; out[player] += amount; counting.push(payCash(player, amount)); };
  const paid = new Set<string>();
  const once: Once = (key) => live() && !paid.has(key) && !!paid.add(key);
  let cut = false;
  const skipped = new Promise<void>((done) => { cutRush = () => { cut = true; done(); }; });
  // What the rush shows, while it is not cut short (a customer's steps still running after Skip draw nothing).
  const show = (a: ShowState | null) => { if (!cut && live()) setShow(a); };
  const going = () => !cut && live();

  const turn: RushRun = { viewer, pay, once, show, going, served };

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (!live()) return out;
    if (cut || A.hurried()) {
      // Skip shows the final shelves at once (the cash still climbs as the stalls are paid).
      releaseStock();
      settle(card, pay, once);
      continue;
    }
    A.resetStep();
    await Promise.race([serve(card, { card, n: i + 1, of: cards.length, served: [...served] }, turn), skipped]);
    // Skipped while this customer was at the table: they are settled now, with everything still in the air.
    if (cut) settle(card, pay, once);
  }
  if (!live()) return out;
  cutRush = null;
  setShow(null);
  releaseStock();
  // Money that was not paid customer by customer (Pasar Malam's night hawker) lands last, then the real totals show
  // again. Every customer's payment has been counted by then (after Skip or a tap the counts may still be running), so
  // nothing a customer paid is taken for it.
  await Promise.all(counting);
  if (!live()) return out;
  await payLeftOver(g);
  if (!live()) return out;
  holdCash(null);
  releaseRush();
  return out;
}

/**
 * The night's slide, set from here so the lanes, your shelf and their slide run on one clock (PLAN-081): null while
 * dusk falls, then the slide's length in ms while every piece moves one box older, then 'done' once the pieces rest
 * in their new boxes.
 */
export type NightSlide = number | 'done' | null;
/** The night's steps in ms at normal speed (PLAN-085, about 2.5 s in all): dusk falls over the table, every piece
 *  slides one box along its lane, a beat for the last piece to settle, a moment to read the lanes, then dawn. Named
 *  in motion.ts with the other lengths. */
export const NIGHT = A.BEAT.night;

/** PLAN-164 (the owner): a Dice Market's night lies on the buying screen; the screen before it (the settled day, or
 *  the evening) fades away over it as dusk falls: a still picture of it, which nothing can be tapped through. */
export function fadeAway(ms: number): void {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function' || A.isReduced()) return;
  // (PLAN-166: one fade at a time; the evening's, when it came first, is already playing)
  if (document.querySelector('#app .night-away')) return;
  const was = document.querySelector<HTMLElement>('#app .game:not(.night-away)');
  if (!was?.parentElement || typeof was.animate !== 'function') return;
  const pic = was.cloneNode(true) as HTMLElement;
  pic.classList.add('night-away');
  pic.setAttribute('aria-hidden', 'true');
  pic.setAttribute('inert', '');
  pic.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  was.parentElement.appendChild(pic);
  const top = window.scrollY;
  if (top) pic.style.marginTop = `${-top}px`;
  const fade = pic.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease', fill: 'both' });
  fade.finished.then(() => pic.remove(), () => pic.remove());
}

export async function nightfall(g: GameState, setNight: (on: boolean) => void, setSlide: (s: NightSlide) => void = () => {}) {
  setSlide(null);
  if (diceOn(g.config)) fadeAway(A.held(NIGHT.dusk));
  setNight(true);
  fx.night();
  // Dusk falls: the customer row and the stalls stay where they are, dimmed, and the lanes turn to ink (table.css).
  // Then every piece slides one box along its lane, in the market (panels/NightShift) and on your shelf (table.tsx
  // MyStall): a piece leaving the last box tips off and fades as the slide ends. The slide is given its length from
  // here and this script waits that long (and a beat more), whatever the speed, so the slide always ends before dawn.
  // A tap ends the pause, and the pieces are then shown in their new boxes at once. With reduced motion nothing
  // slides (the stylesheet turns the move off) and the pause is kept, to read the lanes.
  // PLAN-128 (the owner): on the same slide, tomorrow's cards walk from the Tomorrow strip into today's row (table.tsx
  // Street, walkIn): they set off as the slide is given its length and take exactly that length, so they are in their
  // places as the pieces settle; a tap that ends the slide puts them there at once (endWalk).
  await A.wait(NIGHT.dusk);
  setSlide(A.held(NIGHT.slide));
  await A.hold(NIGHT.slide + NIGHT.settle);
  endWalk();
  setSlide('done');
  // On your own shelf (a rival's is never drawn) the pieces that leave are shown while the lanes are read: a Juice
  // Bar's pieces become coins that travel to the cash (one coin for each piece), and the rest tip off the shelf.
  // The engine's own forecast for each shelf, so the picture matches the night (Heatwave, Monsoon, Juice Bar).
  const jobs: Promise<void>[] = [];
  let d = 0;
  const juiced = g.players.map((_, p) => nightOutlook(g, p).juice);
  const shelves = g.players.map((_, p) => ({ leaving: leavingTonight(g, p), juice: juiced[p] }));
  for (const f of FRUITS) {
    shelves.forEach((sh, p) => {
      // The juice comes from the first pieces leaving, fruit by fruit (the rules only count how many).
      const j = Math.min(sh.juice, sh.leaving[f]);
      sh.juice -= j;
      for (let k = 0; k < j; k++) { jobs.push(A.fly([`p${p}-${f}`, `p${p}`], `p${p}-cash`, <Coin size={22} />, { delay: d, duration: NIGHT.juiceCoin, path: 'flat' })); d += NIGHT.gap; }
      // The rest spoil: their chips tip off the shelf as the slide ends (table.tsx MyStall; PLAN-090: the old wobbling
      // drop is gone, the shelf follows the night as the lanes do).
    });
  }
  await Promise.all([A.hold(NIGHT.read), ...jobs]);
  juiced.forEach((n, p) => { if (n) A.floatText(`p${p}-cash`, `+$${n * JUICE_VALUE} juice`); });
  if (juiced.some((n) => n > 0)) fx.coin();
  await A.wait(NIGHT.end);
}
