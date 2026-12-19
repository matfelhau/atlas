import { useEffect, useMemo, useRef, useState } from 'react';
import { captionOf, cleanGallery, filterFiles, groupByDay, MAX_FOLDERS, pullHint, TABS, TAGS } from '../gallery.js';
import { clock } from '../time.js';
import { uiDate } from '../labels.js';

const PAGE = 60;
const count = n => n + (n === 1 ? ' screenshot' : ' screenshots');
const date = at => uiDate(at, { weekday: 'short', day: 'numeric', month: 'short' });
const sessionLine = s => s ? 'Session ' + clock(s.start) + ' to ' + clock(s.end) : 'Outside a session';

// Decode only visible tiles. A thumbnail stays in memory only while its tile is mounted.
function Picture({ file, load }) {
  const ref = useRef(null);
  const [thumb, setThumb] = useState(file.thumb);
  useEffect(() => {
    if (file.thumb || !load || file.demo) return;
    let alive = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load(file.id).then(url => { if (alive) setThumb(url); }).catch(() => { if (alive) setThumb(null); });
    });
    observer.observe(ref.current);
    return () => { alive = false; observer.disconnect(); };
  }, [file, load]);
  return thumb ? <img src={thumb} alt="" style={{ maxWidth: '100%' }} /> :
    <span ref={ref} className="muted">{thumb === null ? 'Preview unavailable' : 'Loading…'}</span>;
}

function Panel({ file, session, characters, tag, log, actions }) {
  const [pick, setPick] = useState(false);
  const hint = !file.demo && pullHint(file, log);
  return (
    <div className="feed">
      <div className="kv-row"><b>{file.name}</b><span>{date(file.at)} {clock(file.at)}</span></div>
      <Picture file={file} load={actions.thumb} />
      <div className="muted">{sessionLine(session)}</div>
      {hint && <div className="muted">5★ {hint.name} logged this day.</div>}
      {!file.demo && <>
        <div className="toolbar">
          {TAGS.map(([value, text]) => {
            const active = (pick ? 'character' : tag?.tag || null) === value;
            return <button key={text} className={active ? 'chip on' : 'chip'} aria-pressed={active}
              onClick={() => { setPick(value === 'character'); if (value !== 'character') actions.tag(file.key, value); }}>{text}</button>;
          })}
          {(pick || tag?.tag === 'character') && <select className="btn" aria-label="Character" value={tag?.char || ''}
            onChange={e => { if (e.target.value) actions.tag(file.key, 'character', e.target.value); }}>
            <option value="" disabled>Pick character</option>
            {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>}
        </div>
        <div className="toolbar">
          <button className="btn small" onClick={() => actions.open(file.id)}>Open image</button>
          <button className="btn small" onClick={() => actions.reveal(file.id)}>Show in folder</button>
        </div>
      </>}
    </div>
  );
}

function Folders({ folders, autoFolder, enabled, empty, actions }) {
  return <section className="widget">
    <div className="w-head">Folders<span className="w-note">Atlas only reads these</span></div>
    {folders.map(f => <div className="kv-row" key={f.path}>
      <span>{f.path}</span>{!f.found && <span className="chip down">Folder not found</span>}
      <button className="btn ghost small" onClick={() => actions.remove(f.path)}>Remove</button>
    </div>)}
    <div className="kv-row">
      {!empty && folders.length < MAX_FOLDERS && <button className="btn small" onClick={actions.add}>Add folder</button>}
      <button className="btn ghost small" onClick={actions.refresh}>Refresh</button>
    </div>
    <div className="kv-row"><span>Automatic screenshots · {enabled ? 'On' : 'Off'}</span>
      <a className="btn ghost small" href="#/settings/games">Open settings</a>
    </div>
    {enabled && <div className="kv-row"><span>{autoFolder}</span>
      <button className="btn ghost small" onClick={actions.folder}>Open folder</button></div>}
  </section>;
}

export function GalleryView({ gameId, files = [], folders = [], autoFolder, enabled, tags = {}, characters = [], sessions = [],
  log = [], tab = 'all', selected, limit = PAGE, actions = {}, error }) {
  const filtered = filterFiles(files, tags, tab);
  const days = groupByDay(filtered.slice(0, limit), sessions, gameId);
  const grid = (items, session) => items.length > 0 && <div key={session?.start || 'loose'}>
    <div className="kv-row">{sessionLine(session)} · {count(items.length)}</div>
    <div className="gallery">{items.map(file => (
      <button key={file.key} className="tile-btn" aria-expanded={selected === file.key}
        onClick={() => actions.select(selected === file.key ? null : file.key)}>
        <Picture file={file} load={actions.thumb} />
        <span>{captionOf(file, tags[file.key], characters)}</span>
        {file.auto && <span className="chip">Automatic</span>}
        {file.demo && <span className="chip">Demo</span>}
      </button>
    ))}</div>
  </div>;

  return <div className="feed" style={{ overflowWrap: 'anywhere' }}>
    <div className="muted">{files.length ? count(files.length) : 'No screenshots'}</div>
    <nav className="tabs" aria-label="Gallery filter" style={{ flexWrap: 'wrap', gap: 8 }}>{TABS.map(([key, label]) =>
      <button key={key} className={tab === key ? 'chip on' : 'chip'} aria-pressed={tab === key} onClick={() => actions.tab(key)}>{label}</button>
    )}</nav>
    {error && <div role="status">{error}</div>}
    {!files.length ? <section className="empty">
      <div>No screenshots yet</div><div className="muted">Add the folder where your game screenshots are saved.</div>
      {folders.length < MAX_FOLDERS && <button className="btn small" onClick={actions.add}>Add folder</button>}
    </section> : !days.length ? <section className="empty">Nothing in this tab<div className="muted">Tag a screenshot to see it here.</div></section> : null}
    {days.map(day => {
      const session = day.sessions.find(s => s.files.some(f => f.key === selected));
      const file = (session?.files || day.loose).find(f => f.key === selected);
      const total = day.sessions.reduce((sum, s) => sum + s.files.length, day.loose.length);
      return <section className="widget" key={day.day}>
        <div className="w-head">{date(day.day)}<span className="w-note">{count(total)}</span></div>
        {day.sessions.map(s => grid(s.files, s))}
        {grid(day.loose)}
        {file && <Panel key={file.key} {...{ file, session, characters, log, actions }} tag={tags[file.key]} />}
      </section>;
    })}
    {filtered.length > limit && <button className="btn block" onClick={actions.more}>Show more</button>}
    <Folders {...{ folders, autoFolder, enabled, actions }} empty={!files.length} />
  </div>;
}

export default function Gallery({ gameId, mod, state }) {
  const api = window.atlas;
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const [selected, select] = useState(null);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const tags = useMemo(() => cleanGallery(state.gallery?.[gameId]).tags, [state.gallery, gameId]);
  const characters = useMemo(() => (mod?.characters || []).map(c => ({ id: c.id, name: mod.label?.(c.name) || c.name })), [mod]);
  const thumb = useMemo(() => id => api.galleryThumb(gameId, id), [api, gameId]);
  useEffect(() => {
    let active = true;
    select(null);
    setData(null);
    setError('');
    api.galleryList(gameId).then(list => { if (active) setData(list); })
      .catch(() => { if (active) setError('Could not read the gallery.'); });
    return () => { active = false; };
  }, [api, gameId, revision, state.settings.demo]);

  const run = async (request, reload = false) => {
    setError('');
    try {
      const result = await request;
      if (result === null) return; // Folder picker cancelled.
      if (result) { if (reload) refresh(v => v + 1); }
      else setError('This item is unavailable. Refresh the gallery.');
    } catch { setError('Could not complete this action.'); }
  };
  const actions = {
    thumb, select, more: () => setLimit(n => n + PAGE), refresh: () => refresh(v => v + 1),
    tab: key => { setTab(key); setLimit(PAGE); select(null); },
    add: () => run(api.galleryAddFolder(gameId), true),
    remove: removeFolder => run(api.setGallery(gameId, { removeFolder }), true),
    tag: (key, tag, char) => run(api.setGallery(gameId, { tag: { key, tag, char } })),
    open: id => run(api.galleryOpen(gameId, id)), reveal: id => run(api.galleryReveal(gameId, id)),
    folder: () => run(api.galleryOpenFolder(gameId)),
  };
  if (!data && !error) return <div className="muted">Loading…</div>;
  return <GalleryView {...data} {...{ gameId, characters, tags, tab, selected, actions, limit, error }}
    enabled={state.settings.autoShots} sessions={state.sessions} log={state.pulls?.[gameId]?.log} />;
}
