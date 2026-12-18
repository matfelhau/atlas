import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { firstEnabled, placeMenu, stepMenu } from './contextmenu.js';
import { matchesShortcut } from './shortcuts.js';

// Åpner høyreklikkmenyen: kall fra onContextMenu. items kommer fra src/contextmenu.js, run(item) kjører punkter uten href.
export function openMenu(e, items, run) {
  if (!items.length) return;
  e.preventDefault();
  e.stopPropagation();
  window.dispatchEvent(new CustomEvent('atlas:menu', { detail: { x: e.clientX, y: e.clientY, items, run } }));
}

// Én meny for hele appen (idé 87). Lukkes med Esc, klikk utenfor og rulling; piltaster og Enter virker.
export default function ContextMenu() {
  const [menu, setMenu] = useState(null);
  const [sel, setSel] = useState(-1);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const box = useRef(null);
  const from = useRef(null);

  useEffect(() => {
    const on = (e) => { from.current = document.activeElement; setMenu(e.detail); setSel(firstEnabled(e.detail.items)); };
    window.addEventListener('atlas:menu', on);
    return () => window.removeEventListener('atlas:menu', on);
  }, []);

  const close = (restore = true) => {
    setMenu(null);
    if (restore) from.current?.focus?.();
  };

  useLayoutEffect(() => {
    if (!menu || !box.current) return;
    const r = box.current.getBoundingClientRect();
    setPos(placeMenu(menu.x, menu.y, r.width, r.height, window.innerWidth, window.innerHeight));
    box.current.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const off = () => close(false);
    const onDown = (e) => { if (!box.current?.contains(e.target)) close(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('blur', off);
    window.addEventListener('resize', off);
    window.addEventListener('scroll', off, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('blur', off);
      window.removeEventListener('resize', off);
      window.removeEventListener('scroll', off, true);
    };
  }, [menu]);

  if (!menu) return null;
  const pick = (it) => {
    if (!it || it.sep || it.disabled) return;
    close(false);
    if (it.href) location.hash = it.href;
    else menu.run?.(it);
  };
  const onKey = (e) => {
    if (matchesShortcut('close', e)) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => stepMenu(menu.items, i, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => stepMenu(menu.items, i, -1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(menu.items[sel]); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
  };

  return (
    <div className="ctx" role="menu" ref={box} tabIndex={-1} style={pos} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {menu.items.map((it, i) => it.sep ? <div key={i} className="ctx-sep" role="separator" /> : (
        <button key={it.id} role="menuitem" className={`${i === sel ? 'on' : ''}${it.danger ? ' danger' : ''}`} disabled={it.disabled} aria-disabled={it.disabled || undefined}
          onMouseEnter={() => !it.disabled && setSel(i)} onClick={() => pick(it)}>
          <span>{it.label}</span>{it.hint && <span className="kbd">{it.hint}</span>}
        </button>
      ))}
    </div>
  );
}
