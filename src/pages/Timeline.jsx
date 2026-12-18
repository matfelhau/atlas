import Seasons from './Seasons.jsx';
import { uiDate as fmt, shortGame } from '../labels.js';
import { useEffect, useMemo, useState } from 'react';
import { characterGroups, gameModule } from '../games/index.js';
import { evaluate } from '../achievements.js';
import { collectionItems } from '../collection.js';
import { weeklyTracks, milestones, monthAgo, heatLevel, showMonthAgo } from '../timeline.js';
import { duration, dayKey } from '../time.js';

const KINDS = { version: 'Version', character: 'Character', achievement: 'Achievement', note: 'Note' };

// Hele året som spor per spill. Rute: #/timeline eller #/timeline/2026.
export default function Timeline({ state, year: wanted }) {
  const now = new Date();
  const year = Number.isInteger(wanted) ? wanted : now.getFullYear();
  const groups = useMemo(() => characterGroups(state.games), [state.games]);
  // Byggbildene er nøklet på spillets egen id; samme oppslag som Collection.
  const [keys, setKeys] = useState({});
  useEffect(() => {
    let live = true;
    groups.forEach(({ game }) => {
      gameModule(game.id)?.loadDetails?.().then((d) => {
        if (live) setKeys((k) => ({ ...k, [game.id]: Object.fromEntries(Object.entries(d.characters || {}).map(([slug, c]) => [slug, c.enka])) }));
      });
    });
    return () => { live = false; };
  }, [groups]);

  const input = useMemo(() => ({
    sessions: state.sessions, games: state.games, notes: state.notes || {},
    achievements: evaluate({ sessions: state.sessions, owned: state.owned, games: state.games }),
    collection: collectionItems(groups, state.owned, { obtained: state.obtained, history: state.history, banners: state.banners }, { historyKey: (gid, c) => keys[gid]?.[c.id] }),
  }), [state.sessions, state.games, state.notes, state.owned, state.obtained, state.history, state.banners, groups, keys]);

  const { weeks, tracks } = useMemo(() => weeklyTracks(state.sessions, year), [state.sessions, year]);
  const marks = useMemo(() => milestones(input, year), [input, year]);
  const ago = useMemo(() => monthAgo(input, Date.now()), [input]);
  const byId = Object.fromEntries(state.games.map((g) => [g.id, g]));
  const years = [];
  for (let y = now.getFullYear(); y >= now.getFullYear() - 4; y--) years.unshift(y);
  const weekOf = (at) => weeks.findIndex((w) => at >= w.from && at < w.to);

  return (
    <div className="page timeline-page">
      <header className="page-head">
        <h1>Timeline</h1>
        <span className="muted">{year}</span>
        <div className="seg">
          {years.map((y) => <a key={y} className={y === year ? 'on' : ''} href={`#/insights/timeline/${y}`}>{y}</a>)}
        </div>
      </header>

      <div className="widget">
        <div className="w-head">Your year by week<span className="w-note">{marks.length} milestones</span></div>
        {!tracks.length && <div className="empty muted">No play time recorded in {year}.</div>}
        {tracks.length > 0 && (
          <div className="tlw-grid" style={{ '--weeks': weeks.length }}>
            <div className="tlw-row tlw-marks">
              <span />
              <div className="tlw-strip">
                {marks.map((m, i) => (
                  <i key={i} className={`tlw-mark ${m.kind}`} style={{ gridColumn: weekOf(m.at) + 1 }} title={`${fmt(m.at, { day: 'numeric', month: 'short' })} · ${KINDS[m.kind]}: ${m.label}`} />
                ))}
              </div>
            </div>
            {tracks.map((t) => {
              const g = byId[t.game];
              return (
                <div key={t.game} className="tlw-row" style={{ '--accent': g?.accent }}>
                  <span className="tlw-name" title={g?.name || t.game}>{g?.icon ? <img src={g.icon} alt="" /> : null}{shortGame(g) || t.game}</span>
                  <div className="tlw-strip">
                    {t.weeks.map((ms, i) => (
                      <span key={i} className={`tlw-cell l${heatLevel(ms, t.max)}`} title={`Week of ${fmt(weeks[i].from, { day: 'numeric', month: 'short' })} · ${ms ? duration(ms) : 'No play'}`} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Seasons state={state} year={year} />

      <div className="tlw-lower">
        <div className="widget">
          <div className="w-head">Milestones<span className="w-note">{year}</span></div>
          {!marks.length && <div className="empty muted">Nothing yet. Notes, new characters, patches and achievements show up here.</div>}
          <div className="tlw-list">
            {marks.map((m, i) => (
              <div key={i} className="tlw-item">
                <i className={`tlw-mark ${m.kind}`} />
                <span className="muted">{fmt(m.at, { day: 'numeric', month: 'short' })}{m.est ? ' (est.)' : ''}</span>
                <b>{m.label}</b>
                <span className="muted">{KINDS[m.kind]}</span>
              </div>
            ))}
          </div>
        </div>

        {showMonthAgo(year) && <div className="widget">
          <div className="w-head">One month ago<span className="w-note">{ago ? fmt(ago.at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span></div>
          {ago && !ago.played.length && !ago.note && !ago.milestones.length && <div className="empty muted">Nothing played or noted on {dayKey(ago.at)}.</div>}
          {ago?.note && <div className="tlw-note">{ago.note}</div>}
          {ago?.played.map((p) => (
            <div key={p.game} className="tlw-item"><b>{shortGame(byId[p.game]) || p.game}</b><span className="muted">{duration(p.ms)}</span></div>
          ))}
          {ago?.milestones.map((m, i) => (
            <div key={i} className="tlw-item"><i className={`tlw-mark ${m.kind}`} /><b>{m.label}</b><span className="muted">{KINDS[m.kind]}</span></div>
          ))}
        </div>}
      </div>
    </div>
  );
}
