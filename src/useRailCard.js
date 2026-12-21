// Which rail card is open and where (spec 168). Opens after a short hover or at once on keyboard focus.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cardTop } from './waiting.js';

export const HOVER_DELAY = 300;
export const CARD_ID = 'rail-card';

export function useRailCard(route) {
  const [open, setOpen] = useState(null); // { id, iconTop }
  const [top, setTop] = useState(0);
  const timer = useRef(null);
  const close = () => { clearTimeout(timer.current); setOpen(null); };

  useEffect(() => close, [route]); // navigation closes the card and a pending hover
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', close); };
  }, []);

  // Rects are screen pixels while top is in the zoomed pixels of .app (text size), as in src/Bell.jsx.
  useLayoutEffect(() => {
    const el = open && document.getElementById(CARD_ID);
    if (!el) return;
    const scale = parseFloat(getComputedStyle(el.closest('.app') || document.documentElement).zoom) || 1;
    setTop(cardTop({ iconTop: open.iconTop / scale, cardHeight: el.offsetHeight, viewport: window.innerHeight / scale }));
  });

  const show = (id, el, delay) => {
    clearTimeout(timer.current);
    const run = () => setOpen({ id, iconTop: el.getBoundingClientRect().top });
    if (delay) { setOpen(null); timer.current = setTimeout(run, delay); } else run();
  };

  const handlers = (id) => ({
    onPointerEnter: (e) => show(id, e.currentTarget, HOVER_DELAY),
    onPointerLeave: close,
    onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) show(id, e.currentTarget, 0); },
    onBlur: close,
    onClick: close,
  });

  return { openId: open?.id ?? null, top, close, handlers };
}
