import { useMemo } from 'react';
import StackChart, { Legend } from '../StackChart.jsx';
import { monthlyBars, periods, shares, moved, playMonths, deltaChip } from '../shift.js';

const name = (g) => g.short || g.name;
const pct = (v) => (v === null ? 'Unknown' : `${v}%`);

function Icon({ game }) {
  return game.icon ? <img src={game.icon} alt="" /> : <span className="ph" />;
}

// Presentasjon uten data-henting: testes direkte i test/shift-render.test.mjs.
export function ShiftView({ games, sessions, year, now = Date.now() }) {
  const bars = useMemo(() => monthlyBars(sessions, games, year, now), [sessions, games, year, now]);
  const ps = useMemo(() => periods(year, now), [year, now]);
  const rows = useMemo(() => shares(sessions, games, ps), [sessions, games, ps]);
  const lines = useMemo(() => moved(rows), [rows]);
  const by = {};
  for (const b of bars) for (const [id, ms] of Object.entries(b.by)) by[id] = (by[id] || 0) + ms;
  const empty = !bars.some((b) => b.ms);
  const enough = playMonths(sessions, games) >= 2;

  return (
    <div className="page shift-page">
      <header className="page-head">
        <h1>Attention shift</h1>
        <span className="muted">{year}</span>
        <span className="shift-years">
          <a className="icon-btn" href={`#/insights/shift/${year - 1}`} aria-label="Previous year">‹</a>
          <a className="icon-btn" href={`#/insights/shift/${year + 1}`} aria-label="Next year">›</a>
        </span>
      </header>

      {empty ? (
        <div className="empty">
          <div>No play time in {year}.</div>
          <div className="muted">Play a tracked game and it shows up here.</div>
        </div>
      ) : (
        <div className="shift-cols">
          <div>
            <StackChart title={`Hours per month by game · ${year}`} bars={bars} games={games} />
            <Legend games={games} by={by} />
          </div>
          <div className="shift-side">
            {!enough ? (
              <div className="widget"><div className="muted">Needs two months of play.</div></div>
            ) : (
              <>
                <section className="widget">
                  <div className="w-head">Share of play time</div>
                  <div className="kv-row shift-row muted"><span /><span /><span>{ps.before.label}</span><span>{ps.now.label}</span><span /></div>
                  {rows.map((r) => {
                    const chip = deltaChip(r);
                    return (
                      <div key={r.game.id} className="kv-row shift-row">
                        <Icon game={r.game} />
                        <span>{name(r.game)}</span>
                        <span className="muted">{pct(r.before)}</span>
                        <b>{pct(r.now)}</b>
                        {chip ? <span className={chip.strong ? 'chip strong' : 'chip'}>{chip.text}</span> : <span />}
                      </div>
                    );
                  })}
                </section>
                <section className="widget">
                  <div className="w-head">What moved</div>
                  {lines.length ? lines.map((l) => (
                    <div key={l.game.id} className="kv-row shift-line"><Icon game={l.game} /><span>{l.text}</span></div>
                  )) : <div className="muted">No big changes.</div>}
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Rute: #/insights/shift[/<år>].
export default function Shift({ state, year: wanted }) {
  const year = Number.isInteger(wanted) ? wanted : new Date().getFullYear();
  return <ShiftView games={state.games} sessions={state.sessions} year={year} />;
}
