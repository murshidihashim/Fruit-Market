// PLAN-186 (the owner's UX mockups, frames 15, 16 and 28): the Dice Market's evening as a page of its own. The step bar,
// "On your rack tonight" (every die now and what it shows tomorrow), tomorrow's customers, then the upgrades on offer
// (two, with View all) and your favours. Tapping an upgrade opens it whole (Back / Build for $4). Shade Cloth, the
// Specialty Stand's fruit and a Charmer's choice keep their own pickers (panel.tsx). Drawn from its state alone.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FRUITS, MAX_UPGRADES, UPGRADES, acceptsStage, lookOf, prefOf, stageAt, type FruitId, type Stage, type UpgradeId } from '../engine/data';
import { favourChoices, buyUpgrade, canUpgrade, handLimit, isDraftNight, nightOutlook, shelfTomorrow, specialtyPick, type Customer, type GameState } from '../engine/game';
import { boxOf } from './anim';
import { noteOffer } from './game/dayBeats';
import { useReach } from './game/reach';
import { MarketDayPopup } from './FirstTime';
import { marketDayIntro, marketDayRead } from './tutorial';
import { heatwaveLine, tonightText } from '../engine/story';
import { Face } from './art';
import { CardArt, ART_SIZE } from './cards';
import { customerArt, customerFocus, focusCss, upgradeArt, upgradeFocus } from './deckArt';
import { PREF_DIE } from './diceMode';
import { PhaseBar } from './dicePoster';
import { upgradePrice, upgradeText } from './diceWords';
import { Gem } from './gem';
import { FavourRow, KeepPick, ShadePick, SpecialtyPick, colourFoot, offersTonight } from './panel';
import { STAGE_WORD } from './stageWords';
import { priorityNote } from './game/evening';
import { pieceImage } from './tabletop/assets';
import { printCard } from './tabletop/printIndex';
import './diceEvening.css';
import './portrait/later.css';

const portrait = import.meta.env.MODE !== 'single';

/** One die on the rack tonight: what it shows now and tomorrow (null: it spoils tonight). */
export interface RackNight { f: FruitId; now: number; then: number | null }

/** Every die on the rack, freshest first by fruit, beside what the night makes of it (the engine's own night). The
 *  dice of a fruit are paired freshest with freshest; the ones left over spoil. */
export function rackTonight(s: GameState, p: number): RackNight[] {
  const pl = s.players[p];
  if (!pl) return [];
  const after = shelfTomorrow(s, p);
  const out: RackNight[] = [];
  const list = (row: number[]) => row.flatMap((n, pos) => Array.from({ length: n }, () => pos)).sort((a, b) => b - a);
  for (const f of FRUITS) {
    const now = list(pl.stock[f]);
    const then = list(after[f]);
    now.forEach((pos, i) => out.push({ f, now: pos, then: then[i] ?? null }));
  }
  return out;
}

/** What a die becomes tonight, in a word: "Soft", "Still green", "Ripe", "Spoils". */
export function nightWord(f: FruitId, now: number, then: number | null): string {
  if (then === null) return 'Spoils';
  const a = stageAt(f, now), b = stageAt(f, then);
  if (b === 'unripe') return 'Still green';
  if (a === 'unripe') return 'Ripe';
  return STAGE_WORD[b];
}

const stageName = (f: FruitId, pos: number): string => (stageAt(f, pos) === 'unripe' ? `Green ${FRUIT[f].name.toLowerCase()}` : FRUIT[f].name);

/** Tomorrow's expected customer and what your rack still sells them, as a hint: green when a die still qualifies. */
export function tomorrowHint(s: GameState, p: number, c: Customer | null): { text: string; tone: 'good' | 'bad' } | null {
  if (!c) return null;
  const pref = c.pref ?? prefOf(c.name);
  const night = rackTonight(s, p);
  for (const w of c.wants) {
    const mine = night.filter((d) => d.f === w.fruit && d.then !== null);
    if (!mine.length) continue;
    const ok = mine.filter((d) => acceptsStage(pref, stageAt(d.f, d.then!) as Stage));
    if (ok.length) {
      const st = STAGE_WORD[stageAt(w.fruit, ok[0].then!)];
      return { text: `Your ${ok.length > 1 ? `${ok.length} ${st}` : st} ${(ok.length > 1 ? FRUIT[w.fruit].plural : FRUIT[w.fruit].name).toLowerCase()} still ${ok.length > 1 ? 'qualify' : 'qualifies'} tomorrow.`, tone: 'good' };
    }
    return { text: `${lookOf(c.name).title} won't take your ${FRUIT[w.fruit].plural.toLowerCase()} tomorrow: too far gone.`, tone: 'bad' };
  }
  return null;
}

function wantsWords(s: GameState, c: Customer): string {
  const pref = c.pref ?? prefOf(c.name);
  const parts = c.wants.map((w) => `${w.qty} ${(w.qty === 1 ? FRUIT[w.fruit].name : FRUIT[w.fruit].plural).toLowerCase()}`);
  const prices = [...new Set(c.wants.map((w) => w.max))];
  const each = prices.length === 1 ? `Up to $${prices[0]} each` : `Up to ${prices.map((x) => `$${x}`).join(' / ')}`;
  void s;
  return `${parts.join(' and ')}. ${each} · ${PREF_DIE[pref]}`;
}

export type EveningView = UpgradeId | 'all' | null;

export function DiceEveningPanel({ s, p, view, onView, onCard, onShade, onKeep, fruit, onFruit }: {
  s: GameState; p: number; view: EveningView; onView: (v: EveningView) => void; onCard: (i: number) => void;
  onShade?: (f: FruitId | null) => void; onKeep?: (pick: number) => void; fruit: FruitId | null; onFruit: (f: FruitId) => void;
}) {
  const pl = s.players[p];
  const draft = isDraftNight(s);
  const offers = draft ? offersTonight(s, p) : [];
  if (view && view !== 'all') return <UpgradeDetail s={s} p={p} id={view} fruit={fruit} onFruit={onFruit} />;
  const night = nightOutlook(s, p);
  const tonight = tonightText(night);
  const heat = heatwaveLine(s, p);
  const rack = rackTonight(s, p);
  const last = s.day >= s.config.days;
  const forecast = s.forecast ?? null;
  const walkIns = s.queue.filter((c) => !c.seenBy?.includes(p)).length;
  const seen = s.queue.filter((c) => c.seenBy?.includes(p));
  const hint = tomorrowHint(s, p, forecast);
  // the upgrades that can be built now come first; two are shown until View all
  const sorted = [...offers].sort((a, b) => Number(canUpgrade(s, p, a) !== null) - Number(canUpgrade(s, p, b) !== null));
  const shown = portrait ? offers : view === 'all' ? sorted : sorted.slice(0, 2);
  const first = priorityNote(s, p);
  return (
    <div class="de" data-a="dice-evening">
      <PhaseBar step="Evening" text={last ? 'The last night' : `Before Day ${s.day + 1}`} />
      <div class="de-body">
        <h2 class="de-h">{portrait && !last ? (offers.length ? 'Overnight without a build' : 'Overnight on your rack') : 'On your rack tonight'}</h2>
        {rack.length
          ? (
            <ul class="de-rack" aria-label="Your dice tonight and tomorrow">
              {rack.map((d) => (
                <li aria-label={`${stageName(d.f, d.now)} showing ${d.now + 1}: ${d.then === null ? 'spoils tonight' : `shows ${d.then + 1} tomorrow, ${nightWord(d.f, d.now, d.then)}`}`}>
                  {portrait ? <>
                    <img src={pieceImage(d.f, d.now + 1)} alt="" />→
                    {d.then === null ? <i class="de-gone" /> : <img src={pieceImage(d.f, d.then + 1)} alt="" />}
                    <span><b>{FRUIT[d.f].name}</b><br />{d.then === null ? 'Spoils' : last ? 'Market closes' : stageAt(d.f, d.now) === stageAt(d.f, d.then) ? nightWord(d.f, d.now, d.then) : (stageAt(d.f, d.now) === 'unripe' ? 'Green' : STAGE_WORD[stageAt(d.f, d.now)]) + ' to ' + nightWord(d.f, d.now, d.then)}</span>
                  </> : <><span class="de-die"><Gem f={d.f} pos={d.now} size={34} /><b>{stageName(d.f, d.now)}</b></span>
                  <span class={`de-die then ${d.then === null ? 'gone' : ''}`}>{d.then !== null ? <Gem f={d.f} pos={d.then} size={34} /> : <i class="de-gone" />}<small>{nightWord(d.f, d.now, d.then)}</small></span></>}
                </li>
              ))}
            </ul>
          )
          : <p class="de-none">Your rack is empty tonight.</p>}
        {(tonight || heat) && <div class={`sl-hint ${night.spoil > 0 || heat ? 'bad' : 'good'}`}>{[tonight, heat].filter(Boolean).join(' ')}</div>}
        {!last && (forecast || s.queue.length > 0) && (
          <section class="de-sec" aria-label="Tomorrow">
            <div class="de-band"><b>Tomorrow</b>{walkIns > 0 && <><i>/</i><b>{walkIns === 1 ? '1 walk-in' : `${walkIns} walk-ins`}</b></>}</div>
            {[...(forecast ? [forecast] : []), ...seen].map((c) => (
              <div class="de-row">
                <span class="de-face">{customerArt(c.name)
                  ? <img src={customerArt(c.name)!} alt="" decoding="async" draggable={false} style={{ objectPosition: focusCss(customerFocus(c.name)) }} />
                  : <Face who={c.name} size={56} />}</span>
                <span class="de-tx"><b>{lookOf(c.name).title}</b><small>{wantsWords(s, c)}</small></span>
              </div>
            ))}
            {hint && <div class={`sl-hint ${hint.tone}`}>{hint.text}</div>}
          </section>
        )}
        {pl.trait === 'keeper' && onShade && <ShadePick s={s} p={p} onShade={onShade} />}
        {pl.favourOffer?.length && onKeep ? <KeepPick offers={favourChoices(pl, s.config)} onKeep={onKeep} /> : null}
        {draft && (
          <section class="de-sec pt-upgrades" aria-label="Upgrades">
            {portrait && <h2>{offers.length ? 'Build an upgrade?' : 'Your upgrades'}</h2>}
            <div class="de-lab"><span>{portrait && offers.length ? 'Up to one tonight · ' : 'Upgrades · '}{pl.upgrades.length}/{MAX_UPGRADES} built</span>
              {!portrait && offers.length > 2 && <button type="button" class="de-all" data-a="de-all" onClick={(e) => { e.stopPropagation(); onView(view === 'all' ? null : 'all'); }}>{view === 'all' ? 'Show fewer' : `View all ${offers.length}`} ›</button>}
            </div>
            {shown.map((u) => {
              const why = canUpgrade(s, p, u);
              return (
                <button type="button" class="de-up" data-up={u} aria-disabled={why ? 'true' : undefined} onClick={(e) => { e.stopPropagation(); onView(u); }}
                  aria-label={`Upgrade: ${UPGRADES[u].title}, $${upgradePrice(u)}. ${upgradeText(u)}${why ? ` ${why}.` : ''} Tap to open`}>
                  {portrait && printCard('upgrade', u) ? <img class="pt-print" src={printCard('upgrade', u)} alt="" /> : <CardArt class="de-art" src={upgradeArt(u)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} focus={upgradeFocus(u)} />}
                  <span class="de-tx"><b>{UPGRADES[u].title}<em>${upgradePrice(u)}</em></b><small>{why ?? upgradeText(u)}</small></span>
                </button>
              );
            })}
            {pl.upgrades.map((u) => (
              <div class="de-row de-owned">
                {portrait && printCard('upgrade', u) ? <img class="pt-print" src={printCard('upgrade', u)} alt="" /> : <CardArt class="de-art" src={upgradeArt(u)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} focus={upgradeFocus(u)} />}
                <span class="de-tx"><b>{UPGRADES[u].title}</b><small>Already built</small></span>
              </div>
            ))}
          </section>
        )}
        {portrait && s.players.some((x,i) => i !== p && x.upgrades.length) && (
          <section class="de-rivals" aria-label="Rival upgrades">
            <h3>Rival upgrades</h3>
            <div>{s.players.map((x,i) => i !== p && x.upgrades.length > 0 && <details key={i}>
              <summary>{x.upgrades.map(u => <img key={u} src={printCard('upgrade',u)} alt={UPGRADES[u].title}/>)}<strong>{x.name}</strong></summary>
              {x.upgrades.map(u => <div key={u}><img src={printCard('upgrade',u)} alt={UPGRADES[u].title}/><p>{upgradeText(u)}</p></div>)}
            </details>)}</div>
          </section>
        )}
        {!s.config.r7 && (pl.favours.length > 0 || first) && (
          <section class="de-sec" aria-label="Your favours">
            <div class="de-lab"><span>Favours · {Number.isFinite(handLimit(pl, s.config)) ? `${pl.favours.length} of ${handLimit(pl, s.config)} held` : `${pl.favours.length} held`}</span></div>
            <FavourRow s={s} p={p} phase="evening" onCard={onCard} />
            {first && <div class="sl-hint" role="status">{first}</div>}
          </section>
        )}
      </div>
    </div>
  );
}

/** One upgrade opened whole: its picture, its cost and what it does to your cash, its text, the upgrades you have,
 *  its colour's pair, and why it cannot be built now. */
function UpgradeDetail({ s, p, id, fruit, onFruit }: { s: GameState; p: number; id: UpgradeId; fruit: FruitId | null; onFruit: (f: FruitId) => void }) {
  const pl = s.players[p];
  const why = canUpgrade(s, p, id);
  const cost = upgradePrice(id);
  const foot = colourFoot(s, p, id);
  // buyUpgrade returns a copy. Preview its actual overnight result without committing the build.
  const after = portrait && !why ? buyUpgrade(s, p, id, id === 'specialty' ? fruit ?? specialtyPick(s, p) : undefined) : null;
  return (
    <div class="de" data-a="dice-evening-up">
      <PhaseBar step="Evening" text={`${pl.upgrades.length} of ${MAX_UPGRADES} upgrades built`} />
      <div class="de-body">
        <h2 class="de-h">{UPGRADES[id].title}</h2>
        {portrait && printCard('upgrade', id)
          ? <img class="de-big pt-print" src={printCard('upgrade', id)} alt={UPGRADES[id].title} />
          : <CardArt class="de-big" src={upgradeArt(id)} alt="" w={ART_SIZE.small[0] * 2} h={ART_SIZE.small[1] * 2} focus={upgradeFocus(id)} />}
        {after && <div class="pt-compare">{[s,after].map((state, i) => (
          <div><b>{i ? 'Build' : 'Skip'}</b><span>{rackTonight(state, p).map(d => d.then !== null &&
            <img src={pieceImage(d.f, d.then + 1)} alt={FRUIT[d.f].name + ' ' + (d.then + 1)} />)}</span><strong>${state.players[p].cash} left</strong></div>
        ))}</div>}
        {!after && <div class="sl-pb-r"><span>Build cost ${cost}</span><b>${pl.cash} → ${pl.cash - cost}</b></div>}
        <p class="de-p">{upgradeText(id)}</p>
        {pl.upgrades.map((u) => (
          <div class="de-row de-owned">
            {portrait && printCard('upgrade', u) ? <img class="pt-print" src={printCard('upgrade', u)} alt="" /> : <CardArt class="de-art" src={upgradeArt(u)} alt="" w={ART_SIZE.small[0]} h={ART_SIZE.small[1]} focus={upgradeFocus(u)} />}
            <span class="de-tx"><b>{UPGRADES[u].title}</b><small>Already built</small></span>
          </div>
        ))}
        {foot && <div class="sl-hint good">{foot}</div>}
        {why && <div class="sl-hint bad" role="note">{why}</div>}
        {id === 'specialty' && !why && <SpecialtyPick s={s} p={p} fruit={fruit} onFruit={onFruit} />}
      </div>
    </div>
  );
}

/**
 * The evening's sheet in a Dice Market, in the evening's place on the table (Game.tsx), with its own foot: Lights out
 * ("Keep $7 · Start Day 2"), or, with an upgrade open, Back beside "Build for $4" (the browser tests press
 * `.ev-lock .btn.primary`).
 */
export function DiceEveningSheet({ s, p, onUpgrade, onCard, onShade, onKeep, onDone }: {
  s: GameState; p: number; onUpgrade: (u: UpgradeId, fruit?: FruitId) => void; onCard: (i: number) => void;
  onShade?: (f: FruitId | null) => void; onKeep?: (pick: number) => void; onDone: () => void;
}) {
  const [view, setView] = useState<EveningView>(null);
  const [fruit, setFruit] = useState<FruitId | null>(null);
  const [intro, setIntro] = useState(() => marketDayIntro(s, p));
  const root = useRef<HTMLDivElement>(null);
  const pl = s.players[p];
  const open = view && view !== 'all' ? view : null;
  const can = open !== null && isDraftNight(s) && offersTonight(s, p).includes(open) && canUpgrade(s, p, open) === null;
  // the page lies from under the top bar down over your rack: the rack is listed on it (game/reach.ts)
  useReach(root, 'bar', true);
  useLayoutEffect(() => { if (root.current) root.current.scrollTop = 0; }, [view]);
  const build = () => {
    if (!open || !can) return;
    noteOffer(p, open, boxOf(root.current?.querySelector('.de-big')));
    setView(null);
    onUpgrade(open, open === 'specialty' ? fruit ?? specialtyPick(s, p) : undefined);
  };
  const last = s.day >= s.config.days;
  return (
    <>
      <div class="mid-panel mid-evening fm-sheet sh-evening de-sheet" ref={root} onClick={(e) => e.stopPropagation()}>
        <DiceEveningPanel s={s} p={p} view={view} onView={setView} onCard={onCard} onShade={onShade} onKeep={onKeep} fruit={fruit} onFruit={setFruit} />
      </div>
      <div class="pp-lock ev-lock de-lock" data-two={open ? '' : undefined}>
        {open
          ? (
            <>
              <button type="button" class="de-back" data-a="de-back" onClick={(e) => { e.stopPropagation(); setView(null); }}>Back</button>
              <button type="button" class="btn primary wide big" disabled={!can} onClick={(e) => { e.stopPropagation(); build(); }}>
                Build for ${upgradePrice(open)}<small class="btn-sub">{can ? (pl.upgrades.length + 1 >= MAX_UPGRADES ? 'Fills your final slot' : `$${pl.cash} → $${pl.cash - upgradePrice(open)}`) : 'Not tonight'}</small>
              </button>
            </>
          )
          : (
            <button type="button" class="btn primary wide big" onClick={(e) => { e.stopPropagation(); onDone(); }}>
              {portrait && isDraftNight(s) && offersTonight(s,p).length && pl.upgrades.length < MAX_UPGRADES
                ? `Lights out · Keep $${pl.cash}`
                : <>Lights out<small class="btn-sub">{last ? 'The market closes' : `Keep $${pl.cash} · Start Day ${s.day + 1}`}</small></>}
            </button>
          )}
      </div>
      {intro && <MarketDayPopup s={s} p={p} offers={isDraftNight(s) ? offersTonight(s, p) : []} onDone={() => { marketDayRead(); setIntro(false); }} />}
    </>
  );
}
