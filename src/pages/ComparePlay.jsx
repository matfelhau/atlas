import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import { PERIODS, duration, hours } from '../time.js';
import { ROWS, better, monthsWithPlay, periodRange, periodStats } from '../comparestats.js';

const fmtVal = (key, v) => (key === 'total' ? hours(v) : key === 'days' || key === 'late' ? String(v) : duration(v));
const monthLabel = (m) => uiDate(new Date(m.year, m.m, 1), { month: 'long', year: 'numeric' });

// Spilletid, to spill eller to måneder side om side
export default function ComparePlay({ state }) {
  const games = state.games;
  const [mode, setMode] = useState('games');
  const [period, setPeriod] = useState('30d');
  const [ga, setGa] = useState(games[0]?.id || '');
  const [gb, setGb] = useState(games[1]?.id || games[0]?.id || '');
  const [game, setGame] = useState('');
  const months = useMemo(() => monthsWithPlay(state.sessions.filter((s) => !game || s.game === game)), [state.sessions, game]);
  const [ma, setMa] = useState(0);
  const [mb, setMb] = useState(1);

  let sa, sb, la, lb;
  if (mode === 'games') {
    const r = periodRange(period);
    sa = periodStats(state.sessions, { game: ga, ...r });
    sb = periodStats(state.sessions, { game: gb, ...r });
    la = games.find((g) => g.id === ga)?.name;
    lb = games.find((g) => g.id === gb)?.name;
  } else {
    const A = months[ma], B = months[mb];
    sa = periodStats(state.sessions, { game, from: A?.from ?? 0, to: A?.to ?? 0 });
    sb = periodStats(state.sessions, { game, from: B?.from ?? 0, to: B?.to ?? 0 });
    la = A ? monthLabel(A) : 'No month';
    lb = B ? monthLabel(B) : 'No month';
  }
  const gameSelect = (value, set) => (
    <select className="select" value={value} onChange={(e) => set(e.target.value)}>
      {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  );
  const monthSelect = (value, set) => (
    <select className="select" value={value} onChange={(e) => set(Number(e.target.value))}>
      {months.map((m, i) => <option key={i} value={i}>{monthLabel(m)}</option>)}
    </select>
  );

  return (
    <div className="page compare-play">
      <header className="page-head">
        <h1>Compare</h1>
        <div className="seg">
          {[['games', 'Games'], ['months', 'Months']].map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
        </div>
        {mode === 'games' && (
          <div className="seg">
            {PERIODS.map(([k, l]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}
          </div>
        )}
      </header>
      <div className="cp-pick">
        {mode === 'games' ? <>{gameSelect(ga, setGa)}<span className="label">vs</span>{gameSelect(gb, setGb)}</> : <>
          <select className="select" value={game} onChange={(e) => { setGame(e.target.value); setMa(0); setMb(1); }}>
            <option value="">All games</option>
            {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          {monthSelect(ma, setMa)}<span className="label">vs</span>{monthSelect(mb, setMb)}
        </>}
      </div>
      <section className="widget cp-table">
        <div className="cp-row cp-head"><b>{la}</b><span /><b>{lb}</b></div>
        {ROWS.map(([key, label]) => {
          const win = better(sa, sb, key);
          const max = Math.max(sa[key], sb[key], 1);
          const cell = (s, side) => (
            <div className={`cp-cell ${side}${win === side ? ' win' : ''}`}>
              <b>{fmtVal(key, s[key])}</b>
              <div className="cp-bar"><i style={{ width: `${(s[key] / max) * 100}%` }} /></div>
            </div>
          );
          return <div key={key} className="cp-row">{cell(sa, 'a')}<span className="label">{label}</span>{cell(sb, 'b')}</div>;
        })}
      </section>
      <p className="muted">Late nights are sessions started at 23:00 or later. A side without sessions is never highlighted.</p>
    </div>
  );
}
