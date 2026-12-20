import CollectionEditor from '../CollectionEditor.jsx';
import { uiDate, shortGame } from '../labels.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { characterGroups, gameModule } from '../games/index.js';
import { collectionItems, groupByMonth, obtainedDate, howLabel } from '../collection.js';

const monthName = (m) => uiDate(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1), { month: 'long', year: 'numeric' });

// gameId: vises inne i et spills arbeidsflate (bare det spillet, uten egen tittel og spillvelger).
export default function Collection({ state, setObtained, gameId = '' }) {
  const groups = useMemo(() => characterGroups(state.games), [state.games]);
  const [pick, setOnly] = useState('');
  const only = gameId || pick;
  const [edit, setEdit] = useState('');
  const buttons = useRef(new Map());
  const close = () => {
    const key = edit;
    setEdit('');
    requestAnimationFrame(() => buttons.current.get(key)?.focus());
  };
  // Byggbildene er nøklet på spillets egen id (enka for Genshin); detaljfilen er stor og lastes her.
  const [keys, setKeys] = useState({});
  useEffect(() => {
    let live = true;
    groups.forEach(({ game }) => {
      gameModule(game.id)?.loadDetails?.().then((d) => {
        if (live) setKeys((k) => ({ ...k, [game.id]: Object.fromEntries(Object.entries(d.characters || {}).map(([slug, c]) => [slug, c.enka])) }));
      });
    });
    return () => { live = false; };
  }, [groups]);

  const shown = only ? groups.filter((g) => g.game.id === only) : groups;
  const sources = { obtained: state.obtained, history: state.history, banners: state.banners };
  const items = useMemo(
    () => collectionItems(shown, state.owned, sources, { historyKey: (gid, c) => keys[gid]?.[c.id] }),
    [shown, state.owned, state.obtained, state.history, state.banners, keys],
  );
  const months = groupByMonth(items);

  return (
    <div className={gameId ? 'collection-page embedded' : 'page collection-page'}>
      {!gameId && <header className="page-head">
        <h1>Collection</h1>
        <span className="muted">{only ? groups.find((g) => g.game.id === only)?.game.name : 'All games'}</span>
      </header>}
      <div className="toolbar">
        <div className="count"><b>{items.length}</b><span className="muted"> characters{only ? '' : ` in ${shown.length} ${shown.length === 1 ? 'game' : 'games'}`}</span></div>
        {!gameId && groups.length > 1 && (
          <div className="seg">
            <button className={only ? '' : 'on'} onClick={() => setOnly('')}>All games</button>
            {groups.map(({ game }) => (
              <button key={game.id} className={only === game.id ? 'on' : ''} onClick={() => setOnly(game.id)}>{shortGame(game)}</button>
            ))}
          </div>
        )}
      </div>

      <div className="widget">
        <div className="w-head">Joined your roster<span className="w-note">Newest first</span></div>
        {!months.length && <div className="empty muted">No owned characters yet. Mark characters as owned on a game page.</div>}
        {months.map(({ month, items: list }) => (
          <section key={month || 'unknown'} className="coll-month">
            <div className="coll-when">
              <b>{month ? monthName(month) : <span className="muted" role="img" aria-label="Unknown date">—</span>}</b>
              <span className="muted">{list.length} {month ? 'new' : (list.length === 1 ? 'character' : 'characters')}</span>
            </div>
            <div className="coll-cards">
              {list.map((it) => {
                const k = `${it.gameId}/${it.id}`;
                const c = it.char;
                const mod = gameModule(it.gameId);
                const manual = state.obtained?.[it.gameId]?.[it.id] || {};
                const open = edit === k;
                return (
                  <div key={k} className={open ? 'coll-item editing' : 'coll-item'}>
                    <div className="coll-portrait">
                      <a className={`card r${c.rarity} owned`} href={`#/game/${it.gameId}/characters/${c.id}`} title={c.name}>
                        <div className="card-art">
                          <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />
                          {c.element && mod.elementIcon && <img className="card-el" src={mod.elementIcon(c.element)} alt={c.element} />}
                          {groups.length > 1 && it.game.icon && <img className="coll-game" src={it.game.icon} alt={shortGame(it.game)} />}
                        </div>
                        <div className="card-name">{(mod.label || ((n) => n))(c.name)}</div>
                      </a>
                      <button className="text-btn coll-meta" ref={node => { if (node) buttons.current.set(k, node); else buttons.current.delete(k); }}
                        aria-expanded={open} aria-label={'Edit date and how for ' + c.name}
                        onClick={() => open ? close() : setEdit(k)} title="Edit date and how">
                        {[howLabel(it.how), it.source === 'manual' ? null : it.month && 'est.'].filter(Boolean).join(' · ') || 'Set date'}
                      </button>
                    </div>
                    {open && <CollectionEditor name={c.name} manual={manual}
                      estimate={obtainedDate({ ...it, historyId: keys[it.gameId]?.[it.id] },
                        { history: sources.history, banners: sources.banners }).month}
                      onCancel={close} onSave={values => { setObtained(it.gameId, it.id, values); close(); }} />}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
