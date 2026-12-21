import { useEffect, useState } from 'react';
import Stats from './Stats.jsx';
import OverviewWeek from './OverviewWeek.jsx';
import VersionDay from './VersionDay.jsx';
import AccountCards from './AccountCards.jsx';
import LifeCards from './LifeCards.jsx';
import { resources } from '../account.js';
import { isLifeSim } from '../lifeOverview.js';
import { versionDayState } from '../versionDay.js';
import { kpis, nextUp, jumpBack, doFirstRow, modeFor, withMode, MODES, quickCharacters } from '../overview.js';

const LABEL = { compact: 'Compact', rich: 'Rich' };

// Compact or Rich, next to the page title.
export function OverviewMode({ state, gameId }) {
  const modes = state.settings?.overviewMode;
  const mode = modeFor(modes, gameId);
  const set = (m) => {
    const next = withMode(modes, gameId, m);
    if (next) window.atlas.setSetting('overviewMode', next);
  };
  return (
    <div className="seg small" role="group" aria-label="Overview layout">
      {MODES.map((m) => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => set(m)}>{LABEL[m]}</button>)}
    </div>
  );
}

// The key numbers as one row. A value only: details live in the widgets below.
export function KeyNumbers({ keys }) {
  if (!keys.length) return null;
  return (
    <div className="statbar kpis ov-stats">
      {keys.map((k) => (
        <div key={k.key} className="stat">
          <div className="big">{k.value}</div>
          <div className="label">{k.label}</div>
          {k.rest && <span className="chip strong">Rest day today</span>}
        </div>
      ))}
    </div>
  );
}

export function QuickAccess({ gameId, mod, owned, pins }) {
  if (!mod?.characters) return null;
  const pinned = (pins?.pinned || []).filter(p => p.game === gameId).map(p => p.id);
  const portraits = mod.loadDetails ? quickCharacters(mod.characters, owned, pinned) : [];
  const base = `#/game/${gameId}/characters`;
  return (
    <div className="ov-quick">
      <span className="w-title">Quick access</span>
      {portraits.map(c => (
        <a key={c.id} className="ov-portrait" href={`${base}/${c.id}`} aria-label={c.name} title={c.name}>
          <img src={c.icon || c.remote} alt="" width="34" height="34" />
        </a>
      ))}
      <a className="btn small" href={`${base}/roster`}>Characters</a>
    </div>
  );
}

// Spillets Overview: nøkkeltall, Next up, Jump back in, og de tunge widgetene (Stats) etter valgt visning.
export default function Overview({ game, mod, feats, state, list, owned, menu, setCheck, setStamina, view }) {
  const mode = modeFor(state.settings?.overviewMode, game.id);
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [mode]);
  if (view === 'week') return <OverviewWeek key={game.id} game={game} mod={mod} feats={feats} state={state} list={list} />;
  const now = Date.now();
  const life = isLifeSim(game);
  // Resources-kortet viser staminaen, så den hoppes over i tallraden (ikke vist to ganger).
  const skip = !life && resources(game, state, now)?.stamina ? ['stamina'] : [];
  const keys = kpis(game, feats, {
    sessions: list, owned, breaks: state.breaks, total: mod?.characters?.length || 0, stamina: state.stamina?.[game.id],
  }, now, 4, skip);
  const next = nextUp(game, { banners: state.banners?.[game.id] }, now);
  const currency = mod?.updateDay?.currency || game.pulls?.currency?.toLowerCase() || null;
  const day = feats.includes('versions') ? versionDayState(game, now, state.settings?.dismissedVersion?.[game.id]) : null;
  const first = day ? null : doFirstRow(game, feats, state.updateDay?.[game.id], now, currency);
  const back = jumpBack(menu, state.settings?.lastPage, game.id);
  const heavy = mode === 'rich' || open;

  return (
    <div className="ov">
      {mode === 'rich' && feats.includes('characters') && <QuickAccess gameId={game.id} mod={mod} owned={owned} pins={state.pins} />}
      <KeyNumbers keys={keys} />
      {day && <VersionDay game={game} mod={mod} state={state} day={day} owned={owned} currency={currency} />}
      {first && (
        <div className="ov-cards one">
          <section className="widget">
            <div className="w-head">Do first<span className="w-note">Version {first.version}</span></div>
            <div className="kv-row"><span>{first.label}</span><a className="btn" href={first.href}>Update day ›</a></div>
          </section>
        </div>
      )}
      {life
        ? <LifeCards game={game} feats={feats} state={state} list={list} owned={owned} setCheck={setCheck} now={now} />
        : <AccountCards game={game} mod={mod} feats={feats} state={state} owned={owned} setStamina={setStamina} />}
      <div className="ov-cards">
        <section className="widget">
          <div className="w-head">Next up</div>
          {next.length ? next.map((n) => (
            <div key={n.key} className="kv-row"><span>{n.label}</span><b>{n.when}</b></div>
          )) : <div className="muted small">Nothing scheduled yet</div>}
        </section>
        <section className="widget">
          <div className="w-head">Jump back in</div>
          {back ? (
            <a className="btn" href={back.href}>{back.label} ›</a>
          ) : <div className="muted small">Pages you open show up here</div>}
        </section>
      </div>
      {heavy ? (
        <>
          <Stats breaks={state.breaks} game={game} mod={feats.includes('characters') ? mod : null} list={list} owned={owned} />
          {mode === 'compact' && <button className="btn block more" onClick={() => setOpen(false)}>Hide details</button>}
        </>
      ) : (
        <button className="btn block more" onClick={() => setOpen(true)}>Show details</button>
      )}
    </div>
  );
}
