import { Fragment } from 'react';
import { Dash } from './Missing.jsx';
import { HourSelect, Row } from './settingsParts.jsx';
import { resetRows, clockNotice, changeText, dayStartText, zoneText } from './serverClocks.js';
import settingsLib from '../electron/settings.cjs';

// Spec 194: Settings › Games › Server and resets. The view is data-free so it can be drawn in a test.
export function ResetsView({ zone, dayStart, rows, change, moved, onDayStart = () => {}, onServer = () => {}, onClose = () => {} }) {
  const notice = changeText(change, moved);
  const known = rows.some((r) => r.server || r.daily || r.weekly || r.next);
  return (
    <>
      <section className="widget resets-panel">
        <div className="w-head">
          <span>Your time <span className="w-note">Used for play time by day</span></span>
          <button className="btn ghost small" onClick={onClose}>Close</button>
        </div>
        <Row title="Time zone" text={zone}><span className="chip">Auto</span></Row>
        <Row title="My day starts at" text={dayStartText(dayStart)}>
          <HourSelect label="My day starts at" value={dayStart} onChange={onDayStart} />
        </Row>
      </section>
      {notice && (
        <section className="widget resets-notice">
          <div className="w-head">{notice.head}</div>
          <div className="muted">{notice.text}</div>
        </section>
      )}
      <section className="widget resets-games">
        <div className="w-head">Game resets <span className="w-note">On your clock</span></div>
        {!known ? (
          <div className="empty"><span>No reset times yet.</span><span className="muted">Atlas shows them when a game's reset time is confirmed.</span></div>
        ) : (
          <div className="roster-wrap">
            <table className="roster">
              <thead>
                <tr><th>Game</th><th>Server</th><th className="num">Daily reset</th><th className="num">Weekly reset</th><th className="num">Next resets</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.id}>
                    <tr>
                      <td>{r.name}</td>
                      <td>
                        {!r.server ? <Dash /> : r.server.choices ? (
                          <select className="btn" aria-label={`${r.name} server`} value={r.server.id} onChange={(e) => onServer(r.id, e.target.value)}>
                            {r.server.choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        ) : <span className="chip">{r.server.name} · {r.server.offset}</span>}
                      </td>
                      <td className="num">{r.daily ? <>{r.daily.local}<br /><span className="muted small">{r.daily.server} server time</span></> : <Dash />}</td>
                      <td className="num">{r.weekly?.local ?? <Dash />}</td>
                      <td className="num">{r.next ? r.next.map((n) => <div key={n.name}>{n.name}: {n.text}</div>) : <Dash />}</td>
                    </tr>
                    {(!r.server || !r.daily || !r.weekly || !r.next) && (
                      <tr><td colSpan={5}><p className="muted small">Reset times for {r.name} are not in Atlas yet.</p></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function ResetsPanel({ state, onClose }) {
  const now = Date.now();
  const gs = state.settings.gameServers;
  const rows = resetRows(state.games, gs, now);
  const { change, moved } = clockNotice(state.games, now);
  const set = (k, v) => { if (settingsLib.valid(k, v)) window.atlas.setSetting(k, v); };
  return (
    <ResetsView zone={zoneText(now)} dayStart={state.settings.dayRollover} rows={rows} change={change} moved={moved} onClose={onClose}
      onDayStart={(h) => set('dayRollover', h)} onServer={(id, server) => set('gameServers', { ...gs, [id]: server })} />
  );
}
