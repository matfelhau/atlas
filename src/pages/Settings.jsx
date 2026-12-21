import { Fragment, useEffect, useState } from 'react';
import Logo from '../Logo.jsx';
import { scanRow } from './ScanSettingsRow.jsx';
import { shortGame } from '../labels.js';
import { Toggle, Row, HourSelect, BackupPick } from '../settingsParts.jsx';
import settingsLib from '../../electron/settings.cjs';
import { loginSupported } from '../../electron/startup.cjs';
import NotificationSettings from './NotificationSettings.jsx';
import A11yPreview from './A11yPreview.jsx';
import TrackingRules from '../TrackingRules.jsx';
import { TEXT_SIZES, TEXT_LABELS, CB_MODES, CB_LABELS } from '../a11y.js';
import YourGames from './YourGames.jsx';
import PrivacySettings from './PrivacySettings.jsx';
import { ExportRows, IMPORT_ROW } from './DataTransfer.jsx';
import { SETTINGS_SECTIONS } from '../nav.js';
import SideMenu from '../SideMenu.jsx';
import { closedFor, toggleSection } from '../sideMenu.js';
import sidemenu from '../../electron/sidemenu.cjs';
import { backupSummary, chooseBackup, pinBackup } from '../backups.js';
import RestorePreview from '../RestorePreview.jsx';
import StoragePanel from '../StoragePanel.jsx';
import ResetsPanel from '../ResetsPanel.jsx';
import { summaryText } from '../storage.js';
import { errorLogText, report } from '../errorlog.js';
import { GALLERY_ROW, SECTION_LABELS, EXTRA_ROWS, searchHits, countBySection, jumpSection, settingsMenu } from '../settingsIndex.js';

const UPDATE_TEXT = {
  off: () => 'Automatic updates turn on once an update source is set up.',
  idle: () => 'Updates are checked automatically every few hours.',
  checking: () => 'Checking for updates…',
  current: () => 'You have the latest version.',
  downloading: (u) => `Downloading version ${u.version} in the background…`,
  ready: (u) => `Version ${u.version} is ready. It installs when you restart Atlas.`,
  error: () => 'Could not check for updates. Atlas will try again later.',
};

const ALIAS = { 'day-starts': 'resets' };
const { withClosed } = sidemenu;

// Ramme for alle Settings-sidene: sidehode med søk, samme sidemeny som spill og Insights, og tittelrad.
export function SettingsShell({ section, counts = {}, query = '', onQuery, closed = [], onToggle, children }) {
  return (
    <div className="page settings">
      <header className="page-head">
        <h1>Settings</h1>
        <input className="set-search" type="search" placeholder="Search settings" aria-label="Search settings" value={query} onChange={(e) => onQuery?.(e.target.value)} />
      </header>
      <div className="ws">
        <SideMenu menu={settingsMenu(counts)} current={section} label="Settings sections" closed={closed} onToggle={onToggle} />
        <div className="ws-body">
          <div className="ws-head"><h2>{SECTION_LABELS[section]}</h2></div>
          <div className="set-body">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default function Settings({ state, section = 'general', restore = false, storage = false, resets = false, toggleFavourite }) {
  const [query, setQuery] = useState('');
  const backups = state.backups || [];
  const [pick, setPick] = useState('');
  const [pathError, setPathError] = useState(null); // { id, text }: wrong game file picked (daily round)
  const { name: chosen, gone } = chooseBackup(backups, pick);
  // Fest backupen når forhåndsvisningen åpnes: «Save current data first» lager en ny kopi øverst i listen.
  useEffect(() => { if (restore && !pick && backups.length) setPick(pinBackup(backups, pick)); }, [restore, pick, backups]);
  const [errorList, setErrorList] = useState([]);
  useEffect(() => { window.atlas.errors?.().then((l) => setErrorList(Array.isArray(l) ? l : [])).catch(() => {}); }, [section]);
  const s = state.settings;
  // Åpner du Data, regnes feilene som sett: footeren går tilbake til «No new errors».
  useEffect(() => { if (section === 'data' && state.health?.newErrors > 0) window.atlas.setSetting('errorsSeenAt', Date.now()); }, [section, state.health?.newErrors]);
  // Samme validering som main bruker; ugyldige verdier sendes aldri.
  const set = (k, v) => { if (settingsLib.valid(k, v)) window.atlas.setSetting(k, v); };
  const disabled = new Set(s.disabledGames);

  // Alle rader med seksjon, tittel og søketekst. Hver rad finnes bare ett sted.
  const rows = [
    { id: 'account', section: 'general', title: 'Account', text: 'Sign in to sync play time and characters between devices. Coming soon.', node: (
      <div className="account">
        <div className="avatar">?</div>
        <div>
          <div className="set-title">Not signed in</div>
          <div className="set-text">Sign in to sync play time and characters between devices. Coming soon.</div>
        </div>
        <a className="btn" href="#/profile">Profile</a>
        <button className="btn" disabled>Sign in</button>
      </div>) },
    ...(loginSupported(state.app.platform) ? [
      { id: 'start-windows', section: 'general', title: 'Start with Windows', text: 'Atlas starts with Windows, so play time is recorded even before you open it.', control: (
        <Toggle label="Start with Windows" on={s.startWithWindows} onChange={(v) => set('startWithWindows', v)} />) },
      { id: 'start-minimised', section: 'general', title: 'Start minimised', text: 'When Atlas starts with Windows it opens in the tray with no window. Turn off to open the window too.', control: (
        <Toggle label="Start minimised" on={s.startMinimised} disabled={!s.startWithWindows} onChange={(v) => set('startMinimised', v)} />) },
    ] : []),
    { id: 'keep-running', section: 'general', title: 'Keep running in the tray', text: 'Closing the window keeps tracking in the background. Turn off to quit Atlas when the window closes.', control: (
      <Toggle label="Keep running in the tray" on={s.keepRunning} onChange={(v) => set('keepRunning', v)} />) },
    { id: 'start-page', section: 'general', title: 'Start page', text: 'Where Atlas opens: Home or one of your games.', control: (
      <select className="btn" aria-label="Start page" value={state.games.some((g) => g.id === s.startPage) ? s.startPage : 'home'} onChange={(e) => set('startPage', e.target.value)}>
        <option value="home">Home</option>
        {state.games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>) },
    { id: 'currency', section: 'general', title: 'Currency', text: 'Used on the Spending pages.', control: (
      <select className="btn" aria-label="Currency" value={s.currency} onChange={(e) => set('currency', e.target.value)}>
        {settingsLib.CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>) },
    { id: 'about', section: 'general', title: `Atlas ${state.app.version}`, text: `About and updates. ${UPDATE_TEXT[state.update.status]?.(state.update) ?? ''}`, label: <span className="set-game"><Logo size={22} />Atlas {state.app.version}</span>,
      detail: UPDATE_TEXT[state.update.status]?.(state.update) ?? '', control: state.update.status === 'ready' ? (
        <button className="btn primary" onClick={() => window.atlas.installUpdate()}>Restart to update</button>
      ) : (
        <button className="btn" disabled={['off', 'checking', 'downloading'].includes(state.update.status)} onClick={() => window.atlas.checkUpdate()}>Check for updates</button>) },

    { id: 'pause', section: 'tracking', title: 'Pause tracking', text: 'No new sessions are recorded while paused.', control: (
      <Toggle label="Pause tracking" on={s.paused} onChange={(v) => set('paused', v)} />) },
    { id: 'freshness', section: 'tracking', title: 'Data freshness', text: 'A number older than this shows as Getting old on Home. Daily numbers get old after one day.', control: (
      <select className="btn" aria-label="Data freshness" value={s.freshDays} onChange={(e) => set('freshDays', Number(e.target.value))}>
        {settingsLib.FRESH_CHOICES.map((n) => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'}</option>)}
      </select>) },
    { id: 'resets', section: 'games', title: 'Server and resets', text: 'When each game resets on your clock, which server it uses and when your day starts.', control: (
      <button className="btn" onClick={() => { location.hash = resets ? '#/settings/games' : '#/settings/games/resets'; }}>{resets ? 'Hide resets' : 'Show resets'}</button>) },

    { id: 'shortcuts', section: 'interface', title: 'Keyboard shortcuts', text: 'See every shortcut. You can also press ? anywhere.', control: (
      <button className="btn" onClick={() => window.dispatchEvent(new Event('atlas:shortcuts'))}>Show shortcuts</button>) },
    { id: 'design', section: 'interface', title: 'Design reference', text: 'Every shared button, control and colour in one place.', control: (
      <a className="btn" href="#/design">Open</a>) },
    { id: 'density', section: 'interface', title: 'Density', text: 'Comfortable has more room around things. Compact fits more on screen.', control: (
      <div className="seg small" role="group" aria-label="Density">
        {['comfortable', 'compact'].map((d) => (
          <button key={d} className={s.density === d ? 'on' : ''} aria-pressed={s.density === d} onClick={() => set('density', d)}>{d === 'compact' ? 'Compact' : 'Comfortable'}</button>
        ))}
      </div>) },
    { id: 'text-size', section: 'interface', title: 'Text size', text: 'Scales all text and spacing.', control: (
      <div className="seg small" role="group" aria-label="Text size">
        {TEXT_SIZES.map((d) => <button key={d} className={s.textSize === d ? 'on' : ''} aria-pressed={s.textSize === d} onClick={() => set('textSize', d)}>{TEXT_LABELS[d]}</button>)}
      </div>) },
    { id: 'high-contrast', section: 'interface', title: 'High contrast', text: 'Brighter text and borders, same layout.', control: (
      <Toggle label="High contrast" on={s.highContrast} onChange={(v) => set('highContrast', v)} />) },
    { id: 'colour-blind', section: 'interface', title: 'Colour-blind safe charts', text: 'Game colours get a second cue: letters and patterns.', control: (
      <div className="seg small" role="group" aria-label="Colour-blind safe charts">
        {CB_MODES.map((d) => <button key={d} className={s.colourBlind === d ? 'on' : ''} aria-pressed={s.colourBlind === d} onClick={() => set('colourBlind', d)}>{CB_LABELS[d]}</button>)}
      </div>) },

    ...state.games.map((g) => ({ id: `track-${g.id}`, section: 'games', title: g.name, text: g.processes.join(' · '), label: <span className="set-game"><img src={g.icon} alt="" />{g.name}</span>, control: (
      <Toggle label={`Track ${g.name}`} on={!disabled.has(g.id)}
        onChange={(v) => set('disabledGames', v ? s.disabledGames.filter((x) => x !== g.id) : [...s.disabledGames, g.id])} />) })),
    ...(toggleFavourite ? state.games.map((g) => ({ id: `fav-${g.id}`, section: 'games', title: `Favourite: ${g.name}`, text: 'Favourite games come first in the left rail.', label: <span className="set-game"><img src={g.icon} alt="" />{g.name} <span className="muted">favourite</span></span>, control: (
      <Toggle label={`Favourite ${g.name}`} on={(state.pins?.favourites || []).includes(g.id)} onChange={() => toggleFavourite(g.id)} />) })) : []),
    ...state.games.filter((g) => g.checklist).map((g) => ({ id: `path-${g.id}`, section: 'games', title: `Game file: ${g.name}`, label: <span className="set-game"><img src={g.icon} alt="" />{g.name} <span className="muted">game file</span></span>,
      text: (pathError?.id === g.id && pathError.text) || s.gamePaths[g.id] || `Unknown. Needed to start ${shortGame(g)} from the daily round.`, control: (
      <span className="set-buttons">
        <button className="btn small" onClick={async () => setPathError({ id: g.id, text: (await window.atlas.pickGamePath(g.id))?.error || '' })}>Set game file</button>
        {s.gamePaths[g.id] && <button className="btn ghost small" onClick={() => set('gamePaths', Object.fromEntries(Object.entries(s.gamePaths).filter(([k]) => k !== g.id)))}>Clear</button>}
      </span>) })),
    scanRow(state, (v) => set('scanner', v)),

    { ...GALLERY_ROW, text: 'Not available yet. ' + GALLERY_ROW.text, control: (
      <Toggle label={GALLERY_ROW.title} on={s.autoShots} disabled={!s.autoShots} onChange={v => set('autoShots', v)} />) },

    { id: 'demo', section: 'data', title: 'Show demo data', text: 'Sample sessions so you can see the statistics before you have played. Never saved, never mixed with your own data.', control: (
      <Toggle label="Show demo data" on={s.demo} onChange={(v) => set('demo', v)} />) },
    ...ExportRows({ state }),
    IMPORT_ROW,
    { id: 'backups', section: 'data', title: 'Backups', text: backupSummary(backups, state.app.recovered), control: (
      <span className="set-buttons">
        <button className="btn" onClick={() => window.atlas.backupNow()}>Back up now</button>
        <button className="btn" onClick={() => window.atlas.openBackupsFolder()}>Open</button>
      </span>) },
    { id: 'restore', section: 'data', title: 'Restore a backup', text: 'Compare a backup with your data before restoring. Nothing is written until you confirm.', control: (
      <span className="set-buttons">
        <BackupPick backups={backups} chosen={chosen} gone={gone} onPick={setPick} />
        <button className="btn" disabled={!chosen} onClick={() => { location.hash = '#/settings/data/restore'; }}>Preview restore</button>
      </span>) },
    { id: 'folder', section: 'data', title: 'Data folder', text: state.app.data, control: (
      <button className="btn" onClick={() => window.atlas.openDataFolder()}>Open</button>) },
    { id: 'storage', section: 'data', title: 'Atlas storage', text: summaryText(), control: (
      <button className="btn" onClick={() => { location.hash = storage ? '#/settings/data' : '#/settings/data/storage'; }}>{storage ? 'Hide storage' : 'Show storage'}</button>) },
    { id: 'delete', section: 'data', title: 'Delete play history', text: 'Removes all recorded sessions. Asks before deleting.', control: (
      <button className="btn danger" disabled={!state.realSessions} onClick={() => window.atlas.clearHistory()}>Delete</button>) },
    { id: 'errors', section: 'data', title: 'Error log', text: errorLogText(errorList), control: (
      <span className="set-buttons">
        <button className="btn" disabled={!errorList.length} onClick={() => navigator.clipboard.writeText(report(errorList))}>Copy</button>
        <button className="btn" disabled={!errorList.length} onClick={() => window.atlas.clearErrors().then(() => setErrorList([]))}>Clear</button>
      </span>) },
    ...EXTRA_ROWS,
  ];

  // Ikke memoisert: en memo på id og tekst ga gamle kontroller når bare verdien endret seg.
  const hits = searchHits(rows, query, ALIAS);
  const searching = query.trim() !== '';
  const counts = countBySection(searching ? hits : []);
  const closed = closedFor(s.menuClosed, 'settings');
  const toggleMenu = (key) => {
    const next = withClosed(s.menuClosed, 'settings', toggleSection(settingsMenu(), closed, key));
    if (next) window.atlas.setSetting('menuClosed', next);
  };
  const shown = hits.filter((r) => r.section === section && r.id !== 'add-game' && r.id !== 'find-installed' && r.id !== 'tracking-rules');
  const trackingRules = section === 'tracking' && (!searching || hits.some((r) => r.id === 'tracking-rules'));
  const saveRules = (saved, draft) => { for (const k of ['mergeGap', 'minSession', 'idleTimeout']) if (saved[k] !== draft[k]) set(k, draft[k]); };
  const yourGames = section === 'games' && (!searching || hits.some((r) => r.id === 'add-game' || r.id === 'find-installed'));

  // Søk hopper til første seksjon med treff (blir hvis den nåværende har treff).
  useEffect(() => {
    if (!searching) return;
    const to = jumpSection(hits, section, SETTINGS_SECTIONS);
    if (to !== section) location.hash = `#/settings/${to}`;
  }, [query]);

  return (
    <SettingsShell section={section} counts={counts} query={query} onQuery={setQuery} closed={closed} onToggle={toggleMenu}>
      {yourGames && <YourGames state={state} />}
      {section === 'notifications' && (!searching || shown.length > 0) ? (
        <NotificationSettings state={state} embedded />
      ) : section === 'privacy' && (!searching || shown.length > 0) ? (
        <PrivacySettings state={state} />
      ) : (shown.length > 0 || !(yourGames || trackingRules)) && (
        <section className="widget">
          {shown.length === 0 && <div className="set-text">{searching ? `Nothing in ${SECTION_LABELS[section]} matches "${query.trim()}".` : 'Nothing here yet.'}</div>}
          {shown.map((r) => r.node ? <div key={r.id} className="set-row set-single">{r.node}</div> : (
            <Fragment key={r.id}>
              <Row title={r.label || r.title} text={r.detail ?? r.text}>{r.control}</Row>
              {r.id === 'restore' && restore && gone && <div className="empty"><span>The backup you were previewing is no longer available.</span><span className="muted">Atlas removes the oldest copies. Choose another backup. Nothing was changed.</span></div>}
              {r.id === 'restore' && restore && chosen && <RestorePreview name={chosen} games={state.games} onCancel={() => { location.hash = '#/settings/data'; }} />}
              {r.id === 'resets' && resets && <ResetsPanel state={state} onClose={() => { location.hash = '#/settings/games'; }} />}
              {r.id === 'storage' && storage && <StoragePanel onPreview={(name) => { setPick(name); location.hash = '#/settings/data/restore'; }} onClose={() => { location.hash = '#/settings/data'; }} />}
            </Fragment>
          ))}
        </section>
      )}
      {trackingRules ? <TrackingRules games={state.games} settings={s} onSave={saveRules} /> : null}
      {section === 'interface' && !searching ? <A11yPreview games={state.games} settings={s} /> : null}
    </SettingsShell>
  );
}

