# Fruit Market gemstone pieces: print files

Sizes are millimetres. Every piece is 20 mm tall standing on any side, 7.7 mm thick over the raised numerals.

| File | Piece | Width × height |
|---|---|---|
| `watermelon-3-sides.stl` | Triangle, 3 days | 23.1 × 20.0 |
| `grape-4-sides.stl` | Square, 4 days | 20.0 × 20.0 |
| `mango-5-sides.stl` | Pentagon, 5 days | 21.0 × 20.0 |
| `apple-6-sides.stl` | Hexagon, 6 days | 22.2 × 20.0 |
| `all-four-plate.stl` | One of each in a row, backs down | 98.4 × 20.0 |

Each piece is one closed solid. Front: fruit mark and number tags raised 0.35 mm, numerals raised 0.7 mm.
Back: fruit mark cut 0.4 mm deep.

## For the print shop

- Units: millimetres. Scale: 100 %. Do not resize.
- Best method: resin (SLA / MSLA), clear or tinted clear, 0.05 mm layers. Angle the piece and put supports on the
  back and edges, never on the front face with the numbers.
- Tint: green (watermelon), purple (grape), yellow (mango), red (apple). Clear resin with a dye, or a clear coat, gives the gemstone look.
- Filament (FDM) also prints, front face up with supports under the bevelled back, 0.2 mm nozzle or 0.12 mm layers
  with a 0.4 mm nozzle; the numerals (about 3.6 mm tall) will be soft.
- After printing: paint the raised number tags by freshness (see `docs/studio/fruit-tiles/gemstone-v5sheet.png`):
  green Fresh, yellow Okay, orange Soft, striped pale green for the unripe mango 5 and 4; numerals dark.

Rebuilt with `docs/studio/fruit-tiles/print-data.cjs` then `docs/studio/fruit-tiles/build-print.py`.
