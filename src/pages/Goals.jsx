import { useEffect, useMemo, useState } from 'react';
import { measure, series, pace, paceLabel, progress, milestoneList, chartModel, settle, summary, templatesFor, categoriesOf, deadlineFor, defaultTarget, fromTemplate, newId, unitOf, STATE_TONE, DEADLINES, MAX_GOALS } from '../goals.js';
import { parseDay } from '../time.js';

const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const fmtDay = (key) => fmtDate(parseDay(key));
const num = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 1 });
// "139h", "6 days", "6 characters"
const amount = (g, v) => (g.metric.kind === 'hours' ? `${num(v)}h` : `${num(v)} ${unitOf(g)}`);
const perWeek = (g, v) => (g.metric.kind === 'hours' ? `${num(v)}h/wk` : `${num(v)} ${unitOf(g)}/wk`);
const SOURCE = { hours: 'Play time', days: 'Play time', streak: 'Play time', owned: 'Characters', set: 'Characters' };
const href = (game, rest = '') => `#/game/${game.id}/plan/goals${rest ? `/${rest}` : ''}`;

export default function Goals({ game, mod, feats, sessions, owned, goals, setGoals, goalId }) {
  const ctx = useMemo(() => ({ sessions, owned }), [sessions, owned]);
  const now = Date.now();
  // Mål som har nådd målverdien flyttes til Done (lagres bare når noe endres).
  useEffect(() => {
    const next = settle(goals, () => ctx, Date.now());
    if (next !== goals) setGoals(next);
  }, [goals, ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  if (goalId === 'new') return <NewGoal game={game} mod={mod} feats={feats} ctx={ctx} goals={goals} setGoals={setGoals} now={now} />;
  if (goalId) {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return <div className="goals"><p className="muted">This goal no longer exists. <a className="gold" href={href(game)}>Back to goals</a></p></div>;
    return <Detail game={game} goal={goal} ctx={ctx} goals={goals} setGoals={setGoals} now={now} />;
  }
  return <List game={game} ctx={ctx} goals={goals} setGoals={setGoals} now={now} />;
}

function Bar({ goal, value }) {
  const p = progress(goal, value);
  return (
    <div className="goal-bar" role="progressbar" aria-valuenow={Math.round(p.pct * 100)} aria-valuemin="0" aria-valuemax="100">
      <i style={{ width: `${p.pct * 100}%` }} />
      {goal.milestones.map((m) => <b key={m} className={value >= m ? 'on' : ''} style={{ left: `${(m / goal.target) * 100}%` }} />)}
    </div>
  );
}

function List({ game, ctx, goals, setGoals, now }) {
  const [tab, setTab] = useState('active');
  const sum = summary(goals, () => ctx, now);
  const shown = goals.filter((g) => g.status === tab);
  const rows = shown.map((g) => { const v = measure(g, ctx, now); return { g, v, p: pace(g, v, series(g, ctx, now), now) }; });
  const counts = { active: sum.active, done: sum.done, dropped: goals.filter((x) => x.status === 'dropped').length };
  const newHref = href(game, 'new');
  return (
    <div className="goals">
      <div className="goals-top">
        <div className="muted">{sum.active} active · {sum.done} done</div>
        <a className="btn primary" href={newHref}>New goal</a>
      </div>
      {sum.active > 0 && (
        <div className="statbar">
          <div className="stat"><div className="stat-value">{sum.active}</div><div className="label">Active goals</div></div>
          <div className="stat"><div className="stat-value">{sum.onTrack}</div><div className="label">On track</div></div>
          <div className="stat"><div className="stat-value">{sum.behind.length}</div><div className="label">Behind pace</div>{sum.behind[0] && <span className="chip down">{sum.behind[0].title}</span>}</div>
          <div className="stat"><div className="stat-value">{sum.next ? fmtShort(parseDay(sum.next.deadline)) : '–'}</div><div className="label">Next deadline</div>{sum.next && <span className="chip">{sum.next.title}</span>}</div>
        </div>
      )}
      <div className="tabs">
        {[['active', 'Active'], ['done', 'Done'], ['dropped', 'Dropped']].map(([k, label]) => (
          <a key={k} href={href(game)} className={k === tab ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab(k); }}>{label}{counts[k] ? ` ${counts[k]}` : ''}</a>
        ))}
      </div>
      {!rows.length && (
        <div className="widget goals-empty">
          <p className="muted">{tab === 'active' ? 'No goals yet. Pick a template and Atlas tracks the progress from your play time and collection.' : `No ${tab} goals.`}</p>
          {tab === 'active' && <a className="btn" href={newHref}>Start from a template</a>}
        </div>
      )}
      <div className="goal-grid">
        {rows.map(({ g, v, p }) => {
          const pr = progress(g, v);
          return (
            <a key={g.id} className="widget goal-card" href={href(game, g.id)}>
              <div className="goal-head">
                <div><div className="goal-title">{g.title}</div><div className="muted goal-sub">{g.deadline ? `by ${fmtDay(g.deadline)}` : 'no deadline'}</div></div>
                <div className="goal-pct">{Math.round(pr.pct * 100)}%</div>
              </div>
              <Bar goal={g} value={v} />
              <div className="goal-chips">
                {g.status === 'active' && <span className={`chip ${STATE_TONE[p.state] || ''}`}>{paceLabel(p)}</span>}
                {g.status === 'done' && g.doneAt && <span className="chip up">Done {fmtShort(g.doneAt)}</span>}
                <span className="chip">{amount(g, v)} of {amount(g, g.target)}</span>
                <span className="chip">Source: {SOURCE[g.metric.kind].toLowerCase()}</span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}

function Detail({ game, goal, ctx, goals, setGoals, now }) {
  const v = measure(goal, ctx, now);
  const pts = series(goal, ctx, now);
  const p = pace(goal, v, pts, now);
  const pr = progress(goal, v);
  const model = chartModel(goal, v, pts, p, now);
  const ms = milestoneList(goal, v, p.rate || 0, now);
  const update = (patch) => setGoals(goals.map((g) => (g.id === goal.id ? { ...g, ...patch } : g)));
  const reopen = () => { const { doneAt, ...rest } = goal; setGoals(goals.map((g) => (g.id === goal.id ? { ...rest, status: 'active' } : g))); };
  const remove = () => { setGoals(goals.filter((g) => g.id !== goal.id)); location.hash = href(game); };
  const hours = goal.metric.kind === 'hours';
  return (
    <div className="goals">
      <div className="goals-top">
        <a className="muted goals-back" href={href(game)}>All goals</a>
        <div className="goal-actions">
          {goal.status === 'active' && <button className="btn" onClick={() => update({ status: 'dropped' })}>Drop goal</button>}
          {goal.status !== 'active' && <button className="btn" onClick={reopen}>Reopen</button>}
          <button className="btn danger" onClick={remove}>Delete</button>
        </div>
      </div>
      <h3 className="goal-detail-title">{goal.title}</h3>
      <div className="statbar">
        <div className="stat"><div className="stat-value">{Math.round(pr.pct * 100)}%</div><div className="label">{amount(goal, v)} of {amount(goal, goal.target)}</div></div>
        <div className="stat">
          <div className="stat-value">{goal.status === 'dropped' ? 'Dropped' : paceLabel(p)}</div><div className="label">Pace</div>
          {p.projected && goal.status === 'active' && <span className={`chip ${STATE_TONE[p.state] || ''}`}>Projected {fmtDate(p.projected)}</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{p.needPerWeek !== null && goal.status === 'active' ? perWeek(goal, p.needPerWeek) : '–'}</div><div className="label">Needed</div>
          {p.ratePerWeek !== null && <span className="chip">You do {perWeek(goal, p.ratePerWeek)}</span>}
        </div>
        <div className="stat">
          <div className="stat-value">{p.daysLeft !== null && p.daysLeft >= 0 ? `${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'}` : '–'}</div><div className="label">Until deadline</div>
          {goal.deadline && <span className="chip">{fmtDay(goal.deadline)}</span>}
        </div>
      </div>
      <div className="goal-cols">
        <section className="widget">
          <div className="label">Progress and projection</div>
          {model ? <Chart goal={goal} model={model} /> : <p className="muted goals-note">Not enough history yet. The chart fills in as you play.</p>}
          <div className="goal-legend muted"><span><i className="actual" />Actual</span><span><i className="proj" />At your pace</span>{goal.deadline && <span><i className="dl" />Deadline</span>}</div>
          {p.state === 'no-data' && <p className="muted goals-note">No pace yet. A forecast needs at least a day of progress to go on.</p>}
        </section>
        <div className="goal-side">
          <section className="widget">
            <div className="label">Milestones</div>
            <div className="goal-ms">
              {ms.map((m) => (
                <div key={m.value} className={`goal-m${m.done ? ' done' : ''}`}>
                  <i>{m.done ? '✓' : ''}</i>
                  <div><b>{amount(goal, m.value)}{m.last ? ' · goal' : ''}</b><span className="muted">{m.done ? 'Reached' : m.eta ? `About ${fmtShort(m.eta)}` : 'No date yet'}</span></div>
                </div>
              ))}
            </div>
          </section>
          {goal.status === 'active' && p.catchUp !== null && p.state !== 'ahead' && p.state !== 'on-track' && p.state !== 'overdue' && (
            <section className="widget">
              <div className="label">To catch up</div>
              <div className="goal-catch"><b>+{perWeek(goal, p.catchUp)}</b><span className="muted">{hours ? 'more play time' : 'on top of your pace'}</span></div>
              {p.projected && <div className="goal-catch"><b>Or move the deadline to {fmtShort(p.projected)}</b></div>}
            </section>
          )}
        </div>
      </div>
      <p className="muted goals-note">Source: {SOURCE[goal.metric.kind].toLowerCase()}. Started {fmtDate(goal.created)}.</p>
    </div>
  );
}

const W = 600, H = 260, PL = 44, PR = 12, PT = 14, PB = 26;
function Chart({ goal, model }) {
  const { points, projection, deadline, tMin, tMax, target } = model;
  const x = (t) => PL + ((t - tMin) / (tMax - tMin)) * (W - PL - PR);
  const y = (v) => H - PB - (Math.min(v, target) / target) * (H - PT - PB);
  const line = (ps) => ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const mid = tMin + (tMax - tMin) / 2;
  return (
    <svg className="goal-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Progress for ${goal.title}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}><line x1={PL} x2={W - PR} y1={y(target * f)} y2={y(target * f)} className="grid" /><text x={PL - 6} y={y(target * f) + 4} textAnchor="end">{num(target * f)}</text></g>
      ))}
      {[tMin, mid, tMax].map((t, i) => <text key={i} x={x(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{fmtShort(t)}</text>)}
      {deadline !== null && <g><line x1={x(deadline)} x2={x(deadline)} y1={PT} y2={H - PB} className="dl" /><text x={x(deadline) - 4} y={PT + 10} textAnchor="end" className="dl">Deadline {fmtShort(deadline)}</text></g>}
      {projection.length > 0 && <path d={line(projection)} className="proj" />}
      <path d={line(points)} className="actual" />
      <circle cx={x(points[points.length - 1].t)} cy={y(points[points.length - 1].v)} r="3.5" className="dot" />
    </svg>
  );
}

function NewGoal({ game, mod, feats, ctx, goals, setGoals, now }) {
  const templates = useMemo(() => templatesFor(game, mod, feats), [game, mod, feats]);
  const cats = categoriesOf(templates);
  const [cat, setCat] = useState('All');
  const [tplId, setTplId] = useState(templates[0].id);
  const tpl = templates.find((t) => t.id === tplId) || templates[0];
  const base = useMemo(() => measure({ metric: tpl.metric, created: now, baseline: 0 }, ctx, now), [tpl, ctx, now]);
  const [target, setTarget] = useState(() => defaultTarget(templates[0], measure({ metric: templates[0].metric, created: now }, ctx, now)));
  const [deadline, setDeadline] = useState('3m');
  const [title, setTitle] = useState('');
  const pick = (t) => {
    setTplId(t.id); setTitle('');
    setTarget(defaultTarget(t, measure({ metric: t.metric, created: now }, ctx, now)));
  };
  const draft = fromTemplate(tpl, { id: newId(goals, now), game, target, deadline: deadlineFor(deadline, now), title, ctx, now });
  const full = goals.length >= MAX_GOALS;
  const create = () => {
    if (!draft || full) return;
    setGoals([...goals, draft]);
    location.hash = href(game, draft.id);
  };
  const list = cat === 'All' ? templates : templates.filter((t) => t.category === cat);
  return (
    <div className="goals">
      <div className="goals-top"><a className="muted goals-back" href={href(game)}>All goals</a></div>
      <div className="goal-new">
        <div>
          <div className="tabs goal-cats">
            {['All', ...cats].map((c) => <a key={c} href={href(game, 'new')} className={c === cat ? 'on' : ''} onClick={(e) => { e.preventDefault(); setCat(c); }}>{c}</a>)}
          </div>
          <div className="goal-tpls">
            {list.map((t) => (
              <button key={t.id} className={`widget goal-tpl${t.id === tpl.id ? ' on' : ''}`} onClick={() => pick(t)}>
                <b>{t.label}</b><span className="muted">{t.blurb}</span><span className="chip">{t.source}</span>
              </button>
            ))}
          </div>
        </div>
        <section className="widget goal-form">
          <div className="label">{tpl.label}</div>
          {tpl.targets.length > 1 && (
            <>
              <div className="label goal-field">Target</div>
              <div className="goal-opts">{tpl.targets.map((t) => <button key={t} className={`chip${t === target ? ' on' : ''}`} onClick={() => setTarget(t)}>{tpl.metric.kind === 'hours' ? `${t}h` : t}</button>)}</div>
            </>
          )}
          <div className="label goal-field">Deadline</div>
          <div className="goal-opts">{DEADLINES.map(([k, label]) => <button key={k} className={`chip${k === deadline ? ' on' : ''}`} onClick={() => setDeadline(k)}>{label}</button>)}</div>
          <div className="label goal-field">Name</div>
          <input className="search" value={title} placeholder={draft?.title || ''} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          {draft && (
            <>
              <div className="label goal-field">Milestones added for you</div>
              <div className="goal-ms">
                {[...draft.milestones, draft.target].map((m, i) => <div key={m} className="goal-m"><i>{i + 1}</i><div><b>{amount(draft, m)}{m === draft.target ? ' · goal' : ''}</b></div></div>)}
              </div>
              <p className="muted goals-note">You are at {amount(draft, base)} now. Progress updates from {SOURCE[tpl.metric.kind].toLowerCase()}.</p>
            </>
          )}
          <button className="btn primary goal-create" disabled={!draft || full} onClick={create}>Create goal</button>
          {full && <p className="muted goals-note">You have {MAX_GOALS} goals in this game. Delete one to add another.</p>}
        </section>
      </div>
    </div>
  );
}
