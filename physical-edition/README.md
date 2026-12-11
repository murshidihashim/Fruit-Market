# Fruit Market: physical edition workspace

A separate workspace for the tabletop product. **Nothing here changes the digital game** (`src/`, `server/`,
`RULES.md`) or the rules 20 print kit (`print/`), which stay as they are.

Status: **proposal v0.1, awaiting the owner's decisions** (see `DECISIONS.md` and report REP-158).

| Folder | What is in it |
|---|---|
| `asset-inventory/` | Every existing physical asset: latest version, where it is, readiness, what must change |
| `rules/` | Canonical rules (the source of truth once approved), rulebook, quick start, reference card, teaching scripts, example round |
| `components/` | Parts list with sizes, materials, quantities by player count, dice comparison |
| `cards/` | Card list (110), Classic and Advanced marks, wording changes |
| `artwork/` | Concept mockups and the script that draws them |
| `prototype/` | Plan for the first playable copy |
| `playtesting/` | What to measure, A/B tests, pass marks |
| `simulations/` | `sim.ts` (runs on the unchanged engine), results and what they mean |
| `manufacturing/` | Desk research: dice, makers, Malaysia, import, safety |
| `financial-model/` | `model.ts` (assumptions at the top) and the generated tables |
| `marketing/` | Pitch, price position, validation steps |
| `launch-roadmap/` | Eight phases with gates; prioritised backlog |

Version control: this folder is in the game's Git repository. `DECISIONS.md` is the design decision log
(append-only) and `CHANGELOG.md` the changelog. Commands (from the repo root):

```bash
npx vite-node physical-edition/simulations/sim.ts -- --suite variants --games 800
```

```bash
npx vite-node physical-edition/financial-model/model.ts
```
