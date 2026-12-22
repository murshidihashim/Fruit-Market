import { turnSeats, turnsLeft } from '../diceTurns';
import { firstSaid } from '../firstBuyer';
import { shownToken } from '../firstShown';
import { pieceImage, seatColor } from './assets';
import type { TableProps } from './types';

// A stall keeps its buying seat even when the turn travels the other way.
export function TurnRail({ s, c, viewer, now, opening }: TableProps) {
  const step = s.phase === 'stall' ? 'offer' : 'buy';
  const back = turnsLeft(s, step);
  const seats = turnSeats(s, viewer, step, opening ? -1 : now, c.shared);
  if (seats.length < 2 || !['buy', 'stall'].includes(s.phase) || c.orderShow || c.night) return null;
  const waiting = step === 'buy' && !shownToken(s).landed && c.busy;
  const label = step === 'offer' ? 'Offer order' : 'Buying order';
  const cue = back ? 'Last buyer first' : 'First to last';
  return <section class="pc-rail" data-a="turn-bar" aria-label={label} data-direction={back ? 'left' : 'right'}>
    <div title={step === 'buy' ? firstSaid(s, viewer) ?? undefined : undefined}>
      <strong>{label}</strong><span>{cue} {back ? '←' : '→'}</span>
    </div>
    {waiting ? <b>Choosing the first buyer…</b> :
      <ol>{seats.map(({ p, name, state, said, got }, i) =>
        <li key={p} class={state} style={{ '--seat': seatColor(p) }} data-a={'turn-'+p}
          aria-current={state === 'now' ? 'step' : undefined} aria-label={s.players[p].name + ', ' + said}>
          {i > 0 && <i aria-hidden="true"/>}
          <b>{state === 'done' ? '✓' : i + 1}</b>
          <div><strong title={s.players[p].name}>{name}</strong>
            {got.length ? <span class="pc-rail-fruit">{got.map(({ f, pos }) =>
              <img src={pieceImage(f, pos + 1)} alt={f} draggable={false}/>)}</span>
              : <span>{state === 'wait' ? 'Waiting' : said}</span>}</div>
        </li>)}</ol>}
  </section>;
}
