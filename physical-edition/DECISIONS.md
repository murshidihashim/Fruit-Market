# Physical edition: design decision log

One line per decision. Status is the owner's: **proposed**, approved, rejected, superseded. Nothing below is
approved yet. A change of mind is a new line, never an edit. Evidence is named so it can be checked.

| ID | Date | Decision (proposed) | Why | Evidence | Status |
|---|---|---|---|---|---|
| PE-001 | 2026-12-10 | The physical edition is its own product line in `physical-edition/`. The rules 20 table set in `print/` is kept as history and not edited | Two rule sets must not be mixed | Asset inventory | proposed |
| PE-002 | 2026-12-10 | Fruit pieces are dice turned by hand; the top number is days left. Blueberry 3, watermelon 4, mango 5 (5 and 4 Green), apple 6 | The app's fruit lives are already 3, 4, 5 and 6 (rules 14), so no rebalance is needed | `src/engine/data.ts`; RULES.md | proposed |
| PE-003 | 2026-12-10 | Dice bodies: option A+ (cube 1 to 3 twice, eight-sided 1 to 4 twice, ten-sided 1 to 5 twice, cube 1 to 6). Prototype and fallback: option B (stock six-sided dice). Option C (engraved fruit dice) only if quotations show it costs the same as A+ | Keeps the shaped-dice idea without the pyramid D4 and without rare true D3 and D5 bodies | Desk research section 1; test T1 | proposed |
| PE-004 | 2026-12-10 | One reading for every die: 3 or more Fresh, 2 Okay, 1 Soft; mango 5 and 4 Green | One sentence to teach | Canonical rules section 2 | proposed |
| PE-005 | 2026-12-10 | No price discount for older fruit. The customer card shows the lowest number accepted (3+, 2+, 1+) | Removes three sums from every sale; computers' results barely move | Simulation C0 vs C1 | proposed |
| PE-006 | 2026-12-10 | The lorry leaves every night: unsold wholesale fruit returns to the supply | One price per fruit, no market upkeep, about half the dice | Simulation C1 vs C2; dice suite | proposed |
| PE-007 | 2026-12-10 | Classic: open stalls, secret prices. Shutters (hidden stalls) is an Advanced option | No screens; matches the owner's design principles of 8 Nov; dice stay visible | Not simulated; test T2 | proposed |
| PE-008 | 2026-12-10 | Classic: today's customers face up, tomorrow's face down | One rule instead of regular and walk-in | Not simulated; test T3 | proposed |
| PE-009 | 2026-12-10 | Classic lasts 7 days (Monday to Sunday); Advanced 8 | 30 to 45 minutes | Simulation "days"; test T7 | proposed |
| PE-010 | 2026-12-10 | Three experiences: Classic (core), Advanced (shopkeepers, favours, upgrades, 20 events, shutters) in one box; Standing Orders and long games as expansion modules | Removes admin, keeps depth | Mechanic audit | proposed |
| PE-011 | 2026-12-10 | 110 cards. Upgrades are printed on the stall board; standing orders leave the box; Calm Day becomes a card | Two print sheets instead of three | Card list | proposed |
| PE-012 | 2026-12-10 | Cash is a track on the stall board; coins are tested as an alternative | No change-making | Test T4 | proposed |
| PE-013 | 2026-12-10 | Prices are written on a dry-wipe price tag card and flipped. Dials are a later upgrade for runs of 1,000 or more | Cheapest thing that works; no assembly | Test T5 | proposed |
| PE-014 | 2026-12-10 | Tie on price: higher die, then earlier in the buying order. Tie on cash at the end: shared win | Both visible on the table; no Fruit sold tally | Simulation tie rates | proposed |
| PE-015 | 2026-12-10 | No factory order before blind tests pass and paid pre-orders cover 40% of the run | Lowest-risk path | Financial model | proposed |
| PE-016 | 2026-12-11 | Owner's choice for the digital trial (Dice Market, PLAN-137): a customer buys the whole card from one stall or nothing, and that stall is paid the card's value | Owner: "One stall, whole order", "players earning the value of the card after winning the order" | 300 computer games per table size: about half the customers are served | chosen for the trial; rules v0.1 not yet changed |
| PE-017 | 2026-12-11 | Owner's choice for the digital trial: no prices are set. Ties go to the fresher dice, then the earlier buyer. This replaces PE-007's secret prices and PE-013's price tags if it is kept | Owner: "No prices; card value only" | Not played by people | chosen for the trial; rules v0.1 not yet changed |
| PE-018 | 2026-12-11 | Owner's choice for the digital trial (PLAN-138): pieces are the gemstone dice of the crystal showcase at one standard size, standing on a wooden rack; racks are public, so every shelf can be read by all | Owner: "use the gemstone die created here ... the whole scrabble tracking shelf ... shelf infos is publicly available" | Seen on screen only. The showcase has watermelon 3 days and blueberry 4; the game has the reverse | chosen for the trial; rules v0.1 and the component list (96 cube dice) not yet changed |
| PE-019 | 2026-12-11 | Owner's choice for the digital trial (PLAN-139): no crate or counter step; a stall sells straight from its rack. Fruit lives stay as in the game | Owner: "sell straight from the rack"; "maintain first the fruit so that we dont need to balance" | 300 computer games per table size: served and cash unchanged | chosen for the trial; rules v0.1 (STOCK and PRICE steps) not yet changed |
