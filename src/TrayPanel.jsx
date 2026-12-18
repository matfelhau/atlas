import { totals, quickGames, upcoming } from './tray.js';
import { hours, ago } from './time.js';
import Logo from './Logo.jsx';

const when = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// Lite panel som åpnes fra systemstatusfeltet (#/tray). Samme tilstand som hovedvinduet.
export default function TrayPanel({ state, setState }) {
  const { games, sessions } = state;
  const t = totals(sessions);
  const quick = quickGames(games, sessions);
  const next = upcoming(games);
  const paused = state.settings.paused;
  const playing = (state.playing || []).map((p) => games.find((g) => g.id === p)).filter(Boolean);
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));

  const togglePause = () => {
    setState({ ...state, settings: { ...state.settings, paused: !paused } });
    window.atlas.setSetting('paused', !paused);
  };

  return (
    <div className="tray-panel">
      <header className="tray-head">
        <Logo />
        <b>Atlas</b>
        {paused ? <span className="status-chip paused">Tracking paused</span>
          : playing.length ? <span className="status-chip on"><i />Playing {playing[0].short || playing[0].name}</span>
            : <span className="status-chip"><i />Tracking</span>}
      </header>

      {state.settings.demo && <div className="muted small">Sample data is shown.</div>}

      <div className="tray-kpis">
        <div><b>{hours(t.today)}</b><span className="label">Today</span></div>
        <div><b>{hours(t.week)}</b><span className="label">This week</span></div>
      </div>

      <section className="tray-sec">
        <div className="label">Quick launch</div>
        <div className="tray-games">
          {quick.map(({ game: g, last }) => (
            <a key={g.id} className="tray-game" href={`#/game/${g.id}`} onClick={(e) => { e.preventDefault(); window.atlas.openMain(`#/game/${g.id}`); }}>
              <img src={g.icon} alt="" />
              <b>{g.short || g.name}</b>
              <span className="muted">{playing.some((p) => p.id === g.id) ? 'Running' : last ? ago(last) : 'No sessions'}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="tray-sec">
        <div className="label">Coming up</div>
        {!next.length && <div className="muted small">No updates scheduled.</div>}
        <div className="events">
          {next.map((e) => (
            <div key={e.game + e.title + e.day} className={`event-row${e.expected ? ' expected' : ''}`} style={{ '--accent': byId[e.game]?.accent }}>
              <span className="event-name">{e.title}</span>
              <span className="muted">{e.expected ? '~' : ''}{when(e.day)}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="tray-actions">
        <button className="btn" onClick={togglePause}>{paused ? 'Resume tracking' : 'Pause tracking'}</button>
        <button className="btn" onClick={() => window.atlas.openMain('#/')}>Open Atlas</button>
      </div>
    </div>
  );
}
