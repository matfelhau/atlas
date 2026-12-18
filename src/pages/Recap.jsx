import { useMemo, useState } from 'react';
import { stats, hours } from '../time.js';
import { recapVersions, recapFor, eventShares } from '../recap.js';

const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const long = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const label = (v) => v.name || date(v.start);
const n = (x) => x.toLocaleString('en-GB');

// Version recap (#105) med event history (#127): det som er avledet av data Atlas allerede har, for en ferdig versjon.
export default function Recap({ game, state, feats, currency }) {
  const list = useMemo(() => stats(state.sessions, game.id).list, [state.sessions, game.id]);
  const versions = useMemo(() => recapVersions(game, Date.now()), [game]);
  return (
    <RecapView
      game={game} versions={versions} sessions={list} state={state}
      hasEvents={(feats || []).includes('events')} currency={currency || 'rewards'}
    />
  );
}

// Visningen uten useEffect, så den kan tegnes i tester.
export function RecapView({ game, versions, sessions, state, hasEvents, currency }) {
  const [picked, setPicked] = useState(0);
  const version = versions[Math.min(picked, versions.length - 1)];
  const log = state.eventLog?.[game.id];
  const r = useMemo(() => (version ? recapFor(version, { sessions, journal: state.journal, goals: state.goals, pulls: state.pulls, eventLog: state.eventLog }, game.id) : null), [version, sessions, state, game.id]);
  const shares = useMemo(() => eventShares(versions, log), [versions, log]);

  const head = (
    <header className="page-head">
      <h2>Version recap</h2>
      <span className="muted">What you did and what you took part in, from data Atlas already has.</span>
    </header>
  );
  if (!version || r.empty) {
    return (
      <div className="versions">
        {head}
        {versions.length > 0 && <Picker versions={versions} picked={picked} setPicked={setPicked} />}
        <div className="empty">
          <div>No recap yet</div>
          <div className="muted">A recap appears when a version has ended and Atlas has data from it.</div>
        </div>
      </div>
    );
  }

  const ev = r.events;
  const rank = game.pulls?.ranks?.[5] || 'top-rank';
  const unmarked = ev.list.filter((e) => !e.claimed);
  const banner = (id) => game.pulls?.banners?.find((b) => b.id === id)?.name || id;
  return (
    <div className="versions">
      {head}
      <Picker versions={versions} picked={picked} setPicked={setPicked} />
      <p className="muted">Ended {long(version.end - 1)} · {version.days} days</p>
      <div className="statbar kpis">
        <div className="stat"><div className="big">{r.play.ms ? hours(r.play.ms) : '0h'}</div><div className="label">Play time</div></div>
        <div className="stat"><div className="big">{r.play.days}</div><div className="label">Days played</div></div>
        <div className="stat"><div className="big">{r.fiveStars.length}</div><div className="label">{rank} pulls</div></div>
        <div className="stat"><div className="big">{ev.total ? `${ev.marked} of ${ev.total}` : 'Unknown'}</div><div className="label">Events marked</div></div>
      </div>
      <div className="lib-grid">
        <section className="widget">
          <div className="w-head">Did</div>
          {r.play.days || r.tags.length || r.goalsDone.length ? (
            <div className="shares">
              {r.play.days > 0 && <div className="kv-row"><span>Played {r.play.days} of {version.days} days</span></div>}
              {r.tags.map((t) => <div className="kv-row" key={t.tag}><span>{t.sessions} {t.sessions === 1 ? 'session' : 'sessions'} tagged {t.tag}</span></div>)}
              {r.goalsDone.map((g) => <div className="kv-row" key={g.id}><span>Goal done: {g.title}</span></div>)}
            </div>
          ) : <div className="muted">Nothing logged</div>}
        </section>
        <section className="widget">
          <div className="w-head">Pulled</div>
          {r.fiveStars.length ? (
            <div className="shares">
              {r.fiveStars.map((p, i) => (
                <div className="kv-row" key={`${p.date}-${p.name}-${i}`}><b>{p.name}</b><span className="muted">{p.pity} pulls · {banner(p.banner)}</span></div>
              ))}
            </div>
          ) : <div className="muted">No {rank} logged</div>}
        </section>
        <section className="widget">
          <div className="w-head">Not marked</div>
          {unmarked.length ? (
            <div className="shares">
              {unmarked.map((e) => <div className="kv-row" key={e.id}><span>{e.name}</span><span className="muted">{date(e.end)}</span></div>)}
            </div>
          ) : <div className="muted">Nothing left unmarked</div>}
        </section>
      </div>
      {hasEvents && (
        <section className="widget">
          <div className="w-head">Events{ev.total > 0 && <span className="w-note">{ev.marked} of {ev.total} marked</span>}</div>
          {ev.total ? (
            <div className="roster-wrap flat">
              <table className="roster">
                <tbody>
                  {ev.list.map((e) => (
                    <tr key={e.id}>
                      <td><b>{e.name}</b><span className="muted"> · ended {date(e.end)}</span></td>
                      <td className="num">{e.reward === null ? <span className="muted">Reward not entered</span> : `${n(e.reward)} ${currency}`}</td>
                      <td className="num"><span className={e.claimed ? 'chip up' : 'chip'}>{e.claimed ? 'Claimed' : 'Not marked'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="muted">No event history for this version</div>}
          {ev.total > 0 && (
            <p className="muted">
              {n(ev.rewardClaimed)} {currency} claimed
              {ev.rewardUnknown > 0 && <><br />{ev.rewardUnknown} {ev.rewardUnknown === 1 ? 'reward' : 'rewards'} unknown</>}
            </p>
          )}
          <p className="muted">Only events you tick are counted. Only events Atlas saw are listed.</p>
          {shares.length > 0 && (
            <>
              <div className="w-head">Marked per version</div>
              <div className="shares">
                {shares.map((s) => (
                  <div className="share-row" key={s.version.start}>
                    <span aria-hidden="true" />
                    <span className="share-name">{label(s.version)}<span className="meter"><i style={{ width: `${(s.marked / s.total) * 100}%` }} /></span></span>
                    <b>{s.marked} of {s.total}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

// Ferdige versjoner, nyeste valgt først. Fire eller færre: .seg.small, ellers .chip-knapper.
function Picker({ versions, picked, setPicked }) {
  if (versions.length <= 4) {
    return (
      <div className="seg small" role="group" aria-label="Version">
        {versions.map((v, i) => <button key={v.start} className={i === picked ? 'on' : ''} onClick={() => setPicked(i)}>{label(v)}</button>)}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Version">
      {versions.map((v, i) => <button key={v.start} className={i === picked ? 'chip strong' : 'chip'} onClick={() => setPicked(i)}>{label(v)}</button>)}
    </div>
  );
}
