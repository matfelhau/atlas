import { useEffect, useMemo, useRef, useState } from 'react';
import RosterTable, { loadView, saveView } from '../RosterTable.jsx';
import { openMenu } from '../ContextMenu.jsx';
import { characterMenu } from '../contextmenu.js';
import { isPinned } from '../pins.js';
import { CHAR_TABS } from '../character.js';
import Story from './Story.jsx';
import ScanStatus from './ScanStatus.jsx';
import Friendship from './Friendship.jsx';
import { SelectBar, ExportSheet } from './SelectBar.jsx';
import { startState, toggle, pickRange, bulkState, applyOwned, wishPlan, copyBuildsText, resultText, ownedWrites, exportText, hiddenCount } from '../multiselect.js';
import UndoNotice from './UndoNotice.jsx';
import { removalNotice, undoArgs } from '../undoRemove.js';
import { sheetLayout, sheetAvailFromRects } from '../sheetLayout.js';

import { MODES, modeOf, startView } from '../rosterMode.js';
// Skannemodusene (idé 75 og 119) er sidetilstand, ikke lagret. Lenker kan åpne dem: #/game/genshin/characters/scan-status.
// Lenken #/game/genshin/characters/select åpner kortene med valgmodus på (idé 88).

const SHOW = [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']];

export default function Characters({ view, story, storyDemo, ...props }) {
  if (view === 'story') return <Story route={props.query} gameId={props.gameId} mod={props.mod} story={story} demo={storyDemo} />;
  return <Roster {...props} />;
}

function Roster({ gameId, gameName = '', wishDemo = false, wishReal, mod, owned, builds, query: initial = '', setOwned, wish = [], setWish, pins, togglePin, teams, scannerOn = false, playing = false }) {
  const { characters: CHARACTERS, elements: ELEMENTS = [], elementIcon = () => null, label: shortName = (n) => n } = mod;
  const [show, setShow] = useState('all');
  const [element, setElement] = useState(null);
  const start = startState(initial);
  const [query, setQuery] = useState(start.query);
  const [mode, setModeRaw] = useState(modeOf(mod, initial));
  const [details, setDetails] = useState(null);
  // Valgmodus og valg er sidetilstand. Bytte til Table, Scan status eller Friendship tømmer dem.
  const [selecting, setSelecting] = useState(start.selecting);
  const [sel, setSel] = useState([]);
  const [last, setLast] = useState(null);
  const [result, setResult] = useState('');
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState('');
  const sheetRef = useRef(null);
  const [cell, setCell] = useState(null);
  const [removed, setRemoved] = useState(null);
  const clearSel = () => { setSelecting(false); setSel([]); setLast(null); setResult(''); setSheet(false); setSaved(''); };
  const setMode = (m) => { clearSel(); setModeRaw(m); };
  useEffect(() => {
    if (!(mode || selecting) || !mod.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mode, selecting, mod]);
  const [view, setView] = useState(() => (start.selecting ? 'grid' : startView(mod, initial, loadView())));
  const pick = (v) => { if (v !== 'grid') clearSel(); setView(v); saveView(v); setModeRaw(null); };
  const cards = !mode && !(view === 'table' && mod.loadDetails);
  useEffect(() => {
    if (!selecting) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') clearSel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]);
  // Kortstørrelsen i bildearket regnes ut fra bredden på arket og høyden på innholdsområdet (vinduet minus det som ligger over), så hele arket er synlig (også 860 x 560).
  const sheetCount = sel.length;
  useEffect(() => {
    if (!sheet) { setCell(null); return undefined; }
    const fit = () => {
      const el = sheetRef.current;
      if (!el) return;
      // Arket legges øverst i det synlige området (som ved lagring), og høyden regnes fra toppen av arket selv:
      // .main starter på 0 også når topplinjen ligger inni det.
      el.scrollIntoView({ block: 'start', inline: 'nearest' });
      const scroller = el.closest('.main');
      const height = sheetAvailFromRects(el.getBoundingClientRect().top, scroller ? scroller.getBoundingClientRect().bottom : Infinity, window.innerHeight);
      setCell(sheetLayout({ width: el.clientWidth, height }, sheetCount).cell);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [sheet, sheetCount]);
  const enkaOf = (c) => details?.characters?.[c.id]?.enka ?? c.id;
  const have = useMemo(() => new Set((owned || []).map(String)), [owned]);

  const list = CHARACTERS.filter((c) =>
    (!element || c.element === element) &&
    (show === 'all' || (show === 'owned') === have.has(String(c.id))) &&
    c.name.toLowerCase().includes(query.trim().toLowerCase()));

  const ids = list.map((c) => c.id);
  const pickSet = new Set(sel);
  const ordered = CHARACTERS.filter((c) => pickSet.has(c.id));
  const orderedIds = ordered.map((c) => c.id);
  const { allOwned, allWished } = bulkState(orderedIds, owned, wish);
  const onCard = (e, c) => {
    if (selecting) {
      e.preventDefault();
      setResult('');
      setSel(e.shiftKey && last ? pickRange(sel, ids, last, c.id) : toggle(sel, c.id));
      setLast(c.id);
    } else if ((e.ctrlKey || e.metaKey) && cards) {
      e.preventDefault();
      setSelecting(true);
      setSel([c.id]);
      setLast(c.id);
    }
  };
  const doWish = () => {
    const { r, picked } = wishPlan(wish, orderedIds, owned, wishDemo, undefined, wishReal);
    setWish(r.ids, picked); // valgte figurer som ikke er eid skal stå på lista, også de som vises fra før (demo-lista)
    setResult(resultText(allWished ? 'unwish' : 'wish', r));
  };
  const doOwned = () => {
    const r = applyOwned(owned, orderedIds);
    const w = ownedWrites(owned, orderedIds);
    for (const id of w.ids) setOwned(id, w.value);
    setResult(resultText(allOwned ? 'unowned' : 'owned', r));
  };
  const doCopy = () => {
    navigator.clipboard.writeText(copyBuildsText(orderedIds, CHARACTERS, builds, (c) => details?.characters?.[c.id]))
      .then(() => setResult(resultText('builds')), () => setResult('Could not copy'));
  };
  const doSave = async () => {
    const el = sheetRef.current;
    if (!el) return;
    // Arket må ligge i det synlige vinduet for å kunne fanges.
    el.scrollIntoView({ block: 'start', inline: 'nearest' });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const r = el.getBoundingClientRect();
    try {
      setSaved(exportText(await window.atlas.exportImage(gameId, { x: r.x, y: r.y, width: r.width, height: r.height })));
    } catch {
      setSaved(exportText(null));
    }
  };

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
        {cards && <button className="btn small" aria-pressed={selecting} onClick={() => (selecting ? clearSel() : setSelecting(true))}>Select</button>}
        {!mode && <input className="search" placeholder="Search" aria-label="Search characters" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>

      {cards && !selecting && mod.portraits && !mod.loadDetails && setOwned && (
        <p className="muted small roster-hint">Click a portrait to mark it owned. Right-click for wishlist and pin. ★ means on your wishlist.</p>
      )}
      {cards && selecting && (
        <SelectBar count={sel.length} hidden={hiddenCount(sel, ids)} allOwned={allOwned} allWished={allWished} canOwn={!!setOwned} canWish={!!setWish} canBuilds={!!mod.loadDetails} ready={!!details}
          result={result} onWish={doWish} onOwned={doOwned} onCopy={doCopy} onExport={() => { setResult(''); setSheet(true); }} onClear={clearSel} />
      )}
      {cards && selecting && sheet ? (
        <ExportSheet name={gameName} picked={ordered} owned={owned} elementIcon={elementIcon} shortName={shortName} saved={saved} cell={cell} sheetRef={sheetRef} onSave={doSave} onClose={() => { setSheet(false); setSaved(''); }} />
      ) : mode ? (
        !details ? <div className="empty muted">Loading</div> : mode === 'scan' ? (
          <ScanStatus characters={CHARACTERS} owned={owned} builds={builds} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} gameName={gameName} />
        ) : (
          <Friendship characters={CHARACTERS} owned={owned} builds={builds} teams={teams} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} bond={mod.bond} gameName={gameName} />
        )
      ) : view === 'table' && mod.loadDetails ? (
        <RosterTable gameId={gameId} mod={mod} list={list} builds={builds} />
      ) : (
        <>
        <UndoNotice notice={removed} onUndo={() => { setOwned(...undoArgs(removed)); setRemoved(null); }} />
        <RosterEntries gameId={gameId} mod={mod} list={list} have={have} setOwned={setOwned} onRemoved={(c, name) => setRemoved(removalNotice(c.id, name))} wish={wish} setWish={setWish} pins={pins} togglePin={togglePin} pickSet={pickSet} onCard={onCard} />
        </>
      )}
    </div>
  );
}

export function RosterEntries({ gameId, mod, list, have, setOwned, wish, setWish, pins, togglePin, pickSet = new Set(), onCard = () => {}, onRemoved = () => {} }) {
  if (!list.length) return <div className="empty muted">No characters match.</div>;
  const details = !!mod.loadDetails;
  // Spill med portretter men uten karaktersider (Star Rail) får de samme kortene; klikk merker eid.
  const portraits = details || !!mod.portraits;
  return (
    <div className={portraits ? 'cards' : 'widget'}>
      {list.map((c) => {
        const mine = have.has(String(c.id));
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
        if (!portraits) {
          const items = actions().filter((it) => !it.href && !it.sep);
          return (
            <div key={c.id} className={`kv-row${pickSet.has(c.id) ? ' picked' : ''}`} onClick={(e) => onCard(e, c)} onContextMenu={(e) => openMenu(e, items, run)}>
              <span className="roster-name">{c.name} <span className="muted">{[c.element, c.path].filter(Boolean).join(' · ')}</span></span>
              <span className="set-buttons">
                {items.filter((it) => it.id === 'owned' || it.id === 'wish').map((it) => (
                  <button key={it.id} className="btn small" disabled={it.disabled} aria-label={`${it.label}: ${c.name}`} onClick={(e) => { e?.stopPropagation?.(); run(it); }}>{it.label}</button>
                ))}
              </span>
            </div>
          );
        }
        const icon = c.icon || c.remote;
        const element = c.element && mod.elementIcon?.(c.element);
        const name = mod.label ? mod.label(c.name) : c.name;
        const art = (
          <div className="card-art">
            {icon ? <img src={icon} alt="" loading="lazy" decoding="async" /> : <span className="card-initial" aria-hidden="true">{name.charAt(0)}</span>}
            {element && <img className="card-el" src={element} alt={c.element} />}
          </div>
        );
        if (!details) {
          const items = actions().filter((it) => !it.href && !it.sep);
          const click = (e) => {
            onCard(e, c);
            if (!e.defaultPrevented && setOwned) {
              run({ id: 'owned' });
              if (mine) onRemoved(c, name);
            }
          };
          return (
            <button key={c.id} type="button" className={`card r${c.rarity}${mine ? ' owned' : ''}${pickSet.has(c.id) ? ' picked' : ''}`} aria-pressed={mine}
              aria-label={`${name}, ${[c.element, c.path].filter(Boolean).join(' ')}, ${mine ? 'owned' : 'not owned'}${wished ? ', on wishlist' : ''}`}
              onClick={click} onContextMenu={(e) => openMenu(e, items, run)}>
              {art}
              <div className="card-name">{wished && <span className="card-wish" aria-hidden="true">★ </span>}{name}</div>
            </button>
          );
        }
        return (
          <a key={c.id} className={`card r${c.rarity}${mine ? ' owned' : ''}${pickSet.has(c.id) ? ' picked' : ''}`} href={`#/game/${gameId}/characters/${c.id}`} title={c.name} onClick={(e) => onCard(e, c)} onContextMenu={(e) => openMenu(e, actions(), run)}>
            {art}
            <div className="card-name">{name}</div>
          </a>
        );
      })}
    </div>
  );
}
