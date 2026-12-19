import { useState } from 'react';
import { MONTHS, uiDate } from '../labels.js';
import { MAX_RESOLUTIONS, RULES, alreadyAdded, carryOver, resolutionModel } from '../resolutions.js';

const names = ['Monthly hour limit', 'Hours per week', 'Days per week', 'No late sessions'];
const longMonths = MONTHS.map((_, i) => uiDate(new Date(2000, i, 1), { month: 'long' }));
const cellClass = { kept: 'run', open: 'on', none: 'none' };
const cellLabel = { kept: 'kept', missed: 'missed', open: 'in progress', none: 'not counted' };

export default function Resolutions({ state, year, setResolutions }) {
  const selected = /^[1-9]\d{3}$/.test(year) ? Number(year) : new Date().getFullYear();
  return <ResolutionsView key={selected} model={resolutionModel(state, selected, setResolutions)} />;
}

function AddResolution({ model }) {
  const [rule, setRule] = useState(RULES[0]);
  const [duplicate, setDuplicate] = useState(false);
  const { games, links = [] } = model;
  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setDuplicate(!model.add({ rule, game: data.get('game') || null, n: Number(data.get('amount')) }));
  }
  return <div className="widget">
    <div className="w-head">Add a resolution</div>
    <form className="toolbar" onSubmit={submit} onChange={() => setDuplicate(false)}>
      <label>Rule <select className="btn" value={rule} onChange={e => setRule(e.target.value)}>
        {RULES.map((key, i) => <option key={key} value={key}>{names[i]}</option>)}
      </select></label>
      <label>Game <select className="btn" name="game">
        <option value="">All games</option>
        {games.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select></label>
      <label>Amount {rule === 'no-late'
        ? <select className="btn" name="amount" defaultValue="1">
          {[22, 23, 0, 1, 2, 3, 4].map(h => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
        </select>
        : <input key={rule} className="search" type="number" name="amount" required min="1"
          max={rule === 'max-hours-month' ? 744 : rule === 'min-hours-week' ? 168 : 7} defaultValue={rule === 'max-hours-month' ? 20 : 1} />}</label>
      <button className="btn primary">Add resolution</button>
      {duplicate && <span role="status" className="muted">Already added</span>}
    </form>
    {!!links.length && <form className="toolbar" onSubmit={e => {
      e.preventDefault();
      model.link(links[Number(new FormData(e.currentTarget).get('goal'))]);
    }}>
      <label>Link a goal <select className="btn" name="goal">
        {links.map((g, i) => <option key={g.game + ':' + g.goal} value={i}>{g.title}</option>)}
      </select></label>
      <button className="btn small">Link goal</button>
    </form>}
  </div>;
}

function Stats({ review: r }) {
  const t = r.toughest;
  return <div className="statbar kpis">
    <div className="stat"><div className="big">{r.kept} of {r.total}</div><div className="label">Resolutions kept</div></div>
    <div className="stat"><div className="big">{r.hours}h</div><div className="label">Played this year</div>
      <span className="chip">{r.daysPlayed} days played</span></div>
    {t && <div className="stat"><div className="big">{MONTHS[t.from]} to {MONTHS[t.to]}</div>
      <div className="label">Toughest stretch</div><span className="chip down">{t.missed} months missed</span></div>}
  </div>;
}

function CarryOver({ model, rules }) {
  const { nextList = [], year } = model;
  const available = model.pastDestination ? [] : carryOver(rules.map(row => row.res), nextList);
  return <div className="widget">
    <div className="w-head">Carry over to {year + 1}</div>
    {rules.map(({ res, title }) => {
      const added = alreadyAdded(nextList, res);
      return <div className="kv-row" key={res.id}>{title}
        <button className="btn small" disabled={!available.includes(res)} onClick={() => model.carry(res)}>{added ? 'Added' : 'Add'}</button>
      </div>;
    })}
  </div>;
}

export function ResolutionsView({ model }) {
  const { year, years = [year], rows, review, past } = model;
  const rules = rows.filter(row => row.res.kind === 'rule');
  return <div className="resolutions">
    <div className="toolbar">
      {years.length > 6 ? <select className="btn" aria-label="Year" value={year}
        onChange={e => { location.hash = '#/insights/resolutions/' + e.target.value; }}>
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </select> : years.length > 1 ? <div className="seg">{years.map(y =>
        <button key={y} className={y === year ? 'on' : ''} aria-pressed={y === year}
          onClick={() => { location.hash = '#/insights/resolutions/' + y; }}>{y}</button>)}</div>
        : <span className="muted">{year}</span>}
    </div>
    {review.show && !!rows.length && <Stats review={review} />}
    <div className="widget">
      <div className="w-head">Month by month<span className="w-note">Jan to Dec</span></div>
      {!rows.length && <div className="empty">No resolutions for {year}.
        {!past && <span className="muted">Add a rule below. Atlas checks it against your sessions each month.</span>}
      </div>}
      {rows.map(({ res, title, months, counted, kept, verdict, goal, pct, label }) =>
        <div className="kv-row resolution-row" key={res.id}>
          <div>{title || goal?.title || 'Unknown goal'}
            {months && <div className="muted">{counted ? `${kept} of ${counted} months kept` : 'No full month yet'}</div>}
            {goal && <div className="muted">{label}</div>}
          </div>
          {months && <div className="strip months">{months.map((s, i) =>
            <i key={i} className={cellClass[s]} title={longMonths[i] + ': ' + cellLabel[s]} />)}</div>}
          {goal && <div className="meter"><i style={{ width: pct * 100 + '%' }} /></div>}
          {review.show && verdict && (verdict === 'kept'
            ? <span className="chip up">Kept</span> : <span className="chip down">Missed</span>)}
          <button className="btn small ghost" onClick={() => model.remove(res.id)}>Remove</button>
        </div>)}
      {!!rules.length && <div className="strip-axis months">{MONTHS.map(m => <span key={m}>{m}</span>)}</div>}
    </div>
    {!past && (rows.length >= MAX_RESOLUTIONS
      ? <div className="muted">8 of 8 resolutions. Remove one to add another.</div>
      : <AddResolution model={model} />)}
    {review.show && !!rules.length && <CarryOver model={model} rules={rules} />}
  </div>;
}
