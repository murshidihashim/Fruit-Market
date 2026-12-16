// PLAN-169: what filling a Dice Market card (or delivering a standing order in full) earns, drawn and in words: its
// stars in a game with stars (the rules before PLAN-169), otherwise the favour cards it gives.

import { diceFavourGain, starsOn, type GameState } from '../engine/game';
import { FavourGains, VpStars } from './gem';

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Is this a game scored by stars? */
export const hasStars = (s: GameState): boolean => starsOn(s.config);

/** The reward of a whole card (`vp`: its printed stars; `order`: a standing order), drawn. */
export function DiceReward({ s, vp, order = false }: { s: GameState; vp: number; order?: boolean }) {
  return hasStars(s) ? <VpStars n={vp} /> : <FavourGains n={diceFavourGain(s.config, order)} />;
}

/** The same in words: "2 stars", "a favour card", or "nothing more" when there is none. */
export function rewardWords(s: GameState, vp: number, order = false): string {
  if (hasStars(s)) return count(vp, 'star');
  const n = diceFavourGain(s.config, order);
  return n === 0 ? 'nothing more' : n === 1 ? 'a favour card' : count(n, 'favour card');
}

/** What a part order misses: "no star", or "no favour card". */
export const noRewardWords = (s: GameState): string => (hasStars(s) ? 'no star' : 'no favour card');
/** The same, short, for a narrow tag under a card: "no star", or "no card" (no favour card, and the card not kept). */
export const noRewardShort = (s: GameState): string => (hasStars(s) ? 'no star' : 'no card');
