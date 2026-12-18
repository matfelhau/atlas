import { useEffect, useMemo, useState } from 'react';
import { duration } from '../time.js';
import {
  MAX_PROJECTS, MAX_STEPS, MAX_NEED, MAX_SHOTS, MAX_NAME, MAX_STEP, MAX_ITEM, TAG, dayKey, dayText, projectState, stateText, toggleStep, addStep, removeStep,
  addNeed, removeNeed, addShot, removeShot, beforeNow, sortProjects, defaultProject, newProject, stepId, homeTime, projectSessions,
} from '../homeJournal.js';

// Games > Season > Home journal. Prosjekter for hus og hage: før og nå-bilder, steg, ting du mangler og tid brukt på innredning.
export default function HomeJournal({ game, projects, sessions, journal, setProjects }) {
  const pick = () => window.atlas.pickHomeShot();
  const read = (p) => window.atlas.readHomeShot(game.id, p);
  return <HomeJournalView gameId={game.id} projects={projects} sessions={sessions} journal={journal} now={Date.now()} setProjects={setProjects} pick={pick} read={read} />;
}

// Selve visningen, skilt ut så render-testen kan gi den fast tid og ferdige bilder (test/home-journal-render.test.mjs).
export function HomeJournalView({ gameId, projects, sessions, journal, now, setProjects, pick, read, initialCreating = false, initialSelected = null }) {
  const today = dayKey(now);
  const list = useMemo(() => sortProjects(projects), [projects]);
  const [selectedId, setSelectedId] = useState(initialSelected);
  const [creating, setCreating] = useState(initialCreating);
  const selected = list.find((p) => p.id === selectedId) || defaultProject(list);
  const update = (next) => setProjects(projects.map((p) => (p.id === next.id ? next : p)));
  const create = (name) => {
    const p = newProject(projects, name, today, Date.now());
    if (!p) return false;
    setProjects([...projects, p]);
    setSelectedId(p.id);
    setCreating(false);
    return true;
  };
  const remove = (p) => { setProjects(projects.filter((x) => x.id !== p.id)); setSelectedId(null); };

  if (!list.length && !creating) {
    return (
      <div className="hj">
        <div className="empty">
          <span>No projects yet</span>
          <span className="muted">Start one for a room or a garden you are working on.</span>
          <button className="btn primary" onClick={() => setCreating(true)}>New project</button>
        </div>
      </div>
    );
  }
  return (
    <div className="hj">
      <div className="hj-main">
        {selected && <ProjectWidget key={selected.id} p={selected} gameId={gameId} sessions={sessions} journal={journal} now={now} today={today} update={update} remove={remove} pick={pick} read={read} />}
      </div>
      <div className="hj-side">
        <ProjectsWidget list={list} projects={projects} selected={selected} creating={creating} setCreating={setCreating} select={setSelectedId} create={create} />
        <HomeTimeWidget time={homeTime(sessions, journal)} />
      </div>
    </div>
  );
}

function ProjectsWidget({ list, projects, selected, creating, setCreating, select, create }) {
  const [name, setName] = useState('');
  const full = projects.length >= MAX_PROJECTS;
  const submit = (e) => { e.preventDefault(); if (create(name)) setName(''); };
  const cancel = () => { setCreating(false); setName(''); };
  return (
    <section className="widget">
      <div className="w-head">Projects<span className="w-note">{projects.length} of {MAX_PROJECTS}</span></div>
      {list.map((p) => (
        <button key={p.id} className="row-btn" aria-pressed={selected?.id === p.id ? 'true' : 'false'} onClick={() => select(p.id)}>
          <b className={p.finished ? 'faded' : undefined}>{p.name}</b>
          <span className={p.finished ? 'muted faded' : 'muted'}>{stateText(p)}</span>
        </button>
      ))}
      {creating ? (
        <form className="plan-add" onSubmit={submit}>
          <input className="search" value={name} maxLength={MAX_NAME} placeholder="Project name" aria-label="Project name" autoFocus onChange={(e) => setName(e.target.value)} />
          <button className="btn primary small" type="submit" disabled={!name.trim()}>Create</button>
          <button className="btn small" type="button" onClick={cancel}>Cancel</button>
        </form>
      ) : (
        <div className="plan-add">
          <button className="btn primary small" disabled={full} onClick={() => setCreating(true)}>New project</button>
        </div>
      )}
    </section>
  );
}

function HomeTimeWidget({ time }) {
  return (
    <section className="widget">
      <div className="w-head">Home time<span className="w-note">Tagged {TAG}</span></div>
      <div className="big">{time.ms ? duration(time.ms) : 'Unknown'}</div>
      <div className="label">Time spent decorating</div>
      <p className="muted">{time.total ? `of ${duration(time.total)} in the game. ` : ''}Tag sessions as {TAG} in Sessions › Journal.</p>
    </section>
  );
}

function ProjectWidget({ p, gameId, sessions, journal, now, today, update, remove, pick, read }) {
  const st = projectState(p);
  const n = projectSessions(sessions, journal, p, now);
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="widget">
      <div className="w-head">
        <b>{p.name}</b>
        <span className="hj-actions">
          <span className="w-note">Started {dayText(p.started)} · {n} {n === 1 ? 'session' : 'sessions'}</span>
          {confirming ? (
            <>
              <span className="muted">Delete this project?</span>
              <button className="btn danger small" onClick={() => remove(p)}>Delete</button>
              <button className="btn small" onClick={() => setConfirming(false)}>Cancel</button>
            </>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirming(true)}>Delete project</button>
          )}
        </span>
      </div>
      <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={st.pct} aria-label="Steps done"><i style={{ width: `${st.pct}%` }} /></div>
      <p className="muted">{stateText(p)}</p>
      <Shots p={p} gameId={gameId} update={update} pick={pick} read={read} />
      <Steps p={p} today={today} update={update} />
      <Needs p={p} update={update} />
    </section>
  );
}

// Før-, nå- og mellombilder. Filen leses først når fliken vises, og slettes aldri.
function Shots({ p, update, pick, read }) {
  const { before, now, rest } = beforeNow(p.shots);
  const add = async () => {
    const shot = await pick();
    if (shot) update(addShot(p, shot));
  };
  const drop = (s) => update(removeShot(p, s.index));
  return (
    <div className="hj-section">
      <div className="w-head">Screenshots<button className="btn small" disabled={p.shots.length >= MAX_SHOTS} onClick={add}>Add screenshot</button></div>
      {before ? (
        <div className="hj-shots">
          <Shot shot={before} label="Before" read={read} drop={() => drop(before)} />
          {now && <Shot shot={now} label="Now" read={read} drop={() => drop(now)} />}
        </div>
      ) : <p className="muted">No screenshots yet</p>}
      {rest.length > 0 && (
        <div className="hj-thumbs">
          {rest.map((s) => <Shot key={s.path} shot={s} label={null} read={read} drop={() => drop(s)} small />)}
        </div>
      )}
      <p className="muted">Screenshots stay on this PC. Pick them from your game&apos;s screenshot folder.</p>
    </div>
  );
}

function Shot({ shot, label, read, drop, small }) {
  const [src, setSrc] = useState(undefined); // undefined: leser, null: finnes ikke
  useEffect(() => {
    let live = true;
    Promise.resolve(read(shot.path)).then((v) => live && setSrc(v || null), () => live && setSrc(null));
    return () => { live = false; };
  }, [shot.path, read]);
  return <ShotTile shot={shot} label={label} src={src} drop={drop} small={small} />;
}

// Én flis: bildet, eller "Screenshot not found". src er en data:-URL, null (mangler) eller undefined (leses).
export function ShotTile({ shot, label, src, drop, small = false }) {
  return (
    <figure className={small ? 'hj-tile small' : 'hj-tile'}>
      {src ? <img src={src} alt={label ? `${label} screenshot` : 'Screenshot'} /> : <div className="ph">{src === null ? 'Screenshot not found' : ''}</div>}
      <figcaption className="muted">{label ? `${label} · ${dayText(shot.day)}` : dayText(shot.day)}</figcaption>
      <button className="icon-btn badge" aria-label="Remove screenshot" onClick={drop}>×</button>
    </figure>
  );
}

function Steps({ p, today, update }) {
  const [text, setText] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const next = addStep(p, text, stepId(p, Date.now()));
    if (next !== p) { update(next); setText(''); }
  };
  return (
    <div className="hj-section">
      <div className="w-head">Steps<span className="w-note">{p.steps.length} of {MAX_STEPS}</span></div>
      {!p.steps.length && <p className="muted">No steps yet</p>}
      {p.steps.map((s) => (
        <div className={`plan-row${s.done ? ' done' : ''}`} key={s.id}>
          <input type="checkbox" checked={!!s.done} onChange={() => update(toggleStep(p, s.id, today))} aria-label={`${s.label} done`} />
          <div className="plan-what"><b>{s.label}</b></div>
          <span className="muted">{s.done ? dayText(s.done) : ''}</span>
          <button className="icon-btn" aria-label={`Remove ${s.label}`} onClick={() => update(removeStep(p, s.id))}>×</button>
        </div>
      ))}
      <form className="plan-add" onSubmit={submit}>
        <input className="search" value={text} maxLength={MAX_STEP} placeholder="New step" aria-label="New step" disabled={p.steps.length >= MAX_STEPS} onChange={(e) => setText(e.target.value)} />
        <button className="btn small" type="submit" disabled={!text.trim() || p.steps.length >= MAX_STEPS}>Add step</button>
      </form>
    </div>
  );
}

function Needs({ p, update }) {
  const [name, setName] = useState('');
  const [count, setCount] = useState('1');
  const full = p.need.length >= MAX_NEED;
  const next = addNeed(p, name, count);
  const submit = (e) => {
    e.preventDefault();
    if (next !== p) { update(next); setName(''); setCount('1'); }
  };
  return (
    <div className="hj-section">
      <div className="w-head">Still need<span className="w-note">{p.need.length} of {MAX_NEED}</span></div>
      {!p.need.length && <p className="muted">Nothing needed</p>}
      <div className="hj-needs">
        {p.need.map((n, i) => (
          <span className="hj-need" key={`${n.name}-${i}`}>
            <span className="chip">{n.name} × {n.count}</span>
            <button className="icon-btn" aria-label={`Remove ${n.name}`} onClick={() => update(removeNeed(p, i))}>×</button>
          </span>
        ))}
      </div>
      <form className="plan-add" onSubmit={submit}>
        <input className="search" value={name} maxLength={MAX_ITEM} placeholder="Item name" aria-label="Item name" disabled={full} onChange={(e) => setName(e.target.value)} />
        <input className="search num" type="number" min="1" max="999" step="1" value={count} aria-label="Count" disabled={full} onChange={(e) => setCount(e.target.value)} />
        <button className="btn small" type="submit" disabled={full || next === p}>Add item</button>
      </form>
    </div>
  );
}
