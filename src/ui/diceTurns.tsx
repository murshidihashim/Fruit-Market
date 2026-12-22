// PLAN-159 (the owner, 2026-12-15: "fix the buying order turn indicator ... this should be tied in with the offer order
// so player is aware how the moves, it should just be a bar above the players shelf"): one bar, directly above your
// rack, for the Dice Market's two steps that go stall by stall. The stalls stand in today's buying order, left to right,
// in both steps; while the stalls buy the turn moves to the right, and in the Offer step (PLAN-150: from the last buyer
// to the first) it moves back to the left. The stall whose turn it is is lit; a stall that is done is ticked.
// Styles: diceTurns.css.
import { diceRules, placedBy, type GameState } from '../engine/game';
import { useCashShown } from './cashShown';
import { nth } from './game/pricingTable';
import { shownBought, shownBoughtCount } from './tableShown';
import { FRUIT, FRUITS, type FruitId } from '../engine/data';
import { picksOf } from './diceBuy';
import { PickIcon, printedTable } from './dicePoster';
import { pieceImage, seatColor } from './tabletop/assets';
import { Swatch } from './ticket';
import './diceTurns.css';

export type TurnStep = 'buy' | 'offer';
export type SeatState = 'done' | 'now' | 'wait';
/** `got`: the dice the stall bought today (buying) or has offered (the Offer step), all in the open. */
export interface TurnSeat { p: number; ord: string; name: string; state: SeatState; said: string; got: { f: FruitId; pos: number; green: boolean }[] }

const ORD = ['1st', '2nd', '3rd'];
const ordOf = (k: number): string => ORD[k] ?? nth(k + 1);

/** Whether the turn moves left in this step (the Offer step goes from the last buyer to the first). */
export function turnsLeft(s: GameState, step: TurnStep): boolean {
  return step === 'offer' && diceRules(s.config).offerOrder === 'reverse';
}

/**
 * The stalls in today's buying order, each with where it stands in this step. `now`: the stall whose turn the table
 * shows (in buying, one whose dice are still travelling counts as buying; null: the step's own turn).
 */
export function turnSeats(s: GameState, viewer: number, step: TurnStep, now: number | null, shared = false): TurnSeat[] {
  const order = s.order.filter((p) => !!s.players[p]);
  const once = diceRules(s.config).offerTurns === 'once';
  const turn = step === 'buy' ? now ?? s.order[s.turn] ?? null : s.order[s.offerTurn ?? -1] ?? null;
  const at = turn === null ? -1 : order.indexOf(turn);
  return order.map((p, k) => {
    const pl = s.players[p];
    const you = p === viewer && !shared && pl.kind === 'human';
    const name = you ? 'You' : pl.name;
    let state: SeatState;
    let said: string;
    let got: { f: FruitId; pos: number; green: boolean }[];
    if (step === 'buy') {
      state = s.phase !== 'buy' ? 'wait' : p === turn ? 'now' : at >= 0 && k < at ? 'done' : 'wait';
      const n = shownBoughtCount(p, FRUITS.reduce((a, f) => a + shownBought(p, f, (pl.boughtFruit?.[f] ?? []).reduce((x, y) => x + y, 0)), 0));
      said = state === 'now' ? (you ? 'your turn' : 'buying') : state === 'done' ? (n ? `bought ${n}` : 'bought none') : 'to buy';
      got = state === 'wait' ? [] : picksOf(s, p);
    } else {
      const placed = placedBy(s, p);
      const n = placed.length;
      got = placed.map((x) => ({ f: x.fruit, pos: x.pos, green: x.pos >= FRUIT[x.fruit].ripe.length }));
      const out = !!s.offerPassed?.[p];
      state = p === turn ? 'now' : out ? 'done' : 'wait';
      said = state === 'now' ? (you ? 'your turn' : 'offering') : out ? (once ? `done · ${n}` : `passed · ${n}`) : n ? `${n} offered` : 'to offer';
    }
    return { p, ord: ordOf(k), name, state, said, got };
  });
}

/** The bar. `step`: buying or the Offer step. */
export function TurnBar({ s, viewer, step, now, shared }: { s: GameState; viewer: number; step: TurnStep; now: number | null; shared?: boolean }) {
  useCashShown();
  const seats = turnSeats(s, viewer, step, now, shared);
  if (seats.length < 2) return null;
  const left = turnsLeft(s, step);
  const buying = seats.findIndex((x) => x.state === 'now');
  const title = step === 'buy' ? 'Buying order' : 'Offer order';
  const how = step === 'buy' ? '1st buys first' : left ? 'last buyer offers first' : '1st offers first';
  const said = `${title}, ${how}: ${seats.map((x) => `${x.ord} ${x.name}, ${x.said}`).join('; ')}`;
  return (
    <div class={`tn-bar ${step} ${left ? 'left' : 'right'}`} data-a="turn-bar" role="status" aria-label={said}>
      <div class="tn-hd" aria-hidden="true"><b>{title}</b><small>{printedTable && step === 'buy' ? 'First to last' : how}</small><i class="tn-dir">{left ? '◀' : '▶'}</i></div>
      <ol class="tn-seats" aria-hidden="true" style={`--n:${seats.length}`}>
        {seats.map((x, i) => (
          <li class={`tn-seat ${x.state} ${x.name === 'You' ? 'me' : ''}`} data-a={`turn-${x.p}`}>
            {i > 0 && <i class="tn-arrow">{left ? '‹' : '›'}</i>}
            <span class="tn-who">
              <b class="tn-ord">{x.ord}</b>
              {printedTable ? <i class="tn-dot" style={{ backgroundColor: seatColor(x.p) }} /> :
                <Swatch p={x.p} who={s.players[x.p].avatar} look={s.players[x.p].look} size={18} />}
              <b class="tn-name">{x.name}</b>
              {x.state === 'done' && <i class="tn-tick">✓</i>}
            </span>
            {printedTable && step === 'buy' && x.state === 'now' && x.name === 'You'
              ? <small class="tn-say">Your turn</small>
              : printedTable && step === 'buy' && buying >= 0 && i === buying + 1
              ? <small class="tn-say">Next</small>
              : printedTable && step === 'offer' && x.got.length
              ? <small class="tn-say">{x.got.length} fruit</small>
              : x.got.length > 0
                ? <span class="tn-got">{x.got.map((g) => printedTable
                  ? <img class="dp-pick" width={19} src={pieceImage(g.f, g.pos + 1)} alt="" draggable={false} />
                  : <PickIcon f={g.f} green={g.green} size={12} />)}</span>
                : <small class="tn-say">{x.state === 'done' ? 'None' : x.state === 'wait' && printedTable ? 'Waiting' : x.said}</small>}
          </li>
        ))}
      </ol>
    </div>
  );
}
