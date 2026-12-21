import { shortGame } from '../labels.js';
import { Fragment, useMemo, useState } from 'react';
import { serverNote } from '../serverClocks.js';
import { build, listed, sortByNext, visibleEvents, claimable, remainingReward, atStake, nextAction, deadlineParts, markText, deadlineLabel, toggleClaimed, setReward, setDeadline, setLeft, addManual, removeManual, localEnd, localParts, inputEnd } from '../events.js';
import { features, gameModule } from '../games/index.js';

const num = (n) => n.toLocaleString('en-GB');

const dateOf = (ms) => localParts(ms).date;
const timeOf = (ms) => localParts(ms).time;
// Full deadline line as plain text: the row clips it to one line, so the title carries the rest.
const endText = (e, now, server) => [deadlineParts(e, now).map((p) => p.text).filter(Boolean).join(' \u00B7 '), server].filter(Boolean).join(' \u00B7 ');
// Deadlines on a row (spec 219, QA 21.12). With room, the row shows every deadline and the server note.
// In a narrow column (container query in styles.css) it shows the soonest one and a "+N" button that opens the
// Deadlines panel; N counts the hidden deadlines and the server note. Full text also stays in the title.
export function shortParts(e, now, server) {
  const named = deadlineParts(e, now).filter((p) => p.text);
  const hidden = Math.max(0, named.length - 1) + (server ? 1 : 0);
  return { first: named[0] || null, hidden };
}
const Part = ({ p }) => (p.soon ? <span className="chip strong">{p.text}</span> : <span className="muted">{p.text}</span>);
const LEFT = [['yes', 'Yes'], ['no', 'No'], [null, 'Unknown']];

// Frister-panelet under en rad (idé 136): Play by (fra kilden), Claim by og Shop closes (skrives inn), og om det er event-valuta igjen.
// Ukjent vises som "Unknown" og gjettes aldri ut fra sluttdatoen. onSave(next) får den nye lagrede verdien, eller false ved ugyldig dato.
export function DeadlinesPanel({ event, user, now = Date.now(), server, onSave }) {
  const [f, setF] = useState({ claimDate: dateOf(event.claim), claimTime: timeOf(event.claim), shopDate: dateOf(event.shop), shopTime: timeOf(event.shop), left: event.left });
  const [bad, setBad] = useState(false);
  const row = (label, ms, key) => (
    <div className="kv-row">
      <span>{label}</span>
      <span className="evr-dl-value">
        {Number.isFinite(ms) ? deadlineLabel(ms, now) : <span className="muted">Unknown</span>}
        {key && <>
          <input className="search" type="date" aria-label={`${label} date`} value={f[`${key}Date`]} onChange={(e) => setF({ ...f, [`${key}Date`]: e.target.value })} />
          <input className="search" type="time" aria-label={`${label} time`} value={f[`${key}Time`]} onChange={(e) => setF({ ...f, [`${key}Time`]: e.target.value })} />
        </>}
      </span>
    </div>
  );
  const save = () => {
    const at = (k) => inputEnd(event[k], f[`${k}Date`], f[`${k}Time`]);
    const claim = at('claim'), shop = at('shop');
    if ((f.claimDate && claim === null) || (f.shopDate && shop === null)) { setBad(true); return; }
    let v = setDeadline(user, event, 'claim', claim);
    v = v && setDeadline(v, event, 'shop', shop);
    v = v && setLeft(v, event, f.left);
    if (!v) { setBad(true); return; }
    setBad(false);
    onSave(v);
  };
  return (
    <div className="evr-dl-panel">
      {server && <div className="kv-row"><span>Server</span><span className="muted">{server}</span></div>}
      {row('Play by', event.end)}
      {row('Claim by', event.claim, 'claim')}
      {row('Shop closes', event.shop, 'shop')}
      <div className="kv-row">
        <span>Event currency left</span>
        <div className="seg small" role="group" aria-label="Event currency left">
          {LEFT.map(([v, label]) => <button key={label} className={f.left === v ? 'on' : ''} aria-pressed={f.left === v} onClick={() => setF({ ...f, left: v })}>{label}</button>)}
        </div>
      </div>
      <div className="kv-row"><span>{bad && <span className="down small">Needs a valid date and time.</span>}</span><button className="btn small" onClick={save}>Save</button></div>
    </div>
  );
}

// Kort på Library: åpne events på tvers av spill, sortert på sluttdato, med premiumvaluta som fortsatt kan hentes.
// Kilden har ingen beløp, så beløp legges inn av brukeren; events uten beløp telles ikke med.
export default function EventRewards({ games, state, setEvents }) {
  const [edit, setEdit] = useState(false);
  const [deadlines, setDeadlines] = useState(false);
  const [form, setForm] = useState({ game: '', name: '', date: '', time: '04:00', reward: '' });
  const [bad, setBad] = useState(false);
  const [panel, setPanel] = useState(null);
  const [more, setMore] = useState(false);
  const mine = games.filter((g) => features(g).includes('events'));
  const now = Date.now();
  const all = useMemo(() => mine.flatMap((g) => build(g.id, state.eventFeed?.[g.id], state.events?.[g.id])),
    [mine.map((g) => g.id).join(), state.eventFeed, state.events]);
  if (!mine.length) return null;
  const list = sortByNext(listed(all, now), now);
  const byId = Object.fromEntries(mine.map((g) => [g.id, g]));
  const cur = (id) => gameModule(id).events.currency;
  const { shown, hidden } = visibleEvents(list, more);
  const gameId = form.game || mine[0].id;
  const left = remainingReward(claimable(list, now));
  const risk = atStake(claimable(list, now), now);
  const server = (e) => serverNote(byId[e.game], state.settings?.gameServers);
  // +N opens the same Deadlines mode as Edit (one form at a time): it closes Add event, and Done closes it again.
  const openFold = (id) => { setEdit(false); setDeadlines(true); setPanel(panel === id ? null : id); };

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
      {risk > 0 && <span className="chip down">{num(risk)} at stake this week</span>}
      {!list.length && <div className="muted small">No open events. Add one below, or wait for the next list.</div>}
      <div className="events">
        {shown.map((e) => (
          <Fragment key={e.id}>
          <div className={`event-row evr${e.claimed ? ' done' : ''}`} style={{ '--accent': byId[e.game].accent }}>
            <span className="event-name" title={e.name}>{e.name}</span>
            <span className="evr-end" title={endText(e, now, server(e))}>
              <span className="evr-full">{deadlineParts(e, now).map((p, i) => <Fragment key={p.kind}>
                {i > 0 && ' \u00B7 '}
                {p.text && <Part p={p} />}
              </Fragment>)}
              {server(e) && <span className="muted">{` \u00B7 ${server(e)}`}</span>}</span>
              {shortParts(e, now, server(e)).hidden > 0 && <span className="evr-short">
                {shortParts(e, now, server(e)).first && <><Part p={shortParts(e, now, server(e)).first} />{' \u00B7 '}</>}
                <button className="text-btn" aria-expanded={panel === e.id} aria-label={`All deadlines for ${e.name}: ${endText(e, now, server(e))}`}
                  onClick={() => openFold(e.id)}>{`+${shortParts(e, now, server(e)).hidden}`}</button>
              </span>}
              {nextAction(e, now).stage === 'check' && <span className="chip">Check shop</span>}
              {nextAction(e, now).stage === 'shop' && <span className="chip">Currency left</span>}</span>
            <input className="search num" type="number" min="0" placeholder="?" aria-label={`${cur(e.game)} for ${e.name}`}
              key={`${e.id}:${e.reward}`} defaultValue={e.reward ?? ''}
              onBlur={(ev) => { if (ev.target.value !== String(e.reward ?? '')) save(e.id, (u) => setReward(u, e.id, ev.target.value)); }}
              onKeyDown={(ev) => { if (ev.key === 'Enter') ev.target.blur(); }} />
            {deadlines
              ? <button className="btn small" aria-expanded={panel === e.id} aria-label={`Edit deadlines for ${e.name}`} onClick={() => setPanel(panel === e.id ? null : e.id)}>Edit</button>
              : <button className="btn small" aria-pressed={e.claimed} aria-label={`Mark ${e.name} as claimed in Atlas`} onClick={() => save(e.id, (u) => toggleClaimed(u, e.id))}>{markText(e.claimed)}</button>}
            {e.manual && edit && <button className="icon-btn" onClick={() => save(e.id, (u) => removeManual(u, e.id))} aria-label={`Remove ${e.name}`}>{'\u00D7'}</button>}
          </div>
          {panel === e.id && <DeadlinesPanel event={e} user={state.events?.[e.game]} now={now} server={server(e)} onSave={(v) => { setEvents(e.game, v); setPanel(null); }} />}
          </Fragment>
        ))}
      </div>
      {(hidden > 0 || more) && <button className="text-btn" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show ${hidden} more`}</button>}
      <div className="w-foot">
        <span className="muted small">Atlas does not claim rewards. Claim in the game, then mark it here. Enter the reward yourself: it is not in the source.</span>
        <button className="btn small" aria-pressed={deadlines} onClick={() => { setDeadlines(!deadlines); setPanel(null); if (!deadlines) setEdit(false); }}>{deadlines ? 'Done' : 'Deadlines'}</button>
        <button className="btn small" aria-pressed={edit} onClick={() => { setEdit(!edit); if (!edit) { setDeadlines(false); setPanel(null); } }}>{edit ? 'Done' : 'Add event'}</button>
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
