# Simulation results for the dice edition (v0.1)

Run on 2026-12-10 with `simulations/sim.ts`. Raw numbers: `simulations/results/*.json`.

## How it was done

- The game's own engine (`src/engine`, rules 20) plays every game with its own computer players. Nothing in
  `src/` was edited: the harness changes the engine's data tables while it runs and acts between the engine's steps.
- Six rule sets ("variants"), built up one change at a time so each change can be judged alone:

| Variant | What it is |
|---|---|
| R20 | Digital rules 20, 10 days, everything on |
| C0 | Core only (no perks, favours, upgrades, orders), 7 days |
| C1 | C0 without the freshness discount |
| C2 | C1 and the lorry leaves each night |
| CLASSIC | C2 with the 12 Classic events: **the proposed Classic game** |
| ADVANCED | Classic plus shopkeepers, favours, upgrades, all 20 events, 8 days |

- Games per table size: variants 800, days 600, shelf 800, skill 500, strategies 500, dice 1,500. Seeded and repeatable.

## What the simulation cannot tell us

1. **Open stalls and face-up customers are not simulated.** The computer players still play as if stalls were
   hidden. These are the two biggest changes and only a table test can judge them.
2. **Computer players are not people.** They are careful, never forget the night step and rarely let fruit spoil.
3. **The fixed strategies are crude overlays** on the Normal computer (for example "always price $1 higher").
   They show which simple habits lose, not what a clever human can do.
4. **An upgrade-focused strategy was not built.** Advanced results use the computer's own upgrade choices.
5. Time to play, rules mistakes and fun are not measurable here. See `playtesting/PLAYTEST-PLAN.md`.

## 1. Each change, one at a time (4 stalls; other sizes in `variants.json`)

| Variant | Average cash | Winner | Last | Winning margin | Close games (within $3) | Blowouts | Fruit spoiled per stall | Price ties (% of sales lines) | Most dice on the table |
|---|---|---|---|---|---|---|---|---|---|
| R20 (10 days) | 87.5 | 113.9 | 61.1 | 18.9 | 13% | 39% | 1.0 | 27% | 72 |
| C0 | 49.6 | 66.6 | 33.2 | 12.4 | 21% | 21% | 0.6 | 33% | 70 |
| C1 (no discount) | 51.7 | 68.8 | 35.2 | 12.3 | 20% | 21% | 0.7 | 35% | 69 |
| C2 (lorry leaves) | 52.4 | 68.9 | 37.3 | 12.3 | 22% | 22% | 0.4 | 28% | 42 |
| **CLASSIC** | 53.9 | 70.3 | 38.9 | 12.5 | 19% | 22% | 0.4 | 26% | 40 |
| ADVANCED (8 days) | 64.9 | 87.0 | 43.7 | 16.5 | 14% | 33% | 0.5 | 25% | 46 |

Reading it:
- **Dropping the freshness discount changes almost nothing** (cash +$2, same margins). It is safe to remove.
- **The lorry leaving every night does not hurt the economy** and cuts the dice on the table by about 40%.
  It also cuts spoilage from 0.7 to 0.4 pieces a game, which is already low.
- **Classic is closer than rules 20**: fewer blowouts (22% against 39%), more close finishes (19% against 13%).
- Advanced opens the gaps again (33% blowouts). Shopkeeper perks and upgrades are the cause; expected.

## 2. All table sizes, proposed Classic

| Stalls | Average cash | Winner | Last | Margin | Close | Blowout | Ties | Leader at half time wins | Last at half time wins | First-token seat wins (fair share) | Dice, 99th centile | Dice, most seen |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 58.3 | 65.6 | 50.9 | 14.7 | 16% | 26% | 8% | 52% | 49% | 50.3% (50%) | 19 | 21 |
| 3 | 56.1 | 68.6 | 44.2 | 13.3 | 17% | 25% | 16% | 39% | 33% | 38.4% (33%) | 27 | 29 |
| 4 | 53.9 | 70.3 | 38.9 | 12.5 | 19% | 22% | 26% | 32% | 27% | 28.6% (25%) | 37 | 40 |
| 5 | 55.4 | 75.7 | 36.6 | 12.1 | 20% | 21% | 32% | 23% | 26% | 17.1% (20%) | 45 | 49 |
| 6 | 57.2 | 80.6 | 35.9 | 11.8 | 20% | 18% | 37% | 19% | 25% | 12.1% (17%) | 56 | 61 |

Concerns, said plainly:
- **Half-time position means little.** At 4 stalls the half-time leader wins 32% (fair share 25%); at 5 and 6 the
  player in last place at half time wins *more often* than the leader. Good for "anyone can win", bad if it means
  the first half does not matter. The poorest-buys-first rule plus a short game may be too strong a catch-up.
  This is the main balance question for the table test.
- **Price ties are common at 5 and 6 stalls** (a third of all sales). The tie rule must be instant. "Higher die"
  is; keep it.
- **Seat order:** the starting First Buyer is slightly behind at 5 and 6 stalls (12% against 17% fair). Small, but
  worth a second look once humans play.

## 3. Game length (Classic, 4 stalls)

| Days | Average cash | Margin | Close | Blowout | Pieces sold per stall |
|---|---|---|---|---|---|
| 5 | 40.5 | 9.2 | 29% | 11% | 10.6 |
| 6 | 47.1 | 11.3 | 23% | 20% | 12.9 |
| **7** | 53.9 | 12.6 | 18% | 23% | 15.2 |
| 8 | 62.0 | 14.3 | 17% | 28% | 17.3 |
| 10 | 76.2 | 14.3 | 17% | 28% | 21.9 |

Nothing breaks between 5 and 10 days. Seven is chosen for the clock and the Monday-to-Sunday theme, not because
the numbers demand it. If table tests run long, 6 days is a safe fallback.

## 4. Does skill matter? (one stronger or weaker computer among Normal ones)

| Variant | Stalls | Hard player wins (fair share) | Easy player wins (fair share) |
|---|---|---|---|
| R20 | 4 | 60% (25%) | 8% (25%) |
| CLASSIC | 2 | 65% (50%) | 27% (50%) |
| CLASSIC | 4 | 58% (25%) | 9% (25%) |
| CLASSIC | 6 | 46% (17%) | 6% (17%) |
| ADVANCED | 4 | 61% (25%) | 11% (25%) |

**The simpler game is still a game of skill.** The better player wins about as often in Classic as in rules 20.

## 5. Fixed strategies against Normal computers (Classic; win rate, fair share in brackets)

| Strategy | 2 stalls (50%) | 4 stalls (25%) | 6 stalls (17%) |
|---|---|---|---|
| Normal computer (control) | 47% | 26% | 16% |
| High turnover (buy to the limit daily) | 47% | **33%** | **29%** |
| Aggressive low pricing ($1 under) | 38% | 16% | 8% |
| Opportunistic (buy big on good days only) | 29% | 9% | 5% |
| Short-life fruit only | 13% | 9% | 6% |
| Conservative buying (2 a day) | 13% | 2% | 0.4% |
| Premium pricing ($1 over) | 9% | 4% | 2% |
| Long-life fruit only | 6% | 2% | 1% |

Reading it:
- **Buying to the limit is the strongest simple habit**, and it gets stronger with more players. There is little
  punishment for over-buying because spoilage is so rare. A real concern: if "always buy 4" is right, BUY is not
  a decision.
- **Always pricing high loses badly; always pricing low loses too.** Good: price must be read from the table.
- **Specialising in one kind of fruit loses.** Good for variety, but it means "long shelf-life" and "short
  shelf-life" are not real strategies today.
- **Buying little never works.** A cautious new player will lose and may not see why. The teaching script should
  say "buy more than feels safe".

## 6. Fruit lives (Classic, 4 stalls): is the dice mapping the right one?

| Change | Average cash | Share of profit: blueberry / watermelon / apple / mango |
|---|---|---|
| **Proposed: 3 / 4 / 6 / mango 5 (3 ripe)** | 53.9 | 23% / 30% / 19% / 29% |
| Blueberry lives 4 | about the same | about the same |
| Watermelon lives 5 or 3 | about the same | about the same |
| Apple lives 5 or 4 | about the same | about the same |
| Mango 4 ripe days | 56.8 | mango 33% |
| Mango 2 ripe days | 39.8 | mango loses money |
| Every fruit lives 4 | 56.9 | about the same |

Reading it:
- The D3 / D4 / D5 / D6 mapping copies rules 20 exactly, so it needs no rebalancing, and nothing better was found.
- **Results barely react to fruit life**, except mango. With careful players, how long a blueberry or an apple
  lasts hardly matters, because almost nothing is held long enough to spoil. This is the honest weakness of the
  freshness theme: the dice will *look* like the heart of the game, while the numbers say they are rarely decisive.
  Table tests must check whether people (who over-buy and forget) feel it more than computers do.
- **Mango is the strongest fruit**, more so with more players (profit share 23% at 2 stalls, 29% at 4, 40% at 6).
  Leave it for now; it is also the most interesting fruit.

## 7. Dice needed (most on the table at once: lorry plus all stalls)

| Stalls | Blueberry (99th / most) | Watermelon | Apple | Mango | All together |
|---|---|---|---|---|---|
| Classic, 2 | 5 / 5 | 5 / 7 | 6 / 7 | 13 / 15 | 19 / 21 |
| Classic, 4 | 10 / 11 | 10 / 12 | 11 / 12 | 23 / 24 | 36 / 42 |
| Classic, 6 | 15 / 16 | 15 / 17 | 16 / 19 | 35 / 42 | 55 / 61 |
| Advanced, 4 | 11 / 13 | 10 / 11 | 11 / 13 | 24 / 29 | 38 / 46 |
| Advanced, 6 | 16 / 17 | 16 / 18 | 17 / 19 | 37 / 46 | 59 / 64 |
| For comparison: market keeps old fruit (C1), 6 | 31 / 34 | 36 / 42 | 35 / 43 | 44 / 49 | 104 / 115 |

- Mango needs the most dice because every mango sits Green for two nights before it can sell.
- Proposed box: **18 blueberry, 18 watermelon, 20 apple, 40 mango = 96 dice**, with the rule "if the supply runs
  out, the lorry brings fewer". 40 mango dice covers every 4-player game seen and 99% of 6-player Classic games.
- Without "the lorry leaves" the box would need about 170 dice.

## Checks

| Check | Result |
|---|---|
| All six suites ran to the end | PASS |
| Open stalls, face-up customers | NOT RUN (cannot be simulated) |
| Upgrade-focused strategy | NOT RUN (not built) |
| Human play of these rules | NOT RUN |
