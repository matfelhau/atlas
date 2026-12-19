import { useEffect, useMemo, useState } from 'react';
import { busyDay, totalText } from './busyDay.js';
import { gameModule } from './games/index.js';
import { toggleClaimed, setLeft } from './events.js';

// Presentational list (spec 144). data = busyDay() result, games = state.games, onAct(row) runs the row's action.
export function BusyList({ data, games, onAct }) {
  const byId = Object.fromEntries((games || []).map((g) => [g.id, g]));
  const note = totalText(data);
  const hint = data.rows.find((r) => r.minutes === null && (r.kind === 'daily' || r.kind === 'stamina' || r.kind === 'weekly'));
  return (
    <section className="widget busy-day">
      <div className="w-head">Busy day<span className="w-note">{note}</span></div>
      {data.rows.map((r) => (
        <div key={r.key} className="kv-row">
          <span className="busy-what">
            {byId[r.game]?.icon && <img src={byId[r.game].icon} alt="" />}
            <span><b>{r.title}</b> <span className="muted">{r.reason}</span></span>
          </span>
          <span>{r.minutes === null ? 'Unknown' : `${r.minutes} min`}</span>
          <button className="btn small" onClick={() => onAct(r)}>{r.kind === 'event' ? 'Claimed' : 'Done'}</button>
        </div>
      ))}
      {!data.rows.length && <p className="muted">Nothing you would lose today.</p>}
      {hint && <button className="text-btn" onClick={() => { window.location.hash = `#/game/${hint.game}/journal/plan`; }}>Add minutes in Session plan</button>}
      {data.optional > 0 && (
        <p className="muted">{data.optional === 1 ? 'Hidden today: 1 optional task. It comes back tomorrow.' : `Hidden today: ${data.optional} optional tasks. They come back tomorrow.`}</p>
      )}
    </section>
  );
}

// Stateful wrapper used by Home. Same actions as Do now.
export default function BusyDay({ state, setCheck, setEvents, setCheckin }) {
  const ids = state.games.filter((g) => state.plan?.[g.id]?.length && gameModule(g.id)?.plan).map((g) => g.id).join();
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    for (const id of ids ? ids.split(',') : []) gameModule(id).loadDetails?.().then((d) => live && setDetails((x) => ({ ...x, [id]: d }))).catch(() => {});
    return () => { live = false; };
  }, [ids]);
  const mods = useMemo(() => Object.fromEntries(state.games.map((g) => [g.id, gameModule(g.id)])), [state.games]);
  const data = busyDay(state, mods, Date.now(), details);
  const act = (r) => {
    const a = r.act;
    if (a.type === 'check') setCheck(a.gameId, a.itemId, true);
    else if (a.type === 'claim') setEvents(a.gameId, toggleClaimed(state.events?.[a.gameId], a.eventId));
    else if (a.type === 'spent') setEvents(a.gameId, setLeft(state.events?.[a.gameId], { id: a.eventId, name: a.name, end: a.end }, 'no'));
    else if (a.type === 'checkin') setCheckin(a.gameId, true);
  };
  return <BusyList data={data} games={state.games} onAct={act} />;
}
