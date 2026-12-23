// Computer shopkeepers. They only use public information: the market, the customers, the backs of face-down
// walk-ins, how many pieces each stall put out, and what they saw each stall buy. Rules 18: how much of that buying a
// computer recalls depends on its level (see `recall`): Hard everything it saw, Normal only today's purchases (which
// are on show until the bell), Easy none of it. A rival's crate is never read before the bell.
// A walk-in's front is used only when this shop has seen the card (Market Gossip or Scout).
// Each call to aiStep does one action, so the UI can animate them one at a time.

import { CUSTOMER_CARDS, FARMER_CARDS, FAVOURS, FRUIT, FRUITS, JUICE_CAP, JUICE_TIP, JUICE_VALUE, ORDER_BOOK_BONUS, ORDER_LEAD, ROW_CAP, UPGRADES, UPGRADE_COLOUR, acceptsStage, freshPos, orderQty, prefOf, stageAt, type Colour, type CustomerCard, type FarmerCard, type FruitId, type Pref, type UpgradeId, type Want } from './data';
import {
  r7On, favourChoices, favourTargets, activePlayer, beginBuying, charmerKeep, keepFavour, bestCap, buy, maxPrice, printedSupply, farmerCards, buyCost, buyUpgrade, canBuy, canPlayFavour, canUpgrade,
  capAt, capFor, count, effectiveMax, rowCount, rowStock, endBuyTurn, endEvening, finishReveal, forSale, minPrice,
  openStall, playFavour, priceMod, rowCustomers, shelfSize, submitPrices, validatePrices, validateStall, buyLimit,
  bidOrder, isMarketDay, shelfPos, crateCounts, orderDueToday, outCount, publicView, boughtStock, emptyStock, orderStake,
  decideTie, rushIncome, eveningOpen, stageSetup, openDay, diceOn, handLimit, upgradeCost, coloursOn, favourBonus, greenOnRack, greenAtMarket,
  applyAction, canPlaceDie, cardPrice, cardVp, customerCards, dieAt, eventGuest, diceRules, freeDice, legalCustomers, mangoFree, marketCost, maxAsk, minAsk, offerCustomers, placedBy, rowCustomer, vpOf, cashPerStar, fruitPricingOn, priceFruits, fruitPriceMax, offerAt, diceOrderCard, lorryLoadOf, pooledFreshness, starsOn, diceFavourGain,
  type Action, type Ask, type FruitPrices, type DiceProfile, type Crate, type Customer, type GameState, type Level, type Post, type Stall, type Standing, type Stock,
} from './game';
import { Rng } from './rng';

/** Average order for a fruit when a customer card wants it (used for face-down walk-ins). */
const WANT_AVG: Record<FruitId, { qty: number; max: number }> = (() => {
  const out = {} as Record<FruitId, { qty: number; max: number }>;
  for (const f of FRUITS) {
    const ws = CUSTOMER_CARDS.flatMap((c) => c.wants).filter((w) => w.fruit === f);
    out[f] = {
      qty: ws.reduce((a, w) => a + w.qty, 0) / Math.max(1, ws.length),
      max: ws.reduce((a, w) => a + w.max, 0) / Math.max(1, ws.length),
    };
  }
  return out;
})();

/** Share of the 36 customer cards that accept fruit at each freshness (used for face-down walk-ins, whose type is secret). */
const ACCEPT: Record<string, number> = (() => {
  const o: Record<string, number> = { fresh: 1, okay: 1, notso: 1, unripe: 0 };
  for (const st of ['okay', 'notso'] as const) o[st] = CUSTOMER_CARDS.filter((c) => acceptsStage(prefOf(c.name), st)).length / CUSTOMER_CARDS.length;
  return o;
})();

/** Pieces of each fruit an average customer card wants (for guessing demand on a day nobody can see yet). */
const CARD_AVG: Record<FruitId, number> = Object.fromEntries(FRUITS.map((f) => [f, CUSTOMER_CARDS.flatMap((c) => c.wants).filter((w) => w.fruit === f).reduce((a, w) => a + w.qty, 0) / CUSTOMER_CARDS.length])) as Record<FruitId, number>;
/** Pieces of a fruit an average lorry brings to a table of this size. */
const lorryAvg = (f: FruitId, stalls: number): number => FARMER_CARDS.reduce((a, c) => a + printedSupply(c, f, stalls), 0) / FARMER_CARDS.length;

// ---------- standing orders (rules 14) ----------

/** Will a piece at this shelf position be Fresh or Okay after `nights` more nights? */
function usableAfter(f: FruitId, pos: number, nights: number): boolean {
  const to = pos - nights;
  return to >= 0 && to < FRUIT[f].ripe.length && stageAt(f, to) !== 'notso';
}

/** Pieces on this shop's shelf that the standing order would take on its due day. */
function orderStock(s: GameState, p: number, o: Standing): number {
  const nights = o.due - s.day;
  return s.players[p].stock[o.fruit].reduce((a, c, i) => a + (usableAfter(o.fruit, i, nights) ? c : 0), 0);
}

/** Where a lorry's delivery of this fruit lands at the market (green mangoes at the top of the track). */
const entryPos = (s: GameState, f: FruitId): number => (s.config.unripe && FARMER_CARDS[0].unripe === f ? s.market[f].length - 1 : freshPos(f));

/**
 * A computer shop's secret bid for the standing order (null: pass). It counts the pieces it could have ready on the
 * due day (its shelf, half of what is at the market, half of tomorrow's lorry and of an average lorry on the due day),
 * passes when that looks too thin, and otherwise bids a little over what customers usually pay. Rules 18: it must
 * have the stake in cash, and it weighs the stake (lost unless every piece is delivered) instead of a fine for each
 * missing piece. Exported for tests.
 */
export function planOrderBid(s: GameState, p: number): number | null {
  const o = s.standing;
  if (!o) return null;
  const pl = s.players[p];
  const stake = orderStake(s, p);
  if (pl.cash < stake) return null;
  const f = o.fruit, lv = level(s, p), n = s.players.length, nights = o.due - s.day;
  let avail = orderStock(s, p, o);
  s.market[f].forEach((c, i) => { if (c && usableAfter(f, shelfPos(pl, f, i), nights)) avail += c / 2; });
  const entry = entryPos(s, f);
  if (s.nextFarmer && usableAfter(f, shelfPos(pl, f, entry), nights - 1)) avail += printedSupply(s.nextFarmer, f, n) / 2;
  if (usableAfter(f, shelfPos(pl, f, entry), 0)) avail += lorryAvg(f, n) / 2;
  const conf = Math.min(1, avail / o.qty);
  if (conf < (lv === 'hard' ? 0.8 : lv === 'normal' ? 0.65 : 0.5)) return null;
  const cost = FRUIT[f].cost[stageAt(f, entry)];
  // The stake is cash the stall cannot buy with until the due day. It keeps enough to buy what the order still needs;
  // a fruit that must be bought today to be ready (green mangoes) has to be paid for in full today.
  const need = Math.max(0, o.qty - orderStock(s, p, o));
  const today = !usableAfter(f, shelfPos(pl, f, entry), nights - 1);
  if (pl.cash - stake < need * cost * (today ? 1 : 0.5)) return null;
  // An Order Book pays more for each piece, so its owner can afford to bid a dollar lower.
  const bonus = pl.upgrades.includes('orderbook') ? ORDER_BOOK_BONUS : 0;
  const bid = Math.min(o.ceiling, Math.max(cost + 2, Math.round(WANT_AVG[f].max + (lv === 'hard' ? 0 : lv === 'normal' ? 1 : 2) + rand(s, p, 55) * 2) - (bonus ? 1 : 0)));
  // `conf` stands for the chance of delivering every piece: then each piece earns the bid and the stake comes back.
  // Otherwise the stake is lost.
  const ev = conf * o.qty * (bid + bonus - cost) - (1 - conf) * stake;
  return ev > 0 ? bid : null;
}

/**
 * Rules 18: how much a computer stall recalls of what its rivals bought. Hard: everything it saw (their whole
 * shelves, as before). Normal: only today's purchases, which every stall saw while they were bought (DEC-107: the
 * screen shows them only during buying; the data stays in the public view until the next morning). Easy: none of it. The
 * value is what `publicView` takes as `memory`. A seat a computer plays for a person plays as Normal.
 */
export function recall(s: GameState, p: number): boolean | 'today' {
  const lv = level(s, p);
  return lv === 'hard' ? true : lv === 'normal' ? 'today' : false;
}

/**
 * The game as computer stall `p` plans on it while buying and stocking: its rivals' shelves hold only what it recalls
 * (see `recall`), and no crate is read (stalls open one after another, but a crate stays shut until the bell). A
 * planning copy: never hand it to an action.
 */
function planView(s: GameState, p: number): GameState {
  const m = recall(s, p);
  const players = m === true ? s.players : s.players.map((pl, i) => (i === p ? pl : { ...pl, stock: m === 'today' ? boughtStock(pl) : emptyStock(s.config.unripe) }));
  return { ...s, players, crates: s.players.map(() => null) };
}

/** Knobs for the Hard computer, kept in one place so balance tests can try other values. */
export const HARD = { threshold: 0.3, keep: 0.1, eventAware: 1, undercut: 1 };

function ripeCount(stock: Stock, f: FruitId): number {
  return count(stock, f, true);
}

function rand(s: GameState, p: number, salt: number): number {
  // Dice Market: the game's random state is hidden from every stall (it fixes later shuffles), so the variation comes
  // from public values only.
  if (s.config.dice) return diceRand(s, p, salt);
  // Deterministic per game state so replays and tests are stable, without touching game RNG.
  const r = new Rng((s.rng ^ (p * 7919) ^ (s.day * 104729) ^ (salt * 31)) >>> 0);
  r.float();
  return r.float();
}

function level(s: GameState, p: number): Level {
  return s.players[p].level ?? 'normal';
}

/** What this shop can know about a face-down walk-in's order for a fruit. */
function walkInWant(c: Customer, f: FruitId, p: number): { qty: number; max: number } | null {
  const w = c.wants.find((x) => x.fruit === f);
  if (!w) return null;
  if (c.seenBy?.includes(p)) return { qty: w.qty, max: w.max };
  return WANT_AVG[f];
}

/** Demand we expect to compete for today, and what customers pay on average. */
function outlook(s: GameState, p: number, f: FruitId, stage: 'fresh' | 'okay' | 'notso' | 'unripe' = 'fresh') {
  const known = [...rowCustomers(s), ...(s.phase === 'buy' && s.forecast ? [s.forecast] : [])];
  let qty = 0;
  let maxSum = 0;
  let maxN = 0;
  // Only customers who would buy fruit of this freshness count as demand for it.
  for (const c of known) for (const w of c.wants) if (w.fruit === f && w.qty > 0 && acceptsStage(c.pref, stage)) {
    qty += w.qty;
    maxSum += effectiveMax(s, w, c.generous) * w.qty;
    maxN += w.qty;
  }
  if (s.phase === 'buy') {
    for (const c of s.queue) {
      const w = walkInWant(c, f, p);
      if (!w) continue;
      // A face-down walk-in's type is secret: weight by the share of customers who accept this freshness
      // (unless this shop has seen the card).
      const k = c.seenBy?.includes(p) ? (acceptsStage(c.pref, stage) ? 1 : 0) : ACCEPT[stage];
      qty += w.qty * k;
      maxSum += effectiveMax(s, { fruit: f, qty: w.qty, max: w.max }, c.generous) * w.qty * k;
      maxN += w.qty * k;
    }
    const ex = s.event?.extra;
    for (const w of ex?.wants ?? []) if (w.fruit === f && acceptsStage(prefOf(ex!.name), stage)) {
      qty += w.qty;
      maxSum += effectiveMax(s, w) * w.qty;
      maxN += w.qty;
    }
  }
  return { qty, avgMax: maxN ? maxSum / maxN : WANT_AVG[f].max + priceMod(s, f) };
}

/** Will this fruit be scarce tomorrow? (The card shows few of it.) */
function scarceTomorrow(s: GameState, f: FruitId): boolean {
  if (s.day >= s.config.days) return false;
  // Tomorrow's event is never known in advance (rules 13). Scarce: the card brings no more than one piece per shop.
  return !!s.nextFarmer && printedSupply(s.nextFarmer, f, s.players.length) <= s.players.length;
}

/**
 * Rules 18: a computer that does not recall what its rivals bought on earlier days still expects them to hold
 * something. These are the ripe pieces of each fruit an average stall carries into a day, and the green mangoes it
 * holds one night from ripe, measured in computer games at 2 to 6 stalls (scripts18/carried.ts in
 * docs/studio/review-17/balance). They stand in for the older stock a Normal or Easy computer cannot see; a Hard
 * computer recalls the real shelves and uses neither.
 */
export const UNSEEN_RIPE: Record<FruitId, number> = { grape: 0.2, watermelon: 0.2, apple: 0.2, mango: 1.2 };
export const UNSEEN_GREEN = 0.5;

/** What one piece is worth to this shop, before its cost (the caller takes that off). `s` is the shop's planning view
 *  (planView): its rivals' shelves hold only what it recalls. Rules 20: the cost was read here only for the jam
 *  maker's dollar on Closing Day, which is gone. */
function fruitValue(s: GameState, p: number, f: FruitId, pos: number, extraMine: number): number {
  const pl = s.players[p];
  const stage = stageAt(f, pos);
  const daysLeft = s.config.days - s.day; // days after today
  const { qty, avgMax } = outlook(s, p, f, stage);
  // Rivals whose older stock this shop does not recall: it counts an average stall's carry-over for each.
  const unseen = recall(s, p) === true ? 0 : s.players.length - 1;
  const others = s.players.reduce((a, o, i) => (i === p ? a : a + ripeCount(o.stock, f)), 0) + unseen * UNSEEN_RIPE[f];
  const unboughtShare = s.phase === 'buy' ? (s.order.length - 1 - s.turn) * 1.2 : 0;
  const supply = others + unboughtShare + ripeCount(pl.stock, f) + extraMine + 1;
  const ratio = supply / Math.max(0.5, qty);
  if (stage === 'unripe') {
    const ripenIn = pos - (FRUIT[f].ripe.length - 1);
    if (ripenIn > daysLeft) return -99;
    // Rules 14: every mango arrives green, so a green piece is a bet on the day it ripens. Demand that day is a guess
    // (an average row); supply is the green fruit every shop already holds that ripens the same day, plus this piece.
    const row = Math.min(s.players.length, ROW_CAP);
    const demand = Math.max(0.5, row * CARD_AVG[f] * (s.players.length > ROW_CAP ? 1.3 : 1));
    // A piece that ripens tomorrow (a Ripening Room's) meets the green fruit rivals bought yesterday, which a shop
    // without full recall can only guess at. Green fruit bought today is on show, so two nights out needs no guess.
    const same = s.players.reduce((a, o) => a + o.stock[f].reduce((x, c, i) => x + (i - (FRUIT[f].ripe.length - 1) === ripenIn ? c : 0), 0), 0)
      + (ripenIn === 1 ? unseen * UNSEEN_GREEN : 0);
    const chance = Math.min(1, demand / (same + extraMine + 1));
    return (WANT_AVG[f].max - 1.5) * (0.35 + 0.5 * chance) - ripenIn * 0.3;
  }
  const cap = capAt(f, pos, avgMax);
  const planner = level(s, p) !== 'easy';
  const juice = planner && pl.upgrades.includes('juicebar');
  // Juice Bar: older fruit earns a tip when sold.
  const tip = juice && stage !== 'fresh' ? JUICE_TIP : 0;
  const price = (ratio <= 1 ? cap - 0.5 : Math.max(1, cap - (ratio - 1) * 3.5)) + tip;
  const pSell = Math.min(1, 1 / ratio);
  const laterDays = Math.min(pos, daysLeft);
  let later = laterDays > 0 ? 0.35 * Math.max(0, price - 1) * (1 - pSell) : 0;
  // Juice Bar: fruit that doesn't sell still becomes juice (JUICE_VALUE each) when it spoils, if tonight's JUICE_CAP has room.
  if (juice && daysLeft > 0) {
    const spoilingSoon = FRUITS.reduce((a, x) => a + pl.stock[x][0], 0) + extraMine;
    if (spoilingSoon < JUICE_CAP) later = Math.max(later, JUICE_VALUE * (1 - pSell));
  }
  // Rules 20: on the last day a piece that does not sell is worth nothing (no jam maker, no night), so `later` stays 0.
  // Fruit that will be scarce tomorrow (few on the next lorry) is worth keeping.
  if (laterDays > 0 && planner && scarceTomorrow(s, f)) {
    later += 0.5 * Math.max(0, price - 1) * (1 - pSell * 0.5);
  }
  return price * pSell + later;
}

function pickPurchase(state: GameState, p: number): { f: FruitId; pos: number; score: number } | null {
  const s = planView(state, p);
  const lv = level(s, p);
  let best: { f: FruitId; pos: number; score: number } | null = null;
  for (const f of FRUITS) {
    for (let pos = 0; pos < s.market[f].length; pos++) {
      if (canBuy(s, p, f, pos)) continue;
      const cost = buyCost(s, p, f, pos);
      let score = fruitValue(s, p, f, shelfPos(s.players[p], f, pos), 0) - cost;
      if (lv === 'easy') score += (rand(s, p, f.length * 13 + pos) - 0.5) * 6;
      const o = s.standing;
      if (o && o.holder === p && o.price !== null && o.fruit === f) {
        const nights = o.due - s.day;
        const at = shelfPos(s.players[p], f, pos);
        const need = o.qty - orderStock(s, p, o);
        // The holder buys what its order still needs (a piece that will be Fresh or Okay on the due day), freshest
        // first. Rules 18: the order pays its bid for the piece (and an Order Book's bonus), and the stake comes back
        // only when every piece is there.
        if (need > 0 && usableAfter(f, at, nights)) {
          const pay = o.price + (s.players[p].upgrades.includes('orderbook') ? ORDER_BOOK_BONUS : 0);
          score = Math.max(score, pay - cost, 0) + (o.staked ?? 0) / need + at * 0.2;
        }
      }
      if (!best || score > best.score) best = { f, pos, score };
    }
  }
  const threshold = lv === 'hard' ? HARD.threshold : lv === 'normal' ? 0.5 : 0.3;
  return best && best.score >= threshold ? best : null;
}

export function buyPhaseFavour(s: GameState, p: number): GameState | null {
  const pl = s.players[p];
  const view = planView(s, p);
  for (let i = 0; i < pl.favours.length; i++) {
    const id = pl.favours[i];
    if (canPlayFavour(s, p, i)) continue;
    if (id === 'freeFruit' && count(pl.stock) < shelfSize(pl)) {
      let best: { f: FruitId; pos: number; v: number } | null = null;
      for (const f of FRUITS) for (let pos = 0; pos < s.market[f].length; pos++) {
        if (!s.market[f][pos]) continue;
        const v = fruitValue(view, p, f, pos, 0);
        if (!best || v > best.v) best = { f, pos, v };
      }
      if (best) return playFavour(s, p, i, { fruit: best.f, pos: best.pos });
    }
    if (id === 'fridge') {
      let stale = 0;
      for (const f of FRUITS) for (let pos = 0; pos < FRUIT[f].ripe.length; pos++) {
        if (stageAt(f, pos) !== 'fresh') stale += pl.stock[f][pos];
      }
      if (stale >= 3 || (s.day === s.config.days && stale >= 1)) return playFavour(s, p, i);
    }
  }
  return null;
}

/** Positions of ripe fruit, oldest first, limited to n units (what a shop hands over first). */
function units(stock: Stock, f: FruitId, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < FRUIT[f].ripe.length && out.length < n; i++) for (let k = 0; k < stock[f][i] && out.length < n; k++) out.push(i);
  return out;
}

/**
 * One stall in the planner's model of the rush: its price, the positions of the ripe fruit on its shelf (oldest first),
 * how many it put out (`left`), and whether it is known to win ties with Favoured Trade (`ft`).
 */
export interface Seller { player: number; price: number; pos: number[]; left: number; ft?: boolean }

/**
 * A stall for the planner's model (rules 12): the pieces in its crate, oldest first. Once crates are open they are
 * public; before that (planning what to put out) a crate of `n` takes the oldest `n` pieces, as a computer shop's does.
 */
export function seller(s: GameState, player: number, f: FruitId, price: number, n: number, ft = false): Seller {
  const pos = s.crates?.[player] ? units(rowStock(s, player), f, n) : units(s.players[player].stock, f, n);
  return { player, price, pos, left: pos.length, ft };
}

/** What a shop can sell from today: its crate once stalls are open, otherwise its whole shelf. */
const sellStock = (s: GameState, p: number): Stock => (s.crates?.[p] ? rowStock(s, p) : s.players[p].stock);

/**
 * Expected sales for one shop (`me`), by running the day's queue for one fruit the way the rush does: cheapest stall
 * first, leftover demand spilling to the next; each stall hands over its oldest fruit fresh enough for the customer,
 * from its whole shelf, up to the number in its crate. Ties follow the rules (rules 11): Favoured Trade, then the
 * fresher fruit handed over, then the Haggler, then today's buying order. Traits and the buying order are public; Favoured Trade
 * counts only where the planner knows it (`ft`), because rivals' favour cards are secret. With `plain` the Haggler's
 * tie-break is left out (rules 18: how a Normal computer plans, see bestPost). Exported for tests.
 */
export function simulateSales(s: GameState, f: FruitId, me: Seller, rivals: Seller[], plain = false): number {
  const lines = rowCustomers(s).flatMap((c) => c.wants.filter((w) => w.fruit === f && w.qty > 0).map((w) => ({ qty: w.qty, max: effectiveMax(s, w, c.generous), pref: c.pref, fixed: !!w.fixed })));
  const pools = [me, ...rivals].map((x) => ({ ...x, pos: [...x.pos] }));
  const haggler = (x: Seller) => (plain ? 0 : Number(s.players[x.player].trait === 'haggler'));
  const orderIdx = (x: Seller) => s.order.indexOf(x.player);
  let sold = 0;
  for (const l of lines) {
    // Each stall's offer: the pieces it would hand over (indexes into its shelf, oldest first) and the freshest of them.
    const offers: { x: Seller; used: number[]; fresh: number }[] = [];
    for (const x of pools) {
      const used: number[] = [];
      const pl = s.players[x.player];
      for (let k = 0; k < x.pos.length && used.length < Math.min(x.left, l.qty); k++) {
        const i = x.pos[k];
        if (capFor(pl, f, i, l.max, l.fixed) >= x.price && acceptsStage(l.pref, stageAt(f, i))) used.push(k);
      }
      if (used.length) offers.push({ x, used, fresh: x.pos[used[used.length - 1]] });
    }
    offers.sort((a, b) => a.x.price - b.x.price || Number(!!b.x.ft) - Number(!!a.x.ft) || b.fresh - a.fresh
      || haggler(b.x) - haggler(a.x) || orderIdx(a.x) - orderIdx(b.x));
    let need = l.qty;
    for (const o of offers) {
      if (need <= 0) break;
      const n = Math.min(need, o.used.length);
      for (let j = n - 1; j >= 0; j--) o.x.pos.splice(o.used[j], 1);
      o.x.left -= n;
      need -= n;
      if (o.x === pools[0]) sold += n;
    }
  }
  return sold;
}

/**
 * A rival's likely posted price (for shop `p`): the best it could ask the richest customer for this fruit, less a few
 * dollars. A Haggler wins ties against a shop without the Haggler, so it has less reason to undercut: in Normal
 * computer games (PLAN-051) a Haggler posts a contested fruit about $0.25 nearer its best price than other shops do on
 * average ($1.60 below it against $1.85), so one of its four guesses here cuts nothing. With `plain` a Haggler is
 * guessed like any other shop (rules 18, see bestPost). Exported for tests.
 */
export function rivalPrice(s: GameState, p: number, r: number, f: FruitId, k: number, lv: Level, plain = false): number {
  const top = Math.max(0, ...rowCustomers(s).flatMap((c) => c.wants.filter((w) => w.fruit === f && w.qty > 0).map((w) => bestCap(sellStock(s, r), f, effectiveMax(s, w, c.generous), s.players[r], c.pref, w.fixed))));
  const rl = s.players[r].kind === 'human' ? 'normal' : level(s, r);
  const haggler = !plain && s.players[r].trait === 'haggler' && s.players[p].trait !== 'haggler';
  const cut = lv === 'normal' ? (haggler ? [0, 1, 2, 2] : [1, 1, 2, 2])[k] : rl === 'easy' ? [0, 1, 1, 1][k] : rl === 'normal' ? [1, 2, 2, 3][k] : [2, 2, 3, 3][k];
  return Math.max(minPrice(s, f), top - cut);
}

/** Best posted price for one fruit and how many it expects to sell, given how many each shop can sell. */
function bestPost(s: GameState, p: number, f: FruitId, myUnits: number, rivalUnits: (i: number) => number, depth = 0): { price: number; sold: number } {
  const pl = s.players[p];
  const lv: Level = depth > 0 ? 'normal' : level(s, p);
  // Rules 18: a Normal computer plans its prices without counting on the Haggler's tie-break, its own or a rival's.
  // Counting on it made a Normal Haggler hold its price and be undercut (REP-101: Rosa won 23% of 3-stall games where
  // 33% is fair). A Hard computer still counts on it, also when it predicts its rivals' answers one step deeper, and
  // so does the price suggested to a person (a rival Haggler's tie-break is public, and tying her loses the sale).
  const plain = depth === 0 && lv === 'normal' && pl.kind === 'ai';
  const mine = units(sellStock(s, p), f, myUnits);
  const lines = rowCustomers(s).flatMap((c) => c.wants.filter((w) => w.fruit === f && w.qty > 0).map((w) => ({ m: effectiveMax(s, w, c.generous), pref: c.pref, fixed: !!w.fixed })));
  if (!mine.length || !lines.length) return { price: minPrice(s, f), sold: 0 };
  // Price Controls: never ask above the day's maximum.
  const topCap = Math.min(maxPrice(s, f), Math.max(...lines.map((l) => bestCap(sellStock(s, p), f, l.m, pl, l.pref, l.fixed))));
  const lastDay = s.day >= s.config.days;
  // PLAN-115: a league stage's undercutting computer simply asks $1 under the best top price it sees in today's row.
  if (depth === 0 && pl.kind === 'ai' && s.day >= openDay(s.config) && !!stageSetup(s.config)?.undercut?.includes(p)) return { price: Math.max(minPrice(s, f), topCap - 1), sold: mine.length };
  const rotsTonight = pl.stock[f][0] > 0;
  const floor = Math.max(minPrice(s, f), rotsTonight || lastDay ? 1 : lv === 'easy' ? 3 : 2);
  const rivals = s.players.map((_, i) => i).filter((i) => i !== p && rivalUnits(i) > 0);
  if (lv === 'easy') {
    // An Easy shop guesses: somewhere from its best price down to $3 less, without reading rivals.
    const price = Math.max(floor, topCap - Math.floor(rand(s, p, FRUITS.indexOf(f) * 17) * 4));
    return { price, sold: mine.length };
  }
  // Value of a fruit that doesn't sell today: kept for tomorrow (none if it rots tonight). Rules 20: on the last day
  // it is worth nothing (no jam maker), so the price is the one that brings in the most from sales alone.
  let keep = lastDay ? 0 : (lv === 'hard' ? HARD.keep : 0.3) * topCap;
  if (!lastDay && keep > 0 && scarceTomorrow(s, f)) keep = Math.max(keep, 0.45 * topCap);
  const lastUnits = mine.filter((i) => i === 0).length; // these rot tonight
  // Rules 18: Favoured Trade is played after the flip, so while pricing nobody has played it. A stall that holds the
  // card does not count on it here: it decides once it sees a real tie (wantsFavouredTrade). A rival's cards are secret.
  const ft = depth === 0 && pl.favouredTrade;
  // A Hard shop predicts each rival's own best response (one step deeper) and prices against that, give or take $1.
  const predicted = lv === 'hard' && depth === 0
    ? Object.fromEntries(rivals.map((r) => [r, bestPost(s, r, f, rivalUnits(r), (i) => (i === r ? 0 : i === p ? myUnits : rivalUnits(i)), 1).price]))
    : null;
  const priceOf = (r: number, k: number) => (predicted ? Math.max(minPrice(s, f), predicted[r] + [-1, 0, 0, 1][k]) : rivalPrice(s, p, r, f, k, lv, plain));
  const myStall = seller(s, p, f, floor, mine.length, ft);
  const rivalStalls = rivals.map((r) => seller(s, r, f, floor, rivalUnits(r)));
  let best = { price: topCap, ev: -Infinity, sold: 0 };
  for (let q = floor; q <= topCap; q++) {
    let ev = 0;
    let soldSum = 0;
    for (const k of [0, 1, 2, 3]) {
      const rs = rivalStalls.map((x) => ({ ...x, price: priceOf(x.player, k) }));
      const sold = simulateSales(s, f, { ...myStall, price: q }, rs, plain);
      const unsold = Math.max(0, mine.length - sold);
      const keptValue = lastDay ? 0 : Math.max(0, unsold - lastUnits) * keep;
      ev += q * sold + keptValue;
      soldSum += sold;
    }
    if (ev > best.ev + 1e-9) best = { price: q, ev, sold: soldSum / 4 };
  }
  let price = best.price;
  if (lv === 'normal') price -= Math.round(rand(s, p, FRUITS.indexOf(f) * 7) * 0.8);
  return { price: Math.max(floor, price), sold: best.sold };
}

/** What this computer puts out for sale (before rivals' stalls are known: it assumes they may sell all the ripe stock
 *  it recalls them holding; rules 18: it never reads the crate of a stall that opened before it). */
export function planStall(state: GameState, p: number): Stall {
  const s = planView(state, p);
  const pl = s.players[p];
  const stall: Stall = {};
  const lastDay = s.day >= s.config.days;
  for (const f of FRUITS) {
    const have = ripeCount(pl.stock, f);
    if (!have) continue;
    let out = have;
    // Holding back makes sense only when the fruit will be scarce tomorrow and keeps another night.
    if (!lastDay && level(s, p) !== 'easy' && scarceTomorrow(s, f)) {
      const { sold } = bestPost(s, p, f, have, (i) => ripeCount(s.players[i].stock, f));
      out = Math.max(pl.stock[f][0], Math.min(have, Math.ceil(sold + 0.5)));
    }
    // Rules 14: the holder of a standing order keeps back the pieces the order will take on its due day (crates take
    // the oldest pieces, so the freshest stay on the shelf).
    const o = s.standing;
    if (o && o.holder === p && o.fruit === f && o.due > s.day) out = Math.max(0, Math.min(out, have - Math.min(o.qty, orderStock(s, p, o))));
    // On the due day everything goes out: the order takes its pieces first.
    if (o && o.holder === p && o.fruit === f && o.due === s.day) out = have;
    if (out > 0) stall[f] = out;
  }
  return validateStall(s, p, stall) ? {} : stall;
}

/**
 * Rules 15, secret stalls: stall `p`'s working picture of the day once every stall is open. Each rival's crate is
 * rebuilt as a guess from what is public: how many pieces it put out, today's orders, and the pieces the stall is
 * known to hold. `memory` says how much is known (rules 18): true, the whole shelf it was seen to buy (a Hard
 * computer); 'today', only what it bought today, which is on show until the bell (a Normal computer); false, nothing
 * (an Easy computer, and the hints a person sees). The pieces are dealt one at a time, stalls in today's buying
 * order, each to the fruit with the most orders still unmet among the fruits the stall is known to hold; once those
 * run out the rest are older stock nobody recalls, guessed as Fresh pieces of the most wanted fruit (with full memory
 * there is no such stock). A stall collecting a standing order today is taken to deliver it first. The real crates
 * are never read, so a stall that puts out an unexpected fruit, or keeps one back, does fool the planner.
 */
export function believe(state: GameState, p: number, memory: boolean | 'today' = state.players[p].kind === 'ai' ? recall(state, p) : false): GameState {
  if (state.phase !== 'bid') return state;
  const s = publicView(state, p, memory);
  const pool = Object.fromEntries(FRUITS.map((f) => [f, rowCustomers(s).reduce((a, c) => a + c.wants.reduce((x, w) => x + (w.fruit === f ? Math.max(0, w.qty) : 0), 0), 0)])) as Record<FruitId, number>;
  const left = s.players.map((_, i) => (i === p ? 0 : outCount(s, i) ?? 0));
  const guess = s.players.map((pl) => Object.fromEntries(FRUITS.map((f) => [f, new Array<number>(pl.stock[f].length).fill(0)])) as Record<FruitId, number[]>);
  // The box of a piece the stall is known to hold: the oldest ripe box that still has one (as a computer stall's
  // crate takes them). -1: it is not known to hold another piece of that fruit.
  const known = (i: number, f: FruitId): number => (memory ? s.players[i].stock[f].findIndex((n, pos) => pos < FRUIT[f].ripe.length && n - guess[i][f][pos] > 0) : -1);
  // Places one piece of a fruit in a stall's guessed crate. False when the stall cannot be holding it (full memory) or has no piece left to place.
  const put = (i: number, f: FruitId): boolean => {
    const pos = known(i, f);
    if (left[i] <= 0 || (pos < 0 && memory === true)) return false;
    guess[i][f][pos < 0 ? FRUIT[f].ripe.length - 1 : pos]++;
    left[i]--;
    return true;
  };
  const due = orderDueToday(s);
  if (due && due.holder !== null && due.holder !== p) for (let k = 0; k < due.qty; k++) if (!put(due.holder, due.fruit)) break;
  for (let round = 0; round < 64 && left.some((n) => n > 0); round++) {
    for (const i of s.order) {
      if (left[i] <= 0) continue;
      const held = FRUITS.filter((x) => known(i, x) >= 0);
      const f = (held.length || memory === true ? held : [...FRUITS]).sort((a, b) => pool[b] - pool[a])[0];
      if (f === undefined) { left[i] = 0; continue; }
      put(i, f);
      pool[f]--;
    }
  }
  s.players.forEach((_, i) => {
    if (i === p || s.stalls[i] === null) return;
    const crate = Object.fromEntries(Object.entries(guess[i]).filter(([, t]) => t.some((n) => n > 0))) as Crate;
    s.stalls[i] = crateCounts(crate);
    (s.crates ??= s.players.map(() => null))[i] = crate;
  });
  return s;
}

/** One secret price per fruit put out, knowing only how many pieces every other stall put out (rules 15) and what
 *  this stall recalls of the rivals' buying (`memory`, see believe). */
export function planPrices(state: GameState, p: number, memory?: boolean | 'today'): { posts: Post[] } {
  const s = believe(state, p, memory);
  const posts: Post[] = [];
  for (const f of FRUITS) {
    const n = forSale(s, p, f);
    if (n <= 0) continue;
    // A standing order collected today takes its pieces first: price only what it leaves for the row.
    const { price } = bestPost(s, p, f, rowCount(s, p, f) || n, (i) => rowCount(s, i, f));
    posts.push({ fruit: f, price: Math.min(30, maxPrice(s, f), price) });
  }
  if (validatePrices(s, p, posts)) return { posts: posts.map((b) => ({ ...b, price: Math.max(minPrice(s, b.fruit), Math.min(30, maxPrice(s, b.fruit), b.price)) })) };
  return { posts };
}

/** A computer stall plays Favoured Trade when it adds at least this much to its takings in today's rush. */
export const FAVOURED_TRADE_MARGIN = 2;

/**
 * Rules 18, the tie step: would this computer stall play Favoured Trade now? Prices and crates are public by now, so
 * it runs the rush both ways (with the cards played so far) and plays the card when that adds FAVOURED_TRADE_MARGIN
 * or more to today's takings. On the last day the card is worth nothing afterwards, so any gain will do. An Easy
 * computer simply plays it when it is asked. Exported for tests.
 */
export function wantsFavouredTrade(s: GameState, p: number): boolean {
  if (s.phase !== 'tie' || !s.players[p].favours.includes('favouredTrade')) return false;
  if (level(s, p) === 'easy') return true;
  const keep = rushIncome(s)[p];
  const play = rushIncome({ ...s, players: s.players.map((pl, i) => (i === p ? { ...pl, favouredTrade: true } : pl)) })[p];
  return play - keep >= (s.day >= s.config.days ? 1 : FAVOURED_TRADE_MARGIN);
}

/**
 * Rules 18: what an upgrade adds to a computer stall's cash for each day left when no rival has built the same one,
 * as measured in computer games with each upgrade forced and compared with never building (3 stalls, 10 days;
 * docs/studio/review-17/balance/RULES-18-RESULTS.md). The Order Book is not here: it pays by the order, not by the
 * day (see upgradeWorth). The Ripening Room was measured again after its discount was dropped (DEC-101, PLAN-082):
 * with no rival holding one it added $1.54 a game at Normal and $2.81 at Hard, which with its $4 cost over the seven
 * days left is 0.8 and 1.0 a day (it was 1.7 and 1.5 with the discount).
 */
export const UPGRADE_RATE: Record<Level, Partial<Record<UpgradeId, number>>> = {
  easy: { juicebar: 1.35, premium: 1.3, barrow: 0.75, ripening: 0.8 },
  normal: { juicebar: 1.35, premium: 1.3, barrow: 0.75, ripening: 0.8 },
  hard: { juicebar: 1.3, premium: 1.0, barrow: 1.05, ripening: 1.0 },
};
/**
 * An upgrade is worth less the more rivals have built the same one: they then fight over the same cheap mangoes, the
 * same old fruit or the same top prices. Measured (while it still had its discount): a Ripening Room was worth $7.7 a
 * game where almost no rival had one and $2.7 where both did; a Premium Display $4.2 and $1.6. Each rival with the same upgrade divides the daily
 * rate by a further `1 + UPGRADE_CROWD`, which also keeps a table of computers from all building the same thing.
 */
export const UPGRADE_CROWD = 0.35;

/**
 * What building this upgrade tonight is worth to a computer stall over the rest of the game, less its cost. Before
 * rules 18 the choice followed a fixed lean and mostly built the Ripening Room and the Order Book, the two that lost
 * it money. Exported for tests.
 */
export function upgradeWorth(s: GameState, p: number, u: UpgradeId): number {
  const pl = s.players[p];
  const left = s.config.days - s.day;
  const cost = UPGRADES[u].cost;
  if (u === 'orderbook') {
    // An order it holds now pays the bonus on every piece it delivers; a later order is won about one time in the
    // number of stalls (a little more with the book, which wins ties), and its stake is half.
    const n = s.players.length;
    const o = s.standing;
    const held = o && o.holder === p && o.due > s.day ? o.qty * ORDER_BOOK_BONUS * 0.8 : 0;
    const later = Array.from({ length: left }, (_, k) => s.day + 1 + k).filter((d) => isMarketDay(s, d) && d + ORDER_LEAD <= s.config.days).length;
    return held + later * (1.3 / n) * (orderQty(n) * ORDER_BOOK_BONUS * 0.8 + 1) - cost;
  }
  if (u === 'ripening' && (!s.config.unripe || left < 2)) return -cost;
  let rate = UPGRADE_RATE[level(s, p)][u] ?? 0;
  if (u === 'juicebar') {
    // Old fruit about (on its shelf or cheap at the market) is what a Juice Bar lives on.
    const atRisk = FRUITS.reduce((a, f) => a + pl.stock[f][0] + (pl.stock[f][1] ?? 0), 0);
    const oldAtMarket = FRUITS.reduce((a, f) => a + s.market[f].slice(0, 2).reduce((x, y) => x + y, 0), 0);
    if (atRisk >= 3 || oldAtMarket >= 4) rate += 0.3;
  }
  if (u === 'ripening' && pl.stock.mango.slice(FRUIT.mango.ripe.length).some((c) => c > 0)) rate += 0.2;
  // Upgrades are public: count the rivals who already have this one.
  const same = s.players.filter((o, i) => i !== p && o.upgrades.includes(u)).length;
  return (rate / (1 + UPGRADE_CROWD * same)) * left - cost;
}

/** The speciality this computer shop would build now (`skip` leaves one out, for balance tests). Rules 18: the one
 *  worth the most to it (see upgradeWorth), if that is worth more than it costs; a per-shop lean spreads the plans. */
export function pickUpgrade(s: GameState, p: number, skip?: UpgradeId): UpgradeId | null {
  const pl = s.players[p];
  const lv = level(s, p);
  if (lv === 'easy' && rand(s, p, 99) < 0.6) return null;
  let best: { u: UpgradeId; v: number } | null = null;
  (Object.keys(UPGRADES) as UpgradeId[]).forEach((u, k) => {
    if (u === skip || canUpgrade(s, p, u)) return;
    // Keep enough cash to buy fruit tomorrow.
    if (pl.cash - UPGRADES[u].cost < 6) return;
    const v = upgradeWorth(s, p, u) + (rand(s, p, 7 + k * 3) - 0.5) * (lv === 'easy' ? 6 : 2);
    if (v > 0.5 && (!best || v > best.v)) best = { u, v };
  });
  return (best as { u: UpgradeId; v: number } | null)?.u ?? null;
}

/**
 * PLAN-118: a League stage's rival habit: a computer seat that first buys `n` pieces of one fruit each day (the
 * freshest ripe pieces it can), whatever it thinks of them. Null when it has its pieces or cannot buy more.
 */
function overbuy(s: GameState, p: number): GameState | null {
  const pl = s.players[p];
  const h = pl.kind === 'ai' && s.day >= openDay(s.config) ? stageSetup(s.config)?.overbuy?.find((x) => x.seat === p) : undefined;
  if (!h) return null;
  const got = (pl.boughtFruit?.[h.fruit] ?? []).reduce((a, x) => a + x, 0);
  if (got >= h.n) return null;
  for (let pos = FRUIT[h.fruit].ripe.length - 1; pos >= 0; pos--) if (!canBuy(s, p, h.fruit, pos)) return buy(s, p, h.fruit, pos);
  return null;
}

/**
 * PLAN-118: brings a new Market League game to where its stage opens (`StageSetup.open`), by real game actions only:
 * the days before the opening day are played by the computer for every seat (the person's as a Normal computer);
 * then, on the opening day, the game goes on to the step the stage opens at, with every computer ahead of the person
 * already done. Any other game comes back as it is.
 */
export function openStage(state: GameState): GameState {
  const open = stageSetup(state.config)?.open;
  if (!open || state.phase === 'over') return state;
  const day = openDay(state.config);
  const at = open.at ?? 'morning';
  let s = state;
  for (let guard = 0; guard < 5000 && s.phase !== 'over'; guard++) {
    if (s.day === day) {
      // The opening day: past the morning (unless the stage opens there), the computers ahead of the person bid or
      // buy, and the game stops where the person is first asked to decide.
      if (s.phase === 'morning') { if (at === 'morning') return s; s = beginBuying(s); continue; }
      const p = activePlayer(s);
      if ((s.phase !== 'order' && s.phase !== 'buy') || p < 0 || s.players[p].kind !== 'ai') return s;
      const next = aiActFor(s, p);
      if (!next) return s;
      s = next;
      continue;
    }
    if (s.phase === 'morning') s = beginBuying(s);
    else if (s.phase === 'reveal') s = finishReveal(s);
    else {
      // Every seat is played by the computer before the stage opens: the person's as a Normal computer.
      const p = s.phase === 'evening' ? s.order.find((q) => eveningOpen(s, q)) ?? activePlayer(s) : activePlayer(s);
      const next = p >= 0 ? aiActFor(s, p) : null;
      if (!next) throw new Error(`Stage opening stuck in ${s.phase}`);
      s = next;
    }
  }
  return s;
}

// ---------- Dice Market 2.0 ----------
// The computer for the mode's three steps: buying, the Offer step (one die a turn, or a pass) and the Price step.
// It plans only on `publicView(state, p, true)`: cash, market, collected cards, today's face-up cards, tomorrow's
// regular, the backs of the walk-ins still face down (today's while stalls buy, with `walkInsDown`, and tomorrow's),
// the placements made so far and the earlier days' results. A back names the card's fruit kinds only; what such a
// card is likely to want and pay is worked out from the printed deck and the cards whose whereabouts are public
// (`diceFronts`), never from the card itself. A front the stall has been shown (Gossip, Sharp Ears) is used as it is. Of a rival's
// rack it uses what that view holds: every die when racks stand open; with hidden racks (PLAN-145) only the dice the
// rival has placed, what it bought today, and how many dice it holds (`rackCount`), from which it estimates the rest.
// It never reads a rival's price before the reveal, a face-down card's front, a deck's order or the random seed (it draws its own variety from
// public things: see `diceRand`). Easy, Normal and Hard see exactly the same; they differ in how well they use it
// (DICE_LEVEL). A simulation can also give a seat a trading style (DICE_PROFILES, through `PlayerConfig.diceProfile`).

/** Knobs of the Dice Market computer, in one place so a simulation can try other values. */
export const DICE_AI = {
  /** What one star is worth to it, in dollars, when it weighs a card ... */
  vpWorth: 16,
  /** ... times this on the day before the last, and on the last day (cash then only breaks ties). */
  vpLate: 1.5,
  vpLast: 3,
  /** What a dollar of cost weighs on the last day (unsold dice and unspent cash are both nearly worthless then). */
  lastDayCash: 0.4,
  /** While buying: a card is worth 1 / (1 + this x rivals whose racks already fill it) ... */
  rivalCovers: 0.7,
  /** ... and (Hard) this much more per rival still to buy today who is two dice or fewer short of it. */
  rivalMayCover: 0.25,
  /** The share of the highest asking price a Normal computer asks when a rival has offered as many dice on the same
   *  customer; lowered by `contestedVp` for each star at stake, and multiplied by `contestedLast` on the last day. */
  contestedAsk: 0.45,
  contestedVp: 0.1,
  contestedLast: 0.5,
  /** ... and by `contestedRich` when stars are at stake and it has the cash for its next days of buying anyway. */
  contestedRich: 0.5,
  /** Cash a stall wants in hand for a day of buying; with two days' worth (one on the day before the last) it is
   *  "rich": a further dollar is then worth `richCash` of a dollar to it (the most stars win, cash only breaks ties). */
  dayBudget: 10,
  richCash: 0.25,
  /** Hard's picture of a rival's asking price on a contested customer: evenly spread between these shares of the
   *  rival's own highest price ([low, high]); when stars are at stake; and on the last day. */
  rivalAsk: [0.5, 1] as [number, number],
  /** ... when stars are at stake ... */
  rivalAskVp: [0.3, 0.9] as [number, number],
  /** ... when stars are at stake and that rival is rich (cash is public) ... */
  rivalAskVpRich: [0.05, 0.5] as [number, number],
  rivalAskLast: [0.1, 0.7] as [number, number],
  /** In the Offer step: what a rival who could still reach its number of dice on a customer counts for, next to one
   *  who already has (1), by level. */
  rivalReach: { easy: 0, normal: 0.35, hard: 0.5 } as Record<Level, number>,
  /** PLAN-150, the pooled rule: of each rival still to place, the dice the computer counts on being ahead of its own on
   *  a customer (times `rivalReach`). */
  pooledLater: 0.5,
  /** ... and the least a die must add to a position to be put out. */
  pooledMargin: 0.25,
  /** ... and the share of what a die is worth kept that the computer counts against offering it. A die not bought goes
   *  back on the rack, so offering costs less than under the one-stall rule. */
  pooledKeep: 0,
  /** PLAN-152, the cheapest first: while offering (prices still secret), how much a rival's die on the same fruit
   *  counts as ahead of this stall's when the rival's is fresher, level, or older (freshness only breaks a level price). */
  pooledPriceAhead: [0.55, 0.5, 0.45] as [number, number, number],
  /** A die kept for a later day is worth this share of an average card price for its fruit ... */
  keep: 0.35,
  /** ... and this share of tomorrow's regular's price (and of the star it helps to win) when that card wants it. */
  keepRegular: 0.6,
  /** Buying ahead: the chance it gives a first spare die of a fruit to sell on a later day at full demand, the most
   *  it ever gives, what each die of the fruit already spare multiplies it by, and the gain it wants over the cost. */
  specChance: 0.55,
  specMax: 0.8,
  specDecay: 0.6,
  specMargin: 1,
  /** A card for tomorrow is worth this share of the same card today (tomorrow's event and rivals are unknown). */
  tomorrow: 0.6,
  /** Cash it keeps back when it buys for a later day. */
  reserve: 2,
  /** A card still face down (PLAN-148): a die counts as one the card will take when at least this share of the cards
   *  it may be would accept the die's freshness. */
  backAccept: 0.5,
  /** Hidden racks (PLAN-145): the chance it gives one die it cannot see on a rival's rack of being a piece a given
   *  card still wants (four fruit kinds, and the customer must accept its freshness). */
  hiddenDie: 0.3,
  /** One price per fruit (PLAN-145), Hard: how far its picture of a rival's prices moves from the spreads above toward
   *  the share of the card price that rival has asked on earlier days when another stall offered to the same customer
   *  (the results are public), and the number of such prices it wants to have seen before it does. */
  rivalHabit: 0.5,
  rivalHabitMin: 3,
  /** PLAN-149, in a game where leftover cash turns into stars at the end (`cashPerStar`): cash is no longer only a
   *  tie-break, so the allowances above that rest on that are replaced. A star is worth `endVpWorth` dollars, times
   *  `endVpLate` on the day before the last and `endVpLast` on the last day (in place of `vpWorth`, `vpLate` and
   *  `vpLast`: the star no longer grows as the end nears) ... (Measured at 4 stalls against the same computer without
   *  this, 400 games a level: a star at the rule's own $10 lost ground, so it stays at `vpWorth`.) */
  endVpWorth: 16,
  endVpLate: 1,
  endVpLast: 1,
  /** ... a dollar a stall already has plenty of is worth this much of a dollar (in place of `richCash`) ... */
  endRichCash: 1,
  /** ... and a dollar of cost on the last day weighs this much (in place of `lastDayCash`). */
  endLastDayCash: 1,
  /** PLAN-169, a game without stars (cash is the score): what one favour card a filled card or a delivered order
   *  gives is worth, in dollars, with more than one day of buying left; `favourLate` of that on the day before the
   *  last (one buying turn left to play it) and nothing on the last day (no buying turn left). */
  favourWorth: 3,
  favourLate: 0.5,
  /** PLAN-149, Scout: Normal and Hard play it on a face-down walk-in when a look would change what they buy today
   *  for at least this share of the cards the back may be. */
  scoutChange: 0.3,
  /** PLAN-149, upgrades by stars: the days of selling left on the evening the table `DICE_UPGRADE_STARS_AT` was
   *  measured for (Day 3 of 7); an upgrade built with fewer days left is worth that share of it ... */
  upgradeDays: 4,
  /** ... rivals who have built the same upgrade divide it by 1 + this times their share of the rivals (measured
   *  roughly, for the Ripening Room only: with every rival building one when it could, a build added 0.25 stars at
   *  4 stalls in place of 0.84, and 0.54 at 2 stalls in place of 0.65) ... */
  upgradeCrowd: 1.5,
  /** ... and the cash a stall keeps for tomorrow's buying when it builds (the table was measured for stalls that
   *  kept at least this much; with less in hand the same builds lost stars). */
  upgradeKeep: 6,
  /** PLAN-182, upgrades in colours: whether rivals' builds of the same upgrade lower the worth of the second upgrade of
   *  a colour too (off: the pair is bought for its own payoff and bonus lines). */
  pairCrowd: false,
  /** PLAN-149, standing orders. While it weighs a bid: each stall ahead of it in today's buying order is taken to
   *  buy this many of the order's dice before its turn ... */
  orderRivalTake: 1,
  /** ... of a later day's lorry it counts on this share when the lorry is known (tomorrow's), and this share of an
   *  average lorry when it is not (no more than it may buy in a day either way) ... */
  orderShare: 0.5,
  orderShareUnknown: 0.35,
  /** ... its chance of delivering every die: this much when its rack and today's market cover the order; otherwise
   *  `orderLater` when later lorries are counted on for `orderCover` times what is still missing, less in proportion
   *  below that ... */
  orderSure: 0.85,
  orderLater: 0.75,
  orderCover: 1.5,
  /** ... it bids only when that chance is at least this, by level ... */
  orderConf: { easy: 0.4, normal: 0.5, hard: 0.5 } as Record<Level, number>,
  /** ... a die it must still buy costs its price and this much for the buy and the rack space it takes from a
   *  customer's die; a part delivery is taken to be this share of the dice ... */
  orderSlot: 6,
  orderPart: 0.5,
  /** ... the bid must leave at least this much, by level ... */
  orderMargin: { easy: 3, normal: 1, hard: 1 } as Record<Level, number>,
  /** ... and its picture of a rival that can pay the stake and has not passed: it bids with this chance (a rival
   *  already seen to be in: surely), any whole price from $1 to this share of the ceiling as likely as the next
   *  (Normal; Hard expects lower bids). Easy has no such picture: it bids anywhere from its lowest worthwhile price
   *  to the ceiling. */
  orderRivalBids: 0.6,
  orderRivalTop: { easy: 1, normal: 1, hard: 1 } as Record<Level, number>,
};

/** PLAN-153: the levels and knobs it replaced, for tests and simulations that play the computer as it was before
 *  (Normal also bought spare dice for later days; Hard read a card back by its best order and bid for standing
 *  orders more warily). A test sets these into `DICE_LEVEL` and `DICE_AI` and puts the others back afterwards. */
export const DICE_AI_BEFORE_153 = {
  levels: { normal: { spec: true }, hard: { read: 'best' } } as Partial<Record<Level, Partial<(typeof DICE_LEVEL)[Level]>>>,
  ai: {
    orderConf: { easy: 0.4, normal: 0.5, hard: 0.6 } as Record<Level, number>,
    orderMargin: { easy: 3, normal: 1, hard: 0.5 } as Record<Level, number>,
    orderRivalTop: { easy: 1, normal: 1, hard: 0.6 } as Record<Level, number>,
  } as Partial<typeof DICE_AI>,
};

/** What a level does with what every stall can see. Information is the same at every level. */
export const DICE_LEVEL: Record<Level, {
  /** Does it buy for tomorrow's regular and for later days (green mangoes, spare dice)? */
  ahead: boolean;
  /** PLAN-153: ... and does it also buy spare dice for a later day that no card it can see wants yet? */
  spec: boolean;
  /** Does it read the backs of tomorrow's walk-ins (the fruit kinds) when it buys ahead? */
  backs: boolean;
  /** PLAN-148, walk-ins face down while stalls buy: how it reads a card back (every level sees the same back).
   *  'crude': as an average card of the whole deck, whatever its fruits (an average order of each fruit shown, at the
   *  average price, for the average stars, any freshness). 'deck': as the cards of the deck that have this back and
   *  are not publicly somewhere else, each as likely as the next; it buys for their average order. 'best': the same
   *  cards, and it buys for the order among them that is worth the most after the cost of the dice. */
  read: 'crude' | 'deck' | 'best';
  /** Does it look at rivals' racks when it weighs a card? */
  rivals: boolean;
  /** Does it know that the most dice wins whatever the price (and so asks the most when it cannot lose)? */
  quantity: boolean;
  /** Does it weigh each asking price against what rivals may ask (the others use a rule of thumb)? */
  model: boolean;
}> = {
  easy: { ahead: false, spec: false, backs: false, read: 'crude', rivals: false, quantity: false, model: false },
  normal: { ahead: true, spec: false, backs: false, read: 'deck', rivals: true, quantity: true, model: false },
  hard: { ahead: true, spec: true, backs: true, read: 'deck', rivals: true, quantity: true, model: true },
};

/** A trading style: how a seat leans. Every number is a multiplier or a switch on the ordinary computer. */
export interface DiceStyle {
  /** Multiplies what a star is worth to it. */
  vp: number;
  /** Multiplies its asking price on a contested customer ... */
  ask: number;
  /** ... which is never below this share of the most it may ask ... */
  askFloor: number;
  /** ... and never above this share, contested or not. */
  askCap: number;
  /** Buys only Fresh dice and leans to Premium cards. */
  fresh: boolean;
  /** Buys the oldest (cheapest) dice a card accepts and leans away from Premium cards. */
  cheap: boolean;
  /** Multiplies the worth of a card that wants a mango, and of a mango bought ahead. */
  mango: number;
  /** Leans to fruit kinds it does not hold and to customers it has not offered to yet (0: no lean). */
  spread: number;
  /** Multiplies the worth of tomorrow's cards and of dice bought or kept for a later day. */
  ahead: number;
  /** Cash kept back when buying for a later day. */
  reserve: number;
  /** Always asks the lowest price there is. */
  dollar: boolean;
  /** Spends what it has every day, whatever the dice are worth to it, so that it is the poorest and buys first. */
  spendAll: boolean;
  /** PLAN-149: does it know that leftover cash turns into stars at the end (in a game where it does)? False: it
   *  weighs cash as before that rule, as a tie-break only (a simulation's yardstick). */
  endCash: boolean;
}
const DICE_STYLE: DiceStyle = { vp: 1, ask: 1, askFloor: 0, askCap: 1, fresh: false, cheap: false, mango: 1, spread: 0, ahead: 1, reserve: DICE_AI.reserve, dollar: false, spendAll: false, endCash: true };

/**
 * The trading styles a simulation can seat (never the app: its seats are plain Easy, Normal or Hard).
 * aggressive: low prices for stars. premium: Fresh stock, high prices. discount: old cheap dice, undercuts.
 * mango: goes for mango cards. diversifier: a little of everything, an offer to every customer. planner: buys for
 * tomorrow. adaptive: aggressive when behind on stars, dear when ahead (see `diceStyle`). The last two try to break
 * the game: dollar always asks $1; pauper spends everything and asks little, to stay the poorest and buy first.
 * tiebreak (PLAN-149): the ordinary computer as it played before leftover cash turned into stars at the end.
 */
export const DICE_PROFILES: Record<DiceProfile, Partial<DiceStyle>> = {
  aggressive: { vp: 2, ask: 0.6 },
  premium: { fresh: true, ask: 1.25, askFloor: 0.8 },
  discount: { cheap: true, ask: 0.6 },
  mango: { mango: 2.5 },
  diversifier: { spread: 1 },
  planner: { ahead: 1.8, reserve: 0 },
  adaptive: {},
  dollar: { dollar: true },
  pauper: { spendAll: true, ask: 0.5, askCap: 0.5, reserve: 0 },
  tiebreak: { endCash: false },
};
export const DICE_PROFILE_IDS = Object.keys(DICE_PROFILES) as DiceProfile[];

/** Stars adrift of (or ahead of) the best rival at which the adaptive style changes its play. */
const ADAPTIVE_GAP = 3;

/** The style seat `p` plays: the ordinary one unless a simulation gave the seat a profile. */
function diceStyle(v: GameState, p: number): DiceStyle {
  const id = v.players[p].diceProfile;
  if (!id || !(id in DICE_PROFILES)) return DICE_STYLE;
  if (id === 'adaptive') {
    // Collected cards are public: behind the best rival it buys stars with low prices, ahead of it it holds out for cash.
    // PLAN-169: without stars, the score is cash (ten dollars counting as one step of the gap).
    const score = (i: number): number => (starsOn(v.config) ? vpOf(v, i) : v.players[i].cash / diceRules(v.config).cashPerStar);
    const best = Math.max(0, ...v.players.map((_, i) => (i === p ? 0 : score(i))));
    const gap = score(p) - best;
    return { ...DICE_STYLE, ...(gap <= -ADAPTIVE_GAP ? DICE_PROFILES.aggressive : gap >= ADAPTIVE_GAP ? { ask: 1.25, askFloor: 0.7 } : {}) };
  }
  return { ...DICE_STYLE, ...DICE_PROFILES[id] };
}

/** The mode's own averages, from the cards of this game (public: every card is printed): what a card that wants a
 *  fruit asks of it and pays for it, and the stars of an average card (for a card still face down). */
type DiceAvg = Record<FruitId, { qty: number; max: number }> & { vp: number };
const DICE_AVG = new WeakMap<object, DiceAvg>();
function diceAvg(v: GameState): DiceAvg {
  const cards = customerCards(v.config);
  let out = DICE_AVG.get(cards);
  if (!out) {
    const rules = diceRules(v.config);
    const by = Object.fromEntries(FRUITS.map((f) => {
      const ws = cards.flatMap((c) => c.wants).filter((w) => w.fruit === f);
      return [f, { qty: ws.reduce((a, w) => a + w.qty, 0) / Math.max(1, ws.length), max: ws.reduce((a, w) => a + w.max, 0) / Math.max(1, ws.length) }];
    })) as Record<FruitId, { qty: number; max: number }>;
    out = { ...by, vp: Math.round(cards.reduce((a, c) => a + cardVp(rules, c), 0) / Math.max(1, cards.length)) };
    DICE_AVG.set(cards, out);
  }
  return out;
}

interface Die { fruit: FruitId; pos: number }
/** A card the Dice Market computer weighs: a customer in the row, one who comes today or tomorrow, or the back of one
 *  of tomorrow's walk-ins (`back`: only the fruit kinds are known). `nights`: how many nights away it is. */
interface DiceCard {
  id?: number; wants: Want[]; pref?: Pref; vp: number; generous?: boolean; guest?: boolean; nights: number; back?: boolean;
  /** PLAN-148: for a back read from the deck, the cards it may be. `wants` is then the order it buys for. */
  fronts?: DiceFront[];
  /** PLAN-149: the standing order this stall holds (no rival can serve it), and the stake that comes back with a
   *  full delivery. */
  order?: boolean;
  stake?: number;
}
/** One card a face-down back may be, and the chance of it. */
interface DiceFront { wants: Want[]; pref: Pref; vp: number; chance: number }

/** The fruit kinds on a card, as a back shows them: which kinds, in no order. */
const backKey = (wants: Want[]): string => FRUITS.filter((f) => wants.some((w) => w.fruit === f)).join('+');

/**
 * PLAN-148: the cards of the deck whose whereabouts stall `p` does not know: every printed card but those face up in
 * the row or on the strip, those it has itself been shown, the discard pile and the cards stalls have collected (all
 * public). They are the deck and the walk-ins still face down for it, as a person at the table could list them. It is
 * worked out from what is on show, not from the view's deck list, and never from a face-down card itself.
 */
export function dicePool(v: GameState): CustomerCard[] {
  const cards = customerCards(v.config);
  const known = new Set<string>();
  for (const c of [v.forecast, v.nextForecast, ...v.queue, ...v.nextQueue, ...v.firstMarket, ...v.secondMarket]) if (c?.name) known.add(c.name);
  for (const i of v.customerDiscard ?? []) if (cards[i]) known.add(cards[i].name);
  for (const pl of v.players) for (const c of pl.cards ?? []) known.add(c.name);
  return cards.filter((c) => !known.has(c.name));
}

/** PLAN-148: what the back of a face-down walk-in may be: the cards of `pool` with exactly its fruit kinds, each as
 *  likely as the next (the deck was shuffled). Their fruits are listed in the one fixed order, as the back is read. */
function diceFronts(v: GameState, pool: CustomerCard[], back: Customer): DiceFront[] {
  const rules = diceRules(v.config);
  const key = backKey(back.wants);
  const same = pool.filter((c) => backKey(c.wants) === key);
  return same.map((c) => ({
    wants: FRUITS.flatMap((f) => { const qty = c.wants.reduce((a, w) => a + (w.fruit === f ? w.qty : 0), 0); const w = c.wants.find((x) => x.fruit === f); return w ? [{ ...w, qty }] : []; }),
    pref: c.pref ?? prefOf(c.name), vp: diceGain(v, cardVp(rules, c)), chance: 1 / same.length,
  }));
}

/** The chance that a card takes a die once its day has come: 1 or 0 for a card that is known; for a back read from
 *  the deck, the share of the cards it may be that accept the die's freshness. */
function diceChance(v: GameState, card: DiceCard, d: Die): number {
  if (!card.fronts) return diceTakes(v, card.pref, d, card.nights) ? 1 : 0;
  return card.fronts.reduce((a, fr) => a + (diceTakes(v, fr.pref, d, card.nights) ? fr.chance : 0), 0);
}
/** Does a card count this die as one it will take? (A back read from the deck: see `DICE_AI.backAccept`.) */
const diceFits = (v: GameState, card: DiceCard, d: Die): boolean => diceChance(v, card, d) >= (card.fronts ? DICE_AI.backAccept : 1);

/** A want's price on the card's day: today's (with today's event), or for a later day the printed one. */
const diceDayPrice = (v: GameState, w: Want, nights: number, generous?: boolean): number => (nights > 0 ? Math.max(1, w.max) : effectiveMax(v, w, generous));

/**
 * PLAN-148: what a back read from the deck is worth to a stall that holds `dice` for it, before any lean: over the
 * cards it may be, what each would pay for the dice it accepts (no more of a fruit than it wants), with its stars when
 * its whole order is covered; a card left part filled counts for `part` of its pay (any stall with more dice beats a
 * part offer) and no stars.
 */
function diceBackWorth(v: GameState, card: DiceCard, dice: Die[], vpW: number, part: number): number {
  return (card.fronts ?? []).reduce((a, fr) => {
    let pays = 0, whole = true;
    for (const w of fr.wants) {
      const n = Math.min(w.qty, dice.filter((d) => d.fruit === w.fruit && diceTakes(v, fr.pref, d, card.nights)).length);
      pays += n * diceDayPrice(v, w, card.nights);
      if (n < w.qty) whole = false;
    }
    return a + fr.chance * (whole ? pays + vpW * fr.vp : pays * part);
  }, 0);
}

/** A back as an average card of the whole deck (the 'crude' reading, and the only one before PLAN-148). */
function diceCrudeBack(v: GameState, c: Customer, nights: number, sorted: boolean): DiceCard {
  const fruits = sorted ? FRUITS.filter((f) => c.wants.some((w) => w.fruit === f)) : c.wants.map((w) => w.fruit);
  return { id: c.id, wants: fruits.map((fruit) => ({ fruit, qty: Math.max(1, Math.round(diceAvg(v)[fruit].qty)), max: diceAvg(v)[fruit].max })), vp: diceGain(v, diceAvg(v).vp), nights, back: true };
}

/** PLAN-148: a back read from the deck. It buys for the average order of the cards it may be (each fruit's number
 *  rounded, one at least); `diceBuy` may choose another of their orders ('best'). With no such card, the crude one. */
function diceDeckBack(v: GameState, pool: CustomerCard[], c: Customer, nights: number): DiceCard {
  const fronts = diceFronts(v, pool, c);
  if (!fronts.length) return diceCrudeBack(v, c, nights, true);
  const mean = (get: (fr: DiceFront) => number): number => fronts.reduce((a, fr) => a + fr.chance * get(fr), 0);
  const wants: Want[] = fronts[0].wants.map((w) => ({
    fruit: w.fruit,
    qty: Math.max(1, Math.round(mean((fr) => fr.wants.find((x) => x.fruit === w.fruit)?.qty ?? 0))),
    max: mean((fr) => fr.wants.find((x) => x.fruit === w.fruit)?.max ?? 0),
  }));
  return { id: c.id, wants, vp: mean((fr) => fr.vp), nights, back: true, fronts };
}

/** A number from 0 to 1 that depends only on public things (the day, the seat, every stall's cash), so the computer
 *  varies without drawing on the game's own random numbers. */
function diceRand(v: GameState, p: number, salt: number): number {
  const cash = v.players.reduce((a, x) => (a * 31 + x.cash) >>> 0, 7);
  const r = new Rng((cash ^ (p * 7919) ^ (v.day * 104729) ^ (salt * 31)) >>> 0);
  r.float();
  return r.float();
}

/** PLAN-149: does this seat reckon with leftover cash turning into stars at the end? (The rule is public: it is the
 *  game's set-up.) */
const diceCashCounts = (v: GameState, st: DiceStyle): boolean => st.endCash && (cashPerStar(v) > 0 || (diceOn(v.config) && !starsOn(v.config)));

/** PLAN-169: what a filled card (or, with `order`, a standing order delivered in full) earns, in the units
 *  `diceVpWorth` prices: its stars (`vp`) in a game with stars; otherwise the favour cards it gives. */
function diceGain(v: GameState, vp: number | undefined, order = false): number {
  return starsOn(v.config) ? vp ?? 0 : diceFavourGain(v.config, order);
}

/** What a star is worth to seat `p` today, in dollars. PLAN-169: without stars, what a favour card is worth. */
function diceVpWorth(v: GameState, st: DiceStyle): number {
  const left = v.config.days - v.day;
  if (!starsOn(v.config)) return DICE_AI.favourWorth * (left <= 0 ? 0 : left === 1 ? DICE_AI.favourLate : 1);
  if (diceCashCounts(v, st)) return DICE_AI.endVpWorth * st.vp * (left <= 0 ? DICE_AI.endVpLast : left === 1 ? DICE_AI.endVpLate : 1);
  return DICE_AI.vpWorth * st.vp * (left <= 0 ? DICE_AI.vpLast : left === 1 ? DICE_AI.vpLate : 1);
}

/** Has stall `r` the cash for its next days of buying in hand (cash is public)? On the last day every stall has. */
function diceRich(v: GameState, r: number): boolean {
  const left = v.config.days - v.day;
  return left <= 0 || v.players[r].cash >= DICE_AI.dayBudget * Math.min(2, left);
}

/** What a further dollar is worth to stall `r` (cash is public): a whole dollar while it is short of its next days'
 *  buying, `richCash` once it has that in hand, in between on the way; on the last day cash only breaks ties. */
function diceCashWorth(v: GameState, r: number, st: DiceStyle): number {
  const left = v.config.days - v.day;
  // PLAN-149: where cash turns into stars at the end, a spare dollar keeps `endRichCash` of its worth, last day included.
  const counts = diceCashCounts(v, st);
  const rich = counts ? DICE_AI.endRichCash : DICE_AI.richCash;
  if (left <= 0) return counts ? rich * DICE_AI.endLastDayCash : rich * DICE_AI.lastDayCash;
  const want = DICE_AI.dayBudget * Math.min(2, left);
  const cash = v.players[r].cash;
  return cash >= want ? rich : cash <= want / 2 ? 1 : 1 - (1 - rich) * ((cash - want / 2) / (want / 2));
}

/** Steps every die ages tonight (today's event is public; later nights are taken as one step each). */
const diceTonight = (v: GameState): number => Math.max(0, 1 + (v.event?.ageExtra ?? 0));
/** Where a die at `pos` stands after `nights` nights (below 0: gone). */
const diceAged = (v: GameState, pos: number, nights: number): number => (nights <= 0 ? pos : pos - diceTonight(v) - (nights - 1));
/** Will a customer of this type take the die once `nights` nights have passed? */
const diceTakes = (v: GameState, pref: Pref | undefined, d: Die, nights: number): boolean => {
  const at = diceAged(v, d.pos, nights);
  return at >= 0 && acceptsStage(pref, stageAt(d.fruit, at));
};

/** What a card pays for a die of one of its fruits: today's price, or for a later day the printed one. */
function diceWantPrice(v: GameState, card: DiceCard, w: Want): number {
  if (card.back) return diceAvg(v)[w.fruit].max;
  return card.nights > 0 ? Math.max(1, w.max) : effectiveMax(v, w, card.generous);
}

/** The cards stall `p` may plan on while it buys: today's (the regular, the guest, and the walk-ins: face up from
 *  dawn, or with `walkInsDown` the ones it has been shown and the backs of the others, read as `read` says); with
 *  `ahead` tomorrow's regular; with `backs` the backs of tomorrow's walk-ins. */
function diceCards(v: GameState, p: number, ahead: boolean, backs: boolean, read: 'crude' | 'deck' | 'best'): DiceCard[] {
  const rules = diceRules(v.config);
  const before = v.phase === 'buy' || v.phase === 'morning';
  const row: Customer[] = before ? [...(v.forecast ? [v.forecast] : []), ...v.queue.filter((c) => c.seenBy?.includes(p))] : rowCustomers(v);
  const cards: DiceCard[] = row.map((c) => ({ id: c.id, wants: c.wants, pref: c.pref, vp: diceGain(v, c.vp), generous: c.generous, guest: c.guest, nights: 0 }));
  // PLAN-148: with the walk-ins face down while stalls buy, a back is read from the deck (the old switch keeps the
  // crude reading of tomorrow's backs, in the card's own fruit order, exactly as before).
  const down = rules.walkInsDown;
  const pool = down && read !== 'crude' ? dicePool(v) : null;
  const backOf = (c: Customer, nights: number): DiceCard => (pool ? diceDeckBack(v, pool, c, nights) : diceCrudeBack(v, c, nights, down));
  if (before && down) for (const c of v.queue) if (c.walkIn && !c.seenBy?.includes(p)) cards.push(backOf(c, 0));
  const guest = before ? eventGuest(v) : undefined;
  if (guest) cards.push({ wants: guest.wants, pref: prefOf(guest.name), vp: cardVp(rules, guest), guest: true, nights: 0 });
  if (v.day >= v.config.days) return cards;
  const next = before ? v.nextForecast : v.forecast;
  if (ahead && next) cards.push({ id: next.id, wants: next.wants, pref: next.pref, vp: diceGain(v, next.vp), generous: next.generous, nights: 1 });
  if (ahead && backs) {
    for (const c of before ? v.nextQueue : v.queue) {
      if (c.seenBy?.includes(p)) cards.push({ id: c.id, wants: c.wants, pref: c.pref, vp: diceGain(v, c.vp), generous: c.generous, nights: 1 });
      else cards.push(backOf(c, 1));
    }
  }
  return cards;
}

/** Takes from `rack` (changed in place) the dice a card will accept when it comes, oldest first (or freshest first),
 *  up to what it wants. Returns the dice taken and the fruits still missing, one entry a piece. */
function diceTake(v: GameState, rack: Stock, card: DiceCard, freshest = false): { got: Die[]; missing: FruitId[] } {
  const got: Die[] = [];
  const missing: FruitId[] = [];
  for (const w of card.wants) {
    let need = w.qty;
    const len = rack[w.fruit].length;
    for (let k = 0; k < len && need > 0; k++) {
      const pos = freshest ? len - 1 - k : k;
      if (!diceFits(v, card, { fruit: w.fruit, pos })) continue;
      while (rack[w.fruit][pos] > 0 && need > 0) { rack[w.fruit][pos]--; need--; got.push({ fruit: w.fruit, pos }); }
    }
    for (; need > 0; need--) missing.push(w.fruit);
  }
  return { got, missing };
}

const cloneStock = (st: Stock): Stock => Object.fromEntries(FRUITS.map((f) => [f, [...st[f]]])) as Stock;

/** How a style leans to or from a card. */
function diceLean(st: DiceStyle, card: DiceCard): number {
  // PLAN-149: a standing order it holds is a sure buyer on a known day: no lean, and no discount for the wait.
  if (card.order) return 1;
  let k = 1;
  if (card.wants.some((w) => w.fruit === 'mango')) k *= st.mango;
  if (st.fresh && card.pref === 'premium') k *= 1.4;
  if (st.cheap) k *= card.pref === 'premium' ? 0.5 : card.pref === 'bargain' ? 1.3 : 1;
  if (card.nights > 0) k *= DICE_AI.tomorrow * st.ahead * (card.back ? 0.5 : 1);
  return k;
}

/**
 * The next die a Dice Market computer buys, or null when it is done.
 *
 * Cards first. It goes through the cards it may plan on, the most valuable first, and sets aside the dice it holds
 * for each. For a card it cannot fill yet it prices the dice it would have to buy (the cheapest the customer will
 * still accept on the day; the stars count only when the whole card is filled, and a card that rivals' racks already
 * fill is worth less) and takes the plan with the best gain per die over its cost, within its buys, rack and cash.
 * Then, with buys left, dice for later days: a green mango for the cards two days out, or a spare die of a fruit
 * tomorrow's crowd is known to want, as long as the gain covers the cost, the die will last, and cash is kept back.
 * On the last day a dollar weighs little (stock and cash are both worthless at the end), so it buys for any star.
 */
function diceBuy(v: GameState, p: number): { f: FruitId; pos: number } | null {
  const pl = v.players[p];
  const lv = DICE_LEVEL[level(v, p)];
  const st = diceStyle(v, p);
  const buys = buyLimit(pl, v.config) - pl.boughtToday;
  const room = shelfSize(pl, v.config) - count(pl.stock);
  if (buys <= 0 || room <= 0) return null;
  const last = v.day >= v.config.days;
  const vpW = diceVpWorth(v, st);
  const cashW = !last ? 1 : diceCashCounts(v, st) ? DICE_AI.endLastDayCash : DICE_AI.lastDayCash;
  const myTurn = v.order.indexOf(p);
  const onRack = (f: FruitId, pos: number): Die => ({ fruit: f, pos: shelfPos(pl, f, pos) });
  // Rivals whose racks already fill a card of today's, and those who may yet buy toward it. With open racks their
  // dice are public; with hidden racks only what they bought today is, and the dice out of sight count by the chance
  // that they hold the missing pieces (`diceUnseen`).
  const crowd = (card: DiceCard): number => {
    if (!lv.rivals || card.nights > 0 || card.order) return 1;
    let k = 0;
    v.players.forEach((r, i) => {
      if (i === p) return;
      const miss = diceTake(v, cloneStock(r.stock), card).missing.length;
      const covers = miss === 0 ? 1 : diceUnseen(diceUnseenCount(v, i), miss);
      k += DICE_AI.rivalCovers * covers;
      if (miss > 0 && lv.backs && miss <= 2 && v.order.indexOf(i) > myTurn) k += DICE_AI.rivalMayCover * (1 - covers);
    });
    return 1 / (1 + k);
  };
  const worth = (card: DiceCard, dice: Die[], whole: boolean): number =>
    (dice.reduce((a, d) => a + diceWantPrice(v, card, card.wants.find((w) => w.fruit === d.fruit)!), 0) + (whole ? vpW * card.vp + (card.stake ?? 0) : 0)) * diceLean(st, card);
  // PLAN-148: a back read from the deck is worth what the cards it may be would pay for these dice (`diceBackWorth`).
  const PART = 0.6;
  const backWorth = (card: DiceCard, dice: Die[]): number => diceBackWorth(v, card, dice, vpW, PART) * diceLean(st, card);
  // A whole order in newly delivered dice (for a back: the freshest, which every card takes).
  const order = (card: DiceCard, wants: Want[] = card.wants): Die[] => wants.flatMap((w) => Array.from({ length: w.qty }, () => ({ fruit: w.fruit, pos: card.fronts ? FRUIT[w.fruit].ripe.length - 1 : 0 })));
  // 'best' (Hard): of the orders the back may hold, it buys for the one worth the most after the cost of the dice it
  // lacks (the cheapest at the market that fit; a fruit the market is out of at the price of a newly delivered die).
  const aim = (card: DiceCard): DiceCard => {
    if (!card.fronts || lv.read !== 'best') return card;
    const net = (wants: Want[]): number => {
      let cost = 0;
      for (const w of wants) {
        const held = pl.stock[w.fruit].reduce((a, k, pos) => a + (diceFits(v, card, { fruit: w.fruit, pos }) ? k : 0), 0);
        let cheapest = marketCost(v, w.fruit, FRUIT[w.fruit].ripe.length - 1);
        let found = false;
        for (let pos = 0; pos < v.market[w.fruit].length; pos++) {
          if (v.market[w.fruit][pos] <= 0 || !diceFits(v, card, onRack(w.fruit, pos))) continue;
          if (!found || marketCost(v, w.fruit, pos) < cheapest) cheapest = marketCost(v, w.fruit, pos);
          found = true;
        }
        cost += Math.max(0, w.qty - held) * cheapest;
      }
      return backWorth(card, order(card, wants)) - cost * cashW;
    };
    let pick = card.wants, top = net(card.wants);
    for (const fr of card.fronts) {
      const value = net(fr.wants);
      if (value > top) { pick = fr.wants; top = value; }
    }
    return pick === card.wants ? card : { ...card, wants: pick.map((w) => ({ ...w })) };
  };
  // PLAN-149: the standing order this stall holds is planned for like a card of its due day (at every level).
  const held = diceOrderGoals(v, p);
  const cards = [...diceCards(v, p, lv.ahead, lv.backs, lv.read), ...held]
    .map(aim)
    .map((card) => ({ card, odds: crowd(card) }))
    .map((x) => ({ ...x, value: (x.card.fronts ? backWorth(x.card, order(x.card)) : worth(x.card, order(x.card), true)) * x.odds }))
    .sort((a, b) => Number(!!b.card.order) - Number(!!a.card.order) || b.value - a.value);
  const rack = cloneStock(pl.stock);
  let best: { die: { f: FruitId; pos: number }; score: number } | null = null;
  // PLAN-149: the order it holds comes first. Its stars and its stake hang on the last die, so a stall that has
  // taken an order buys for it before any customer: every die at the market that will do on the due day, the cheapest
  // first, for as long as the order can still be met (before the due day it counts on later lorries; on the due day
  // the market must hold all that is missing, or the order is left to the ordinary weighing below, a die at a time).
  /** ... and the cash for its dice still to come (at a newly delivered die's price) is not spent on anything else. */
  let owed = 0;
  // PLAN-183: on Day 5 it may hold two orders: the one due today first, then the later one, each from the dice the
  // other has not taken.
  const pool = cloneStock(rack);
  for (const g of held) {
    const { missing } = diceTake(v, pool, g);
    if (g.nights > 0) owed += missing.length * diceRules(v.config).cost[g.wants[0].fruit][g.wants[0].fruit === 'mango' ? 'unripe' : 'fresh'];
    const fits: number[] = [];
    v.market[g.wants[0].fruit].forEach((k, pos) => { if (diceFits(v, g, onRack(g.wants[0].fruit, pos))) for (let i = 0; i < k; i++) fits.push(pos); });
    if (missing.length > 0 && fits.length > 0 && (g.nights > 0 || (fits.length >= missing.length && buys >= missing.length && room >= missing.length))) {
      const f = g.wants[0].fruit;
      const pos = fits.sort((a, b) => marketCost(v, f, a) - marketCost(v, f, b) || b - a)[0];
      if (!canBuy(v, p, f, pos)) return { f, pos };
    }
  }
  const purse = pl.cash - owed;
  for (const { card, odds } of cards) {
    const trial = cloneStock(rack);
    const { got, missing } = diceTake(v, trial, card);
    if (missing.length === 0) { for (const f of FRUITS) rack[f] = trial[f]; continue; }
    // (Whatever stands at the market now: with `marketCarry` off that is today's delivery only, and the plan never
    // counts on a die being there, or cheaper, on a later day.)
    // The dice to buy for it: for each missing piece the cheapest die at the market that the customer will accept
    // on its day (a Fresh-only style takes the freshest; of equals, the fresher).
    const market = cloneStock(v.market);
    const plan: { f: FruitId; pos: number; cost: number }[] = [];
    let cost = 0;
    const keepBack = card.nights > 0 ? st.reserve : 0;
    for (const f of missing) {
      if (plan.length >= buys || plan.length >= room) break;
      // (For a back read from the deck: a die at least `backAccept` of the cards it may be will take, and of those
      // the cheapest for its chance of being taken.)
      let pick = -1, pickRate = 0;
      for (let pos = market[f].length - 1; pos >= 0; pos--) {
        if (market[f][pos] <= 0 || !diceFits(v, card, onRack(f, pos))) continue;
        if (st.fresh && stageAt(f, shelfPos(pl, f, pos)) !== 'fresh' && card.nights === 0) continue;
        const rate = marketCost(v, f, pos) / diceChance(v, card, onRack(f, pos));
        if (pick < 0 || rate < pickRate) { pick = pos; pickRate = rate; }
      }
      if (pick < 0) continue;
      const c = plan.length === 0 ? buyCost(v, p, f, pick) : marketCost(v, f, pick);
      if (cost + c > (card.order ? pl.cash : purse) - keepBack) continue;
      market[f][pick]--;
      cost += c;
      plan.push({ f, pos: pick, cost: c });
    }
    if (!plan.length) continue;
    const whole = plan.length === missing.length;
    // A part order for a later day is not worth planning for: only whole cards there. (PLAN-149: but a standing
    // order it holds is bought for die by die, over the days until it is due.)
    if (!whole && card.nights > 0 && !card.order) continue;
    const bought = plan.map((x) => onRack(x.f, x.pos));
    // A part offer wins less often (any stall with more dice beats it) and earns no stars.
    // (PLAN-149, the order it holds: each die brings the bid and its share of the stars and of the stake that come
    // with the last one; with the order out of reach on its due day, the bid alone.)
    const orderDie = card.order ? card.wants[0].max + (whole || card.nights > 0 ? (vpW * card.vp + (card.stake ?? 0)) / Math.max(1, card.wants[0].qty) : 0) : 0;
    const gain = card.order
      ? bought.length * orderDie
      : card.fronts
      ? (backWorth(card, [...got, ...bought]) - backWorth(card, got)) * odds
      : worth(card, [...got, ...bought], whole) * odds * (whole ? 1 : PART) - worth(card, got, false) * odds * PART;
    const score = (gain - cost * cashW) / plan.length;
    if (whole) for (const f of FRUITS) rack[f] = trial[f];
    if (score <= 0 && !st.spendAll) continue;
    // Buy the scarcest die of the plan first: a rival's turn may take the rest.
    const first = [...plan].sort((a, b) => v.market[a.f][a.pos] - v.market[b.f][b.pos] || b.cost - a.cost)[0];
    if (canBuy(v, p, first.f, first.pos)) continue;
    if (!best || score > best.score) best = { die: { f: first.f, pos: first.pos }, score };
  }
  if (best) return best.die;
  if (last || (!(lv.ahead && lv.spec) && !st.spendAll)) return null;
  // Dice for later days. What is spare: the dice no card above has claimed.
  const n = v.players.length;
  const ahead = cards.filter((x) => x.card.nights > 0);
  let spec: { f: FruitId; pos: number; score: number } | null = null;
  for (const f of FRUITS) {
    for (let pos = v.market[f].length - 1; pos >= 0; pos--) {
      if (v.market[f][pos] <= 0 || canBuy(v, p, f, pos)) continue;
      const d = onRack(f, pos);
      // The first day it can be sold (a green die ripens first) and the selling days it then has.
      const ripe = FRUIT[f].ripe.length;
      const wait = Math.max(1, d.pos - (ripe - 1));
      const at = diceAged(v, d.pos, wait);
      if (at < 0 || at >= ripe || v.day + wait > v.config.days) continue;
      const days = Math.min(at + 1, v.config.days - v.day - wait + 1);
      if (st.fresh && stageAt(f, at) !== 'fresh') continue;
      // Demand it can see for that day (tomorrow's regular and backs), else what an average day wants per stall.
      const seen = wait === 1 ? ahead.reduce((a, x) => a + x.card.wants.reduce((b, w) => b + (w.fruit === f ? w.qty : 0), 0) * (x.card.back ? 0.6 : 1), 0) : 0;
      const usual = CARD_AVG[f] * (mangoFreeDay(v, v.day + wait) && f === 'mango' ? 0 : 1);
      const perStall = wait === 1 && lv.backs ? seen / n : (seen + usual * (n - (wait === 1 ? 1 : 0))) / n;
      const spare = count(rack, f) * (st.spread ? 1 + st.spread : 1);
      const chance = Math.min(DICE_AI.specMax, DICE_AI.specChance * perStall / Math.max(0.01, CARD_AVG[f]) * (1 + 0.15 * (days - 1))) * DICE_AI.specDecay ** spare;
      const value = chance * (diceAvg(v)[f].max + vpW * 0.3) * st.ahead * (f === 'mango' ? st.mango : 1) + (st.spread && count(pl.stock, f) === 0 ? st.spread : 0);
      const cost = buyCost(v, p, f, pos);
      if (purse - cost < st.reserve) continue;
      const score = value - cost - (st.cheap ? cost * 0.3 : 0);
      if (score < DICE_AI.specMargin && !st.spendAll) continue;
      if (!spec || score > spec.score) spec = { f, pos, score };
    }
  }
  return spec && { f: spec.f, pos: spec.pos };
}

/** Hidden racks (PLAN-145): how many of rival `r`'s dice the view does not show (0 with open racks). The view holds
 *  the dice it has placed and, in a view with memory, what it bought today; `rackCount` is public. */
function diceUnseenCount(v: GameState, r: number): number {
  const all = v.rackCount?.[r];
  return all === undefined ? 0 : Math.max(0, all - count(v.players[r].stock));
}

/** Hidden racks: the chance that `unseen` dice out of sight hold `need` given pieces (0 when there are too few). An
 *  estimate from the count alone: each die has the chance `hiddenDie` of being a piece that is wanted. */
function diceUnseen(unseen: number, need: number): number {
  if (need <= 0) return 1;
  if (unseen < need) return 0;
  return (1 - (1 - DICE_AI.hiddenDie) ** (unseen / need)) ** need;
}

/** On the first days no customer wants a mango (every mango arrives green). */
const mangoFreeDay = (v: GameState, day: number): boolean => mangoFree(v, day);

/** What keeping a die for a later day is worth to stall `p`, in dollars (nothing on the last day or for a die that is
 *  gone tonight; more when tomorrow's regular wants it). */
function diceKeep(v: GameState, d: Die, lv: (typeof DICE_LEVEL)[Level], st: DiceStyle): number {
  if (v.day >= v.config.days || diceAged(v, d.pos, 1) < 0) return 0;
  let keep = DICE_AI.keep * diceAvg(v)[d.fruit].max;
  const next = v.forecast;
  const w = lv.ahead && next ? next.wants.find((x) => x.fruit === d.fruit) : undefined;
  if (w && next && diceTakes(v, next.pref, d, 1)) keep = Math.max(keep, DICE_AI.keepRegular * (Math.max(1, w.max) + (diceVpWorth(v, st) * diceGain(v, next.vp)) / Math.max(1, next.wants.reduce((a, x) => a + x.qty, 0))));
  return keep * st.ahead;
}

/** A stall's position on one customer in the Offer step, as stall `p` weighs it with the free dice in `free`. */
interface DiceBid { customer: number; adds: Die[]; value: number }

function diceWeigh(v: GameState, p: number, c: Customer, free: Stock, lv: (typeof DICE_LEVEL)[Level], st: DiceStyle): DiceBid | null {
  if (diceRules(v.config).selling === 'pooled') return dicePooledWeigh(v, p, c, free, lv, st);
  const mine = placedBy(v, p, c.id);
  const card: DiceCard = { id: c.id, wants: c.wants, pref: c.pref, vp: diceGain(v, c.vp), generous: c.generous, guest: c.guest, nights: 0 };
  const open = (who: number): DiceCard => ({ ...card, wants: c.wants.map((w) => ({ ...w, qty: w.qty - placedBy(v, who, c.id).filter((x) => x.fruit === w.fruit).length })) });
  // Rivals: the dice each has on this customer, and how many each could still reach with the free dice this stall
  // can see (all of them with open racks; with hidden racks what the rival bought today and has not placed). `open`
  // and `unseen`: the pieces of the card it would then still lack, and its free dice out of sight (hidden racks).
  let most = 0;
  const reach: { now: number; can: number; open: number; unseen: number }[] = [];
  v.players.forEach((_, r) => {
    if (r === p) return;
    const now = placedBy(v, r, c.id).length;
    const more = v.offerPassed?.[r] ? null : diceTake(v, freeDice(v, r), open(r));
    most = Math.max(most, now);
    reach.push({ now, can: now + (more?.got.length ?? 0), open: more?.missing.length ?? 0, unseen: more ? diceUnseenCount(v, r) : 0 });
  });
  // Against a rival's offer the freshest dice (the higher total wins a tied price); otherwise the oldest.
  const { got, missing } = diceTake(v, cloneStock(free), open(p), most > 0);
  const total = mine.length + got.length;
  // The most dice wins: a customer on whom a rival already has more than this stall can reach is left alone.
  if (!got.length || total < most) return null;
  const mayReach = (r: (typeof reach)[number]): number => (r.can >= total ? 1 : total - r.can <= r.open ? diceUnseen(r.unseen, total - r.can) : 0);
  const against = reach.reduce((a, r) => a + (r.now >= total ? 1 : DICE_AI.rivalReach[level(v, p)] * mayReach(r)), 0);
  const dice: Die[] = [...mine.map((x) => ({ fruit: x.fruit, pos: x.pos })), ...got];
  const pays = dice.reduce((a, d) => a + cardPrice(v, c, d.fruit), 0);
  const stars = missing.length === 0 ? diceVpWorth(v, st) * diceGain(v, c.vp) : 0;
  const kept = dice.reduce((a, d) => a + diceKeep(v, d, lv, st), 0);
  let value = ((pays * (against > 0 ? DICE_AI.contestedAsk : 1) + stars) * diceLean(st, card) - kept) / (1 + against);
  if (st.spread && !mine.length) value += st.spread * 2;
  return value > 0 ? { customer: c.id, adds: got, value } : null;
}

/**
 * PLAN-150, the pooled rule: what stall `p`'s dice on customer `c` are worth, as it pictures the rush. For each fruit
 * the customer takes the freshest dice first, from every stall; prices are secret until the Price step, so a rival's
 * die level on freshness counts as half ahead of this stall's. A die is worth the card's price times its chance to be
 * bought (fewer than the wanted number ahead of it: the rivals' dice already placed, and on Normal and Hard a share for
 * the rivals still to place); the card's stars count when this stall would sell the most dice there and the dice
 * placed by everyone fill the card; less what the dice are worth kept.
 */
function dicePooledWorth(v: GameState, p: number, c: Customer, dice: Die[], lv: (typeof DICE_LEVEL)[Level], st: DiceStyle): number {
  const rivals = v.players.map((_, r) => r).filter((r) => r !== p);
  const later = rivals.filter((r) => !v.offerPassed?.[r] && r !== activePlayerOf(v)).length * DICE_AI.rivalReach[level(v, p)] * DICE_AI.pooledLater;
  let pays = 0, sold = 0;
  let rivalMost = 0;
  for (const r of rivals) rivalMost = Math.max(rivalMost, Math.min(placedBy(v, r, c.id).length, c.wants.reduce((a, w) => a + w.qty, 0)));
  let filled = true;
  for (const w of c.wants) {
    const own = dice.filter((d) => d.fruit === w.fruit).sort((a, b) => pooledFreshness(v, b.fruit, b.pos) - pooledFreshness(v, a.fruit, a.pos));
    const theirs = rivals.flatMap((r) => placedBy(v, r, c.id).filter((x) => x.fruit === w.fruit));
    if (own.length + theirs.length < w.qty) filled = false;
    const byPrice = diceRules(v.config).pooledOrder === 'price';
    const [hi, level, lo] = byPrice ? DICE_AI.pooledPriceAhead : [1, 0.5, 0];
    own.forEach((d, k) => {
      const f = pooledFreshness(v, d.fruit, d.pos);
      const ahead = k + theirs.reduce((a, x) => { const g = pooledFreshness(v, x.fruit, x.pos); return a + (g > f ? hi : g === f ? level : lo); }, 0) + later;
      const chance = Math.max(0, Math.min(1, w.qty - ahead));
      // (a die not bought goes back on the rack: only a sold die gives up what it is worth kept)
      pays += chance * (cardPrice(v, c, d.fruit) - DICE_AI.pooledKeep * diceKeep(v, d, lv, st));
      sold += chance;
    });
  }
  const keep = sold > rivalMost + 0.25 ? 1 : sold >= rivalMost - 0.25 ? 0.5 : 0;
  const stars = filled && sold > 0 ? keep * diceVpWorth(v, st) * diceGain(v, c.vp) : 0;
  return (pays + stars) * diceLean(st, { id: c.id, wants: c.wants, pref: c.pref, vp: diceGain(v, c.vp), generous: c.generous, guest: c.guest, nights: 0 });
}
const activePlayerOf = (v: GameState): number => v.order[v.offerTurn ?? -1] ?? -1;

/** PLAN-150, the pooled rule: stall `p`'s best next dice on customer `c`: what they add to the dice it has there. */
function dicePooledWeigh(v: GameState, p: number, c: Customer, free: Stock, lv: (typeof DICE_LEVEL)[Level], st: DiceStyle): DiceBid | null {
  const mine = placedBy(v, p, c.id).map((x) => ({ fruit: x.fruit, pos: x.pos }));
  const card: DiceCard = { id: c.id, wants: c.wants.map((w) => ({ ...w, qty: w.qty - mine.filter((x) => x.fruit === w.fruit).length })), pref: c.pref, vp: diceGain(v, c.vp), generous: c.generous, guest: c.guest, nights: 0 };
  // the freshest dice first when freshness decides before price; with the cheapest first (PLAN-152) the oldest it can
  // sell, so the fresher dice stay for later days
  const { got } = diceTake(v, cloneStock(free), card, diceRules(v.config).pooledOrder === 'fresh');
  if (!got.length) return null;
  const now = mine.length ? dicePooledWorth(v, p, c, mine, lv, st) : 0;
  // the dice that add something, one at a time (a die no one would buy is not put out)
  const adds: Die[] = [];
  let value = now;
  for (const d of got) {
    const w = dicePooledWorth(v, p, c, [...mine, ...adds, d], lv, st);
    if (w <= value + DICE_AI.pooledMargin) continue;
    adds.push(d);
    value = w;
  }
  if (!adds.length) return null;
  let gain = value - now;
  if (st.spread && !mine.length) gain += st.spread * 2;
  return gain > 0 ? { customer: c.id, adds, value: gain } : null;
}

/** PLAN-149: the standing orders stall `p` holds, as cards to buy for (none: it holds none, or they are past).
 *  PLAN-183: on Day 5 it may hold two: the one due today (`delivering`) and the one it has just won. */
function diceOrderGoals(v: GameState, p: number): DiceCard[] {
  return [v.delivering, v.standing].flatMap((o) => (!o || o.holder !== p || o.price === null || o.due < v.day ? [] : [
    { wants: [{ fruit: o.fruit, qty: o.qty, max: o.price, fixed: true }], pref: 'everyday' as const, vp: diceGain(v, o.vp, true), nights: o.due - v.day, order: true, stake: o.staked ?? 0 },
  ]));
}

/** PLAN-149, the Offer step: what the dice in `free` are worth on the standing order stall `p` must deliver today
 *  (null: none due, nothing it can place, or not worth it): the bid for each die it can still place, oldest first; with
 *  every die the order still wants, the stars and the stake as well; less what the dice are worth kept. */
function diceOrderOffer(v: GameState, p: number, free: Stock, lv: (typeof DICE_LEVEL)[Level], st: DiceStyle): DiceBid | null {
  const c = diceOrderCard(v);
  if (!c?.order || c.order.holder !== p) return null;
  const left = c.wants[0].qty - placedBy(v, p, c.id).length;
  if (left <= 0) return null;
  const { got } = diceTake(v, cloneStock(free), { wants: [{ ...c.wants[0], qty: left }], pref: c.pref, vp: diceGain(v, c.vp, !!c.order), nights: 0 });
  if (!got.length) return null;
  const whole = got.length === left;
  const value = got.length * c.order.price + (whole ? diceVpWorth(v, st) * diceGain(v, c.vp, true) + c.order.stake : 0) - got.reduce((a, d) => a + diceKeep(v, d, lv, st), 0);
  return value > 0 ? { customer: c.id, adds: got, value } : null;
}

/** PLAN-149: how stall `p` stands to deliver the standing order `o` (announced today, or one it holds), from its own
 *  view. `held`: dice on its rack the order will take on the due day. `need`: dice still to buy. `today`: of those,
 *  the ones it counts on buying today (the market is in view; stalls ahead of it in the buying order take some).
 *  `later`: what it counts on from the lorries still to come (tomorrow's is known; any after that is an average one).
 *  `conf`: its chance of delivering every die. `unit`: what a die costs it. */
export interface DiceOrderPlan { held: number; need: number; today: number; later: number; conf: number; unit: number }
export function diceOrderPlan(v: GameState, p: number, o: Standing): DiceOrderPlan {
  const pl = v.players[p];
  const n = v.players.length;
  const f = o.fruit;
  const nights = o.due - v.day;
  const takes = (pos: number, after: number): boolean => diceTakes(v, 'everyday', { fruit: f, pos }, after);
  // PLAN-183: dice it must deliver today on an older order of the same fruit are not there for this one.
  const d = v.delivering;
  const owed = d && d.holder === p && d.fruit === f && d.due === v.day && o !== d ? d.qty : 0;
  const held = Math.max(0, pl.stock[f].reduce((a, k, pos) => a + (takes(pos, nights) ? k : 0), 0) - owed);
  const need = Math.max(0, o.qty - held);
  const limit = buyLimit(pl, v.config);
  // Today: the dice at the market that will still do on the due day, less what stalls ahead of it may take.
  let market = 0;
  let unit = diceRules(v.config).cost[f][f === 'mango' ? 'unripe' : 'fresh'];
  v.market[f].forEach((k, pos) => {
    if (k <= 0 || !takes(shelfPos(pl, f, pos), nights)) return;
    market += k;
    unit = Math.min(unit, marketCost(v, f, pos));
  });
  const ahead = Math.max(0, v.order.indexOf(p));
  const room = Math.max(0, shelfSize(pl, v.config) - count(pl.stock));
  const today = Math.max(0, Math.min(need, limit - pl.boughtToday, room, market - ahead * DICE_AI.orderRivalTake));
  // Later lorries: a die bought on day `d` ages `due - d` nights on the rack (one step a night: no event is known).
  let later = 0;
  const green = v.config.unripe && FARMER_CARDS[0].unripe === f;
  for (let d = v.day + 1; d <= o.due; d++) {
    const known = d === v.day + 1 ? v.nextFarmer ?? null : null;
    const lands = (card: FarmerCard): number => shelfPos(pl, f, green ? v.market[f].length - 1 : card.okay ? FRUIT[f].ripe.lastIndexOf('okay') : freshPos(f)) - (o.due - d);
    const good = (card: FarmerCard): boolean => { const at = lands(card); return at >= 0 && at < FRUIT[f].ripe.length && stageAt(f, at) !== 'notso'; };
    const load = known
      ? (good(known) ? lorryLoadOf(v.config, known, null, f, n) : 0) * DICE_AI.orderShare
      : farmerCards(v.config).reduce((a, card) => a + (good(card) ? lorryLoadOf(v.config, card, null, f, n) : 0), 0) / FARMER_CARDS.length * DICE_AI.orderShareUnknown;
    later += Math.min(limit, load);
  }
  const short = need - today;
  const conf = short <= 0 ? DICE_AI.orderSure : later <= 0 ? 0 : DICE_AI.orderLater * Math.min(1, later / (short * DICE_AI.orderCover));
  return { held, need, today, later, conf, unit };
}

/**
 * PLAN-149: a Dice Market computer's secret bid for the standing order announced this morning (null: pass), from its
 * own view `v`.
 *
 * It plans the delivery first (`diceOrderPlan`): which of its dice will do on the due day, what it can buy today and
 * what later lorries may bring. A grape bought two days early is Soft by then; a green mango must be bought today
 * and nothing stays at the market overnight. It passes when its chance of a full delivery is too thin, or when the
 * stake and today's dice are more than its cash. A bid of `b` is then worth: with a full delivery `b` for each die and
 * the order's stars (a star at what it is worth to this stall in dollars); otherwise a part of the dice at `b` and the
 * stake lost; less what the dice still to buy cost and the buys they take from customers' dice.
 * The lowest bid wins, so of the bids that leave it enough it takes the one with the best chance of winning times
 * what winning is worth: Normal and Hard picture each rival that may still bid (cash is public, and so is who has
 * passed; a rival's price is not, and is never read) as bidding any price up to a share of the ceiling; Hard also
 * knows how a tied bid falls (fewest stars, then the buying order: both public). Easy bids anywhere from its lowest
 * worthwhile price to the ceiling.
 */
export function diceOrderBid(v: GameState, p: number): number | null {
  const o = v.standing;
  const pl = v.players[p];
  if (!o || !pl || o.holder !== null) return null;
  const stake = orderStake(v, p);
  if (pl.cash < stake) return null;
  const lv = level(v, p);
  const st = diceStyle(v, p);
  const plan = diceOrderPlan(v, p, o);
  if (plan.conf < DICE_AI.orderConf[lv]) return null;
  // The stake is cash it cannot buy with until the due day: what must be bought today has to be paid for today.
  if (pl.cash - stake < plan.today * plan.unit) return null;
  const stars = diceVpWorth(v, st) * diceGain(v, o.vp, true);
  const costs = plan.need * (plan.unit + DICE_AI.orderSlot) + plan.held * DICE_AI.keep * diceAvg(v)[o.fruit].max;
  const worth = (b: number): number => plan.conf * (o.qty * b + stars) + (1 - plan.conf) * (DICE_AI.orderPart * o.qty * b - stake) - costs;
  const margin = DICE_AI.orderMargin[lv];
  let low = 0;
  for (let b = 1; b <= o.ceiling && !low; b++) if (worth(b) >= margin) low = b;
  if (!low) return null;
  if (st.dollar) return 1;
  if (lv === 'easy') return low + Math.floor(diceRand(v, p, 61) * (o.ceiling - low + 1));
  const top = Math.max(1, Math.ceil(o.ceiling * DICE_AI.orderRivalTop[lv]));
  const rivals = v.players.map((r, i) => ({ r, i })).filter(({ r, i }) => i !== p && o.bids[i] !== 'pass' && r.cash >= o.stake);
  const wins = (b: number): number => rivals.reduce((a, { i }) => {
    const bids = o.bids[i] === null ? DICE_AI.orderRivalBids : 1;
    // A tie: Hard knows who takes it (fewest stars, then the earlier buyer); Normal calls it even.
    const sc = (j: number): number => (starsOn(v.config) ? vpOf(v, j) : v.players[j].cash); // PLAN-169: the tie goes to less cash
    const tie = lv === 'hard' ? ((r7On(v.config) ? v.order.indexOf(i) > v.order.indexOf(p) : sc(i) < sc(p) || (sc(i) === sc(p) && v.order.indexOf(i) < v.order.indexOf(p))) ? 1 : 0) : 0.5;
    const under = b > top ? 1 : (b - 1 + tie) / top;
    return a * (1 - bids * under);
  }, 1);
  let pick = low, best = -Infinity;
  for (let b = low; b <= o.ceiling; b++) {
    const value = wins(b) * worth(b);
    if (value > best) { best = value; pick = b; }
  }
  return pick;
}

/**
 * The die a Dice Market computer places now, or null to pass. It shares its free dice out over the customers, the
 * most valuable position first, and places the first die of the best one. A position is worth what the card pays for
 * the dice (less when a rival has, or could still reach, as many dice: then the price must come down and the sale is
 * not sure), plus the stars when the whole card is filled, less what the dice would be worth kept for a later day.
 * It always goes for as many dice as it can on a customer (the most dice wins before any price), never joins a
 * customer where a rival is already out of reach, and passes when no position is worth more than keeping the dice.
 * On Pasar Malam it also puts out a die it would not otherwise offer: the hawker pays for one unsold die a fruit.
 */
function dicePlace(v: GameState, p: number): { customer: number; fruit: FruitId; pos: number } | null {
  const lv = DICE_LEVEL[level(v, p)];
  const st = diceStyle(v, p);
  const bestIn = (free: Stock): DiceBid | null => {
    let top: DiceBid | null = null;
    for (const c of rowCustomers(v)) {
      const bid = diceWeigh(v, p, c, free, lv, st);
      if (bid && (!top || bid.value > top.value)) top = bid;
    }
    return top;
  };
  const less = (free: Stock, dice: Die[]): Stock => { const out = cloneStock(free); for (const d of dice) out[d.fruit][d.pos]--; return out; };
  const all = freeDice(v, p);
  let best = bestIn(all);
  // PLAN-149: the standing order it holds and must deliver today. It weighs two plans: the order's dice set aside
  // first and the best customer served from the rest, or the best customer first and the order from what is left
  // (a walk-in worth more than the order's stars and stake takes the dice). In the first plan a customer's die still
  // goes down first: the order has no rival, a customer may.
  const order = diceOrderOffer(v, p, all, lv, st);
  if (order) {
    const rest = bestIn(less(all, order.adds));
    const first = order.value + (rest?.value ?? 0);
    const second = (best?.value ?? 0) + (best ? diceOrderOffer(v, p, less(all, best.adds), lv, st)?.value ?? 0 : 0);
    if (first >= second) best = rest ?? order;
  }
  // ... and on a day before it is due: the dice that will do on the due day are kept for it (each is worth the bid and
  // its share of the stars and the stake), unless a customer today is worth more than what the order then loses.
  const goal = diceOrderGoals(v, p).find((g) => g.nights > 0);
  if (goal) {
    const each = goal.wants[0].max + (diceVpWorth(v, st) * goal.vp + (goal.stake ?? 0)) / Math.max(1, goal.wants[0].qty);
    const kept = (free: Stock): Die[] => diceTake(v, cloneStock(free), goal, true).got;
    const mine = kept(all);
    if (mine.length) {
      const rest = bestIn(less(all, mine));
      const first = mine.length * each + (rest?.value ?? 0);
      const second = (best?.value ?? 0) + (best ? kept(less(all, best.adds)).length * each : 0);
      if (first >= second) best = rest;
    }
  }
  if (best) return { customer: best.customer, fruit: best.adds[0].fruit, pos: best.adds[0].pos };
  // Pasar Malam: the hawker pays for one unsold die of each fruit offered. A die that fits no position above can
  // still be put out for it, when it is worth less kept.
  const hawker = v.event?.hawker ? diceRules(v.config).hawker : 0;
  if (!hawker || !lv.ahead) return null;
  const free = freeDice(v, p);
  for (const f of FRUITS) {
    if (placedBy(v, p).some((x) => x.fruit === f)) continue;
    for (let pos = 0; pos < FRUIT[f].ripe.length; pos++) {
      if (free[f][pos] <= 0 || diceKeep(v, { fruit: f, pos }, lv, st) >= hawker) continue;
      const to = legalCustomers(v, p, f, pos);
      if (to.length) return { customer: to[0], fruit: f, pos };
    }
  }
  return null;
}

/**
 * A Dice Market computer's asking prices, one per customer it offered to.
 *
 * With more dice than every rival on a customer it cannot lose (the most dice wins whatever the price): it asks the
 * most it may. With fewer it cannot win: the price is idle. Level with a rival on dice the lower price wins:
 * - Easy does not use the quantity rule: on any customer a rival also offered to it asks 60% to 100% of the most.
 * - Normal asks about `contestedAsk` of the most, less for each star at stake, half of that when it has cash to
 *   spare anyway, far less on the last day, and not below what its dice cost when no star is at stake.
 * - Hard weighs every price: the chance each level rival asks more (a spread of that rival's own top price, lower
 *   when stars are at stake, lower still when that rival has cash to spare, and on the last day; a tied price goes by
 *   the public tie-breaks) times what winning is worth (the price, at what a dollar is worth to it now; the stars;
 *   less what the dice are worth kept).
 * Only public things go in: placements, racks, perks, the buying order. A rival's price is never read.
 */
function diceAsks(v: GameState, p: number): Ask[] {
  const lv = DICE_LEVEL[level(v, p)];
  const st = diceStyle(v, p);
  const low = minAsk(v);
  const last = v.day >= v.config.days;
  const rules = diceRules(v.config);
  return offerCustomers(v, p).map((id, k) => {
    const max = maxAsk(v, p, id);
    const cap = Math.max(low, Math.min(max, Math.round(max * st.askCap)));
    if (st.dollar) return { customer: id, price: low };
    const c = rowCustomer(v, id);
    const mine = placedBy(v, p, id);
    const counts = v.players.map((_, r) => (r === p ? 0 : placedBy(v, r, id).length));
    const most = Math.max(0, ...counts);
    const fit = (price: number) => ({ customer: id, price: Math.max(low, Math.min(cap, Math.max(Math.round(max * st.askFloor), Math.round(price)))) });
    if (!c || most === 0) return fit(max);
    if (!lv.quantity) return fit(max * (0.6 + 0.4 * diceRand(v, p, 11 + k)) * st.ask);
    if (most !== mine.length) return fit(max);
    const whole = c.wants.every((w) => mine.filter((x) => x.fruit === w.fruit).length >= w.qty);
    const stars = whole ? diceGain(v, c.vp, !!c.order) : 0;
    if (!lv.model) {
      const rich = stars > 0 && diceRich(v, p);
      const share = (DICE_AI.contestedAsk - DICE_AI.contestedVp * stars) * (last ? DICE_AI.contestedLast : rich ? DICE_AI.contestedRich : 1) * st.ask;
      const paid = stars || last ? 0 : mine.reduce((a, x) => a + rules.cost[x.fruit].fresh, 0);
      return fit(Math.max(paid, max * share - 1 + Math.floor(diceRand(v, p, 11 + k) * 3)));
    }
    // Hard: the price with the best expected gain against the rivals level with it.
    const prize = diceVpWorth(v, st) * stars - mine.reduce((a, x) => a + diceKeep(v, x, lv, st), 0);
    const total = (who: number) => placedBy(v, who, id).reduce((a, x) => a + dieAt(x.pos), 0);
    const ahead = (r: number): boolean => {
      // A tied price: the higher total on the dice, then the Haggler, then the earlier stall in today's order.
      // PLAN-179 (`hagglerFirst`): the Haggler before the dice.
      const h = Number(v.players[p].trait === 'haggler') - Number(v.players[r].trait === 'haggler');
      if (h && rules.hagglerFirst) return h > 0;
      const t = total(p) - total(r);
      if (t) return t > 0;
      return h ? h > 0 : (r7On(v.config) ? v.order.indexOf(p) > v.order.indexOf(r) : v.order.indexOf(p) < v.order.indexOf(r));
    };
    const dollar = diceCashWorth(v, p, st);
    const rivals = counts.map((n, r) => ({ n, r })).filter((x) => x.r !== p && x.n === most).map(({ r }) => {
      const top = maxAsk(v, r, id);
      const [lo, hi] = last ? DICE_AI.rivalAskLast : !stars ? DICE_AI.rivalAsk : diceRich(v, r) ? DICE_AI.rivalAskVpRich : DICE_AI.rivalAskVp;
      return { r, from: Math.max(low, Math.round(top * lo)), to: Math.max(low, Math.round(top * hi)) };
    });
    let pick = { price: cap, gain: -Infinity };
    for (let a = low; a <= cap; a++) {
      let win = 1;
      for (const { r, from, to } of rivals) {
        const span = to - from + 1;
        const higher = Math.max(0, Math.min(span, to - Math.max(a, from - 1)));
        const same = a >= from && a <= to && ahead(r) ? 1 : 0;
        win *= (higher + same) / span;
      }
      const gain = win * (a * dollar + Math.max(0, prize));
      if (gain >= pick.gain) pick = { price: a, gain };
    }
    return fit(pick.price * (st.ask < 1 ? st.ask : 1) + (st.ask > 1 ? (cap - pick.price) * (st.ask - 1) : 0));
  });
}

/** One price per fruit: what a rival's offer to a customer may come to, as stall `p` pictures it. */
interface DiceRivalOffer { n: number; ask: number; total: number; chance: number }

/** The share of a card's price rival `r` has asked for a die on earlier days, on customers another stall offered to as
 *  well (every result is public), or null when it has shown fewer than `rivalHabitMin` such prices. */
function diceHabit(v: GameState, r: number): number | null {
  let sum = 0, k = 0;
  for (const day of v.history ?? []) {
    for (const card of day.rush ?? []) {
      const o = card.offers.find((x) => x.player === r);
      if (!o?.unit || card.offers.length < 2) continue;
      for (const f of FRUITS) {
        const unit = o.unit[f];
        const top = day.lines.find((l) => l.customerId === card.customerId && l.fruit === f)?.max ?? 0;
        if (unit === undefined || top <= 0) continue;
        sum += Math.min(1, unit / top);
        k++;
      }
    }
  }
  return k >= DICE_AI.rivalHabitMin ? sum / k : null;
}

/**
 * A Dice Market computer's unit prices, one for each fruit kind it placed today (PLAN-145, `fruitPricing`).
 *
 * The one price for a fruit holds on every customer the stall offered that fruit to, so a price is a trade: coming
 * down on apples to win a contested customer costs on every customer where its apples stand alone, and a price above
 * what a customer pays takes those dice out of that offer ('out'), which can lose the customer or the stars.
 * - Easy asks, for each fruit, the lowest price among the customers it offered it to (every die stays in), and 60% to
 *   100% of that when a rival offered to any of them.
 * - Normal and Hard try every combination of prices and take the best expected gain over their customers. For a
 *   customer: what `offerAt` makes of the prices (eligible dice, total, Premium Display, whole card or not), the chance
 *   that offer wins, and what winning brings: the total and the upgrades' extras at what a dollar is worth to it now,
 *   and the stars when the card is filled, less what the dice sold are worth kept.
 * - The chance to win comes from the rule (most dice, lowest total, highest numbers, Haggler, buying order) against
 *   each rival's dice on the customer, which are public, under a picture of that rival's secret prices: Normal takes
 *   them as anywhere from the lowest price to the rival's top; Hard as from the lowest price to a share of the rival's
 *   top (lower with stars at stake, lower still for a rich rival, and on the last day: the high ends of the spreads
 *   in DICE_AI), moved toward the share that rival has asked on earlier days against another stall. A rival's own
 *   price can take its dice out of its offer too.
 * A style then leans on the result as it does on the one-price-per-customer rule. Only public things go in.
 */
function dicePrices(v: GameState, p: number): FruitPrices {
  const lv = DICE_LEVEL[level(v, p)];
  const st = diceStyle(v, p);
  const rules = diceRules(v.config);
  const pl = v.players[p];
  const low = minAsk(v);
  const last = v.day >= v.config.days;
  const fruits = priceFruits(v, p);
  const top = (f: FruitId) => Math.max(low, fruitPriceMax(v, p, f));
  /** The prices a style lets it set for a fruit: [from, to]. */
  const range = (f: FruitId): [number, number] => {
    const from = Math.max(low, Math.min(top(f), Math.round(top(f) * st.askFloor)));
    return [from, Math.max(from, Math.min(top(f), Math.round(top(f) * st.askCap)))];
  };
  const out: FruitPrices = {};
  if (st.dollar) { for (const f of fruits) out[f] = low; return out; }
  const mine = offerCustomers(v, p).flatMap((id) => { const c = rowCustomer(v, id); return c ? [c] : []; });
  const others = (c: Customer): number[] => v.players.map((_, r) => r).filter((r) => r !== p && placedBy(v, r, c.id).length > 0);
  if (!lv.quantity) {
    fruits.forEach((f, k) => {
      const on = mine.filter((c) => placedBy(v, p, c.id).some((x) => x.fruit === f));
      const all = Math.max(low, Math.min(...on.map((c) => cardPrice(v, c, f))));
      const [from, to] = range(f);
      const price = on.some((c) => others(c).length > 0) ? all * (0.6 + 0.4 * diceRand(v, p, 11 + k)) * st.ask : all;
      out[f] = Math.max(from, Math.min(to, Math.round(price)));
    });
    return out;
  }
  // Each rival's offer on each of this stall's customers, under the picture of its prices.
  const dollar = diceCashWorth(v, p, st);
  const vpW = diceVpWorth(v, st);
  const habits = new Map<number, number | null>();
  const habit = (r: number): number | null => { if (!habits.has(r)) habits.set(r, diceHabit(v, r)); return habits.get(r) ?? null; };
  const picture = (r: number, c: Customer): DiceRivalOffer[] => {
    const dice = placedBy(v, r, c.id);
    const kinds = FRUITS.filter((f) => dice.some((x) => x.fruit === f));
    const whole = c.wants.every((w) => dice.filter((x) => x.fruit === w.fruit).length >= w.qty);
    const stars = whole ? diceGain(v, c.vp, !!c.order) : 0;
    // Normal: anywhere from the lowest price to the rival's top. Hard: up to the high end of the spread it keeps for
    // such a rival (a unit price can always go to the lowest, so the spread's low end is not used), and that spread
    // moved toward what the rival has shown on earlier days.
    let lo = 0;
    let hi = 1;
    if (lv.model) {
      hi = (last ? DICE_AI.rivalAskLast : !stars ? DICE_AI.rivalAsk : diceRich(v, r) ? DICE_AI.rivalAskVpRich : DICE_AI.rivalAskVp)[1];
      const h = habit(r);
      if (h !== null) { const move = (h - (lo + hi) / 2) * DICE_AI.rivalHabit; lo = Math.max(0, Math.min(1, lo + move)); hi = Math.max(lo, Math.min(1, hi + move)); }
    }
    const spans = kinds.map((f) => {
      const most = Math.max(low, fruitPriceMax(v, r, f));
      const from = Math.max(low, Math.min(most, Math.round(most * lo)));
      return { f, from, to: Math.max(from, Math.min(most, Math.round(most * hi))), pays: cardPrice(v, c, f) };
    });
    const found = new Map<string, DiceRivalOffer>();
    const each = spans.reduce((a, x) => a * (x.to - x.from + 1), 1);
    const walk = (i: number, set: FruitPrices) => {
      if (i < spans.length) { for (let a = spans[i].from; a <= spans[i].to; a++) walk(i + 1, { ...set, [spans[i].f]: a }); return; }
      let n = 0, ask = 0, total = 0;
      for (const x of dice) {
        const unit = set[x.fruit] ?? low;
        const pays = cardPrice(v, c, x.fruit);
        if (rules.ceiling === 'out' && unit > pays) continue;
        n++; ask += Math.min(unit, pays); total += dieAt(x.pos);
      }
      const key = `${n}/${ask}/${total}`;
      const got = found.get(key);
      if (got) got.chance += 1 / each; else found.set(key, { n, ask, total, chance: 1 / each });
    };
    walk(0, {});
    return [...found.values()];
  };
  const ahead = (r: number): boolean => {
    // Level on dice, price and numbers: the Haggler, then the earlier stall in today's order.
    const h = Number(pl.trait === 'haggler') - Number(v.players[r].trait === 'haggler');
    return h ? h > 0 : (r7On(v.config) ? v.order.indexOf(p) > v.order.indexOf(r) : v.order.indexOf(p) < v.order.indexOf(r));
  };
  const tables = mine.map((c) => ({
    c,
    kinds: FRUITS.filter((f) => placedBy(v, p, c.id).some((x) => x.fruit === f)),
    rivals: rules.selling === 'pooled' ? [] : others(c).map((r) => ({ r, offers: picture(r, c) })),
    seen: new Map<string, number>(),
  }));
  // PLAN-150, the pooled rule: each rival's price for a fruit, pictured as a spread (as above) the computer reads
  // die by die: a rival die level on freshness is ahead of this stall's when its price is lower (or level, and the
  // rival wins the tie), and out of the running when priced above what the card pays.
  const pooled = rules.selling === 'pooled';
  const spread = (r: number, c: Customer, f: FruitId): { from: number; to: number } => {
    const most = Math.max(low, fruitPriceMax(v, r, f));
    let lo = 0, hi = 1;
    if (lv.model) {
      const whole = c.wants.every((w) => placedBy(v, r, c.id).filter((x) => x.fruit === w.fruit).length >= w.qty);
      hi = (last ? DICE_AI.rivalAskLast : !whole ? DICE_AI.rivalAsk : diceRich(v, r) ? DICE_AI.rivalAskVpRich : DICE_AI.rivalAskVp)[1];
      const h = habit(r);
      if (h !== null) { const move = (h - (lo + hi) / 2) * DICE_AI.rivalHabit; lo = Math.max(0, Math.min(1, lo + move)); hi = Math.max(lo, Math.min(1, hi + move)); }
    }
    const from = Math.max(low, Math.min(most, Math.round(most * lo)));
    return { from, to: Math.max(from, Math.min(most, Math.round(most * hi))) };
  };
  /** The chance a price drawn from `sp` is below `u` (`tie`: what a level price counts), and that it is eligible. */
  const below = (sp: { from: number; to: number }, u: number, tie: number, pays: number): number => {
    let k = 0;
    const n = sp.to - sp.from + 1;
    for (let a = sp.from; a <= sp.to; a++) if (!(rules.ceiling === 'out' && a > pays)) k += a < u ? 1 : a === u ? tie : 0;
    return k / n;
  };
  const eligible = (sp: { from: number; to: number }, pays: number): number => (rules.ceiling === 'out' ? Math.max(0, Math.min(sp.to, pays) - sp.from + 1) / (sp.to - sp.from + 1) : 1);
  const pooledWorth = (c: Customer, o: ReturnType<typeof offerAt>, set: FruitPrices): number => {
    let pays = 0, sold = 0, filled = true;
    let rivalMost = 0;
    for (const r of others(c)) rivalMost = Math.max(rivalMost, placedBy(v, r, c.id).length);
    for (const w of c.wants) {
      const own = o.dice.filter((d) => d.fruit === w.fruit).sort((a, b) => pooledFreshness(v, b.fruit, b.pos) - pooledFreshness(v, a.fruit, a.pos));
      const card = cardPrice(v, c, w.fruit);
      const u = Math.min(set[w.fruit] ?? card, rules.ceiling === 'cap' ? card : Infinity);
      const theirs = others(c).flatMap((r) => placedBy(v, r, c.id).filter((x) => x.fruit === w.fruit).map((x) => ({ r, g: pooledFreshness(v, x.fruit, x.pos), sp: spread(r, c, w.fruit) })));
      if (own.length + theirs.length < w.qty) filled = false;
      own.forEach((d, k) => {
        const g = pooledFreshness(v, d.fruit, d.pos);
        // PLAN-152, the cheapest first: a rival die is ahead when cheaper, or level on price and fresher (or level on
        // both and ahead in the tie-breaks); otherwise ahead when fresher, or level and cheaper
        const ahead = k + theirs.reduce((a, x) => a + (rules.pooledOrder === 'price'
          ? below(x.sp, u, x.g > g ? 1 : x.g === g ? (ahead2(x.r) ? 1 : 0) : 0, card)
          : x.g > g ? eligible(x.sp, card) : x.g === g ? below(x.sp, u, ahead2(x.r) ? 1 : 0, card) : 0), 0);
        const chance = Math.max(0, Math.min(1, w.qty - ahead));
        const juice = pl.upgrades.includes('juicebar') && (stageAt(d.fruit, d.pos) !== 'fresh' || (rules.colours && c.pref === 'bargain')) ? rules.juiceTip : 0;
        pays += chance * ((u + juice) * dollar - diceKeep(v, d, lv, st));
        sold += chance;
      });
    }
    const keep = sold > rivalMost + 0.25 ? 1 : sold >= rivalMost - 0.25 ? 0.5 : 0;
    const tip = pl.trait === 'favourite' ? rules.tipJar * dollar : 0;
    // PLAN-182: the Specialty Stand and Taste Test pay on the dice that sell.
    const bonus = o.bonus && sold > 0 ? o.bonus * dollar * Math.min(1, sold / o.dice.length) : 0;
    return pays + (filled && sold > 0 ? keep * (vpW * diceGain(v, c.vp) + tip) : 0) + (o.premium && sold > 0 ? o.premium * dollar * Math.min(1, sold) : 0) + bonus;
  };
  /** A rival level with this stall on freshness and price takes the die when it is ahead in the tie-breaks. */
  const ahead2 = (r: number): boolean => !ahead(r);
  /** What these prices are worth on one customer. */
  const worth = (t: (typeof tables)[number], set: FruitPrices): number => {
    const key = t.kinds.map((f) => set[f]).join('/');
    const known = t.seen.get(key);
    if (known !== undefined) return known;
    const o = offerAt(v, p, t.c.id, set);
    let value = 0;
    if (pooled) {
      value = o.dice.length ? pooledWorth(t.c, o, set) : 0;
    } else if (o.dice.length) {
      const total = o.dice.reduce((a, d) => a + dieAt(d.pos), 0);
      let win = 1;
      for (const { r, offers } of t.rivals) {
        let beat = 0;
        for (const x of offers) {
          const d = o.dice.length - x.n || x.ask - o.ask || total - x.total;
          if (x.n === 0 || d > 0 || (d === 0 && ahead(r))) beat += x.chance;
        }
        win *= beat;
      }
      const juice = pl.upgrades.includes('juicebar') ? rules.juiceTip * o.dice.filter((d) => stageAt(d.fruit, d.pos) !== 'fresh' || (rules.colours && t.c.pref === 'bargain')).length : 0;
      const tip = o.complete && pl.trait === 'favourite' ? rules.tipJar : 0;
      const stars = o.complete ? vpW * diceGain(v, t.c.vp) : 0;
      const kept = o.dice.reduce((a, d) => a + diceKeep(v, d, lv, st), 0);
      value = win * ((o.ask + o.premium + (o.bonus ?? 0) + juice + tip) * dollar + Math.max(0, stars - kept));
    }
    t.seen.set(key, value);
    return value;
  };
  let pick: { set: FruitPrices; gain: number } = { set: {}, gain: -Infinity };
  const search = (i: number, set: FruitPrices) => {
    if (i < fruits.length) {
      const [from, to] = range(fruits[i]);
      for (let a = from; a <= to; a++) search(i + 1, { ...set, [fruits[i]]: a });
      return;
    }
    const gain = tables.reduce((a, t) => a + worth(t, set), 0);
    // Of equal gains the dearer prices (the later combination).
    if (gain >= pick.gain) pick = { set, gain };
  };
  search(0, {});
  for (const f of fruits) {
    const [from, to] = range(f);
    const best = pick.set[f] ?? to;
    const leaned = best * (st.ask < 1 ? st.ask : 1) + (st.ask > 1 ? (to - best) * (st.ask - 1) : 0);
    out[f] = Math.max(from, Math.min(to, Math.round(leaned)));
  }
  return out;
}

/** The upgrades a Dice Market offers (the Order Book is not in the mode). */
export type DiceUpgradeId = Exclude<UpgradeId, 'orderbook'>;

/**
 * PLAN-149: the stars an upgrade adds to a stall's final score when it is built on the evening of Day 3 of a 7-day
 * Dice Market in which every $10 left is a star at the end, before its cost: cards' stars and leftover cash together.
 * Measured with computer-only games, 400 seeds a table size at Normal: the same game played twice from the same
 * evening, once with the build forced on one stall and once without, no rival building, counted over the stalls that
 * kept $6 or more after paying (each number is good to about 0.15 of a star either way). `premium`: the Premium
 * Display that pays for the first Fresh die of a customer; `premiumAll`: for every Fresh die (the other choice).
 * An upgrade costs 0.4 to 0.7 of a star, so by these numbers only the Ripening Room earns its cost back from Day 3,
 * and nothing does from Day 6 (measured too: every build on Day 6 lost 0.3 to 0.6 of a star). One table for every
 * level: Hard was measured at 4 stalls only (Ripening Room 0.40, the others 0.21 to 0.28).
 * The standard game's dollar-a-day table (`UPGRADE_RATE`) is not used in the mode.
 */
export const DICE_UPGRADE_STARS_AT: Record<2 | 4 | 6, Record<'juicebar' | 'barrow' | 'premium' | 'premiumAll' | 'ripening', number>> = {
  2: { juicebar: 0.32, barrow: 0.48, premium: 0.24, premiumAll: 0.74, ripening: 0.65 },
  4: { juicebar: 0.16, barrow: 0.27, premium: 0.14, premiumAll: 0.81, ripening: 0.84 },
  6: { juicebar: 0.19, barrow: 0.08, premium: 0.12, premiumAll: 0.52, ripening: 0.65 },
};

/**
 * PLAN-182: the same for a Dice Market with the upgrades in colours (`colours`), measured afresh for the six upgrades
 * of that rule: what one upgrade built on the evening of Day 1 of a 7-day game added to a computer stall's cash by the
 * end, before its cost, divided by $10 (the rule's dollars a star), with no rival building, 400 seeds a table size
 * at Normal (docs/workflow/reports/REP-213.md). A build later in the game is worth the share of the selling days
 * left (`DICE_AI.colourDays`).
 */
export const DICE_COLOUR_STARS_AT: Record<2 | 4 | 6, Record<DiceUpgradeId, number>> = {
  2: { coldroom: 0.37, premium: 0.75, barrow: 0.53, juicebar: 0.62, ripening: 0.69, specialty: 0.63 },
  4: { coldroom: 0.56, premium: 0.82, barrow: 0.69, juicebar: 0.68, ripening: 0.52, specialty: 0.65 },
  6: { coldroom: 0.68, premium: 1.02, barrow: 1.05, juicebar: 0.88, ripening: 0.65, specialty: 0.73 },
};

/** PLAN-182: what a second upgrade is worth beside the first, as a share of the table: of the same colour (the pair
 *  turns its payoff line on and lights its favour cards' bonus lines, measured: a Fresh pair is worth its two parts,
 *  a Bulk pair about three quarters, a Specialist pair half), or of another colour (the stall's dice and cash are
 *  already spread over one plan). */
export const DICE_PAIR: Record<Colour, number> & { other: number } = { fresh: 1, bulk: 0.72, special: 0.5, other: 0.7 };

/** The table above for a table of `stalls` (3 and 5 stalls: midway between their neighbours), with the Premium
 *  Display this game plays (`first`: it pays for the first Fresh die of a customer only); `colours`: the six
 *  upgrades of PLAN-182 (`DICE_COLOUR_STARS_AT`). Without colours the Cold Room and the Specialty Stand are not sold. */
export function diceUpgradeStars(stalls: number, first = true, colours = false): Record<DiceUpgradeId, number> {
  const pick = <T,>(t: Record<2 | 4 | 6, T>, n: number): T => t[n <= 2 ? 2 : n >= 6 ? 6 : 4];
  const lo = stalls % 2 ? stalls - 1 : stalls, hi = stalls % 2 ? stalls + 1 : stalls;
  if (colours) {
    const a = pick(DICE_COLOUR_STARS_AT, lo), b = pick(DICE_COLOUR_STARS_AT, hi);
    const out = { ...a };
    (Object.keys(out) as DiceUpgradeId[]).forEach((k) => { out[k] = (a[k] + b[k]) / 2; });
    return out;
  }
  const a = pick(DICE_UPGRADE_STARS_AT, lo), b = pick(DICE_UPGRADE_STARS_AT, hi);
  const mid = (k: keyof typeof a): number => (a[k] + b[k]) / 2;
  return { juicebar: mid('juicebar'), barrow: mid('barrow'), premium: mid(first ? 'premium' : 'premiumAll'), ripening: mid('ripening'), coldroom: 0, specialty: 0 };
}

/**
 * PLAN-149: what building this upgrade tonight is worth to stall `p`, in stars at the end of the game: the stars it
 * adds over the days of selling left (`diceUpgradeStars`, in proportion to those days; less the more of its rivals
 * have built the same one, which is public), less its cost at the rule's own rate (`cashPerStar` dollars a star). A
 * Ripening Room built with fewer than two days left ripens nothing in time. Only for a game where leftover cash turns
 * into stars. `v`: the stall's own view. Exported for tests.
 */
export function diceUpgradeWorth(v: GameState, p: number, u: UpgradeId): number {
  // PLAN-169: without stars the table's stars are priced at the old rate of dollars a star.
  const per = starsOn(v.config) ? cashPerStar(v) : diceRules(v.config).cashPerStar;
  const cost = per > 0 ? upgradeCost(v.config, u) / per : 0;
  const left = v.config.days - v.day;
  if (u === 'orderbook' || left <= 0) return -cost;
  if (u === 'ripening' && (!v.config.unripe || left < 2)) return -cost;
  const same = v.players.filter((o, i) => i !== p && o.upgrades.includes(u)).length;
  const colours = coloursOn(v.config);
  const stars = diceUpgradeStars(v.players.length, diceRules(v.config).premiumFirst, colours)[u];
  const crowd = 1 + (DICE_AI.upgradeCrowd * same) / Math.max(1, v.players.length - 1);
  if (!colours) return (stars * Math.min(1, left / DICE_AI.upgradeDays)) / crowd - cost;
  // PLAN-182: in proportion to the selling days left after a Day 1 build, and as the second of a pair or beside
  // another colour (`DICE_PAIR`).
  const own = v.players[p].upgrades;
  const colour = UPGRADE_COLOUR[u];
  const second = !!colour && own.some((x) => UPGRADE_COLOUR[x] === colour);
  const pair = !colour || !own.length ? 1 : second ? DICE_PAIR[colour] : DICE_PAIR.other;
  // The second of a pair is bought for its payoff and bonus lines, which no rival's build shares (`pairCrowd`).
  const crowded = second && !DICE_AI.pairCrowd ? 1 : crowd;
  return (stars * pair * Math.min(1, left / Math.max(1, v.config.days - 1))) / crowded - cost;
}

/**
 * PLAN-149: the upgrade a computer stall builds this evening in a Dice Market (null: none). Where leftover cash turns
 * into stars it builds the one worth the most stars to it (`diceUpgradeWorth`), if that is more than nothing and it
 * keeps `upgradeKeep` dollars for tomorrow's buying. Easy passes most evenings by and misjudges the rest a little, as
 * it did. Where cash only breaks ties (the rules before PLAN-149) it chooses as before (`pickUpgrade`). It works
 * from its own view: the day, its cash, and the upgrades on show.
 */
export function diceUpgrade(s: GameState, p: number): UpgradeId | null {
  const v = publicView(s, p, true);
  if (!diceCashCounts(v, diceStyle(v, p))) return pickUpgrade(v, p);
  const pl = v.players[p];
  const lv = level(v, p);
  if (lv === 'easy' && diceRand(v, p, 99) < 0.6) return null;
  let best: { u: UpgradeId; worth: number } | null = null;
  (Object.keys(UPGRADES) as UpgradeId[]).forEach((u, k) => {
    if (canUpgrade(v, p, u)) return;
    if (pl.cash - upgradeCost(v.config, u) < DICE_AI.upgradeKeep) return;
    const worth = diceUpgradeWorth(v, p, u) + (lv === 'easy' ? (diceRand(v, p, 7 + k * 3) - 0.5) * 0.6 : 0);
    if (worth > 0 && (!best || worth > best.worth)) best = { u, worth };
  });
  return (best as { u: UpgradeId; worth: number } | null)?.u ?? null;
}

/** The dice stall `p` would buy with the rest of this buying turn, as it sees things in `v` (its own view), as one
 *  word: its plan, to tell two plans apart. Nothing is bought: each die is taken on a copy of the view. */
function dicePlanKey(v: GameState, p: number): string {
  const dice: string[] = [];
  let cur = v;
  for (let k = 0; k < 12; k++) {
    const die = diceBuy(cur, p);
    if (!die || canBuy(cur, p, die.f, die.pos)) break;
    dice.push(`${die.f}${die.pos}`);
    cur = buy(cur, p, die.f, die.pos);
  }
  return dice.sort().join(' ');
}

/**
 * PLAN-149: the face-down walk-in a computer stall turns over with Scout in its buying turn, or null to keep the card.
 * It works from its own view only: a back shows the fruit kinds, and the cards it may be are the printed cards with
 * those kinds that are not publicly somewhere else (`dicePool`), each as likely as the next. For each such card it
 * works out what it would buy today if the walk-in were that card, and compares that with what it would buy without
 * looking. It plays Scout on the back where looking most often changes its buying, when that is at least
 * `DICE_AI.scoutChange` of the cards the back may be. Easy does not weigh it: with dice still to buy it looks at the
 * first back. A full hand (no room for the card a whole order would bring) plays it at once at any level.
 */
function diceScout(s: GameState, p: number): number | null {
  const v = publicView(s, p, true);
  const pl = v.players[p];
  const backs = v.queue.filter((c) => c.walkIn && !c.seenBy?.includes(p));
  if (!backs.length) return null;
  if (pl.favours.length >= handLimit(pl, v.config)) return backs[0].id;
  // Once it can buy no more today there is nothing left for the look to change: the walk-ins turn over when buying ends.
  if (buyLimit(pl, v.config) - pl.boughtToday <= 0 || shelfSize(pl, v.config) - count(pl.stock) <= 0) return null;
  if (level(v, p) === 'easy') return backs[0].id;
  const rules = diceRules(v.config);
  const pool = dicePool(v);
  const blind = dicePlanKey(v, p);
  let best: { id: number; share: number } | null = null;
  for (const c of backs) {
    const key = backKey(c.wants);
    const fronts = pool.filter((card) => backKey(card.wants) === key);
    if (fronts.length < 2) continue;
    let changed = 0;
    for (const card of fronts) {
      // The view with this walk-in face up as that card, as Scout would show it.
      const wants = card.wants.map((w) => ({ ...w }));
      const shown: Customer = { id: c.id, name: card.name, wants, original: wants.map((w) => ({ ...w })), pref: card.pref ?? prefOf(card.name), vp: cardVp(rules, card), walkIn: true, seenBy: [...(c.seenBy ?? []), p] };
      const seen: GameState = { ...v, queue: v.queue.map((q) => (q.id === c.id ? shown : q)) };
      if (dicePlanKey(seen, p) !== blind) changed++;
    }
    const share = changed / fronts.length;
    if (share >= DICE_AI.scoutChange && (!best || share > best.share)) best = { id: c.id, share };
  }
  return best ? best.id : null;
}

/** A favour card a Dice Market computer plays in its buying turn (null: none): Free Fruit for the die it would buy
 *  next (else the dearest die it could use later), a Fridge when it holds old dice, Scout when a look at one of
 *  today's face-down walk-ins is likely to change what it buys (`diceScout`). PLAN-182: Taste Test when it holds
 *  two Fresh dice or more (one on the last day), and Ripe and Ready on its Green mangoes (or a free one with the
 *  bonus line), both once it has bought what it means to. Planned on its public view. */
function diceFavour(s: GameState, p: number): GameState | null {
  const pl = s.players[p];
  const last = s.day === s.config.days;
  for (let i = 0; i < pl.favours.length; i++) {
    const id = pl.favours[i];
    if (canPlayFavour(s, p, i)) continue;
    // Both after the buying is done: today's Fresh dice count, and the Green mangoes bought today ripen with the rest.
    if ((id === 'taste' || id === 'ripe') && dicePurchase(s, p)) continue;
    if (id === 'taste') {
      let fresh = 0;
      for (const f of FRUITS) for (let pos = 0; pos < FRUIT[f].ripe.length; pos++) if (stageAt(f, pos) === 'fresh') fresh += pl.stock[f][pos];
      if (fresh >= 2 || (last && fresh >= 1)) return playFavour(s, p, i);
    }
    if (id === 'ripe' && (greenOnRack(pl) > 0 || (favourBonus(s.config, pl, 'ripe') && greenAtMarket(s)))) return playFavour(s, p, i);
    if (id === 'handcart' && dicePurchase(s, p)) return playFavour(s, p, i);
    if (id === 'freshen' || id === 'juice') {
      const targets = favourTargets(pl, id);
      targets.sort((a, b) => a.pos - b.pos);
      const target = id === 'freshen' ? targets.find(t => t.fruit === 'mango' && t.pos >= 3) ?? targets[0] : targets[0];
      if (target && (id === 'freshen' || last || target.pos === 0)) return playFavour(s, p, i, target);
    }
    if (id === 'scout' || id === 'peek') {
      const customer = diceScout(s, p);
      if (customer !== null) return playFavour(s, p, i, { customer });
    }
    if (id === 'freeFruit' && count(pl.stock) < shelfSize(pl, s.config)) {
      const die = diceWish(s, p);
      if (die) return playFavour(s, p, i, { fruit: die.f, pos: die.pos });
    }
    if (id === 'fridge') {
      let stale = 0;
      for (const f of FRUITS) for (let pos = 0; pos < FRUIT[f].ripe.length; pos++) if (stageAt(f, pos) !== 'fresh') stale += pl.stock[f][pos];
      if (stale >= 3 || (s.day === s.config.days && stale >= 1)) return playFavour(s, p, i);
    }
  }
  return null;
}

/** The die the computer would buy next for stall `p` if cash were no object (null: none, or its buys or rack are
 *  used up). A simulation uses it to tell a buying turn that ended for lack of cash from one that ended by choice. */
export function diceWish(s: GameState, p: number): { f: FruitId; pos: number } | null {
  if (!diceOn(s.config) || s.phase !== 'buy' || !s.players[p]) return null;
  const v = publicView(s, p, true);
  const pl = v.players[p];
  if (buyLimit(pl, v.config) - pl.boughtToday <= 0 || shelfSize(pl, v.config) - count(pl.stock) <= 0) return null;
  // A planning copy with a full purse; never handed to an action.
  v.players[p] = { ...pl, cash: 999 };
  const die = diceBuy(v, p);
  return die && v.market[die.f][die.pos] > 0 ? die : null;
}

/** The die the computer buys next for stall `p` in its buying turn (null: it ends its turn). */
export function dicePurchase(s: GameState, p: number): { f: FruitId; pos: number } | null {
  if (!diceOn(s.config) || s.phase !== 'buy' || activePlayer(s) !== p) return null;
  const die = diceBuy(publicView(s, p, true), p);
  return die && !canBuy(s, p, die.f, die.pos) ? die : null;
}

/**
 * What the Dice Market computer would do for stall `p` in the Offer step ('stall': place a die or pass) or the Price
 * step ('bid': its prices: one per fruit kind with `fruitPricing`, else one per customer), as an action; null in any other step or when it is not `p`'s to decide. The
 * computers play through it, and a screen may use it to suggest a move or to play a step for a person.
 */
export function diceAction(s: GameState, p: number): Action | null {
  if (!diceOn(s.config) || !s.players[p]) return null;
  if (s.phase === 'stall' && activePlayer(s) === p) {
    const d = dicePlace(publicView(s, p, true), p);
    return d && !canPlaceDie(s, p, d.customer, d.fruit, d.pos) ? { kind: 'place', ...d } : { kind: 'passOffer' };
  }
  if (s.phase === 'bid' && s.asks?.[p] === null) {
    const v = publicView(s, p, true);
    // PLAN-145: one unit price per fruit kind (`fruitPricing`); otherwise one asking price per customer.
    if (fruitPricingOn(v.config)) return { kind: 'prices', prices: dicePrices(v, p) };
    return { kind: 'asks', asks: diceAsks(v, p) };
  }
  return null;
}

/** Performs one action for the AI whose turn it is. Returns null when it is not an AI's turn. */
export function aiStep(s: GameState): GameState | null {
  if (s.phase === 'morning' || s.phase === 'reveal' || s.phase === 'over') return null;
  const p = activePlayer(s);
  if (p < 0 || s.players[p].kind !== 'ai') return null;
  return aiActFor(s, p);
}

/**
 * One computer action for player `p` whatever kind of player they are. The online server uses it
 * to play for someone who has left the match. Only acts when it really is `p`'s turn (rules 19: in the evening, while
 * `p` has not said Lights out, whoever else is still deciding).
 */
export function aiActFor(s: GameState, p: number): GameState | null {
  if (s.phase === 'morning' || s.phase === 'reveal' || s.phase === 'over') return null;
  // In a Dice Market's Price step every stall still deciding may send its prices (activePlayer names only the first).
  const asking = diceOn(s.config) && s.phase === 'bid' && s.asks?.[p] === null;
  if (s.phase === 'evening' ? !eveningOpen(s, p) : activePlayer(s) !== p && !asking) return null;
  const pl = s.players[p];
  if (s.phase === 'order') {
    // PLAN-118: a League stage's eager bidder bids its set price whenever it can pay the stake.
    const low = pl.kind === 'ai' && s.day >= openDay(s.config) ? stageSetup(s.config)?.bidLow?.find((x) => x.seat === p) : undefined;
    if (low && s.standing && pl.cash >= orderStake(s, p)) return bidOrder(s, p, Math.min(s.standing.ceiling, low.price));
    // PLAN-149: a Dice Market stall bids by the mode's own costs and stars, from its own view.
    if (diceOn(s.config)) return bidOrder(s, p, diceOrderBid(publicView(s, p, true), p));
    return bidOrder(s, p, planOrderBid(s, p));
  }
  if (s.phase === 'buy') {
    const habit = overbuy(s, p);
    if (habit) return habit;
    if (diceOn(s.config)) {
      const card = diceFavour(s, p);
      if (card) return card;
      const die = dicePurchase(s, p);
      return die ? buy(s, p, die.f, die.pos) : endBuyTurn(s, p);
    }
    const fav = buyPhaseFavour(s, p);
    if (fav) return fav;
    if (pl.boughtToday < buyLimit(pl)) {
      const pick = pickPurchase(s, p);
      if (pick) return buy(s, p, pick.f, pick.pos);
    }
    return endBuyTurn(s, p);
  }
  // Dice Market 2.0: the Offer step (one die or a pass) and the Price step (the secret asking prices).
  if (diceOn(s.config) && (s.phase === 'stall' || s.phase === 'bid')) {
    const a = diceAction(s, p);
    return a ? applyAction(s, p, a) : null;
  }
  if (s.phase === 'stall') return openStall(s, p, planStall(s, p));
  if (s.phase === 'bid') {
    return submitPrices(s, p, planPrices(s, p, recall(s, p)).posts);
  }
  // Rules 18: a computer stall answers the tie step at once. A seat it is only minding for a person keeps the card.
  if (s.phase === 'tie') return decideTie(s, p, pl.kind === 'ai' && wantsFavouredTrade(s, p));
  if (s.phase === 'evening') {
    // Rules 19: a Priority card played after one from a stall earlier in today's line-up would only come back, so a
    // computer keeps it then. (Computers decide first, in line-up order, so this is the rules 18 choice.)
    // PLAN-179: a seat a computer is minding for a Charmer keeps the suggested card of the cards it drew.
    if (pl.favourOffer?.length) return keepFavour(s, p, charmerKeep(favourChoices(pl, s.config)[0]));
    const pi = pl.favours.indexOf('priority');
    const ahead = s.priorityNext !== null && s.order.indexOf(s.priorityNext) < s.order.indexOf(p);
    if (pi >= 0 && !canPlayFavour(s, p, pi) && !ahead) return playFavour(s, p, pi);
    const gi = pl.favours.indexOf('gossip');
    if (gi >= 0 && !canPlayFavour(s, p, gi) && level(s, p) !== 'easy') return playFavour(s, p, gi);
    const u = diceOn(s.config) ? diceUpgrade(s, p) : pickUpgrade(s, p);
    if (u) return buyUpgrade(s, p, u);
    return endEvening(s, p);
  }
  return null;
}

/**
 * Rules 19: the computers' evening, all at once. Every stall `who` names that has not said Lights out decides now, one
 * after another in today's line-up (the order aiStep takes them in), and the evening is returned as it stands just
 * before night falls; null when there was nothing for them to do. The step that brings the night (the last computer's
 * Lights out, when every person is done) is left to the caller, so the computers' choices can be shown before it.
 * Offline `who` is the computer stalls; online also the seats a computer is minding for a person who left.
 */
export function computersEvening(s: GameState, who: (p: number) => boolean): GameState | null {
  if (s.phase !== 'evening') return null;
  let cur = s;
  let moved = false;
  for (const p of s.order) {
    for (let guard = 0; guard < 20 && who(p) && eveningOpen(cur, p); guard++) {
      const next = aiActFor(cur, p);
      if (!next || next.phase !== 'evening' || next.day !== cur.day) return moved ? cur : null;
      cur = next;
      moved = true;
    }
  }
  return moved ? cur : null;
}

/** Plays a whole game with only AIs (used by tests and balance simulations). */
export function autoplay(s: GameState, maxSteps = 5000): GameState {
  for (let i = 0; i < maxSteps && s.phase !== 'over'; i++) {
    if (s.phase === 'morning') s = beginBuying(s);
    else if (s.phase === 'reveal') s = finishReveal(s);
    else {
      const n = aiStep(s);
      if (!n) throw new Error(`Stuck in ${s.phase}`);
      s = n;
    }
  }
  return s;
}

export { FAVOURS };
