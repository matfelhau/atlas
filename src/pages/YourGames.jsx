import { useState } from 'react';
import ImportInstalled from './ImportInstalled.jsx';
import { formState, errorText, TEMPLATE_LIST, TEMPLATES, ACCENTS, MAX, BLANK } from '../customGames.js';

// Settings › Games › Your games (spec 67): listen over spill du har lagt til selv, og skjemaet for å legge til eller endre ett.
// initialForm brukes bare av testene: { mode: 'add' | 'edit', id?, input, touched?, server? }.
export default function YourGames({ state, initialForm = null, initialImport = null }) {
  const [form, setForm] = useState(initialForm);
  const [importing, setImporting] = useState(!!initialImport);
  const custom = state.customGames || [];
  const real = custom.filter((c) => !c.demo);
  const demoIds = custom.filter((c) => c.demo).map((c) => c.id);
  const byId = Object.fromEntries(state.games.map((g) => [g.id, g]));
  const full = real.length >= MAX;
  // Spillene et nytt eller endret spill må skille seg fra: alle unntatt demospillet og det som endres.
  const others = state.games.filter((g) => !demoIds.includes(g.id) && g.id !== form?.id);

  const open = (f) => setForm(f);
  const edit = (c) => open({ mode: 'edit', id: c.id, name: c.name, input: { name: c.name, process: c.process, template: c.template, accent: c.accent }, touched: {} });
  const fs = form ? formState(form.input, others, form.touched || { name: true, process: true }) : null;
  const change = (patch) => setForm({ ...form, input: { ...form.input, ...patch }, server: null });
  const touch = (k) => setForm({ ...form, touched: { ...(form.touched || {}), [k]: true } });

  const submit = async () => {
    const touched = { name: true, process: true };
    if (!fs.canAdd) { setForm({ ...form, touched }); return; }
    const r = form.mode === 'add'
      ? await window.atlas.customGames.add(form.input)
      : await window.atlas.customGames.edit(form.id, form.input);
    if (r?.ok) {
      setForm(null);
      if (form.mode === 'add') location.hash = `#/game/${r.id}`;
    } else {
      setForm({ ...form, touched, server: { field: r?.field, error: r?.error } });
    }
  };

  // Feil fra main (bør bare skje når vinduet og main er uenige) vises på samme sted som egne feil.
  const err = (k) => fs.errors[k] || (form.server?.field === k ? errorText(k, form.server.error) : '');

  return (
    <>
    <section className="widget your-games">
      <div className="w-head">Your games
        <span className="cg-side">
          <span className="w-note">{real.length} of {MAX}</span>
          <button className="btn small" disabled={importing} onClick={() => { setForm(null); setImporting(true); }}>Find installed games</button>
          <button className="btn small" disabled={full || !!form || importing} onClick={() => open({ mode: 'add', input: { ...BLANK }, touched: {} })}>Add game</button>
        </span>
      </div>
      {full && <div className="set-text">{errorText('limit', 'full')}</div>}
      {custom.length === 0 && !form && (
        <div className="empty"><div>No games of your own yet.</div><div className="muted">Add any game to track its play time.</div></div>
      )}
      {custom.map((c) => (
        <div key={c.id} className="set-row">
          <div>
            <div className="set-title"><span className="set-game"><img src={byId[c.id]?.icon} alt="" />{c.name}</span></div>
            <div className="set-text muted">{TEMPLATES[c.template]?.name} · {c.process}</div>
          </div>
          <div className="set-buttons">
            {c.demo && <span className="cg-tag"><span className="chip">Demo</span></span>}
            <button className="btn small" disabled={!!c.demo || !!form} onClick={() => edit(c)}>Edit</button>
            <button className="btn small danger" disabled={!!c.demo} onClick={() => window.atlas.customGames.remove(c.id)}>Remove</button>
          </div>
        </div>
      ))}
      {form && (
        <div className="cg-form">
          <div className="set-title">{form.mode === 'add' ? 'Add game' : `Edit ${form.name}`}</div>
          {form.mode === 'add' && (
            <div className="cg-field">
              <div className="label">Start from a template</div>
              <div className="cg-templates">
                {TEMPLATE_LIST.map((t) => (
                  <div key={t.id}>
                    <button className={`chip${form.input.template === t.id ? ' on' : ''}`} aria-pressed={form.input.template === t.id} onClick={() => change({ template: t.id })}>{t.name}</button>
                    <div className="set-text">{t.text}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="cg-field">
            <div className="label">Name{err('name') && <> <span className="chip down">Check</span></>}</div>
            <input className="search" aria-label="Name" value={form.input.name} maxLength={200} onChange={(e) => change({ name: e.target.value })} onBlur={() => touch('name')} />
            {err('name') && <div className="set-text">{err('name')}</div>}
          </div>
          <div className="cg-field">
            <div className="label">Process name{err('process') && <> <span className="chip down">Check</span></>}</div>
            <input className="search" aria-label="Process name" placeholder="Game.exe" value={form.input.process} maxLength={400} onChange={(e) => change({ process: e.target.value })} onBlur={() => touch('process')} />
            <div className="set-text">{err('process') || "The game's own .exe, not the launcher. You can paste a full path. Atlas keeps only the file name."}</div>
          </div>
          <div className="cg-field">
            <div className="label">Colour</div>
            <div className="cg-colours">
              {ACCENTS.map((a) => (
                <button key={a.id} className={`chip${form.input.accent === a.hex ? ' on' : ''}`} aria-pressed={form.input.accent === a.hex} onClick={() => change({ accent: a.hex })}>
                  <i className="dot" style={{ background: a.hex }} />{a.name}
                </button>
              ))}
            </div>
          </div>
          {form.mode === 'add' && (
            <div className="cg-field">
              <div className="label">Pages it will get</div>
              <div className="cg-colours">{fs.pages.map((p) => <span key={p} className="chip">{p}</span>)}</div>
            </div>
          )}
          {fs.errors.limit && <div className="set-text">{fs.errors.limit}</div>}
          <div className="set-buttons">
            <button className="btn primary" disabled={!fs.canAdd} onClick={submit}>{form.mode === 'add' ? 'Add game' : 'Save'}</button>
            <button className="btn" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
    {importing && <ImportInstalled state={state} initial={initialImport} onClose={() => setImporting(false)} onManual={() => { setImporting(false); open({ mode: 'add', input: { ...BLANK }, touched: {} }); }} />}
    </>
  );
}
