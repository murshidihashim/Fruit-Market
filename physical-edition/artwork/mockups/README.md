# Physical edition: concept mockups v0.1

First-pass concept visuals for the proposed tabletop edition. **Not final art.** They follow
`physical-edition/rules/CANONICAL-RULES-v0.1.md` (a proposal, not approved) and the palette in `docs/ART-STYLE.md`.

Rebuild all eight (from the repo root): `npx vite-node physical-edition/artwork/mockups/render.ts`
Rebuild one: add part of its name, for example `... render.ts 04`. (`08` reuses `01` as the photo on the back of the box, so build `01` first.)
Each image is 2400 px wide (1200 px page at 2x).

| File | What it shows |
|---|---|
| `01-setup-4-players.png` | The whole table from above for 4 players: lorry mat (four crates with dice, day track, event card and two lorry cards), TODAY row of 4 face-up customers, TOMORROW row of 4 face-down backs, four stall boards each with dice, a face-down price tag and a shopkeeper card, the dice supply, card decks and the First Buyer token. |
| `02-player-stall.png` | One stall board close up (about B5 landscape): store room and counter (8 dice in all), cash track (tens and ones, two markers), four printed upgrades (Juice Bar $6, Handcart $6, Premium Display $5, Ripening Room $4), the "read the die" guide, with the shopkeeper card, price tag card and pen beside it. |
| `03-lorry-wholesale.png` | The lorry mat: four crates with price and arriving number, dice in them, the event card space, today's and tomorrow's lorry cards (a row for 2 to 6 players), the day track and "The lorry leaves every night". |
| `04-rush-resolution.png` | One sale in four panels: a customer wanting 3 blueberries (pays up to $5, accepts 2+), three revealed price tags ($3, $4, $5) with their dice, the dice placed on the card cheapest first, cash markers moving, and the tie rule (same price: higher die wins). |
| `05-dice-freshness.png` | The four fruit dice in every state (Fresh, Okay, Soft, Green) down to spoiled, the night action, and insets of the two alternatives: B (all standard six-sided dice) and C (custom engraved six-sided dice). |
| `06-secret-pricing.png` | The price tag card face up (filled in) and face down, the reveal with four players' tags, and the alternatives considered: price dial, number tokens, shutter screen. |
| `07-box-contents.png` | Everything in the box with counts: 110 cards in eight kinds, about 100 fruit dice (final count from testing), 6 stall boards, 1 lorry mat, 6 price tags, 6 pens, 12 + 12 cubes, First Buyer token, day marker, rulebook, quick-start sheet. |
| `08-packaging.png` | Box front (about 27 x 19 x 5 cm) with title, tagline, shopkeepers, dice, player/time/age icons, "Designed in Malaysia" mark and designer credit; long and short sides; a sketch of the back with three bullet features. |

## Existing art reused (not redrawn)

All from `docs/studio/art-drafts/cards-18/`:

- Customers: `customer-siti.svg`, `customer-farid.svg`, `customer-aisyah.svg`, `customer-kumar.svg`, `customer-grace.svg`
- Shopkeepers: `shop-rosa.svg`, `shop-benny.svg`, `shop-chen.svg`, `shop-saleh.svg`, `shop-pakdin.svg`, `shop-farah.svg`
- Event: `event-calm.svg`
- Card backs: `back-lorry.svg` (also the lorry emblem on the mat and lorry cards), `back-event.svg`, `back-shopkeeper.svg`, `back-favour.svg`
- Upgrades: `upgrade-juice-bar.svg`, `upgrade-handcart.svg`, `upgrade-premium-display.svg`, `upgrade-ripening-room.svg`
- Fruit pictures: `fruit-shapes.json` (blueberry, watermelon, apple, mango; fresh and unripe)

Fonts come from packages already installed (`node_modules/@fontsource/`: archivo-black, fredoka, alfa-slab-one, caveat).

## Drawn new for these mockups (placeholders)

- The dice (simple top-down shapes), the stall board, the lorry mat, the price tag card and its back, the pen, cubes and tokens.
- The customer card frame (the existing art is the picture only) and the customer card back (none exists yet).
- The lorry card face. Its numbers are **examples**, not the real deck.
- Rulebook, quick-start sheet, box layout and the "Designed in Malaysia" mark.
