import { useEffect, useState } from 'preact/hooks';

type Choice = 'auto' | 'tabletop' | 'pov' | 'compact';
const key = 'fruit-market:desktop-view';
const update = 'fm-view';
let failed = false;
let available: boolean | undefined;
let choice: Choice = 'auto';
try {
  const saved = localStorage.getItem(key);
  if (saved === 'pov' || saved === 'tabletop' || saved === 'compact') choice = saved;
} catch { /* A private window may only retain the choice in memory. */ }

export function setView(next: Choice) {
  choice = next;
  failed = false;
  if (next === 'compact') available = undefined;
  try { localStorage.setItem(key, next); } catch { /* Memory choice is sufficient. */ }
  window.dispatchEvent(new Event(update));
}

export function failTabletop() {
  failed = true;
  window.dispatchEvent(new Event(update));
}

function suitable() {
  if (typeof window === 'undefined' || import.meta.env.MODE === 'single') return false;
  if ((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) return false;
  return window.innerWidth >= 1200 && window.innerHeight >= 680 && window.innerWidth > window.innerHeight
    && !(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
}
function view() {
  if (!suitable() || failed || choice === 'compact') return false;
  if (available === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      available = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { available = false; }
  }
  return available;
}
function usePreference(read: () => boolean) {
  const [result, setResult] = useState(read);
  useEffect(() => {
    const refresh = () => setResult(read());
    refresh();
    window.addEventListener(update, refresh);
    window.addEventListener('resize', refresh);
    return () => {
      window.removeEventListener(update, refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [read]);
  return result;
}
const pov = () => choice === 'pov';
export const usePov = () => usePreference(pov);
export const useSuitable = () => usePreference(suitable);
export const useTabletop = () => usePreference(view);
