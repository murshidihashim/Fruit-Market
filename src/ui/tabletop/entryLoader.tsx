import { useEffect, useState } from 'preact/hooks';
import { failTabletop } from './preference';

// Keep the desktop art, menu and styles out of the phone's idle screen preloader.
let entry: typeof import('./entry') | undefined;
export function useTableEntry(enabled: boolean) {
  const [screen, setScreen] = useState(entry);
  useEffect(() => {
    if (!enabled || screen || import.meta.env.MODE === 'single') return;
    let live = true;
    void import('./entry').then((screen) => {
      entry = screen;
      if (live) setScreen(screen);
    }, () => {
      if (live) failTabletop();
    });
    return () => { live = false; };
  }, [enabled, screen]);
  return enabled ? screen : undefined;
}
