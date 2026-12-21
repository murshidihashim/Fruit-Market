import { useEffect, useState } from 'preact/hooks';
import { failTabletop } from './preference';

let loaded: typeof import('./Tabletop') | undefined;
export function useBoard(on: boolean) {
  const [board, set] = useState(loaded);
  useEffect(() => {
    if (!on || board || import.meta.env.MODE === 'single') return;
    let active = true;
    void import('./Tabletop').then((entry) => {
      loaded = entry;
      if (active) set(entry);
    }, () => { if (active) failTabletop(); });
    return () => { active = false; };
  }, [on, board]);
  return on ? board : undefined;
}
