import { useEffect, useState } from 'react';
import { dropsFor, matchGroup } from '../doubleDrops.js';
import { groupBySource, resinSaved } from '../sharedFarming.js';
import { doneThisWeek, discountLeft } from '../weeklyBosses.js';
import { valid } from '../upgrades.js';
import { uiDate } from '../labels.js';
import { bagHint } from '../bag.js';

const scanned = (t) => uiDate(t, { day: 'numeric', month: 'short' });

// By source (idea 111): the upgrade plan grouped by where the materials drop.
export default function SharedFarming({ gameId, game, mod, plan, weekly, reset, bag, doubleDrops, sample }) {
  const [all, setAll] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setAll(d)); return () => { live = false; }; }, [mod]);
  const items = (plan || []).filter(valid);
  const now = Date.now();
  const drops = mod.plan ? dropsFor(game, doubleDrops, now, sample, items) : [];
  const server = reset && { reset: reset.hour, offset: reset.utcOffset };
  // Rabatterte ukeboss-runder igjen denne uka, fra avkrysningene på Endgame (#117).
  const left = discountLeft(doneThisWeek(weekly, now, reset).length);
  const groups = all ? groupBySource(items, all, now, server, left) : [];
  return <SourceGroups drops={drops} gameId={gameId} mod={mod} empty={items.length === 0} groups={groups} details={all} left={left} bag={bag} />;
}

function UsedToday({ gameId, event }) {
  const options = Array.from({ length: event.dailyCap + 1 }, (_, i) => i);
  const save = value => window.atlas.setDoubleDrops(gameId, event.id, value);
  return (
    <div>
      <span className="muted">Used today </span>
      {event.dailyCap <= 5 ? (
        <div className="seg small" role="group" aria-label="Used today">
          {options.map(n => <button key={n} aria-pressed={event.used === n} className={event.used === n ? 'on' : ''}
            onClick={() => save(n === event.used ? null : n)}>{n}</button>)}
        </div>
      ) : (
        <select className="btn" aria-label="Used today" value={event.used ?? ''} onChange={e => save(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Unknown</option>
          {options.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      )}
    </div>
  );
}

export function SourceGroups({ gameId, mod, empty, groups, details, left, bag, drops = [] }) {
  const { saved } = resinSaved(groups);
  const names = (mod.plan?.weekdays || []).map((d) => d.slice(0, 3));
  const when = (g) => (g.source.weekdays ? g.source.weekdays.map((d) => names[d]).join(', ') : g.source.kind === 'weekly-boss' ? 'Weekly boss' : 'Any day');
  const title = (g) => (g.source.kind === 'other' ? 'Other · source unknown' : `${g.source.name} · ${when(g)}`);
  const matName = (id) => (id === 'exp' ? 'Character EXP' : details?.materials?.[id]?.name || `Material ${id}`);
  // Bag counts (#99) are a hint with their scan date. They never change needs, runs or resin.
  const hints = (g) => g.items.map((i) => ({ name: matName(i.materialId), hint: bagHint(bag, i.materialId) })).filter((h) => h.hint)
    .map((h) => `${g.items.length > 1 ? `${h.name}: in bag` : 'In bag'} ${h.hint.count.toLocaleString('en-GB')} (scanned ${scanned(h.hint.at)})`);
  const hasBoss = groups.some((g) => g.source.kind === 'weekly-boss');

  if (empty) {
    return (
      <div className="empty">
        <span>Add a build target to see shared runs.</span>
        <span className="muted">Targets come from the upgrade plan.</span>
        <span><a className="btn" href={`#/game/${gameId}/characters`}>Open characters</a></span>
      </div>
    );
  }
  return (
    <div className="plan shared-farm">
      <h3>Shared farming</h3>
      <p className="muted">Runs that help more than one character come first.</p>
      {saved > 0 && (
        <div className="statbar kpis">
          <div className="stat"><div className="big">~{saved}</div><div className="label">Resin saved by doing shared runs first</div></div>
        </div>
      )}
      {groups.map((g) => {
        const event = matchGroup(drops, g);
        return (
          <section className="widget" key={g.source.id}>
            <div className="w-head">{title(g)}{(event?.show || g.chars.length > 1) && <span className="w-note">
              {event?.show && <span className="chip strong" title={event.name}>Double</span>}
              {g.chars.length > 1 && <span className="chip">Helps {g.chars.length}</span>}
            </span>}</div>
            {event && <div className="kv-row">
              <span className="muted">{event.ruleText}</span>
              {event.dailyCap !== null && <UsedToday gameId={gameId} event={event} />}
            </div>}
            <div className="kv-row">
              <span className="muted">{g.items.map((i) => `${matName(i.materialId)} ×${i.need.toLocaleString('en-GB')}`).join(' · ')}</span>
              <span className="sf-chars">
                {g.chars.map((id) => { const c = mod.find(id); return c?.icon || c?.remote ? <img key={id} src={c.icon || c.remote} alt={c.name} title={c.name} /> : <span key={id} className="ph" title={c?.name || id} />; })}
              </span>
            </div>
            {hints(g).length > 0 && <div className="kv-row"><span className="muted">{hints(g).join(' · ')}</span></div>}
            <div className="kv-row">
              {g.source.kind !== 'other' ? <b>{g.runs} runs · ~{g.resin} resin</b> : <span />}
              {g.source.kind === 'domain' && g.openToday && <span className="chip up">Open today</span>}
            </div>
          </section>
        );
      })}
      <p className="muted small">Resin is an estimate.{hasBoss ? ` Weekly boss runs use your ${left} discounted runs left this week, then 60 resin.` : ''}</p>
    </div>
  );
}
