# First playable prototype (Phase 2 plan, not started)

Goal: one copy that plays the canonical rules v0.1, for under RM400, in two weeks. It is a test tool, not a product.

| Part | How | Est. cost |
|---|---|---|
| Fruit dice | About 100 stock six-sided dice in four colours (12 to 16 mm). Blue starts on 3, green on 4, yellow on 5, red on 6. This is option B standing in for the shaped dice | RM40 to 100 (no local price found; check Shopee) |
| Shaped dice sample | One small retail set to compare in test T1: 10 x D3 cubes, 10 x eight-sided, 10 x ten-sided | RM60 to 150 imported (retail prices in the desk research) |
| Cards (110) | Generated from game data with the die-number strip, printed on A4 paper, cut, slipped into sleeves in front of spare playing cards | RM40 to 60 (paper, 110 sleeves) |
| Stall boards (6) and lorry mat | A4 colour prints, laminated | RM30 |
| Price tags (6) | Laminated card and 6 fine dry-wipe pens | RM25 |
| Cash markers, upgrade markers, tokens | 26 small cubes or buttons | RM10 |
| Box | Any box | RM0 |

## Work needed before it can be printed (all inside `physical-edition/`, none in the live game)
1. A generator for the physical card set that reads `src/engine/data.ts` and applies the physical wording
   (die numbers, Classic mark, Calm Day). The app's card components can be reused as `scripts/print-cards.ts` does.
2. Stall board and lorry mat print files from the mockups.
3. The rulebook draft laid out on 8 A5 pages.

These are build tasks. They start only after the owner approves the direction (Gate 1).
