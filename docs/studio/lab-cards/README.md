# Lab: customer cards (REP-158)

A what-if, not part of the game. One stall wins a whole customer instead of customers buying piece by piece.

- `cards.patch`: the change to a copy of `src/engine` (commit 97b9cb6, rules 20): the rule itself (`serveCard` in `game.ts`), the counters, and a computer buyer that shops for whole cards (`cardPurchase` in `ai.ts`).
- `sim.ts`: plays all-computer games under three rule sets and prints the table in `results-300.txt`.
- `peek.ts`: prints one 3-stall game day by day (`-- cards faceup 7`).

To run again from the repo root:

```
cp -r src/engine docs/studio/lab-cards/engine
patch -p0 < docs/studio/lab-cards/cards.patch
npx vite-node docs/studio/lab-cards/sim.ts -- 300
```
