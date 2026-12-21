import { CHIP, counts as countRows, freshDays, groups as groupRows } from './freshness.js';

// Home › Today: every stored number with when it was last seen (docs/specs/195.md). No buttons, no timers.
export function FreshnessView({ groups, counts, days = 3 }) {
  return (
    <section className="widget">
      <div className="w-head">Data freshness<span className="w-note">{`Fresh within ${days} ${days === 1 ? 'day' : 'days'}`}</span></div>
      {!groups.length ? (
        <div className="empty"><div>No tracked numbers yet.</div><div className="muted">They show here after Atlas reads a screen or you type a number.</div></div>
      ) : (
        <>
          <div className="statbar kpis">
            <div className="stat"><div className="big">{counts.fresh} of {counts.total}</div><div className="label">Fresh</div></div>
            <div className="stat"><div className="big">{counts.old}</div><div className="label">Getting old</div></div>
            <div className="stat"><div className="big">{counts.stale}</div><div className="label">Stale</div></div>
            <div className="stat"><div className="big">{counts.none}</div><div className="label">Not recorded</div></div>
          </div>
          {groups.map(({ game, rows }) => (
            <div key={game.id}>
              <b>{game.name}</b>
              {rows.map((r) => (
                <div key={r.id} className="kv-row">
                  <span>{r.label}{r.hint && <><br /><span className="muted">{r.hint}</span></>}</span>
                  <span><span className="muted">{r.seen}</span>{CHIP[r.state] && <> <span className={CHIP[r.state][0]}>{CHIP[r.state][1]}</span></>}</span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export default function FreshnessWidget({ state }) {
  const list = groupRows(state, Date.now());
  return <FreshnessView groups={list} counts={countRows(list)} days={freshDays(state)} />;
}
