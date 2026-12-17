import { useMemo, useState } from 'react';
import { CHARACTERS, ELEMENTS, elementIcon, shortName } from '../genshin.js';

const SHOW = [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']];

export default function Characters({ owned, setOwned, query: initial = '' }) {
  const [show, setShow] = useState('all');
  const [element, setElement] = useState(null);
  const [query, setQuery] = useState(initial);
  const have = useMemo(() => new Set(owned), [owned]);

  const list = CHARACTERS.filter((c) =>
    (!element || c.element === element) &&
    (show === 'all' || (show === 'owned') === have.has(c.id)) &&
    c.name.toLowerCase().includes(query.trim().toLowerCase()));

  const toggle = (id) => setOwned(have.has(id) ? owned.filter((x) => x !== id) : [...owned, id]);

  return (
    <div>
      <div className="toolbar">
        <div className="count"><b>{have.size}</b><span className="muted"> / {CHARACTERS.length} owned</span></div>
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

      <div className="cards">
        {list.map((c) => {
          const on = have.has(c.id);
          return (
            <button key={c.id} className={`card r${c.rarity}${on ? ' owned' : ''}`} onClick={() => toggle(c.id)}
              title={on ? `${c.name} · click to remove` : `${c.name} · click to add`} aria-pressed={on}>
              <div className="card-art">
                <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />
                {c.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
              </div>
              <div className="card-name">{shortName(c.name)}</div>
            </button>
          );
        })}
        {!list.length && <div className="empty muted">No characters match.</div>}
      </div>
    </div>
  );
}
