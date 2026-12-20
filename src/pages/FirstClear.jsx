import { useState } from 'react';
import { MAX_ATTEMPTS, MAX_TARGETS, NAME_MAX, NOTE_MAX, attemptTitle, changedText, slotChoices, summary } from '../firstClear.js';

export default function FirstClear({ mod, targets, setTarget }) {
  if (!mod?.teams) return null;
  return <FirstClearView targets={targets} slots={slotChoices(mod.teams)} onAction={setTarget}
    find={id => {
      const c = mod.find(id);
      return c && { ...c, name: mod.label?.(c.name) || c.name };
    }} />;
}

function Attempt({ attempt, n, find }) {
  const ids = attempt.team.filter(Boolean);
  return <div className="kv-row">
    <div>
      <b>{attemptTitle(n, attempt)}</b>
      {ids.length ? <span className="sf-chars">
        {ids.map(id => {
          const c = find(id);
          const name = c?.name || id;
          return c?.icon || c?.remote ? <img key={id} src={c.icon || c.remote} alt={name} title={name} />
            : <span className="ph" key={id} title={name} />;
        })}
      </span> : <span className="muted"> Unknown</span>}
      {attempt.note && <div className="muted">“{attempt.note}”</div>}
    </div>
    {attempt.won ? <span className="chip up">First clear</span> : <span className="chip">Failed</span>}
  </div>;
}

export async function submitAttempt(onAction, attempt, draft, setDraft) {
  try {
    const saved = await onAction({ attempt: { ...attempt, note: draft.note } });
    if (!saved) return false;
  } catch {
    return false;
  }
  // Each edit creates a new draft, even if the player types the same note again.
  setDraft(current => current === draft ? { note: '' } : current);
  return true;
}

function LogForm({ target, slots, slot, setSlot, draft, setDraft, onAction }) {
  function log(won) {
    return submitAttempt(onAction, { id: target.id, won, slot }, draft, setDraft);
  }
  return <>
    <div className="kv-row">
      <span>Team used</span>
      <span>{slots.map(s => <button key={s.key} className={slot === s.key ? 'chip on' : 'chip'}
        aria-pressed={slot === s.key} onClick={() => setSlot(s.key)}>{s.label}</button>)}</span>
    </div>
    <div className="kv-row">
      <input className="search" placeholder="One short note (optional)" aria-label="Attempt note"
        maxLength={NOTE_MAX} value={draft.note} onChange={e => setDraft({ note: e.target.value })} />
      <span>
        <button className="btn small" disabled={!slot} onClick={() => log(false)}>Log failed attempt</button>{' '}
        <button className="btn small" disabled={!slot} onClick={() => log(true)}>Log win</button>
      </span>
    </div>
  </>;
}

function comparisonLabel(changed) {
  if (!changed) return 'Unknown';
  const n = Math.max(changed.in.length, changed.out.length);
  return n ? `${n} ${n === 1 ? 'character' : 'characters'}` : 'Same team';
}

function Target({ target, slots, find, form, onAction, active }) {
  const [slot, setSlot] = useState(form.slot || slots[0]?.key);
  const [draft, setDraft] = useState({ note: form.note || '' });
  if (!active) return null;
  if (target.pendingId) return <p className="muted">Saving target…</p>;
  const { attempts, days, fail, win, changed } = summary(target);
  const stats = [['Attempts logged', attempts], ['Days with attempts', days]];
  if (fail && win) stats.push(['Changed', comparisonLabel(changed)]);
  return <>
    {attempts ? <div className="statbar kpis">
      {stats.map(([label, value]) => <div key={label} className="stat">
        <div className="big">{value}</div><div className="label">{label}</div>
      </div>)}
    </div> : <p className="muted">No attempts logged yet.</p>}
    {fail && <Attempt attempt={fail} n={win ? attempts - 1 : attempts} find={find} />}
    {win && <Attempt attempt={win} n={attempts} find={find} />}
    {win && <p className="muted">{fail ? changedText(changed, id => find(id)?.name || id) : 'Cleared on the first logged attempt.'}</p>}
    {!win && attempts < MAX_ATTEMPTS && <LogForm target={target} slots={slots} slot={slot} setSlot={setSlot}
      draft={draft} setDraft={setDraft} onAction={onAction} />}
    <div className="kv-row">
      {attempts > 0 && <button className="btn ghost small" onClick={() => onAction({ undo: target.id })}>Undo last attempt</button>}
      <button className="btn ghost small" onClick={() => onAction({ remove: target.id })}>Remove target</button>
    </div>
  </>;
}

export function FirstClearView({ targets = [], picked, slots = [], find = () => null, onAction, form = {} }) {
  const [selected, setSelected] = useState(picked);
  const [adding, setAdding] = useState(!!form.adding);
  const [name, setName] = useState(form.name || '');
  // A target can disappear temporarily while a removal or the first personal
  // add is in flight. Retain its keyed form until main accepts the new list.
  const [pending, setPending] = useState([]);
  const retained = pending.filter(old => !targets.some(t => t.id === old.id));
  async function changeList(value) {
    if (pending.length) return false;
    setPending(targets);
    try {
      return await onAction(value);
    } finally {
      setPending([]);
    }
  }
  const target = targets.find(t => t.id === selected) || targets.at(-1);
  const canAdd = targets.length < MAX_TARGETS;
  const add = canAdd && !adding && <button className="btn small" onClick={() => setAdding(true)}>Add target</button>;
  function cancel() {
    setName('');
    setAdding(false);
  }
  async function save(e) {
    e.preventDefault();
    if (!name.trim() || !await changeList({ add: name.trim() })) return;
    setSelected(null);
    cancel();
  }
  return <section className="widget">
    <div className="w-head">First clear<span className="w-note">Counts only attempts you logged here.</span>{target && add}</div>
    {!target && !adding && <div className="empty">
      <span>No boss or challenge yet</span>
      <span className="muted">Name the one you are stuck on, then log each attempt.</span>
      {add}
    </div>}
    {adding && canAdd && <form className="kv-row" onSubmit={save}>
      <input className="search" placeholder="Boss or challenge name" aria-label="Boss or challenge name"
        maxLength={NAME_MAX} value={name} onChange={e => setName(e.target.value)} />
      <span>
        <button className="btn small" disabled={!name.trim()}>Save</button>{' '}
        <button type="button" className="btn ghost small" onClick={cancel}>Cancel</button>
      </span>
    </form>}
    {target && (targets.length > 1 ? <select className="btn" aria-label="Target" value={target.id} onChange={e => setSelected(e.target.value)}>
      {targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select> : <b>{target.name}</b>)}
    {[...targets, ...retained].map(t => <Target key={t.id} target={t} active={t === target}
      slots={slots} find={find} form={form}
      onAction={value => value.remove ? changeList(value) : onAction(value)} />)}
  </section>;
}
