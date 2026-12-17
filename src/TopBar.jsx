import { useEffect, useMemo, useRef, useState } from 'react';
import { CHARACTERS, shortName } from './genshin.js';
import { crumbs, search } from './nav.js';

const MAX = 8;

// Tittellinjen: hvor du er, søk i hele appen (Ctrl+K) og status for tidsmålingen.
export default function TopBar({ state, route, scrolled }) {
  const trail = crumbs(route, state.games);

  const playing = (state.playing || []).map((p) => state.games.find((g) => g.id === p)).filter(Boolean);

  return (
    <div className={scrolled ? 'titlebar scrolled' : 'titlebar'}>
      <nav className="crumbs">
        {trail.map((c, i) => (
          <span key={i}>
            {i > 0 && <i>/</i>}
            {c.href && i < trail.length - 1 ? <a href={c.href}>{c.label}</a> : <b>{c.label}</b>}
          </span>
        ))}
      </nav>
      <Search games={state.games} />
      <span className="bar-status">
        {state.settings.demo && <a className="demo-chip" href="#/settings" title="Sample data is shown. Turn it off in Settings.">Demo data</a>}
        {state.settings.paused ? (
          <a className="status-chip paused" href="#/settings" title="No new sessions are recorded">Tracking paused</a>
        ) : playing.length ? (
          <a className="status-chip on" href={`#/game/${playing[0].id}`} title={`Recording play time: ${playing.map((g) => g.name).join(', ')}`}>
            <i />Playing {playing[0].short || playing[0].name}{playing.length > 1 ? ` +${playing.length - 1}` : ''}
          </a>
        ) : (
          <span className="status-chip" title="Atlas records play time while it runs in the tray"><i />Tracking</span>
        )}
      </span>
    </div>
  );
}

function Search({ games }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => search(q, games, CHARACTERS, { max: MAX, label: shortName }), [q, games]);

  const go = (r) => {
    if (!r) return;
    location.hash = r.href;
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="search-box">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input ref={input} value={q} placeholder="Search games and characters" spellCheck={false}
        onChange={(e) => { setQ(e.target.value); setSel(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          else if (e.key === 'Enter') go(results[sel]);
          else if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); }
        }} />
      {!q && <span className="kbd">Ctrl K</span>}
      {open && q.trim() && (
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
