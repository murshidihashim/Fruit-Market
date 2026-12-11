# Fruit Market, physical edition: canonical rules v0.1 (PROPOSAL)

Status: **proposed, not approved**. This is the single source of truth for the physical edition from the day the
owner approves it. Until then the tabletop game in print is rules version 20 (`RULES.md`, `print/`).
Based on digital rules version 20 (live game 1.34.1). Every difference from rules 20 is listed in section 9.

## 1. The game in one breath

2 to 6 players each run a fruit stall for one market week (7 days). Every day: BUY fruit off the lorry, STOCK
your counter, PRICE in secret, then the RUSH: customers buy from the cheapest stall. Fruit is dice. Each night every
die turns down one number. At 0 it is rubbish. Most cash after day 7 wins.

## 2. Fruit dice

Each die is one piece of fruit. **The number on top is the days it has left.** Dice are turned, never rolled.

| Fruit | Die | Arrives showing | Costs at the lorry | Reading |
|---|---|---|---|---|
| Blueberry | D3 (small blue cube numbered 1 to 3 twice) | 3 | $2 | 3 Fresh, 2 Okay, 1 Soft |
| Watermelon | D4 (green eight-sided body numbered 1 to 4 twice) | 4 | $3 | 4 and 3 Fresh, 2 Okay, 1 Soft |
| Mango | D5 (yellow ten-sided body numbered 1 to 5 twice) | 5 | $4 | 5 and 4 **Green** (cannot be sold), 3 Fresh, 2 Okay, 1 Soft |
| Apple | D6 (red cube) | 6 | $3 | 6 to 3 Fresh, 2 Okay, 1 Soft |

One rule for every fruit: **3 or more is Fresh, 2 is Okay, 1 is Soft.** Mango only: 5 and 4 are Green.
A new die always arrives on its highest number.

## 3. What is on the table

- **Lorry mat** (centre): four crates (one per fruit) with the price and the arriving number, the day track
  (Monday to Sunday), spaces for today's event, today's lorry and tomorrow's lorry.
- **Customer rows**: TODAY (face up) and TOMORROW (face down: the back shows only which fruit they want).
- **Each player**: a stall board (store room and counter, 8 dice in all; cash track; the five upgrades printed
  for Advanced), a price tag card and dry-wipe pen, two cash markers, a shopkeeper card.
- Supply of dice, the bank is not needed (cash is on each board's track, starting at $10).

## 4. Set-up (target: 3 minutes)

1. Lorry mat in the middle, dice supply beside it, day marker on Monday.
2. Each player: stall board, shopkeeper card (Classic: for the picture and colour only), cash markers on $10.
3. Shuffle the customer, lorry and event decks. Classic uses the 12 events with the Classic mark, plus Calm Day.
4. Deal TODAY's customers face up: one per player (never more than five). Customers who want mango go to the
   bottom of the deck on Monday and Tuesday (no mango can be ripe yet).
5. Turn up Monday's lorry. Monday's event is always Calm Day (nothing happens).
6. Give the First Buyer token to whoever last ate fruit.

## 5. A day

### 5.1 Morning (everyone together)
1. From Tuesday: turn over today's event and read it out.
2. Unload today's lorry: its card shows how many dice of each fruit for your number of players. Put them in the
   crates on their arriving number.
3. Deal TOMORROW's customers face down (one per player, never more than five) and turn up tomorrow's lorry.
4. The poorest player takes the First Buyer token (tie: the tied player nearest clockwise from the token).

### 5.2 BUY (in turn: First Buyer, then clockwise)
Take up to **4 dice** from the lorry, pay the crate price for each, and put them in your store room without
changing the number. Your stall holds **8 dice** in all.

### 5.3 STOCK (everyone together, in the open)
Move the dice you want to sell today from your store room to your counter. Green mangoes cannot go on the
counter. Stalls are open: everyone can see every die. When you are done say "Open".

### 5.4 PRICE (everyone together, in secret)
Write one price for each kind of fruit on your counter on your price tag card and put it face down.
One price per fruit, whatever its number. No minimum.

### 5.5 RUSH
Everyone turns their price tag over together. Serve TODAY's customers left to right. For each fruit on the card:
1. The **cheapest** stall with a die the customer accepts sells first.
   - The customer card shows the lowest number they accept: **3+** (Fresh only), **2+** (Fresh or Okay) or
     **1+** (anything). They never pay more than the price on their card (plus or minus today's event).
   - The stall hands over its **lowest-numbered** die that the customer accepts, puts it on the fruit picture on
     the card and moves its cash marker up by its own price.
2. If the customer still wants more of that fruit, the same stall sells again, then the next cheapest.
3. **Tie on price:** the stall whose die shows the higher number sells first. Still tied: the stall earlier in
   today's buying order.
4. A customer who cannot get everything just leaves. Return all dice on the card to the supply.

### 5.6 Night (everyone together)
1. Dice still on the lorry go back to the supply. **The lorry leaves every night.**
2. Dice on counters go back to the store room.
3. **Turn every die on every stall down one number.** A die showing 1 goes back to the supply (spoiled).
4. TOMORROW's customers turn face up and become TODAY's. Move the day marker.

### 5.7 Out of cash
In the morning, a stall with no dice and less than $5 is topped up to $5.

## 6. End of the game

After Sunday's rush the player with the most cash wins. Fruit left over is worth nothing. A tie is a shared win.

## 7. Table sizes

- 2 to 5 players: one customer per player. 6 players: five customers, each wants one more of the fruit marked
  "+1 at 6" on the card.
- Lorry cards print a row for 2, 3, 4, 5 and 6 players.

## 8. Modes

**Classic** (section 1 to 7): no perks, no favours, no upgrades, no standing orders. 12 events.

**Advanced** (in the same box; add any or all):
- **Shopkeepers**: each player's shopkeeper card gives one perk for the whole game.
- **Favour cards**: serve a customer's whole order alone and draw one (one a day, hold three).
- **Upgrades**: on Wednesday night and Saturday night each stall may build one of the five upgrades printed on
  its board (two at most). Advanced games last 8 days (a second Monday).
- **All 20 events.**
- **Shutters** (optional): stalls are hidden behind a screen and only the number of dice on each counter is
  announced, as in the app.

**Expansion modules** (not in the first box): Standing Orders (bids and stakes), Price Drift, 10 and 14 day
games, Daily and League scenarios from the app.

## 9. Every difference from digital rules 20

| # | Rules 20 | Physical v0.1 | Why | Tested by |
|---|---|---|---|---|
| 1 | Fruit pieces slide along boxes on boards | Fruit is a die; the top number is days left | Freshness travels with the piece; no lanes; one night action | Table test |
| 2 | Okay sells for $1 less, Soft $2 less, per customer | No discount. The card says which numbers the customer accepts | Removes the three-threshold sum from every sale | Simulation C1 |
| 3 | Unsold fruit stays at the market, ages and gets cheaper | The lorry leaves every night | One price per fruit; halves the dice in the box; no market upkeep | Simulation C2 |
| 4 | Stalls are secret; only the crate count is said | Stalls are open; only prices are secret (Shutters is an Advanced option) | No screens; dice are the show; less to announce | Table test only |
| 5 | Today's walk-ins are face down while buying | TODAY is all face up; TOMORROW is all face down | One rule instead of two kinds of customer | Table test only |
| 6 | 8, 10 or 14 days | 7 days (Classic), 8 (Advanced) | 30 to 45 minutes | Simulation "days" |
| 7 | 20 events | 12 in Classic, 20 in Advanced | Each Classic event is one sentence with no arithmetic | Simulation CLASSIC |
| 8 | Tie: Favoured Trade, fresher, Haggler, earlier buyer | Tie: higher die, then earlier buyer (Advanced adds the cards) | Two steps, both visible on the table | Simulation |
| 9 | Tie on cash: most fruit sold | Shared win | Removes the Fruit sold tally | Not needed |
| 10 | Standing orders on Market Days | Expansion module | Heaviest admin in the game for one event every three days | Later |
| 11 | 30 upgrade cards | Printed on the stall board, marked with a cube | 30 fewer cards | Not needed |
| 12 | Cash track on a separate counter card | Cash track on the stall board | One board per player | Table test |

## 10. Rulings added while the rulebook was drafted

Writing the full rulebook exposed gaps. These rulings are part of v0.1 (the rulebook already follows them).

1. **Calm Day** is set aside as Monday's event and never shuffled in. Six events are drawn, Tuesday to Sunday.
2. **Mango Craze drawn on Tuesday** goes to the bottom of the event deck; draw another.
3. Mango customers are skipped when dealing Monday's and Tuesday's rows, including customers an event adds on Tuesday.
4. On the last day no TOMORROW row and no next lorry are dealt.
5. **First Buyer tie:** start at the token holder's left and go clockwise; the first tied player takes it. On Monday the
   token stays where set-up put it.
6. No loans, no trading between players, whole-dollar prices, $0 allowed.
7. **Full stall:** on your buying turn you may throw away dice for nothing to make room.
8. **Rush:** fruits on a card are served top to bottom. In a tie the dice compared are the ones each stall would hand
   over; the winner sells all it can before the other tied stall sells.
9. The customer deck reshuffles its discards when it runs out.
10. **"+1 at 6"** applies to the first fruit on the card (as rules 20).
11. **Top-up** is checked in the morning before the First Buyer token moves.
12. **Order Book is not printed on the board.** It only works with Standing Orders, which are an expansion. The board
    prints four upgrades (Fridge, Ripening Room, Juice Bar, Premium Display; Handcart to be confirmed against the
    board's 8 spaces: if kept, the board needs 10 spaces with two marked "Handcart only").
13. **The Advanced game is 8 days only when upgrades are in play**; otherwise 7.
14. Section 3 also includes six reference cards and the First Buyer token.

## 11. Open rule questions (not settled; each is a playtest or design task)

| # | Question | Why it matters | Proposed handling |
|---|---|---|---|
| Q1 | Open stalls may make secret prices too easy to work out | Biggest untested change; simulation cannot test it | Table test T1: open stalls against Shutters |
| Q2 | Lorry Breakdown is harsher now (no leftover market fruit, so nobody buys at all) | A dead day in a 7-day game; brutal on Tuesday | Test "half lorry" (halve each number, round up) against the current card; never on Tuesday |
| Q3 | Heatwave: a Green mango on 4 drops to 2 and skips Fresh | Surprising; may feel unfair | Keep and explain on the card, or change to "watermelon +$2; blueberries turn down 2" |
| Q4 | Festival, Tourist Bus and Monsoon carry table-size clauses and a cap; Tourist Bus does nothing at 5 or 6 | "One sentence, no arithmetic" is not yet true for these three | Reword or swap them out of Classic |
| Q5 | Monsoon removes customers players already saw and bought for | Feels like bad luck, not a decision | Monsoon removes from TOMORROW's row instead, or leaves Classic |
| Q6 | Seconds Lorry and Mango Windfall deliver fruit that is not at its highest number | Breaks "a new die arrives on its highest number" | Print the arriving number on those two cards as stated exceptions |
| Q7 | Gossip, Scout and Sharp Ears lose their timing now TOMORROW flips for everyone at night | Scout is a weaker Gossip | Morning or buy-step timing; redesign Scout |
| Q8 | Nest Egg's "buys first on Day 3" was tied to the Market Day | Conflicts with poorest-first | "First Buyer on Wednesday", or redesign |
| Q9 | Juice Bar is stronger with no freshness discount | Balance | Simulate once Advanced is being tuned |
| Q10 | Cash track range: totals pass $60 by Sunday | Two markers must show tens and ones clearly | Track 0 to 9 twice (tens marker, ones marker) or a 0 to 99 snake; test both in the prototype |
