import { useEffect, useState } from 'react';
import { nextReset, gameWeek } from '../checklist.js';
import { uiDate } from '../labels.js';
import { Toggle } from '../settingsParts.jsx';
import {
  bestRun, pathCounts, pointsError, pointsThisWeek, recent, resetLine, runError, runsThisWeek, stageBest,
} from '../modeRuns.js';

const number = n => n.toLocaleString('en-US');
const date = at => uiDate(at, { day: 'numeric', month: 'short', year: 'numeric' });
const optional = text => text.trim() === '' ? null : Number(text);

export default function ModeRuns({ game, state, setModeRuns }) {
  const [, refresh] = useState(0);
  const now = Date.now();
  const resetAt = nextReset(now, game.checklist?.reset, 1);
  // Recheck the week once at the boundary even if the page stays open.
  useEffect(() => {
    if (resetAt === null) return;
    const timer = setTimeout(() => refresh(n => n + 1), Math.max(0, resetAt - Date.now()));
    return () => clearTimeout(timer);
  }, [resetAt]);
  return <ModeRunsView key={game.id} game={game} entry={state.modeRuns?.[game.id]} now={now}
    canEdit={!!setModeRuns} sample={state.modeRunsDemo?.includes(game.id)}
    act={action => setModeRuns(game.id, action)} />;
}

function Meter({ value, max }) {
  return <div className="meter"><i style={{ width: `${100 * value / max}%` }} /></div>;
}

export function PointsEditor({ mode, points, save, cancel, saving }) {
  const [text, setText] = useState(String(points ?? ''));
  const error = pointsError(text, mode);
  return (
    <div>
      <div className="kv-row" style={{ flexWrap: 'wrap' }}>
        <input className="search" inputMode="numeric" aria-label={mode.pointsLabel} value={text}
          onChange={e => setText(e.target.value)} aria-invalid={!!error} />
        <span>
          <button className="btn small" disabled={saving || !!error} onClick={() => save({ points: { mode: mode.id, value: optional(text) } })}>Save</button>{' '}
          <button className="btn small" onClick={cancel}>Cancel</button>
        </span>
      </div>
      {error && <span className="muted" role="alert">{error}</span>}
    </div>
  );
}

export function RunEditor({ config, save, cancel, saving }) {
  const [mode, setMode] = useState(config.modes[0]);
  const [level, setLevel] = useState(mode.levels[0] ?? '');
  const [stage, setStage] = useState('');
  const [path, setPath] = useState('');
  const [score, setScore] = useState('');
  const [cleared, setCleared] = useState(true);
  const [attempted, setAttempted] = useState(false);
  const changeMode = id => {
    const next = config.modes.find(m => m.id === id);
    setMode(next);
    setLevel(next.levels[0] ?? '');
    setStage('');
    setAttempted(false);
  };
  const error = runError({ mode: mode.id, level, score }, config);
  const submit = () => {
    setAttempted(true);
    if (!error) save({ add: {
      mode: mode.id, level: mode.levels.length ? level : Number(level), stage: stage || null,
      path: path || null, score: optional(score), cleared,
    } });
  };
  return (
    <section className="widget">
      <div className="w-head">Log run</div>
      <label className="kv-row">Mode
        <select className="btn" value={mode.id} onChange={e => changeMode(e.target.value)}>
          {config.modes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="kv-row">Difficulty
        {mode.levels.length ? (
          <select className="btn" value={level} onChange={e => setLevel(e.target.value)}>
            {mode.levels.map(name => <option key={name}>{name}</option>)}
          </select>
        ) : <input className="search" inputMode="numeric" value={level} onChange={e => setLevel(e.target.value)} />}
      </label>
      {config.paths.length > 0 && <label className="kv-row">{config.pathWord}
        <select className="btn" value={path} onChange={e => setPath(e.target.value)}>
          <option value="">—</option>
          {config.paths.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>}
      {mode.stages.length > 0 && <label className="kv-row">World
        <select className="btn" value={stage} onChange={e => setStage(e.target.value)}>
          <option value="">—</option>
          {mode.stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>}
      <label className="kv-row">Score
        <input className="search" inputMode="numeric" value={score} onChange={e => setScore(e.target.value)} />
      </label>
      <div className="kv-row">Cleared<Toggle label="Cleared" on={cleared} onChange={setCleared} /></div>
      {attempted && error && <p className="muted" role="alert">{error}</p>}
      <button className="btn primary" disabled={saving} onClick={submit}>Save</button>{' '}
      <button className="btn" onClick={cancel}>Cancel</button>
    </section>
  );
}

function RecentRuns({ config, log, canEdit, act, sample, saving }) {
  const [limit, setLimit] = useState(10);
  const showPath = config.paths.length > 0 || log.some(r => r.path);
  return (
    <section className="widget">
      <div className="w-head">Recent runs</div>
      <div className="roster-wrap flat">
        <table className="roster">
          <thead><tr>
            <th>Mode</th><th>Difficulty</th>{showPath && <th>{config.pathWord}</th>}<th>Result</th>
            {canEdit && !sample && <th />}
          </tr></thead>
          <tbody>
            {recent(log, limit).map(r => {
              const mode = config.modes.find(m => m.id === r.mode);
              const world = mode?.stages.find(s => s.id === r.stage)?.name ?? r.stage;
              return (
                <tr key={r.id}>
                  <td>{date(r.at)} · {mode?.name ?? r.mode}{world && <div className="muted">{world}</div>}</td>
                  <td>{r.level}</td>
                  {showPath && <td>{r.path || '—'}</td>}
                  <td>{r.cleared ? <span className="chip up">Cleared</span> : <span className="chip">Failed</span>}</td>
                  {canEdit && !sample && <td><button className="btn ghost small" disabled={saving} onClick={() => act({ remove: r.id })}>Remove</button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canEdit && log.length > limit && <button className="btn block" onClick={() => setLimit(n => n + 10)}>Show more</button>}
    </section>
  );
}

export function ModeRunsView({ game, entry, now, canEdit, act, sample = false }) {
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const config = game.modeRuns;
  const reset = game.checklist?.reset;
  const week = gameWeek(now, reset, 1);
  const log = entry?.log ?? [];
  const paths = pathCounts(log);
  const cancel = () => { setEditor(null); setFailed(false); };
  const save = async action => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      if (await act(action) === false) setFailed(true);
      else if (!action.remove) setEditor(open => open === editor ? null : open);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  const current = mode => {
    const saved = entry?.weekly?.[mode.id];
    return saved?.week && saved.week !== week ? null : pointsThisWeek(entry, mode.id);
  };
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {failed && <span className="muted" role="alert">Could not save changes.</span>}
      {canEdit && (editor === 'run' ? <RunEditor config={config} save={save} cancel={cancel} saving={saving} />
        : <div><button className="btn" onClick={() => setEditor('run')}>Log run</button></div>)}
      {!log.length && !config.modes.some(m => current(m) !== null) && (
        <div className="empty"><span>Nothing logged yet</span><span className="muted">Set this week's points or log a run.</span></div>
      )}
      {config.modes.map(mode => {
        const points = current(mode);
        const best = bestRun(log, mode);
        const editing = canEdit && editor?.mode === mode.id;
        return (
          <section key={mode.id} className="widget">
            <div className="w-head" style={{ flexWrap: 'wrap', whiteSpace: 'normal' }}>
              {mode.name}<span className="w-note">{resetLine(reset, now)}</span>
              {canEdit && mode.pointsLabel && !editing && (
                <button className="btn ghost small" onClick={() => setEditor({ mode: mode.id })}>Set points</button>
              )}
            </div>
            {mode.pointsLabel && (editing ? (
              <PointsEditor key={week} mode={mode} points={sample ? null : points} save={save} cancel={cancel} saving={saving} />
            ) : (
              <div className="kpis">
                <div className="big">{points === null ? 'Not entered this week' : number(points) + (mode.pointsMax ? ` of ${number(mode.pointsMax)}` : '')}</div>
                <div className="label">{mode.pointsLabel}</div>
                {points !== null && mode.pointsMax && <Meter value={points} max={mode.pointsMax} />}
              </div>
            ))}
            <div className="kv-row"><span>Runs this week</span><b>{runsThisWeek(log, mode.id, reset, now)}</b></div>
            <div className="kv-row"><span>Best run</span><b>{best ? best.level : 'Unknown'}{best?.score != null && ` · ${number(best.score)}`}</b></div>
            {stageBest(log, mode).map(s => <div key={s.id} className="kv-row"><span>{s.name}</span><b>{s.level ?? 'Not logged'}</b></div>)}
          </section>
        );
      })}
      {config.paths.length > 0 && (
        <section className="widget">
          <div className="w-head">{config.pathWord}s played<span className="w-note">All logged runs</span></div>
          {!paths.length && <div className="empty"><span>No runs logged</span><span className="muted">Log a run to see what you play most.</span></div>}
          {paths.map(p => <div key={p.name}>
            <div className="kv-row"><span>{p.name}</span><b>{p.runs} {p.runs === 1 ? 'run' : 'runs'}</b></div>
            <Meter value={p.runs} max={paths[0].runs} />
          </div>)}
        </section>
      )}
      {log.length > 0 && <RecentRuns config={config} log={log} canEdit={canEdit} act={save} sample={sample} saving={saving} />}
    </div>
  );
}
