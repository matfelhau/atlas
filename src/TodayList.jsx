import { useEffect, useMemo, useRef, useState } from 'react';
import { useDoNowDetails } from './useDoNowDetails.js';
import { gameModule } from './games/index.js';
import { toggleClaimed, setLeft } from './events.js';
import { shortGame } from './labels.js';
import { resetLabel, resetTime } from './checklist.js';
import { Toggle } from './settingsParts.jsx';
import { moveId } from './round.js';
import { todayList, headNote, todayOrder, todayEdit, keepHidden, roundActions } from './home.js';

const BUTTON = { pass: 'Mark collected', weekly: 'Done', event: 'Claimed', shop: 'Spent', upgrade: 'Open plan' };
const CHIP = { done: 'chip up', running: 'chip strong', current: 'chip', skipped: 'chip', failed: 'chip down' };
const ACTIVE = ['current', 'running', 'failed'];
const CHIP_TEXT = { running: 'Running', current: 'Next', skipped: 'Skipped', failed: 'Could not start' };
const thing = (n) => `${n} ${n === 1 ? 'thing' : 'things'}`;

// Part label: label on the left, plain text on the right.
const Label = ({ left, right }) => <div className="check-sub"><span className="muted">{left}</span>{right !== undefined && <span className="muted">{right}</span>}</div>;

function Column({ c, round, on }) {
  const { game, round: r } = c;
  const name = shortGame(game);
  const chip = r && CHIP[r.status] && <span className={r.closed ? 'chip' : CHIP[r.status]}>{r.status === 'done' ? r.text : CHIP_TEXT[r.status]}</span>;
  const sections = [['Daily', c.daily, c.dailyReset, resetTime], ['Weekly', c.weekly.filter((i) => !i.first), c.weeklyReset, resetLabel]].filter(([, list]) => list.length);
  return (
    <div className="check-game" style={{ '--accent': game.accent }}>
      <div className="check-title">
        <img src={game.icon} alt="" /><b>{name}</b>
        {c.streak !== null && <span className="chip strong">{c.streak}-day streak. Play today.</span>}
        {chip}
        {c.total > 0 && <span className="muted">{c.done} of {c.total}</span>}
      </div>
      {r && (r.canStart || (ACTIVE.includes(r.status) && round.active)) && (
        <div className="kv-row"><span />
          <span className="set-buttons">
            {r.canStart && <button className="btn small" onClick={() => on.launch(game.id)}>Start {name}</button>}
            {ACTIVE.includes(r.status) && round.active && <button className="btn small" onClick={() => on.skip(game.id)}>Skip to next game</button>}
          </span>
        </div>
      )}
      {r && !r.pathKnown && ACTIVE.includes(r.status) && (
        <div className="kv-row"><span className="muted">Game file: Unknown. Start the game yourself. Atlas follows along.</span><button className="btn small" onClick={() => on.setPath(game.id)}>Set game file</button></div>
      )}
      {sections.map(([title, list, at, fmt]) => (
        <div key={title}>
          <Label left={title} right={`Resets ${fmt(at)}`} />
          {list.map((i) => (
            <label key={i.id} className={`check-item${i.done ? ' done' : ''}`}>
              <input type="checkbox" checked={i.done} onChange={() => on.tick(game.id, i.id, !i.done)} />
              <span>{i.label}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

// The title bar overlays the scroll area. Keep the existing keyboard focus and its ring
// visible after native Tab scrolling or a change of column layout.
function useTodayFocus(hidden) {
  const ref = useRef(null);
  useEffect(() => {
    const list = ref.current;
    const main = list?.closest('main.main');
    if (!main) return;
    let frame;
    const reveal = () => {
      const el = document.activeElement;
      if (!list.contains(el) || !el.matches(':focus-visible')) return;
      const box = (el.closest('.check-item') || el).getBoundingClientRect();
      const area = main.getBoundingClientRect();
      const top = Math.max(area.top, document.querySelector('.titlebar')?.getBoundingClientRect().bottom ?? 0);
      if (box.top < top + 4) main.scrollTop += box.top - top - 4;
      else if (box.bottom > area.bottom - 4) main.scrollTop += box.bottom - area.bottom + 4;
    };
    const schedule = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(reveal);
    };
    list.addEventListener('focusin', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      list.removeEventListener('focusin', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [hidden]);
  return ref;
}

// The one Today widget on Home (spec 215): Do first on top, then one checklist column per game. Presentational.
// `data` is todayList(); `on` holds the handlers. Fixed clock times only, no countdowns.
export function TodayListView({ data, edit, editing, pathError, on }) {
  const ref = useTodayFocus(data.hidden);
  if (data.hidden) return null;
  const { doFirst, games, streaks, round } = data;
  const hasGames = games.length > 0;
  const hasRoundGames = games.some((c) => c.round);
  const byId = (id) => games.find((c) => c.game.id === id)?.game;
  const note = headNote(data);
  return (
    <section ref={ref} className="widget today-list" id="w-today">
      <div className="w-head">Today
        <span className="set-buttons">
          {note && <span className="w-note">{note}</span>}
          {editing && <button className="btn small" onClick={on.done}>Done</button>}
          {!editing && hasGames && round.startable && <button className="btn small" onClick={on.start}>Start round</button>}
          {!editing && hasGames && !round.active && <button className="btn ghost small" onClick={on.edit}>Edit order</button>}
          {!editing && hasGames && round.active && <button className="btn small" onClick={on.end}>End round</button>}
        </span>
      </div>
      {round.summary && <p className="muted">{round.summary}</p>}
      {!doFirst.hidden && (
        <div>
          <Label left="Do first" right={doFirst.calm ? undefined : thing(doFirst.count)} />
          {doFirst.calm && <p className="muted">Nothing urgent.</p>}
          {doFirst.rows.map((r) => (
            <div key={r.key} className="do-now-row">
              {byId(r.game)?.icon && <img src={byId(r.game).icon} alt="" />}
              <div className="do-now-what"><b>{r.title}{r.badge && <> <span className="chip strong" title={r.eventName}>{r.badge}</span></>}</b><span className="muted">{r.reason}</span></div>
              <button className="btn small" onClick={() => on.act(r)}>{BUTTON[r.stage === 'shop' ? 'shop' : r.kind]}</button>
            </div>
          ))}
          {doFirst.more > 0 && <button className="text-btn" onClick={on.more}>Show {doFirst.more} more</button>}
          {doFirst.fewer && <button className="text-btn" onClick={on.more}>Show fewer</button>}
        </div>
      )}
      {hasGames && <Label left="Per game" />}
      {streaks.map((s) => <p key={s.game} className="muted">{s.name}: play today to keep your {s.days}-day streak.</p>)}
      {hasGames && !editing && !hasRoundGames && <p className="muted">No games in the round. Add a game with Edit order.</p>}
      {hasGames && editing && edit.map((e, i) => (
        <div key={e.game.id} className="set-row">
          <span className="set-game"><img src={e.game.icon} alt="" />{shortGame(e.game)}</span>
          <span className="set-buttons">
            <button className="icon-btn" aria-label={`Move ${shortGame(e.game)} up`} disabled={i === 0 || !e.on} onClick={() => on.move(e.game.id, -1)}>↑</button>
            <button className="icon-btn" aria-label={`Move ${shortGame(e.game)} down`} disabled={!e.on || i === edit.length - 1 || !edit[i + 1].on} onClick={() => on.move(e.game.id, 1)}>↓</button>
            <Toggle label={`Include ${shortGame(e.game)}`} on={e.on} disabled={e.on && edit.filter((x) => x.on).length === 1} onChange={() => on.toggle(e.game.id)} />
          </span>
        </div>
      ))}
      {hasGames && !editing && (
        <div className="check-games">{games.map((c) => <Column key={c.game.id} c={c} round={round} on={on} />)}</div>
      )}
      {pathError && <div className="muted" role="alert">{pathError}</div>}
    </section>
  );
}

export default function TodayList({ state, setPass, setCheck, setEvents }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(null); // round order while editing, before it is stored
  const [pathError, setPathError] = useState('');
  const details = useDoNowDetails(state);
  const mods = useMemo(() => Object.fromEntries(state.games.map((g) => [g.id, gameModule(g.id)])), [state.games]);
  const now = Date.now();
  const data = todayList(state, mods, now, details, { expanded });
  const byId = new Map(state.games.map((g) => [g.id, g]));
  const current = saved || todayOrder(state, now);
  const edit = todayEdit(state, current, now).map((e) => ({ ...e, game: byId.get(e.id) })).filter((e) => e.game);
  const store = (ids) => { setSaved(ids); window.atlas.setSetting('roundOrder', keepHidden(state, ids, now)); };
  const act = (r) => {
    const a = r.act;
    if (a.type === 'pass') setPass(a.gameId, a.passId, { collected: true });
    else if (a.type === 'check') setCheck(a.gameId, a.itemId, true);
    else if (a.type === 'claim') setEvents(a.gameId, toggleClaimed(state.events?.[a.gameId], a.eventId));
    else if (a.type === 'spent') setEvents(a.gameId, setLeft(state.events?.[a.gameId], { id: a.eventId, name: a.name, end: a.end }, 'no'));
    else if (a.type === 'link') window.location.hash = a.href;
  };
  const runRound = async (kind, id) => { for (const [a, g] of roundActions(kind, id, data.round.blockers)) await window.atlas.round(a, g); };
  const on = {
    act, tick: setCheck, more: () => setExpanded((x) => !x),
    start: () => window.atlas.round('start', null, todayOrder(state, now)),
    launch: (id) => runRound('launch', id),
    skip: (id) => runRound('skip', id),
    end: () => window.atlas.round('end'),
    setPath: async (id) => { const r = await window.atlas.pickGamePath(id); setPathError(r?.error || ''); },
    edit: () => { setSaved(current); setEditing(true); },
    done: () => { setEditing(false); setSaved(null); },
    toggle: (id) => store(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]),
    move: (id, by) => store(moveId(current, id, by)),
  };
  return <TodayListView data={data} edit={edit} editing={editing} pathError={pathError} on={on} />;
}
