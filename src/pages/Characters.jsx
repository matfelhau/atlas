import { useEffect, useMemo, useState } from 'react';
import RosterTable, { loadView, saveView } from '../RosterTable.jsx';
import { openMenu } from '../ContextMenu.jsx';
import { characterMenu } from '../contextmenu.js';
import { isPinned } from '../pins.js';
import { CHAR_TABS } from '../character.js';
import Story from './Story.jsx';
import ScanStatus from './ScanStatus.jsx';
import Friendship from './Friendship.jsx';

// Skannemodusene (idé 75 og 119) er sidetilstand, ikke lagret. Lenker kan åpne dem: #/game/genshin/characters/scan-status.
const MODES = { 'scan-status': 'scan', friendship: 'friendship' };
const modeOf = (mod, key) => (!mod.loadDetails || (key === 'friendship' && !mod.bond) ? null : MODES[key] || null);

const SHOW = [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']];

export default function Characters({ view, story, storyDemo, ...props }) {
  if (view === 'story') return <Story route={props.query} gameId={props.gameId} mod={props.mod} story={story} demo={storyDemo} />;
  return <Roster {...props} />;
}

function Roster({ gameId, gameName, mod, owned, builds, query: initial = '', setOwned, wish = [], setWish, pins, togglePin, teams, scannerOn = false, playing = false }) {
  const { characters: CHARACTERS, elements: ELEMENTS = [] } = mod;
  const [show, setShow] = useState('all');
  const [element, setElement] = useState(null);
  const [query, setQuery] = useState(MODES[initial] ? '' : initial);
  const [mode, setMode] = useState(modeOf(mod, initial));
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!mode || !mod.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mode, mod]);
  const [view, setView] = useState(loadView);
  const pick = (v) => { setView(v); saveView(v); setMode(null); };
  const enkaOf = (c) => details?.characters?.[c.id]?.enka ?? c.id;
  const have = useMemo(() => new Set(owned), [owned]);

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
              <button key={k} className={!mode && view === k ? 'on' : ''} onClick={() => pick(k)}>{t}</button>
            ))}
            {[['scan', 'Scan status'], ...(mod.bond ? [['friendship', mod.bond.name]] : [])].map(([k, t]) => (
              <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{t}</button>
            ))}
          </div>
        )}
        {!mode && <div className="seg">
          {SHOW.map(([k, t]) => (
            <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{t}</button>
          ))}
        </div>}
        {!mode && <div className="elements">
          {ELEMENTS.map(([e]) => {
            const icon = mod.elementIcon?.(e);
            return (
              <button key={e} className={element === e ? 'on' : ''} title={e} onClick={() => setElement(element === e ? null : e)}>
                {icon ? <img src={icon} alt={e} /> : e}
              </button>
            );
          })}
        </div>}
        {!mode && <input className="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>

      {mode ? (
        !details ? <div className="empty muted">Loading</div> : mode === 'scan' ? (
          <ScanStatus characters={CHARACTERS} owned={owned} builds={builds} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} gameName={gameName} />
        ) : (
          <Friendship characters={CHARACTERS} owned={owned} builds={builds} teams={teams} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} bond={mod.bond} gameName={gameName} />
        )
      ) : view === 'table' && mod.loadDetails ? (
        <RosterTable gameId={gameId} mod={mod} list={list} builds={builds} />
      ) : (
        <RosterEntries gameId={gameId} mod={mod} list={list} have={have} setOwned={setOwned} wish={wish} setWish={setWish} pins={pins} togglePin={togglePin} />
      )}
    </div>
  );
}

export function RosterEntries({ gameId, mod, list, have, setOwned, wish, setWish, pins, togglePin }) {
  if (!list.length) return <div className="empty muted">No characters match.</div>;
  const details = !!mod.loadDetails;
  return (
    <div className={details ? 'cards' : 'widget'}>
      {list.map((c) => {
        const mine = have.has(c.id);
        const wished = wish.includes(c.id);
        const run = (it) => {
          if (it.id === 'wish') setWish(wished ? wish.filter((x) => x !== c.id) : [...wish, c.id]);
          else if (it.id === 'owned') setOwned(c.id, !mine);
          else if (it.id === 'pin') togglePin(c.id);
        };
        const actions = () => characterMenu({
          game: { id: gameId }, character: c, owned: mine, wished, pinned: isPinned(pins, gameId, c.id),
          tabs: details ? CHAR_TABS : [], can: { owned: !!setOwned, wish: !!setWish, pin: !!togglePin },
        });
        if (!details) {
          const items = actions().filter((it) => !it.href && !it.sep);
          return (
            <div key={c.id} className="kv-row" onContextMenu={(e) => openMenu(e, items, run)}>
              <span className="roster-name">{c.name} <span className="muted">{[c.element, c.path].filter(Boolean).join(' · ')}</span></span>
              <span className="set-buttons">
                {items.filter((it) => it.id === 'owned' || it.id === 'wish').map((it) => (
                  <button key={it.id} className="btn small" disabled={it.disabled} aria-label={`${it.label}: ${c.name}`} onClick={() => run(it)}>{it.label}</button>
                ))}
              </span>
            </div>
          );
        }
        const icon = c.icon || c.remote;
        const element = c.element && mod.elementIcon?.(c.element);
        return (
          <a key={c.id} className={`card r${c.rarity}${mine ? ' owned' : ''}`} href={`#/game/${gameId}/characters/${c.id}`} title={c.name} onContextMenu={(e) => openMenu(e, actions(), run)}>
            <div className="card-art">
              {icon && <img src={icon} alt="" loading="lazy" decoding="async" />}
              {element && <img className="card-el" src={element} alt={c.element} />}
            </div>
            <div className="card-name">{mod.label ? mod.label(c.name) : c.name}</div>
          </a>
        );
      })}
    </div>
  );
}
