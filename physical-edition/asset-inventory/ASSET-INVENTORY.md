# Physical edition: consolidated asset inventory

Audit date: 2026-12-10. Sources read: this repository (branch `main` at 97b9cb6, 1.34.1), the owner's Google Drive
(folder "Fruit Market" and the older "Print_Kit" tree), the live game (https://fruit-market.murshidi-hashim.workers.dev,
build 1.34.1, rules version 20), and Gmail (searched; nothing about the physical game, no supplier mail).
Not read: the PDFs' pages one by one (titles, readme files and the print order were read; the big PDFs were matched
by name, date and size), other repositories (none is about Fruit Market), earlier chat conversations (not reachable
from here).

**Readiness words:** CURRENT = matches rules 20 and the live game. STALE = an older rules version; do not print.
REUSE = the art or data carries over to the dice edition. REWORK = needs a change for the dice edition.

## 1. The six generations of the physical game

| # | Date | Rules | Where | What it was | Status |
|---|---|---|---|---|---|
| 1 | 2026-10-28 | 5 | Drive `Print_Kit/` (Mat_and_Tokens, Characters_and_Customer_Cards, Table_Extras, Card_Backs, Playtest_Pack) | First print kit, pixel-art look, generators in `Print_Kit/generators` | STALE. Keep as history |
| 2 | 2026-11-05 | 8 | Drive `Fruit_Market_Complete_Kit/` (51-page PDF, 12 section PDFs) | 30 tokens per fruit, 36 customers, 6 shopkeepers, 13 events, 3 guests, 4 upgrades, paper money and coins ($910), stall ledger | STALE. Only kit with money and a ledger |
| 3 | 2026-11-08 to 10 | 11 | Drive `Fruit Market/` (Rules_Reference, Design_Principles, Compact_Rules_Build_Spec, Print-and-Play 1 and 2, Rules-Guidebook) | The owner's compact rules spec and the first print-and-play | STALE rules. **Design_Principles is still the best statement of intent** |
| 4 | 2026-11-14 | 19 | Drive `Fruit Market/Print Kit/` (Print_Kit.pdf, Guidebook v19, Update-19 packs, Tracker-Test 1 Ruler and 2 Tray) | 139 cards in the approved ticket design; two freshness-tracker experiments | STALE (rules 19). Tracker tests were retired |
| 5 | 2026-11-16 | 20 | Repo `print/kit`, `print/table`, `print/fruit-3d`; Drive `Fruit Market/Final/` (files 0 to 8 and the STL files) | **The current table set**: 139 cards, board 2 x A3, 6 stall sheets, counters, shutters, bid cards and tokens, 12-page guidebook, print order for the shop, 3D fruit | **CURRENT** for rules 20 |
| 6 | 2026-11-17 to 19 | 20 | Drive `Final/Untitled folder/` (139 cards with 3 mm bleed, Card_Index.csv, READ_ME); Drive root `Fruit_Market_Rulebook_Wording` (Google Doc, 19 Nov) and its .docx copy | Print-shop card files with bleed added afterwards; **the owner's own 4-page rulebook wording** | CURRENT, with the conflicts in section 4 |

The repository is the only place where cards and boards are generated from the game data and checked by tests
(`tests/print-kit.test.ts`, `tests/print-table.test.ts`). Drive holds copies and the two owner-made files of
generation 6, which exist nowhere else.

## 2. Asset by asset

| Asset | Latest version | Location | Qty | Readiness | Needed for the dice edition |
|---|---|---|---|---|---|
| Customer cards | Rules 20, ticket design, one fruit picture per piece since 1.34.1 (not yet re-exported to print) | Data `src/engine/data.ts`; art `public/art-ticket`, `docs/studio/art-drafts/cards-18/customer-*.svg`; print `print/kit/Cards_Customers_A4.pdf`, `Factory_Customers_bleed.pdf` | 36 | CURRENT (print files predate 1.34.1 pictures) | REWORK small: replace "F / O -$1 / S -$2" strip with the accepted die number (3+, 2+, 1+); re-export |
| Guest cards | Rules 20 | same; `Cards_Guests_A4.pdf` | 5 | CURRENT | REWORK small: same strip |
| Event cards | Rules 20, 20 cards | `event-*.svg` (21 files: `event-calm.svg` has art but no card in the data) | 20 (+1 art) | CURRENT | REWORK text: dice wording; mark 12 as Classic; add Calm Day as a card |
| Lorry cards | Rules 20, 20 different, rows for 2 to 6 stalls | `Cards_Lorries_A4.pdf` | 20 | CURRENT | REUSE. "Arrive Green" becomes "arrive on 5" |
| Shopkeeper cards | Rules 20, 8 | `shop-*.svg`, `Cards_Shopkeepers_A4.pdf` | 8 | CURRENT | REWORK text for 3 perks (Shade Cloth, Sharp Ears, Haggler) |
| Upgrade cards | Rules 20, 5 kinds x 6 | `upgrade-*.svg`, `Cards_Upgrades_A4.pdf` | 30 | CURRENT | REMOVE as cards: print the upgrades on the stall board (art reused as icons) |
| Favour cards | Rules 20, 6 kinds x 2 | `favour-*.svg`, `Cards_Favours_A4.pdf` | 12 | CURRENT | REWORK text: Fridge, Gossip; Scout to be redesigned |
| Standing-order cards | Rules 20 | `order-*.svg`, `Cards_Standing_Orders_A4.pdf` | 8 | CURRENT | Not in the first box (expansion). Keep files |
| Card backs | 8 deck backs | `back-*.svg`, `tile-*.svg` | 8 designs | CURRENT | REUSE |
| Fruit tokens and art | Pixel fruit sprites (app), 3D fruit in three styles (STL), 10 mm cube option | `src/ui/fruitIcons.tsx`, `print/fruit-3d/*.stl`, Drive `Final/*.stl` | 200 pieces planned (50 per fruit) | CURRENT but never produced as far as the records show | REPLACED by dice. Fruit icons reused on dice faces, mat and cards |
| Player boards (stall sheets) | PLAN-111: A4, crate band and shelf band with freshness lanes, price boxes, Fruit sold row | `print/table/Fruit-Market-Stall-Sheets-6xA4.pdf`; mockup `docs/studio/table-set/mockups/1-stall-sheet.png` | 6 | CURRENT | REDESIGN: no lanes; store room, counter, cash track, upgrades |
| Counters (cash track, crate count) | PLAN-111 | `Fruit-Market-Counters-2xA4.pdf` | 6 | CURRENT | MERGE into the stall board |
| Shutters (screens) | PLAN-111, A3 folded | `Fruit-Market-Shutters-6xA3.pdf` | 6 | CURRENT | Advanced option only; shrink or drop |
| Market board | PLAN-111, 2 x A3: lanes, day track, customer rows | `Fruit-Market-Board-2xA3.pdf`; mockups 4 and 5 | 1 (2 panels) | CURRENT | REDESIGN to one small lorry mat |
| Bid cards and tokens | PLAN-111 | `Fruit-Market-Bid-Cards-and-Tokens-A4.pdf` | 6 + 63 | CURRENT | Bid cards leave with standing orders; tokens cut to a few |
| Rulebook | (a) Repo guidebook v20, 12 pages, generated; (b) the owner's 4-page wording, 19 Nov | (a) `print/table/Fruit-Market-Rules-Guidebook-v20.pdf`; (b) Drive `Fruit_Market_Rulebook_Wording` | 2 texts | **CONFLICT**, see section 4 | REWRITE (draft in `physical-edition/rules/`) |
| Player aid and character reference | Rules 20 | `print/kit/Player_Aid.pdf`, `Character_Reference.pdf` | 6 + 1 | CURRENT | REWRITE as a reference card |
| Printing specification | Print order for the shop (40 A4 + 8 A3 sheets; 310 gsm, matt laminate; 63 x 88 mm, 3 mm corners); bleed READ_ME | Drive `Final/0_Print_Order_for_the_shop.pdf`, `Final/Untitled folder/READ_ME.txt` | 1 | CURRENT for rules 20 | REWRITE for the new parts list. Note: the bleed in generation 6 was made by stretching edge colours; the repo's `Factory_*_bleed.pdf` files have true bleed and are the ones to send to a factory |
| Money | Paper notes and coins, $910 | Drive `Complete_Kit/By_section/10_Money_notes.pdf`, `11_Money_coins.pdf` | 1 set | STALE design (rules 8 look) | Only if coins are chosen over the track |
| Balance simulations | `npm run simulate`, `npm run balance`; rules 18 to 20 lab scripts | `scripts/`, `docs/studio/review-17/balance/scripts18` | | CURRENT | Extended by `physical-edition/simulations/sim.ts` |
| Component list | RULES.md "Components for 6 stalls"; print order | `RULES.md`, Drive `Final/0_Print_Order...` | | CURRENT for rules 20 | Replaced by `physical-edition/components/COMPONENTS.md` |
| Digital mechanics and art | Live 1.34.1, rules 20 | `src/engine`, `src/ui`, `public/art*` | | CURRENT | Reference |
| Art direction | Art style guide (owner-approved 2026-10-28); card design DEC-090 to DEC-096 | `docs/ART-STYLE.md`, `docs/art/ART_DIRECTION.md` | | CURRENT | REUSE |
| Earlier illustrations at print resolution | 36 customers, 20 events, 8 scenes, 8 avatars | `print/art/` | 72 | Not used since rules 18 | Possible box and marketing art |

## 3. Counts at a glance

| | Rules 20 kit (today) | Dice edition (proposed) |
|---|---|---|
| Cards | 139 in 8 decks | 110 in 6 decks (two 55-card sheets) |
| Fruit pieces | 200 cubes or 3D fruit | about 100 dice (count set in `components/COMPONENTS.md`) |
| Boards | 2 x A3 market, 6 x A4 stall sheets, 6 counters, 6 x A3 shutters | 1 lorry mat, 6 stall boards |
| Small parts | 6 bid cards, 63 tokens, 6 pens | 6 price tags, 6 pens, 24 cubes, 2 markers |
| Rulebook | 12 pages A4 | 12 to 16 pages A5 plus a quick-start sheet |

## 4. Conflicts, gaps and duplicates found

1. **Two rulebooks disagree.** The owner's wording (19 Nov) is newer than the repo guidebook (16 Nov) and says
   Day 1 has a fixed "Calm Day" event card. The game data has 20 events and no Calm Day; the art file
   `event-calm.svg` exists; the 139-card kit has no such card. Proposed: Calm Day becomes a real card.
2. **Card pictures moved on after the print files.** Since 1.34.1 customer cards show one fruit per piece. The
   print kit in the repo and every Drive copy still show the older dots.
3. **Two sets of bleed files.** Drive's 139-card bleed PDF was made from the A4 sheets (edges stretched).
   The repo already has `Factory_<Deck>_bleed.pdf` with real bleed. Use the repo's.
4. **Drive holds three copies of the same kit** (`Print Kit/Fruit-Market-Print-Files.zip`, `Final/` loose files,
   `Final/Fruit-Market-Print-Files.zip`) and two copies of the Complete Kit PDF. None is wrong; only `Final/` matters.
5. **No evidence that any kit was ever printed or played.** STATE.md lists "print pieces and table test" as waiting
   on the owner; the trial report of 27 Oct already said no human playtest had happened. There are no photos,
   receipts, quotations or playtest notes anywhere I could read.
6. **No supplier quotation exists** in the repo, Drive or mail.
7. **The repo is public with an ISC licence**, and the name "Fruit Market" has had no trademark check (both
   raised on 27 Oct, both still open). These matter more once a box is sold.
8. **Art provenance.** Earlier illustrations (`print/art`) came from an image model (STATE history, PLAN-010);
   the current card art is drawn in code. For a commercial box, each picture's origin should be listed.
9. **Design principles vs the app.** The owner's principles (8 Nov) say players "see what rivals offer, then
   secretly decide" and that tomorrow's event is visible. The app later made stalls secret (rules 15) and events
   a surprise (rules 13). The dice edition returns to open stalls; events stay a surprise.

## 5. Single source of truth from here

| Thing | Source of truth |
|---|---|
| Digital game, rules 20 | `src/engine`, `RULES.md` (unchanged by this work) |
| Rules 20 table set | `print/` (unchanged; kept as the historical prototype) |
| Physical edition rules | `physical-edition/rules/CANONICAL-RULES-v0.1.md` once approved |
| Physical components | `physical-edition/components/COMPONENTS.md` |
| Physical decisions and changes | `physical-edition/DECISIONS.md`, `physical-edition/CHANGELOG.md` |
| Drive | Copies for print shops only; never edited by hand |
