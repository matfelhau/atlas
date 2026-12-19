import { useEffect, useMemo, useState } from 'react';
import { feed, staleChars, staleText, rowText, screenName, clock, FILTERS, STATUS, STALE_DAYS } from '../scanFeed.js';
import { ScannerOff } from './ScannerHealth.jsx';
import { forGame, emptyHint } from '../scannerHealth.js';

const SHOWN = 8;

// Scanner › Activity. Laster karakterdetaljer (kobling til spillets id) og gir resten til den rene visningen under.
export default function ScannerActivity({ game, mod, state, owned }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);
  const builds = state.builds?.[game.id];
  const demo = !!builds?.demo; // demo-skann er ikke ekte lesinger: ingen liste over uleste
  const now = Date.now();
  const name = (id) => mod.find(id)?.name || id;
  const stale = useMemo(() => (demo || !details ? null : staleChars(owned, builds?.chars, details, now, STALE_DAYS, name)), [demo, details, owned, builds]);
  return (
    <Activity log={forGame(state.scanlog, game.id)} now={now} gameName={game.short} scan={mod.scan} name={name} stale={stale} gameId={game.id} scannerOn={!!state.settings?.scanner} setScanner={(v) => window.atlas.setSetting('scanner', v)} />
  );
}

// Selve siden, uten datalasting (render-test i test/scanner-activity-render.test.mjs). stale: null = ukjent eller demo, vises ikke.
export function Activity({ log, now, name, stale, gameId, gameName = '', scan, scannerOn, setScanner, initialFilter = 'all' }) {
  const [filter, setFilter] = useState(initialFilter);
  const [all, setAll] = useState(false);
  const groups = feed(log, { filter, now });
  const empty = !(log?.entries || []).length;
  const list = stale ? (all ? stale : stale.slice(0, SHOWN)) : [];
  return (
    <div className="scanner">
      <p className="muted">Everything the scanner has read, newest first.</p>
      {!scannerOn && <ScannerOff setScanner={setScanner} />}
      <section className="widget">
        <div className="w-head">Scanner activity</div>
        {empty ? (
          <div className="empty">
            <span>No reads yet.</span>
            <span className="muted">{emptyHint(gameName)}</span>
          </div>
        ) : (
          <>
            <div className="set-buttons" role="group" aria-label="Filter reads">
              {FILTERS.map(([id, label]) => <button key={id} className={filter === id ? 'chip on' : 'chip'} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
            </div>
            {groups.length === 0 && <div className="empty"><span>Nothing matches this filter.</span></div>}
            {groups.map((g) => (
              <div key={g.label} className="jr-day">
                <div className="jr-day-head"><b>{g.label}</b></div>
                {g.rows.map((r) => (
                  <div key={`${r.at}-${r.char}-${r.screen}-${r.status}`} className="kv-row">
                    <span><span className="muted">{clock(r.at)}</span> {r.char ? name(r.char) : 'Unknown character'} · {screenName(r.screen, scan)}</span>
                    <span className="act-end">{rowText(r) && <span className="muted">{rowText(r)}</span>}<span className={STATUS[r.status].chip}>{STATUS[r.status].label}</span></span>
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
      </section>
      {stale && (
        <section className="widget">
          <div className="w-head">Not read in {STALE_DAYS} days</div>
          {stale.length === 0 ? <p className="muted">Every owned character was read in the last {STALE_DAYS} days.</p> : (
            <>
              {list.map((c) => (
                <div key={c.id} className="kv-row"><a href={`#/game/${gameId}/characters/${c.id}`}>{c.name}</a><span className="muted">{staleText(c)}</span></div>
              ))}
              {!all && stale.length > SHOWN && <button className="text-btn" onClick={() => setAll(true)}>{stale.length - SHOWN} more</button>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
