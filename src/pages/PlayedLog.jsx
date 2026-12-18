import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import { rows as logRows, kpis as logKpis, addable, defaultStatus } from '../played.js';
import { hours, dayKey } from '../time.js';

const STATUS = [['playing', 'Playing'], ['finished', 'Finished'], ['backlog', 'Backlog']];
const shortDate = (t) => uiDate(t, { day: 'numeric', month: 'short', year: 'numeric' });
const UNKNOWN = 'Unknown';
// 0h er en ekte verdi for et spill som aldri er spilt; null er ukjent.
export const hoursText = (ms) => (ms == null ? UNKNOWN : ms === 0 ? '0h' : hours(ms));

// Presentasjonsdel: tar ferdige rader og tall, så den kan tegnes uten data og i render-test.
export function PlayedView({ rows, kpis, options, year, today, onAdd, onSet, onRemove }) {
  const [pick, setPick] = useState('');
  const chosen = options.some((g) => g.id === pick) ? pick : options[0]?.id || '';
  return (
    <>
      <p className="muted">Games you play to an end. Status and rating are yours.</p>
      <div className="statbar kpis">
        <div className="stat">
          <div className="big">{kpis.finished}</div>
          <div className="label">Finished in {year}</div>
          <span className="chip">{kpis.playing} playing · {kpis.backlog} in backlog</span>
        </div>
        <div className="stat">
          <div className="big">{kpis.finishedMs ? hours(kpis.finishedMs) : UNKNOWN}</div>
          <div className="label">Hours in finished games</div>
        </div>
        <div className="stat">
          <div className="big">{kpis.average == null ? UNKNOWN : hours(kpis.average)}</div>
          <div className="label">Average to finish</div>
        </div>
        <div className="stat">
          <div className="big">{kpis.share == null ? UNKNOWN : `${kpis.share}%`}</div>
          <div className="label">Share of all play time</div>
        </div>
      </div>

      <section className="widget">
        <div className="w-head">
          <span>Played log</span>
          <span className="w-note">
            {options.length ? <>
              <select className="btn" aria-label="Game to add" value={chosen} onChange={(e) => setPick(e.target.value)}>
                {options.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>{' '}
              <button className="btn small" onClick={() => chosen && onAdd(chosen)}>Add to log</button>
            </> : <span className="muted">Every game is in the log.</span>}
          </span>
        </div>
        {!rows.length ? (
          <div className="empty"><span>No games in the log yet.</span><span className="muted">Add a game you want to finish.</span></div>
        ) : (
          <div className="roster-wrap">
            <table className="roster played">
              <thead>
                <tr><th>Game</th><th>Status</th><th>Finished</th><th className="num">Hours</th><th>Rating</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.game.id}>
                    <td>
                      <span className="roster-name">
                        <img className="roster-ico" src={r.game.icon} alt="" loading="lazy" />
                        <span>{r.game.name}<br /><span className="muted small">{r.last ? `Last played ${shortDate(r.last)}` : 'Never played'}</span></span>
                      </span>
                    </td>
                    <td>
                      {STATUS.map(([k, t]) => (
                        <button key={k} className={`chip${r.status === k ? ' on' : ''}${r.status === k && k === 'finished' ? ' up' : ''}`} aria-pressed={r.status === k}
                          onClick={() => r.status !== k && onSet(r.game.id, { status: k })}>{t}</button>
                      ))}
                    </td>
                    <td>
                      {r.status === 'finished' && (
                        <input className="search" type="date" aria-label={`${r.game.name} finish day`} value={r.finishedOn || ''} max={today}
                          onChange={(e) => e.target.value && onSet(r.game.id, { finishedOn: e.target.value })} />
                      )}
                    </td>
                    <td className="num"><b>{hoursText(r.ms)}</b></td>
                    <td>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} className={`chip${r.rating === n ? ' on' : ''}`} aria-pressed={r.rating === n}
                          onClick={() => onSet(r.game.id, { rating: r.rating === n ? null : n })}>{n}</button>
                      ))}{' '}
                      {r.rating ? <span className="stars" aria-label={`${r.rating} of 5`}>{'★'.repeat(r.rating)}</span> : <span className="muted">{UNKNOWN}</span>}
                    </td>
                    <td className="num"><button className="btn ghost small" onClick={() => onRemove(r.game.id)}>Remove from log</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function PlayedLog({ state, setPlayed }) {
  const now = Date.now();
  const today = dayKey(now);
  const rows = useMemo(() => logRows(state), [state.games, state.sessions, state.played]);
  const kpis = useMemo(() => logKpis(rows, state.sessions, now), [rows, state.sessions]);
  const options = addable(state.games, state.played);
  return (
    <PlayedView rows={rows} kpis={kpis} options={options} year={today.slice(0, 4)} today={today}
      onAdd={(id) => setPlayed(id, { status: defaultStatus(state.sessions, id), at: Date.now() })}
      onSet={(id, value) => setPlayed(id, value)}
      onRemove={(id) => setPlayed(id, null)} />
  );
}
