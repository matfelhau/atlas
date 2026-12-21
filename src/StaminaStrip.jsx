import { useState } from 'react';
import { staminaStrip } from './home.js';
import { fromForm, formDefaults, canSubmit, openEdit } from './stamina.js';

// Stamina-stripen under Home-overskriften (spec 220). Verdien regnes ut når siden tegnes, uten timer.

// Inputene i skjemaet: verdi, reserve (bare spill med stamina.reserve) og klokkeslett.
export function StaminaFields({ g, form, setForm }) {
  const rs = g.stamina.reserve;
  return (
    <>
      <input type="number" min="0" max={rs ? 9999 : g.stamina.max} placeholder={`0–${g.stamina.max}`} value={form.value} autoFocus aria-label={`${g.stamina.name} now`}
        onChange={(e) => setForm({ ...form, value: e.target.value })} />
      {rs && (
        <input type="number" min="0" max={rs.max ?? 100000} placeholder={rs.max ? `0–${rs.max}` : 'Reserve'} value={form.reserve} aria-label={`${rs.name} now`}
          onChange={(e) => setForm({ ...form, reserve: e.target.value })} />
      )}
      <input type="time" value={form.clock} aria-label="Time you read it" onChange={(e) => setForm({ ...form, clock: e.target.value })} />
    </>
  );
}

// The whole form, used by the strip and by Resources on a game's Overview. on = { save, clear, cancel, setForm }.
export function StaminaForm({ g, form, ok = false, hasEntry = false, disabled = false, on = {} }) {
  return (
    <form className="stamina-form" onSubmit={(e) => { e.preventDefault(); if (canSubmit(disabled, ok)) on.save?.(g); }}>
      <StaminaFields g={g} form={form} setForm={on.setForm || (() => {})} />
      <button className="btn primary small" type="submit" disabled={disabled || !ok}>Save</button>
      {hasEntry && <button className="btn small" type="button" disabled={disabled} onClick={() => on.clear?.(g)}>Clear</button>}
      <button className="btn ghost small" type="button" onClick={() => on.cancel?.()}>Cancel</button>
    </form>
  );
}

// Which game is being edited, the typed values and the handlers. Example values never prefill the form.
export function useStaminaEdit(state, setStamina, disabled = false) {
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({ value: '', clock: '', reserve: '' });
  const now = Date.now();
  const game = (state.games || []).find((g) => g.id === edit && g.stamina) || null;
  const demo = state.staminaDemo || [];
  const ok = !!game && !!fromForm(form.value, form.clock, now, game.stamina, form.reserve);
  const on = {
    setForm,
    open: (g) => { setForm(formDefaults(state.stamina?.[g.id], demo.includes(g.id), now)); setEdit(g.id); },
    save: (g) => {
      if (disabled) return;
      const v = fromForm(form.value, form.clock, now, g.stamina, form.reserve);
      if (!v) return;
      setStamina(g.id, v);
      setEdit(null);
    },
    clear: (g) => { setStamina(g.id, null); setEdit(null); },
    cancel: () => setEdit(null),
  };
  return { edit: game ? openEdit(edit, disabled) : null, form, ok, hasEntry: !!(game && state.stamina?.[game.id]), on };
}

// Presentasjon: ett kort per spill. on = { open, save, clear, cancel, setForm }.
export function StaminaStripView({ cards, edit = null, form, ok = false, hasEntry = false, disabled = false, on = {} }) {
  if (!cards.length) return null;
  return (
    <div className="stamina-strip">
      {cards.map((c) => {
        const g = c.game;
        const open = edit === g.id;
        return (
          <section key={g.id} className={`widget stamina-row${c.lost ? ' over' : ''}`} style={{ '--accent': g.accent }}>
            <span className="thumb"><img src={g.icon} alt={g.name} /></span>
            <div className="stamina-main">
              <div className="stamina-top">
                <span className="stamina-name">{c.name}</span>
                {c.set
                  ? <b>{c.current}<span className="muted"> / {c.max}</span></b>
                  : <span className="muted" role="img" aria-label="Unknown">—</span>}
                {!open && <button className="btn small" disabled={disabled} onClick={() => on.open?.(g)}>{c.set ? 'Edit' : 'Set'}</button>}
              </div>
              {!open && c.set && <div className="meter"><i style={{ width: `${c.pct}%` }} /></div>}
              {!open && (c.set
                ? <div className="stamina-sub"><span className="muted">{c.seen}</span><span className={c.lost ? 'down' : ''}>{c.text}</span></div>
                : <div className="stamina-sub"><span className="muted">Not recorded</span></div>)}
              {!open && c.reserve && (
                <div className="stamina-sub"><span>{c.reserve.label}</span>{c.reserve.text && <span className={c.reserve.full ? 'down' : ''}>{c.reserve.text}</span>}</div>
              )}
              {open && <StaminaForm g={g} form={form} ok={ok} hasEntry={hasEntry} disabled={disabled} on={on} />}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function StaminaStrip({ state, setStamina, disabled = false }) {
  const cards = staminaStrip(state, Date.now());
  const { edit, form, ok, hasEntry, on } = useStaminaEdit(state, setStamina, disabled);
  return <StaminaStripView cards={cards} edit={edit} form={form} ok={ok} hasEntry={hasEntry} disabled={disabled} on={on} />;
}
