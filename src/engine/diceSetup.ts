// The Dice Market's set-up, shared by the set-up page (src/ui/Setup.tsx) and the room server (PLAN-167), so a game on
// one phone and a game in a room start the same way.
import type { GameConfig, PlayerConfig } from './game';

/** PLAN-137: the Dice Market's length (a market week). */
export const DICE_DAYS = 7;
/** PLAN-137: its switches: perks with favour cards, and upgrades (all off: the plain game the box calls Classic).
 *  PLAN-149: Market Days with their standing orders are the third (a choice given without it has none). */
export interface DiceChoice { perks: boolean; upgrades: boolean; marketDays?: boolean }
/** PLAN-149: how the Dice Market's switches stand when the set-up page opens: every part of the game on. */
export const DICE_CHOICE: Required<DiceChoice> = { perks: true, upgrades: true, marketDays: true };

/** A Dice Market game for these stalls and this seed. */
export function diceConfig(players: PlayerConfig[], seed: number, dice: DiceChoice = DICE_CHOICE): GameConfig {
  return { players, days: DICE_DAYS, unripe: true, upgrades: dice.upgrades, events: true, marketDays: dice.marketDays === true, core: !dice.perks, street: false, pulse: false, seed, dice: true };
}
