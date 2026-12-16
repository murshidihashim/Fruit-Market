// Long-term goals kept on this device: trophy tiers and what they are counted from, the Market League (a ladder of
// rivals), looks and the stall colour. The stamp book (stamps.ts) is worked out from these; it is never stored.
import { RIVALS } from '../engine/data';
import { starsOf, starsOn, winners, type GameConfig, type GameState } from '../engine/game';
import { lookById } from '../net/looks';
import { loadDaily, loadDiceStats, loadStats, saveDaily, saveDiceStats, saveStats } from './store';
import { ACHIEVEMENTS, evaluate, standing, tierById, type Achievement, type Counts, type Facts, type Sets, type Snapshot } from './achievements';
import { ALL_STAGES, heldStars, isExpert, lastDay, stageCleared } from './campaign';
import { earnLines, placeAt, stampsOf, type EarnLine, type Place } from './stamps';
import { C } from './palette';
import { profileChanged } from './changed';
import { saveSprintBest } from './sprintStore';

// ---------- trophies ----------

export { ACHIEVEMENTS, type Achievement } from './achievements';

const ACH_KEY = 'fm.ach';
const LADDER_KEY = 'fm.ladder';
const COLOUR_KEY = 'fm.colour';
const LOOKS_KEY = 'fm.looks';
const WORN_KEY = 'fm.worn';
const SETS_KEY = 'fm.prog';
/** Plain counts the stamp book is worked out from (PLAN-086): see `Profile.counts`. */
const COUNTS_KEY = 'fm.counts';
/** Looks the server has granted to this player's account. The phone only ever stores what the server sent. */
const GRANTED_KEY = 'fm.granted';
/** The last few finished games that were counted, so opening the same results again counts nothing twice. Stays on the phone. */
const COUNTED_KEY = 'fm.counted';

function readJson<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
function writeJson(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ }
  profileChanged();
}
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : []);

/** The trophy tiers earned, by code name. Names this version does not know are kept as they are. */
export const unlocked = (): string[] => strings(readJson<unknown>(ACH_KEY, []));
export const saveUnlocked = (ids: string[]) => writeJson(ACH_KEY, [...new Set(ids)]);

/** Everything stored that trophies and stamps are worked out from. */
export function snapshot(): Snapshot {
  return { have: new Set(unlocked()), sets: loadSets(), counts: loadCounts(), stats: loadStats(), daily: loadDaily(), league: leagueStage() };
}

/**
 * Brings the stored list of tiers up to date with what is stored: a tier whose count is already reached, and the
 * lower tiers of a trophy earned before tiers existed. Returns the tiers that were added. Nothing is ever taken away.
 */
export function syncTiers(): string[] {
  const have = unlocked();
  const fresh = standing(snapshot()).filter((id) => !have.includes(id));
  if (fresh.length) saveUnlocked([...have, ...fresh]);
  return fresh;
}

/** A stall's stamps and level, from what is stored. */
export const myStamps = () => stampsOf(snapshot());
export const myPlace = (): Place => placeAt(myStamps().total);

/** What one finished game added, for the results. */
export interface GameSummary {
  /** The lines of "Stamps earned" (only the tiers when these results were opened before). */
  lines: EarnLine[];
  /** Stamps this game earned in all. */
  earned: number;
  before: Place;
  after: Place;
  /** The tiers this game earned. */
  tiers: Achievement[];
  facts: Facts;
  /** This game cleared the Market League stage the player was on. */
  cleared: boolean;
  /** PLAN-115: the campaign stars this game earned for the first time. */
  stars: string[];
}

/** A finished game, told apart from every other: the same game opened twice gives the same words. */
function fingerprint(g: GameState, online: boolean): string {
  return [g.config.seed, g.config.daily ?? '', g.config.league ?? '', online ? 'o' : '', g.config.days, g.players.map((p) => `${p.cash}.${p.stats.sold}`).join('_')].join('|');
}
let last: { key: string; summary: GameSummary } | null = null;

/**
 * Counts a finished game, once: games, wins, best cash and pieces sold; the Daily market's date; the sets and counts
 * trophies read; the tiers it earned. `me` is the seat that belongs to this phone's owner. Online games count as games
 * (they used to add nothing). Returns what the game added, or null for a game that is not finished.
 */
export function finishGame(g: GameState, me: number, online = false): GameSummary | null {
  if (g.phase !== 'over' || me < 0 || !g.players[me]) return null;
  const key = fingerprint(g, online);
  const seen = strings(readJson<unknown>(COUNTED_KEY, []));
  // The same visit to the results (the screen was drawn again): the same words.
  if (last?.key === key && seen.includes(key)) return last.summary;
  // PLAN-137: a Dice Market trial game is not counted (its cash is not comparable with the game's own records).
  const fresh = !seen.includes(key) && !g.config.dice;
  syncTiers();
  const beforeStamps = stampsOf(snapshot()).total;
  // PLAN-118: the stars held before the game counts (a clear moves the ladder, which brings the stage's clear star).
  const starsBefore = myStars();
  let firstDaily = false;
  let cleared = false;
  if (fresh) {
    const st = loadStats();
    st.played++;
    if (winners(g).includes(me)) st.wins++; // rules 18: a shared win is a win
    st.bestCash = Math.max(st.bestCash, g.players[me].cash);
    st.totalSold += g.players[me].stats.sold;
    saveStats(st);
    // PLAN-114: a Market Sprint keeps its own best of the day; the Daily market's record (stamps, streak) is not touched.
    if (g.config.sprint && g.config.daily) saveSprintBest(g.config.daily, g.players[me].cash, g.players[me].stats.sold);
    else if (g.config.daily) {
      const d = loadDaily();
      firstDaily = d[g.config.daily] === undefined;
      d[g.config.daily] = Math.max(d[g.config.daily] ?? 0, g.players[me].cash);
      saveDaily(d);
    }
    cleared = advanceLeague(g, me);
    try { localStorage.setItem(COUNTED_KEY, JSON.stringify([...seen, key].slice(-12))); } catch { /* storage unavailable */ }
  }
  // PLAN-155: a Dice Market game counts once in the mode's own record (games, wins, best stars), shown on its home
  if (g.config.dice && !seen.includes(key)) {
    const d = loadDiceStats();
    // PLAN-169: a game without stars counts its cash as the best; one with stars (an older save) its stars.
    const stars = starsOn(g.config);
    saveDiceStats({
      played: d.played + 1, wins: d.wins + (winners(g).includes(me) ? 1 : 0),
      bestStars: stars ? Math.max(d.bestStars, starsOf(g, me)) : d.bestStars,
      ...(stars ? (d.bestCash !== undefined ? { bestCash: d.bestCash } : {}) : { bestCash: Math.max(d.bestCash ?? 0, g.players[me].cash) }),
    });
    try { localStorage.setItem(COUNTED_KEY, JSON.stringify([...seen, key].slice(-12))); } catch { /* storage unavailable */ }
  }
  const have = unlocked();
  const r = evaluate(g, me, { ...snapshot(), online, count: fresh });
  if (!r.facts) return null;
  // PLAN-137: a Dice Market trial game earns no stamps and moves no trophy count.
  const got = g.config.dice ? [] : r.got;
  if (!g.config.dice) {
    saveSets(r.sets);
    saveCounts(r.counts);
    if (got.length) saveUnlocked([...have, ...got]);
  }
  const afterStamps = stampsOf(snapshot()).total;
  const summary: GameSummary = {
    lines: earnLines(r.facts, { daily: !!g.config.daily, firstDaily, tiers: got }).filter((l) => fresh || l.tier),
    earned: afterStamps - beforeStamps, before: placeAt(beforeStamps), after: placeAt(afterStamps),
    tiers: ACHIEVEMENTS.filter((a) => got.includes(a.id)), facts: r.facts, cleared,
    stars: myStars().filter((id) => !starsBefore.includes(id)),
  };
  last = { key, summary };
  return summary;
}

/** Checks a finished game and returns the tiers it earned (and saves them, with the sets and counts they read). */
export function checkAchievements(g: GameState, me: number, online = false): Achievement[] {
  return finishGame(g, me, online)?.tiers ?? [];
}

/** Gives a tier that no finished game can show (the Daily market's top ten, the Market League). Null when it is held. */
export function unlockAchievement(id: string): Achievement | null {
  const have = unlocked();
  if (have.includes(id)) return null;
  saveUnlocked([...have, id]);
  return tierById(id) ? ACHIEVEMENTS.find((a) => a.id === id) ?? null : null;
}

// ---------- Market League ----------

// PLAN-115: the stages are authored scenarios (campaign.ts). A player's saved stage number still means the same place
// on the ladder: a player at stage N plays stage N. PLAN-118: the ladder has twelve stages (the first six are the six it
// had), so a player who had cleared all six now finds stage 7 open. Expert stages are off the ladder (numbers 12 on).
export { ALL_STAGES, EXPERTS, LEAGUE, type Stage } from './campaign';

export const leagueStage = (): number => { const n = readJson<unknown>(LADDER_KEY, 0); return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0; };
export const saveLeagueStage = (n: number) => writeJson(LADDER_KEY, n);

/** A stage's game: its rivals, length and fixed seed, and the cards its set-up names. No upgrades: a short stage is
 *  about its one lesson. `seed` replaces the stage's own (for tests and the balance run). A stage that opens part-way
 *  (its set-up's `open`) is brought there by ai.ts `openStage` once the game is made (see `leagueGame`). */
export function leagueConfig(stage: number, name: string, avatar: string, seed?: number): GameConfig {
  const no = Math.min(Math.max(0, Math.floor(stage)), ALL_STAGES.length - 1);
  const st = ALL_STAGES[no];
  return {
    players: [
      { name, kind: 'human', avatar },
      ...st.rivals.map((r) => ({ ...RIVALS[r.idx % RIVALS.length], kind: 'ai' as const, level: r.level })),
    ],
    days: lastDay(st), unripe: true, upgrades: false, events: true, seed: seed ?? st.seed, marketDays: st.marketDays,
    league: no, stage: st.setup,
  };
}

/** PLAN-115: the campaign's stars this phone holds (goal ids, kept in the set "stars"); PLAN-118: with the clear star
 *  of each stage passed and the stars kept from retired goals (campaign.ts heldStars). */
export const myStars = (): string[] => heldStars(loadSets().stars ?? [], leagueStage());

/** Moves the player up a stage after a league game that met the clear goal of the stage they were on. Expert stages
 *  are off the ladder. */
function advanceLeague(g: GameState, me: number): boolean {
  const stage = g.config.league;
  if (stage === undefined || isExpert(stage) || stage !== leagueStage() || !stageCleared(g, me)) return false;
  writeJson(LADDER_KEY, stage + 1);
  return true;
}

/** Records a finished league game. Returns true if it cleared the stage the player was on. `finishGame` does this as
 *  part of counting a game; the Market League's tiers (stage 2, stage 4, all six) are read from the stage saved. */
export function recordLeague(g: GameState, me: number): boolean {
  const ok = advanceLeague(g, me);
  if (ok) syncTiers();
  return ok;
}

// ---------- stall colours ----------

export interface Colour { id: string; name: string; hex: string }

/**
 * The eight stall colours. Their names are in the one look list (src/net/looks.ts: "col_" and the id). C-12 (PLAN-110):
 * Teal, Plum and Royal are lighter than before, so no stall wears the Premium purple or the Everyday teal of the
 * customer cards; a look saved with their ids loads as before, in the new shade.
 */
const colour = (id: string, hex: string): Colour => ({ id, name: lookById(`col_${id}`)?.title ?? id, hex });
export const COLOURS: Colour[] = [
  colour('terra', C.terracotta), colour('teal', C.stallTeal), colour('olive', C.c_7d8c3a), colour('gold', C.c_d99a2b),
  colour('plum', C.stallPlum), colour('night', C.c_3d4f86), colour('rose', C.c_c9607a), colour('royal', C.stallRoyal),
];
/** A stall colour's hex by its id, or null. */
export const colourHex = (id: string | undefined): string | null => COLOURS.find((x) => x.id === id)?.hex ?? null;

export const saveColour = (id: string) => writeJson(COLOUR_KEY, id);

// ---------- things an account also keeps ----------

export const colourId = (): string => { const id = readJson<unknown>(COLOUR_KEY, null); return typeof id === 'string' ? id : ''; };
export const loadLooks = (): string[] => strings(readJson<unknown>(LOOKS_KEY, []));
export const saveLooks = (l: string[]) => writeJson(LOOKS_KEY, l);
export function loadWorn(): Record<string, string> {
  const raw = readJson<unknown>(WORN_KEY, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
}
export const saveWorn = (w: Record<string, string>) => writeJson(WORN_KEY, w);
/** Sets that trophies count towards (shopkeepers won with, events seen, customers served...). Anything that is not a
 *  list of words is left out, so one damaged entry cannot stop the rest from loading. */
export function loadSets(): Sets {
  const raw = readJson<unknown>(SETS_KEY, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, strings(v)]));
}
export const saveSets = (s: Sets) => writeJson(SETS_KEY, s);
/** Plain counts the stamp book is worked out from. A phone that never ran this version has none: everything is 0. */
export function loadCounts(): Counts {
  const raw = readJson<unknown>(COUNTS_KEY, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>)
    .filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0).map(([k, v]) => [k, Math.floor(v)]));
}
export const saveCounts = (c: Counts) => writeJson(COUNTS_KEY, c);
/** Looks granted by the server (none exist today). Only `saveGranted` writes it, with what the server sent. */
export const loadGranted = (): string[] => strings(readJson<unknown>(GRANTED_KEY, []));
export function saveGranted(ids: unknown) {
  try { localStorage.setItem(GRANTED_KEY, JSON.stringify(strings(ids))); } catch { /* storage unavailable */ }
}

/** Forgets everything an account keeps on this device (used when signing out, so the next person starts fresh). */
export function clearProgress() {
  try { for (const k of [ACH_KEY, LADDER_KEY, COLOUR_KEY, LOOKS_KEY, WORN_KEY, SETS_KEY, COUNTS_KEY, GRANTED_KEY]) localStorage.removeItem(k); } catch { /* storage blocked: nothing was kept on this device to forget */ }
}
