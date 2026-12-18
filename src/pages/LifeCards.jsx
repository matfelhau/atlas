import { todayCard, goalsCard, lastSession, sessionNote } from '../lifeOverview.js';

// Overview-kort for life-sim-spill (#92): Today, Goals og Last session. Ingen gacha-ord.
export default function LifeCards({ game, feats, state, list, owned, setCheck, now = Date.now() }) {
  const today = todayCard(game, state.checklist, now);
  const goals = feats.includes('goals') ? goalsCard(state.goals?.[game.id], { sessions: list, owned, breaks: state.breaks, gameId: game.id }, now) : null;
  const last = lastSession(list, state.journal);
  const row = [today && <Today key="t" game={game} card={today} setCheck={setCheck} />, goals && <Goals key="g" game={game} card={goals} />].filter(Boolean);
  return (
    <>
      {row.length > 0 && <div className={`ov-cards${row.length === 1 ? ' one' : ''}`}>{row}</div>}
      <div className="ov-cards one"><Last game={game} last={last} journal={feats.includes('journal')} /></div>
    </>
  );
}

function Today({ card, game, setCheck }) {
  return (
    <section className="widget">
      <div className="w-head">Today<span className="w-note">{card.left ? `${card.left} left` : 'All done'}</span></div>
      {card.rows.map((r) => (
        <label key={r.id} className="kv-row life-row">
          <input type="checkbox" checked={r.done} onChange={(e) => setCheck?.(game.id, r.id, e.target.checked)} />
          <span className="life-text"><b>{r.label}</b><span className="muted small">{r.sub}</span></span>
        </label>
      ))}
    </section>
  );
}

function Goals({ card, game }) {
  return (
    <section className="widget">
      <a className="w-head link" href={`#/game/${game.id}/plan/goals`}>Goals<span className="w-note">{card.active} active</span></a>
      {card.rows.length ? card.rows.map((g) => (
        <div key={g.id} className="life-goal">
          <div className="kv-row"><span>{g.title}</span><span className={`chip${g.tone ? ` ${g.tone}` : ''}`}>{g.label}</span></div>
          <div className="meter"><i style={{ width: `${g.pct}%` }} /></div>
          <div className="muted small">{g.text}</div>
        </div>
      )) : (
        <div className="empty">
          <span>No goals yet</span>
          <span className="muted">Set a goal to follow it here.</span>
          <span><a className="btn" href={`#/game/${game.id}/plan/goals`}>Open goals</a></span>
        </div>
      )}
    </section>
  );
}

function Last({ game, last, journal }) {
  return (
    <section className="widget">
      <div className="w-head">Last session{last && <span className="w-note">{sessionNote(last)}</span>}</div>
      {last ? (
        <>
          <p className="life-note">{last.note ? `\u201C${last.note}\u201D` : 'No note'}</p>
          {last.tags.length > 0 && <div className="life-tags">{last.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
          {journal && <a className="btn" href={`#/game/${game.id}/journal/journal`}>Open journal</a>}
        </>
      ) : (
        <div className="empty">
          <span>No sessions yet</span>
          <span className="muted">Play the game with Atlas open to see it here.</span>
        </div>
      )}
    </section>
  );
}
