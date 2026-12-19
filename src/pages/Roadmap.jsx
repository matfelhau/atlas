import { useState } from 'react';
import { uiDate } from '../labels.js';
import { STATE_TONE } from '../goals.js';
import { roadmapWindow, lanes, goalMarks, nextVersions, quietStretches, pos } from '../roadmap.js';

const month = t => uiDate(t, { month: 'short', year: 'numeric' });
const date = t => uiDate(t, { day: 'numeric', month: 'short' });
const versionName = v => v.expected ? v.game.name + ', expected version' : v.game.name + ' ' + v.version;
const deadline = m => date(m.day) + (m.expected || m.version ? ' · ' + versionName(m) : '')
  + (m.phase2 && !m.expected ? ', phase 2' : '');
const goalKey = m => m.game.id + '/' + m.goal.id;

function when(v) {
  const day = uiDate(v.day, { weekday: 'short' }) + ' ' + date(v.day);
  const timing = !v.days ? 'today' : v.expected ? 'expected' : v.days === 1 ? 'in 1 day' : 'in ' + v.days + ' days';
  return day + ' · ' + timing;
}

function Timeline({ model: { win, now, lanes, marks } }) {
  const [note, setNote] = useState('');
  const left = t => pos(t, win) * 100 + '%';
  const grid = <>
    {win.months.map(m => <span key={m.t} className="tl-grid" style={{ left: left(m.t) }} />)}
    <span className="tl-grid" aria-label={'Today, ' + date(now)} style={{ left: left(now) }} />
  </>;
  return (
    <section className="widget">
      <div className="w-head">Versions by game<span className="w-note">{note || 'Dashed versions are expected dates'}</span></div>
      <div className="roadmap-lanes">
        <div className="tl-ticks">
          {win.months.map(m => <span key={m.t} style={{ left: left(m.t) }}>{m.label}</span>)}
        </div>
        {lanes.map(({ game, versions }) => (
          <div key={game.id} style={{ '--accent': game.accent }}>
            <div className="label">{game.name}</div>
            <div className="tl-track">
              {versions.map(v => {
                const label = (v.expected ? 'Expected' : v.version) + ' · ' + date(v.day);
                const width = (pos(v.end, win) - pos(v.start, win)) * 100 + '%';
                return <span key={v.start} className={v.expected ? 'pill expected' : 'pill'}
                  aria-current={v.current || undefined} style={{ left: left(v.start), width }}
                  onMouseEnter={() => setNote(game.name + ' · ' + label)} onMouseLeave={() => setNote('')}>{label}</span>;
              })}
              {grid}
            </div>
          </div>
        ))}
        {marks.length > 0 && <div>
          <div className="label">Your goals</div>
          {marks.map(m => {
            const x = pos(m.day, win);
            const anchor = x <= 0.5 ? { left: left(m.day) } : { right: (1 - x) * 100 + '%' };
            const readout = m.goal.title + ' · ' + deadline(m);
            return <div className="tl-track" key={goalKey(m)}>
              {grid}
              <button className="chip" style={anchor} aria-label={readout}
                onMouseEnter={() => setNote(readout)} onMouseLeave={() => setNote('')}
                onFocus={() => setNote(readout)} onBlur={() => setNote('')}
                onClick={() => { window.location.hash = '#/game/' + m.game.id + '/plan/goals/' + encodeURIComponent(m.goal.id); }}>{m.goal.title}</button>
              <span className="tl-grid" style={{ left: left(m.day), '--accent': m.game.accent }} />
            </div>;
          })}
        </div>}
      </div>
    </section>
  );
}

export function RoadmapView({ model }) {
  const { win, lanes, marks, next, quiet } = model;
  if (!lanes.length) return <div className="empty">No version dates yet.<div className="muted">Games with known update dates show up here.</div></div>;
  return (
    <div className="roadmap-lanes">
      <div className="muted">{month(win.from)} to {month(win.months.at(-1).t)}</div>
      <Timeline model={model} />
      <div className="lib-grid">
        <section className="widget">
          <div className="w-head">Goal deadlines land in</div>
          {marks.map(m => (
            <div className="kv-row" key={goalKey(m)}>
              <div>{m.goal.title}<div className="muted">{deadline(m)}</div></div>
              <span className={STATE_TONE[m.state] ? 'chip ' + STATE_TONE[m.state] : 'chip'}>{m.label}</span>
            </div>
          ))}
          {!marks.length && <div className="empty">No goal deadlines in this period.<div className="muted">Add a deadline to a goal to see it here.</div></div>}
        </section>
        <section className="widget">
          <div className="w-head">Next three versions</div>
          {next.map(v => <div key={v.game.id + '/' + v.day} className="kv-row">
            <div>{versionName(v)}<div className="muted">{when(v)}</div></div>
          </div>)}
          {!next.length && <div className="empty">No upcoming versions in this period.</div>}
        </section>
        <section className="widget">
          <div className="w-head">Quiet stretches</div>
          {quiet.map(q => <div key={q.from} className="kv-row">
            <span>{date(q.from)} to {date(q.to)}</span><span className="muted">{q.days} days</span>
          </div>)}
          {!quiet.length && <div className="empty">No quiet week in this period.</div>}
        </section>
      </div>
    </div>
  );
}

export default function Roadmap({ state }) {
  const now = Date.now();
  const win = roadmapWindow(now);
  const { games, shelf, sessions = [], owned, breaks, goals } = state;
  const ctxFor = game => ({
    sessions: sessions.filter(s => s.game === game.id), owned: owned?.[game.id] || [], breaks, gameId: game.id,
  });
  return <RoadmapView model={{
    win, now, lanes: lanes(games, shelf, sessions, win, now),
    marks: goalMarks(goals, games, ctxFor, win, now),
    next: nextVersions(games, shelf, sessions, win, now),
    quiet: quietStretches(games, shelf, sessions, win, now),
  }} />;
}
