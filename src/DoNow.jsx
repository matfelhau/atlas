import { useEffect, useMemo, useState } from 'react';
import { doNow } from './doNow.js';
import { gameModule } from './games/index.js';
import { toggleClaimed, setLeft } from './events.js';

const BUTTON = { pass: 'Mark collected', weekly: 'Done', event: 'Claimed', shop: 'Spent', upgrade: 'Open plan', daily: 'Mark all done' };

// Kortet "Do now" øverst på Home › Today: høyst tre handlinger (src/doNow.js). Tall og tider regnes ut når siden tegnes.
export default function DoNow({ state, setPass, setCheck, setCheckMany, setEvents }) {
  const ids = state.games.filter((g) => state.plan?.[g.id]?.length && gameModule(g.id)?.plan).map((g) => g.id).join();
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    for (const id of ids ? ids.split(',') : []) gameModule(id).loadDetails?.().then((d) => live && setDetails((x) => ({ ...x, [id]: d }))).catch(() => {});
    return () => { live = false; };
  }, [ids]);
  const mods = useMemo(() => Object.fromEntries(state.games.map((g) => [g.id, gameModule(g.id)])), [state.games]);
  const d = doNow(state, mods, Date.now(), 3, details);
  if (d.hidden) return null;
  if (d.calm) return <section className="widget do-now"><div className="w-head">Do now</div><p className="muted">Nothing urgent.</p></section>;
  const byId = Object.fromEntries(state.games.map((g) => [g.id, g]));
  const act = (r) => {
    const a = r.act;
    if (a.type === 'pass') setPass(a.gameId, a.passId, { collected: true });
    else if (a.type === 'check') setCheck(a.gameId, a.itemId, true);
    else if (a.type === 'checkAll') setCheckMany(a.gameId, a.itemIds);
    else if (a.type === 'claim') setEvents(a.gameId, toggleClaimed(state.events?.[a.gameId], a.eventId));
    else if (a.type === 'spent') setEvents(a.gameId, setLeft(state.events?.[a.gameId], { id: a.eventId, name: a.name, end: a.end }, 'no'));
    else if (a.type === 'link') window.location.hash = a.href;
  };
  const toChecklist = () => document.getElementById('w-checklist')?.scrollIntoView({ block: 'start' });
  return (
    <section className="widget do-now">
      <div className="w-head">Do now</div>
      {d.rows.map((r) => (
        <div key={r.key} className="do-now-row">
          {byId[r.game]?.icon && <img src={byId[r.game].icon} alt="" />}
          <div className="do-now-what"><b>{r.title}{r.badge && <> <span className="chip strong" title={r.eventName}>{r.badge}</span></>}</b><span className="muted">{r.reason}</span></div>
          <button className="btn small" onClick={() => act(r)}>{BUTTON[r.stage === 'shop' ? 'shop' : r.kind]}</button>
        </div>
      ))}
      {d.more > 0 && <button className="text-btn" onClick={toChecklist}>{d.more} more</button>}
    </section>
  );
}
