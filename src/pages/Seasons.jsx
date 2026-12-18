import { useMemo, useState } from 'react';
import { shortGame, uiDate } from '../labels.js';
import { duration, parseDay } from '../time.js';
import { MAX_NAME, chapters, cleanSeasons, rename, split, merge } from '../seasons.js';

const date = t => uiDate(t, { day: 'numeric', month: 'short' });

function Chapter({ chapter: c, game, onChange }) {
  const [mode, setMode] = useState(null);
  const save = event => {
    event.preventDefault();
    onChange(mode, c, new FormData(event.currentTarget).get('value'));
    setMode(null);
  };
  const stats = [
    ['Played', duration(c.ms)], ['Days', c.days],
    ['Main game', c.main ? (shortGame(game) || c.main) + ' ' + c.share + '%' : '—'], ['Goals done', c.goalsDone],
  ];
  return (
    <div className="widget">
      <div className="w-head">
        <span>{c.name}</span>
        <span className="w-note">{date(c.from)} to {c.open ? 'now' : date(c.to)}</span>
      </div>
      <div className="kpis recs">
        {stats.map(([label, value]) => <div key={label}><div className="big">{value}</div><div className="label">{label}</div></div>)}
      </div>
      {mode ? (
        <form onSubmit={save}>
          {mode === 'rename'
            ? <input className="search" aria-label="Chapter name" name="value" placeholder="Chapter name" maxLength={MAX_NAME} defaultValue={c.custom ? c.name : ''} />
            : <label>Start a new chapter on <select className="btn" name="value">
              {c.splitDays.map(day => <option key={day} value={day}>Mon {date(parseDay(day))}</option>)}
            </select></label>}
          <button className="btn small">{mode === 'rename' ? 'Save' : 'Split here'}</button>
          <button type="button" className="btn small ghost" onClick={() => setMode(null)}>Cancel</button>
        </form>
      ) : (
        <div>
          <button className="btn small ghost" onClick={() => setMode('rename')}>Rename</button>
          {c.splitDays.length > 0 && <button className="btn small ghost" onClick={() => setMode('split')}>Split</button>}
          {c.canMerge && <button className="btn small ghost" onClick={() => onChange('merge', c)}>Merge with previous</button>}
        </div>
      )}
    </div>
  );
}

export function SeasonsView({ chapters: list, games, year, onChange }) {
  const [hover, setHover] = useState(null);
  const byId = Object.fromEntries(games.map(g => [g.id, g]));
  const start = +new Date(year, 0, 1);
  const percent = ms => (100 * ms / Math.max(1, list.at(-1).to + 1 - start)) + '%';
  const selected = list.find(c => c.key === hover);
  const count = list.length === 1 ? '1 chapter' : list.length + ' chapters';
  return (
    <section className="seasons-grid">
      <div className="widget">
        <div className="w-head">Seasons<span className="w-note">{selected ? selected.name + ', ' + duration(selected.ms) : year + ' · ' + count}</span></div>
        {!list.length ? (
          <div className="empty">No chapters in {year}.<div className="muted">Chapters appear once you have play time this year.</div></div>
        ) : (
          <>
            <div className="tl-track">
              {list.map(c => <i key={c.key} className={c.open ? 'on' : ''}
                style={{ '--accent': byId[c.main]?.accent || 'var(--muted)', left: percent(c.from - start), width: percent(c.to + 1 - c.from) }}
                onMouseEnter={() => setHover(c.key)} onMouseLeave={() => setHover(null)} />)}
            </div>
            <div className="muted">A chapter starts when your main game changes.</div>
          </>
        )}
      </div>
      {list.length > 0 && <div className="tlw-lower">
        {list.map(c => <Chapter key={c.key} chapter={c} game={byId[c.main]} onChange={onChange} />)}
      </div>}
    </section>
  );
}

export default function Seasons({ state, year }) {
  const saved = state.seasons?.[year];
  const list = useMemo(() => chapters(state.sessions, year, { games: state.games, goals: state.goals, edits: saved }),
    [state.sessions, state.games, state.goals, saved, year]);
  const change = (action, chapter, value) => {
    const edits = cleanSeasons(saved, year);
    const next = action === 'rename' ? rename(edits, chapter.key, value)
      : action === 'split' ? split(edits, value) : merge(edits, chapter, list);
    return window.atlas.setSeasons(year, next, state.seasonsDemo);
  };
  return <SeasonsView key={year + ':' + state.seasonsDemo} chapters={list} games={state.games} year={year} onChange={change} />;
}
