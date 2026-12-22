// A receipt is public. The cards behind it are private, even on a shared device.
// Keep the sales and award separate: several stalls can be paid for one customer.
import { FAVOURS } from '../../engine/data';
import { partOn, rushSales, saleExtras, type GameState } from '../../engine/game';
import * as A from '../anim';
import { Face } from '../art';
import { shownCash } from '../cashShown';
import { useDiceRush } from '../diceRushShown';
import { coinFace, seatColor } from '../tabletop/assets';
import { printCard } from '../tabletop/printIndex';
import './saleMotion.css';

type View = { s:GameState; viewer:number; shared:boolean };
export function saleAt({s,viewer,shared}:View, at:number|null) {
  const result = s.results;
  if (!result || !at || s.phase !== 'reveal') return null;
  const rows = result.rush ?? [];
  const card = rows[at-1];
  const order = at === rows.length+1 ? result.order : null;
  if (!card && !order) return null;
  const seller = order ? order.holder : card.winner;
  const name = order ? order.name : card.name;
  const complete = order ? !order.short : card.complete;
  const reward = complete && result.favours.find(f => f.customer === name && f.player === seller);
  const mine = !shared && seller === viewer;
  const recipient = seller === null ? '' : mine ? 'You' : s.players[seller].name;
  const payments = order ? order.sales.map(x => ({ player:x.player, amount:x.n*x.price + order.back })) :
    rushSales(card).map(x => ({ player:x.player, amount:x.paid + saleExtras(x) }));
  const draw = reward ? {
    player:reward.player, recipient, pick:!!(mine && reward.choose),
    // Never use a rival's projected placeholder or the first card of a pending choice as a real face.
    face:mine && !reward.choose ? printCard('favour', reward.favour) : '',
    title:mine && !reward.choose ? FAVOURS[reward.favour]?.title : '',
  } : null;
  return { name, payments, draw, from:order ? ['order-due','dd-order','order-result'] : ['customer-'+card.customerId, 'dd-c'+card.customerId] };
}
type Sale = NonNullable<ReturnType<typeof saleAt>>;

function Deck() {
  return <img class="sale-pack" data-a="favour-deck" src={printCard('back','favour')} alt="Favour deck" draggable={false} />;
}
function Award({draw}:{draw:NonNullable<Sale['draw']>}) {
  return <div class="sale-award" role="status">
    <img src={draw.face || printCard('back','favour')} alt="" />
    <span>Order filled<b>{draw.recipient} · +1 Favour</b></span>
    {draw.pick ? <em>Choose 1 of 2</em> : draw.title && <em>{draw.title}</em>}
  </div>;
}
export function FavourDeck(props:View) {
  const sale = saleAt(props, useDiceRush());
  if (props.s.config.core || !partOn(props.s.config, 'favours')) return null;
  return <div class="sale-deck">
    <Deck/>
    {sale?.draw ? <Award draw={sale.draw}/> : <div><strong>Favours</strong>
      <span>Sell the most on a filled order to earn a card.</span></div>}
  </div>;
}

// During the Rush, the two strips above the customer row become the public stalls.
// Keep the same height so a sale never moves the card it came from.
export function RushSeats(props:View & {at:number}) {
  const {s,viewer,shared,at} = props;
  const sale = saleAt(props,at);
  return <>
    <div class="sale-stalls">
      {!s.config.core && partOn(s.config,'favours') && <Deck/>}
      {s.order.map(p => {
        const x = s.players[p];
        const name = !shared && p === viewer ? 'You' : x.name;
        const paid = sale?.payments.find(v => v.player === p);
        return <div key={p} class={'sale-seat' + (paid ? ' got' : '')} data-a={'pay-seat-'+p} style={{'--seat':seatColor(p)}}>
          <Face who={x.avatar} size={22} />
          <strong>{name}</strong>
          <b>{paid ? '+$'+paid.amount : '$'+shownCash(p,x.cash)}</b>
        </div>;
      })}
    </div>
    <div class="sale-result">
      {sale?.draw ? <Award draw={sale.draw}/> : !sale ? 'Prices revealed' :
        !sale.payments.length ? 'No sale' : <div class="sale-who" role="status">{sale.payments.map(x =>
          <b key={x.player}>{!shared && x.player === viewer ? 'You' : s.players[x.player].name} +${x.amount}</b>)}</div>}
    </div>
  </>;
}

/** Draw one visible payment from the card for each seller, staggered on a split.
 * The cash count starts only on landing. Skipping or losing an anchor still settles it. */
export async function paySeller(sale:Sale, p:number, amount:number, i:number) {
  if (A.hurried() || A.isReduced() || !amount) return;
  const coin = [50,10,5,1].find(v => amount >= v) ?? 1;
  await A.fly(sale.from, 'pay-seat-'+p, <span class="sale-payment" style={{'--seat':seatColor(p)}}>
    <img alt="" src={coinFace(coin)}/><b>+${amount}</b>
  </span>, {path:'low', delay:120*i, duration:570, arc:18, endScale:.78, swell:false});
}

/** Face-down from the deck, face up only in the recipient's private hand. */
export async function drawFavour(draw:NonNullable<Sale['draw']>, live:()=>boolean) {
  if (A.hurried() || A.isReduced()) return;
  await A.wait(450);
  if (!live() || A.hurried()) return;
  const back = printCard('back','favour');
  await Promise.all(Array.from({length:draw.pick ? 2 : 1},(_,i)=>
    A.fly('favour-deck', 'pay-seat-'+draw.player,
      <span class="sale-draw"><img alt="" src={draw.face || back} />{i === 0 && <b>{draw.pick ? 'Keep 1 of 2' : '+1 Favour'}</b>}</span>,
      {path:'low', arc:14, duration:640, delay:i*105, endScale:.55, swell:false})));
}
