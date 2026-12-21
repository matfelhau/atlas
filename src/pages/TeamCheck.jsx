import { Fragment, useEffect, useState } from 'react';
import { buildFor, charHref } from '../character.js';
import { cleanTeams, slotKeys } from '../teams.js';
import { uiDate } from '../labels.js';
import { teamRows, summary, parseNeed } from '../teamCheck.js';

// Account › Teams › stat check (spec 184). Words and the stat key come from mod.teams.check.
const ERROR = 'Type a number from 100 to 999.';
const REASON = { scan: 'Not scanned yet', number: 'No number set', both: 'Not scanned yet. No number set.' };
const SOURCE = { team: 'Typed for this team', target: 'From your build target' };
const pct = (n) => `${n.toFixed(1)}%`;

const Dash = () => <span className="muted" aria-label="Unknown">—</span>;

export function TeamCheckView({ gameId, words, rows, stats, names, form, error, sample, onOpen, onChange, onSave, onCancel }) {
  if (!rows.length) {
    return (
      <div className="empty">
        <span>No teams yet.</span>
        <span className="muted">Build a team first, then set a number for each member.</span>
        <a className="btn" href={`#/game/${gameId}/teams`}>Open teams</a>
      </div>
    );
  }
  const member = (slot, m) => {
    const c = names[m.id] || { name: m.id };
    const open = form?.slot === slot && form.id === m.id;
    const missing = m.status === 'unknown';
    return (
      <Fragment key={m.id}>
        <div className="kv-row tc-row">
          <span className="tc-who">
            {c.icon && <img src={c.icon} alt="" loading="lazy" decoding="async" />}
            <span className="tc-name">
              <span>{c.name}</span>
              {m.scanned === null && <a className="text-btn" href={charHref(gameId, m.id, 'build')}>Open character page</a>}
            </span>
          </span>
          <span className="num tc-val">
            {m.scanned === null ? <Dash /> : <b>{pct(m.scanned)}</b>}
            {m.scannedAt && <span className="muted">Scanned {uiDate(m.scannedAt, { day: 'numeric', month: 'short' })}</span>}
          </span>
          <span className="num tc-val">
            {m.need === null ? <Dash /> : <b>{pct(m.need)}</b>}
            {m.source && <span className="muted">{SOURCE[m.source]}</span>}
          </span>
          <span className="tc-end">
            {m.status === 'met' && <span className="chip up">Meets your number</span>}
            {m.status === 'short' && <span className="chip strong">Short by {pct(m.gap)}</span>}
            {missing && <span className="muted">{REASON[m.reason]}</span>}
            <button type="button" className={missing ? 'btn small' : 'btn ghost small'} onClick={() => onOpen(slot, m)}>
              {m.need === null ? 'Set number' : 'Change number'}
            </button>
          </span>
        </div>
        {m.share !== null && <div className="meter"><i style={{ width: `${m.share * 100}%` }} /></div>}
        {open && (
          <form className="kv-row tc-form" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
            <span className="tc-field">
              <span>{words.need.replace('{name}', c.name)}</span>
              <span className="muted">Leave empty to remove the number.</span>
            </span>
            <span className="tc-end">
              <input className="search num" inputMode="decimal" autoFocus aria-label={words.need.replace('{name}', c.name)}
                value={form.text} onChange={(e) => onChange(e.target.value)} />
              <button type="submit" className="btn primary small">Save</button>
              <button type="button" className="btn ghost small" onClick={onCancel}>Cancel</button>
            </span>
          </form>
        )}
        {open && error && <p className="muted" role="alert">{ERROR}</p>}
      </Fragment>
    );
  };
  return (
    <div className="tc">
      <h3>{words.title}</h3>
      <p className="muted">{words.sub}</p>
      <div className="statbar kpis">
        <div className="stat"><div className="big">{stats.met} of {stats.teams}</div><div className="label">Teams that meet your numbers</div></div>
        <div className="stat"><div className="big">{stats.short}</div><div className="label">Characters short</div></div>
        <div className="stat"><div className="big">{stats.unknown}</div><div className="label">Unknown</div></div>
      </div>
      <p className="muted">{words.note}</p>
      {rows.map((team) => (
        <section className="widget" key={team.slot}>
          <div className="w-head">
            <span>{team.title}</span>
            <span className="w-note">
              {team.status === 'met' ? 'Meets your numbers' : team.status === 'short' ? `${team.short} short` : 'Unknown'}
              {sample && ' · Sample numbers'}
            </span>
          </div>
          <div className="kv-row tc-row tc-cols">
            <span />
            <span className="num label">{words.scanned}</span>
            <span className="num label">Your number</span>
            <span />
          </div>
          {team.members.map((m) => member(team.slot, m))}
        </section>
      ))}
    </div>
  );
}

export default function TeamCheck({ gameId, mod, owned, teams, builds, targets, needs, sample, setNeed }) {
  const [details, setDetails] = useState(null);
  const [form, setForm] = useState(null); // { slot, id, text }, one at a time
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    mod.loadDetails().then((d) => { if (live) setDetails(d); });
    return () => { live = false; };
  }, [mod]);
  const words = mod.teams.check;
  const data = cleanTeams(teams, slotKeys(mod.teams), new Set(owned));
  const rows = teamRows(mod.teams, data, needs, targets, (id) => buildFor(builds, details?.characters?.[id]), words.stat);
  if (rows.length && !details) return <div className="empty muted">Loading</div>;
  const names = Object.fromEntries(mod.characters.map((c) => [c.id, { name: mod.label ? mod.label(c.name) : c.name, icon: c.icon || c.remote }]));
  const close = () => { setForm(null); setError(false); };
  const open = (slot, m) => {
    // Sample numbers are never prefilled, so saving cannot store them.
    setForm({ slot, id: m.id, text: m.source === 'team' && !sample ? String(m.need) : '' });
    setError(false);
  };
  const save = () => {
    const value = parseNeed(form.text);
    if (value === false) { setError(true); return; }
    setNeed(form.slot, form.id, value);
    close();
  };
  return (
    <TeamCheckView gameId={gameId} words={words} rows={rows} stats={summary(rows)} names={names} form={form} error={error} sample={sample}
      onOpen={open} onChange={(text) => setForm({ ...form, text })} onSave={save} onCancel={close} />
  );
}
