import { SHOWS, kpis, missing, storyRows, toggle } from '../story.js';

const labels = { all: 'All', open: 'Not done', done: 'Done', story: 'Story quests', hangout: 'Hangouts' };

function Card({ row, label, save, demo }) {
  const { id, done, parts, status, unlockAr } = row;
  const locked = status === 'locked';
  const hangout = row.kind === 'hangout';
  const unit = (hangout ? 'ending' : 'act') + (parts === 1 ? '' : 's');
  const rank = locked && unlockAr != null ? 'Not unlocked. Needs Adventure Rank ' + unlockAr + '.' : '';
  const caption = { none: 'Not started', started: done + ' of ' + parts + ' ' + unit, locked: 'Not unlocked', done: 'Done' }[status];
  return (
    <article className={locked ? 'widget faded' : 'widget'} aria-label={row.title}>
      <div className="w-head">
        <span title={row.name}>{label(row.name)}</span>
        <span className="w-note"><span className={locked ? 'chip strong' : status === 'done' ? 'chip up' : 'chip'}>{caption}</span></span>
      </div>
      <div className="toolbar">
        {row.icon && <img className="roster-ico" src={row.icon} alt="" loading="lazy" />}
        <div><div className="muted">{row.title}</div>
          <div>{hangout ? 'Hangout' : 'Story quest'} · {parts} {unit}</div></div>
      </div>
      <div className="meter"><i style={{ width: (100 * done / parts) + '%' }} /></div>
      <div className="kv-row">
        <div className="sp-chips">
          {Array.from({ length: parts }, (_, i) => i + 1).map(part => (
            <button key={part} className={part <= done ? 'chip on' : 'chip'} aria-pressed={part <= done}
              aria-label={hangout ? 'Ending ' + part : undefined}
              onClick={() => save({ id, done: toggle(done, part), locked: false })}>{hangout ? part : 'Act ' + part}</button>
          ))}
        </div>
      </div>
      {rank && <div className="kv-row muted">{rank}</div>}
      <button className="btn ghost small" onClick={() => save({ id, done: demo ? 0 : done, locked: !locked })}>
        {locked ? 'Unlocked' : 'Not unlocked'}
      </button>
    </article>
  );
}

export function StoryView({ quests, characters, story, checked, show = 'all', select, save, label = n => n, demo = false }) {
  const all = storyRows(quests, story, characters);
  const rows = show === 'all' ? all : storyRows(quests, story, characters, show);
  const stats = kpis(all);
  return (
    <section>
      <div className="w-head">Story progress</div>
      <p className="muted">Story quests and hangouts per character. Tick them off yourself.</p>
      {!quests.length ? (
        <div className="empty">No story data yet<span className="muted">Atlas has no checked quest list for this game.</span></div>
      ) : <>
        <div className="statbar kpis sp-kpis">
          {[[stats.done + ' of ' + stats.total, 'Quests done'], [stats.started, 'Started'], [stats.locked, 'Not unlocked']].map(([value, title]) => (
            <div className="stat" key={title}><div className="big">{value}</div><div className="label">{title}</div></div>
          ))}
        </div>
        <div className="toolbar">
          <div className="seg" role="group" aria-label="Story filter">
            {SHOWS.map(key => <button key={key} className={show === key ? 'on' : ''} aria-pressed={show === key}
              onClick={() => select(key)}>{labels[key]}</button>)}
          </div>
        </div>
        {rows.length ? <div className="lib-grid">
          {rows.map(row => <Card key={row.id} row={row} save={save} label={label} demo={demo} />)}
        </div> : <div className="empty">Nothing here<span className="muted">Pick another filter to see more quests.</span></div>}
      </>}
      <div className="kv-row muted">No story data for {missing(quests, characters)} characters.</div>
      {checked && <div className="kv-row muted">Quest list checked {checked}.</div>}
    </section>
  );
}

export default function Story({ gameId, mod, story, demo, route = '' }) {
  const filter = new URLSearchParams(route.split('?')[1]).get('show');
  const select = key => { location.hash = location.hash.split('?')[0] + (key === 'all' ? '' : '?show=' + key); };
  return <StoryView quests={mod.story.quests} checked={mod.story.checked} characters={mod.characters} label={mod.label}
    story={story} demo={demo} show={SHOWS.includes(filter) ? filter : 'all'} select={select}
    save={value => window.atlas.setStory(gameId, value)} />;
}
