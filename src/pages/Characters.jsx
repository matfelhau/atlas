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
import { startState, toggle, pickRange, bulkState, applyOwned, applyWish, buildsText, resultText, ownedWrites, exportText, hiddenCount } from '../multiselect.js';
import { sheetLayout, sheetAvailFromRects } from '../sheetLayout.js';
import { rosterRows } from '../roster.js';

// Skannemodusene (idé 75 og 119) er sidetilstand, ikke lagret. Lenker kan åpne dem: #/game/genshin/characters/scan-status.
// Lenken #/game/genshin/characters/select åpner kortene med valgmodus på (idé 88).

const SHOW = [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']];

export default function Characters({ view, story, storyDemo, ...props }) {
  if (view === 'story') return <Story route={props.query} gameId={props.gameId} mod={props.mod} story={story} demo={storyDemo} />;
  return <Roster {...props} />;
}

function Roster({ gameId, gameName = '', mod, owned, builds, query: initial = '', setOwned, wish = [], setWish, pins, togglePin, teams, scannerOn = false, playing = false }) {
  const { characters: CHARACTERS, elements: ELEMENTS = [], elementIcon = () => null, label: shortName = (n) => n } = mod;
  const [show, setShow] = useState('all');
  const [element, setElement] = useState(null);
  const start = startState(initial);
  const [query, setQuery] = useState(start.query);
  const [mode, setModeRaw] = useState(mod.loadDetails ? start.mode : null);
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
  const clearSel = () => { setSelecting(false); setSel([]); setLast(null); setResult(''); setSheet(false); setSaved(''); };
  const setMode = (m) => { clearSel(); setModeRaw(m); };
  useEffect(() => {
    if (!(mode || selecting) || !mod.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mode, selecting, mod]);
  const [view, setView] = useState(() => (start.selecting ? 'grid' : loadView()));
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
  const enkaOf = (c) => details?.characters?.[c.id]?.enka;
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
      else if (it.id === 'owned') setOwned(c.id, !mine);
      else if (it.id === 'pin') togglePin(c.id);
    });
  };

  const list = CHARACTERS.filter((c) =>
    (!element || c.element === element) &&
    (show === 'all' || (show === 'owned') === have.has(c.id)) &&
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
    const r = applyWish(wish, orderedIds, owned);
    setWish(r.ids, r.removed.length ? [] : orderedIds.filter((id) => r.ids.includes(id))); // valgte figurer skal stå på lista, også de som vises fra før
    setResult(resultText(allWished ? 'unwish' : 'wish', r));
  };
  const doOwned = () => {
    const r = applyOwned(owned, orderedIds);
    const w = ownedWrites(owned, orderedIds);
    for (const id of w.ids) setOwned(id, w.value);
    setResult(resultText(allOwned ? 'unowned' : 'owned', r));
  };
  const doCopy = () => {
    const rows = rosterRows(CHARACTERS, builds, { enkaOf });
    navigator.clipboard.writeText(buildsText(orderedIds, CHARACTERS, rows))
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
            {[['scan', 'Scan status'], ['friendship', 'Friendship']].map(([k, t]) => (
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
          {ELEMENTS.map(([e]) => (
            <button key={e} className={element === e ? 'on' : ''} title={e} onClick={() => setElement(element === e ? null : e)}>
              <img src={elementIcon(e)} alt={e} />
            </button>
          ))}
        </div>}
        {cards && <button className="btn small" aria-pressed={selecting} onClick={() => (selecting ? clearSel() : setSelecting(true))}>Select</button>}
        {!mode && <input className="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>

      {cards && selecting && (
        <SelectBar count={sel.length} hidden={hiddenCount(sel, ids)} allOwned={allOwned} allWished={allWished} canOwn={!!setOwned} canWish={!!setWish} canBuilds={!!mod.loadDetails} ready={!!details}
          result={result} onWish={doWish} onOwned={doOwned} onCopy={doCopy} onExport={() => { setResult(''); setSheet(true); }} onClear={clearSel} />
      )}
      {cards && selecting && sheet ? (
        <ExportSheet name={gameName} picked={ordered} owned={owned} elementIcon={elementIcon} shortName={shortName} saved={saved} cell={cell} sheetRef={sheetRef} onSave={doSave} onClose={() => { setSheet(false); setSaved(''); }} />
      ) : mode ? (
        !details ? <div className="empty muted">Loading</div> : mode === 'scan' ? (
          <ScanStatus characters={CHARACTERS} owned={owned} builds={builds} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} />
        ) : (
          <Friendship characters={CHARACTERS} owned={owned} builds={builds} teams={teams} enkaOf={enkaOf} scannerOn={scannerOn} playing={playing} onCards={() => pick('grid')} />
        )
      ) : view === 'table' && mod.loadDetails ? (
        <RosterTable gameId={gameId} mod={mod} list={list} builds={builds} />
      ) : (
      <div className="cards">
        {list.map((c) => {
          const on = have.has(c.id);
          return (
            <a key={c.id} className={`card r${c.rarity}${on ? ' owned' : ''}${pickSet.has(c.id) ? ' picked' : ''}`} href={`#/game/${gameId}/characters/${c.id}`} title={c.name} onClick={(e) => onCard(e, c)} onContextMenu={(e) => menuAt(e, c)}>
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
