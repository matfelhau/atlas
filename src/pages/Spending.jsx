import { shortGame } from '../labels.js';
import { StatValue, PanelNote } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { useState } from 'react';
import { versionsFrom } from '../versions.js';
import {
  TYPES, TYPE_LABEL, SYMBOL, monthName, dayKey, parseAmount, amountText, money, niceTop, axisLabel, monthTotals, kpis, perPullMinor, byType, byGame,
  budgetStatus, addEntry, updateEntry, removeEntry, setBudget, atCap, newId, fromForm, dateLabel,
} from '../spending.js';

const SHOWN = 20;
const blank = (now) => ({ date: dayKey(now), name: '', type: 'other', amount: '', pulls: '', note: '' });
const toForm = (e) => ({ date: e.date, name: e.name, type: e.type, amount: amountText(e.amount), pulls: e.pulls ? String(e.pulls) : '', note: e.note || '' });

// Spending-fanen: manuell logg over kjøp med ekte penger. Atlas leser aldri en konto. Demo-data gir aldri kjøp.
// all = state.spending (alle spill), setValue lagrer verdien for dette spillet.
export default function Spending({ game, games = [], all = {}, currency = 'NOK', setValue, now = Date.now() }) {
  const value = all?.[game.id];
  const log = value?.log || [];
  const [ui, setUi] = useState(null); // null | 'add' | 'budget' | id på oppføringen som redigeres
  const [form, setForm] = useState(() => blank(now));
  const [touched, setTouched] = useState(false);
  const [budgetText, setBudgetText] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [hover, setHover] = useState(null);

  const open = (next, f = blank(now)) => { setUi(next); setForm(f); setTouched(false); };
  const close = () => setUi(null);
  const save = (v) => setValue(v);

  const versions = versionsFrom(game, now);
  const k = kpis(log, versions, now);
  const budget = budgetStatus(log, value?.budget, now);
  const months = monthTotals(log, now);
  const types = byType(log, now);
  const perGame = byGame(all, games.filter((g) => g.pulls), now);
  const rows = log.slice().reverse();
  const month = monthName(new Date(now).getMonth());

  const editing = ui && ui !== 'add' && ui !== 'budget' ? log.find((e) => e.id === ui) : null;
  const draft = ui === 'add' || editing ? fromForm(form, now, editing ? editing.id : newId()) : null;
  const sym = SYMBOL[currency] ?? currency;

  const submit = () => {
    if (!draft?.entry) return;
    save(editing ? updateEntry(value, editing.id, draft.entry) : addEntry(value, draft.entry));
    close();
  };
  const remove = () => { save(removeEntry(value, editing.id)); close(); };
  const budgetValue = budgetText.trim() === '' || budgetText.trim() === '0' ? 0 : parseAmount(budgetText);
  const submitBudget = () => { if (budgetValue === null) return; save(setBudget(value, budgetValue)); close(); };

  const head = (
    <div className="ws-head"><h2>Spending</h2><span className="muted">What you have paid, entered by you. Atlas never reads your account.</span></div>
  );

  if (!log.length && !value?.budget && !ui) {
    return (
      <div className="spending" style={{ '--accent': game.accent }}>
        {head}
        <div className="empty">
          <span>No purchases logged.</span>
          <span className="muted">Add what you buy and Atlas adds it up per month.</span>
          <button className="btn" onClick={() => open('add')}>Add purchase</button>
        </div>
      </div>
    );
  }

  const top = niceTop(Math.max(0, ...months.map((m) => m.total)));
  const h = hover !== null ? months[hover] : null;
  const typeMax = Math.max(1, ...types.map((t) => t.total));
  const gameMax = Math.max(1, ...perGame.map((g) => g.total));
  const shown = showAll ? rows : rows.slice(0, SHOWN);

  return (
    <div className="spending" style={{ '--accent': game.accent }}>
      {head}
      <div className="statbar kpis">
        <div className="stat"><div className="big">{money(k.month, currency)}</div><div className="label">This month</div></div>
        {k.version !== null && <div className="stat"><div className="big">{money(k.version, currency)}</div><div className="label">This version</div></div>}
        <div className="stat"><div className="big">{money(k.year, currency)}</div><div className="label">Last 12 months</div></div>
        <div className="stat">
          <StatValue state={valueState({ value: k.perPull ? money(perPullMinor(k.perPull), currency) : null })} />
          <div className="label">Average per pull</div>
          {k.perPull && <span className="chip">From {k.perPull.purchases} {k.perPull.purchases === 1 ? 'purchase' : 'purchases'} with pulls entered</span>}
        </div>
      </div>

      {!k.perPull && <PanelNote text="Enter pulls on a purchase to see the average." />}
      <div className="spend-cols">
        <section className="widget">
          <div className="w-head">{month} budget<span className="w-note">{budget && budget.over > 0 ? <span className="chip down">Over budget</span> : 'This month'}</span></div>
          {ui === 'budget' ? (
            <div className="pulls-form">
              <label className="muted">Monthly budget
                <input className="search" inputMode="decimal" placeholder={sym} value={budgetText} onChange={(e) => setBudgetText(e.target.value)} />
              </label>
              {budgetValue === null && <span className="muted">Enter an amount above 0.</span>}
              <div className="pulls-btns">
                <button className="btn primary small" disabled={budgetValue === null} onClick={submitBudget}>Save</button>
                <button className="btn small" onClick={close}>Cancel</button>
              </div>
            </div>
          ) : budget ? (
            <>
              <div className="spend-amount"><span className="big">{money(budget.spent, currency)}</span><span className="muted"> of {money(budget.budget, currency)}</span></div>
              <div className={budget.over > 0 ? 'meter over' : 'meter'}><i style={{ width: `${Math.round(budget.share * 100)}%` }} /></div>
              <p className="savings-note">{budget.over > 0 ? `${money(budget.over, currency)} over this month.` : `${money(budget.left, currency)} left this month.`}</p>
              <div className="pulls-btns"><button className="btn ghost small" onClick={() => { setBudgetText(amountText(budget.budget)); open('budget', form); }}>Change</button></div>
            </>
          ) : (
            <>
              <p className="muted savings-note">No monthly budget set.</p>
              <div className="pulls-btns"><button className="btn small" onClick={() => { setBudgetText(''); open('budget', form); }}>Set budget</button></div>
            </>
          )}
        </section>

        <section className="widget">
          <div className="w-head">Per month<span className="w-note">{h ? `${h.title} · ${h.total ? money(h.total, currency) : 'Nothing'}` : 'Last 12 months'}</span></div>
          <div className="chart2">
            <div className="y">
              {[1, 0.5].map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{axisLabel(top * g)}</span>)}
            </div>
            <div className="plot" onMouseLeave={() => setHover(null)}>
              {[1, 0.5].map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
              {months.map((m, i) => (
                <div key={m.key} className={`col${hover === i ? ' hover' : ''}${m.now ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
                  <div className={m.total ? 'b' : 'b none'} style={{ height: m.total ? `${Math.max(2, (m.total / top) * 100)}%` : undefined }} />
                  <span className="tick">{m.tick}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="spend-cols even">
        <section className="widget">
          <div className="w-head">By type<span className="w-note">Last 12 months</span></div>
          {types.length ? types.map((t) => (
            <div key={t.type} className="jr-bar spend-bar">
              <span>{t.label}</span>
              <div className="meter"><i style={{ width: `${(t.total / typeMax) * 100}%` }} /></div>
              <b>{money(t.total, currency)}</b>
            </div>
          )) : <p className="muted savings-note">No purchases in the last 12 months.</p>}
        </section>
        {perGame.length > 1 && (
          <section className="widget">
            <div className="w-head">By game<span className="w-note">Last 12 months</span></div>
            {perGame.map((g) => (
              <div key={g.game.id} className="jr-bar spend-bar" style={{ '--accent': g.game.accent }}>
                <span>{shortGame(g.game)}</span>
                <div className="meter"><i style={{ width: `${(g.total / gameMax) * 100}%` }} /></div>
                <b>{money(g.total, currency)}</b>
              </div>
            ))}
          </section>
        )}
      </div>

      <section className="widget">
        <div className="w-head">Purchases
          <span className="w-note">{atCap(value) ? 'Remove an old purchase to add a new one.' : ''}</span>
          <button className="btn small" disabled={atCap(value) || ui === 'add'} onClick={() => open('add')}>Add purchase</button>
        </div>
        {draft && (
          <div className="pulls-form">
            {ui === 'add' && !!game.spending?.presets?.length && (
              <div className="spend-chips" role="group" aria-label="Quick picks">
                {game.spending.presets.map((p) => (
                  <button key={p.id} className="chip" onClick={() => { setForm({ ...form, name: p.name, type: p.type }); setTouched(true); }}>{p.name}</button>
                ))}
              </div>
            )}
            <div className="spend-fields">
              <label className="muted">Date<input className="search" type="date" max={dayKey(now)} value={form.date} onChange={(e) => { setForm({ ...form, date: e.target.value }); setTouched(true); }} /></label>
              <label className="muted">What<input className="search" maxLength={60} value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setTouched(true); }} /></label>
              <label className="muted">Amount ({sym})<input className="search" inputMode="decimal" value={form.amount} onChange={(e) => { setForm({ ...form, amount: e.target.value }); setTouched(true); }} /></label>
              <label className="muted">Pulls it gave (optional)<input className="search" inputMode="numeric" value={form.pulls} onChange={(e) => { setForm({ ...form, pulls: e.target.value }); setTouched(true); }} /></label>
              <label className="muted">Note (optional)<input className="search" maxLength={80} value={form.note} onChange={(e) => { setForm({ ...form, note: e.target.value }); setTouched(true); }} /></label>
            </div>
            <div className="spend-chips" role="group" aria-label="Type">
              <span className="muted">Type</span>
              {TYPES.map((t) => (
                <button key={t} className={form.type === t ? 'chip strong' : 'chip'} aria-pressed={form.type === t} onClick={() => { setForm({ ...form, type: t }); setTouched(true); }}>{TYPE_LABEL[t]}</button>
              ))}
            </div>
            {touched && draft.error && <span className="muted spend-error">{draft.error}</span>}
            <div className="pulls-btns">
              <button className="btn primary small" disabled={!draft.entry} onClick={submit}>Save</button>
              <button className="btn small" onClick={close}>Cancel</button>
              {editing && <button className="btn danger small" onClick={remove}>Remove</button>}
            </div>
          </div>
        )}
        <div className="roster-wrap flat">
          <table className="roster">
            <tbody>
              {shown.map((e) => (
                <tr key={e.id} tabIndex={0} onClick={() => open(e.id, toForm(e))} onKeyDown={(ev) => { if (ev.key === 'Enter') open(e.id, toForm(e)); }}>
                  <td className="muted">{dateLabel(e.date, now)}</td>
                  <td>{e.name}</td>
                  <td className="num">{money(e.amount, currency)}</td>
                  <td className="muted">{e.pulls ? `${e.pulls} pulls` : ''}</td>
                  <td className="muted">{e.note || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="empty muted">No purchases logged.</div>}
        </div>
        {!showAll && rows.length > SHOWN && <button className="text-btn" onClick={() => setShowAll(true)}>Show all {rows.length}</button>}
      </section>
    </div>
  );
}
