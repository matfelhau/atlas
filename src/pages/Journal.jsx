import { uiDate } from '../labels.js';
import { useMemo, useState } from 'react';
import { PERIODS, groupByStart, getDayStart, playDay, periodFrom, hours, duration, clock, DAY } from '../time.js';
import WhenYouPlay from '../WhenYouPlay.jsx';
import { parseClock, fieldTime, checkRanges, preview, awayText, played } from '../away.js';
import { journalSessions, timeByTag, emptyTagText, entryFor, entryStart, toggleTag, recentNotes, tagsFor, MAX_NOTE } from '../journal.js';

const LABEL = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '1y': '12 months', all: 'All time' };
const day = (t) => {
  const d = Math.round((playDay(Date.now()) - t) / DAY);
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });
};

// Journal-fanen: merk økter med hva du gjorde, og se hvor tiden gikk. Demo-økter vises, men kan ikke merkes.
export default function Journal({ game, sessions: grouped, journal, setJournal, away, setAway }) {
  const sessions = useMemo(() => journalSessions(grouped, away), [grouped, away]);
  const [period, setPeriod] = useState('30d');
  const [open, setOpen] = useState(null); // start på økten som redigeres
  const tags = tagsFor(game);
  const from = periodFrom(period);
  const list = useMemo(() => sessions.filter((s) => s.end > from), [sessions, from]);
  const rollover = getDayStart();
  const groups = useMemo(() => groupByStart(list), [list, rollover]);
  const bars = useMemo(() => timeByTag(list, journal, { from }, away), [list, journal, from, away]);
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
        <WhenYouPlay sessions={grouped} from={from} />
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
              <div key={n.key} className="jr-note"><div>{n.note}</div><div className="muted small">{day(playDay(n.start))}</div></div>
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
            <div className="jr-day-head"><b>{day(g.day)}</b><span className="muted small">{g.items.length} {g.items.length === 1 ? 'session' : 'sessions'}</span><b>{duration(g.items.reduce((n, s) => n + played(s, s.away), 0))}</b></div>
            {g.items.map((s) => (
              <Session key={s.start} s={s} rows={sessions} tags={tags} entry={entryFor(journal, s)} editing={open === s.start} setOpen={setOpen}
                save={(v) => setJournal(game.id, entryStart(journal, s), v)} saveAway={(ranges) => setAway(game.id, s.start, ranges)} />
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

export function Session({ s, rows, tags, entry, editing, setOpen, save, saveAway }) {
  const real = !s.demo;
  const [correcting, setCorrecting] = useState(false);
  const time = `${clock(s.start)} – ${clock(s.end)}`;
  const corrected = !!s.away?.length;
  const close = () => setCorrecting(false);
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
            {saveAway && !correcting && <button className="text-btn" onClick={() => setCorrecting(true)}>Correct play time</button>}
            <button className="btn" onClick={() => { close(); setOpen(null); }}>Done</button>
          </div>
        ) : (
          <div className="jr-tags">
            {corrected && <span className="chip strong">Corrected</span>}
            {entry?.tags.map((t) => <span key={t} className="chip strong">{t}</span>)}
            {real && <button className="chip jr-add" onClick={() => setOpen(s.start)}>{entry ? 'Edit' : '+ Tag'}</button>}
            {corrected && <span className="muted small">{awayText(s.away)}</span>}
            {entry?.note && <div className="jr-text">{entry.note}</div>}
          </div>
        )}
        {editing && real && correcting && (
          <CorrectPanel s={s} rows={rows}
            onSave={(ranges) => { saveAway(ranges); close(); }} onCancel={close}
            onRemove={() => { saveAway([]); close(); }} />
        )}
      </div>
      <b className="jr-len">{duration(played(s, s.away))}</b>
    </div>
  );
}

const hhmm = (t) => clock(t);
const dayName = (t) => uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });

// Panelet for korrigert spilletid. Forhåndsvisningen regnes ut før noe lagres; lagrede økter endres aldri.
export function CorrectPanel({ s, rows, initial, onSave, onCancel, onRemove }) {
  const saved = s.away || [];
  const [from, setFrom] = useState(initial?.from ?? (saved[0] ? hhmm(saved[0].from) : ''));
  const [to, setTo] = useState(initial?.to ?? (saved[0] ? hhmm(saved[0].to) : ''));
  const a = fieldTime(s, from, saved[0]?.from, hhmm), b = fieldTime(s, to, saved[0]?.to, hhmm);
  const picked = !!from && !!to;
  const ranges = picked && a !== null && b !== null ? [{ from: a, to: b }, ...saved.slice(1)] : null;
  const check = ranges ? checkRanges(s, ranges) : null;
  const error = picked && !ranges ? 'Pick a time inside the session.' : check?.error || '';
  const valid = !!check?.ranges;
  const p = preview(rows, s, valid ? check.ranges : saved, saved);
  const drawn = valid ? check.ranges : saved;
  const len = s.end - s.start;
  const stats = [
    ['This session', p.session], [dayName(p.day.from), p.day], [`Week of ${dayName(p.week.from)}`, p.week],
  ];
  return (
    <section className="widget jr-correct">
      <div className="w-head">Correct play time<span className="w-note">{dayName(s.start)} · {hhmm(s.start)} to {hhmm(s.end)}</span></div>
      <div className="meter jr-away" aria-hidden="true">
        <i />
        {drawn.map((r) => <i key={r.from} className="away" style={{ left: `${((r.from - s.start) / len) * 100}%`, width: `${((r.to - r.from) / len) * 100}%` }} />)}
      </div>
      <div className="jr-fields">
        <label>Away from<input className="search" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Away to<input className="search" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {error && <div className="muted small" role="alert">{error}</div>}
      <div className="statbar kpis">
        {stats.map(([label, v]) => (
          <div key={label} className="stat">
            <div className="big">{duration(v.after)}</div>
            <div className="label">{label}</div>
            {valid && <span className="chip">Was {duration(v.before)}</span>}
          </div>
        ))}
      </div>
      <div className="muted small">The recorded session, tags and note are kept. You can remove the correction later.</div>
      <div className="jr-actions">
        <button className="btn primary small" disabled={!valid} onClick={() => onSave(check.ranges)}>Save correction</button>
        <button className="btn small" onClick={onCancel}>Cancel</button>
        {saved.length > 0 && <button className="btn ghost small" onClick={onRemove}>Remove correction</button>}
      </div>
    </section>
  );
}
