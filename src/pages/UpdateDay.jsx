import { useMemo, useEffect } from 'react';
import { nextVersion, lastVersion, updateWindow, windowLabel, defaultChecklist, nextStep, history, pastVersions, dayRows, clockIn, dateIn, dayLabel, serverLabel, daysToUpdate, pullsFor, serverOf, rowId, focusPending } from '../updateDay.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const num = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const STATE = { claimed: ['Claimed', 'up'], missed: ['Missed', 'down'], unknown: ['Unknown', ''] };

// Versions › Update day: oppdateringsdagen for neste kunngjorte versjon. Tider lagres i servertid og vises i lokal tid.
// ticks = { versjon: { punkt: true } } for spillet; setTick(versjon, punkt, ferdig). Ingen nedtelling: regnes ved visning.
export default function UpdateDay({ game, mod, ticks, setTick }) {
  const now = Date.now();
  useEffect(() => { focusPending(window.sessionStorage, document); }, []);
  const currency = mod?.updateDay?.currency || game.pulls?.currency?.toLowerCase() || null;
  const next = useMemo(() => nextVersion(game, now, currency), [game, currency]); // eslint-disable-line react-hooks/exhaustive-deps
  const past = useMemo(() => history(pastVersions(game, now), ticks), [game, ticks]); // eslint-disable-line react-hooks/exhaustive-deps
  const server = serverOf(game);
  const claimed = past.slice(0, 4);
  const missed = claimed.find((h) => h.state === 'missed');
  const earlier = (
    <section className="widget">
      <div className="w-head">Earlier updates</div>
      {past.length ? past.slice(0, 8).map((h) => (
        <div key={h.version} className="ud-hist">
          <b>{h.version}</b><span className="muted">{dayLabel(h.date)}</span>
          <span>{h.comp !== null ? `${h.comp} ${currency || ''}`.trim() : ''}</span>
          <span className={`chip ${STATE[h.state][1]}`}>{STATE[h.state][0]}</span>
        </div>
      )) : <div className="muted">No earlier updates recorded.</div>}
    </section>
  );

  if (!next) {
    const last = lastVersion(game, now, currency);
    return (
      <div className="ud">
        <section className="widget">
          <div className="w-head">Update day</div>
          <div className="empty"><div>No update date announced yet.</div>
            {last && <div className="muted">Last update: {last.name}, {dayLabel(last.date)}</div>}</div>
        </section>
        {earlier}
      </div>
    );
  }

  const tz = server ? server.offset : 0;
  const win = updateWindow(next, tz);
  const items = defaultChecklist(next);
  const done = ticks?.[next.name] || {};
  const started = !win || now >= win.start;
  const first = nextStep(items, done, started);
  const away = daysToUpdate(next, win, now, tz);
  const length = win ? Math.round(((win.end - win.start) / 3_600_000) * 10) / 10 : null;
  const pulls = pullsFor(next.compensation, game.pulls?.rate);

  return (
    <div className="ud">
      <div className="statbar">
        <div className="stat">
          <div className="stat-value">{win ? dateIn(win.start) : dayLabel(next.date)}</div>
          <div className="label">Version {next.name} update</div>
          <span className="chip">{away <= 0 ? 'Today' : `${plural(away, 'day')} away`}</span>
        </div>
        <div className="stat">
          <div className="stat-value">{windowLabel(win, clockIn)}</div>
          <div className="label">Maintenance window</div>
          {win && <span className="chip">{win.estimated ? `${num(length)} h · usual length` : `${num(length)} h`}</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{Number.isFinite(next.compensation) ? `${next.compensation} ${currency || ''}`.trim() : '–'}</div>
          <div className="label">Compensation</div>
          {pulls !== null && <span className="chip up">{plural(pulls, 'pull')}</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{claimed.filter((h) => h.state === 'claimed').length} of {claimed.length}</div>
          <div className="label">Claimed, last updates</div>
          {missed && <span className="chip down">{missed.version} missed</span>}
        </div>
      </div>

      <div className="ud-cols">
        <section className="widget">
          <div className="w-head">The day, hour by hour<span className="w-note">Your local time</span></div>
          {win ? (
            <ol className="ud-rows">
              {dayRows(next, win).map((r) => (
                <li key={r.title}>
                  <div className="ud-time">{clockIn(r.at)}</div>
                  <b>{r.title}</b>
                  <div className="muted">{r.text}</div>
                </li>
              ))}
            </ol>
          ) : <div className="muted">No maintenance time known for this version.</div>}
          {win && (
            <div className="ud-foot muted">
              Server time {server ? `${windowLabel(win, (t) => clockIn(t, fixed(tz)))} ${serverLabel(tz)}` : ''}
              {win.estimated && <span className="chip">Estimated</span>}
            </div>
          )}
        </section>
        <div className="ud-side">
          <section className="widget">
            <div className="w-head">Update day checklist<span className="w-note">Shown on Overview as Do first</span></div>
            {items.map((i) => (
              <label key={i.id} id={rowId(i.id)} tabIndex={-1} className={`check-item ud-item${done[i.id] ? ' done' : ''}`}>
                <input type="checkbox" checked={!!done[i.id]} onChange={() => setTick(next.name, i.id, !done[i.id])} />
                <span><b>{i.label}</b>{i.sub && <span className="muted">{i.sub}</span>}</span>
                {!done[i.id] && (i.when === 'after' && !started ? <span className="chip warn">After update</span> : <span className="chip">{first?.id === i.id ? 'Do first' : 'Open'}</span>)}
              </label>
            ))}
          </section>
          {earlier}
        </div>
      </div>
    </div>
  );
}

// Fast tidssone for servertid: Etc/GMT-8 betyr UTC+8 (tegnet er snudd i IANA-navnene).
const fixed = (tz) => `Etc/GMT${tz > 0 ? '-' : '+'}${Math.abs(tz)}`;
