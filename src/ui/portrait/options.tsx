import { useTabletop } from '../tabletop/preference';
import { fruits, pieceImage } from '../tabletop/assets';
import { printCard } from '../tabletop/printIndex';
import './options.css';

/** Share the same responsive choice as the board. Single-file exports have no external print assets. */
export function usePortraitOptions(dice?: boolean): boolean {
  const tabletop = useTabletop();
  return !!dice && !tabletop && import.meta.env.MODE !== 'single';
}

export function RoomDeck() {
  return (
    <div class="po-sample" aria-hidden="true">
      {['Kiki', 'Saleh', 'Rosa'].map((name) => <img alt="" src={printCard('shopkeeper', name)} />)}
      <div class="po-rack">{fruits.map((f, i) => <img alt="" src={pieceImage(f, 3 + i)} />)}</div>
    </div>
  );
}
