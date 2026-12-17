# Dice Market screens

`dice-market-screens.pdf`: every Dice Market screen from opening the app to the results (version 1.44.0, phone size),
with what the player sees and can do on each, a flow map, and UX points to discuss (observations only, no changes).

Remake it:

1. `npx vite build --mode single`
2. `npx vite-node scripts/ux-flow.ts` (screens into `e2e-output/ux/`)
3. `npx vite-node scripts/ux-book.ts` (the PDF)

# Morning animation (event and lorry cards until Start buying)

- `morning-animation.html`: the Day 2 morning on the table (owner, 2026-12-14: "feels more like the physical game"),
  version 1.45.0, phone size. The event deck lies face down and the lorry deck face up (the rules: its next card shows
  tomorrow's supply). The event card is drawn and turned over; the lorry card comes off face up, and the deck then shows
  tomorrow's lorry. Both are the printed cards (63 x 88 mm shape), side by side in the middle, event left, lorry right,
  over a see-through dark cloth. The lorry card's row for this table's stalls is boxed and the others dimmed. Behind
  is the buying screen that follows (customers, Wholesale Market, rack). On Start buying the cloth goes and both cards go
  into the event button in the middle of the top bar; tapping that button while buying plays the morning again (a tap
  anywhere puts the cards back). The owner called this design done on 2026-12-14.
  **Replay** plays it, **Edit** changes timings and choices, **Copy my settings** copies them to send back.
  Changing the real game still needs an approved plan.
- `morning-table.mp4`: a recording of it with the start values.
- `morning-current.mp4`: how the morning plays in the game today (about 4 seconds).

Remake the HTML: `npx vite build --mode single`, then `npx vite-node scripts/morning-extract.ts`
(the editor itself is `scripts/morning-editor.html`).

# Lorry, buying and offer animation (from Start buying until your turn to offer)

- `buying-animation.html`: the Day 2 of the morning animation, just after Start buying (owner, 2026-12-15: "extract the
  animation from when fruits are being stocked to when players are buying fruit"), version 1.49.0, phone size. The
  lorry's crates go one by one from the Wholesale Market's name into the four lanes, on the buying screen from the start
  (owner, 2026-12-15: your shelf in view and the market the same size throughout; Edit can show the game's own taller
  unloading market instead); the market then opens; the first stall (Ah Chen, a computer) buys 2 green dice; then it is your turn. Tap a price to buy a
  die: it travels to your shelf and the lane, shelf and cash change; Undo puts it back. The screens are copied from the
  game; the moves between them use the game's own timings. **Replay** plays it, **Watch slowly** plays it four times
  slower, **Edit** changes timings and choices (each marked "game today" where it matches the game), **Copy my
  settings** copies them to send back. Changing the real game still needs an approved plan.
- Then (owner, 2026-12-15: "the screen shifts from buying phase to offering, that part feels abrupt as well"): after your
  purchase, **Done buying**: Uncle Benny buys (his lanes' numbers drop), then the Offer step comes, Uncle Benny places
  his dice, then it is your turn to offer. Start values: the market keeps its place while Uncle Benny buys (in the game
  it moves up), the customer cards flow over (owner, 2026-12-15: "flows nicely from the buying to offer screen"):
  the face-down walk-in turns over in its place while the market and the "Today's customers" label fade, then the cards
  rise to their Offer-step place and a tray unrolls down out of each (in the game the screen simply changes), and your rack stays where it is while you wait (in the game it drops about 60 px and comes back up on your
  turn). Edit has the game's way for each. **Play all** plays everything, your purchase and Done buying included.
- `buying-current.mp4`: how the game plays it today (about 4 seconds; Ah Chen's dice leave the market without moving).
- `offer-current.mp4`: how the game goes from Done buying to your turn to offer today.
- `buying-copy.mp4`: a recording of the copy's Play all with the start values.

Remake the HTML: `npx vite build --mode single`, then `npx vite-node scripts/buying-extract.ts`
(the editor itself is `scripts/buying-editor.html`).

# Night animation (from Continue to the evening until the next day's cards are dealt)

- `evening-animation.html`: the end of the Day 2 of the buying animation (owner, 2026-12-16: "extract the animation
  from when players click continue to the evening, until the card is drawn for the next day"), version 1.50.0, phone
  size. The customers have been served and the day is settled; Continue to the evening is tapped. Night falls: today's
  customers leave, the stalls dim and the Wholesale Market's lanes turn to ink ("Night falls · Every die drops by one").
  Every die slides one box down its lane while tomorrow's customers walk in from the Tomorrow strip; a moment to read;
  then the Day 3 morning comes at once: the cloth, the two decks, the event card drawn and turned over, the lorry card
  and this table's row on it, the morning's note, then Start buying. The screens are copied from the game; the moves
  between them use the game's own timings (`BEAT.night`, `BEAT.deal`). **Replay** plays it (tapping the copied
  Continue to the evening plays it too), **Watch slowly** plays it four times slower, **Edit** changes timings and
  choices (each start value is the game's today), **Copy my settings** copies them to send back. Changing the real game
  still needs an approved plan.
- Then (owner, 2026-12-16: "edit so the screen stays steady from evening to morning"): the start value is now
  **Steady: the night on the morning's screen**. The top bar, the Tomorrow strip, the phase line ("Night · Every die
  drops by one"), the customers' row and your rack stay where the morning has them. The settled day fades away over it;
  the night's ink lanes lie in the middle, where the morning's cloth then comes; tomorrow's customers walk from the strip
  into the places they keep in the morning; the morning's cards are dealt over the same screen. The night's list of
  stalls is left out (the day's results were on the settled screen). Edit · The screen has the game's way (the night's
  own screen, then the morning's).
- Then (owner, 2026-12-16: "change the night falls animation to use the current wholesale market, and dont need to show
  the fruits sliding downwards, just show the fruit being cleared, this market should flow naturally to the wholesale
  markets players see during the buying day"): the start value is now **Steady: the buying screen, its market cleared at
  night**, replacing the ink lanes. The night lies on the buying screen as Day 2's buying ended (top bar, Tomorrow
  strip, phase line, customers' row, Wholesale Market, buying order, rack). The settled day fades away; the market's
  pill says "Closed tonight" and the dice nobody bought lift off their crates crate by crate, each crate then reading
  ×0 and "Cleared" (the rules: the Dice Market keeps nothing overnight); tomorrow's customers walk in from the strip;
  the rack ages a day. In the morning the pill says "Opening soon", the wants and buying order are Day 3's, and the
  cards are dealt over the same screen; the empty market then waits for the lorry (`buying-animation.html`). Edit · The
  market is cleared: how (lift and fade, fade, at once), start, length, gap between crates, movement, the cleared tag.
- Built into the game (owner, 2026-12-16: "build this into the game together with the other changes and push it live";
  PLAN-164, release 1.51.0) with the start values above; `evening-current.mp4` shows the game before it.
- `evening-current.mp4`: how the game plays it today (about 7 seconds).

Remake the HTML: `npx vite build --mode single`, then `npx vite-node scripts/evening-extract.ts`
(the editor itself is `scripts/evening-editor.html`).

# Rush animation (from Lock prices until the day's standings)

- `rush-animation.html`: the rush of Day 5 (owner, 2026-12-16: "extract the animation during the rush phase, i want
  to improve this"), version 1.52.1 plus the no-stars changes waiting to be published (PLAN-169), phone size. On the
  Price step you have priced one blueberry for Rara Jenab and have three watermelons on your standing order; Lock
  prices is tapped. "Waiting for Uncle Benny, Ah Chen" while the computers price; every price is turned over (the price
  table, and each stall's dice and price under each customer); the customers are settled one at a time with a ring round
  the card (Rara Jenab buys from Ah Chen, cash only; Devi Bloom had no offers; the Hotel Chef buys a whole card from
  Uncle Benny, +1 favour card); your standing order is settled last (+$30, the $3 stake back, +1 favour card) and your
  cash counts up from $11 to $44; then the day's standings and Continue to the evening. The screens are copied from the
  game; the moves between them use the game's own timings (`DICE_RUSH` in `src/ui/game/diceRush.ts`, the result's pop,
  the cash count). **Replay** plays it (tapping the copied Lock prices plays it too; Settle all goes to the end),
  **Watch slowly** plays it four times slower, **Edit** changes timings and choices (each start value is the game's
  today; the panel shows the total time against the game's 6.6 seconds), **Copy my settings** copies them to send back.
  Choices to try: how the prices are turned over (at once, flipped together, stall by stall, one by one), how the
  offers appear, how the customer being settled stands out (ring, lift, the others dimmed), how the result arrives
  (pop, slide, fade, stamp), the losers' tags one after another, a coin flying to your cash, how the standings arrive.
  Changing the real game still needs an approved plan.
- Seen while recording: for one frame at the start of the rush (about 0.9 s after the tap) the game shows the finished
  day before the rush begins. It is a small flicker in the game today; it is not in the copy.
- Then (owner, 2026-12-16: "theres no need for the \"settling now\" text box, just lify the text box, make the speed
  even so that its easier for us humans to understand what is happening"): new start values. The "Settling now" label
  is gone; the box under the card being settled lifts (6 px, with a soft shadow), the ring stays; every customer and
  the standing order stay the same time (1.3 s each, so Devi Bloom, who had no offers, no longer flashes past). The
  rush now takes about 7.5 s against the game's 6.6 s. Edit · the label (none, shown), the customer being settled (six
  ways, the game's included), how far the box lifts, the pace (even, or the game's).
- The losing tags (why a stall's dice went back, `LOST_TAG` in `src/ui/diceSell.tsx`). In the Dice Market today a
  customer takes dice one by one from every stall (since PLAN-150): the cheapest first, then the freshest, then the
  Haggler, then the earlier buyer. So a losing stall sees Higher price (short: Dearer), Less fresh (Staler), Haggler or
  Later buyer (Later); and Too dear (Dear) when none of its dice is cheap enough for the customer. A sixth tag, Fewer
  dice (Fewer), belongs to the older rule where one stall sold the whole card (the stall offering more dice won); it
  cannot show in the Dice Market today.
- `rush-current.mp4`: how the game plays it today (about 9 seconds, from just before the tap).
- `rush-new.mp4`: `rush-animation.html` playing with the owner's start values (no label, the box lifts, even pace),
  recorded 2026-12-17 for the owner to watch on a phone (about 11 seconds).

Remake the HTML: `npx vite build --mode single`, then `npx vite-node scripts/rush-extract.ts`
(the editor itself is `scripts/rush-editor.html`).

## Rush examples: one customer buying from three stalls

Owner, 2026-12-17: "i need examples when customer buys from 3 separate stalls". Three real games (you against an Easy
and a Normal computer, the computers also choosing your prices), played in the built game (1.52.1 plus PLAN-169) and
recorded at phone size. In `rush-3stalls/`: a video of each rush (the game today) and a picture of the settled day as
the game shows it today (left) and with the owner's tray (right; see below).

| Files | Day, customer | Who sold |
|---|---|---|
| `ex-seed2.mp4`, `ex-seed2-compare.png` | Day 1, Pastry Joyce (game seed 2) | Ah Chen 2 dice and keeps the card; Uncle Benny 1 (1 back); you 1 (1 back) |
| `ex-seed1.mp4`, `ex-seed1-compare.png` | Day 5, Firefighter Osman (seed 1) | Ah Chen 2 and keeps the card; Uncle Benny 1 (3 back); you 1 (2 back) |
| `ex-seed3.mp4`, `ex-seed3-compare.png` | Day 2, Grandpa Tan (seed 3) | 1 each; Uncle Benny keeps the card; Ah Chen 1 back |

Seen: the stall keeping the card gets the SOLD box and Whole card; the other two get a small "+$" row each. A stall
that sold some dice but had others sent back gets no tag saying why its other dice went back. In these 60 games a
customer bought from all three stalls about once a game.

Then (owner, 2026-12-17: "put the "whole card", "all delivered" & "cash only no card" at the bottom of the tray, and
words should be simplified to "+1 Favour Card" and "No Favour Card"" and "only the main player is indicated "sold""):
`scripts/rush-tray-preview.js` puts the owner's tray over copies of the game's screens. Every stall that sold gets the
SOLD box (one line each when the tray is full; yours outlined). The foot of the tray says "+1 Favour Card" with the face
of the stall that gets it, or "No Favour Card". It is the start value of `rush-animation.html` (Edit · The tray brings
back the game's way) and the right half of each `-compare.png`. Planned for the game as PLAN-170 (REP-200).
