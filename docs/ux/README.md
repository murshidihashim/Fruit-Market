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
