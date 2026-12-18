// Writes docs/DICE-MARKET-RULES.txt: every rule of the Dice Market in one plain-text file, with every number read from
// the engine (DICE_RULES, the card lists, the events), so the file cannot drift from what the game does.
// Run:  npx vite-node scripts/dice-rules-text.ts        (or with check=on: fail when the file is out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ALL_EVENT_CARDS, COLOUR_NAME, DICE_CUSTOMER_CARDS, EVENT_CARDS, FARMER_CARDS, FAVOUR_COLOUR, FAVOURS, FRUIT, FRUITS, MAX_UPGRADES, UPGRADE_COLOUR,
  NO_MANGO_DAYS, ORDER_CARDS, ORDER_LEAD, STAGE_WORD, TRAITS, UPGRADES, orderQty, prefOf, stageAt, type FruitId,
} from '../src/engine/data';
import { CUSTOMER_LOOKS } from '../src/engine/data';
import { CHARMER_KEEPS, DICE_RULES, DICE_VERSION, customerCards, diceEvent, diceFavourOut, farmerCards, upgradeCost, upgradesInGame, type GameConfig } from '../src/engine/game';
import { DICE_AI } from '../src/engine/ai';
import { RULES_VERSION } from '../src/net/protocol';
import pkg from '../package.json';

/** PLAN-183: the Market Days and each one's due day, from the mode's own rules (Days 3 and 5 of 7). */
const MD = DICE_RULES.orderDays.filter((d) => d < 7).map((d) => ({ day: d, due: Math.min(d + ORDER_LEAD, 7) }));
const MD_WORDS = MD.map((m) => `Day ${m.day}`).join(' and ');

const R = DICE_RULES;
const OUT = 'docs/DICE-MARKET-RULES.txt';
const cfg = (n: number): GameConfig => ({
  players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, kind: 'ai' as const, level: 'normal' as const, avatar: 'a' })),
  days: 7, unripe: true, upgrades: true, events: true, marketDays: true, core: false, street: false, pulse: false, seed: 1, dice: true,
});
const NAME: Record<FruitId, string> = { grape: 'Grape', watermelon: 'Watermelon', apple: 'Apple', mango: 'Mango' };
const lower = (f: FruitId) => NAME[f].toLowerCase();
const byFruit = (rec: Record<FruitId, number>, money = true): string => FRUITS.map((f) => `${lower(f)} ${money ? '$' : ''}${rec[f]}`).join(', ');
const WIDTH = 100;
/** Wraps a paragraph to WIDTH, with `lead` on the first line and `indent` on the rest. */
function wrap(text: string, lead = '', indent = ' '.repeat(lead.length)): string {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = lead;
  for (const w of words) {
    if (line.length + w.length + 1 > WIDTH && line.trim()) { lines.push(line.trimEnd()); line = indent; }
    line += (line.trim() && !line.endsWith(' ') ? ' ' : '') + w;
  }
  lines.push(line.trimEnd());
  return lines.join('\n');
}
function table(head: string[], rows: (string | number)[][]): string {
  const all = [head, ...rows.map((r) => r.map(String))];
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  const fmt = (r: string[]) => r.map((c, i) => c.padEnd(w[i])).join('  ').trimEnd();
  return [fmt(head), w.map((n) => '-'.repeat(n)).join('  '), ...all.slice(1).map(fmt)].join('\n');
}
const out: string[] = [];
const h1 = (t: string) => out.push('', '='.repeat(WIDTH), t.toUpperCase(), '='.repeat(WIDTH), '');
const h2 = (t: string) => out.push('', t, '-'.repeat(t.length), '');
const p = (t: string) => out.push(wrap(t), '');
const li = (t: string, mark = '-') => out.push(wrap(t, `  ${mark} `));
const end = () => out.push('');

// ---------------------------------------------------------------------------------------------------------------
const cards = customerCards(cfg(4));
const dearest = (f: FruitId) => Math.max(...cards.flatMap((c) => c.wants.filter((w) => w.fruit === f).map((w) => w.max)));
const cheapest = (f: FruitId) => Math.min(...cards.flatMap((c) => c.wants.filter((w) => w.fruit === f).map((w) => w.max)));
const arrives = (f: FruitId) => FRUIT[f].ripe.length + (f === 'mango' ? 2 : 0);

out.push('FRUIT MARKET: DICE MARKET, THE COMPLETE RULES');
out.push(wrap(`Game version ${pkg.version} with the rules of PLAN-169 (Dice Market version ${DICE_VERSION}; the standard game's rules version stays ${RULES_VERSION}). ` +
  'Made by scripts/dice-rules-text.ts from the game\'s own code: every number and card below is what the app plays. The standard game (online, ' +
  'Daily market, Market League) has its own rules in RULES.md.'));
out.push('', 'Game design by Murshidi bin Md Hashim.');

h1('1. The game in one paragraph');
p(`2 to 6 fruit stalls compete for ${7} days. Every day each stall buys fruit at the Wholesale Market, where every piece is a die ` +
  'whose number is the days it has left. Customers come to the market wanting certain fruits; stalls put their dice on the customers they ' +
  'want to serve, then each sets one secret price per fruit. Customers buy the dice at the lowest price first. The stall that sold the most ' +
  'dice to a customer whose order is filled keeps that customer\'s card and draws a favour card. Twice a game a big standing order is put up ' +
  'for secret bidding. The stall with the most cash at the end wins.');

h1('2. Goal and end of the game');
li('The game lasts 7 days and ends after the rush and evening of Day 7.');
li('The winner is the stall with the most cash at the end of Day 7. Level on cash: the win is shared.');
li('There are no stars in this mode: customer cards and standing orders print none, and cash is never turned into stars.');
li('Dice left on your rack at the end are worth nothing. Upgrades are worth nothing at the end.');
end();

h1('3. Set-up');
li('Players: 2 to 6 stalls, people and computers in any mix (games against the computers and Pass & Play; the mode is not played online).');
li(`Every game has perks with favour cards, upgrades (${R.dailyUpgrades ? 'sold every evening from Day 1 to Day 6' : 'sold on the evenings of Day 3 and Day 6'}), and Market Days with standing orders; the set-up page has no switches for them.`);
li('Shopkeepers: each stall picks one of eight shopkeepers; each brings one perk for the whole game (section 12). No two stalls hold the same perk.');
li(`Starting cash goes by place in Day 1's buying order: ${R.seatCash.map((c, i) => `${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][i]} $${c}`).join(', ')} (Nest Egg: $${R.nestEgg} more).`);
li('Day 1\'s buying order is drawn at random.');
li(`Decks: ${cards.length} customer cards, ${FARMER_CARDS.length} lorry cards, ${EVENT_CARDS.length} event cards, ${ORDER_CARDS.length} standing-order cards, and a favour deck of ${FAVOUR_DECK_SIZE()} (section 13). Each is shuffled.`);
li('A Dice Market game sends no match record, is not counted in the stall\'s records and earns no stamps. A game left unfinished under older rules of the mode starts again.');
end();

h1('4. Fruit is dice');
p('A piece of fruit is a die on your rack. Its number is the days it has left. Every night every die drops by one; a die at 1 is gone the next morning (it spoils).');
out.push(table(['Fruit', 'Arrives showing', 'Fresh', 'Okay', 'Soft', 'Green (cannot be sold)'], FRUITS.map((f) => {
  const ripe = FRUIT[f].ripe.length;
  const nums = (stage: string) => Array.from({ length: ripe }, (_, i) => ripe - 1 - i).filter((i) => stageAt(f, i) === stage).map((i) => i + 1).join(', ') || '-';
  return [NAME[f], arrives(f), nums('fresh'), nums('okay'), nums('notso'), f === 'mango' ? `${ripe + 2}, ${ripe + 1}` : '-'];
  // (a die's number is its position counted from the Soft end, plus one)
})), '');
li('Fresh is 3 or more, Okay is 2, Soft is 1. A mango arrives Green and needs two nights before it can be sold.');
li(`A rack holds ${R.rack} dice (${R.handcartRack} with a Handcart).`);
li('Hidden racks: your rack is yours to see. The other stalls see only how many dice it holds. Everyone sees the Wholesale Market, every purchase as it is made, every stall\'s cash, perk and upgrades, and every die once it is placed on a customer. In Pass & Play the phone covers the rack of the person whose turn it is until they tap it.');
end();

h1('5. A day, step by step');
p('Morning, standing-order bid (Market Days only), buying, offer, price, rush, evening, night.');
h2('5.1 Morning');
li(`The event card is turned (from Day 2; Day 1 has none). See section 10.`, '1.');
li(`On a Market Day (${MD_WORDS}) the standing order is turned (section 9).`, '2.');
li(`Health Inspector days: $${R.inspectorFine} for each Soft die on your rack, never more than your cash.`, '3.');
li(`Top-up: from Day 2, a stall with less than $${R.topUp} is brought up to $${R.topUp}. A stake standing on an order counts as cash it has.`, '4.');
li('The lorry unloads at the Wholesale Market (section 6).', '5.');
li(`Buying order: from Day 2 the stall with the least cash in hand buys first (a stake on an order is not in hand) and the others follow round the table. Nest Egg buys first on Day 3; a Priority card played the evening before goes ahead of both.`, '6.');
end();
h2('5.2 Buying');
li(`In buying order each stall takes one whole turn and may buy up to ${R.buy} dice (${R.handcartBuy} with a Handcart, 1 more with Big Basket) while it has rack space and cash.`);
li('Everything bought is public. Fruit nobody buys is taken away at night: each morning the market holds only that day\'s lorry load (exception: Lorry Breakdown).');
li(`Today's walk-in customers lie face down while stalls buy. A card back shows which fruits the card wants, not how many, how fresh or the price. They turn face up when buying ends. A walk-in you were shown (Sharp Ears, Gossip, Scout) stays face up for you.`);
li('Favour cards Free Fruit, Fridge and Scout are played in your buying turn.');
end();
h2('5.3 Offer');
li('Each stall takes ONE turn, in reverse buying order: today\'s last buyer first, the first buyer last.');
li('In its turn a stall places every die it wants to offer, on as many customers as it likes, then says it is Done. Until then it may take back the die it placed last (and the one before that, and so on). Once Done, its dice stay where they are, and each serves that customer only.');
li('A die must be ripe and of a freshness the customer takes; a stall can never place more dice of a fruit than the customer wants. A stall with no die it could place is done by itself.');
li('Several stalls may offer to the same customer, and a stall may offer to several customers. Every placement is public: a placed die shows its fruit and number to all. A placed die is still its stall\'s own until sold.');
end();
h2('5.4 Price');
li('Every stall with at least one die placed sets, in secret, ONE whole-dollar price for each fruit kind it placed today, and for no other. The same price holds for every customer it offered that fruit to.');
li(`A price is at least $${R.minAsk} and at most the highest price, among the customers it placed that fruit on, that a card pays today for one die of it (the event's change included; a guest's price is fixed).`);
li('When every price is in, all are turned over together. No changes after that.');
li('Too pricey: a customer never pays more than their own card\'s price for a die. A stall\'s dice of a fruit priced above what a customer pays are not bought by that customer and go back to the rack.');
end();
h2('5.5 Rush');
li('The customers are settled one at a time, in row order (the regular, the walk-ins in the order they were drawn, then a guest; a standing order due today last).');
li('For each fruit on the card the customer takes as many dice as it wants from ALL eligible dice placed on it, whichever stall placed them, in this order:');
li('the lowest price (the cheapest);', '   1.');
li(R.hagglerFirst ? 'the Haggler perk;' : 'the highest number (the freshest);', '   2.');
li(R.hagglerFirst ? 'the highest number (the freshest);' : 'the Haggler perk;', '   3.');
li('the earlier place in today\'s buying order.', '   4.');
li('Each die bought leaves its stall\'s rack and pays that stall its own price. Juice Bar: +$' + R.juiceTip + ' for each Okay or Soft die sold. Premium Display: +$' + R.premiumAsk + ' for the first Fresh die each customer buys from you (never from a guest). Both are paid on top and are not part of the price the customer compares.');
li('Every die not bought goes back to its stall\'s rack (and still ages tonight).');
li('The card: if the dice bought fill every piece on the card, the stall that sold the MOST dice to that customer keeps the card and draws 1 favour card (and the Tip Jar tip). Level on dice sold: the higher total of the numbers on the dice it sold; then the lower total it was paid; then the LATER place in today\'s buying order.');
li('A card not filled in full pays cash for each die sold and nothing more; it is discarded.');
end();
p('Example. A customer wants 3 watermelons and pays up to $7 for each. Rosa (first buyer) placed two 3s and priced watermelons $6; Raj placed a 3 at $5; Kiki placed two 2s at $4. The customer takes Kiki\'s two 2s (the cheapest), then Raj\'s 3. Kiki is paid $8, Raj $5; Rosa\'s dice go back. Kiki sold the most, so she keeps the card and draws a favour card.');
h2('5.6 Evening and night');
li(`Evening: play evening favour cards (Gossip, Priority). ${R.dailyUpgrades ? 'Every evening from Day 1 to Day 6' : 'On the evenings of Day 3 and Day 6'} each stall may build one upgrade (section 11). Shade Cloth names tonight's fruit. Sharp Ears looks at tomorrow's walk-ins.`);
li('Night: every die drops by one (Heatwave: two; Monsoon: none). Green mangoes ripen after two nights (one with a Ripening Room). Dice at the market are taken away.');
li('Pasar Malam nights: after the rush the night hawker pays $' + R.hawker + ' for ONE die of each fruit a stall offered today and did not sell (its oldest).');
end();

h1('6. The Wholesale Market and the lorries');
p(`${R.harvestOnCard ? `Each day's lorry brings the dice its card shows for the number of stalls: the card's own load ${R.supplyMult === 1 ? '' : `times ${R.supplyMult}, `}and ${byFruit(R.supplyShift, false).replace(/(\w+) (\d+)/g, '$2 more $1')}, the numbers in the table below (a fruit the lorry does not carry stays away). An event's extra dice add to that number; Bad Harvest and the events that halve one fruit halve it (round up), after the extra dice (PLAN-175).` : `Each day's lorry brings the load printed on its card for the number of stalls, as the day's event changes it, ${R.supplyMult === 1 ? '' : `times ${R.supplyMult}, `}and ${byFruit(R.supplyShift, false).replace(/(\w+) (\d+)/g, '$2 more $1')} (a fruit the lorry does not carry stays away).`} Dice arrive at the freshest number; the Seconds Lorry brings Okay dice; a mango is bought Green. Exceptions: on a Lorry Breakdown yesterday's unsold dice are still there, one step older; a Mango Windfall's extra mangoes arrive ripe.`);
p('What a die costs (an event may add or take off $1; a Bargain Hunter\'s first die of the day costs $1 less; never below $' + R.minCost + '):');
out.push(table(['Fruit', 'Fresh', 'Okay', 'Soft', 'Green'], FRUITS.map((f) => [NAME[f], `$${R.cost[f].fresh}`, `$${R.cost[f].okay}`, `$${R.cost[f].notso}`, f === 'mango' ? `$${R.cost[f].unripe}` : '-'])), '');
p('The lorry cards, as a Dice Market unloads them with no event (grape/watermelon/apple/mango, by number of stalls):');
const load = (f: FruitId, printed: number) => (printed > 0 ? Math.ceil(printed * R.supplyMult) + R.supplyShift[f] : 0);
out.push(table(['Lorry', '2 stalls', '3 stalls', '4 stalls', '5 stalls', '6 stalls'], farmerCards(cfg(4)).map((c) => [
  c.name + (c.okay ? ' (Okay dice)' : ''),
  ...[2, 3, 4, 5, 6].map((n) => FRUITS.map((f) => load(f, c.table[n as 2][f])).join('/')),
])), '');
p('Tomorrow\'s lorry is shown the evening before.');

h1('7. Customers');
li(`Customers a day, before events: ${[2, 3, 4, 5, 6].map((n) => `${n - (n >= R.fewerFrom ? R.fewerCustomers : 0)} at ${n} stalls`).join(', ')} (one for each stall, ${R.fewerCustomers} fewer from ${R.fewerFrom} stalls). One is the regular, shown the day before; the others are walk-ins.`);
li(`Events add or remove walk-ins scaled per 3 stalls (round up). The row never holds more than the number of stalls plus ${R.rowExtra}; a guest joins the end even then.`);
li(`The first ${NO_MANGO_DAYS} days have no customer who wants a mango (every mango arrives Green).`);
li('Freshness: Premium customers take Fresh dice only; Everyday take Fresh or Okay; Bargain take any die.');
li(`Prices: every card pays the mode's own price for each die (grape $${cheapest('grape')} to $${dearest('grape')}, watermelon $${cheapest('watermelon')} to $${dearest('watermelon')}, apple $${cheapest('apple')} to $${dearest('apple')}, mango $${cheapest('mango')} to $${dearest('mango')}). A guest pays a fixed ${byFruit(R.guestPay)} for each die.`);
li('A card a stall has won never comes back; the others are shuffled again when the deck runs out. If no card is left, the day has fewer customers.');
end();
p(`The ${cards.length} customer cards (card name as the player sees it, then the code name; price per die in this mode):`);
const tiers = { premium: 'Premium (Fresh only)', everyday: 'Everyday (Fresh/Okay)', bargain: 'Bargain (any)' } as const;
out.push(table(['Customer', 'Code', 'Wants', 'Freshness'], DICE_CUSTOMER_CARDS.map((c, i) => [
  CUSTOMER_LOOKS[c.name]?.title ?? c.name, c.name,
  cards[i].wants.map((w) => `${w.qty} ${lower(w.fruit)} at $${w.max}`).join(' + '),
  tiers[cards[i].pref ?? prefOf(c.name)],
])), '');

h1('8. Who buys first, and other ties');
li('Buying order: section 5.1, step 6.');
li(`A die in the rush: lowest price, then ${R.hagglerFirst ? 'Haggler, then highest number' : 'highest number, then Haggler'}, then earlier buyer (section 5.5).`);
li('A customer card: most dice sold, then higher total of numbers sold, then lower total paid, then the LATER buyer.');
li('A standing-order bid: the stall with less cash, then the earlier buyer.');
li('The game: most cash at the end of Day 7, then shared.');
end();

h1('9. Market Days and standing orders');
li(`${MD_WORDS} are Market Days; the lorry still comes. In the morning the next card of the order deck (${ORDER_CARDS.length} cards: 2 for each fruit) is turned over.`);
li(`It wants dice of one fruit, Fresh or Okay: ${[2, 3, 4, 5, 6].map((n) => `${orderQty(n)} at ${n} stalls`).join(', ')}.`);
li(`It is due ${ORDER_LEAD} days later, or on the last day if that comes first: ${MD.map((m) => `Day ${m.day}'s order is due on Day ${m.due}`).join(', ')}.`);
// PLAN-183: Day 3's order is due on Day 5, the morning Day 5's is turned over.
const OVERLAP = MD.find((m) => MD.some((x) => x.due === m.day));
if (OVERLAP) li(`On Day ${OVERLAP.day} two orders stand at once: the one turned over on Day ${OVERLAP.day - ORDER_LEAD} is delivered that day (its holder alone, as below), and the new one is bid for that morning. A stall may hold both; both stakes count as its cash at the top-up.`);
// PLAN-183: a mango order only on the days its printed card names ("Day 3 only").
const NO_MANGO = MD.filter((m) => m.due - m.day < ORDER_LEAD || !DICE_RULES.mangoOrderDays.includes(m.day));
li(`A mango order is passed over (put under the deck, the next card turned) ${NO_MANGO.length ? `on ${NO_MANGO.map((m) => `Day ${m.day}`).join(' and ')} (the mango orders are printed "Day 3 only"), and ` : ''}whenever today's lorry brings fewer mangoes than the order wants.`);
end();
out.push(table(['Order', 'Cards', 'Highest bid a die', 'Dearest customer card', 'Stake'], FRUITS.map((f) => [
  NAME[f], ORDER_CARDS.filter((o) => o.fruit === f).map((o) => o.name).join(', '), `$${R.orderCeiling[f]}`, `$${dearest(f)}`, `$${R.orderStake[f]}`,
])), '');
p(`The highest bid is $3 above the dearest customer card for the fruit (and above a guest), so winning an order can pay more for a die than any customer (PLAN-153).`);
li('Bid: before anyone buys, every stall with the stake in cash names in secret a whole-dollar price for one die, from $1 to the highest bid, or passes. A stall without the stake has passed (cash is public). Who is bidding and who has passed is public; prices are secret. A stall may change its bid while another is still deciding.');
li('The lowest bid wins. Level bids: the stall with less cash, then the earlier place in today\'s buying order. The winner puts the stake down at once. Then every bid is shown. If nobody bids, the order is gone.');
li('Deliver: on the due day the order is one more card at the end of the row, extra to the customers. Only its holder may place dice on it, in its Offer turn: ripe Fresh or Okay dice of its fruit, never more than it wants. Order dice get no price in the Price step and no rival can take the order.');
li(`Settle (after the last customer): each die delivered is paid the winning bid, whatever the day's event; no Juice Bar tip and no Premium Display bonus. Every die the order wanted: the stake comes back and the holder draws ${R.orderFavours} favour card (no Tip Jar). Fewer, or none: cash for the dice delivered, no favour card, and the stake is lost.`);
end();

h1('10. Event cards');
const deck = R.events40 ? ALL_EVENT_CARDS.map((e) => diceEvent(R, e)) : EVENT_CARDS;
p(`One event a day from Day 2. All ${deck.length} are in the deck, one of each${R.events40 ? ': six for each fruit and sixteen for the whole market' : ''}. Each plays as printed, for dice, with these Dice Market rules:`);
li('Lorry Breakdown: no lorry. The dice nobody bought yesterday are still at the market, one step older, at that freshness\'s price.');
li(`Price Controls: every customer card pays $${R.priceControls} less for each die today (never below $1; not a guest, not an order).`);
li(`Health Inspector: before buying, $${R.inspectorFine} for each Soft die on the rack, never more than the stall's cash. Never on the last day.`);
li(`The ${deck.filter((e) => e.extra).length} guests pay the guest prices of section 7. No price a customer pays for a die, and no price at the Wholesale Market, falls below $1.`);
li(`Pasar Malam: after the rush the night hawker pays $${R.hawker} for ONE die of each fruit a stall offered today and did not sell (its oldest).`);
li(R.events40
  ? 'A card printed with days (Only from Day 3, Only on Days 2 to 5) drawn on another day goes under the deck, and the next card is turned over. So does the Health Inspector on the last day. Lorry changes count the dice the lorry brings: half is rounded up, and a fruit the lorry brings never falls below 1 die.'
  : 'Walk-in changes are per 3 stalls, rounded up. Mango Craze is never Day 2\'s event.');
end();
const DICE_EVENT_TEXT: Partial<Record<string, string>> = {
  strike: 'No lorry today. The dice nobody bought yesterday are still at the market, one step older.',
  pasarMalam: `After the rush, the night hawker pays $${R.hawker} for ONE die of each fruit a stall offered today and did not sell (its oldest).`,
  priceControls: `Every customer card pays $${R.priceControls} less for each die today (never below $1; not a guest, not an order).`,
  inspector: `Before buying, pay $${R.inspectorFine} for each Soft die on your rack (never more than your cash). Never on the last day.`,
  ...(R.events40 ? {
    mangoCraze: 'Customers pay $1 more for each mango. Guest: the Influencer. Only from Day 3.',
    mangoWindfall: 'The lorry brings 1 extra ripe mango for every 2 stalls (round up). Customers pay $2 less for each mango (never below $1). Only from Day 3.',
    blight: 'The lorry brings half the apples on its card (round up). Customers pay $1 more for each apple.',
    festival: 'Every customer pays $1 more for each die. Add 1 walk-in. The row still holds 5 customers at most.',
    touristBus: 'Add 2 walk-ins (1 at 2 stalls). The row still holds 5 customers at most.',
    monsoon: 'Remove 1 walk-in (2 at 5 or 6 stalls).',
  } : {}),
};
for (const e of deck) {
  let text = DICE_EVENT_TEXT[e.id] ?? e.text;
  if (e.extra) {
    const g = e.extra;
    const pref = g.pref ?? prefOf(g.name);
    const fresh = pref === 'premium' ? 'Fresh only' : pref === 'bargain' ? 'any ripe die' : 'Fresh or Okay';
    const when = / Only (from|on) Days? [^.]*\.$/.exec(text)?.[0] ?? '';
    text = text.replace(/Guest:.*$/, `Guest: the ${g.name} wants ${g.wants.map((w) => `${w.qty} ${lower(w.fruit)}${w.qty > 1 ? (w.fruit === 'mango' ? 'es' : 's') : ''}`).join(', ')}, ${fresh}, and pays ${g.wants.map((w) => `$${R.guestPay[w.fruit]} ${w.fruit === 'apple' ? 'an' : 'a'} ${lower(w.fruit)}`).join(', ')}.${when}`);
  }
  text = text.replace(/The row still holds 5 customers at most\./, `The row still holds at most the number of stalls plus ${R.rowExtra}.`).replace(/pieces?/g, (m) => (m === 'piece' ? 'die' : 'dice')).replace(/grapes/g, 'grapes');
  out.push(wrap(text, `  ${e.icon} ${e.title}: `, '      '));
}
end();

h1('11. Upgrades');
const ups = upgradesInGame(cfg(4));
li(`${R.dailyUpgrades ? 'Built in the evening, one an evening, on every evening but the last' : 'Built on the evening of Day 3 and of Day 6 (one an evening)'}, paid from cash. Each can be built once; a stall has room for ${MAX_UPGRADES}.`);
li(`In this mode: ${ups.map((u) => UPGRADES[u].title).join(', ')}. The Order Book is out.`);
// PLAN-182: three colours, two upgrades each; a payoff line counts for a stall that owns both of its colour.
if (R.colours) li(`Each upgrade has a colour: ${(['fresh', 'bulk', 'special'] as const).map((c) => `${COLOUR_NAME[c]} (${ups.filter((u) => UPGRADE_COLOUR[u] === c).map((u) => UPGRADES[u].title).join(', ')})`).join('; ')}. A stall that owns both of a colour gets the payoff line printed on the second (Fresh and Bulk have one).`);
end();
const upText: Record<string, string> = {
  juicebar: R.colours
    ? `+$${R.juiceTip} on top of your price for each die a Bargain customer buys from you, and for each Okay or Soft die anyone else (a guest included) buys. Each night up to 2 of your dice that would spoil become juice: $2 each. Payoff line, with a Handcart: up to ${R.juiceCartCap}.`
    : `+$${R.juiceTip} on top of your price for each Okay or Soft die a customer or guest buys from you. Each night up to 2 of your dice that would spoil become juice: $2 each.`,
  barrow: `Buy up to ${R.handcartBuy} dice a day. Your rack holds ${R.handcartRack}.`,
  premium: `When you win a customer, $${R.premiumAsk} extra for the FIRST Fresh die they buy from you (never from a guest). Paid on top, not part of the price compared.${R.colours ? ' Payoff line, with a Cold Room: for every Fresh die.' : ''}`,
  ripening: UPGRADES.ripening.text.replace(/pieces/g, 'dice'),
  coldroom: `Each night up to ${R.coldCap} of your dice showing 3 don't drop (they stay Fresh): mango first, then watermelon, apple, grape. A die the Shade Cloth already keeps is not counted again.`,
  specialty: `When you build it, name a fruit (a computer names the fruit it holds most ripe dice of). +$${R.specialtyTip} on top of your price for each die of that fruit a customer or guest buys from you.`,
};
for (const u of ups) li(`${UPGRADES[u].title} ($${upgradeCost(cfg(4), u)})${R.colours && UPGRADE_COLOUR[u] ? `, ${COLOUR_NAME[UPGRADE_COLOUR[u]!]}` : ''}: ${upText[u]}`);
li('No upgrade and no favour card pays on a standing order.');
end();

h1('12. Shopkeepers and perks');
const KEEPER: Record<string, string> = { haggler: 'Rosa', basket: 'Uncle Benny', bargain: 'Raj', charmer: 'Ah Chen', favourite: 'Kiki', nestegg: 'Saleh', keeper: 'Pak Din', earful: 'Farah' };
const perk: Record<string, string> = {
  haggler: R.hagglerFirst ? 'At a level price the customer buys your dice first, before freshness is compared (the second step of the rush order).' : 'Wins the third tie-break in the rush: a level price and a level number.',
  basket: 'Buy 1 extra die each day.',
  bargain: 'Your first die each day costs $1 less (never below $1).',
  charmer: `Start with ${R.charmerStart} favour card${R.charmerStart === 1 ? '' : 's'}.${R.charmerPick > 1 ? ` Whenever you earn a favour card (a customer card kept, a standing order delivered in full), draw ${R.charmerPick} and keep one; the other${R.charmerPick > 2 ? 's go' : ' goes'} under the deck. A person chooses in the evening (Lights out without choosing keeps the first of ${CHARMER_KEEPS.filter((f) => !diceFavourOut(R).includes(f)).map((f) => FAVOURS[f].title).join(', ')} that was drawn); a computer keeps by that order at once, and so does everyone on the last day.` : ''}`,
  favourite: `$${R.tipJar} for each whole customer card you fill (keep).`,
  nestegg: `Start with $${R.nestEgg} more. Buy first on Day 3 (a Priority card goes ahead).`,
  keeper: R.shadeCap > 0 ? `Each night, name 1 fruit. Up to ${R.shadeCap} of your ripe dice of it, the oldest first, don't drop that night (a Heatwave included). Your other dice of it drop and your green mangoes ripen as usual.` : TRAITS.keeper.text.replace('pieces', 'dice'),
  earful: `Each evening, look at TWO of tomorrow's walk-ins (the first two not yet seen). Once a day, a walk-in you have seen tips you $${R.sharpEars.more} when you sell to them ($${R.sharpEars.two} at 2 stalls).`,
};
for (const t of Object.keys(TRAITS)) li(`${KEEPER[t]}, ${TRAITS[t as keyof typeof TRAITS].title}: ${perk[t]}`);
end();

h1('13. Favour cards');
const outCards = diceFavourOut(R);
li(`A deck of ${FAVOUR_DECK_SIZE()}: 2 each of ${Object.values(FAVOURS).filter((f) => !outCards.includes(f.id)).map((f) => f.title).join(', ')}. ${outCards.map((f) => FAVOURS[f].title).join(', ')} ${outCards.length === 1 ? 'is' : 'are'} out of this mode.`);
li(`Draw 1 when you keep a whole customer card, and ${R.orderFavours} when you deliver a standing order in full. There is no daily limit and no hand limit.`);
li('When the favour deck runs out, the played cards (those not in any hand) are shuffled back in.');
li('A hand is secret: the other stalls see how many cards a stall holds and that it drew one, never which, until a card is played.');
end();
const when: Record<string, string> = { buy: 'Your buying turn', evening: 'Evening', tie: 'After prices' };
// PLAN-182: with colours, each card's colour and its bonus line (for a stall that owns an upgrade of that colour).
const BONUS: Record<string, string> = {
  fridge: 'tonight none of your ripe dice drop either.',
  taste: 'every Fresh die pays the $1, not only the first.',
  freeFruit: 'take 2 dice of the same fruit (the second from the same place, else the freshest there is).',
  priority: 'you may also buy 1 more die tomorrow.',
  gossip: 'tomorrow morning you also see the walk-ins drawn for the day after (the next face-up customer is drawn first and everyone sees it).',
  ripe: 'first take 1 Green mango from the market, free (not one of your buys); it ripens with the rest.',
};
for (const f of Object.values(FAVOURS).filter((x) => !outCards.includes(x.id))) {
  const c = R.colours ? FAVOUR_COLOUR[f.id] : undefined;
  li(`${f.title} (${when[f.when].toLowerCase()}${c ? `, ${COLOUR_NAME[c]}` : ''}): ${f.text.replace(/pieces?/g, (m) => (m === 'piece' ? 'die' : 'dice')).replace(/shelf/g, 'rack')}${c && BONUS[f.id] ? ` Bonus line, with a ${COLOUR_NAME[c]} upgrade: ${BONUS[f.id]}` : ''}`);
}
end();

h1('14. The computer players');
p('Every level sees exactly the same public things a person sees; no level reads a hidden card or price. They differ in how well they use it:');
li(`Easy: buys for today's customers only; reads a card back as an average card; prices between 60% and 100% of the most it may ask when contested; bids for an order only when the bid leaves it a $${DICE_AI.orderMargin.easy} margin.`);
li(`Normal: also buys for tomorrow's regular; reads a card back from the cards still in the deck; counts rivals' dice; knows the most dice wins a card; bids for an order with a $${DICE_AI.orderMargin.normal} margin when at least ${DICE_AI.orderConf.normal * 100}% sure of delivering.`);
li(`Hard: everything Normal does, and also buys spare dice for later days (a Green mango for the cards two days out, a die likely to be wanted tomorrow), reads tomorrow's card backs, and weighs each price against what each rival is likely to ask.`);
li('Measured, 3 stalls with one of each level, 300 games: Hard won 54.5%, Normal 33.2%, Easy 12.3%.');
end();

h1('15. Numbers at a glance');
out.push(table(['Setting', 'Value'], [
  ['Days', 7],
  ['Starting cash by Day 1 buying place', R.seatCash.map((c) => `$${c}`).join(', ')],
  ['Morning top-up', `to $${R.topUp}`],
  ['Dice bought a day', `${R.buy} (Handcart ${R.handcartBuy}, Big Basket +1)`],
  ['Rack', `${R.rack} (Handcart ${R.handcartRack})`],
  ['Customers a day', `one a stall, ${R.fewerCustomers} fewer from ${R.fewerFrom} stalls; row at most stalls + ${R.rowExtra}`],
  ['Lowest price', `$${R.minAsk}`],
  ['Guest prices', byFruit(R.guestPay)],
  ['Standing order highest bid', byFruit(R.orderCeiling)],
  ['Standing order stake', byFruit(R.orderStake)],
  ['Lorry extra dice', byFruit(R.supplyShift, false)],
  ['Juice Bar tip / Tip Jar / Pasar Malam hawker', `$${R.juiceTip} / $${R.tipJar} / $${R.hawker}`],
]), '');

function FAVOUR_DECK_SIZE(): number {
  return Object.keys(FAVOURS).filter((f) => !diceFavourOut(R).includes(f as keyof typeof FAVOURS)).length * 2;
}

const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trimStart() + '\n';
if (process.argv.includes('check=on')) {
  const now = readFileSync(OUT, 'utf8');
  if (now !== text) { console.error(`${OUT} is out of date: run npx vite-node scripts/dice-rules-text.ts`); process.exit(1); }
  console.log(`${OUT} is up to date.`);
} else {
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT} (${text.split('\n').length} lines).`);
}
void STAGE_WORD;
