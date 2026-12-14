# Dice Market screens

`dice-market-screens.pdf`: every Dice Market screen from opening the app to the results (version 1.44.0, phone size),
with what the player sees and can do on each, a flow map, and UX points to discuss (observations only, no changes).

Remake it:

1. `npx vite build --mode single`
2. `npx vite-node scripts/ux-flow.ts` (screens into `e2e-output/ux/`)
3. `npx vite-node scripts/ux-book.ts` (the PDF)

# Morning animation (event and lorry cards until Start buying)

- `morning-animation.html`: the Day 2 morning screen copied out of the game (version 1.45.0, phone size), with its
  animation rebuilt so it can be changed. Open it in a browser; **Replay** plays it, **Edit** opens the settings
  (timings, how the event and lorry cards arrive, when Start buying appears). Each setting starts at the game's own value.
  **Copy my settings** copies the changes to send back. Changing the real game still needs an approved plan.
- Table view (owner, 2026-12-14, "feels more like the physical game"), the file's start view: the event and lorry decks
  as piles, the day's two printed cards (real 63 x 88 mm shape) dealt to the middle side by side over a see-through dark
  cloth, event left and lorry right; the lorry card's row for this table's stalls is boxed and the others dimmed; on
  Start buying the cloth goes and the cards drop into the morning panel. "Look" switches back to the game as it is today.
- `morning-table.mp4`: a recording of the table view with its start values.
- `morning-current.mp4`: a recording of how the morning plays in the game today (about 4 seconds).

Remake the HTML: `npx vite build --mode single`, then `npx vite-node scripts/morning-extract.ts`
(the editor itself is `scripts/morning-editor.html`).
