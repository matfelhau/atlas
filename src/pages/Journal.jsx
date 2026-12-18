import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import { PERIODS, groupByDay, startOfDay, hours, duration, clock, DAY } from '../time.js';
import { journalSessions, timeByTag, emptyTagText, entryFor, entryStart, toggleTag, recentNotes, tagsFor, MAX_NOTE } from '../journal.js';

const LABEL = { '7d': '7 days', '30d': '30 days', '90d': '90 days', all: 'All time' };
const day = (t) => {
  const d = Math.round((startOfDay(Date.now()) - t) / DAY);
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });
};

// Journal-fanen: merk økter med hva du gjorde, og se hvor tiden gikk. Demo-økter vises, men kan ikke merkes.
export default function Journal({ game, sessions: grouped, journal, setJournal }) {
  const sessions = useMemo(() => journalSessions(grouped), [grouped]);
  const [period, setPeriod] = useState('30d');
  const [open, setOpen] = useState(null); // start på økten som redigeres
  const tags = tagsFor(game);
  const days = period === 'all' ? 0 : parseInt(period, 10);
  const from = days ? startOfDay(Date.now()) - (days - 1) * DAY : 0;
  const list = useMemo(() => sessions.filter((s) => s.end > from), [sessions, from]);
  const groups = useMemo(() => groupByDay(list), [list]);
  const bars = useMemo(() => timeByTag(list, journal, { from }), [list, journal, from]);
  const notes = useMemo(() => recentNotes(sessions, journal), [sessions, journal]);
  const max = Math.max(1, ...bars.map((b) => b.ms));

  if (!sessions.length)
    return (
      <div className="empty">
        <div>No sessions yet</div>
        <div className="muted">Play time is recorded automatically while Atlas runs in the tray.</div>
      </div>
    );

  return (
    <div className="stats">
      <aside className="side">
        <section className="widget">
          <div className="w-head">Where the time went<span className="muted small">{LABEL[period]}</span></div>
          {bars.length ? bars.map((b) => (
            <div key={b.tag ?? '-'} className={b.tag ? 'jr-bar' : 'jr-bar dim'}>
              <span>{b.tag || 'Untagged'}</span>
              <div className="meter"><i style={{ width: `${(b.ms / max) * 100}%` }} /></div>
              <b>{hours(b.ms)}</b>
            </div>
          )) : <div className="muted small">{emptyTagText(list)}</div>}
        </section>
        {notes.length > 0 && (
          <section className="widget">
            <div className="w-head">Notes</div>
            {notes.map((n) => (
              <div key={n.key} className="jr-note"><div>{n.note}</div><div className="muted small">{day(startOfDay(n.start))}</div></div>
            ))}
          </section>
        )}
      </aside>
      <section className="widget feed">
        <div className="w-head">Journal
          <div className="seg small">{PERIODS.map(([k, l]) => <button key={k} className={k === period ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}</div>
        </div>
        {groups.map((g) => (
          <div key={g.day} className="jr-day">
            <div className="jr-day-head"><b>{day(g.day)}</b><span className="muted small">{g.items.length} {g.items.length === 1 ? 'session' : 'sessions'}</span><b>{duration(g.ms)}</b></div>
            {g.items.map((s) => (
              <Session key={s.start} s={s} tags={tags} entry={entryFor(journal, s)} editing={open === s.start} setOpen={setOpen}
                save={(v) => setJournal(game.id, entryStart(journal, s), v)} />
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

function Session({ s, tags, entry, editing, setOpen, save }) {
  const real = !s.demo;
  const time = `${clock(s.start)} – ${clock(s.end)}`;
  return (
    <div className={editing ? 'jr-session editing' : 'jr-session'}>
      <span className="jr-time">{time}</span>
      <div className="jr-body">
        {editing && real ? (
          <div className="jr-edit">
            <div className="w-head">What did you do?</div>
            <div className="jr-tags">
              {tags.map((t) => (
                <button key={t} className="btn" aria-pressed={!!entry?.tags.includes(t)} onClick={() => save(toggleTag(entry, t))}>{t}</button>
              ))}
            </div>
            <input className="search" placeholder="Short note" maxLength={MAX_NOTE} defaultValue={entry?.note || ''} aria-label="Note"
              onBlur={(e) => e.target.value.trim() !== (entry?.note || '') && save({ tags: entry?.tags || [], note: e.target.value })} />
            <button className="btn" onClick={() => setOpen(null)}>Done</button>
          </div>
        ) : (
          <div className="jr-tags">
            {entry?.tags.map((t) => <span key={t} className="chip strong">{t}</span>)}
            {real && <button className="chip jr-add" onClick={() => setOpen(s.start)}>{entry ? 'Edit' : '+ Tag'}</button>}
            {entry?.note && <div className="jr-text">{entry.note}</div>}
          </div>
        )}
      </div>
      <b className="jr-len">{duration(s.end - s.start)}</b>
    </div>
  );
}
