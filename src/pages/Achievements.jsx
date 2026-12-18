import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import { evaluate, summary, progressText } from '../achievements.js';
import HallOfFame from './HallOfFame.jsx';
import PlayedLog from './PlayedLog.jsx';

const shortDate = (t) => uiDate(t, { day: 'numeric', month: 'short', year: 'numeric' });
const FILTERS = [['all', 'All'], ['earned', 'Earned'], ['progress', 'In progress']];

export default function Achievements({ state, view = '', setPlayed }) {
  const [filter, setFilter] = useState('all');
  const list = useMemo(
    () => evaluate({ sessions: state.sessions, owned: state.owned, games: state.games }),
    [state.sessions, state.owned, state.games],
  );
  const sum = summary(list);
  const shown = list.filter((a) => filter === 'all' || (filter === 'earned') === a.done);

  return (
    <div className="page achievements-page">
      <header className="page-head">
        <h1>Records</h1>
        <span className="muted">Across all games</span>
      </header>

      <div className="tabs">
        <a href="#/records" className={view !== 'hall-of-fame' && view !== 'played' ? 'on' : ''}>Achievements</a>
        <a href="#/records/hall-of-fame" className={view === 'hall-of-fame' ? 'on' : ''}>Hall of fame</a>
        <a href="#/records/played" className={view === 'played' ? 'on' : ''}>Played log</a>
      </div>

      {view === 'played' ? <PlayedLog state={state} setPlayed={setPlayed} /> : view === 'hall-of-fame' ? <HallOfFame state={state} /> : <>
      <div className="statbar kpis">
        <div className="stat">
          <div className="stat-value">{sum.earned} / {sum.total}</div>
          <div className="label">Earned</div>
          {sum.thisMonth > 0 && <span className="chip up">{sum.thisMonth} this month</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{sum.latest ? sum.latest.title : '–'}</div>
          <div className="label">Latest</div>
          {sum.latest && <span className="chip">{shortDate(sum.latest.at)}</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{sum.next ? sum.next.title : '–'}</div>
          <div className="label">Closest next</div>
          {sum.next && <span className="chip">{progressText(sum.next)}</span>}
        </div>
      </div>

      <div className="toolbar">
        <div className="seg">
          {FILTERS.map(([id, label]) => (
            <button key={id} className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </div>

      {!shown.length && <div className="empty muted">Nothing here yet.</div>}
      <div className="ach-grid">
        {shown.map((a) => (
          <div key={a.id} className={`ach ${a.done ? 'done' : ''}`}>
            <div className="ach-title">{a.title}</div>
            <div className="muted small">{a.description}</div>
            {a.done ? (
              <span className="chip up">{a.at ? shortDate(a.at) : 'Unlocked'}</span>
            ) : (
              <>
                <div className="ach-bar"><i style={{ width: `${Math.round((a.value / a.goal) * 100)}%` }} /></div>
                <span className="muted small">{progressText(a)}</span>
              </>
            )}
          </div>
        ))}
      </div>
      </>}
    </div>
  );
}
