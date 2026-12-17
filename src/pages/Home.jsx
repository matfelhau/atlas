import { stats, hours, ago, startOfDay } from '../time.js';

export default function Home({ state }) {
  const rows = state.games
    .map((g) => ({ g, s: stats(state.sessions, g.id) }))
    .sort((a, b) => startOfDay(b.s.last) - startOfDay(a.s.last) || b.s.total - a.s.total);
  const week = rows.reduce((n, r) => n + r.s.week, 0);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Library</h1>
        <span className="muted">{hours(week)} this week</span>
      </header>
      <div className="games">
        {rows.map(({ g, s }) => (
          <a key={g.id} className="game-card" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
            <div className={g.focus ? 'game-art full' : 'game-art'}><img src={g.art} alt="" style={g.focus ? { objectPosition: g.focus } : undefined} /></div>
            <div className="game-info">
              <div className="game-name">{g.name}</div>
              <div className="game-meta">
                <span>{s.total ? <><b>{hours(s.total)}</b> played</> : null}</span>
                <span className="muted">{s.last ? ago(s.last) : 'Not played yet'}</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
