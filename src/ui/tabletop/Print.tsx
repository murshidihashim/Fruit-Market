import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';

interface Face {
  src: string;
  label: string;
  detail?: ComponentChildren;
}
interface Focus extends Face { left: boolean; button: HTMLButtonElement }
const Lens = createContext<{
  start:(face:Focus)=>void; end:()=>void; pin:(face:Focus)=>void;
} | null>(null);

/** The lens only exists for a currently mounted, visible printed face. */
export function Inspection({ children }: { children: ComponentChildren }) {
  const [preview, show] = useState<Focus | null>(null);
  const [pinned, pin] = useState<Focus | null>(null);
  const timer = useRef<number>();
  const stop = useCallback(() => window.clearTimeout(timer.current), []);
  const end = useCallback(() => { stop(); show(null); }, [stop]);
  const close = useCallback(() => { end(); pin(null); }, [end]);
  useEffect(() => {
    const key = (e:KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const away = (e:PointerEvent) => {
      if (!(e.target as Element).closest('.pc-print, .pc-lens')) close();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', away);
    return () => { stop(); window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', away); };
  }, [close,stop]);
  const face = pinned ?? preview;
  return <Lens.Provider value={{
    start: (f) => { stop(); timer.current = window.setTimeout(() => { if (f.button.isConnected) show(f); }, 360); },
    end, pin: (f) => { end(); pin(pinned?.button === f.button ? null : f); },
  }}>
    {children}
    {face && face.button.isConnected && <aside class={'pc-lens ' + (face.left ? 'pc-west' : '') + (pinned ? ' pc-pin' : '')} aria-label={face.label}>
      <img src={face.src} alt={face.label} />
      {face.detail && <strong>{face.detail}</strong>}
      {pinned && <button type="button" onClick={close} aria-label="Close enlarged card">×</button>}
    </aside>}
  </Lens.Provider>;
}

export function Print({src,label,detail,action,anchor,pinOnClick,inspect = true, children, ...props}: Face & {
  children?:ComponentChildren; class?:string; pinOnClick?:boolean; action?:()=>void; anchor?:string; inspect?:boolean;
}) {
  const lens = useContext(Lens);
  const position = (button:HTMLButtonElement) => ({
    src, label, detail, button, left:button.getBoundingClientRect().left > window.innerWidth / 2,
  });
  return <button type="button" class={'pc-print ' + (props.class ?? '')} data-wood="card" data-a={anchor}
    aria-label={label} onPointerEnter={e => { if (inspect && e.pointerType !== 'touch') lens?.start(position(e.currentTarget)); }}
    onFocus={e => { if (inspect && e.currentTarget.matches(':focus-visible')) lens?.start(position(e.currentTarget)); }}
    onBlur={lens?.end} onPointerLeave={lens?.end} onClick={e => {
      lens?.end();
      action?.(); if (inspect && (!action || pinOnClick)) lens?.pin(position(e.currentTarget));
    }}>
    <img draggable={false} alt="" src={src} />
    {children}
  </button>;
}
