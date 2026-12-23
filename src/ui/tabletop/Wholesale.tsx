// One pickup target per matching group of identical fruit. The controller owns the
// purchase or the Free Fruit play, including any second die and any queued picks.
import { FRUIT, STAGE_WORD, stageAt, type FruitId } from '../../engine/data';
import { canBuy, canPlayFavour, diceRules, dieAt } from '../../engine/game';
import { eventTag, eventWords, wholesalePrice } from '../eventPrice';
import { shiftLabel } from '../MarketPrices';
import { crateComps } from '../diceBuy';
import { lorryDue } from '../table';
import { shownMarket } from '../tableShown';
import { marketBefore } from '../tableModel';
import { fruits } from './assets';
import type { TableProps } from './types';
import './wholesale.css';

type WholesaleProps = TableProps & {
  wanted: FruitId[];
  drag: (f: FruitId, pos: number) => void;
  cancel: () => void;
};

export function Wholesale({ s, c, viewer, mine, opening, wanted, drag, cancel }: WholesaleProps) {
  const market = s.phase === 'morning' || s.phase === 'order' || c.orderShow ? marketBefore(s) : shownMarket(s.market);
  const due = lorryDue(s, market);
  const act = mine && s.phase === 'buy' && !opening && !c.handoffDue;
  const free = act ? c.freeFruit : null;
  const costs = diceRules(s.config).cost;
  return (
    <div class="pc-wholesale" role="group" aria-label="Wholesale Market">
      {fruits.map((f) => {
        const boxes = crateComps(s, f, market, due);
        const total = boxes.reduce((sum, box) => sum + box.n, 0);
        const name = FRUIT[f].name;
        const split = boxes.length > 1;
        return (
          <section key={f} data-wood="tray" aria-label={name}
            class={`pc-crate${wanted.includes(f) ? ' pc-wanted' : ''}${split ? ' pc-split' : ''}`}>
            <header>
              <strong>{name}</strong>
              {s.config.r7 && total > 0 && shiftLabel(s,f) && <span class="r7-change">{shiftLabel(s,f)}</span>}
              {!total && <span>{boxes.some((b) => b.coming) ? 'Unloading' : 'Sold out'}</span>}
            </header>
            <div class="pc-bins">
              {boxes.map(({ pos, n, coming }) => {
                const stage = stageAt(f, pos);
                const quote = wholesalePrice(s, viewer, f, pos, free !== null);
                const price = quote.price;
                const printed = quote.beforeEvent ?? costs[f][stage];
                const reason = !act ? null : free === null ? canBuy(s, viewer, f, pos) : canPlayFavour(s, viewer, free);
                const enabled = act && n > 0 && !!s.market[f][pos] && !reason;
                const digit = dieAt(pos);
                const grade = STAGE_WORD[stage];
                const label = !n ? coming ? 'Unloading' : 'No stock' :
                  `${digit} · ${grade}, ${n} left, ${price ? '$' + price + eventWords(quote) : 'free'}`;
                const action = reason ?? (enabled ? 'Click or drag to your rack' : '');
                return (
                  <button key={pos} type="button" data-a={`m-${f}-${pos}`} disabled={!enabled} draggable={enabled}
                    aria-label={`${name} ${label}. ${action}`} title={action || undefined}
                    onClick={() => { if (enabled) c.pickMarket(f, pos); }}
                    onDragStart={(e) => {
                      if (!enabled) { e.preventDefault(); return; }
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `${name} ${digit}`);
                      }
                      drag(f, pos);
                    }} onDragEnd={cancel}>
                    {n > 0 ? (
                      <>
                        <span class="pc-samples" aria-hidden="true">
                          {Array.from({ length: split ? 1 : Math.min(n, 3) }, (_, i) => (
                            <i key={i} data-piece={f} data-zone="tray" data-value={digit} data-token={`tray-${f}-${pos}-${i}`} />
                          ))}
                        </span>
                        <span class="pc-quote">
                          <span>{n} left</span>
                          <b data-event-price={eventTag(quote, 'market')}>{price !== printed && <del>${printed}</del>}{price ? '$' + price : 'Free'}</b>
                        </span>
                      </>
                    ) : <span>{coming ? `${coming} arriving` : '—'}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
