import { useState } from 'react';
import { shortGame } from './labels.js';
import { Toggle } from './settingsParts.jsx';
import { roundRows, editList, moveId, summaryText, finished, clock, order } from './round.js';

const CHIP = { done: 'chip up', running: 'chip strong', current: 'chip', skipped: 'chip', failed: 'chip down' };
const ACTIVE = ['current', 'running', 'failed'];
const CHIP_TEXT = { running: 'Running', current: 'Next', skipped: 'Skipped', failed: 'Could not start' };

// Daily round on Home › Today (spec 147). Presentational: the card below passes the round, rows and handlers.
// Fixed clock times only, no countdowns. Atlas starts a game's own program file and watches the process list, nothing more.
export function RoundView({ rows, round, editing, edit, onStart, onLaunch, onSkip, onEnd, onSetPath, onEdit, onDone, onTask, onToggle, onMove, pathError }) {
  const active = !!round && !round.endedAt && !finished(round);
  const over = !!round && finished(round);
  const head = (
    <div className="w-head">Daily round
      <span className="set-buttons">
        {round && <span className="w-note">Started {clock(round.startedAt)}</span>}
        {!active && !editing && rows.length > 0 && <button className="btn small" onClick={onStart}>Start round</button>}
        {!active && !editing && <button className="btn ghost small" onClick={onEdit}>Edit order</button>}
      </span>
    </div>
  );
  if (editing) {
    return (
      <section className="widget round" id="w-round">
        <div className="w-head">Daily round <button className="btn small" onClick={onDone}>Done</button></div>
        {edit.map((e, i) => (
          <div key={e.game.id} className="set-row">
            <span className="set-game"><img src={e.game.icon} alt="" />{shortGame(e.game)}</span>
            <span className="set-buttons">
              <button className="icon-btn" aria-label={`Move ${shortGame(e.game)} up`} disabled={i === 0 || !e.on} onClick={() => onMove(e.game.id, -1)}>↑</button>
              <button className="icon-btn" aria-label={`Move ${shortGame(e.game)} down`} disabled={!e.on || i === edit.length - 1 || !edit[i + 1].on} onClick={() => onMove(e.game.id, 1)}>↓</button>
              <Toggle label={`Include ${shortGame(e.game)}`} on={e.on} disabled={e.on && edit.filter((x) => x.on).length === 1} onChange={() => onToggle(e.game.id)} />
            </span>
          </div>
        ))}
      </section>
    );
  }
  if (!rows.length) {
    return (
      <section className="widget round" id="w-round">
        <div className="w-head">Daily round</div>
        <div className="empty"><div>No games in the round.</div><div className="muted">Add a game with Edit order.</div><button className="btn" onClick={onEdit}>Edit order</button></div>
      </section>
    );
  }
  return (
    <section className="widget round" id="w-round">
      {head}
      {over && <div className="muted">{summaryText(round)}</div>}
      {rows.map((r) => (
        <div key={r.game.id}>
          <div className="kv-row">
            <span className="set-game"><img src={r.game.icon} alt="" />{shortGame(r.game)}</span>
            <span className="set-buttons">
              {CHIP[r.status] && <span className={r.closed ? 'chip' : CHIP[r.status]}>{r.status === 'done' ? r.text : CHIP_TEXT[r.status]}</span>}
              {r.status !== 'done' && r.status !== 'skipped' && <span className="muted">{r.text}</span>}
              {r.canStart && <button className="btn small" onClick={() => onLaunch(r.game.id)}>Start {shortGame(r.game)}</button>}
              {ACTIVE.includes(r.status) && active && <button className="btn small" onClick={() => onSkip(r.game.id)}>Skip to next game</button>}
            </span>
          </div>
          {!r.pathKnown && !['done', 'skipped'].includes(r.status) && (
            <div className="kv-row"><span className="muted">Game file: Unknown{ACTIVE.includes(r.status) ? '. Start the game yourself. Atlas follows along.' : ''}</span><button className="btn small" onClick={() => onSetPath(r.game.id)}>Set game file</button></div>
          )}
          {r.tasks.map((t) => (
            <label key={t.id} className={`check-item${t.done ? ' done' : ''}`}>
              <input type="checkbox" checked={t.done} onChange={() => onTask(r.game.id, t.id, !t.done)} />
              <span>{t.label}</span>
            </label>
          ))}
          {r.more > 0 && <div className="muted">{r.more} more</div>}
        </div>
      ))}
      {pathError && <div className="muted" role="alert">{pathError}</div>}
      {active && <div className="kv-row"><span /><button className="btn small" onClick={onEnd}>End round</button></div>}
    </section>
  );
}

export default function RoundCard({ state, setCheck }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(null); // order while editing, before it is stored
  const [pathError, setPathError] = useState('');
  const now = Date.now();
  const round = state.round || null;
  const byId = new Map(state.games.map((g) => [g.id, g]));
  const current = saved || order(state, now);
  const rows = roundRows(state, now);
  const edit = editList(state, current)
    .map((e) => ({ ...e, game: byId.get(e.id) })).filter((e) => e.game);
  const store = (ids) => { setSaved(ids); window.atlas.setSetting('roundOrder', ids); };
  return (
    <RoundView rows={rows} round={round} editing={editing} edit={edit} pathError={pathError}
      onStart={() => window.atlas.round('start', null, order(state, now))}
      onLaunch={(id) => window.atlas.round('launch', id)}
      onSkip={(id) => window.atlas.round('skip', id)}
      onEnd={() => window.atlas.round('end')}
      onSetPath={async (id) => { const r = await window.atlas.pickGamePath(id); setPathError(r?.error || ''); }}
      onEdit={() => { setSaved(current); setEditing(true); }}
      onDone={() => { setEditing(false); setSaved(null); }}
      onTask={setCheck}
      onToggle={(id) => store(current.includes(id) ? current.filter((x) => x !== id) : [...current, id])}
      onMove={(id, by) => store(moveId(current, id, by))} />
  );
}
