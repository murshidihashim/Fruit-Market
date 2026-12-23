// Test-only tabletop positions. No runtime route, game rule, or state format depends on these.
// Deal known cards with the current Dice data, then move, price and settle through the engine.
// Unreported details (other players' hands, the hidden faces, etc.) are illustrative.
import {
  ALL_EVENT_CARDS, FRUITS, ORDER_CARDS, RIVALS, deliveryPos, orderQty, type EventId, type FruitId,
} from '../src/engine/data';
import { diceConfig } from '../src/engine/diceSetup';
import {
  activePlayer, beginBuying, bidOrder, buy, cardVp, customerCards, diceEvent, diceOrderCard, diceRules, diceStartCash,
  emptyStock, endBuyTurn, endEvening, farmerCards, finishReveal, lorryLoadOf, newGame, passOffer,
  placeDie, submitPrices, type Customer, type GameState, type PlayerConfig, type Standing,
} from '../src/engine/game';

function deal(seats: string[], day: number, first: number, today: string[], tomorrow: string[],
  lorry: string, event?: EventId): GameState {
  const players = seats.map((name, i): PlayerConfig => {
    const player = RIVALS.find((r) => r.name === name);
    if (!player) throw new Error(`Unknown shopkeeper ${name}`);
    return { name, avatar: player.avatar, kind: i === 0 ? 'human' : 'ai', level: 'normal' };
  });
  const s = newGame({ ...diceConfig(players, 318), r7: false, upgrades: true }); // Pre-R7 save with a fixed draft and purchase order.
  const rules = diceRules(s.config);
  s.day = day;
  s.firstPlayer = first;
  s.order = seats.map((_, i) => (first + i) % seats.length);
  s.order.forEach((p, i) => {
    s.players[p].cash = diceStartCash(rules, i) + (s.players[p].trait === 'nestegg' ? rules.nestEgg : 0);
  });
  s.dayStartCash = s.players.map((pl) => pl.cash);
  const deck = customerCards(s.config);
  const customer = (name: string, index: number): Customer => {
    const card = deck.find((c) => c.name === name);
    if (!card) throw new Error(`Unknown customer ${name}`);
    return { id: s.nextId++, name, pref: card.pref, vp: cardVp(rules, card),
      wants: structuredClone(card.wants), original: structuredClone(card.wants),
      ...(index ? { walkIn: true, seenBy: [] } : {}) };
  };
  const row = today.map(customer);
  const next = tomorrow.map(customer);
  s.forecast = row[0];
  s.queue = row.slice(1);
  s.nextForecast = next[0] ?? null;
  s.nextQueue = next.slice(1);
  const out = new Set([...today, ...tomorrow]);
  s.customerDeck = deck.map((_, i) => i).filter((i) => !out.has(deck[i].name));

  s.event = event ? diceEvent(rules, ALL_EVENT_CARDS.find((e) => e.id === event)!) : null;
  if (event) s.eventDeck = s.eventDeck.filter((i) => ALL_EVENT_CARDS[i].id !== event);
  const fleet = farmerCards(s.config);
  const card = fleet.find((l) => l.name === lorry)!;
  s.nextFarmer = tomorrow.length ? fleet.find((l) => l.name === 'Mixed Basket')! : null;
  s.farmerDeck = fleet.map((_, i) => i).filter((i) => fleet[i] !== card && fleet[i] !== s.nextFarmer);
  s.market = emptyStock(s.config.unripe);
  s.delivery = {};
  s.deliveryUnripe = card.unripe ?? null;
  for (const f of FRUITS) {
    const n = lorryLoadOf(s.config, card, s.event, f, seats.length);
    const pos = card.unripe === f ? s.market[f].length - 1 : deliveryPos(card, f);
    s.delivery[f] = n;
    s.market[f][pos] = n;
  }
  return s;
}

const stalls = ['Uncle Benny', 'Rosa', 'Saleh', 'Kiki'];
const today = ['Lakshmi', 'Priya', 'Hadi'];
const tomorrow = ['Aisyah', 'Zul', 'John'];

function setRack(s: GameState, seat: number, dice: Partial<Record<FruitId, number[]>>) {
  const stock = emptyStock(s.config.unripe);
  for (const f of FRUITS) for (const value of dice[f] ?? []) stock[f][value - 1]++;
  s.players[seat].stock = stock;
}

function setCash(s: GameState, amounts: number[]) {
  s.dayStartCash = [...amounts];
  s.players.forEach((pl, i) => { pl.cash = amounts[i]; });
}

function order(s: GameState, name: string, due: number, heldAt?: number): Standing {
  const rules = diceRules(s.config);
  const card = ORDER_CARDS.findIndex((c) => c.name === name);
  const fruit = ORDER_CARDS[card].fruit;
  const stake = rules.orderStake[fruit];
  s.orderDeck = (s.orderDeck ?? ORDER_CARDS.map((_, i) => i)).filter((i) => i !== card);
  return { card, fruit, due, stake, qty: orderQty(s.players.length), ceiling: rules.orderCeiling[fruit],
    bids: s.players.map((_, i) => heldAt ? i === 0 ? heldAt : 'pass' : null),
    price: heldAt ?? null, holder: heldAt ? 0 : null, ...(heldAt ? { staked: stake } : {}), vp: 0 };
}

/** Recorded public information only. The other stalls' pieces and bids are test data. */
function dayFive(): GameState {
  let s = deal(stalls, 5, 0, ['Gopal', 'Daniel', 'Priya', 'Vijay', 'Yuki'],
    ['Ahmad', 'Hadi', 'John'], 'Grape Lorry', 'touristBus');
  setCash(s, [7, 18, 33, 12]);
  setRack(s, 0, { grape: [1], apple: [5, 5, 5] });
  setRack(s, 1, { mango: [4], watermelon: [2] });
  setRack(s, 2, { grape: [3], apple: [3] });
  setRack(s, 3, { mango: [3] });
  s.players[0].upgrades = ['ripening'];
  s.players[1].favours = s.favourDeck.splice(s.favourDeck.indexOf('fridge'), 1);
  s.players[2].upgrades = ['premium', 'coldroom'];
  s.players[3].upgrades = ['juicebar'];
  s.delivering = order(s, 'Cider Press', 5, 9);
  s.standing = order(s, 'School Canteen', 7);
  s = beginBuying(s);
  s = bidOrder(s, 1, 8);
  s = bidOrder(s, 2, 9);
  return bidOrder(s, 3, null);
}

function crowded(): GameState {
  const s = deal([...stalls, 'Pak Din', 'Ah Chen'], 4, 0,
    ['Joyce', 'Tan', 'Sarah', 'Nurul', 'Esther', 'Gopal', 'Lakshmi'],
    ['Ahmad', 'Hadi', 'John', 'Lina', 'Vijay'], 'Convoy', 'touristBus');
  setCash(s, [13, 19, 25, 15, 21, 18]);
  setRack(s, 0, { watermelon: [2], apple: [4], mango: [3], grape: [3] });
  setRack(s, 1, { apple: [5, 5], grape: [2] });
  setRack(s, 2, { mango: [4], grape: [3] });
  setRack(s, 3, { watermelon: [1] });
  setRack(s, 4, { apple: [6], grape: [3] });
  setRack(s, 5, { mango: [3, 3], apple: [4] });
  s.players[0].upgrades = ['barrow'];
  s.players[0].favours = s.favourDeck.splice(0, 2);
  s.players[1].upgrades = ['premium'];
  s.players[2].upgrades = ['coldroom', 'premium'];
  s.players[3].upgrades = ['juicebar'];
  s.players[4].upgrades = ['specialty'];
  s.players[4].specialty = 'apple';
  s.players[5].upgrades = ['ripening'];
  return beginBuying(s);
}

function deliver(key: string): GameState {
  let s = bidOrder(dayFive(), 0, 7);
  if (key === 'day5buy') return s;
  if (key !== 'short') s = buy(s, 0, 'apple', 5);
  for (const p of s.order) s = endBuyTurn(s, p);
  while (s.phase === 'stall' && activePlayer(s) > 0) s = passOffer(s, activePlayer(s));
  const target = diceOrderCard(s)!.id;
  for (let i = 0; i < 3; i++) s = placeDie(s, 0, target, 'apple', 4);
  if (key === 'day5offer') return s;
  if (key !== 'short') s = placeDie(s, 0, target, 'apple', 5);
  return passOffer(s, 0);
}

/** A single price book leaf applies to both $5 and $6 customers. */
function grapePrices(noSale: boolean): GameState {
  let s = beginBuying(deal(stalls, 1, 0, today, tomorrow, 'Watermelon Lorry'));
  if (!noSale) {
    s = buy(s, 0, 'grape', 3);
    s = buy(s, 0, 'grape', 3);
  }
  for (const p of s.order) s = endBuyTurn(s, p);
  if (noSale) return s;
  for (const c of s.firstMarket.slice(1)) s = placeDie(s, 0, c.id, 'grape', 3);
  return passOffer(s, 0);
}

/** A final-day contract-only Rush. Both tied leaders should win even with different sales and leftovers. */
function closing(): GameState {
  let s = deal(stalls, 7, 0, today, [], 'Grape Lorry', 'pasarMalam');
  setCash(s, [23, 53, 43, 30]);
  setRack(s, 0, { grape: [2, 2, 3, 3], apple: [4], mango: [4] });
  s.players[0].upgrades = ['barrow'];
  s.standing = order(s, 'School Canteen', 7, 7);
  s = beginBuying(s);
  for (const p of s.order) s = endBuyTurn(s, p);
  const target = diceOrderCard(s)!.id;
  for (const pos of [1, 1, 2, 2]) s = placeDie(s, 0, target, 'grape', pos);
  return passOffer(s, 0);
}

/** Day 1. Kiki buys earlier than Benny, so Saleh is the rival already on the table when Benny offers. */
function contest(key: string): GameState {
  let s = beginBuying(deal(['Uncle Benny', 'Saleh', 'Rosa', 'Kiki'], 1, 2,
    today, tomorrow, 'Watermelon Lorry'));
  const lakshmi = s.forecast!.id;
  const [priya, hadi] = s.queue.map((c) => c.id);
  // Cash and remaining market stock must agree with actual purchases.
  s = buy(s, 2, 'grape', 3);
  s = buy(s, 2, 'grape', 3);
  s = buy(s, 2, 'apple', 5);
  s = endBuyTurn(s, 2);
  s = buy(s, 3, 'watermelon', 2);
  s = endBuyTurn(s, 3);
  s = buy(s, 0, 'watermelon', 2);
  s = buy(s, 0, 'grape', 3);
  s = buy(s, 0, 'mango', 4);
  s = endBuyTurn(s, 0);
  s = buy(s, 1, 'grape', 3);
  s = buy(s, 1, 'apple', 5);
  s = buy(s, 1, 'apple', 5);
  s = endBuyTurn(s, 1);
  s = placeDie(s, 1, priya, 'grape', 3);
  s = placeDie(s, 1, priya, 'apple', 5);
  s = placeDie(s, 1, priya, 'apple', 5);
  s = passOffer(s, 1);
  if (key === 'offer') return s;
  s = placeDie(s, 0, lakshmi, 'watermelon', 2);
  s = placeDie(s, 0, priya, 'grape', 3);
  s = passOffer(s, 0);
  s = placeDie(s, 3, lakshmi, 'watermelon', 2);
  s = passOffer(s, 3);
  s = placeDie(s, 2, lakshmi, 'apple', 5);
  s = placeDie(s, 2, hadi, 'grape', 3);
  s = placeDie(s, 2, hadi, 'grape', 3);
  s = passOffer(s, 2);
  s = submitPrices(s, 2, { apple: 6, grape: 5 });
  s = submitPrices(s, 3, { watermelon: 5 });
  s = submitPrices(s, 1, { apple: 7, grape: 6 });
  if (key === 'price') return s;
  s = submitPrices(s, 0, { watermelon: 5, grape: 5 });
  if (key === 'rush') return s;
  s = finishReveal(s);
  while (s.phase === 'evening' && activePlayer(s) > 0) s = endEvening(s, activePlayer(s));
  return s;
}

export function tabletopFixture(key: string): GameState {
  switch (key) {
    case 'offer': case 'price': case 'rush': case 'evening': return contest(key);
    case 'buy': return beginBuying(deal(stalls, 1, 0, today, tomorrow, 'Watermelon Lorry'));
    case 'imports': return beginBuying(deal(stalls, 2, 0, today, tomorrow, 'Watermelon Lorry', 'appleImports'));
    case 'day5': return dayFive();
    case 'day5buy': case 'day5offer': case 'full': case 'short': return deliver(key);
    case 'two': return beginBuying(deal(stalls.slice(0, 2), 1, 0, today.slice(0, 2), tomorrow.slice(0, 2), 'Watermelon Lorry'));
    case 'six': return crowded();
    case 'excluded': case 'nosale': return grapePrices(key === 'nosale');
    case 'last': return closing();
    default: throw new Error(`Unknown tabletop fixture ${key}`);
  }
}
