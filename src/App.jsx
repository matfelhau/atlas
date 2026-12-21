import ErrorBoundary from './ErrorBoundary.jsx';
import { barTitle, bannerGone } from './barTitle.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HomeView as Home, useHomeLayout } from './pages/Home.jsx';
import Game from './pages/Game.jsx';
import Settings from './pages/Settings.jsx';
import Achievements from './pages/Achievements.jsx';
import Profile from './pages/Profile.jsx';
import Insights from './pages/Insights.jsx';
import DesignReference from './pages/DesignReference.jsx';
import Logo from './Logo.jsx';
import TopBar from './TopBar.jsx';
import UpdateBar from './UpdateBar.jsx';
import Footer from './Footer.jsx';
import { items as footerItems } from './footerStatus.js';
import WhatsNew from './pages/WhatsNew.jsx';
import TrayPanel from './TrayPanel.jsx';
import { parseRoute, isTrayRoute, railActive, settingsPage, settingsRestore, settingsStorage, settingsResets, startRoute, legacyRedirect } from './nav.js';
import { characterGroups, gameModule, features } from './games/index.js';
import ShortcutsOverlay from './ShortcutsOverlay.jsx';
import ContextMenu, { openMenu } from './ContextMenu.jsx';
import { gameMenu } from './contextmenu.js';
import { menuFor } from './workspace.js';
import { readProfile, profileView } from './profile.js';
import Loadouts from '../electron/loadouts.cjs';
import { applyObtained } from './collection.js';
import { applyTargets } from './targets.js';
import { applyEvents } from './events.js';
import { pullsAfterSave } from './pulls.js';
import { applyJournal } from './journal.js';
import { applyVersionNote } from './versionDiary.js';
import { savingsAfterSave, savingsAfterPulls } from './savings.js';
import { applySpending } from './spending.js';
import { applyGoals } from './goals.js';
import { applyResolutions } from './resolutions.js';
import { applyToggle } from './weeklyBosses.js';
import { setCount as applyBagCount } from './bag.js';
import { createTargetSync } from './firstClear.js';
import { applyRun as applyEndgameRun } from './endgame.js';
import { createDexSync } from './dexSync.js';
import { createGearSync } from './gear.js';
import { editCharNotes } from './charNotes.js';
import { applyPlayed } from './played.js';
import { dayKey, setDayStart } from './time.js';
import { applyShelf, railGames } from './shelf.js';
import { applyWelcome } from './welcome.js';
import { applyCheck } from './checklist.js';
import { applySessionPlan, stampCheck } from './sessionPlan.js';
import { applyHomeJournal } from './homeJournal.js';
import { applyTick } from './updateDay.js';
import { applyBoard } from './livestream.js';
import { createSeasonSync } from './seasonSync.js';
import { applyStamina } from './stamina.js';
import { applyCooldown } from './cooldowns.js';
import { changePass } from './passes.js';
import { applyCheckin } from './checkin.js';
import { applyProfile } from './profile.js';
import { applyTokens } from './a11y.js';
import { ColourBlindContext } from './a11yContext.js';
import { applyPins, visitFromHash, togglePin, toggleFavouriteGame, isFavouriteGame } from './pins.js';
import { wishlistAfterEdit } from './wishlistSync.js';
import { useDoNowDetails } from './useDoNowDetails.js';
import { waitingByGame } from './waiting.js';

function useRoute() {
  const read = () => parseRoute(location.hash);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

// Henter lagret tilstand ved oppstart, når en økt starter/slutter og når vinduet får fokus.
function useAtlas() {
  const [state, setState] = useState(null);
  useEffect(() => {
    const load = () => window.atlas.state().then(setState);
    load();
    const off = window.atlas.onState(setState);
    window.addEventListener('focus', load);
    return () => { off(); window.removeEventListener('focus', load); };
  }, []);
  return [state, setState];
}

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />
  </svg>
);

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
);

const GearIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

export default function App() {
  const route = useRoute();
  const [state, setState] = useAtlas();
  // Keep unacknowledged Home writes across the keyed route boundary, local to this App.
  const layoutSync = useHomeLayout(state?.settings?.homeLayout);
  const [scrolled, setScrolled] = useState(false);
  const started = useRef(false);
  const seasonSave = useRef(null);
  // Startside: bare ved oppstart, og bare når Atlas åpnes uten en egen rute.
  useEffect(() => {
    if (!state || started.current) return;
    started.current = true;
    if (isTrayRoute(location.hash) || parseRoute(location.hash).length) return;
    const to = startRoute(state.settings.startPage, state.games.map((g) => g.id));
    if (to) location.hash = to;
  }, [state]);
  // Tilgjengelighet: tekststørrelse og høy kontrast som variabler på roten.
  const { textSize, highContrast } = state?.settings || {};
  useEffect(() => { applyTokens(document.documentElement, { textSize, highContrast }); }, [textSize, highContrast]);
  // Husk siden som vises (nylig besøkt). Bruker nyeste state via ref, så effekten bare går ved ruteskifte.
  const dexSave = useRef(null);
  const latest = useRef(state);
  latest.current = state;
  const [saveTarget] = useState(() => createTargetSync((id, value) => window.atlas.setEndgameTarget(id, value), setState));
  const [saveGear] = useState(() => createGearSync((gameId, value) => window.atlas.setGear(gameId, value), setState));
  const hash = route.join('/');
  const mainRef = useRef(null);
  const [gone, setGone] = useState(false);
  const lastGone = useRef(false);
  const measure = useCallback(() => {
    const main = mainRef.current;
    const banner = main?.querySelector('.banner');
    const next = !!banner && bannerGone({
      bannerBottom: banner.getBoundingClientRect().bottom,
      barBottom: document.querySelector('.titlebar')?.getBoundingClientRect().bottom,
      mainTop: main.getBoundingClientRect().top,
    });
    if (next !== lastGone.current) {
      lastGone.current = next;
      setGone(next);
    }
  }, []);
  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    measure();
    window.addEventListener('resize', measure);
    // The update bar can appear or be dismissed without a window resize.
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [hash, !!state, measure]);
  // Gamle toppnivå-ruter (#/collection, #/pulls, #/compare ...) flyttes til ny plass.
  const redirect = state ? legacyRedirect(route, state.games, (g) => characterGroups([g]).length > 0) : null;
  useEffect(() => { if (redirect) location.replace(redirect); }, [redirect]);
  // Side menu values (spec 167): nothing ticks. The clock is read again on focus, navigation and new state.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setNow(Date.now()); }, [hash, state]);
  useEffect(() => {
    const read = () => setNow(Date.now());
    window.addEventListener('focus', read);
    return () => window.removeEventListener('focus', read);
  }, []);
  const details = useDoNowDetails(state);
  useEffect(() => {
    const st = latest.current;
    if (!st) return;
    const next = visitFromHash(st.pins, location.hash, Date.now(), st.games);
    if (next.recents === st.pins?.recents) return;
    setState((cur) => cur && { ...cur, pins: next });
    window.atlas.setPins(next);
  }, [hash, !!state]);
  if (!state) return <div className="app" />;
  setDayStart(state.settings.dayRollover); // play-time days start at this hour (spec 194); game resets are not moved
  if (isTrayRoute(location.hash)) return <TrayPanel state={state} setState={setState} />;

  const [page, id, tab, extra, sub] = route;
  const running = new Set(state.playing || []);
  const active = railActive(route, state.games.map((g) => g.id));
  const me = profileView(readProfile(state.profile), state.games, gameModule);
  const game = page === 'game' ? state.games.find((g) => g.id === id) : null;
  const waiting = game ? waitingByGame(state, Object.fromEntries(state.games.map((g) => [g.id, gameModule(g.id)])), now, details) : null;

  const setOwned = window.atlas.setOwned;

  const setWishlist = (gameId, ids, picked) => {
    const edit = wishlistAfterEdit(latest.current || state, gameId, ids, picked);
    latest.current = edit.state; // to raske valg før neste render bygger på hverandre
    setState(edit.state);
    window.atlas.setWishlist(gameId, ids, edit.shownDemo, edit.delta);
  };

  const setPlan = (gameId, items) => {
    setState({ ...state, plan: { ...state.plan, [gameId]: items } });
    window.atlas.setPlan(gameId, items);
  };
  const setObtained = (gameId, charId, values) => {
    const obtained = applyObtained(state.obtained, state.games.map((g) => g.id), gameId, charId, values);
    if (!obtained) return;
    setState({ ...state, obtained });
    window.atlas.setObtained(gameId, charId, values);
  };
  const setPulls = (gameId, value, typed) => {
    const isDemo = (state.pullsDemo || []).includes(gameId);
    const pulls = pullsAfterSave(state.pulls, state.games, gameId, value, isDemo, typed);
    if (!pulls) return;
    setState({ ...state, pulls, pullsDemo: (state.pullsDemo || []).filter((id) => id !== gameId), savings: savingsAfterPulls(state.savings, pulls, gameId) });
    window.atlas.setPulls(gameId, value, typed);
  };
  // Korrigert spilletid: main lagrer og sender ny state (øktene er kuttet der), så ingen lokal oppdatering her.
  const setAway = (gameId, start, ranges) => window.atlas.setAway(gameId, start, ranges);
  const setJournal = (gameId, start, value) => {
    const journal = applyJournal(state.journal, state.games, state.sessions, gameId, start, value);
    if (!journal) return;
    setState({ ...state, journal });
    window.atlas.setJournal(gameId, start, value);
  };
  const setVersionNote = (gameId, version, value) => {
    const versionNotes = applyVersionNote(state.versionNotes, state.games, gameId, version, value);
    if (!versionNotes) return;
    setState({ ...state, versionNotes });
    window.atlas.setVersionNote(gameId, version, value);
  };
  const setSavings = (gameId, value) => {
    // Same strip as main: a save from the demo reserve drops it, as a reload would.
    const savings = savingsAfterSave(state.savings, state.games, gameId, value);
    if (!savings) return;
    setState({ ...state, savings });
    window.atlas.setSavings(gameId, value);
  };
  const setSpending = (gameId, value) => {
    const spending = applySpending(state.spending, state.games, gameId, value);
    if (!spending) return;
    setState({ ...state, spending });
    window.atlas.setSpending(gameId, value);
  };
  const setResolutions = (year, list) => {
    const resolutions = applyResolutions(state.resolutions, state.games, year, list);
    if (!resolutions) return;
    setState({ ...state, resolutions });
    window.atlas.setResolutions(year, list);
  };
  const setGoals = (gameId, list) => {
    const goals = applyGoals(state.goals, state.games, gameId, list);
    if (!goals) return;
    setState({ ...state, goals });
    window.atlas.setGoals(gameId, list);
  };
  const toggleBoss = (gameId, bossId) => {
    const weeklyBosses = applyToggle(state.weeklyBosses, state.games, gameId, bossId, Date.now());
    if (!weeklyBosses) return;
    setState({ ...state, weeklyBosses });
    window.atlas.weeklyBosses.toggle(gameId, bossId);
  };
  const setTeams = (gameId, teams) => {
    setState({ ...state, teams: { ...state.teams, [gameId]: teams } });
    window.atlas.setTeams(gameId, teams);
  };
  const applyLoadout = Loadouts.applyLoadout;
  const setLoadout = (gameId, slot, value) => {
    const loadouts = applyLoadout(state.loadouts, state.games.map((g) => g.id), gameId, slot, value);
    if (!loadouts) return;
    setState({ ...state, loadouts });
    window.atlas.setLoadout(gameId, slot, value);
  };
  const setEvents = (gameId, value) => {
    const events = applyEvents(state.events, state.games.map((g) => g.id), gameId, value);
    if (events) setState({ ...state, events });
    window.atlas.setEvents(gameId, value);
  };
  const setCheck = (gameId, itemId, checked) => {
    const next = applyCheck(state.checklist, state.games, gameId, itemId, checked, Date.now());
    if (next) setState({ ...state, checklist: next, sessionPlan: stampCheck(state.sessionPlan, state.games, gameId, itemId, checked, Date.now()) });
    window.atlas.setCheck(gameId, itemId, checked);
  };
  const setHomeJournal = (gameId, list) => {
    const homeJournal = applyHomeJournal(state.homeJournal, state.games, gameId, list);
    if (!homeJournal) return;
    setState({ ...state, homeJournal });
    window.atlas.setHomeJournal(gameId, list);
  };
  const setSessionPlan = (gameId, value) => {
    const sessionPlan = applySessionPlan(state.sessionPlan, state.games, gameId, value);
    if (!sessionPlan) return;
    setState({ ...state, sessionPlan });
    window.atlas.setSessionPlan(gameId, value);
  };
  const setLivestream = (gameId, version, board) => {
    const next = applyBoard(state.livestream, state.games, gameId, version, board);
    if (next) setState({ ...state, livestream: next, livestreamDemo: (state.livestreamDemo || []).filter((g) => g !== gameId) });
    window.atlas.setLivestream(gameId, version, board);
  };
  // The page sends one operation (tick, remove, add, edit); main applies it to the stored board and answers with the saved board,
  // and only the newest reply is shown (src/seasonSync.js). Resolves to true only when main saved it.
  if (!seasonSave.current) seasonSave.current = createSeasonSync((gameId, op) => window.atlas.changeSeasonBoard(gameId, op), (gameId, board) => setState((st) => ({ ...st, seasonBoard: { ...st.seasonBoard, [gameId]: board } })));
  const setSeasonBoard = (gameId, op) => seasonSave.current(gameId, op);
  const setUpdateDay = (gameId, version, itemId, done) => {
    const next = applyTick(state.updateDay, state.games, gameId, version, itemId, done);
    if (next) setState({ ...state, updateDay: next });
    window.atlas.setUpdateDay(gameId, version, itemId, done);
  };
  const setStamina = (gameId, value) => {
    const stamina = applyStamina(state.stamina, state.games, gameId, value);
    if (!stamina) return;
    setState({ ...state, stamina, staminaDemo: (state.staminaDemo || []).filter((x) => x !== gameId) });
    window.atlas.setStamina(gameId, value);
  };
  const setPass = async (gameId, passId, change) => {
    const next = changePass(state.passes, !!state.passesDemo?.length, state.games, gameId, passId, change, Date.now());
    if (!next) return;
    setState({ ...state, passes: next.passes, passesDemo: next.demo ? Object.keys(next.passes) : [] });
    // The main process may have crossed the reset since this render.
    if (!await window.atlas.setPass(gameId, passId, change)) setState(await window.atlas.state());
  };
  // Daily check-in: demo-dager vises til brukeren markerer en dag; da lagres bare den ekte dagen (main regner ut dagsnøkkelen).
  const setCheckin = (gameId, done) => {
    const checkin = applyCheckin(state.checkinDemo?.length ? {} : state.checkin, state.games, gameId, done, Date.now());
    if (!checkin) return;
    setState({ ...state, checkin, checkinDemo: [] });
    window.atlas.setCheckin(gameId, done);
  };
  // Cooldowns: demo-avlesninger vises til brukeren trykker en knapp; da lagres bare den ekte avlesningen og demo skjules for spillet.
  const setCooldown = (gameId, id, action) => {
    // Removing a sample affects only the visible list, never the stored timers.
    if (state.cooldownsDemo?.includes(gameId) && action?.remove !== undefined) {
      const cooldowns = applyCooldown(state.cooldowns, state.games, gameId, id, action, Date.now());
      if (cooldowns) setState({ ...state, cooldowns });
      return;
    }
    const base = state.cooldownsDemo?.includes(gameId) ? { ...state.cooldowns, [gameId]: {} } : state.cooldowns;
    const cooldowns = applyCooldown(base, state.games, gameId, id, action, Date.now());
    if (!cooldowns) return;
    setState({ ...state, cooldowns, cooldownsDemo: (state.cooldownsDemo || []).filter((x) => x !== gameId) });
    window.atlas.setCooldown(gameId, id, action);
  };
  const setProfile = (value) => {
    const profile = applyProfile(state.profile, state.games, state.owned, value);
    if (!profile) return;
    setState({ ...state, profile });
    window.atlas.setProfile(value);
  };
  const setPins = (value) => {
    const pins = applyPins(state.pins, state.games, value);
    if (!pins) return;
    setState({ ...state, pins });
    window.atlas.setPins(pins);
  };
  const setCharNote = (gameId, value) => {
    const now = Date.now();
    const sample = state.charNotesDemo === gameId;
    setState(prev => editCharNotes(prev, gameId, value, now, sample));
    if (!sample) window.atlas.setCharNote(gameId, value);
  };
  const setGear = (gameId, value, source) => saveGear(latest.current, gameId, value, source);
  const setBag = (gameId, id, value) => {
    const bag = applyBagCount(state.bag, state.games.map((g) => g.id), gameId, id, value);
    if (!bag) return;
    setState({ ...state, bag });
    window.atlas.setBag(gameId, id, value);
  };
  const setTarget = (gameId, value) => saveTarget(latest.current, gameId, value);
  const setEndgameRun = (gameId, value) => {
    const endgameLog = applyEndgameRun(state.endgameLog, state.games.map((g) => g.id), gameId, value);
    if (!endgameLog) return;
    setState({ ...state, endgameLog });
    if (!state.endgameLogDemo?.includes(gameId)) window.atlas.setEndgameRun(gameId, value);
  };
  const resolveDaily = (gameId, kind, use) => { window.atlas.dailyReadResolve(gameId, kind, use); };
  // Resolves to true only when the main process saved the count. The page shows the table main answers with (src/dexSync.js), never a count built from its own copy.
  if (!dexSave.current) dexSave.current = createDexSync((gameId, value) => window.atlas.setDex(gameId, value), (dex) => setState((st) => ({ ...st, dex, dexDemo: false })));
  const setDex = (gameId, value) => dexSave.current(gameId, value);
  const setPlayed = (gameId, value) => {
    const played = applyPlayed(state.played, state.games, gameId, value, dayKey(Date.now()));
    if (!played) return;
    setState({ ...state, played });
    window.atlas.setPlayed(gameId, value);
  };
  const setShelf = (gameId, value) => {
    const shelf = applyShelf(state.shelf, state.games, gameId, value, Date.now());
    if (!shelf) return;
    setState({ ...state, shelf });
    window.atlas.setShelf(gameId, value);
  };
  const setWelcome = (gameId, at) => {
    const welcome = applyWelcome(state.welcome, state.games, gameId, at, Date.now());
    if (!welcome) return;
    setState({ ...state, welcome });
    window.atlas.setWelcome(gameId, at);
  };
  const setTargets = (gameId, charId, targets) => {
    const next = applyTargets(state.targets, gameId, charId, targets);
    if (next) setState({ ...state, targets: next });
    window.atlas.setTargets(gameId, charId, targets);
  };

  const setNote = (day, text) => {
    const notes = { ...state.notes };
    const clean = text.trim().slice(0, 200);
    if (clean) notes[day] = clean;
    else delete notes[day];
    setState({ ...state, notes });
    window.atlas.setNote(day, text);
  };

  return (
    <ColourBlindContext.Provider value={state.settings.colourBlind}>
    <div className={state.settings.density === 'compact' ? 'app compact' : 'app'}>
      <nav className="rail">
        <a href="#/" className="logo" title="Atlas"><Logo /></a>
        <a href="#/" className={active === 'home' ? 'on' : ''} title="Home"><HomeIcon /></a>
        <div className="rail-sep" />
        {railGames(state.games, state.shelf, state.sessions, state.pins?.favourites, state.playing, game?.id ?? null, Date.now()).map((g) => (
          <a key={g.id} href={`#/game/${g.id}`} className={[active === g.id ? 'on' : '', running.has(g.id) ? 'running' : ''].join(' ').trim()} title={running.has(g.id) ? `${g.name} (running)` : g.name}
            onContextMenu={(e) => openMenu(e, gameMenu({ game: g, menu: menuFor(g, features(g)), favourite: isFavouriteGame(state.pins, g.id) }), (it) => { if (it.id === 'favourite') setPins(toggleFavouriteGame(state.pins, g.id)); })}>
            <img src={g.icon} alt="" />
          </a>
        ))}
        {/* Ingen egen "legg til spill"-flyt finnes ennå: lenker til spilllista i Settings. */}
        <a href="#/settings/games" title="Add game"><PlusIcon /></a>
        <div className="rail-fill" />
        <a href="#/profile" className={active === 'profile' ? 'on' : ''} title={me.name}>
          {me.avatar ? <img className="rail-avatar" src={me.avatar.icon || me.avatar.remote} alt="" /> : <span className="avatar rail-initial">{me.name[0].toUpperCase()}</span>}
        </a>
        <a href="#/settings" className={page === 'settings' ? 'on' : ''} title="Settings"><GearIcon /></a>
      </nav>
      <TopBar state={state} scrolled={scrolled} title={gone && game ? barTitle(game, features(game), [tab || 'overview', extra || '', sub || '']) : null} setInbox={(inbox) => setState({ ...state, inbox })} />
      <UpdateBar update={state.update} />
      <main ref={mainRef} className="main" onScroll={(e) => { setScrolled(e.currentTarget.scrollTop > 0); measure(); }}>
        <ErrorBoundary key={hash}>
        {page === 'settings' ? (
          <Settings state={state} section={settingsPage(route)} restore={settingsRestore(route)} storage={settingsStorage(route)} resets={settingsResets(route)} toggleFavourite={(id) => setPins(toggleFavouriteGame(state.pins, id))} />
        ) : game ? (
          <Game key={game.id} game={game} tab={tab || 'overview'} item={extra || ''} sub={sub || ''} state={state} setOwned={setOwned} setRank={window.atlas.setRank} setObtained={setObtained} setWishlist={setWishlist} setTeams={setTeams} setLoadout={setLoadout} setTargets={setTargets} setGear={setGear} setCharNote={setCharNote} setBag={setBag} setEndgameRun={setEndgameRun} setTarget={setTarget} resolveDaily={resolveDaily} setDex={setDex} setPlan={setPlan} setSavings={setSavings} setSpending={setSpending} setGoals={setGoals} toggleBoss={toggleBoss} setJournal={setJournal} setAway={setAway} setPulls={setPulls} setUpdateDay={setUpdateDay} setLivestream={setLivestream} setSeasonBoard={setSeasonBoard} setSessionPlan={setSessionPlan} setHomeJournal={setHomeJournal} setCheck={setCheck} setCooldown={setCooldown} togglePin={(gid, cid) => setPins(togglePin(state.pins, gid, cid))} waiting={waiting} now={now} />
        ) : page === 'insights' ? (
          <Insights state={state} route={route} setPulls={setPulls} setResolutions={setResolutions} />
        ) : page === 'records' ? (
          <Achievements state={state} view={route[1] || ''} setPlayed={setPlayed} />
        ) : page === 'whats-new' ? (
          <WhatsNew state={state} version={id || ''} onSeen={(key) => { if (key && state.settings.whatsNewSeen !== key) window.atlas.setSetting('whatsNewSeen', key); }} />
        ) : page === 'design' ? (
          <DesignReference />
        ) : page === 'profile' ? (
          <Profile state={state} setProfile={setProfile} />
        ) : (
          <Home state={state} route={route} layoutSync={layoutSync} toggleFavourite={(id) => setPins(toggleFavouriteGame(state.pins, id))} clearRecents={() => setPins({ ...state.pins, recents: [] })} setVersionNote={setVersionNote} setNote={setNote} setEvents={setEvents} setCheck={setCheck} setStamina={setStamina} setPass={setPass} setCheckin={setCheckin} setShelf={setShelf} setWelcome={setWelcome} />
        )}
        </ErrorBoundary>
      </main>
      <Footer version={state.app?.version} update={state.update} status={footerItems(state)} seen={state.settings.whatsNewSeen} active={page === 'whats-new'} />
      <ShortcutsOverlay />
      <ContextMenu />
    </div>
    </ColourBlindContext.Provider>
  );
}
