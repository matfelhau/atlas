import { useMemo, useState } from 'react';
import { items as checklistItems } from '../checklist.js';
import { clock } from '../time.js';
import {
  MAX_ITEMS, suggest, todayPlan, start, toggle, saveTemplate, itemDone, progress, lastTime, routineSeries, routineStats,
  playedText, totalText, compareText, avgText, weekdayName, dayTitle, parseMinutes, newId,
} from '../sessionPlan.js';

const MIN = 60e3;

// Games > Play > Sessions > Plan. Planlegg økten, kryss av underveis, se forrige gang og rutinetiden til dailies.
export default function SessionPlan({ game, value, sessions, checks, setPlan, setCheck }) {
  return <PlanView game={game} value={value} sessions={sessions} checks={checks} now={Date.now()} setPlan={setPlan} setCheck={setCheck} />;
}

// Selve visningen, skilt ut så render-testen kan gi den fast tid (test/session-plan-render.test.mjs).
export function PlanView({ game, value, sessions, checks, now, setPlan, setCheck, initialEdit = false }) {
  const lt = useMemo(() => lastTime(game, value, sessions, checks, now), [game, value, sessions, checks, now]);
  const hasDailies = checklistItems(game).some((i) => i.kind === 'daily');
  return (
    <div className="session-plan">
      <p className="muted">Pick what to do before you play. Tick it off as you go.</p>
      <div className={lt ? 'sp-cols' : 'sp-cols one'}>
        <PlanBox game={game} value={value} checks={checks} now={now} setPlan={setPlan} setCheck={setCheck} initialEdit={initialEdit} />
        {lt && <LastTime lt={lt} />}
      </div>
      {hasDailies && <Routine game={game} value={value} sessions={sessions} now={now} />}
    </div>
  );
}

function PlanBox({ game, value, checks, now, setPlan, setCheck, initialEdit }) {
  const plan = todayPlan(game, value, now);
  const sug = useMemo(() => suggest(game, value, checks, now), [game, value, checks, now]);
  const [editing, setEditing] = useState(initialEdit);
  const [draft, setDraft] = useState(null);
  const base = plan ? plan.items : sug.items;
  const list = draft || base;
  const open = () => { setDraft(base.map((i) => ({ ...i }))); setEditing(true); };
  const close = () => { setDraft(null); setEditing(false); };
  const save = () => { setPlan(saveTemplate(game, value, list, now)); close(); };

  if (editing) return <Editor game={game} list={list} setList={setDraft} save={save} cancel={close} />;

  if (!plan && sug.source === 'empty') {
    return (
      <section className="widget">
        <div className="w-head">Next session</div>
        <div className="empty">
          <span>No plan yet.</span>
          <span className="muted">Add what you want to do next session.</span>
          <span><button className="btn" onClick={open}>Add items</button></span>
        </div>
      </section>
    );
  }

  if (plan) {
    const p = progress(game, plan, checks, now);
    return (
      <section className="widget">
        <div className="w-head">Today's plan<span className="w-note">Started {clock(plan.startedAt)} · {p.done} of {p.total} done</span></div>
        {plan.items.map((i) => {
          const done = itemDone(game, plan, i, checks, now);
          const link = i.check && checklistItems(game).some((c) => c.id === i.check);
          return (
            <label key={i.id} className={`check-item${done ? ' done' : ''}`}>
              <input type="checkbox" checked={done} onChange={() => (link ? setCheck(game.id, i.check, !done) : setPlan(toggle(game, value, i.id, now)))} />
              <span>{i.label}</span>
              {i.minutes ? <span className="muted">{i.minutes} min</span> : null}
            </label>
          );
        })}
        <div className="sp-actions"><button className="btn" onClick={open}>Edit plan</button></div>
      </section>
    );
  }

  const shown = sug.items.filter((i) => !sug.skipped.includes(i.id));
  const total = totalText(progress(game, { items: shown, done: {} }, checks, now));
  return (
    <section className="widget">
      <div className="w-head">Next session<span className="w-note">{sug.source === 'template' ? 'Same as last time' : 'From your checklist'}</span></div>
      {total && <div className="muted sp-total">{total}</div>}
      {shown.map((i) => (
        <div key={i.id} className="kv-row">
          <span>{i.label}{sug.carried.includes(i.id) && <span className="muted"> · Not done last time</span>}</span>
          {i.minutes ? <span className="muted">{i.minutes} min</span> : <span />}
        </div>
      ))}
      <div className="sp-actions">
        <button className="btn primary" disabled={!shown.length} onClick={() => setPlan(start(game, value, sug.items, checks, now))}>Start plan</button>
        <button className="btn" onClick={open}>Edit plan</button>
      </div>
    </section>
  );
}

function Editor({ game, list, setList, save, cancel }) {
  const [text, setText] = useState('');
  const full = list.length >= MAX_ITEMS;
  const unused = checklistItems(game).filter((c) => !list.some((i) => i.id === c.id));
  const set = (id, patch) => setList(list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const clear = (id, key) => setList(list.map((i) => { if (i.id !== id) return i; const { [key]: _, ...rest } = i; return rest; }));
  const add = () => {
    const label = text.trim().slice(0, 60);
    if (!label || full) return;
    setList([...list, { id: newId(list, label), label }]);
    setText('');
  };
  return (
    <section className="widget">
      <div className="w-head">Next session</div>
      {list.map((i) => (
        <div key={i.id} className="kv-row sp-edit">
          {i.check ? <span>{i.label}</span> : <input className="search" value={i.label} maxLength={60} aria-label="Item" onChange={(e) => set(i.id, { label: e.target.value })} />}
          <input className="search sp-min" type="number" min="1" max="600" placeholder="Minutes" aria-label={`Minutes for ${i.label}`} value={i.minutes ?? ''}
            onChange={(e) => { const m = parseMinutes(e.target.value); if (m) set(i.id, { minutes: m }); else clear(i.id, 'minutes'); }} />
          <button className="btn small" onClick={() => setList(list.filter((x) => x.id !== i.id))}>Remove</button>
        </div>
      ))}
      {unused.length > 0 && !full && (
        <>
          <div className="muted sp-total">Add from checklist</div>
          <div className="sp-chips">
            {unused.map((c) => <button key={c.id} className="chip" onClick={() => setList([...list, { id: c.id, label: c.label, check: c.id }])}>{c.label}</button>)}
          </div>
        </>
      )}
      <div className="sp-actions">
        <input className="search" placeholder="Something else" aria-label="Something else" value={text} maxLength={60} disabled={full}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn" disabled={full || !text.trim()} onClick={add}>Add</button>
      </div>
      {full && <div className="muted sp-total">A plan holds {MAX_ITEMS} items.</div>}
      <div className="sp-actions">
        <button className="btn primary" disabled={!list.length || list.some((i) => !i.label.trim())} onClick={save}>Save</button>
        <button className="btn" onClick={cancel}>Cancel</button>
      </div>
    </section>
  );
}

function LastTime({ lt }) {
  return (
    <section className="widget">
      <div className="w-head">Last time<span className="w-note">{dayTitle(lt.day)}</span></div>
      <div className="big">{lt.done} of {lt.total}</div>
      <div className="label">done</div>
      <p>{playedText(lt)}</p>
      {lt.notDone.length > 0 && <p className="muted">Not done: {lt.notDone.join(', ')}.</p>}
    </section>
  );
}

const axis = (m) => `${m}m`;

function Routine({ game, value, sessions, now }) {
  const [hover, setHover] = useState(null);
  const series = useMemo(() => routineSeries(game, value, sessions, now), [game, value, sessions, now]);
  const st = useMemo(() => routineStats(game, value, sessions, now), [game, value, sessions, now]);
  const known = series.some((d) => d.ms !== null);
  const top = Math.max(10, Math.ceil(Math.max(0, ...series.map((d) => d.ms || 0)) / MIN / 10) * 10);
  const h = hover !== null ? series[hover] : null;
  return (
    <div className="routine">
      <div className="w-head">Routine time<span className="w-note">Session start until the last daily is ticked. An estimate.</span></div>
      <div className="statbar kpis sp-kpis">
        <div className="stat"><div className="big">{avgText(st.avg)}</div><div className="label">Average routine</div></div>
        <div className="stat"><div className="big">{compareText(st.diffMin)}</div><div className="label">Compared with the 30 days before</div></div>
        <div className="stat"><div className="big">{st.slowest === null ? 'Unknown' : weekdayName(st.slowest)}</div><div className="label">Slowest weekday</div></div>
      </div>
      <section className="widget">
        <div className="w-head">Last 14 days<span className="w-note">{h ? `${h.title} · ${h.ms === null ? 'Unknown' : `${Math.round(h.ms / MIN)} min`}` : ''}</span></div>
        {known ? (
          <div className="chart2">
            <div className="y">{[1, 0.5].map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{axis(top * g)}</span>)}</div>
            <div className="plot" onMouseLeave={() => setHover(null)}>
              {[1, 0.5].map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
              {series.map((d, i) => (
                <div key={d.day} className={`col${hover === i ? ' hover' : ''}${d.now ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
                  <div className={d.ms === null ? 'b none' : 'b'} style={d.ms === null ? undefined : { height: `${Math.max(2, (d.ms / MIN / top) * 100)}%` }} />
                  <span className="tick">{d.tick}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="empty"><span>No routine times yet.</span><span className="muted">Start a plan and tick your dailies while you play.</span></div>
        )}
      </section>
    </div>
  );
}
