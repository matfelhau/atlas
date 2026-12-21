import { useState } from 'react';
import { inSentence } from '../pullPlan.js';
import { addPull, pathFromForm, MAX_PATH_NAME, typedForLog, combined, pityStatus, recent, stats, totalPulls, itemPlural } from '../pulls.js';

const pct = (r) => (r === null ? '–' : `${Math.round(r * 100)}%`);
const avg = (a) => (a === null ? '–' : Math.round(a));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const num = (s) => (s === '' ? 0 : Number(s));

export default function Pulls({ state, setPulls }) {
  const games = state.games.filter((g) => g.pulls);
  const all = combined(state.pulls, games.map((g) => g.id));
  return (
    <div className="page pulls-page">
      <header className="page-head">
        <h1>Pulls</h1>
        <span className="muted">Entered by hand from the in-game history screen</span>
      </header>
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{pct(all.rate)}</div><div className="label">50/50 won</div>{all.won + all.lost > 0 && <span className="chip">{all.won} of {all.won + all.lost}</span>}</div>
        <div className="stat"><div className="stat-value">{avg(all.avg)}</div><div className="label">Average pity</div></div>
        <div className="stat"><div className="stat-value">{all.count}</div><div className="label">Top-rank pulls logged</div><span className="chip">{games.length} {games.length === 1 ? 'game' : 'games'}</span></div>
      </div>
      <div className="pulls-cols">
        {games.map((g) => <Column key={g.id} game={g} value={state.pulls?.[g.id]} save={(v, typed) => setPulls(g.id, v, typed)} />)}
      </div>
    </div>
  );
}

export function Column({ game, value = {}, save }) {
  const cfg = game.pulls;
  const rank = cfg.ranks?.[5] || 'top-rank';
  const main = cfg.banners[0];
  const [edit, setEdit] = useState(false);
  const [add, setAdd] = useState(false);
  const st = stats(value.log);
  const main5 = pityStatus(value.pity?.[main.id], main);
  const names = Object.fromEntries(cfg.banners.map((b) => [b.id, b.name]));
  return (
    <section className="widget pulls-col" style={{ '--accent': game.accent }}>
      <div className="pulls-head">
        <img src={game.icon} alt="" />
        <b>{game.name}</b>
        {main.guarantee && <span className="chip strong">{value.guaranteed?.[main.id] ? 'Guaranteed' : '50/50'}</span>}
      </div>
      <div className="pulls-pity">
        <span><b className="big">{main5.pity}</b> <span className="muted">/ {main5.hard}</span></span>
        <span className="muted">Soft pity at {main.soft}</span>
      </div>
      <div className="tgt-bar pulls-bar"><i style={{ width: `${main5.pct}%` }} /><s style={{ left: `${main5.softPct}%` }} /></div>
      {cfg.banners.slice(1).map((b) => {
        const p = pityStatus(value.pity?.[b.id], b);
        return <div key={b.id} className="pulls-row"><span className="muted">{b.name}</span><b>{p.pity} / {p.hard}{b.guarantee && value.guaranteed?.[b.id] ? ' · guaranteed' : ''}</b></div>;
      })}
      <div className="pulls-row"><span className="muted">{itemPlural(cfg.item)} and {cfg.currency}</span><b>{totalPulls(value.wallet, cfg.rate) ?? <span className="muted">Unknown pulls</span>}{totalPulls(value.wallet, cfg.rate) !== null && ' pulls'}</b></div>
      <div className="label pulls-sub">Last {rank}</div>
      {!st.count && <div className="muted pulls-empty">No {rank} logged yet.</div>}
      {recent(value.log).map((e, i) => (
        <div key={i} className="pulls-row">
          <b>{e.name}</b>
          <span className="muted">{names[e.banner]} · at {e.pity}</span>
          {e.won5050 === true && <span className="chip up">Won</span>}
          {e.won5050 === false && <span className="chip down">Lost</span>}
          {e.won5050 === null && <span className="chip">Guaranteed</span>}
        </div>
      ))}
      <div className="pulls-row"><span className="muted">50/50 won</span><b>{st.won} of {st.won + st.lost}</b></div>
      <div className="pulls-row"><span className="muted">Average {rank} pity</span><b>{avg(st.avg)}</b></div>
      <div className="pulls-btns">
        <button className="btn" aria-pressed={edit} onClick={() => { setEdit(!edit); setAdd(false); }}>Edit counters</button>
        <button className="btn" aria-pressed={add} onClick={() => { setAdd(!add); setEdit(false); }}>Add {rank}</button>
      </div>
      {edit && <EditForm cfg={cfg} value={value} save={(v, typed) => { save(v, typed); setEdit(false); }} />}
      {add && <AddForm cfg={cfg} value={value} save={(v, typed) => { save(v, typed); setAdd(false); }} />}
    </section>
  );
}

export function EditForm({ cfg, value, save }) {
  const [d, setD] = useState({ currency: value.wallet?.currency ?? '', items: value.wallet?.items ?? '', pity: { ...value.pity }, guaranteed: { ...value.guaranteed }, path: { ...value.path } });
  const [typed, setTyped] = useState([]);
  const touch = (k) => setTyped((t) => (t.includes(k) ? t : [...t, k]));
  const setPath = (id, k, v) => setD({ ...d, path: { ...d.path, [id]: { ...d.path[id], [k]: v } } });
  const submit = () => save({ ...value, path: pathFromForm(d.path, cfg), wallet: { currency: num(d.currency), items: num(d.items) }, pity: Object.fromEntries(Object.entries(d.pity).map(([k, v]) => [k, num(v)])), guaranteed: d.guaranteed }, typed);
  return (
    <div className="pulls-form">
      <label className="muted">{cfg.currency}<input className="search" type="number" min="0" value={d.currency} onChange={(e) => { touch('wallet.currency'); setD({ ...d, currency: e.target.value }); }} /></label>
      <label className="muted">{itemPlural(cfg.item)}<input className="search" type="number" min="0" value={d.items} onChange={(e) => { touch('wallet.items'); setD({ ...d, items: e.target.value }); }} /></label>
      {cfg.banners.map((b) => (
        <div key={b.id} className="pulls-form-row">
          <label className="muted">{b.name} pity<input className="search" type="number" min="0" max={b.hard - 1} value={d.pity[b.id] ?? ''} onChange={(e) => { touch(`pity.${b.id}`); setD({ ...d, pity: { ...d.pity, [b.id]: e.target.value } }); }} /></label>
          {b.guarantee && <label className="muted"><input type="checkbox" checked={!!d.guaranteed[b.id]} onChange={(e) => { touch(`guaranteed.${b.id}`); setD({ ...d, guaranteed: { ...d.guaranteed, [b.id]: e.target.checked } }); }} /> Guaranteed</label>}
          {Number.isInteger(b.path?.max) && <label className="muted">{b.path.points}<input className="search" type="number" min="0" max={b.path.max} value={d.path[b.id]?.points ?? ''} onChange={(e) => setPath(b.id, 'points', e.target.value)} /></label>}
          {Number.isInteger(b.path?.max) && <label className="muted">Chosen {inSentence(b.name.replace(/ banner$/i, ''))}<input className="search" maxLength={MAX_PATH_NAME} value={d.path[b.id]?.name ?? ''} onChange={(e) => setPath(b.id, 'name', e.target.value)} /></label>}
        </div>
      ))}
      <button className="btn primary" onClick={submit}>Save</button>
    </div>
  );
}

function AddForm({ cfg, value, save }) {
  const [e, setE] = useState({ name: '', pity: '', date: today(), banner: cfg.banners[0].id, won: '' });
  const entry = { name: e.name, pity: Number(e.pity), date: e.date, banner: e.banner, won5050: e.won === '' ? null : e.won === 'won' };
  const next = addPull(value, entry, cfg);
  return (
    <div className="pulls-form">
      <input className="search" placeholder="Name" value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} />
      <input className="search" type="number" min="1" placeholder="Pity when pulled" value={e.pity} onChange={(x) => setE({ ...e, pity: x.target.value })} />
      <input className="search" type="date" value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} />
      <select className="search" value={e.banner} onChange={(x) => setE({ ...e, banner: x.target.value })}>{cfg.banners.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      <select className="search" value={e.won} onChange={(x) => setE({ ...e, won: x.target.value })}>
        <option value="">Guaranteed or unknown</option><option value="won">Won 50/50</option><option value="lost">Lost 50/50</option>
      </select>
      <button className="btn primary" disabled={!next} onClick={() => save(next, typedForLog(next, entry))}>Add</button>
    </div>
  );
}
