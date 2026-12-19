// What's new (#/whats-new, idé 86): alle endringer i Atlas, per versjon. Åpnes fra footeren.
// Versjoner til venstre, høydepunkter øverst, filter New/Improved/Fixed og punktene gruppert per område.
import { useEffect, useState } from 'react';
import { CHANGELOG, TYPES, HREF, pickVersion, counts, groupByArea, dateText, versionSub, seenOnShow } from '../changelog.js';

const TYPE_LABEL = Object.fromEntries(TYPES);

// Presentasjonsdel: tegnes i render-testen uten app-tilstand.
export function WhatsNewView({ log, entry, filter = 'all', onFilter = () => {}, onVersion = () => {} }) {
  if (!entry) {
    return (
      <div className="page whats-new">
        <div className="page-head"><h1>What's new</h1></div>
        <div className="empty"><span>No changes listed yet.</span></div>
      </div>
    );
  }
  const n = counts(entry.items);
  const groups = groupByArea(entry.items, filter);
  return (
    <div className="page whats-new">
      <div className="page-head"><h1>What's new</h1></div>
      <div className="wn-layout">
        <nav className="wn-versions" aria-label="Versions">
          {log.map((e) => (
            <button key={e.version} className="row-btn" aria-pressed={e.version === entry.version} onClick={() => onVersion(e.version)}>
              <span><b>{e.version}</b><span className="muted small">{versionSub(e)}</span></span>
            </button>
          ))}
        </nav>
        <div className="wn-body">
          <div className="wn-title">
            <h2>Atlas {entry.version}</h2>
            {entry.status === 'preview' && <span className="chip">Preview</span>}
            <span className="muted">{entry.status === 'preview' ? `In Preview since ${dateText(entry.date)}` : dateText(entry.date)}</span>
          </div>
          {entry.highlights.length > 0 && (
            <div className="wn-highlights">
              {entry.highlights.map((h) => (
                <section key={h.title} className="widget">
                  <b>{h.title}</b>
                  <span className="muted">{h.text}</span>
                </section>
              ))}
            </div>
          )}
          <div className="set-buttons" role="group" aria-label="Filter changes">
            {[['all', 'All'], ...TYPES].filter(([id]) => id === 'all' || n[id] > 0).map(([id, label]) => (
              <button key={id} className={filter === id ? 'chip on' : 'chip'} aria-pressed={filter === id} onClick={() => onFilter(id)}>{label} {n[id]}</button>
            ))}
          </div>
          {groups.length === 0 && <div className="empty"><span>Nothing matches this filter.</span></div>}
          {groups.map((g) => (
            <section key={g.area} className="widget wn-area">
              <div className="w-head">{g.area}</div>
              <ul>
                {g.items.map((it) => (
                  <li key={it.text}>
                    <span className={`wn-type ${it.type}`}>{TYPE_LABEL[it.type]}</span>
                    <span>{it.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function WhatsNew({ state, version = '', onSeen = () => {} }) {
  const [filter, setFilter] = useState('all');
  const entry = pickVersion(CHANGELOG, version, state?.app?.version);
  useEffect(() => {
    const key = seenOnShow(entry, state?.app?.version);
    if (key) onSeen(key);
  }, [entry?.version]);
  useEffect(() => { setFilter('all'); }, [entry?.version]);
  return (
    <WhatsNewView log={CHANGELOG} entry={entry} filter={filter} onFilter={setFilter}
      onVersion={(v) => { location.hash = `${HREF}/${v}`; }} />
  );
}
