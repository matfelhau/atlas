import { useEffect, useState } from 'react';
import { farmData, serverOf, todayLines } from '../farmDays.js';
import { clock } from '../time.js';

// Book days (docs/specs/185.md). FarmDaysView and FarmTodayCard are data-free (test/farm-days-render.test.mjs).
function useDetails(mod) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);
  return details;
}

export default function FarmDays({ game, mod, plan }) {
  const details = useDetails(mod);
  if (!details) return null;
  return <FarmDaysView game={game} mod={mod} {...farmData(plan, details, Date.now(), serverOf(game))} />;
}

// Play › Today: the Farm today card, only when the plan has a book series with known days.
export function FarmToday({ game, mod, plan }) {
  const details = useDetails(mod);
  if (!details) return null;
  const { grid, today } = farmData(plan, details, Date.now(), serverOf(game));
  if (!grid.rows.some((r) => r.known !== 'unknown')) return null;
  const { lines, next } = todayLines(today, (id) => charName(mod, id));
  return <FarmTodayCard gameId={game.id} title={mod.plan.farmDays.today} open={mod.plan.farmDays.open} weekdays={mod.plan.weekdays} lines={lines} next={next} />;
}

const charName = (mod, id) => {
  const name = mod.find(id)?.name || id;
  return mod.label?.(name) || name;
};
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const materials = (items) => items.map((i) => `${i.need.toLocaleString('en-GB')} ${i.name}`).join(' · ');

export function FarmTodayCard({ gameId, title, open, weekdays, lines, next }) {
  const who = (l) => (l.more ? `${l.names.join(', ')} and ${l.more} more` : l.names.join(' and '));
  return (
    <section className="widget fd-today">
      <div className="w-head">{title}<span className="w-note">Estimate</span><a className="btn small" href={`#/game/${gameId}/farm-days`}>{open}</a></div>
      {lines.map((l) => <div className="kv-row" key={l.series}><span>{l.series} for {who(l)}</span></div>)}
      {!lines.length && <div className="w-note">Nothing open today.{next ? ` Next: ${weekdays[next.weekday]}, ${next.series}.` : ''}</div>}
    </section>
  );
}

function Entry({ group, steps, mod }) {
  const talent = (slot) => mod.plan.kinds.find(([k]) => k === String(slot))?.[1] || 'Talent';
  return (
    <div className="fd-entry">
      <div className="kv-row"><b>{group.source.name}</b><span className="w-note">{count(group.chars.length, 'character needs it', 'characters need it')}</span></div>
      {steps.map((s) => (
        <div className="kv-row fd-line" key={s.id}>
          <span>{charName(mod, s.char)} <span className="muted">{talent(s.slot)} {s.from} to {s.to}</span></span>
          <span className="num">{materials(s.mats)}</span>
        </div>
      ))}
      <div className="kv-row fd-line">
        <span className="muted">{count(group.runs, 'run', 'runs')} · {group.resin} resin, estimate</span>
        {steps.length > 1 && <span className="num">{materials(group.items)}</span>}
      </div>
    </div>
  );
}

export function FarmDaysView({ game, mod, grid, today, steps, unknown, changeAt, empty }) {
  const text = mod.plan.farmDays;
  const days = mod.plan.weekdays;
  const todayName = days[grid.cols.find((c) => c.today).weekday];
  const skipped = unknown > 0 && <p className="muted">{unknown} {unknown === 1 ? 'plan step has' : 'plan steps have'} unknown materials.</p>;

  if (empty) {
    return (
      <div className="fd">
        <div className="empty">
          <span>No books in your plan.</span>
          <span className="muted">Add a talent upgrade to see its days.</span>
          <a className="btn" href={`#/game/${game.id}/plan/upgrades`}>Open plan</a>
        </div>
        {skipped}
      </div>
    );
  }
  const list = (groups) => groups.map((g) => <Entry key={g.source.id} group={g} steps={steps[g.source.id] || []} mod={mod} />);
  return (
    <div className="fd">
      <h3>{text.title}</h3>
      <p className="muted">{text.sub}</p>
      <div className="statbar kpis">
        <div className="stat"><div className="big">{today.open.length}</div><div className="label">Open today</div></div>
        <div className="stat"><div className="big">{today.open.reduce((s, g) => s + g.resin, 0)}</div><div className="label">Resin for these, estimate</div></div>
        {today.next && <div className="stat"><div className="big">{days[today.next.weekday]}</div><div className="label">Next open</div></div>}
      </div>
      <section className="widget">
        <div className="w-head">This week<span className="w-note">Today is {todayName}</span></div>
        <div className="kv-row fd-grid">
          <span />
          {grid.cols.map((c) => c.today
            ? <b key={c.weekday} aria-current="date">{days[c.weekday].slice(0, 3)}</b>
            : <span key={c.weekday} className="muted">{days[c.weekday].slice(0, 3)}</span>)}
        </div>
        {grid.rows.map((r) => (
          <div className="kv-row fd-grid" key={r.id}>
            <span>{r.name}{r.known === 'any' && <> <span className="chip">Any day</span></>}</span>
            {r.known === 'unknown'
              ? <span className="fd-unknown"><span className="chip">Unknown</span></span>
              : r.cells.map((isOpen, i) => {
                const { weekday, today: now } = grid.cols[i];
                if (!isOpen) return <span key={weekday} className="muted">Closed</span>;
                return now ? <span key={weekday}><span className="chip up">Open today</span></span> : <span key={weekday}>Open</span>;
              })}
          </div>
        ))}
        <p className="muted">Sunday opens every domain. The day changes at {clock(changeAt)} your time.</p>
      </section>
      <section className="widget">
        <div className="w-head">Today · {todayName}</div>
        {today.open.length ? list(today.open) : <p className="muted">Nothing in your plan is open today.</p>}
      </section>
      {today.next && (
        <section className="widget">
          <div className="w-head">Next open · {days[today.next.weekday]}</div>
          {list(today.next.groups)}
        </section>
      )}
      {today.unknown.map((g) => <p className="muted" key={g.source.id}>Open days unknown for {g.source.name}.</p>)}
      {skipped}
      <div className="kv-row">
        <span className="muted">{text.other}</span>
        <a className="text-btn" href={`#/game/${game.id}/plan/sources`}>Open by source</a>
      </div>
    </div>
  );
}
