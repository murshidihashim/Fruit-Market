// PLAN-138, Dice Market (trial): the fruit pieces as the gemstone dice of the table set (concept A of the crystal
// showcase, docs/studio/fruit-tiles/crystal.html on branch ccr-c53ad95e-f5os1z), and the
// wooden rack they stand on. A piece is a flat cut crystal with one side for each day of its fruit's life; the number
// standing at the top is the days it has left, and it is turned one side each night. Every fruit's piece has the same
// face area (the one-size standard set there), so the four shapes read as the same size.
// Only for show: no rule reads this file.
import { FRUIT, stageAt, type FruitId, type Stage } from '../engine/data';
import type { Stock } from '../engine/game';
import { LANES } from './boardModel';
import { C } from './palette';
import { pieceImage } from './tabletop/assets';
import './dice.css';

/** The crystal's colour and the darker tone of its edge. */
const GEM: Record<FruitId, [string, string]> = {
  grape: [C.gemGrape, C.gemGrapeEdge], watermelon: [C.gemWatermelon, C.gemWatermelonEdge], mango: [C.gemMango, C.gemMangoEdge], apple: [C.gemApple, C.gemAppleEdge],
};
/** The distance from the middle to a corner, in mm, for each number of sides: every face is 314 mm². */
const CORNER: Record<number, number> = { 3: 15.56, 4: 12.54, 5: 11.5, 6: 11.0 };
/** The paint of a number, and the line round it, by freshness (the showcase's own: white, sand, brown; pale green). */
const PAINT: Record<Stage, [string, string]> = {
  fresh: [C.c_ffffff, C.ink], okay: [C.gemOkay, C.ink], notso: [C.gemSoft, C.gemSoftLine], unripe: [C.gemGreen, C.ink],
};
const PALE = C.gemFrost;

/** How many sides a fruit's piece has: one for each day of its life (watermelon 3, grape 4, mango 5, apple 6). */
export const gemSides = (f: FruitId): number => FRUIT[f].ripe.length + FRUIT[f].unripeSlots;

const pt = (r: number, deg: number): [number, number] => [r * Math.cos(deg * Math.PI / 180), -r * Math.sin(deg * Math.PI / 180)];
/** A regular polygon standing on a flat side, as corner points (mm, y down). */
const corners = (n: number, r: number): [number, number][] => Array.from({ length: n }, (_, k) => pt(r, -90 + 180 / n + k * 360 / n));
const pathOf = (p: [number, number][]): string => `M${p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}Z`;

/** The fruit, frosted into the middle of the crystal. */
function Etch({ f, c }: { f: FruitId; c: string }) {
  const leaf = (x: number, y: number, deg: number, len: number) => (
    <path transform={`translate(${x} ${y}) rotate(${deg})`} d={`M0,0Q${len / 2},${-len * 0.42} ${len},0Q${len / 2},${len * 0.42} 0,0Z`} fill={PALE} />
  );
  if (f === 'watermelon') {
    return (
      <g>
        <path d="M3.4,-1.5A3.4,3.4 0 0 1 -3.4,-1.5Z" fill={PALE} />
        {[[-1.3, -0.75], [0, 0.05], [1.3, -0.75]].map(([x, y]) => <ellipse cx={x} cy={y} rx="0.24" ry="0.38" fill={c} />)}
      </g>
    );
  }
  if (f === 'grape') {
    // PLAN-171: a small bunch of grapes
    return <g>{leaf(0.6, -2.9, -29, 2.4)}{[[-1.35, -0.9], [1.35, -0.9], [0, 1.4]].map(([x, y]) => <circle cx={x} cy={y} r="1.45" fill={PALE} />)}</g>;
  }
  if (f === 'mango') return <g>{leaf(1.6, -2, -40, 2.6)}<ellipse cx="0" cy="0.3" rx="3.4" ry="2.5" transform="rotate(-25 0 0.3)" fill={PALE} /></g>;
  return (
    <g>
      {leaf(0.5, -2.7, -26, 2.3)}
      <path d="M0,-1.7C-2.9,-3.5 -4.4,0.7 -1.8,2.9C-0.9,3.5 -0.4,3.1 0,3.1C0.4,3.1 0.9,3.5 1.8,2.9C4.4,0.7 2.9,-3.5 0,-1.7Z" fill={PALE} />
    </g>
  );
}

/**
 * One gemstone piece. `pos`: its shelf position (the number at the top is one more: the days it has left).
 * A small piece (under 30 px) carries today's number alone, large in its middle, so it reads on a phone; a larger one
 * is the whole die: today's number at the top, the fruit in the middle, the other days round the sides.
 * `ghost`: an empty place where such a piece would stand.
 */
export function Gem({ f, pos, size = 24, ghost, label, stand }: { f: FruitId; pos: number; size?: number; ghost?: boolean; label?: string;
  /** On a rack: the piece stands on the bottom of its picture, whatever its shape. */
  stand?: boolean }) {
  if (stand && !ghost && import.meta.env.MODE !== 'single' && pos >= 0 && pos < gemSides(f)) {
    return <img class="dice-gem pt-piece" src={pieceImage(f, pos + 1)} alt={label ?? ''} width={size} height={size} draggable={false} />;
  }
  const n = gemSides(f);
  const r = CORNER[n] ?? 11.5;
  const flat = r * Math.cos(Math.PI / n);
  const odd = n % 2 === 1;
  // an odd shape stands point up: moved down so that its box is in the middle of the picture
  const dy = stand ? 13.4 - flat : odd ? (r - flat) / 2 : 0;
  const [colour, edge] = GEM[f];
  const outer = corners(n, r);
  const table = corners(n, r - 1.9 / Math.cos(Math.PI / n));
  const v = pos + 1;
  const stage = stageAt(f, pos);
  const [ink, line] = PAINT[stage];
  const whole = size >= 30 && !ghost;
  const at = odd ? r * (n === 3 ? 0.4 : 0.52) : flat - 4.6;
  return (
    <svg class={`dice-gem ${ghost ? 'ghost' : ''}`} width={size} height={size} viewBox="-14.2 -14.2 28.4 28.4" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      <g transform={`translate(0 ${dy.toFixed(2)})`}>
        <path d={pathOf(outer)} fill={ghost ? 'none' : colour} stroke={edge} stroke-width={ghost ? 0.8 : 0.9} stroke-linejoin="round" stroke-dasharray={ghost ? '2 1.6' : undefined} opacity={ghost ? 0.45 : 1} />
        {!ghost && outer.map((a, k) => {
          // the cut between the edge and the table: each side catches the light by where it faces (lit from the top left)
          const b = outer[(k + 1) % n], c2 = table[(k + 1) % n], d = table[k];
          const nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2, len = Math.hypot(nx, ny) || 1;
          const lit = (nx / len) * -0.5 + (ny / len) * -0.85;
          return <path d={pathOf([a, b, c2, d])} fill={lit > 0 ? C.c_ffffff : C.gemShade} opacity={(Math.abs(lit) * (lit > 0 ? 0.42 : 0.26)).toFixed(2)} />;
        })}
        {!ghost && <path d={pathOf(table)} fill={C.c_ffffff} opacity="0.13" />}
        {!ghost && <path d={pathOf([table[n - 1], table[0], [0, 0]])} fill={C.c_ffffff} opacity="0.1" />}
        {whole && <g transform={n === 3 ? 'translate(0 3.4) scale(0.7)' : n === 4 ? 'translate(0 2.6) scale(0.72)' : 'translate(0 3) scale(0.66)'} opacity="0.92"><Etch f={f} c={colour} /></g>}
        {whole && Array.from({ length: n - 1 }, (_, j) => {
          // the other days, round the sides, each facing its own side: the next day down stands to the left
          const w = ((v - 2 - j + n * 2) % n) + 1;
          const [fill, out] = PAINT[stageAt(f, w - 1)];
          return (
            <g transform={`rotate(${(-(j + 1) * 360 / n).toFixed(1)})`} opacity="0.6">
              <text x="0" y={-(odd ? r * (n === 3 ? 0.5 : 0.6) : flat - 3.4) + 1.5} text-anchor="middle" font-size={n >= 5 ? 3.8 : 4.2} font-weight="800" fill={fill} stroke={out} stroke-width="0.7" paint-order="stroke">{w}</text>
            </g>
          );
        })}
        {!ghost && (whole
          ? <text x="0" y={-at + 3.4} text-anchor="middle" font-size={n >= 5 ? 9 : 10} font-weight="800" fill={ink} stroke={line} stroke-width="1.7" stroke-linejoin="round" paint-order="stroke">{v}</text>
          : <text x="0" y={n === 3 ? 6.2 - dy : 5.2 - dy} text-anchor="middle" font-size={n === 3 ? 13.5 : 14.5} font-weight="800" fill={ink} stroke={line} stroke-width="2.4" stroke-linejoin="round" paint-order="stroke">{v}</text>)}
        {ghost && <text x="0" y={4.2 - dy} text-anchor="middle" font-size="11" font-weight="800" fill={edge} opacity="0.55">{v}</text>}
      </g>
    </svg>
  );
}

/** The pieces of a shelf in the order they stand on a rack: by fruit (the board's lanes), the freshest first. */
export function rackPieces(stock: Stock): { f: FruitId; pos: number }[] {
  return LANES.flatMap((f) => (stock[f] ?? []).flatMap((n, pos) => Array.from({ length: n }, () => ({ f, pos }))).reverse());
}

const fruitWords = (f: FruitId, n: number) => (n === 1 ? FRUIT[f].name : FRUIT[f].plural).toLowerCase();
/** A shelf in words, for a screen reader: "2 grapes showing 3, 1 apple showing 5". */
export function rackWords(stock: Stock): string {
  const out: string[] = [];
  for (const f of LANES) for (let pos = (stock[f] ?? []).length - 1; pos >= 0; pos--) if (stock[f][pos] > 0) out.push(`${stock[f][pos]} ${fruitWords(f, stock[f][pos])} showing ${pos + 1}`);
  return out.length ? out.join(', ') : 'empty';
}

/**
 * A stall's wooden rack with every piece it owns standing on it, like a rack of letter tiles. `slots`: how many pieces
 * the shelf holds (the rack is that long, so an empty place shows). In a Dice Market every rack is on the table for
 * all to read.
 */
export function Rack({ stock, slots, size = 24, label, cls = '' }: { stock: Stock; slots: number; size?: number; label: string; cls?: string }) {
  const pieces = rackPieces(stock);
  const room = Math.max(slots, pieces.length);
  return (
    <div class={`dice-rack ${cls}`} style={`--g:${size}px;--slots:${room}`} role="img" aria-label={`${label}: ${rackWords(stock)}`}>
      <i class="dice-rack-back" aria-hidden="true" />
      <span class="dice-rack-row" aria-hidden="true">
        {pieces.map(({ f, pos }) => <span class="dice-rack-pc" data-a={`rack-${f}-${pos}`}><Gem f={f} pos={pos} size={size} stand /></span>)}
        {Array.from({ length: room - pieces.length }, () => <span class="dice-rack-pc empty" />)}
      </span>
      <i class="dice-rack-lip" aria-hidden="true" />
    </div>
  );
}

/**
 * PLAN-145, hidden racks: a die standing with its back to the table. One plain shape for every fruit, with no colour
 * and no number, so it tells nothing but that a die is there.
 */
export function BlankGem({ size = 24 }: { size?: number }) {
  return (
    <svg class="dice-gem blank" width={size} height={size} viewBox="-14.2 -14.2 28.4 28.4" aria-hidden="true">
      <rect x="-9.2" y="-5" width="18.4" height="18.4" rx="3.2" fill={C.xPaperShade} stroke={C.xSlate} stroke-width="0.9" />
      <rect x="-6.6" y="-2.4" width="13.2" height="13.2" rx="2" fill={C.c_ffffff} opacity="0.35" />
    </svg>
  );
}

/** PLAN-145: a hidden rack in words: "5 dice, hidden". */
export const hiddenRackWords = (n: number): string => (n > 0 ? `${n} ${n === 1 ? 'die' : 'dice'}, hidden` : 'no dice');

/**
 * PLAN-145, hidden racks: a rival's wooden rack as the table sees it. One blank die for each die the stall holds
 * (`n`: the public count, nothing else is known here), then the empty places up to `slots`.
 */
export function HiddenRack({ n, slots, size = 24, label, cls = '' }: { n: number; slots: number; size?: number; label: string; cls?: string }) {
  const room = Math.max(slots, n);
  return (
    <div class={`dice-rack hidden ${cls}`} style={`--g:${size}px;--slots:${room}`} role="img" aria-label={`${label}: ${hiddenRackWords(n)}`}>
      <i class="dice-rack-back" aria-hidden="true" />
      <span class="dice-rack-row" aria-hidden="true">
        {Array.from({ length: n }, () => <span class="dice-rack-pc" data-a="rack-blank"><BlankGem size={size} /></span>)}
        {Array.from({ length: room - n }, () => <span class="dice-rack-pc empty" />)}
      </span>
      <i class="dice-rack-lip" aria-hidden="true" />
    </div>
  );
}

/** A star of the Dice Market's score, drawn in the colour and at the size of the words it stands in. */
export function VpStar() {
  return (
    <svg class="dice-star" viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
      <path d="M10 1.2 12.7 7 19 7.7 14.3 12 15.6 18.3 10 15.1 4.4 18.3 5.7 12 1 7.7 7.3 7Z" />
    </svg>
  );
}
/** `n` stars in a row. */
export function VpStars({ n }: { n: number }) {
  return <>{Array.from({ length: Math.max(0, n) }, () => <VpStar />)}</>;
}

/** PLAN-169: a favour card won, drawn small in the colour and at the size of the words it stands in: a card's
 *  outline with a plus (stroke weight close to bold text beside it). */
export function FavourGain() {
  return (
    <svg class="dice-fav" viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
      <rect x="4" y="1.8" width="12" height="16.4" rx="2.4" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M10 6.4v7.2M6.4 10h7.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  );
}
/** `n` favour cards in a row. */
export function FavourGains({ n }: { n: number }) {
  return <>{Array.from({ length: Math.max(0, n) }, () => <FavourGain />)}</>;
}
