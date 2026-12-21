import { rows as passRows, MAX_LEFT } from '../passes.js';
import TimeOff from '../TimeOff.jsx';
import { restDays } from '../breaks.js';
import { uiDate as fmt, shortGame } from '../labels.js';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  stats, hours, duration, ago, startOfDay, week, streak, streakStrip, records, wrapped, gameEvents, resetEvents, eventTitle, clock, dayKey, periodFrom, DAY,
} from '../time.js';
import StackChart, { Legend } from '../StackChart.jsx';
import Calendar from '../Calendar.jsx';
import EventRewards from './EventRewards.jsx';
import Lanes from './Lanes.jsx';
import VersionDiary from '../VersionDiary.jsx';
import TodayList from '../TodayList.jsx';
import StaminaStrip from '../StaminaStrip.jsx';
import BusyDay from '../BusyDay.jsx';
import { Toggle } from '../settingsParts.jsx';
import { busyDay, isOn } from '../busyDay.js';
import { wishEvents } from '../banners.js';
import { characterNames, gameModule, pullRates } from '../games/index.js';
import { rows as checkinRows } from '../checkin.js';
import { format as whenText } from '../stamina.js';
import { gameOrder, gameRows, orderPending, shownGames, todayCards, weekGameCols, widgetState, slimHint } from '../home.js';
import SlimWidget from '../SlimWidget.jsx';
import { crossGame, runway, runwayText } from '../savings.js';
import { sinceLast, next24Key, streakWarnings, comingList, soonMoreText } from '../today.js';
import { homeView, HOME_LINKS } from '../nav.js';
import { pinnedItems, recentItems } from '../pins.js';
import { pinsEnv, charHref } from '../pinsEnv.js';
import Shelf from '../Shelf.jsx';
import WelcomeBack from '../WelcomeBack.jsx';
import { filterComing } from '../shelf.js';
import NextCycle from './NextCycle.jsx';
import LayoutArea from '../LayoutArea.jsx';
import { valueState } from '../missing.js';
import { StatValue } from '../Missing.jsx';
import WhenYouPlay from '../WhenYouPlay.jsx';
import FreshnessWidget from '../FreshnessWidget.jsx';
import { fromSettings, toSettings, defaultLayout, isDefault, startDraft, draftLayout, hideWidget } from '../layout.js';

const shortDate = (t) => fmt(t, { day: 'numeric', month: 'short' });
const STRIP = 30;
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function TodayShelf({ cards }) {
  const row = useRef(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const edges = () => {
      el.toggleAttribute('data-left', el.scrollLeft > 1);
      el.toggleAttribute('data-right', el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
    };
    edges();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(edges) : null;
    observer?.observe(el);
    el.addEventListener('scroll', edges);
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', edges);
    };
  }, [cards.length]);
  if (!cards.length) return null;
  return (
    <div ref={row} className="today-shelf">
      {cards.map(({ game, ms }) => {
        const time = ms === null ? null : duration(ms);
        const focus = game.art && game.focus;
        return (
          <a key={game.id} className="game-row" href={`#/game/${game.id}`}
            aria-label={`${game.name}, ${time ? time + ' played' : 'play time unknown'}`}>
            <span className={focus ? 'game-thumb full' : 'game-thumb'}>
              {game.art ? <img src={game.art} alt="" style={focus ? { objectPosition: focus, transformOrigin: focus } : undefined} />
                : game.icon ? <img src={game.icon} alt="" /> : shortGame(game)}
            </span>
            <span className="game-meta">
              <span className="label">{shortGame(game)}</span>
              <span className="num">{time ?? <span className="muted" aria-label="Unknown">—</span>}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

// Game cards on Home › Week (spec 221): the column count follows the number of games.
export function WeekGames({ rows, days: d, max }) {
  if (!rows.length) return null;
  return (
    <div className={`games compact cols-${weekGameCols(rows.length)}`}>
      {rows.map(({ g, s }) => (
        <a key={g.id} className="game-row" href={`#/game/${g.id}`} style={{ '--accent': g.accent }}>
          <span className={g.focus ? 'game-thumb full' : 'game-thumb'}><img src={g.art} alt="" style={g.focus ? { objectPosition: g.focus, transformOrigin: g.focus } : undefined} /></span>
          <div className="game-info">
            <div className="game-meta">
              <span className="game-name">{g.name}</span>
              {s.last && <span className="muted">{ago(s.last)}</span>}
            </div>
            <div className="game-meta">
              <span>{s.total ? <><b>{hours(s.total)}</b> played</> : <span className="muted">No sessions yet</span>}</span>
              <span className="muted week-txt">{s.week ? `${hours(s.week)} last 7 days` : ''}</span>
            </div>
            <div className="mini" title="This week">
              {d.map((day) => {
                const ms = day.by[g.id] || 0;
                return <i key={day.day} className={ms ? (day.now ? 'now' : '') : 'zero'} style={ms ? { height: `${Math.max(12, (ms / max) * 100)}%` } : undefined} />;
              })}
            </div>
          </div>
        </a>
      ))}
    </div>
  );
}

// Hide and Done write the whole setting. Compose even clicks in the same render,
// and keep each edited tab until its own latest write is echoed by main.
export function useHomeLayout(stored) {
  const [pending, setPending] = useState({});
  const latest = useRef(pending);
  const update = next => {
    latest.current = next;
    setPending(next);
  };
  useLayoutEffect(() => {
    for (const [tab, layout] of Object.entries(latest.current)) {
      if (JSON.stringify(stored?.[tab]) === JSON.stringify(layout)) {
        const next = { ...latest.current };
        delete next[tab];
        update(next);
      }
    }
  }, [stored]);

  const save = (tab, change) => {
    const next = change({ ...stored, ...latest.current });
    update({ ...latest.current, [tab]: next[tab] });
    window.atlas?.setSetting('homeLayout', next);
  };
  return [{ ...stored, ...pending }, save];
}

export default function Home(props) {
  const layoutSync = useHomeLayout(props.state.settings?.homeLayout);
  return <HomeView {...props} layoutSync={layoutSync} />;
}

export function HomeView({ state, route = [], layoutSync, toggleFavourite, clearRecents, setNote, setEvents, setCheck, setStamina, setPass, setCheckin, setVersionNote, setShelf, setWelcome }) {
  const { tab } = homeView(route);
  // Edit layout: `draft` er oppsettet mens man redigerer; Done lagrer det i settings, Reset gir standard.
  // Utkastet hører til fanen det ble startet på; byttes fanen (tilbake-knapp, musetaster) forkastes det.
  const [draftState, setDraftState] = useState(null);
  const draft = draftLayout(draftState, tab);
  if (draftState && draft === null) setDraftState(null);
  const setDraft = (l) => setDraftState(l === null ? null : startDraft(tab, l));
  const [homeLayout, saveLayout] = layoutSync;
  const saved = fromSettings(tab, homeLayout);
  const editing = draft !== null;
  const layout = draft ?? saved;
  const hideToday = id => editing ? undefined : () => saveLayout('today', current => hideWidget(current, 'today', id));
  const done = () => {
    if (!isDefault(tab, draft) || homeLayout[tab]) saveLayout(tab, current => toSettings(current, tab, draft));
    setDraft(null);
  };
  const { games, sessions } = state;
  // Busy day (spec 144): a mode on Today only. On for the local day it was switched on; off again by itself the next day.
  const busyAvailable = useMemo(() => busyDay(state, Object.fromEntries(games.map((g) => [g.id, gameModule(g.id)])), Date.now()).available, [state, games]);
  const busy = tab === 'today' && busyAvailable && isOn(state.settings?.busyDay, Date.now());
  const rows = games
    .map((g) => ({ g, s: stats(sessions, g.id) }))
    .sort((a, b) => startOfDay(b.s.last) - startOfDay(a.s.last) || b.s.total - a.s.total);
  const thisWeek = useMemo(() => week(sessions), [sessions]);
  // Avhenger av dagens dato, så listen er riktig også om appen står åpen over midnatt.
  const today = startOfDay(Date.now());
  const events = useMemo(() => {
    const now = new Date(today);
    const until = new Date(now.getFullYear(), now.getMonth() + 3, 1).getTime();
    // Figurer på ønskelisten: når de kommer på banner, og når banneret de er på slutter.
    const wishes = games.flatMap((g) => wishEvents(state.wishlist?.[g.id], state.banners?.[g.id], Date.now(), characterNames(g.id))
      .map((w) => ({ ...w, game: g.id, day: startOfDay(w.at) })));
    return games.flatMap((g) => [...gameEvents(g, until), ...resetEvents(g, today, until)]).concat(wishes)
      .filter((e) => e.day >= today).sort((a, b) => a.day - b.day || (a.at || 0) - (b.at || 0));
  }, [games, today, state.wishlist, state.banners]);
  // Felles skala for mini-grafene, så kortene kan sammenlignes.
  const weekMax = Math.max(1, ...thisWeek.flatMap((d) => Object.values(d.by)));

  return (
    <div className="page library-page">
      <header className="page-head">
        <h1>Home</h1>
        <span className="muted">{fmt(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <div className="seg home-tabs">
          <button className={tab === 'today' ? 'on' : ''} disabled={editing} onClick={() => { location.hash = '#/'; }}>Today</button>
          <button className={tab === 'week' ? 'on' : ''} disabled={editing} onClick={() => { location.hash = '#/home/week'; }}>Week</button>
        </div>
        {tab === 'today' && !busy && !editing && isDefault(tab, saved) && (
          <TodayShelf cards={todayCards(shownGames(state, Date.now()), sessions)} />
        )}
        {editing && <span className="muted">Editing layout</span>}
        {tab === 'today' && busyAvailable && (
          <span className="busy-switch">
            <span className="muted">Busy day</span>
            <Toggle on={busy} disabled={editing} label="Busy day" onChange={(v) => window.atlas?.setSetting('busyDay', v ? dayKey(Date.now()) : '')} />
          </span>
        )}
        <div className="head-actions">
          {!editing && HOME_LINKS.map(([name, href]) => <a key={name} className="btn" href={href}>{name}</a>)}
          {editing ? (
            <>
              <button className="btn" disabled={isDefault(tab, draft)} onClick={() => setDraft(defaultLayout(tab))}>Reset to default</button>
              <button className="btn primary" autoFocus onClick={done}>Done</button>
            </>
          ) : (
            <button className="btn" disabled={busy} title={busy ? 'Turn off Busy day to edit the layout' : undefined} onClick={() => setDraft(saved)}>Edit layout</button>
          )}
        </div>
      </header>

      {tab === 'week' ? (
        <LayoutArea tab="week" layout={layout} editing={editing} onChange={setDraft} items={{
          kpis: <Kpis breaks={state.breaks} games={games} sessions={sessions} days={thisWeek} next={events.find((e) => e.kind === 'update')} />,
          'pull-savings': <PullSavingsWidget state={state} now={Date.now()} />,
          'pull-runway': <PullRunwayWidget state={state} now={Date.now()} />,
          lanes: <Lanes state={state} />,
          games: <WeekGames rows={rows} days={thisWeek} max={weekMax} />,
          shelf: <Shelf state={state} setShelf={setShelf} />,
          'version-diary': <VersionDiary games={games} sessions={sessions} notes={state.versionNotes} setNote={setVersionNote} />,
          week: <Week games={games} sessions={sessions} days={thisWeek} state={state} />,
          when: sessions.some((s) => games.some((g) => g.id === s.game)) && <WhenHome games={games} sessions={sessions} />,
          streaks: <Streaks games={games} sessions={sessions} breaks={state.breaks} />,
          passes: <PassesWidget games={games} data={state.passes} passesDemo={state.passesDemo} setPass={setPass} now={Date.now()} />,
          'time-off': <TimeOff state={state} />,
          records: sessions.length > 0 && <Records games={games} sessions={sessions} />,
          wrapped: sessions.length > 0 && <WrappedCard games={games} sessions={sessions} />,
        }} />
      ) : (
        <>
          {!busy && <StaminaStrip state={state} setStamina={setStamina} disabled={editing} />}
          <div className="home-urgent">
            {busy && <BusyDay state={state} setCheck={setCheck} setEvents={setEvents} setCheckin={setCheckin} />}
          </div>
          {!busy && <LayoutArea tab="today" layout={layout} editing={editing} onChange={setDraft} items={{
            'today-list': <TodayList state={state} setPass={setPass} setCheck={setCheck} setEvents={setEvents} />,
            welcome: <WelcomeBack state={state} setWelcome={setWelcome} />,
            since: <SinceWidget state={state} onHide={hideToday('since')} />,
            pins: <PinnedWidget state={state} onHide={hideToday('pins')} />,
            recents: <RecentsWidget state={state} clearRecents={clearRecents} onHide={hideToday('recents')} />,
            status: <StatusLines state={state} toggleFavourite={toggleFavourite} />,
            freshness: <FreshnessWidget state={state} />,
            checkin: <CheckinWidget games={games} data={state.checkin || {}} setCheckin={setCheckin} now={Date.now()} />,
            coming: <ComingList state={state} games={games} events={filterComing(events, games, state.shelf, sessions, Date.now())} />,
            rewards: setEvents && <EventRewards games={games} state={state} setEvents={setEvents} />,
            calendar: <Calendar games={games} sessions={sessions} notes={state.notes || {}} setNote={setNote} />,
          }} />}
        </>
      )}
    </div>
  );
}

/* ---------- siden sist, neste 24 timer og streak-varsel (idé 44) ---------- */

// To widgets i Today-katalogen. Alt regnes ut når siden tegnes (src/today.js), ingen nedtelling.
const dayTime = (t) => `${fmt(t, { weekday: 'short', day: 'numeric', month: 'short' })} · ${clock(t)}`;

export function SinceWidget({ state, onHide }) {
  const r = sinceLast(state, Date.now());
  const hint = slimHint('since', widgetState('since', r));
  if (hint) return <SlimWidget title="Since last time" hint={hint} onHide={onHide} />;
  const byId = Object.fromEntries(state.games.map((g) => [g.id, g]));
  return (
    <section className="widget">
      <div className="w-head">Since last time<span className="w-note">{r.last ? `Last opened ${dayTime(r.last)}` : ''}</span></div>
      <div className="events">
        {r.items.map((i) => (
          <div key={i.game + i.kind + i.at + i.title} className="event-row" style={{ '--accent': byId[i.game]?.accent }}>
            <span className="event-name">{i.title}</span>
            <span className="muted">{fmt(i.at, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          </div>
        ))}
      </div>
      {r.more > 0 && <div className="muted small">+{r.more} more</div>}
    </section>
  );
}

/* ---------- pins, nylig besøkt og favorittspill (idé 46) ---------- */

// Tre widgets i Home-katalogen (src/layout.js): kan flyttes, endres i størrelse og skjules.
function usePinsData(state) {
  const env = useMemo(() => pinsEnv(state.games), [state.games]);
  const pinned = useMemo(() => pinnedItems(state.pins, env, charHref), [state.pins, env]);
  const recents = useMemo(() => recentItems(state.pins, env).slice(0, 6), [state.pins, env]);
  return { pinned, recents };
}

export function PinnedWidget({ state, onHide }) {
  const { pinned } = usePinsData(state);
  const hint = slimHint('pins', widgetState('pins', pinned));
  if (hint) return <SlimWidget title="Pinned characters" hint={hint} onHide={onHide} />;
  return (
    <section className="widget">
      <div className="w-head">Pinned characters <span className="w-note">{pinned.length} pinned · across games</span></div>
      <div className="pin-cards">
        {pinned.map((p) => (
          <a key={`${p.game}/${p.id}`} className="pin-card" href={p.href} title={p.title}>
            {p.gameIcon && <img className="pin-game" src={p.gameIcon} alt="" />}
            <span className="pin-star" aria-hidden="true">★</span>
            {p.icon && <img className="pin-art" src={p.icon} alt="" />}
            <b>{p.title}</b>
            <span className="muted">{p.sub}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

export function RecentsWidget({ state, clearRecents, onHide }) {
  const { recents } = usePinsData(state);
  const hint = slimHint('recents', widgetState('recents', recents));
  if (hint) return <SlimWidget title="Recently viewed" hint={hint} onHide={onHide} />;
  return (
    <section className="widget">
      <div className="w-head">Recently viewed {clearRecents && <button className="btn small" onClick={clearRecents}>Clear</button>}</div>
      {recents.map((r) => (
        <a key={r.href} className="pin-row" href={r.href}>
          {r.icon ? <img src={r.icon} alt="" className={r.round ? 'round' : ''} /> : <span className="ph" />}
          <span className="pin-row-main"><b>{r.title}</b><span className="muted">{r.sub}</span></span>
          <span className="muted">{ago(r.at)}</span>
        </a>
      ))}
    </section>
  );
}

/* ---------- én statuslinje per spill ---------- */

function StatusLines({ state, toggleFavourite }) {
  // Rekkefølgen tas én gang når widgeten tegnes på nytt, så raden ikke flytter seg under fingeren (Maya M52).
  const [order] = useState(() => gameOrder(state));
  const now = Date.now();
  const rows = gameRows(state, now, order);
  return <GamesView rows={rows} stars={rows.length > 1 && !!toggleFavourite} pending={orderPending(state, order, now)} onStar={toggleFavourite} />;
}

export function GamesView({ rows, stars, pending, onStar }) {
  if (!rows.length) return null;
  return (
    <section className="widget home-status">
      <div className="w-head">Games<span className="w-note">{stars ? (pending ? 'Favourites come first. This list updates next time you open Home.' : 'Favourites come first in the rail, main games before side games.') : ''}</span></div>
      {rows.map(({ game: g, parts, empty, favourite }) => (
        <div key={g.id} className="status-line" style={{ '--accent': g.accent }}>
          <a className="status-link" href={`#/game/${g.id}`}>
            <span className="thumb"><img src={g.icon} alt="" /></span>
            <b>{shortGame(g)}</b>
            <span className="status-parts muted">
              {empty ? 'Nothing tracked yet' : parts.map((p, i) => <span key={i} className={p.strong ? 'strong' : ''}>{p.text}</span>)}
            </span>
          </a>
          {stars && <button className="icon-btn" aria-pressed={!!favourite} aria-label={`Favourite ${g.name}`} title="Favourite" onClick={() => onStar(g.id)}>{favourite ? '★' : '☆'}</button>}
        </div>
      ))}
    </section>
  );
}

/* ---------- Pull savings: lommeboken til hvert spill, side om side (ingen sum) ---------- */

export function PullSavingsWidget({ state, now }) {
  const mods = Object.fromEntries((state?.games || []).map((g) => [g.id, gameModule(g.id)]));
  const rows = crossGame(state, mods, now);
  const n = (v) => v.toLocaleString('en-GB');
  return (
    <section className="widget pull-savings">
      <div className="w-head">Pull savings</div>
      <div className="w-note">From your saved wallets</div>
      {rows.length === 0 ? (
        <div className="empty"><div>No games with pulls.</div><div className="muted">Games with a pull currency show up here.</div></div>
      ) : (
        <div className="statbar kpis">
          {rows.map((r) => (
            <a key={r.game.id} className="stat" href={r.href}>
              <StatValue state={valueState({ value: r.have === null ? null : n(r.have) })} />
              <div className="label">{shortGame(r.game)} pulls</div>
              {r.have === null ? (
                <div className="muted small">No wallet saved. Enter your pulls on the Pulls page.</div>
              ) : (
                <div className="muted small">{n(r.currency ?? 0)} {r.currencyName}, {n(r.items ?? 0)} {r.itemName}</div>
              )}
              {r.at !== null && <div className="muted small">Saved {fmt(r.at, { day: 'numeric', month: 'short' })}</div>}
              {r.target && <div className="muted small">Saving for {r.target}</div>}
              {r.reserve && (r.reserve.free !== null ? <div className="muted small">{n(r.reserve.free)} before your reserve</div> : r.have !== null && <div className="muted small">Unknown before your reserve</div>)}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Pull runway: pulls per ønskelistemål, per spill (spec 207) ---------- */

const chipClass = { up: 'chip up', down: 'chip down', plain: 'chip' };

export function PullRunwayWidget({ state, now }) {
  const mods = Object.fromEntries((state?.games || []).map((g) => [g.id, gameModule(g.id)]));
  const rates = Object.fromEntries((state?.games || []).map((g) => [g.id, pullRates(g.id)]));
  const rows = runway(state, mods, now, rates);
  return (
    <section className="widget pull-runway">
      <div className="w-head">Pull runway</div>
      <div className="w-note">From your saved wallets and wishlists</div>
      {rows.length === 0 ? (
        <div className="empty"><div>No games with pulls.</div><div className="muted">Games with a pull currency show up here.</div></div>
      ) : rows.map((row) => {
        const t = runwayText(row);
        const max = Math.max(1, ...row.series.map((p) => p.pulls));
        return (
          <div key={row.game.id}>
            <div className="statbar kpis">
              <a className="stat" href={row.href} title={t.name}>
                <div className="big">{t.have === null ? <span className="muted">–</span> : t.have}</div>
                <div className="label">{t.label}</div>
              </a>
            </div>
            {t.hint && <div className="muted small">{t.hint}</div>}
            {t.income && <div className="muted small">{t.income}</div>}
            {t.conflicts.map((c) => <div key={c} className="small"><span className="chip down">Conflict</span> {c}</div>)}
            {t.noTarget && <div className="muted small">{t.noTarget}</div>}
            {t.targets.map((x) => (
              <div key={x.id}>
                <div className="kv-row">
                  <span>{x.title} {x.chips.map((c) => <span key={c.text} className={chipClass[c.kind]}>{c.text}</span>)}</span>
                  <b className="num">{x.right}</b>
                </div>
                {x.meter !== null && <div className="meter"><i style={{ width: `${Math.round(x.meter * 100)}%` }} /></div>}
                {x.under && <div className="muted small">{x.under}</div>}
              </div>
            ))}
            {t.chance && <div className="muted small">{t.chance}</div>}
            {t.bars && (
              <>
                <div className="muted small">{t.bars.label}</div>
                <div className="savings-chart">
                  {row.series.map((p, i) => <div key={p.day} className="savings-bar"><i style={{ height: `${(p.pulls / max) * 100}%` }} title={`${p.pulls} pulls${i === 0 ? '' : ' est.'}`} /><span className="muted">{i === 0 ? 'Today' : shortDate(p.day)}</span></div>)}
                </div>
                <div className="muted small">{t.bars.note}</div>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}

/* ---------- tallrad øverst ---------- */

function Kpis({ breaks, games, sessions, days: d, next }) {
  const total = d.reduce((n, x) => n + x.ms, 0);
  const last = useMemo(() => week(sessions, Date.now(), -1), [sessions]);
  // Samme antall dager av forrige uke, så mandag ikke ser ut som et stort fall.
  const before = last.slice(0, d.filter((x) => !x.future).length).reduce((n, x) => n + x.ms, 0);
  const delta = before ? (total - before) / before : null;
  const best = streak(sessions, Date.now(), restDays(breaks, null));
  const year = new Date().getFullYear();
  const y = useMemo(() => wrapped(sessions, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()), [sessions, year]);
  const g = next && games.find((x) => x.id === next.game);
  const inDays = next ? Math.round((next.day - startOfDay(Date.now())) / DAY) : 0;

  return (
    <div className="statbar kpis">
      <div className="stat">
        <div className="stat-value">{hours(total)}</div>
        <div className="label">This week</div>
        {delta !== null && <span className={`chip ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}% vs last week</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{best?.current ? days(best.current) : '–'}</div>
        <div className="label">Current streak</div>
        {best.rested > 0 && <span className="chip">{best.rested} rest {best.rested === 1 ? 'day' : 'days'}</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{hours(y.total)}</div>
        <div className="label">{year} so far</div>
        {y.daysPlayed > 0 && <span className="chip">{days(y.daysPlayed)} played</span>}
      </div>
      <div className="stat">
        <div className="stat-value">{next ? `${next.expected ? '~' : ''}${shortDate(next.day)}` : '–'}</div>
        <div className="label">Next update</div>
        {g && <span className="chip">{shortGame(g)} {next.version ?? ''} · {inDays === 0 ? 'today' : inDays === 1 ? 'tomorrow' : `in ${inDays} days`}</span>}
      </div>
    </div>
  );
}

/* ---------- én "Coming up"-liste: neste 24 timer og senere (spec 216) ---------- */

export function ComingList({ state, games, events }) {
  const [expanded, setExpanded] = useState(false);
  const now = Date.now();
  return <ComingListView data={comingList(state, events, now, { expanded })} games={games} now={now} expanded={expanded} onToggle={() => setExpanded((x) => !x)} />;
}

export function ComingListView({ data, games, now, expanded, onToggle }) {
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const { soon, later } = data;
  return (
    <section className="widget coming-list">
      <div className="w-head">Coming up<span className="w-note">Soonest first</span></div>
      {data.empty ? (
        <div className="empty"><div>Nothing coming up.</div><div className="muted">Updates, banners and resets show up here.</div></div>
      ) : (
        <>
          <div className="check-sub"><span>Next 24 hours</span><span>{soon.total}</span></div>
          {!soon.rows.length && <div className="muted small">Nothing scheduled in the next 24 hours.</div>}
          <div className="events">
            {soon.rows.map((i) => (
              <div key={next24Key(i)} className="event-row" style={{ '--accent': byId[i.game]?.accent }}>
                <span className="event-name">{i.title}</span>
                <span className="muted">{whenText(i.at, now)}</span>
              </div>
            ))}
          </div>
          {(soon.more > 0 || (expanded && soon.total > 5)) && (
            <button type="button" className="text-btn" aria-expanded={expanded} onClick={onToggle}>{expanded ? 'Show fewer' : soonMoreText(soon.more)}</button>
          )}
          <div className="check-sub"><span>Later</span></div>
          {!later.length && <div className="muted small">No updates scheduled.</div>}
          <div className="events">
            {later.map((e) => (
              <div key={e.game + e.kind + e.day + (e.name || '')} className={`event-row${e.expected ? ' expected' : ''}`} style={{ '--accent': byId[e.game]?.accent }}
                title={e.expected ? 'Expected date' : undefined}>
                <span className="event-name">{eventTitle(e, byId[e.game])}{e.expected && <><br /><span className="muted small">Expected date</span></>}</span>
                <span className="muted">{e.expected ? '~' : ''}{fmt(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}{e.at && !e.expected ? ` · ${clock(e.at)}` : ''}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ---------- denne uken ---------- */

function Week({ games, sessions, days: d, state }) {
  const last = useMemo(() => week(sessions, Date.now(), -1), [sessions]);
  const total = d.reduce((n, x) => n + x.ms, 0);
  // Sammenlign med samme antall dager av forrige uke, så mandag ikke ser ut som et stort fall.
  const upTo = d.filter((x) => !x.future).length;
  const before = last.slice(0, upTo).reduce((n, x) => n + x.ms, 0);
  const delta = before ? (total - before) / before : null;
  const by = {};
  for (const x of d) for (const [g, ms] of Object.entries(x.by)) by[g] = (by[g] || 0) + ms;
  const bars = d.map((x) => ({
    key: x.day, ms: x.ms, by: x.by, now: x.now, future: x.future,
    tick: x.now ? 'Today' : fmt(x.day, { weekday: 'short' }),
    title: fmt(x.day, { weekday: 'short', day: 'numeric', month: 'short' }),
  }));
  const note = delta === null ? (total ? hours(total) : '') : (
    <>{hours(total)} · <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))}%</span> vs last week</>
  );
  return (
    <>
      <div className="week">
        <StackChart title="This week" note={note} bars={bars} games={games} height={170} />
        <Legend games={games} by={by} />
      </div>
      <NextCycle games={games} state={state} />
    </>
  );
}

/* ---------- daglig streak per spill ---------- */

function Streaks({ games, sessions, breaks }) {
  // Med i avhengighetene så stripen flytter seg om appen står åpen over midnatt.
  const today = startOfDay(Date.now());
  const rows = useMemo(() => games
    .map((g) => {
      const list = sessions.filter((s) => s.game === g.id);
      return { g, ...streakStrip(list, STRIP, today, restDays(breaks, g.id)), any: list.length > 0 };
    })
    .filter((r) => r.any)
    .sort((a, b) => b.current - a.current || b.best - a.best), [games, sessions, today, breaks]);
  const kept = rows.find(r => r.rested > 0);
  const top = rows.reduce((m, r) => (!m || r.best > m.best ? r : m), null);
  const axis = rows[0]?.cells || [];

  return (
    <section className="widget">
      <div className="w-head">Daily streak<span className="w-note">Last {STRIP} days</span></div>
      {!rows.length ? (
        <div className="muted small">Play a game two days in a row to start a streak.</div>
      ) : (
        <>
          {rows.map((r) => (
            <a key={r.g.id} className="strip-row" href={`#/game/${r.g.id}`} style={{ '--accent': r.g.accent }}>
              <span className="thumb"><img src={r.g.icon} alt={r.g.name} /></span>
              <span className="strip">
                {r.cells.map((c) => <i key={c.day} title={c.rest ? 'Rest day' : undefined} className={c.rest ? 'rest' : c.run ? 'run' : c.on ? 'on' : ''} />)}
              </span>
              <b className={r.current ? '' : 'muted'}>{r.current ? `${r.current}d` : '–'}</b>
            </a>
          ))}
          <div className="strip-axis">
            <span>{shortDate(axis[0].day)}</span>
            <span>{shortDate(axis[Math.floor(axis.length / 2)].day)}</span>
            <span>Today</span>
          </div>
          {kept && <div className="muted small">{shortGame(kept.g)} · Kept alive by {kept.rested} rest {kept.rested === 1 ? 'day' : 'days'}</div>}
          {top?.best > 0 && (
            <div className="kv streak-best"><span className="muted">Best streak</span><b>{days(top.best)} · {shortGame(top.g)}</b></div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- når du spiller (spec 160) ---------- */

// Alle spill sammen, hver minutt telt én gang. Skjulte spill og ukjente spill-id-er teller ikke. Valget lagres ikke.
export function WhenHome({ games, sessions }) {
  const [period, setPeriod] = useState('90d');
  const ids = useMemo(() => new Set(games.map((g) => g.id)), [games]);
  const mine = useMemo(() => sessions.filter((s) => ids.has(s.game)), [sessions, ids]);
  return <WhenYouPlay sessions={mine} from={periodFrom(period)} period={period} setPeriod={setPeriod} />;
}

/* ---------- rekorder ---------- */

function Records({ games, sessions }) {
  const r = useMemo(() => records(sessions), [sessions]);
  const name = (id) => games.find((g) => g.id === id)?.name ?? id;
  return (
    <section className="widget">
      <div className="w-head">Records</div>
      <div className="recs">
        <div>
          <div className="big">{duration(r.longest.end - r.longest.start)}</div>
          <div className="label">Longest session</div>
          <span className="chip" title={name(r.longest.game)}>{shortDate(r.longest.start)}</span>
        </div>
        <div>
          <div className="big">{hours(r.bestDay.ms)}</div>
          <div className="label">Best day</div>
          <span className="chip">{shortDate(r.bestDay.day)}</span>
        </div>
        {r.bestStreak && (
          <div>
            <div className="big">{days(r.bestStreak.days)}</div>
            <div className="label">Longest streak</div>
            <span className="chip">{r.bestStreak.ongoing ? 'Ongoing' : `Ended ${shortDate(r.bestStreak.end)}`}</span>
          </div>
        )}
        <div>
          <div className="big">{r.milestone.hours}h</div>
          <div className="label">Next milestone</div>
          <span className="chip strong">{hours(r.milestone.left)} to go</span>
        </div>
      </div>
    </section>
  );
}

/* ---------- Wrapped-snarvei ---------- */

function WrappedCard({ games, sessions }) {
  const year = new Date().getFullYear();
  const w = useMemo(() => wrapped(sessions, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()), [sessions, year]);
  if (!w.total) return null;
  const top = games.find((g) => g.id === w.byGame[0]?.game);
  return (
    <a className="widget wrapped-card" href={`#/insights/wrapped/${year}`} style={{ '--accent': top?.accent }}>
      {top && <img src={top.art} alt="" className={top.focus ? 'art-full' : undefined} style={top.focus ? { objectPosition: top.focus, transformOrigin: top.focus } : undefined} />}
      <div className="w-head link">{year} Wrapped<span className="w-note">›</span></div>
      <div className="big">{hours(w.total)}</div>
      <div className="label">{days(w.daysPlayed)} played</div>
    </a>
  );
}

export function PassesWidget({ games, data, passesDemo = [], setPass, now, editing = null }) {
  const [editor, setEditor] = useState(editing);
  const list = passRows(games, data, now);
  return (
    <section className="widget">
      <div className="w-head">Monthly passes<span className="w-note">Marked in Atlas</span></div>
      {!list.length && <div className="empty"><div>No monthly passes for your games.</div>
        <div className="muted">Games with a monthly pass show up here.</div></div>}
      {list.map(r => {
        const key = r.game.id + ':' + r.id;
        const active = r.state === 'active';
        const collected = r.collection === 'collected';
        const change = action => { setPass(r.game.id, r.id, action); setEditor(null); };
        const description = !active ? 'Not tracked.' : r.daysLeft === 1 ? 'Last day today.'
          : r.daysLeft + ' days left. Last day ' + shortDate(r.last + 'T12:00:00') + '.';
        return (
          <div key={key} className="set-row">
            <div>
              <div className="set-title">{shortGame(r.game)} · {r.name}</div>
              <div className="set-text">{description}</div>
              {active && <div className="set-text">New day {hhmm(r.resetAt)}</div>}
              {collected && <span className="chip up">Collected today</span>}
              {editor === key && (
                <form onSubmit={e => {
                  e.preventDefault();
                  change({ daysLeft: e.currentTarget.elements.left.valueAsNumber });
                }} onKeyDown={e => { if (e.key === 'Escape') setEditor(null); }}>
                  <label className="set-text">Days left, counting today
                    <input name="left" className="search" type="number" min="0" max={MAX_LEFT} required
                      defaultValue={passesDemo.includes(r.game.id) ? '' : r.daysLeft ?? ''} style={{ width: '100%' }} />
                  </label>
                  <button className="btn small">Save</button>
                </form>
              )}
            </div>
            <div className="set-buttons" style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
              {active && (collected
                ? <button className="text-btn" onClick={() => change({ collected: false })}>Undo</button>
                : <button className="btn small" onClick={() => change({ collected: true })}>Mark collected</button>)}
              <button className="btn ghost small" aria-expanded={editor === key}
                onClick={() => setEditor(editor === key ? null : key)}>Set days left</button>
              {active && <button className="text-btn" onClick={() => change({ daysLeft: 0 })}>Stop tracking</button>}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/* ---------- daily check-in (spec 129) ---------- */

const hhmm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Presentational: one .set-row per game with a web check-in. Atlas only opens the page; the user marks the day. No timers, now comes from the caller.
export function CheckinWidget({ games, data, setCheckin, now }) {
  const list = checkinRows(games, data, now);
  return (
    <section className="widget checkin-widget">
      <div className="w-head">Daily check-in<span className="w-note">Marked in Atlas</span></div>
      {!list.length ? (
        <div className="empty"><div>No check-in for your games.</div><div className="muted">Games with a daily web check-in show up here.</div></div>
      ) : list.map((r) => {
        const count = r.missed === null && r.marked === 0
          ? <span className="muted">Unknown. Mark a day to start counting.</span>
          : <span className="muted">{`${r.marked} ${r.marked === 1 ? 'day' : 'days'} marked this month.${r.missed ? ` ${r.missed} missed.` : ''}`}</span>;
        return (
          <div key={r.game.id} className="set-row">
            <div>
              <div className="set-title">{shortGame(r.game)}{' '}{r.done ? <span className="chip up">Done today</span> : <span className="muted">Not marked today</span>}</div>
              <div className="set-text">{count}{' '}<span className="muted">{`New day ${hhmm(r.resetAt)}`}</span></div>
            </div>
            <div className="set-buttons">
              {r.url ? <button className="btn small" onClick={() => window.open(r.url)}>Open check-in</button> : <span className="muted">Link unknown</span>}
              {r.done
                ? <button className="text-btn" onClick={() => setCheckin(r.game.id, false)}>Undo</button>
                : <button className="btn small" onClick={() => setCheckin(r.game.id, true)}>Mark done</button>}
            </div>
          </div>
        );
      })}
    </section>
  );
}
