import MenuIcon from './MenuIcon.jsx';
import { useEffect, useId, useRef } from 'react';
import { menuModel, menuMaxHeight, scrollToShow } from './sideMenu.js';

function Chevron({ open }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={open ? 'M2 3.5 5 6.5 8 3.5' : 'M3.5 2 6.5 5 3.5 8'} />
    </svg>
  );
}

// Keeps the menu's bottom edge 12 px above the bottom of .main. Heights are read in the zoomed
// pixel space of .app (--ui-scale), the same way as src/Bell.jsx.
function fit(nav, resizing = false) {
  const main = nav.closest('.main');
  if (!main) return;
  // Keep a visible selection in view on resize, without undoing manual menu scrolling.
  const link = resizing && nav.querySelector('a.on');
  const focused = resizing && nav.querySelector('a:focus, button:focus');
  // scrollTop can be fractional at non-default zoom, while offsets are rounded.
  const visible = item => item && Math.abs(scrollFor(nav, item) - nav.scrollTop) <= 1;
  const keepLink = visible(link);
  const keepFocus = visible(focused);
  const scale = parseFloat(getComputedStyle(nav.closest('.app') || document.documentElement).zoom) || 1;
  // Removing the height limit even briefly can clamp scrollTop to zero.
  const top = nav.getBoundingClientRect().top / scale;
  nav.style.maxHeight = `${menuMaxHeight({ viewport: main.getBoundingClientRect().bottom / scale, top })}px`;
  if (!keepLink && !keepFocus) return;
  // If both cannot fit, move only as far as needed for the focused control.
  let next = keepLink ? scrollFor(nav, link) : nav.scrollTop;
  if (keepFocus && scrollFor(nav, focused, next) !== next) next = scrollFor(nav, focused);
  if (next !== nav.scrollTop) nav.scrollTop = next;
}

function scrollFor(nav, link, scrollTop = nav.scrollTop) {
  return scrollToShow({ scrollTop, height: nav.clientHeight, itemTop: link.offsetTop, itemHeight: link.offsetHeight });
}

export default function SideMenu({ menu, current, label, closed = [], onToggle }) {
  const ref = useRef(null);
  const uid = useId();
  const { sections } = menuModel(menu, { current, closed });
  const shape = sections.map((s) => `${s.key}:${s.open ? 1 : 0}:${s.shown.length}`).join('|');

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return undefined;
    let frame = 0;
    let resizing = false;
    const later = (event) => {
      if (event.type === 'resize') resizing = true;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        fit(nav, resizing);
        resizing = false;
      });
    };
    const main = nav.closest('.main');
    fit(nav);
    window.addEventListener('resize', later);
    main?.addEventListener('scroll', later, { passive: true });
    return () => { window.removeEventListener('resize', later); main?.removeEventListener('scroll', later); cancelAnimationFrame(frame); };
  }, [shape]);

  // Bring the active link into view by moving the menu's own scroll only.
  useEffect(() => {
    const nav = ref.current;
    const link = nav?.querySelector('a.on');
    if (!nav || !link) return;
    const next = scrollFor(nav, link);
    if (next !== nav.scrollTop) nav.scrollTop = next;
  }, [current, shape]);

  if (!sections.length) return null;
  return (
    <nav className="ws-menu" aria-label={label} ref={ref}>
      {sections.map((sec) => {
        const gid = `${uid}-${sec.key}`;
        return (
          <div key={sec.key} className="ws-sec">
            <div className="ws-label">
              <button type="button" aria-expanded={sec.open} aria-controls={gid} aria-label={sec.open ? undefined : `${sec.label}, ${sec.pages} ${sec.pages === 1 ? 'page' : 'pages'}`} onClick={() => onToggle?.(sec.key)}>
                <Chevron open={sec.open} />
                <span>{sec.label}</span>
                {!sec.open && <span className="ws-count">{sec.pages}</span>}
              </button>
            </div>
            <div id={gid}>
              {sec.shown.map((it) => (
                <a key={it.key} href={it.href} className={it.on ? 'on' : ''} aria-current={it.on ? 'page' : undefined}>
                  <MenuIcon name={it.icon} />{it.label}{it.count ? <span className="ws-count">{it.count}</span> : null}
                </a>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
