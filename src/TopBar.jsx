import { useEffect, useMemo, useRef, useState } from 'react';
import { characterGroups } from './games/index.js';
import { search, history, visit, move, canBack, canForward, isSearchKey, SHORTCUTS_HREF } from './nav.js';
import { matchesShortcut } from './shortcuts.js';
import BarTitle from './BarTitle.jsx';
import Bell from './Bell.jsx';
import { runningGames, runningChip } from '../electron/startup.cjs';
import { pinnedItems, recentItems, searchBoost } from './pins.js';
import { pinsEnv, charHref } from './pinsEnv.js';

const MAX = 8;

// Tittellinjen: søk i hele appen (Ctrl+K) og status for tidsmålingen.
export default function TopBar({ state, scrolled, title, setInbox }) {
  const playing = runningGames(state.playing, state.games);

  return (
    <div className={scrolled ? 'titlebar scrolled' : 'titlebar'}>
      <span className="bar-fill"><NavButtons /><BarTitle title={title} /></span>
      <Search games={state.games} pins={state.pins} />
      <span className="bar-status">
        <Bell inbox={state.inbox} setInbox={setInbox} />
        {state.settings.demo && <a className="demo-chip" href="#/settings" title="Sample data is shown. Turn it off in Settings.">Demo data</a>}
        {state.settings.paused ? (
          <a className="status-chip paused" href="#/settings" title="No new sessions are recorded">Tracking paused</a>
        ) : playing.length ? (
          <a className="status-chip on" href={`#/game/${playing[0].id}`} title={`Recording play time: ${playing.map((g) => g.name).join(', ')}`}>
            <i />{runningChip(playing)}
          </a>
        ) : (
          <span className="status-chip" title="Atlas records play time while it runs in the tray"><i />Tracking</span>
        )}
      </span>
    </div>
  );
}

// Tilbake/frem: knapper, musens sideknapper og Alt+venstre/høyre.
function NavButtons() {
  const [h, setH] = useState(() => history(location.hash));
  const ref = useRef(h);
  ref.current = h;
  const goRef = useRef(() => {});

  useEffect(() => {
    const go = (d) => {
      const next = move(ref.current, d);
      if (next === ref.current) return;
      ref.current = next;
      setH(next);
      location.hash = next.stack[next.i];
    };
    const onHash = () => {
      const next = visit(ref.current, location.hash);
      if (next !== ref.current) { ref.current = next; setH(next); }
    };
    const onKey = (e) => {
      if (matchesShortcut('back', e)) { e.preventDefault(); go(-1); }
      else if (matchesShortcut('forward', e)) { e.preventDefault(); go(1); }
    };
    // Knapp 3 og 4 er musens tilbake- og fremknapp.
    const onMouse = (e) => {
      if (e.button === 3) { e.preventDefault(); go(-1); }
      else if (e.button === 4) { e.preventDefault(); go(1); }
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouse);
    goRef.current = go;
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouse);
    };
  }, []);

  return (
    <span className="nav-btns">
      <button className="icon-btn" disabled={!canBack(h)} onClick={() => goRef.current(-1)} title="Back (Alt+Left)" aria-label="Back">‹</button>
      <button className="icon-btn" disabled={!canForward(h)} onClick={() => goRef.current(1)} title="Forward (Alt+Right)" aria-label="Forward">›</button>
    </span>
  );
}

function Search({ games, pins }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef(null);
  const closing = useRef(0);

  useEffect(() => {
    const onKey = (e) => {
      if (isSearchKey(e)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Pins og nylig besøkt kommer først i lista, og vises før noe er skrevet.
  const boost = useMemo(() => {
    const env = pinsEnv(games);
    return searchBoost(pinnedItems(pins, env, charHref), recentItems(pins, env), MAX);
  }, [games, pins]);
  const results = useMemo(() => search(q, games, characterGroups(games), { max: MAX, ...boost }), [q, games, boost]);

  const go = (r) => {
    if (!r) return;
    if (r.href === SHORTCUTS_HREF) window.dispatchEvent(new Event('atlas:shortcuts'));
    else location.hash = r.href;
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="search-box">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input ref={input} value={q} placeholder="Search games and characters" aria-label="Search games and characters" spellCheck={false}
        onChange={(e) => { setQ(e.target.value); setSel(0); setOpen(true); }}
        // Lukk litt etter blur (så et klikk i lista rekker å treffe), men ikke hvis feltet får fokus igjen før det.
        onFocus={() => { clearTimeout(closing.current); setOpen(true); }}
        onBlur={() => { closing.current = setTimeout(() => setOpen(false), 120); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          else if (e.key === 'Enter') go(results[sel]);
          else if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); }
        }} />
      {!q && <span className="kbd">Ctrl K</span>}
      {open && (q.trim() || results.length > 0) && (
        <div className="search-results">
          {results.length ? results.map((r, i) => (
            <button key={r.href} className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)} onMouseDown={(e) => { e.preventDefault(); go(r); }}>
              {r.icon ? <img src={r.icon} alt="" className={r.round ? 'round' : ''} /> : <span className="ph" />}
              <span>{r.label}</span>
              <span className="muted">{r.hint}</span>
            </button>
          )) : <div className="muted none">No matches</div>}
        </div>
      )}
    </div>
  );
}
