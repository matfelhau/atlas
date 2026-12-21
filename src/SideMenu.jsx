import MenuIcon from './MenuIcon.jsx';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { menuModel, menuMaxHeight, scrollToShow, menuWidth, pickerLabel, pickerNext } from './sideMenu.js';

function Chevron({ open }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={open ? 'M2 3.5 5 6.5 8 3.5' : 'M3.5 2 6.5 5 3.5 8'} />
    </svg>
  );
}

const readWidth = () => (typeof window === 'undefined' ? 'wide' : menuWidth(window.innerWidth));

// 'wide' or 'narrow'. Re-renders only when the answer changes.
export function useMenuWidth() {
  const [width, setWidth] = useState(readWidth);
  useEffect(() => {
    const on = () => setWidth(readWidth());
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return width;
}

// Bring the active link into view by moving the scroll of the menu (or the open list) only.
function reveal(box) {
  const link = box?.querySelector('a.on');
  if (!link) return;
  const next = scrollFor(box, link);
  if (next !== box.scrollTop) box.scrollTop = next;
}

// The app remounts the page on every route change, so the picker that opened a page hands focus to its successor.
let chosen = null;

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
  // The floating list may get shorter than the column's 120 px floor, so it always ends above the page bottom.
  const min = nav.classList.contains('ws-list') ? 44 : undefined;
  nav.style.maxHeight = `${menuMaxHeight({ viewport: main.getBoundingClientRect().bottom / scale, top, min })}px`;
  if (!keepLink && !keepFocus) return;
  // If both cannot fit, move only as far as needed for the focused control.
  let next = keepLink ? scrollFor(nav, link) : nav.scrollTop;
  if (keepFocus && scrollFor(nav, focused, next) !== next) next = scrollFor(nav, focused);
  if (next !== nav.scrollTop) nav.scrollTop = next;
}

function scrollFor(nav, link, scrollTop = nav.scrollTop) {
  return scrollToShow({ scrollTop, height: nav.clientHeight, itemTop: link.offsetTop, itemHeight: link.offsetHeight });
}

// One menu in two widths (spec 208): a column, or in small windows a button that opens the same sections as a list.
// `width` and `startOpen` are for tests and screenshots.
export default function SideMenu({ menu, current, label, closed = [], onToggle, width, startOpen = false }) {
  const ref = useRef(null);
  const button = useRef(null);
  const list = useRef(null);
  const uid = useId();
  const auto = useMenuWidth();
  const narrow = (width || auto) === 'narrow';
  const [open, setOpen] = useState(startOpen);
  const listOpen = narrow && open;
  const focusList = useRef(false);
  const model = menuModel(menu, { current, closed });
  const { sections } = model;
  const shape = sections.map((s) => `${s.key}:${s.open ? 1 : 0}:${s.shown.length}`).join('|');

  // Read before React swaps the two layouts: was focus inside the menu when the window crossed the limit?
  const was = useRef(narrow);
  const held = useRef(false);
  if (was.current !== narrow) {
    held.current = !!ref.current?.contains(document.activeElement);
    was.current = narrow;
  }

  const send = (event) => {
    const next = pickerNext(open, event);
    setOpen(next.open);
    focusList.current = next.focus === 'active';
    if (next.focus === 'button') button.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (narrow && chosen?.label === label && chosen.href === window.location.hash) button.current?.focus({ preventScroll: true });
    chosen = null;
  }, []);

  const choose = (it) => {
    send('navigate');
    if (!it.external && it.href !== window.location.hash) chosen = { label, href: it.href };
  };

  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    if (narrow) { nav.style.maxHeight = ''; nav.scrollTop = 0; }
    else if (open) send('wide');
    if (!held.current) return;
    held.current = false;
    const target = narrow ? button.current : nav.querySelector('a.on') || nav.querySelector('.ws-label button');
    target?.focus({ preventScroll: true });
  }, [narrow]);

  useEffect(() => {
    const box = narrow ? list.current : ref.current;
    if (!box) return undefined;
    let frame = 0;
    let resizing = false;
    const later = (event) => {
      if (event.type === 'resize') resizing = true;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        fit(box, resizing);
        resizing = false;
      });
    };
    const main = box.closest('.main');
    fit(box);
    window.addEventListener('resize', later);
    main?.addEventListener('scroll', later, { passive: true });
    return () => { window.removeEventListener('resize', later); main?.removeEventListener('scroll', later); cancelAnimationFrame(frame); };
  }, [shape, narrow, listOpen]);

  useEffect(() => { if (!narrow) reveal(ref.current); }, [current, shape, narrow]);

  // Opening the list: focus the active link (or the first header) and bring it into view.
  useEffect(() => {
    if (!listOpen) return;
    if (focusList.current) {
      focusList.current = false;
      (list.current.querySelector('a.on') || list.current.querySelector('.ws-label button'))?.focus({ preventScroll: true });
    }
    reveal(list.current);
  }, [listOpen]);

  useEffect(() => {
    if (!listOpen) return undefined;
    const down = (e) => { if (!ref.current?.contains(e.target)) send('outside'); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); send('escape'); } };
    const route = () => send('route');
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('hashchange', route);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); window.removeEventListener('hashchange', route); };
  }, [listOpen]);

  if (!sections.length) return null;

  const draw = () => sections.map((sec) => {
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
            <a key={it.key} href={it.href} className={it.on ? 'on' : ''} aria-current={it.on ? 'page' : undefined} onClick={narrow ? () => choose(it) : undefined} aria-label={it.badge || it.count ? `${it.label}, ${it.badge ? it.badge.text : it.count}` : undefined}>
              <MenuIcon name={it.icon} /><span>{it.label}</span>{it.badge ? <span className={it.badge.strong ? 'ws-count on' : 'ws-count'}>{it.badge.text}</span> : it.count ? <span className="ws-count">{it.count}</span> : null}
            </a>
          ))}
        </div>
      </div>
    );
  });

  if (!narrow) return <nav className="ws-menu" aria-label={label} ref={ref}>{draw()}</nav>;

  const pick = pickerLabel(model);
  // Only a Tab to another element closes; a click on the list's padding or scrollbar has no relatedTarget.
  const blur = (e) => { if (listOpen && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) send('blur'); };
  return (
    <nav className="ws-menu ws-pick" aria-label={label} ref={ref} onBlur={blur}>
      <button key="pick" type="button" className="btn" ref={button} aria-expanded={open} aria-controls={`${uid}pick`} aria-label={[label, pick.section, pick.page].filter(Boolean).join(', ')} onClick={() => send('toggle')}>
        {pick.section && <span className="muted">{pick.section}</span>}
        <span>{pick.page}</span>
        <Chevron open />
      </button>
      {open && <div key="list" className="ws-list" id={`${uid}pick`} ref={list}>{draw()}</div>}
    </nav>
  );
}
