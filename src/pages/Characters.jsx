import { useMemo, useState } from 'react';
import RosterTable, { loadView, saveView } from '../RosterTable.jsx';
import { openMenu } from '../ContextMenu.jsx';
import { characterMenu } from '../contextmenu.js';
import { isPinned } from '../pins.js';
import { CHAR_TABS } from '../character.js';

const SHOW = [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']];

export default function Characters({ gameId, mod, owned, builds, query: initial = '', setOwned, wish = [], setWish, pins, togglePin }) {
  const { characters: CHARACTERS, elements: ELEMENTS = [], elementIcon = () => null, label: shortName = (n) => n } = mod;
  const [show, setShow] = useState('all');
  const [element, setElement] = useState(null);
  const [query, setQuery] = useState(initial);
  const [view, setView] = useState(loadView);
  const pick = (v) => { setView(v); saveView(v); };
  const have = useMemo(() => new Set(owned), [owned]);

  // Høyreklikk på et kort: samme handlinger som knappene på karaktersiden.
  const menuAt = (e, c) => {
    const wished = wish.includes(c.id);
    const mine = have.has(c.id);
    const items = characterMenu({
      game: { id: gameId }, character: c, owned: mine, wished, pinned: isPinned(pins, gameId, c.id),
      tabs: mod.loadDetails ? CHAR_TABS : [], can: { owned: !!setOwned, wish: !!setWish, pin: !!togglePin },
    });
    openMenu(e, items, (it) => {
      if (it.id === 'wish') setWish(wished ? wish.filter((x) => x !== c.id) : [...wish, c.id]);
      else if (it.id === 'owned') setOwned(mine ? owned.filter((x) => x !== c.id) : [...owned, c.id]);
      else if (it.id === 'pin') togglePin(c.id);
    });
  };

  const list = CHARACTERS.filter((c) =>
    (!element || c.element === element) &&
    (show === 'all' || (show === 'owned') === have.has(c.id)) &&
    c.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div>
      <div className="toolbar">
        <div className="count"><b>{have.size}</b><span className="muted"> / {CHARACTERS.length} owned</span></div>
        {mod.loadDetails && (
          <div className="seg">
            {[['grid', 'Cards'], ['table', 'Table']].map(([k, t]) => (
              <button key={k} className={view === k ? 'on' : ''} onClick={() => pick(k)}>{t}</button>
            ))}
          </div>
        )}
        <div className="seg">
          {SHOW.map(([k, t]) => (
            <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{t}</button>
          ))}
        </div>
        <div className="elements">
          {ELEMENTS.map(([e]) => (
            <button key={e} className={element === e ? 'on' : ''} title={e} onClick={() => setElement(element === e ? null : e)}>
              <img src={elementIcon(e)} alt={e} />
            </button>
          ))}
        </div>
        <input className="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {view === 'table' && mod.loadDetails ? (
        <RosterTable gameId={gameId} mod={mod} list={list} builds={builds} />
      ) : (
      <div className="cards">
        {list.map((c) => {
          const on = have.has(c.id);
          return (
            <a key={c.id} className={`card r${c.rarity}${on ? ' owned' : ''}`} href={`#/game/${gameId}/characters/${c.id}`} title={c.name} onContextMenu={(e) => menuAt(e, c)}>
              <div className="card-art">
                <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />
                {c.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
              </div>
              <div className="card-name">{shortName(c.name)}</div>
            </a>
          );
        })}
        {!list.length && <div className="empty muted">No characters match.</div>}
      </div>
      )}
    </div>
  );
}
