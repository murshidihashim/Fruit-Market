# Dice Market screens

`dice-market-screens.pdf`: every Dice Market screen from opening the app to the results (version 1.44.0, phone size),
with what the player sees and can do on each, a flow map, and UX points to discuss (observations only, no changes).

Remake it:

1. `npx vite build --mode single`
2. `npx vite-node scripts/ux-flow.ts` (screens into `e2e-output/ux/`)
3. `npx vite-node scripts/ux-book.ts` (the PDF)
