import { shortGame } from '../labels.js';
import { useMemo, useState } from 'react';
import { build, open, sortByEnd, remainingReward, atStake, endLabel, toggleClaimed, setReward, addManual, removeManual, localEnd } from '../events.js';
import { features, gameModule } from '../games/index.js';

const SHOWN = 6;
const num = (n) => n.toLocaleString('en-GB');

// Kort på Library: åpne events på tvers av spill, sortert på sluttdato, med premiumvaluta som fortsatt kan hentes.
// Kilden har ingen beløp, så beløp legges inn av brukeren; events uten beløp telles ikke med.
export default function EventRewards({ games, state, setEvents }) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ game: '', name: '', date: '', time: '04:00', reward: '' });
  const [bad, setBad] = useState(false);
  const mine = games.filter((g) => features(g).includes('events'));
  const now = Date.now();
  const all = useMemo(() => mine.flatMap((g) => build(g.id, state.eventFeed?.[g.id], state.events?.[g.id])),
    [mine.map((g) => g.id).join(), state.eventFeed, state.events]);
  if (!mine.length) return null;
  const list = sortByEnd(open(all, now));
  const byId = Object.fromEntries(mine.map((g) => [g.id, g]));
  const cur = (id) => gameModule(id).events.currency;
  const shown = list.slice(0, SHOWN);
  const gameId = form.game || mine[0].id;
  const left = remainingReward(list);
  const risk = atStake(list, now);

  const save = (id, fn) => { const e = all.find((x) => x.id === id); if (e) setEvents(e.game, fn(state.events?.[e.game])); };
  const add = () => {
    const next = addManual(state.events?.[gameId], { name: form.name, end: localEnd(form.date, form.time), reward: form.reward });
    if (!next) { setBad(true); return; }
    setEvents(gameId, next);
    setForm({ ...form, name: '', date: '', reward: '' });
    setBad(false);
  };

  return (
    <section className="widget event-rewards">
      <div className="w-head">Event rewards
        <span className="w-note">{left ? `${num(left)} ${mine.length === 1 ? cur(mine[0].id) : 'premium'} left` : 'Sorted by end date'}</span>
      </div>
      {risk > 0 && <span className="chip down">{'\u25BC'} {num(risk)} at stake this week</span>}
      {!list.length && <div className="muted small">No open events. Add one below, or wait for the next list.</div>}
      <div className="events">
        {shown.map((e) => (
          <div key={e.id} className={`event-row evr${e.claimed ? ' done' : ''}`} style={{ '--accent': byId[e.game].accent }}>
            <span className="event-name" title={e.name}>{e.name}</span>
            <span className="muted evr-end">{endLabel(e.end, now)}</span>
            <input className="search num" type="number" min="0" placeholder="?" aria-label={`${cur(e.game)} for ${e.name}`}
              key={`${e.id}:${e.reward}`} defaultValue={e.reward ?? ''}
              onBlur={(ev) => { if (ev.target.value !== String(e.reward ?? '')) save(e.id, (u) => setReward(u, e.id, ev.target.value)); }}
              onKeyDown={(ev) => { if (ev.key === 'Enter') ev.target.blur(); }} />
            <button className="btn" aria-pressed={e.claimed} onClick={() => save(e.id, (u) => toggleClaimed(u, e.id))}>{e.claimed ? 'Claimed' : 'Claim'}</button>
            {e.manual && edit && <button className="btn" onClick={() => save(e.id, (u) => removeManual(u, e.id))} aria-label={`Remove ${e.name}`}>{'\u00D7'}</button>}
          </div>
        ))}
      </div>
      {list.length > SHOWN && <div className="muted small">{list.length - SHOWN} more open</div>}
      <div className="w-foot">
        <span className="muted small">Event list from community data. Enter the reward yourself: it is not in the source.</span>
        <button className="btn" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Add event'}</button>
      </div>
      {edit && (
        <div className="evr-add">
          {mine.length > 1 && (
            <select className="search" value={gameId} onChange={(e) => setForm({ ...form, game: e.target.value })}>
              {mine.map((g) => <option key={g.id} value={g.id}>{shortGame(g)}</option>)}
            </select>
          )}
          <input className="search" placeholder="Event name" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="search" type="date" aria-label="End date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input className="search" type="time" aria-label="End time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <input className="search num" type="number" min="0" placeholder={cur(gameId)} aria-label={`Reward in ${cur(gameId)}`} value={form.reward}
            onChange={(e) => setForm({ ...form, reward: e.target.value })} />
          <button className="btn" onClick={add}>Add</button>
          {bad && <span className="down small">Needs a name, an end date and a whole reward amount.</span>}
        </div>
      )}
    </section>
  );
}
