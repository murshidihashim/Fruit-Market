# Where these files came from, and what was checked

The owner sent these five 3MF files and `README.md` back into the project on 2026-12-17. They were made in an
earlier session's temporary workspace and sent to the print shop (PrintLabx) over WhatsApp; that workspace was
wiped when the session ended, so the owner's chat held the only copies. They are kept here so that cannot happen
again. `README.md` is the print shop's note exactly as it was sent; nothing in it has been changed.

The shapes follow the gemstone concept in `docs/studio/fruit-tiles/crystal.html` (REP-160): every piece 18 mm tall
and 7.7 mm thick, every face the same area, the numbers on one face with a coloured freshness tag behind each, and
the fruit set into the other face in white.

## Checked on 2026-12-17

Each file opened and measured; nothing was altered.

| File | Parts | Triangles | Size (mm) | Body colour |
|---|---|---|---|---|
| `watermelon-3-sides-colour.3mf` | 7 | 124,118 | 20.79 x 18.00 x 7.70 | `#16B364` green |
| `grape-4-sides-colour.3mf` | 7 | 63,094 | 18.00 x 18.00 x 7.70 | `#8B3FE0` purple |
| `mango-5-sides-colour.3mf` | 9 | 189,394 | 18.92 x 18.00 x 7.70 | `#FFC41F` yellow |
| `apple-6-sides-colour.3mf` | 7 | 124,118 | 20.01 x 18.00 x 7.70 | `#E62A45` red |
| `all-four-plate-colour.3mf` | 30 | 433,574 | 89.72 x 18.00 x 7.70 | one of each in a row |

- PASS: every file is a sound zip holding the three parts a 3MF needs, in millimetres.
- PASS: every one of the 30 parts is a closed solid. Colour is carried as base materials, one per part, as the note says.
- PASS: the sizes match the note's table to a hundredth of a millimetre.
- PASS: the numbers read the right way round, the top one upright and the rest turning with their sides.
- The pictures `preview-numbers.jpg`, `preview-fruit-side.jpg` and `preview-plate.jpg` were drawn from these files
  with a simple shaded renderer, each part in its own colour. They are a check on the files, not a print proof.

## Two things still open

1. **Two pieces do not match the game.** The game gives each fruit one side for each day of its life:
   blueberry 3, watermelon 4, mango 5, apple 6 (`FRUIT` in `src/engine/data.ts`; `gemSides` in `src/ui/gem.tsx`).
   These files give the triangle to the watermelon and make the 4-sided piece a purple grape, which is the older
   showcase's mapping. Mango and apple agree with the game, mango's two unripe sides included. A printed set would
   therefore disagree with the published game on two of its four pieces, in shape, colour and name.
2. **The one-colour STL files the note mentions are missing.** `README.md` points at "the one-colour STL files in
   the folder above". Those are not the pieces in `print/fruit-3d`, which are the PLAN-111 tokens, mini fruit and
   stacking cubes. The gemstone STLs were lost with the workspace and would have to be made again.

Neither is a fault in the files. Both are decisions for the owner.
