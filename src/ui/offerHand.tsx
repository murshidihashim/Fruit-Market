import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, type FruitId } from '../engine/data';
import { canPlaceAny, diceRules, legalCustomers, legalMoves, type Action, type GameState } from '../engine/game';
import { autoOffer } from './autoOffer';
import { fx } from './fx';
import { pieceImage } from './tabletop/assets';
import './offerHand.css';

interface Piece { fruit: FruitId; pos: number; from?: number; copy?: number }
type Start = JSX.TargetedPointerEvent<HTMLButtonElement>;
export type OfferHand = ReturnType<typeof useOfferHand>;

// A selection is private and temporary. Only a successful drop, tap or Auto offer
// sends a single action. A disconnect can never strand a half-moved piece.
export function useOfferHand(s: GameState, player: number, enabled: boolean, act: (a: Action) => void, disarm: () => void) {
  const turn = [s.config.seed,s.day,s.phase,s.offerTurn,player,enabled,
    ...(s.placements ?? []).map(p => [p.player,p.customer,p.fruit,p.pos].join(':'))].join('/');
  const [held, hold] = useState<{ turn: string; piece: Piece } | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const editable = enabled && diceRules(s.config).offerTurns === 'once';
  const selected = enabled && held?.turn === turn ? held.piece : null;
  const targets = (d: Piece) => d.from === undefined
    ? legalCustomers(s, player, d.fruit, d.pos) : legalMoves(s, player, d.from, d.fruit, d.pos);
  const legal = selected ? targets(selected) : [];
  const select = (d: Piece | null) => {
    disarm();
    hold(enabled && d ? { turn, piece:d } : null);
  };
  const commit = (d: Piece, customer: number | null) => {
    if (!enabled || (customer !== null && !targets(d).includes(customer))) return;
    select(null);
    const { fruit, pos, from } = d;
    if (from !== undefined && editable) {
      fx.buy();
      act({ kind: 'moveOffer', from, customer, fruit, pos });
    } else if (customer !== null) {
      fx.buy();
      act({ kind: 'place', customer, fruit, pos });
    }
  };
  const auto = () => {
    if (!editable || selected) return;
    const offers = autoOffer(s, player);
    if (!offers.length) return;
    select(null);
    fx.buy();
    act({ kind: 'addOffers', offers });
  };
  useEffect(() => () => { cleanup.current?.(); }, [turn]);
  useEffect(() => {
    if (!selected) return;
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { cleanup.current?.(); hold(null); } };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [selected]);

  const begin = (e: Start, piece: Piece) => {
    if (!editable || !e.isPrimary || e.button !== 0 || cleanup.current) return;
    const source = e.currentTarget;
    const destinations = targets(piece);
    if (!destinations.length && piece.from === undefined) return;
    cleanup.current = dragFruit(e, piece, destinations, () => select(piece), (moved, dest) => {
      cleanup.current = null;
      if (!moved) return;
      hold(null);
      if (dest !== undefined && source.isConnected) commit(piece, dest);
    });
  };
  return { selected, legal, select, begin, editable, auto, canAuto: editable && canPlaceAny(s, player),
    place: (id: number | null) => { if (selected) commit(selected, id); } };
}

export function OfferedPiece({ hand, from, fruit, pos, copy, children }: Piece & {
  hand: OfferHand; from: number; children: ComponentChildren;
}) {
  const d = { from, fruit, pos, copy };
  const h = hand.selected;
  const picked = h?.from === from && h.fruit === fruit && h.pos === pos && h.copy === copy;
  const label = 'Move ' + FRUIT[fruit].name.toLowerCase() + ' ' + (pos + 1);
  return <button type="button" class="offer-piece" data-a={'dd-move-' + from + '-' + fruit + '-' + pos}
    aria-pressed={picked} aria-label={label} title={label + ' · drag or tap'}
    onPointerDown={e => hand.begin(e, d)} onClick={e => {
      e.stopPropagation();
      if (hand.legal.includes(from)) hand.place(from);
      else { fx.tap(); hand.select(picked ? null : d); }
    }}>{children}</button>;
}

// Pointer events work across the scaled 3D table and touch screens. Dragging
// starts after a small threshold so that tap, keyboard and row swipes coexist.
function dragFruit(e: Start, piece: Piece, legal: number[], start: () => void,
  finish: (moved: boolean, target?: number | null) => void) {
  const source = e.currentTarget, id = e.pointerId;
  const row = source.closest('.sl')?.querySelector<HTMLElement>('.dp-row.scrolls');
  const ox = e.clientX, oy = e.clientY;
  let x = ox, y = oy, frame = 0;
  let ghost: HTMLElement | undefined;
  let hover: HTMLElement | null = null;
  const target = () => {
    const el = document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-offer-target],[data-offer-rack]');
    const dest = el?.hasAttribute('data-offer-rack') ? null : Number(el?.dataset.offerTarget);
    const valid = dest === null ? piece.from !== undefined : legal.includes(dest);
    const next = valid && el ? el : null;
    if (hover !== next) {
      hover?.classList.remove('offer-hover');
      hover = next;
      hover?.classList.add('offer-hover');
    }
    return valid ? dest : undefined;
  };
  const paint = () => {
    if (!ghost) return;
    ghost.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-62%)';
    if (row) {
      const r = row.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom && x >= r.left - 16 && x <= r.right + 16) {
        const edge = x < r.left + 32 ? -1 : x > r.right - 32 ? 1 : 0;
        if (edge) row.scrollLeft += edge * 5;
      }
    }
    target();
    frame = requestAnimationFrame(paint);
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    x = ev.clientX; y = ev.clientY;
    if (!ghost && Math.hypot(x-ox,y-oy) >= 6) {
      start();
      source.classList.add('offer-lift');
      row?.setAttribute('data-offer-scroll', '');
      if (import.meta.env.MODE === 'single') {
        ghost = document.createElement('div');
        const gem = source.querySelector('.dice-gem');
        if (gem) ghost.appendChild(gem.cloneNode(true));
      } else {
        const img = document.createElement('img');
        img.src = pieceImage(piece.fruit, piece.pos+1);
        img.alt = '';
        ghost = img;
      }
      ghost.setAttribute('aria-hidden', 'true');
      ghost.className = 'offer-ghost';
      document.body.appendChild(ghost);
      paint();
    }
  };
  const end = (ev?: PointerEvent) => {
    if (ev && ev.pointerId !== id) return;
    const dropped = ev?.type === 'pointerup';
    if (ev) { x = ev.clientX; y = ev.clientY; }
    const to = dropped && ghost ? target() : undefined;
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
    window.removeEventListener('blur', cancel);
    if (ghost) {
      cancelAnimationFrame(frame);
      ghost.remove();
      source.classList.remove('offer-lift');
      row?.removeAttribute('data-offer-scroll');
      hover?.classList.remove('offer-hover');
      // A captured pointer also generates a click back at the starting button.
      if (dropped) {
        const swallow = (click: MouseEvent) => {
          if (click.detail && click.target instanceof Node && source.contains(click.target)) {
            click.preventDefault();
            click.stopImmediatePropagation();
          }
        };
        window.addEventListener('click', swallow, true);
        setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      }
    }
    finish(!!ghost, to);
  };
  const cancel = () => end();
  source.setPointerCapture(id);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener('blur', cancel);
  return cancel;
}
