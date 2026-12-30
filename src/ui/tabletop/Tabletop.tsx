import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FRUIT, FAVOURS, UPGRADES, prefOf, type FruitId } from '../../engine/data';
import { canPlayFavour, count, rowCustomers, shelfSize, canBuy, type Customer } from '../../engine/game';
import { buyLine, buyingRow, cardUp } from '../diceBuy';
import { rackTonight } from '../diceEvening';
import { CustomerTag } from '../eventPrice';
import { TodayPrices } from '../printedCards';
import { posterLabel, posterLines } from '../dicePoster';
import { PREF_DIE } from '../diceMode';
import { dieWords } from '../diceSell';
import { shownCash, useCashShown } from '../cashShown';
import { shownFavours } from '../rushShown';
import { shownRackCount, shownStock } from '../stockShown';
import { shownBought, shownBoughtCount, cardShown } from '../tableShown';
import { TurnRail } from './TurnRail';
import { StallOrders } from '../orderCards';
import { FavourDeck, saleAt } from '../game/saleMotion';
import { isReduced } from '../motion';
import { fruitIcon, coinFace, closed, priceLeaf, fruits, seatColor } from './assets';
import { printBack, printCard } from './printIndex';
import { Print, Inspection } from './Print';
import { failTabletop, setView, usePov } from './preference';
import { ContestProvider, CardContest, ContestControls, useContest, Book } from './contest';
import { Wholesale } from './Wholesale';
import { Orders, Auction } from './Orders';
import { Evening, EveningControls } from './Evening';
import { Delivery } from './Delivery';
import { createScene } from './scene';
import { pendingReturns, rackCount, rackStock } from './rackStock';
import { returnIds } from './pieceMotion';
import type { TableProps } from './types';
import './tabletop.css';
import { keeperId, positionAt } from './pov/seats';
import './pov/pov.css';

type Props = TableProps & { undoable: boolean };
const measure = () => {
  const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  return { scale, width: Math.min(2680, window.innerWidth / scale) };
};
function lowQuality() {
  try { return localStorage.getItem('fm-lite') === 'yes'; } catch { return false; }
}

export function Tabletop(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const backdrop = useRef<HTMLCanvasElement>(null);
  const [size, resize] = useState(measure);
  const [low, quality] = useState(lowQuality);
  const { s, c, viewer, t } = props;
  const covered = c.handoffDue;
  const pov = usePov();
  const market = useRef<HTMLCanvasElement>(null);
  const [looking, look] = useState(false);
  const [notice, setNotice] = useState(false);
  const panorama = looking && pov && !covered && !t.orderUp && !c.menu;
  useLayoutEffect(() => {
    if (!pov || covered) return;
    const target = market.current;
    const stage = root.current;
    if (!target || !stage) return;
    let live = true;
    let dispose: (() => void) | undefined;
    const fallback = (error: unknown) => {
      if (!live) return;
      console.warn('Switching to Tabletop after a POV rendering error.', error);
      setNotice(true);
      setView('tabletop');
    };
    void import('./pov/camera').then(({ createMarket }) => {
      if (live) dispose = createMarket(target, stage, fallback);
    }).catch(fallback);
    return () => { live = false; dispose?.(); };
  }, [pov, covered]);
  useEffect(() => {
    look(false);
  }, [pov, covered, s.phase, s.day, c.menu, t.orderUp]);
  useEffect(() => {
    if (!panorama) return;
    const leave = (e: KeyboardEvent) => { if (e.key === 'Escape') look(false); };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [panorama]);
  useLayoutEffect(() => {
    const el = root.current;
    const surface = canvas.current;
    if (!el || !surface || !backdrop.current) return;
    try {
      const scene = createScene(surface, el, backdrop.current, failTabletop);
      // Include nested controls which re-render without a turn change (e.g. price dials).
      const watcher = new MutationObserver(() => scene.sync());
      watcher.observe(el, { childList:true, subtree:true, attributes:true,
        attributeFilter:['data-pov','data-panorama','data-phase','data-day','data-returns','data-quality','data-motion','data-covered','data-token','data-value','data-piece','data-slots','class','hidden'] });
      const fit = () => resize(measure());
      window.addEventListener('resize', fit);
      return () => { window.removeEventListener('resize', fit); watcher.disconnect(); scene.dispose(); };
    } catch { failTabletop(); }
  }, []);
  return <div class="pc-stage" ref={root} style={{width:size.width,transform:'translate(-50%,-50%) scale(' + size.scale + ')'}}
    data-pov={pov || undefined} data-panorama={panorama || undefined} data-self={keeperId(s.players[viewer].avatar)}
    data-viewer={viewer} data-phase={s.phase} data-day={s.day} data-covered={String(covered)} data-motion={isReduced() ? 'reduced' : 'normal'} data-quality={low ? 'low' : 'full'}
    onKeyDownCapture={e => { if (e.repeat && ['Enter',' '].includes(e.key)) { e.stopPropagation(); e.preventDefault(); } }}>
    {pov && !covered && <canvas class="pov-market" aria-hidden="true" ref={market} />}
    {notice && !pov && <button class="pov-notice" onClick={() => setNotice(false)}>POV unavailable. Using Tabletop. ×</button>}
    {panorama && <button class="pov-back" data-a="play-view" autoFocus onClick={() => look(false)}>Back to play <small>Esc</small></button>}
    <canvas ref={backdrop} aria-hidden="true" class="pc-backdrop" />
    <canvas ref={canvas} aria-hidden="true" class="pc-surface" />
    {covered ? <div class="pc-wait">Passing the table…</div> :
      <ContestProvider {...props}>
        <Inspection key={[viewer,s.phase,s.day,c.night].join('-')}>
          <Board {...props} pov={pov} look={() => look(true)} width={size.width} low={low} change={() => {
            try { localStorage.setItem('fm-lite', low ? 'no' : 'yes'); } catch { /* Session setting only. */ }
            quality(!low);
          }} />
        </Inspection>
      </ContestProvider>}
  </div>;
}

function Board(props: Props & {width:number;low:boolean;change:()=>void;pov:boolean;look:()=>void}) {
  useCashShown();
  const {s,viewer,c,t,mine,low,change,pov} = props;
  const g = useContest();
  const receipt = saleAt({s, viewer, shared:c.shared}, g.at);
  const paid = (p:number) => receipt?.payments.some(x => x.player === p) || undefined;
  const [pick, select] = useState<number|null>(null);
  const drag = useRef<{f:FruitId;pos:number}|null>(null);
  const buying = ['morning','order','buy'].includes(s.phase);
  const tonight = s.phase === 'evening' && !c.night;
  const today = buying ? buyingRow(s) : rowCustomers(s);
  const forecast = buying ? s.nextForecast : s.forecast;
  const tomorrow = [...(forecast ? [forecast] : []), ...(buying ? s.nextQueue : s.queue)];
  const selected = today.find(card => card.id === pick);
  const active = s.phase === 'stall' ? c.active : props.opening || t.orderUp ? null : props.now;
  useEffect(() => {
    function clear(e:KeyboardEvent) { if (e.key === 'Escape') select(null); }
    window.addEventListener('keydown',clear);
    return () => window.removeEventListener('keydown',clear);
  }, []);
  const drop = () => {
    const tile = drag.current;
    if (mine && tile && (c.freeFruit !== null || !canBuy(s,viewer,tile.f,tile.pos))) c.pickMarket(tile.f,tile.pos);
    drag.current = null;
  };
  const who = s.players[viewer];
  const extra = props.width - 1920;
  return <>
    <div class="pc-brand"><strong>FRUIT<br/>MARKET</strong><span>Day {s.day} / {s.config.days}</span></div>
    <div class="pc-far">{s.players.slice(1).map((_,i) => {
      const p = (viewer+i+1)%s.players.length;
      const pl = s.players[p];
      const open = g.opened;
      const ready = s.phase === 'bid' && !!s.asks?.[p];
      // Today's buys are public only while the wholesale market is open.
      const taken = s.phase !== 'buy' ? [] : fruits.flatMap(f => {
        const track = pl.boughtFruit?.[f] ?? [];
        const pieces = track.flatMap((qty, pos) => Array.from({ length: qty }, (_, copy) => ({ f, pos, copy })));
        return pieces.slice(0, shownBought(p, f, pieces.length));
      });
      const seat = pov ? positionAt(i, s.players.length - 1) : null;
      return <div key={p} data-keeper={keeperId(pl.avatar)} class={'pc-other' + (active === p ? ' pc-turn' : '')} style={{'--seat':seatColor(p),left:seat ? 'calc(50% + '+seat.offset+'px)' : undefined}}>
        <div class="pc-stall-photo">
          <Print class="pc-avatar" src={printCard('shopkeeper',pl.avatar)} label={pl.name + ' · ' + pl.avatar}/>
          <StallOrders s={s} p={p} shown={c.orderShow} />
          {pl.upgrades.length > 0 && <div class="pc-rival-builds">{pl.upgrades.map(u =>
            <Print key={u} src={printCard('upgrade',u)} label={pl.name + ' · ' + UPGRADES[u].title} anchor={'upgrade-'+p+'-'+u} />
          )}</div>}
        </div>
        <div class="pc-person" data-paid={paid(p)} data-stall={p} data-a={'pay-seat-'+p}>
          <strong title={pl.name}><i style={{background:seatColor(p)}}/>{pl.name}</strong>
          <b data-a={'cash-'+p}>${shownCash(p,pl.cash)} <small> · {rackCount(s, p, g.settled, shownRackCount(p, s.rackCount?.[p] ?? count(pl.stock)))} on rack</small></b>
          {taken.length > 0 && <span class="pc-taken">{taken.map(({f,pos,copy})=>
            <i key={f+'-'+pos+'-'+copy} role="img" aria-label={dieWords(f, pos)}
              data-piece={f} data-value={pos+1} data-owner={p} data-zone="bought" data-token={`bought-${p}-${f}-${pos}-${copy}`}/>)}</span>}
        </div>
        <div class="pc-other-book">
          <div class={open ? 'pc-opened' : ''} data-wood="book">{fruits.map(f=>
            <img draggable={false} src={open ? priceLeaf(f,s.fruitAsks?.[p]?.[f] ?? null) : closed}
              alt={open && s.fruitAsks?.[p]?.[f] ? FRUIT[f].name + ' $' + s.fruitAsks[p]?.[f] : ''}/>)}</div>
          {open ? 'Revealed' : ready ? '✓ Locked' : active === p ? 'Taking turn' : 'Closed'}
        </div>
      </div>;
    })}</div>
    <div class="pc-tools">
      <button onClick={() => c.setMenu(true)}>Menu</button>
      <button onClick={() => setView('compact')}>Compact</button>
      <button aria-pressed={low} onClick={change}>{low ? 'Lite graphics' : 'Full graphics'}</button>
      <button class="pc-camera" data-a="pov" aria-pressed={pov} onClick={() => setView(pov ? 'tabletop' : 'pov')}>{pov ? 'Tabletop' : 'Shopkeeper POV'}</button>
      {pov && <button class="pov-look" data-a="look-up" disabled={t.orderUp} onClick={props.look}>Look up</button>}
      <Print class="pc-ref" src={printCard('reference','daily')} label="Daily reference" />
    </div>
    <Delivery {...props}/>
    <div class="pc-left-rail">
      <FavourDeck s={s} viewer={viewer} shared={c.shared} />
      <Orders {...props}/>
    </div>
    {tonight ? <div class="pc-night" style={{left:280+extra/2}}><Evening {...props}/></div> : <>
      <div class="pc-next">
        <div class="pc-next-note"><strong>{s.day < s.config.days ? 'Tomorrow' : 'Final day'}</strong>
          <span>{s.day < s.config.days ? 'Day ' + (s.day+1) : 'Most cash wins'}</span></div>
        {tomorrow.map(card => {
          const up = !!card.name && (!card.walkIn || (!t.together && !!card.seenBy?.includes(viewer)) || card.seenBy?.length === s.players.length);
          return <Print key={card.id} class="pc-small" src={up ? printCard('customer',card.name) : printBack(card.wants.map(w=>w.fruit))}
            label={up ? card.name : clues(card)} />;
        })}
        <div class="pc-phase"><strong>{t.orderUp ? 'Standing Order' : c.night ? 'Nightfall' :
          ({morning:'Morning',buy:'Buy',stall:'Offer',bid:'Price',reveal:'Rush'} as Record<string,string>)[s.phase]}</strong>
          <span>{t.orderUp ? 'Lowest bid wins' : c.night ? 'Age the rack' : buying ? 'Choose a customer to find their fruit' :
            s.phase === 'stall' ? 'Choose a tile, then a customer' : s.phase === 'bid' ? 'One ask per fruit' : 'Serve from left to right'}</span></div>
      </div>
      <div class="pc-row-label">Today <span>{today.length} customers · left to right</span></div>
      <div class="pc-row" key={s.day}
        data-returns={g.settled ? returnIds(s.players.flatMap((_,p) => pendingReturns(s,p))).join(' ') : undefined}
        style={{gap:Math.min(54+extra/6,Math.max(12,(1290+extra-206*today.length)/Math.max(1,today.length-1)))}}>
        {today.map((card,i) => {
          const flip = cardShown(card.id);
          const up = !!card.name && (buying ? cardUp(s,card,t.together ? null : viewer) : flip !== 'down' && flip !== 'out');
          const scout = !up && mine && c.scout !== null && s.queue.includes(card);
          const lines = up ? posterLines(s,card) : [];
          const adjusted = lines.some(l => l.beforeEvent !== undefined);
          const info = up ? posterLabel(s,card) : clues(card);
          const hasPick = buying && pick === card.id;
          const scale = Math.min(pov ? (buying ? .79 : .84) : 1,((1290+extra)/today.length-12)/206);
          return <div key={card.id} class="pc-slot" style={{width:206*scale}}>
            <div class={'pc-face ' + g.highlight(card) + (hasPick ? ' pc-match' : '')}
              style={{transform:'scale(' + scale + ')'}} data-offer-target={card.id} data-a={'dd-row-'+card.id}>
              <Print class={'pc-main' + (!buying && card.walkIn && up ? ' pc-flip' : '')} src={up ? printCard('customer',card.name) : printBack(card.wants.map(w=>w.fruit))}
                pinOnClick={buying && !scout} label={info} anchor={'customer-'+card.id} inspect={!g.selected}
                detail={adjusted ? <TodayPrices lines={lines} guest={!!card.guest}/> : info}
                action={scout ? () => c.pickWalkIn(card.id) : buying ? () => select(hasPick ? null : card.id) : undefined}>
                {adjusted && lines.map((l, row) => l.beforeEvent !== undefined &&
                  <span key={l.fruit} aria-hidden="true" class="pc-price-sticker" data-line={lines.length === 1 ? 'only' : row}>
                    <CustomerTag quote={l} />
                  </span>)}
              </Print>
              <b class="pc-number">{i+1}</b>
              {up && <div class="pc-demand">
                <strong>{PREF_DIE[card.pref ?? prefOf(card.name)]}</strong>
                {lines.map(l => <span key={l.fruit}>{l.qty}<img src={fruitIcon(l.fruit)} alt={FRUIT[l.fruit].name}/>
                  <CustomerTag quote={l} showPrevious={lines.length === 1}/>
                </span>)}
              </div>}
              {!up && <div class="pc-demand">{scout ? 'Peek at card' : 'Walk-in'}{card.wants.map(w=><img src={fruitIcon(w.fruit)} alt={FRUIT[w.fruit].name}/>)}</div>}
              {!buying && <CardContest {...props} card={card} index={i}/>}
            </div>
          </div>;
        })}
      </div>
      {buying && <div class="pc-buying" style={{left:285+extra/2}}>
        <Wholesale {...props} wanted={selected?.wants.map(w=>w.fruit) ?? []} drag={(f,pos)=>{drag.current={f,pos};}} cancel={()=>{drag.current=null;}}/>
      </div>}
    </>}
    <div class="pc-near" style={{left:24+extra/3}}>
      <Print class="pc-portrait" label={who.name + ' · ' + who.avatar} src={printCard('shopkeeper',who.avatar)}/>
      <StallOrders s={s} p={viewer} shown={c.orderShow} />
      <div class="pc-wallet" data-paid={paid(viewer)} data-a={'pay-seat-'+viewer}>
        <strong style={{borderColor:seatColor(viewer)}}>{who.name}</strong>
        <b data-a={'cash-'+viewer}>${shownCash(viewer,who.cash)}</b>
        <Coins cash={shownCash(viewer,who.cash)}/>
      </div>
      <Rack {...props} drop={drop}/>
      <TurnRail {...props}/>
    </div>
    <div class="pc-controls" style={{right:22+extra/3}}>
      {c.night ? <button class="pc-go" onClick={c.hurry}>Skip nightfall</button> :
        tonight ? <EveningControls {...props}/> : t.orderUp ? <Auction {...props}/> :
        buying ? <BuyActions {...props}/> : <ContestControls {...props}/>}
    </div>
  </>;
}

function clues(card:Customer) {
  return 'Walk-in · ' + card.wants.map(w=>FRUIT[w.fruit].name).join(' and ');
}

function Rack(props:Props & {drop:()=>void}) {
  const {s,c,viewer,t,drop} = props;
  const g = useContest();
  const pl = s.players[viewer];
  const hide = t.together || g.covered;
  const available = rackStock(s, viewer, g.settled, shownStock(viewer, pl.stock));
  // The first of two identical dice is the one picked. Number from the
  // opposite end so the same piece leaves its slot even for duplicates.
  const rack = hide ? [] : fruits.flatMap(f => available[f].flatMap((n,pos) =>
    Array.from({length:n},(_,copy)=>({f,pos,token:`rack-${viewer}-${f}-${pos}-${copy}`}))).reverse());
  const forecast = !hide && s.phase === 'evening' ? rackTonight(s,viewer) : [];
  const capacity = shelfSize(pl,s.config);
  const hand = hide ? [] : shownFavours(viewer,pl.favours);
  return <div class="pc-our-stall">
    <div class="pc-rack-head"><strong>{hide ? 'Private rack' : 'Your rack · ' + rack.length + ' / ' + capacity}</strong>
      {!hide && s.phase === 'stall' && <span>{count(pl.stock)-rack.length} placed · Green mangoes must ripen</span>}
      {!hide && s.phase === 'bid' && <span>{count(pl.stock)-rack.length} placed · Unoffered fruit stays here</span>}
      {!hide && s.phase === 'reveal' && !g.settled && <span>Unsold fruit returns after the Rush</span>}
    </div>
    <div class="pc-rack" data-offer-rack="" data-a="rack" data-wood="rack" data-slots={capacity}
      onDragOver={e => { if (props.mine) e.preventDefault(); }} onDrop={e => {e.preventDefault();drop();}}>
      {hide ? <b>{g.covered && c.activeHuman && !c.busy ? <button class="pc-go" onClick={g.uncover}>Show my rack</button> : 'Shared table · rack covered'}</b> :
        Array.from({length:capacity},(_,i) => {
          const tile = rack[i];
          if (!tile) return <div class="pc-empty" key={'empty'+i}/>;
          const {f,pos,token} = tile;
          const active = g.selected?.from === undefined && g.selected?.fruit === f && g.selected.pos === pos;
          const selected = active && rack.findIndex(x=>x.f===f && x.pos===pos)===i;
          const green = pos >= FRUIT[f].ripe.length;
          const after = forecast.filter(x=>x.f===f)[rack.slice(0,i).filter(x=>x.f===f).length];
          const can = g.canOffer && !green;
          return <button class={'pc-tile' + (selected ? ' pc-picked' : '')} key={token}
            data-a={'dd-die-'+f+'-'+pos} aria-pressed={!!selected}
            aria-label={dieWords(f,pos)} title={dieWords(f,pos)} disabled={!can}
            onPointerDown={e => { if (can) g.hand.begin(e, { fruit:f, pos }); }}
            onClick={()=> selected ? g.cancel() : g.select(f,pos)}>
            <span data-piece={f} data-value={pos+1} data-zone="rack" data-owner={viewer} data-token={token}/>
            <b>{pos+1}{after ? ' → ' + (after.then === null ? 'Lost' : after.then+1) : green ? ' Green' : ''}</b>
          </button>;
        })}
    </div>
    <div class="pc-hand">
      <strong>Favours</strong>
      {hand.length===0 && <small>{hide ? 'Covered' : 'None yet'}</small>}
      {hand.map((id,i) => {
        const ready = c.activeHuman && (!c.busy || c.ownBeat) && FAVOURS[id].when === s.phase && !canPlayFavour(s, viewer, i);
        return <Print class={'pc-mini' + (ready ? ' pc-usable' : '')} key={i} src={printCard('favour',id)}
          label={(ready ? 'Play ' : '') + FAVOURS[id].title} detail={s.config.r7 ? FAVOURS[id].text : undefined}
          action={ready ? ()=>c.playCard(i) : undefined}/>;
      })}
      {s.config.r7 && hand.length > 0 && <small class="r7-hand-label"><b>{FAVOURS[hand[0]].title}</b><br/>Before buying</small>}
      {!s.config.r7 && <><strong>Upgrades</strong>{!pl.upgrades.length && <small>None built</small>}
      {pl.upgrades.map(u => <Print class="pc-mini" key={u} src={printCard('upgrade',u)} label={UPGRADES[u].title}/>)}</>}
    </div>
  </div>;
}

function BuyActions({s,c,viewer,opening,mine,now,undoable,t}:Props) {
  const pl = s.players[viewer];
  const n = shownBoughtCount(viewer,pl.boughtToday);
  const morning = s.phase === 'morning';
  const status = buyLine(s,viewer,{opening,mine,now,shared:c.shared});
  return <div class="pc-contest">
    <Book prices={{}} label="Price book" />
    <div class="pc-decide">
      <b role="status">{morning ? 'Day ' + s.day + ' · Morning' : status.text}</b>
      {mine ? <>
        <span>{c.freeFruit !== null ? 'Choose your free piece' : c.scout !== null ? 'Pick a face-down walk-in' :
          Math.max(0,t.limit-n)+' purchases left · '+ Math.max(0,shelfSize(pl,s.config)-count(pl.stock))+' empty slots'}</span>
        <button disabled={!undoable} onClick={c.undo}>Undo purchase</button>
        <button class="pc-confirm" onClick={c.endBuy}>{n ? 'Done buying' : 'Pass buying'}</button>
      </> : morning && !c.busy ? <button class="pc-confirm" disabled={c.votedMe}
        onClick={c.proceed}>{c.votedMe ? 'Waiting for other stalls' : 'Start buying'}</button> :
        <button onClick={c.hurry} disabled={!c.busy && c.activeHuman}>{c.busy ? 'Skip animation' : 'Waiting for buyer'}</button>}
    </div>
  </div>;
}

function Coins({cash}:{cash:number}) {
  const values = [50,10,5,1];
  return <span aria-hidden="true">{values.map((v,i)=>{
    const n = Math.floor((i === 0 ? cash : cash%values[i-1])/v);
    return n > 0 && <i key={v}><img data-wood="coin" alt="" src={coinFace(v)}/>{n>1 && <small>×{n}</small>}</i>;
  })}</span>;
}
