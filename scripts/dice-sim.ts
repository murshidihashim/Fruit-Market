// Dice Market 2.0 balance simulator: seeded, computer-only games, measured for economy, competition and table use.
//
// Run:  npx vite-node scripts/dice-sim.ts [key=value ...]
//   stalls=2,3,4,5,6     table sizes to run, one configuration each (default 4)
//   games=150            games per configuration (seeds seed, seed+1, ...)
//   seed=1               first seed
//   perks=off            perks and favour cards on or off (default off)
//   upgrades=off         upgrades on or off (default off)
//   marketdays=off       Market Days and standing orders on or off (default off)
//   all=on               the three switches above on, as the game's set-up starts (each can still be set by itself)
//   level=normal         every seat's level, or a list per seat: level=hard,normal,easy
//   profiles=aggressive,premium,-,-   a trading style per seat ("-": the plain computer); see DICE_PROFILES in ai.ts
//   rotate=on            move levels and profiles one seat round the table each game (default on)
//   rules='{"startCash":12,"priceShift":{"mango":-1},"supplyMult":1.2,"supplyShift":{"apple":1},"vp":{"max":4}}'
//                        Dice Market numbers to use instead of DICE_RULES (GameConfig.diceRules; see DiceSettings)
//                        PLAN-145, the four set-ups of the two switches (D is the game's own rule, so needs no rules):
//                          A  rules='{"hiddenRacks":false,"fruitPricing":false}'   open racks, one price per customer
//                          B  rules='{"hiddenRacks":true,"fruitPricing":false}'    hidden racks only
//                          C  rules='{"hiddenRacks":false,"fruitPricing":true}'    one price per fruit only
//                          D  rules='{"hiddenRacks":true,"fruitPricing":true}'     both; add "ceiling":"cap" to compare
//                        PLAN-147 and PLAN-148, two more switches (both part of the game's own rule):
//                          "walkInsDown":false   today's walk-ins face up from the morning, as in 1.41.0
//                          "marketCarry":true    unsold market dice stay overnight, a day older, as in 1.41.0
//                          L  rules='{"walkInsDown":false,"marketCarry":true}'   the live game 1.41.0
//                          F  rules='{"marketCarry":true}'                       face-down walk-ins only
//                          N  (no rules)                                         face down, and nothing carried over
//                        With "marketCarry":false "carried over" is 0 and "spoiled at market" counts the dice the
//                        lorry took away at night.
//                        PLAN-149, first step (all part of the game's own rule): "cashPerStar":0 (cash only breaks
//                        ties), "seatCash":[] (every stall starts with startCash), "fullEvents":false (the 11 events),
//                        "inspectorFine", "priceControls", "breakdownKeeps". Profile "tiebreak": the computer as it
//                        weighed cash before. Seats here are table seats, not places in the Day 1 buying order.
//                        PLAN-149, favour cards, perks and upgrades (all part of the game's own rule): "scout":false
//                        (no Scout in the favour deck), "hiddenFavours":false, "earPeeks":1, and the Premium Display:
//                        "premiumFirst":true with "premiumCost":5 is the rule; '{"premiumFirst":false,"premiumCost":7}'
//                        the other choice. The table prints, for every perk and every upgrade built, the share of
//                        seats that had it and how often those seats won, and the favour cards played a game.
//                        A seat with a perk or an upgrade is not a fair comparison by itself (a richer stall builds).
//                        PLAN-149, Market Days and standing orders (marketdays=on; part of the game's own rule):
//                        "marketDays":false, "orderCeiling", "orderStake", "orderVp" (each by fruit). The table prints
//                        the orders announced and taken, the winning bids (the share at $1, and how many of each
//                        price), how the orders taken were delivered (in full, in part, not at all), how often an
//                        order's holder won the game next to a fair share, and the win rate by place in the Day 1
//                        buying order (the place the starting cash goes by: `seatCash`).
//                        PLAN-149, the baseline measures: mango orders passed over, the games the cash stars
//                        decided, upgrades by the evening built, each event's day (stars and stalls that bought
//                        nothing) and the computer's actions a seat (a stand-in for the length of a game).
//   ai='{"vpWorth":10}'  computer knobs to use instead of DICE_AI
//   levels='{"hard":{"model":false}}'   what a level does (DICE_LEVEL in ai.ts), to try other mixes
//   table=off            leave the readable table out (the JSON line is always printed)
// Output per configuration: one compact JSON line (prefix "JSON "), then a readable table.
import { DICE_AI, DICE_LEVEL, DICE_PROFILE_IDS, aiStep, diceWish } from '../src/engine/ai';
import { FAVOURS, FRUITS, ORDER_LEAD, type FavourId, type FruitId } from '../src/engine/data';
import {
  activePlayer, beginBuying, buyCost, buyLimit, cardPrice, count, diceRules, finishReveal, fruitPriceMax, fruitPricingOn, maxAsk, newGame, placedBy, ranking, rowCustomer, shelfSize, cashStars, starsOf, vpOf, winners,
  type DiceOverrides, type DiceProfile, type GameConfig, type GameState, type Level,
} from '../src/engine/game';

const DAYS = 7;
const args = new Map(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] as [string, string]));
const arg = (k: string, d: string): string => args.get(k) ?? d;
const on = (k: string, d = false): boolean => (args.has(k) ? ['on', 'true', '1', 'yes'].includes(arg(k, '')) : d);
const LEVELS: Level[] = ['easy', 'normal', 'hard'];

interface Options {
  stalls: number; games: number; seed: number; perks: boolean; upgrades: boolean; marketDays: boolean; rotate: boolean;
  levels: Level[]; profiles: (DiceProfile | null)[]; rules?: DiceOverrides;
}

function seatList<T>(raw: string, n: number, parse: (x: string) => T): T[] {
  const list = raw.split(',').map((x) => parse(x.trim()));
  return Array.from({ length: n }, (_, i) => list[i % list.length]);
}

function options(stalls: number): Options {
  const level = (x: string): Level => { if (!LEVELS.includes(x as Level)) throw new Error(`Unknown level "${x}"`); return x as Level; };
  const profile = (x: string): DiceProfile | null => {
    if (x === '-' || x === '' || x === 'none' || x === 'plain') return null;
    if (!DICE_PROFILE_IDS.includes(x as DiceProfile)) throw new Error(`Unknown profile "${x}" (known: ${DICE_PROFILE_IDS.join(', ')})`);
    return x as DiceProfile;
  };
  return {
    stalls, games: Number(arg('games', '150')), seed: Number(arg('seed', '1')), perks: on('perks', on('all')), upgrades: on('upgrades', on('all')), marketDays: on('marketdays', on('all')), rotate: on('rotate', true),
    levels: seatList(arg('level', 'normal'), stalls, level), profiles: seatList(arg('profiles', '-'), stalls, profile),
    rules: args.has('rules') ? (JSON.parse(arg('rules', '{}')) as DiceOverrides) : undefined,
  };
}

const zeroFruit = (): Record<FruitId, number> => Object.fromEntries(FRUITS.map((f) => [f, 0])) as Record<FruitId, number>;
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const total = (st: Record<FruitId, number[]>, f?: FruitId): number => count(st, f);

/** Everything counted over one configuration's games. */
class Tally {
  games = 0;
  stallDays = 0;
  cashDawn = Array.from({ length: DAYS }, () => 0);
  spend = Array.from({ length: DAYS }, () => 0);
  revenue = Array.from({ length: DAYS }, () => 0);
  topUps = 0; topUpCash = 0;
  buyTurns = 0; turnsOpen = 0; cashNoDie = 0; cashWanted = 0;
  allowance = 0; allowanceUsed = 0; rackUse = 0; rackSize = 0;
  delivered = zeroFruit(); bought = zeroFruit(); marketSpoiled = zeroFruit(); marketLeft = zeroFruit(); carried = 0; marketDays = 0;
  stockOuts = zeroFruit(); fruitDays = zeroFruit(); emptyMarkets = 0;
  maxMarket = 0; maxFruit = zeroFruit(); maxRack = 0;
  customers = 0; complete = 0; partial = 0; unserved = 0; contested = 0; guests = 0; guestComplete = 0;
  mangoWanted = 0; mangoSold = 0; piecesWanted = 0; piecesSold = 0;
  asks = 0; askShare = 0; dollarAsks = 0; contestedAsks = 0; contestedShare = 0;
  sales = 0; diceSold = 0; paid = 0; costSold = 0; lossSales = 0; dollarSales = 0;
  reasons: Record<string, number> = {};
  vp: number[] = []; vpWinner: number[] = []; vpLast: number[] = []; gap: number[] = []; cashEnd = 0;
  leadChanges = 0; lastAt3Wins = 0; lastAt4Wins = 0; sharedWins = 0;
  seatWins: number[]; seatVp: number[];
  /** Wins, seats and stars by perk (`perk:`) and by upgrade built (`built:`), when those parts are on. */
  partWins: Record<string, number> = {}; partSeats: Record<string, number> = {}; partVp: Record<string, number> = {};
  /** PLAN-179: by perk and upgrade, the final cash less the table's average that game (and its square, for the error). */
  partRel: Record<string, number> = {}; partRel2: Record<string, number> = {}; partSpoiled: Record<string, number> = {};
  /** PLAN-149: favour cards played, by card (from the game's own log, where every play is said aloud). */
  favourPlays: Record<string, number> = {};
  profileWins: Record<string, number> = {}; profileSeats: Record<string, number> = {}; profileVp: Record<string, number> = {}; profileCash: Record<string, number> = {};
  firstBuyerWins = 0; firstBuyerGames = 0; firstBuys: number[];
  spoiled = 0; diceLeft = 0; places = 0; prices = 0; passesWithDice = 0;
  cards: Record<string, { seen: number; complete: number; partial: number; vp: number }> = {};
  vpByDay = Array.from({ length: DAYS }, () => 0);
  // PLAN-145. Unit prices set, by fruit (with one price per customer: the asking price a die, of offers of one fruit kind).
  unitN = zeroFruit(); unitSum = zeroFruit(); unitSq = zeroFruit();
  /** Over every day and fruit that two or more stalls priced: the different prices among them, and the stalls. */
  distinctPrices = 0; distinctStalls = 0;
  /** Prices set (unit prices, or asking prices), and how many were the lowest allowed and the highest allowed. */
  priceSet = 0; priceAtMin = 0; priceAtTop = 0;
  soldByFruit = zeroFruit(); paidByFruit = zeroFruit(); costByFruit = zeroFruit(); premium = 0;
  /** Offers; those with a die too dear for the customer; those with no eligible die; those whose placed dice filled
   *  the card; of these, the ones too-dear dice cut to a part order; customers not completed where that happened. */
  offers = 0; offersOut = 0; offersGone = 0; offersWhole = 0; offersCut = 0; cardsCut = 0;
  vpAll: number[] = []; cashStars: number[] = []; specialisation: number[] = [];
  notLeadAt3Wins = 0; notLeadAt5Wins = 0;
  levelWins: Record<string, number> = {}; levelSeats: Record<string, number> = {}; levelVp: Record<string, number> = {};
  // PLAN-149, standing orders: announced (by the day), taken, the winning bids (by price, and by fruit as a share of
  // the ceiling), stalls that bid a price, deliveries, and the games an order's holder went on to win.
  ordersAnnounced = 0; ordersByDay: Record<number, number> = {}; ordersTaken = 0; ordersByFruit: Record<string, { announced: number; taken: number; bid: number; full: number }> = {};
  winningBids: Record<number, number> = {}; bidOfCeiling: number[] = []; bidders = 0; orderFull = 0; orderPart = 0; orderNone = 0;
  holderWins = 0; holders = 0; fullHolderWins = 0; fullHolders = 0; orderStars = 0; orderCash = 0; stakesLost = 0;
  /** PLAN-149, baseline. Market Days on which a mango order could not be announced (one-day wait, or too few mangoes
   *  on the lorry), by day; mango cards passed over where the deck was seen before the draw (the second Market Day);
   *  games whose winners differ when the same final cash is not counted as stars; upgrades by the evening built;
   *  by event (and `day N` for every day): stall-days, stars won that day, the spread among stalls, stall-days with
   *  no die bought, and of those with no die on sale it could pay for; computer actions by step. */
  mangoBarred: Record<number, number> = {}; mangoPassed: Record<number, number> = {}; deckSeen: Record<number, number> = {};
  cashDecided = 0; cashDecidedSole = 0;
  builtOn: Record<string, number> = {};
  events: Record<string, { days: number; stallDays: number; stars: number; spread: number; net: number; noBuy: number; couldNot: number }> = {};
  actions: Record<string, number> = {};
  /** PLAN-149: wins, final stars and final cash by place in the Day 1 buying order (0: the first buyer). */
  placeWins: number[]; placeVp: number[]; placeCash: number[];
  constructor(n: number) { this.placeWins = new Array<number>(n).fill(0); this.placeVp = new Array<number>(n).fill(0); this.placeCash = new Array<number>(n).fill(0); this.seatWins = new Array<number>(n).fill(0); this.seatVp = new Array<number>(n).fill(0); this.firstBuys = new Array<number>(n).fill(0); }
}

function config(o: Options, g: number): GameConfig {
  const n = o.stalls;
  const shift = o.rotate ? g % n : 0;
  return {
    players: Array.from({ length: n }, (_, i) => {
      const profile = o.profiles[(i + shift) % n];
      return { name: `P${i}`, kind: 'ai' as const, level: o.levels[(i + shift) % n], avatar: '', ...(profile ? { diceProfile: profile } : {}) };
    }),
    days: DAYS, unripe: true, upgrades: o.upgrades, events: true, marketDays: o.marketDays, core: !o.perks, street: false, pulse: false,
    seed: o.seed + g, dice: true, ...(o.rules ? { diceRules: o.rules } : {}),
  };
}

function play(o: Options, g: number, t: Tally) {
  const cfg = config(o, g);
  const n = o.stalls;
  let s: GameState = newGame(cfg);
  // What each stall paid for the dice of each fruit it still holds (an average per die: dice of a fruit are pooled).
  const basis = cfg.players.map(() => zeroFruit());
  const held = cfg.players.map(() => zeroFruit());
  const settle = (st: GameState) => st.players.forEach((pl, p) => {
    for (const f of FRUITS) {
      const now = total(pl.stock, f);
      if (held[p][f] > 0 && now !== held[p][f]) basis[p][f] *= now / held[p][f];
      if (held[p][f] === 0 && now === 0) basis[p][f] = 0;
      held[p][f] = now;
    }
  });
  let marketEnd: Record<FruitId, number> | null = null;
  const firstBuys = new Array<number>(n).fill(0);
  let leader = -1;
  /** PLAN-149: Day 1's buying order, and the orders taken in this game (who held each, and was it delivered in full). */
  let day1: number[] = [];
  const heldOrders: { holder: number; full: boolean }[] = [];
  const orderOf = (f: FruitId) => (t.ordersByFruit[f] ??= { announced: 0, taken: 0, bid: 0, full: 0 });
  const taken = (st: GameState) => {
    const o = st.standing;
    if (!o || o.holder === null || o.price === null) return;
    t.ordersTaken++;
    orderOf(o.fruit).taken++;
    orderOf(o.fruit).bid += o.price;
    t.winningBids[o.price] = (t.winningBids[o.price] ?? 0) + 1;
    t.bidOfCeiling.push(o.price / o.ceiling);
    t.bidders += o.bids.filter((b) => typeof b === 'number').length;
  };
  let lastDeck: number[] | undefined;
  let vpDawn = cfg.players.map(() => 0);
  const eventOf = (key: string) => (t.events[key] ??= { days: 0, stallDays: 0, stars: 0, spread: 0, net: 0, noBuy: 0, couldNot: 0 });
  const dayKeys = (st: GameState) => [`day ${st.day}`, st.event ? st.event.id : 'no event'];
  let lastAt3 = -1;
  let lastAt4 = -1;
  let leadAt3 = -1;
  let leadAt5 = -1;
  const byFruit = fruitPricingOn(cfg);
  const soldKinds = cfg.players.map(() => zeroFruit());
  /** Today's prices by fruit, one from each stall that set one (for how alike the stalls price). */
  const dayPrices = Object.fromEntries(FRUITS.map((f) => [f, [] as number[]])) as Record<FruitId, number[]>;
  const unit = (f: FruitId, price: number) => { t.unitN[f]++; t.unitSum[f] += price; t.unitSq[f] += price * price; dayPrices[f].push(Math.round(price)); };
  for (let guard = 0; guard < 20000 && s.phase !== 'over'; guard++) {
    if (s.phase === 'morning') {
      settle(s);
      const d = s.day - 1;
      s.players.forEach((pl) => { t.cashDawn[d] += pl.cash; });
      for (const up of s.dayTopUps ?? []) if (up > 0) { t.topUps++; t.topUpCash += up; }
      t.marketDays++;
      for (const f of FRUITS) {
        const got = s.delivery[f] ?? 0;
        const now = total(s.market, f);
        t.delivered[f] += got;
        if (marketEnd) { t.marketSpoiled[f] += marketEnd[f] - (now - got); t.carried += now - got; }
        t.maxFruit[f] = Math.max(t.maxFruit[f], now);
        if (now > 0) t.fruitDays[f]++;
      }
      t.maxMarket = Math.max(t.maxMarket, total(s.market));
      firstBuys[s.order[0]]++;
      if (s.day === 1) day1 = [...s.order];
      const fresh = s.standing && s.standing.holder === null ? s.standing : null;
      if (fresh) {
        t.ordersAnnounced++; t.ordersByDay[s.day] = (t.ordersByDay[s.day] ?? 0) + 1; orderOf(fresh.fruit).announced++;
        // A mango order cannot be announced with a one-day wait or when today's lorry brought fewer mangoes than it wants.
        const barred = diceRules(cfg).marketDays && (fresh.due - s.day < ORDER_LEAD || (s.delivery.mango ?? 0) < fresh.qty);
        if (barred) t.mangoBarred[s.day] = (t.mangoBarred[s.day] ?? 0) + 1;
        if (lastDeck && lastDeck.length > 0) {
          // The deck as it lay before this morning: the cards ahead of the one announced were passed over.
          t.deckSeen[s.day] = (t.deckSeen[s.day] ?? 0) + 1;
          const at = lastDeck.indexOf(fresh.card);
          if (at > 0) t.mangoPassed[s.day] = (t.mangoPassed[s.day] ?? 0) + at;
        }
      }
      vpDawn = s.players.map((_, p) => vpOf(s, p));
      s = beginBuying(s);
      // (An order no stall could pay the stake for is settled here; otherwise when the last bid is in, below.)
      if (fresh && s.phase !== 'order') taken(s);
      continue;
    }
    if (s.phase === 'reveal') {
      const r = s.results!;
      const d = s.day - 1;
      const row = [...s.secondMarket, ...s.firstMarket];
      if (r.order) {
        const got = sum(r.order.sales.map((x) => x.n));
        if (r.order.short === 0) { t.orderFull++; orderOf(r.order.fruit).full++; } else if (got > 0) t.orderPart++; else t.orderNone++;
        t.orderStars += r.order.vpAwarded ?? 0;
        t.orderCash += got * r.order.price;
        t.stakesLost += r.order.stake - r.order.back;
        heldOrders.push({ holder: r.order.holder, full: r.order.short === 0 });
      }
      r.income.forEach((x, p) => { t.revenue[d] += x; t.spend[d] += r.spent[p]; });
      t.stallDays += n;
      for (const f of FRUITS) {
        if (dayPrices[f].length >= 2) { t.distinctPrices += new Set(dayPrices[f]).size; t.distinctStalls += dayPrices[f].length; }
        dayPrices[f] = [];
      }
      for (const card of r.rush ?? []) {
        const c = row.find((x) => x.id === card.customerId);
        const wants = c?.original ?? [];
        const wanted = sum(wants.map((w) => w.qty));
        const mango = sum(wants.filter((w) => w.fruit === 'mango').map((w) => w.qty));
        t.customers++;
        t.piecesWanted += wanted;
        t.mangoWanted += mango;
        if (card.offers.length >= 2) t.contested++;
        // PLAN-145: dice too dear for this customer, and what that did to the offer and to the card.
        const fills = (dice: { fruit: FruitId }[]) => wants.length > 0 && wants.every((w) => dice.filter((x) => x.fruit === w.fruit).length === w.qty);
        let cut = false;
        for (const o of card.offers) {
          t.offers++;
          if (o.out?.length) t.offersOut++;
          if (o.count === 0) t.offersGone++;
          if (!fills([...o.dice, ...(o.out ?? [])])) continue;
          t.offersWhole++;
          if (!fills(o.dice)) { t.offersCut++; cut = true; }
        }
        if (cut && !card.complete) t.cardsCut++;
        const rec = (t.cards[card.name] ??= { seen: 0, complete: 0, partial: 0, vp: card.vp });
        rec.seen++;
        if (card.guest) t.guests++;
        if (card.winner === null) { t.unserved++; continue; }
        const win = card.offers[0];
        if (card.complete) { t.complete++; rec.complete++; if (card.guest) t.guestComplete++; } else { t.partial++; rec.partial++; }
        t.reasons[card.reason ?? 'none'] = (t.reasons[card.reason ?? 'none'] ?? 0) + 1;
        t.piecesSold += win.count;
        t.mangoSold += win.dice.filter((x) => x.fruit === 'mango').length;
        let cost = 0;
        for (const x of win.dice) {
          const each = held[win.player][x.fruit] > 0 ? basis[win.player][x.fruit] / held[win.player][x.fruit] : 0;
          cost += each;
          basis[win.player][x.fruit] -= each;
          held[win.player][x.fruit]--;
          t.soldByFruit[x.fruit]++;
          t.costByFruit[x.fruit] += each;
          soldKinds[win.player][x.fruit]++;
        }
        // What each die sold for, by fruit: its unit price (with one price per customer there is no price by fruit).
        if (byFruit) for (const l of r.lines) if (l.customerId === card.customerId) for (const o of l.offers) if (o.player === win.player && o.sold > 0) t.paidByFruit[l.fruit] += o.price * o.sold;
        t.premium += card.premium ?? 0;
        t.sales++;
        t.diceSold += win.count;
        t.paid += card.paid + card.juice + (card.premium ?? 0);
        t.costSold += cost;
        if (card.paid + card.juice + (card.premium ?? 0) < cost - 1e-9) t.lossSales++;
        if (card.paid <= diceRules(cfg).minAsk) t.dollarSales++;
      }
      const keys = dayKeys(s);
      const nets = s.players.map((_, p) => r.income[p] - r.spent[p]);
      s = finishReveal(s);
      settle(s);
      s.players.forEach((_, p) => { t.vpByDay[d] += vpOf(s, p); });
      const gained = s.players.map((_, p) => vpOf(s, p) - vpDawn[p]);
      for (const key of keys) {
        const e = eventOf(key);
        e.days++; e.stallDays += n; e.stars += sum(gained); e.spread += Math.max(...gained) - Math.min(...gained); e.net += sum(nets);
      }
      const rank = ranking(s);
      if (d > 0 && rank[0] !== leader) t.leadChanges++;
      leader = rank[0];
      if (d === 2) { lastAt3 = rank[n - 1]; leadAt3 = rank[0]; }
      if (d === 3) lastAt4 = rank[n - 1];
      if (d === 4) leadAt5 = rank[0];
      continue;
    }
    const p = activePlayer(s);
    const next = aiStep(s);
    if (!next) throw new Error(`Stuck in ${s.phase} (seed ${cfg.seed}, day ${s.day})`);
    t.actions[s.phase] = (t.actions[s.phase] ?? 0) + 1;
    if (s.orderDeck) lastDeck = s.orderDeck;
    if (s.phase === 'evening') next.players.forEach((pl, q) => {
      for (const u of pl.upgrades) if (!s.players[q].upgrades.includes(u)) t.builtOn[`${u}@${s.day}`] = (t.builtOn[`${u}@${s.day}`] ?? 0) + 1;
    });
    if (s.phase === 'buy') {
      const pl = s.players[p];
      const after = next.players[p];
      for (const f of FRUITS) {
        const more = total(after.stock, f) - total(pl.stock, f);
        if (more > 0) { t.bought[f] += more; basis[p][f] += pl.cash - after.cash; held[p][f] += more; }
      }
      if (next.phase !== 'buy' || next.turn !== s.turn) {
        // The turn ends here. Did it end for lack of cash: buys and rack room left, and a die it could not pay for?
        const left = buyLimit(pl, cfg) - pl.boughtToday;
        const room = shelfSize(pl, cfg) - count(pl.stock);
        t.buyTurns++;
        t.allowance += buyLimit(pl, cfg);
        t.allowanceUsed += Math.min(pl.boughtToday, buyLimit(pl, cfg));
        t.rackUse += count(pl.stock);
        t.rackSize += shelfSize(pl, cfg);
        t.maxRack = Math.max(t.maxRack, count(pl.stock));
        if (after.boughtToday === 0) {
          // The stall bought nothing today. Could it have: room on the rack, and a die on sale it had the cash for?
          let cheapest = Infinity;
          for (const f of FRUITS) s.market[f].forEach((k, pos) => { if (k > 0) cheapest = Math.min(cheapest, buyCost(s, p, f, pos)); });
          for (const key of dayKeys(s)) { const e = eventOf(key); e.noBuy++; if (room > 0 && cheapest > pl.cash) e.couldNot++; }
        }
        if (left > 0 && room > 0 && total(s.market) > 0) {
          t.turnsOpen++;
          let cheapest = Infinity;
          for (const f of FRUITS) s.market[f].forEach((k, pos) => { if (k > 0) cheapest = Math.min(cheapest, buyCost(s, p, f, pos)); });
          if (cheapest > pl.cash) t.cashNoDie++;
          const wish = diceWish(s, p);
          if (wish && buyCost(s, p, wish.f, wish.pos) > pl.cash) t.cashWanted++;
        }
      }
      if (next.phase !== 'buy') {
        marketEnd = zeroFruit();
        let empty = true;
        for (const f of FRUITS) {
          marketEnd[f] = total(next.market, f);
          if (marketEnd[f] > 0) empty = false;
          else if ((s.delivery[f] ?? 0) > 0) t.stockOuts[f]++;
        }
        if (empty) t.emptyMarkets++;
        if (next.day === DAYS) for (const f of FRUITS) t.marketLeft[f] += marketEnd[f];
      }
    } else if (s.phase === 'stall') {
      const placed = (next.placements?.length ?? 0) - (s.placements?.length ?? 0);
      if (placed > 0) t.places += placed;
    } else if (s.phase === 'bid') {
      const mine = next.asks?.[p] ?? [];
      const tied = (id: number) => {
        const k = (q: number) => (s.placements ?? []).filter((x) => x.player === q && x.customer === id).length;
        return s.players.some((_, q) => q !== p && k(q) === k(p));
      };
      const low = diceRules(cfg).minAsk;
      for (const a of mine) {
        // The most the customer would pay for the offer: with one price per fruit, the card's price for each die placed
        // (a die priced out counts for nothing in the total, so the share falls).
        const c = rowCustomer(s, a.customer);
        const max = byFruit ? (c ? placedBy(s, p, a.customer).reduce((x, y) => x + cardPrice(s, c, y.fruit), 0) : 0) : maxAsk(s, p, a.customer);
        t.asks++;
        t.askShare += max > 0 ? a.price / max : 1;
        if (a.price <= low && max > low) t.dollarAsks++;
        if (tied(a.customer)) { t.contestedAsks++; t.contestedShare += max > 0 ? a.price / max : 1; }
        if (byFruit) continue;
        // One price per customer: the price itself is what the stall sets; a price a die only for one fruit kind.
        t.prices++;
        t.priceSet++;
        if (a.price <= low) t.priceAtMin++;
        if (a.price >= max) t.priceAtTop++;
        const dice = placedBy(s, p, a.customer);
        if (dice.length && dice.every((x) => x.fruit === dice[0].fruit)) unit(dice[0].fruit, a.price / dice.length);
      }
      if (byFruit && s.asks?.[p] === null) {
        for (const f of FRUITS) {
          const price = next.fruitAsks?.[p]?.[f];
          if (price === undefined) continue;
          t.prices++;
          t.priceSet++;
          if (price <= low) t.priceAtMin++;
          if (price >= fruitPriceMax(s, p, f)) t.priceAtTop++;
          unit(f, price);
        }
      }
    }
    if (s.phase === 'order' && next.phase !== 'order') taken(next);
    s = next;
  }
  if (s.phase !== 'over') throw new Error(`Game did not finish (seed ${cfg.seed})`);
  t.games++;
  // PLAN-149: a stall's final stars are its customers' stars and one for every whole $10 left (`cashPerStar`).
  const vps = s.players.map((_, p) => starsOf(s, p));
  t.cashStars.push(...s.players.map((_, p) => cashStars(s, p)));
  const sorted = [...vps].sort((a, b) => b - a);
  const won = winners(s);
  t.vp.push(sum(vps) / n);
  t.vpWinner.push(sorted[0]);
  t.vpLast.push(sorted[n - 1]);
  t.gap.push(sorted[0] - sorted[1]);
  t.vpAll.push(...vps);
  for (const kinds of soldKinds) { const all = sum(FRUITS.map((f) => kinds[f])); if (all > 0) t.specialisation.push(Math.max(...FRUITS.map((f) => kinds[f])) / all); }
  t.notLeadAt3Wins += won.filter((w) => w !== leadAt3).length / won.length;
  t.notLeadAt5Wins += won.filter((w) => w !== leadAt5).length / won.length;
  if (won.length > 1) t.sharedWins++;
  if (won.includes(lastAt3)) t.lastAt3Wins += 1 / won.length;
  if (won.includes(lastAt4)) t.lastAt4Wins += 1 / won.length;
  // The same final cards and cash, scored as before PLAN-149 (stars from cards and orders, then all the cash).
  if (diceRules(cfg).cashPerStar > 0) {
    const key = (p: number) => vpOf(s, p) * 1e6 + s.players[p].cash;
    const best = Math.max(...s.players.map((_, p) => key(p)));
    const plain = s.players.map((_, p) => p).filter((p) => key(p) === best);
    if (plain.length !== won.length || plain.some((p) => !won.includes(p))) { t.cashDecided++; if (!plain.some((p) => won.includes(p))) t.cashDecidedSole++; }
  }
  const mostFirst = Math.max(...firstBuys);
  const firsts = firstBuys.map((k, p) => (k === mostFirst ? p : -1)).filter((x) => x >= 0);
  if (firsts.length === 1) { t.firstBuyerGames++; if (won.includes(firsts[0])) t.firstBuyerWins += 1 / won.length; }
  for (const h of heldOrders) {
    const share = won.includes(h.holder) ? 1 / won.length : 0;
    t.holders++; t.holderWins += share;
    if (h.full) { t.fullHolders++; t.fullHolderWins += share; }
  }
  day1.forEach((p, place) => {
    t.placeWins[place] += won.includes(p) ? 1 / won.length : 0;
    t.placeVp[place] += vps[p];
    t.placeCash[place] += s.players[p].cash;
  });
  s.players.forEach((pl, p) => {
    const share = won.includes(p) ? 1 / won.length : 0;
    const who = `${pl.diceProfile ?? 'plain'}/${pl.level ?? 'normal'}`;
    const lv = pl.level ?? 'normal';
    t.levelWins[lv] = (t.levelWins[lv] ?? 0) + share;
    t.levelSeats[lv] = (t.levelSeats[lv] ?? 0) + 1;
    t.levelVp[lv] = (t.levelVp[lv] ?? 0) + vps[p];
    t.seatWins[p] += share;
    t.seatVp[p] += vps[p];
    t.firstBuys[p] += firstBuys[p];
    t.profileWins[who] = (t.profileWins[who] ?? 0) + share;
    t.profileSeats[who] = (t.profileSeats[who] ?? 0) + 1;
    t.profileVp[who] = (t.profileVp[who] ?? 0) + vps[p];
    t.profileCash[who] = (t.profileCash[who] ?? 0) + pl.cash;
    for (const part of [...(pl.trait ? [`perk:${pl.trait}`] : []), ...pl.upgrades.map((u) => `built:${u}`), ...(s.config.upgrades && pl.upgrades.length === 0 ? ['built:none'] : [])]) {
      t.partWins[part] = (t.partWins[part] ?? 0) + share;
      t.partSeats[part] = (t.partSeats[part] ?? 0) + 1;
      t.partVp[part] = (t.partVp[part] ?? 0) + vps[p];
      const rel = pl.cash - s.players.reduce((a, x) => a + x.cash, 0) / s.players.length;
      t.partRel[part] = (t.partRel[part] ?? 0) + rel;
      t.partRel2[part] = (t.partRel2[part] ?? 0) + rel * rel;
      t.partSpoiled[part] = (t.partSpoiled[part] ?? 0) + pl.stats.spoiled;
    }
    for (const id of Object.keys(FAVOURS) as FavourId[]) {
      const said = `${pl.name} played ${FAVOURS[id].title}`;
      const k = s.log.filter((l) => l === said).length;
      if (k) t.favourPlays[id] = (t.favourPlays[id] ?? 0) + k;
    }
    t.cashEnd += pl.cash;
    t.spoiled += pl.stats.spoiled;
    t.diceLeft += count(pl.stock);
  });
}

const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;
const pct = (a: number, b: number): number => (b > 0 ? r1((100 * a) / b) : 0);
const mean = (xs: number[]): number => (xs.length ? sum(xs) / xs.length : 0);
const sd = (xs: number[]): number => { const m = mean(xs); return xs.length ? Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / xs.length) : 0; };

function report(o: Options, t: Tally) {
  const n = o.stalls;
  const seats = t.games * n;
  const perDay = (xs: number[]) => xs.map((x) => r1(x / seats));
  const all = (x: Record<FruitId, number>) => sum(FRUITS.map((f) => x[f]));
  const delivered = all(t.delivered);
  const rules = diceRules(config(o, 0));
  const byFruit = rules.fruitPricing;
  const setup = `${rules.hiddenRacks ? (byFruit ? 'D' : 'B') : byFruit ? 'C' : 'A'}${byFruit && rules.ceiling === 'cap' ? ' (cap)' : ''}`;
  const sold = Math.max(1, t.diceSold);
  const out = {
    config: { setup, stalls: n, games: t.games, seed: o.seed, perks: o.perks, upgrades: o.upgrades, marketDays: o.marketDays, rotate: o.rotate, levels: o.levels, profiles: o.profiles.map((x) => x ?? '-'), rules: o.rules ?? null },
    economy: {
      cashAtDawn: perDay(t.cashDawn), spend: perDay(t.spend), revenue: perDay(t.revenue),
      surplus: t.revenue.map((x, d) => r1((x - t.spend[d]) / seats)),
      surplusPerDay: r2((sum(t.revenue) - sum(t.spend)) / t.stallDays),
      cashAtEnd: r1(t.cashEnd / seats),
      buyTurnsCashEndedPct: pct(t.cashWanted, t.buyTurns), buyTurnsNoDieAffordablePct: pct(t.cashNoDie, t.buyTurns),
      buyTurnsWithRoomLeftPct: pct(t.turnsOpen, t.buyTurns),
      topUpsPerGame: r2(t.topUps / t.games), topUpCashPerGame: r2(t.topUpCash / t.games),
    },
    wholesale: {
      deliveredPerDay: r1(delivered / t.marketDays), boughtPerDay: r1(all(t.bought) / t.marketDays), carriedPerDay: r1(t.carried / t.marketDays),
      spoiledPct: pct(all(t.marketSpoiled), delivered), leftAtEndPct: pct(all(t.marketLeft), delivered), boughtPct: pct(all(t.bought), delivered),
      spoiledPctByFruit: Object.fromEntries(FRUITS.map((f) => [f, pct(t.marketSpoiled[f], t.delivered[f])])),
      boughtPctByFruit: Object.fromEntries(FRUITS.map((f) => [f, pct(t.bought[f], t.delivered[f])])),
      stockOutPctByFruit: Object.fromEntries(FRUITS.map((f) => [f, pct(t.stockOuts[f], t.marketDays)])),
      stockOutsPerGame: r2(all(t.stockOuts) / t.games), emptyMarketDaysPct: pct(t.emptyMarkets, t.marketDays),
      maxMarket: t.maxMarket, maxByFruit: t.maxFruit,
    },
    customers: {
      perDay: r2(t.customers / t.marketDays), completePct: pct(t.complete, t.customers), partialPct: pct(t.partial, t.customers),
      unservedPct: pct(t.unserved, t.customers), anySalePct: pct(t.complete + t.partial, t.customers), contestedPct: pct(t.contested, t.customers),
      guestCompletePct: pct(t.guestComplete, t.guests), piecesFilledPct: pct(t.piecesSold, t.piecesWanted),
      mangoWantedPerGame: r1(t.mangoWanted / t.games), mangoSoldPerGame: r1(t.mangoSold / t.games), mangoFilledPct: pct(t.mangoSold, t.mangoWanted),
      decidedBy: Object.fromEntries(Object.entries(t.reasons).map(([k, v]) => [k, pct(v, t.sales)])),
    },
    pricing: {
      askPctOfMax: pct(t.askShare, t.asks), contestedAskPctOfMax: pct(t.contestedShare, t.contestedAsks), tiedOnDiceAsksPct: pct(t.contestedAsks, t.asks),
      dollarAsksPct: pct(t.dollarAsks, t.asks), dollarSalesPct: pct(t.dollarSales, t.sales),
      paidPerDie: r2(t.paid / Math.max(1, t.diceSold)), costPerDie: r2(t.costSold / Math.max(1, t.diceSold)),
      marginPerDie: r2((t.paid - t.costSold) / Math.max(1, t.diceSold)), lossSalesPct: pct(t.lossSales, t.sales),
      // PLAN-145. `unit`: the unit prices stalls set. With one price per customer ('askPerDie'): the asking price a die,
      // of offers of one fruit kind only (rounded to a dollar where prices are compared).
      unitBasis: byFruit ? 'unit' : 'askPerDie',
      unitPriceByFruit: Object.fromEntries(FRUITS.map((f) => {
        const k = t.unitN[f];
        const m = k ? t.unitSum[f] / k : 0;
        return [f, k ? { n: k, mean: r2(m), sd: r2(Math.sqrt(Math.max(0, t.unitSq[f] / k - m * m))) } : null];
      })),
      /** Of the stalls that priced the same fruit on the same day (two or more), the share of different prices. */
      distinctPricesPct: t.distinctStalls ? pct(t.distinctPrices, t.distinctStalls) : null,
      /** Prices set at the lowest and at the highest allowed (a fruit's top price; else an offer's top asking price). */
      pricesAtMinPct: pct(t.priceAtMin, t.priceSet), pricesAtTopPct: pct(t.priceAtTop, t.priceSet),
      /** Per die sold: what it sold for (its unit price, without upgrade extras; null with one price per customer),
       *  what the stall paid for it, and the difference. `all` is paid / cost / margin per die above, extras included. */
      marginByFruit: Object.fromEntries(FRUITS.map((f) => {
        const k = t.soldByFruit[f];
        if (!k) return [f, null];
        const cost = t.costByFruit[f] / k;
        return [f, { sold: k, paid: byFruit ? r2(t.paidByFruit[f] / k) : null, cost: r2(cost), margin: byFruit ? r2(t.paidByFruit[f] / k - cost) : null }];
      })),
      premiumPerDie: r2(t.premium / sold),
      /** Dice too dear for a customer (null with one price per customer: there are none). Of all offers: with such a
       *  die; with no eligible die at all. Of offers whose placed dice filled the card: cut to a part order. Of all
       *  customers: not completed although such an offer stood there. */
      offersWithTooDearPct: byFruit ? pct(t.offersOut, t.offers) : null,
      offersPricedOutPct: byFruit ? pct(t.offersGone, t.offers) : null,
      wholeOffersCutToPartPct: byFruit ? pct(t.offersCut, t.offersWhole) : null,
      cardsNotCompletedForItPct: byFruit ? pct(t.cardsCut, t.customers) : null,
    },
    competition: {
      vpMean: r2(mean(t.vp)), vpWinner: r2(mean(t.vpWinner)), vpLast: r2(mean(t.vpLast)), gapFirstSecond: r2(mean(t.gap)),
      vpByDay: t.vpByDay.map((x) => r1(x / seats)),
      /** PLAN-145. Final stars over every stall of every game; the winner's lead over the second. */
      vp: { mean: r2(mean(t.vpAll)), sd: r2(sd(t.vpAll)), winnerMargin: r2(mean(t.gap)), winnerMarginSd: r2(sd(t.gap)) },
      /** PLAN-149. Of those final stars, the ones leftover cash gave (a stall's average; 0 with `cashPerStar` 0). */
      cashStars: r2(mean(t.cashStars)),
      /** The share of a stall's dice sold in the rush that were of its most-sold fruit, averaged over stalls. */
      specialisation: r2(mean(t.specialisation)),
      /** Games won by a stall that was not in the lead after day 3, and after day 5 (a shared win counts by its share). */
      wonNotLeadingAfterDay3Pct: pct(t.notLeadAt3Wins, t.games), wonNotLeadingAfterDay5Pct: pct(t.notLeadAt5Wins, t.games),
      byLevel: Object.fromEntries(Object.keys(t.levelSeats).sort().map((k) => [k, { seats: t.levelSeats[k], winPct: pct(t.levelWins[k], t.levelSeats[k]), winSharePct: pct(t.levelWins[k], t.games), vp: r2(t.levelVp[k] / t.levelSeats[k]) }])),
      leadChangesPerGame: r2(t.leadChanges / t.games), sharedWinsPct: pct(t.sharedWins, t.games),
      lastAtDay3WinsPct: pct(t.lastAt3Wins, t.games), lastAtDay4WinsPct: pct(t.lastAt4Wins, t.games),
      winPctBySeat: t.seatWins.map((w) => pct(w, t.games)), vpBySeat: t.seatVp.map((v) => r1(v / t.games)),
      /** PLAN-149. By place in the Day 1 buying order (the first entry is the first buyer): games won, final stars
       *  and final cash. `seatCash` goes by this place. */
      winPctByDay1Place: t.placeWins.map((w) => pct(w, t.games)), vpByDay1Place: t.placeVp.map((v) => r2(v / t.games)), cashByDay1Place: t.placeCash.map((v) => r1(v / t.games)),
      firstBuysBySeat: t.firstBuys.map((v) => r2(v / t.games)),
      mostOftenFirstBuyerWinsPct: pct(t.firstBuyerWins, t.firstBuyerGames), fairSharePct: r1(100 / n),
      favourPlaysAGame: Object.fromEntries(Object.keys(t.favourPlays).sort().map((k) => [k, r2(t.favourPlays[k] / t.games)])),
      byPart: Object.fromEntries(Object.keys(t.partSeats).sort().map((k) => [k, { seats: t.partSeats[k], pickPct: pct(t.partSeats[k], t.games * n), winPct: pct(t.partWins[k], t.partSeats[k]), vp: r2(t.partVp[k] / t.partSeats[k]), cashVsTable: r2(t.partRel[k] / t.partSeats[k]), cashVsTableSe: r2(Math.sqrt(Math.max(0, t.partRel2[k] / t.partSeats[k] - (t.partRel[k] / t.partSeats[k]) ** 2) / t.partSeats[k])), spoiled: r2(t.partSpoiled[k] / t.partSeats[k]) }])),
      byProfile: Object.fromEntries(Object.keys(t.profileSeats).map((k) => [k, { seats: t.profileSeats[k], winPct: pct(t.profileWins[k], t.profileSeats[k]), vp: r2(t.profileVp[k] / t.profileSeats[k]), cash: r1(t.profileCash[k] / t.profileSeats[k]) }])),
    },
    /** PLAN-149. Standing orders (all 0 with Market Days off). `holderWinPct`: of the orders taken, how often the
     *  stall holding it won the game (a shared win by its share; a stall with both orders counts twice), next to a
     *  fair share; `fullHolderWinPct`: the same for the orders delivered in full. Not a fair comparison alone: the
     *  stall with the cash and the dice to take an order is often ahead already. */
    orders: {
      announcedAGame: r2(t.ordersAnnounced / t.games), announcedByDay: t.ordersByDay, takenPct: pct(t.ordersTaken, t.ordersAnnounced), noTakerPct: pct(t.ordersAnnounced - t.ordersTaken, t.ordersAnnounced),
      biddersPerOrderTaken: r2(t.bidders / Math.max(1, t.ordersTaken)),
      winningBids: t.winningBids, winningBidAt1Pct: pct(t.winningBids[1] ?? 0, t.ordersTaken), winningBidMean: r2(sum(Object.entries(t.winningBids).map(([b, k]) => Number(b) * k)) / Math.max(1, t.ordersTaken)),
      winningBidOfCeiling: r2(mean(t.bidOfCeiling)),
      byFruit: Object.fromEntries(Object.entries(t.ordersByFruit).sort().map(([f, v]) => [f, { announced: v.announced, taken: v.taken, meanBid: r2(v.bid / Math.max(1, v.taken)), full: v.full }])),
      deliveredFullPct: pct(t.orderFull, t.ordersTaken), deliveredPartPct: pct(t.orderPart, t.ordersTaken), deliveredNonePct: pct(t.orderNone, t.ordersTaken),
      holderWinPct: pct(t.holderWins, t.holders), fullHolderWinPct: pct(t.fullHolderWins, t.fullHolders), fairSharePct: r1(100 / n),
      starsPerStallGame: r2(t.orderStars / seats), cashPerStallGame: r2(t.orderCash / seats), stakesLostPerGame: r2(t.stakesLost / t.games),
    },
    /** PLAN-149, baseline. `mangoBarredByDay`: Market Days on which no mango order could be announced; `mangoPassed`:
     *  mango cards passed over, counted where the deck was seen before the draw (`deckSeenByDay`; the first Market Day
     *  shuffles its deck unseen). `cashDecidedPct`: games whose winners are not the same stalls when the same final
     *  cards and cash are scored without cash stars (`...NewWinnerPct`: none of the same stalls). `builtOn`: upgrades
     *  built, by evening. `events`: by event and by day: stars a stall won that day, the spread between the stall that
     *  won most and least, a stall's takings less its buying, stall-days with nothing bought, and of those with rack
     *  room and no die on sale it could pay for. `actionsPerSeat`: computer actions a seat a game, by step. */
    baseline: {
      mangoBarredByDay: t.mangoBarred, mangoPassedByDay: t.mangoPassed, deckSeenByDay: t.deckSeen,
      cashDecidedPct: pct(t.cashDecided, t.games), cashDecidedNewWinnerPct: pct(t.cashDecidedSole, t.games), cashDecidedGames: t.cashDecided,
      builtOn: Object.fromEntries(Object.entries(t.builtOn).sort()),
      events: Object.fromEntries(Object.entries(t.events).sort().map(([k, v]) => [k, { days: v.days, starsPerStall: r2(v.stars / v.stallDays), spread: r2(v.spread / v.days), netPerStall: r2(v.net / v.stallDays), noBuyPct: pct(v.noBuy, v.stallDays), couldNotBuyPct: pct(v.couldNot, v.stallDays), couldNotBuy: v.couldNot }])),
      actionsPerSeat: { ...Object.fromEntries(Object.entries(t.actions).sort().map(([k, v]) => [k, r1(v / seats)])), all: r1(sum(Object.values(t.actions)) / seats) },
    },
    inventory: {
      rackUsePct: pct(t.rackUse, t.rackSize), largestRack: t.maxRack, spoiledPerStallGame: r2(t.spoiled / seats), leftAtEndPerStall: r2(t.diceLeft / seats),
      allowanceUsedPct: pct(t.allowanceUsed, t.allowance), boughtPerStallDay: r2(t.allowanceUsed / t.buyTurns),
    },
    /** Bookkeeping at the table: dice a stall places a day, and prices it sets a day (one per fruit kind placed, or
     *  with one price per customer, one per customer offered to). */
    table: { placementsPerStallDay: r2(t.places / t.stallDays), pricesPerStallDay: r2(t.prices / t.stallDays) },
    cards: Object.fromEntries(Object.entries(t.cards).sort((a, b) => a[1].complete / a[1].seen - b[1].complete / b[1].seen)
      .map(([k, v]) => [k, { vp: v.vp, seen: v.seen, completePct: pct(v.complete, v.seen), partialPct: pct(v.partial, v.seen) }])),
  };
  console.log(`JSON ${JSON.stringify(out)}`);
  if (arg('table', 'on') === 'off') return;
  const line = (label: string, value: string | number) => console.log(`  ${label.padEnd(46)} ${value}`);
  const e = out.economy; const w = out.wholesale; const c = out.customers; const pr = out.pricing; const k = out.competition; const inv = out.inventory;
  console.log(`\n=== set-up ${setup}: ${n} stalls, ${t.games} games (seeds ${o.seed}..${o.seed + t.games - 1}), perks ${o.perks ? 'on' : 'off'}, upgrades ${o.upgrades ? 'on' : 'off'}, Market Days ${o.marketDays ? 'on' : 'off'}, levels ${o.levels.join('/')}, profiles ${out.config.profiles.join('/')}${o.rules ? `, rules ${JSON.stringify(o.rules)}` : ''} ===`);
  console.log(' Economy (per stall)');
  line('cash at dawn, days 1-7', e.cashAtDawn.join('  '));
  line('spend, days 1-7', e.spend.join('  '));
  line('revenue, days 1-7', e.revenue.join('  '));
  line('operating surplus, days 1-7', e.surplus.join('  '));
  line('operating surplus, average a day', `$${e.surplusPerDay}`);
  line('cash at the end', `$${e.cashAtEnd}`);
  line('buying turns ended for lack of cash', `${e.buyTurnsCashEndedPct}%  (wanted a die it could not pay for)`);
  line('  ... with no die at all it could pay for', `${e.buyTurnsNoDieAffordablePct}%`);
  line('top-ups a game (all stalls) / cash given', `${e.topUpsPerGame} / $${e.topUpCashPerGame}`);
  console.log(' Wholesale');
  line('delivered / bought / carried over, a day', `${w.deliveredPerDay} / ${w.boughtPerDay} / ${w.carriedPerDay}`);
  line('bought / spoiled or taken away at market / left at end', `${w.boughtPct}% / ${w.spoiledPct}% / ${w.leftAtEndPct}%`);
  line('spoiled or taken away at market by fruit', FRUITS.map((f) => `${f} ${w.spoiledPctByFruit[f]}%`).join('  '));
  line('sold out by end of buying (share of days)', FRUITS.map((f) => `${f} ${w.stockOutPctByFruit[f]}%`).join('  '));
  line('whole market empty after buying', `${w.emptyMarketDaysPct}% of days`);
  line('largest market stock seen', `${w.maxMarket} dice  (${FRUITS.map((f) => `${f} ${w.maxByFruit[f]}`).join(', ')})`);
  console.log(' Customers');
  line('customers a day', c.perDay);
  line('complete / partial / unserved', `${c.completePct}% / ${c.partialPct}% / ${c.unservedPct}%`);
  line('any sale', `${c.anySalePct}%`);
  line('contested (2+ stalls offered)', `${c.contestedPct}%`);
  line('mango pieces wanted / sold a game', `${c.mangoWantedPerGame} / ${c.mangoSoldPerGame}  (${c.mangoFilledPct}% filled)`);
  line('all pieces filled', `${c.piecesFilledPct}%`);
  line('guests completed', `${c.guestCompletePct}%`);
  line('sale decided by', Object.entries(c.decidedBy).map(([a, b]) => `${a} ${b}%`).join('  '));
  console.log(' Pricing');
  line('average ask, share of the maximum', `${pr.askPctOfMax}%  (tied on dice: ${pr.contestedAskPctOfMax}%, which is ${pr.tiedOnDiceAsksPct}% of asks)`);
  line('$1 asks / $1 sales', `${pr.dollarAsksPct}% / ${pr.dollarSalesPct}%`);
  line('paid / cost / margin per die sold', `$${pr.paidPerDie} / $${pr.costPerDie} / $${pr.marginPerDie}`);
  line('loss-making sales', `${pr.lossSalesPct}%`);
  const shown = (x: number | null, unit = '%') => (x === null ? 'n/a' : `${x}${unit}`);
  line(byFruit ? 'unit price set, mean (sd)' : 'ask a die, one-fruit offers, mean (sd)', FRUITS.map((f) => { const u = pr.unitPriceByFruit[f]; return `${f} ${u ? `$${u.mean} (${u.sd})` : 'n/a'}`; }).join('  '));
  line('different prices, same fruit and day', `${shown(pr.distinctPricesPct)} of the stalls pricing it`);
  line('prices at the lowest / at the top', `${pr.pricesAtMinPct}% / ${pr.pricesAtTopPct}%`);
  line('margin per die sold by fruit', FRUITS.map((f) => { const m = pr.marginByFruit[f]; return `${f} ${m ? (m.margin === null ? `n/a (cost $${m.cost})` : `$${m.margin} ($${m.paid} - $${m.cost})`) : 'none sold'}`; }).join('  '));
  line('offers with a too-dear die / priced out', `${shown(pr.offersWithTooDearPct)} / ${shown(pr.offersPricedOutPct)}`);
  line('whole offers cut to part / cards lost so', `${shown(pr.wholeOffersCutToPartPct)} / ${shown(pr.cardsNotCompletedForItPct)} of customers`);
  console.log(' Competition');
  line('final VP: mean / winner / last', `${k.vpMean} / ${k.vpWinner} / ${k.vpLast}`);
  line('  of which from leftover cash', `${k.cashStars}`);
  line('VP gap first to second', k.gapFirstSecond);
  line('final VP, every stall: mean / sd', `${k.vp.mean} / ${k.vp.sd}   winner's margin ${k.vp.winnerMargin} (sd ${k.vp.winnerMarginSd})`);
  line('specialisation (most-sold fruit, share)', k.specialisation);
  line('won by a stall not leading after day 3 / 5', `${k.wonNotLeadingAfterDay3Pct}% / ${k.wonNotLeadingAfterDay5Pct}%`);
  line('wins by level (share of games; per seat)', Object.entries(k.byLevel).map(([lv, v]) => `${lv} ${v.winSharePct}% (${v.winPct}% a seat, VP ${v.vp})`).join('  '));
  line('VP per stall at end of days 1-7', k.vpByDay.join('  '));
  line('lead changes a game / shared wins', `${k.leadChangesPerGame} / ${k.sharedWinsPct}%`);
  line('won by the stall last after day 3 / day 4', `${k.lastAtDay3WinsPct}% / ${k.lastAtDay4WinsPct}%  (fair share ${k.fairSharePct}%)`);
  line('win rate by seat', `${k.winPctBySeat.join('  ')}  (fair share ${k.fairSharePct}%)`);
  line('win rate by Day 1 buying place (1st first)', `${k.winPctByDay1Place.join('  ')}  (fair share ${k.fairSharePct}%)`);
  line('  final VP / final cash by that place', `${k.vpByDay1Place.join('  ')}  /  ${k.cashByDay1Place.map((x) => `$${x}`).join('  ')}`);
  line('first buys a game by seat', k.firstBuysBySeat.join('  '));
  line('won by the most frequent first buyer', `${k.mostOftenFirstBuyerWinsPct}%  (fair share ${k.fairSharePct}%)`);
  for (const [name, v] of Object.entries(k.byProfile)) line(`  ${name}`, `win ${v.winPct}%  VP ${v.vp}  cash $${v.cash}  (${v.seats} seats)`);
  for (const [name, v] of Object.entries(k.byPart)) line(`  ${name}`, `picked ${v.pickPct}% of seats  win ${v.winPct}%  VP ${v.vp}  cash against the table ${v.cashVsTable >= 0 ? '+' : '-'}$${Math.abs(v.cashVsTable)} (± $${v.cashVsTableSe})  spoiled ${v.spoiled}  (${v.seats} seats; fair win share ${k.fairSharePct}%)`);
  if (Object.keys(k.favourPlaysAGame).length) line('favour cards played a game (all stalls)', Object.entries(k.favourPlaysAGame).map(([id, v]) => `${id} ${v}`).join('  '));
  const od = out.orders;
  if (od.announcedAGame > 0) {
    console.log(' Standing orders');
    line('announced a game / by day', `${od.announcedAGame}  /  ${Object.entries(od.announcedByDay).map(([d, v]) => `Day ${d}: ${v}`).join('  ')}`);
    line('taken / nobody bid', `${od.takenPct}% / ${od.noTakerPct}%   (${t.ordersTaken} taken; ${od.biddersPerOrderTaken} bids for each)`);
    line('winning bids at $1', `${od.winningBidAt1Pct}%`);
    line('winning bids, how many at each price', Object.entries(od.winningBids).sort((a, b) => Number(a[0]) - Number(b[0])).map(([b, v]) => `$${b}: ${v}`).join('  '));
    line('winning bid: mean / as a share of ceiling', `$${od.winningBidMean} / ${od.winningBidOfCeiling}`);
    line('by fruit: announced, taken, mean bid, full', Object.entries(od.byFruit).map(([f, v]) => `${f} ${v.announced}/${v.taken}/$${v.meanBid}/${v.full}`).join('  '));
    line('delivered in full / in part / not at all', `${od.deliveredFullPct}% / ${od.deliveredPartPct}% / ${od.deliveredNonePct}%`);
    line('order holder won the game', `${od.holderWinPct}%  (delivered in full: ${od.fullHolderWinPct}%; fair share ${od.fairSharePct}%)`);
    line('per stall a game: stars / cash from orders', `${od.starsPerStallGame} / $${od.cashPerStallGame}   stakes lost a game $${od.stakesLostPerGame}`);
  }
  const bl = out.baseline;
  console.log(' Baseline measures (PLAN-149)');
  line('mango order barred / passed over, by day', `${Object.entries(bl.mangoBarredByDay).map(([d, v]) => `Day ${d}: ${v}`).join('  ') || 'none'}  /  ${Object.entries(bl.mangoPassedByDay).map(([d, v]) => `Day ${d}: ${v} cards (deck seen ${bl.deckSeenByDay[Number(d)]} times)`).join('  ') || 'none seen'}`);
  line('cash stars changed the winners', `${bl.cashDecidedPct}% of games  (a wholly different winner: ${bl.cashDecidedNewWinnerPct}%)`);
  line('upgrades built, by evening', Object.entries(bl.builtOn).map(([u, v]) => `${u}: ${v}`).join('  ') || 'none');
  line('computer actions a seat a game', Object.entries(bl.actionsPerSeat).map(([u, v]) => `${u} ${v}`).join('  '));
  console.log('  event or day: days, stars a stall, spread, takings less buying, bought nothing, could not buy');
  for (const [name, v] of Object.entries(bl.events)) line(`  ${name}`, `${v.days}  ${v.starsPerStall}  ${v.spread}  $${v.netPerStall}  ${v.noBuyPct}%  ${v.couldNotBuyPct}% (${v.couldNotBuy})`);
  console.log(' Inventory and table use (per stall)');
  line('rack use after buying / largest rack', `${inv.rackUsePct}% / ${inv.largestRack} dice`);
  line('dice spoiled a game / left at the end', `${inv.spoiledPerStallGame} / ${inv.leftAtEndPerStall}`);
  line('buying allowance used', `${inv.allowanceUsedPct}%  (${inv.boughtPerStallDay} dice a day)`);
  line('placements / prices entered a day', `${out.table.placementsPerStallDay} / ${out.table.pricesPerStallDay}`);
  const cards = Object.entries(out.cards);
  console.log(' Customer cards: completed share (lowest and highest 8; all are in the JSON)');
  const show = (xs: typeof cards) => xs.map(([name, v]) => `${name} ${v.vp}VP ${v.completePct}%`).join(', ');
  line('least completed', show(cards.slice(0, 8)));
  line('most completed', show(cards.slice(-8)));
  const band = [1, 2, 3].map((vp) => { const xs = cards.filter(([, v]) => v.vp === vp); return `${vp}VP ${pct(sum(xs.map(([, v]) => v.completePct * v.seen)) / 100, sum(xs.map(([, v]) => v.seen)))}%`; });
  line('completed by printed VP', band.join('  '));
  console.log('');
}

if (args.has('ai')) Object.assign(DICE_AI, JSON.parse(arg('ai', '{}')) as Partial<typeof DICE_AI>);
if (args.has('levels')) for (const [k, v] of Object.entries(JSON.parse(arg('levels', '{}')) as Partial<Record<Level, Partial<(typeof DICE_LEVEL)[Level]>>>)) Object.assign(DICE_LEVEL[k as Level], v);
for (const stalls of arg('stalls', '4').split(',').map(Number)) {
  if (!(stalls >= 2 && stalls <= 6)) throw new Error('stalls must be 2 to 6');
  const o = options(stalls);
  const t = new Tally(stalls);
  for (let g = 0; g < o.games; g++) play(o, g, t);
  report(o, t);
}
