import React, { useEffect, useState } from 'react';
import { buildsByChar } from '../roster.js';
import { charHref } from '../character.js';
import { matrix, biggestGaps, firstCell, fillText, gapDate, gapKpis } from '../gaps.js';

const centered = { textAlign: 'center' };

function Empty({ gameId }) {
  return <div className="empty">
    <div>No characters yet</div>
    <div className="muted">Mark the characters you own to see your gaps.</div>
    <a className="btn" href={`#/game/${gameId}/characters/roster`}>Open characters</a>
  </div>;
}

function Cell({ cell, label, selected, onClick }) {
  if (cell.state === 'none') return <span className="muted">None exist</span>;
  const gap = cell.state === 'gap';
  const text = gap ? 'Gap' : cell.built.length;
  return <button className={'chip' + (gap ? ' strong' : '') + (selected ? ' on' : '')}
    aria-pressed={selected} aria-label={label + ', ' + text} onClick={onClick}>{text}</button>;
}

function Members({ cell, gameId, m, nameOf }) {
  const groups = [
    ['Built', cell.built],
    ['Owned, not built', [...cell.owned, ...cell.unread]],
    ['Not owned', cell.missing],
  ];
  return groups.map(([label, ids]) => <div key={label}>
    <div className="label">{label}</div>
    {!ids.length && <div className="kv-row muted">None</div>}
    {ids.map(id => <div key={id} className="kv-row">
      <a href={charHref(gameId, id)}>{nameOf(id)}</a>
      {m.byId[id].kind !== 'missing' && <span className="muted">
        {m.byId[id].level == null ? 'Level unknown' : 'Level ' + m.byId[id].level}
      </span>}
    </div>)}
  </div>);
}

export function GapsView({ gameId, m, roles, elements, gaps, nameOf, picked, onPick }) {
  if (!m.hasOwned) return <Empty gameId={gameId} />;
  const { built, gaps: count, filled, cells } = gapKpis(m);
  if (!cells) return <div className="empty">
    <div>Coverage unknown</div>
    <div className="muted">No characters have both a known role and an element.</div>
    {m.unknownRole.length > 0 && <div className="muted">Role unknown: {m.unknownRole.map(nameOf).join(', ')}.</div>}
    {m.noElement > 0 && <div className="muted">{m.noElement} without an element not shown.</div>}
  </div>;
  const labels = Object.fromEntries(roles.list);
  const title = (element, role) => role ? element + ' ' + labels[role].toLowerCase() : element + ', all roles';
  const active = picked ?? firstCell(m, gaps);
  const selected = active && m.cells[active.role][active.element];
  return <>
    <h3>Roster gaps</h3>
    <div className="muted">Built characters by element and role. An empty cell is a gap.</div>
    <div className="kpis" style={{ display: 'flex', justifyContent: 'space-around', marginTop: 16 }}>
      {[[built, 'Built characters'], [count, 'Gaps'], [filled + ' of ' + cells, 'Cells covered']].map(([value, label]) =>
        <div key={label}><div className="big">{value}</div><div className="label">{label}</div></div>)}
    </div>
    <section className="widget">
      <div className="w-head">By element and role<span className="w-note">Built means level {roles.builtLevel} or higher</span></div>
      <div className="roster-wrap flat">
        <table className="roster" style={{ tableLayout: 'fixed', minWidth: 160 + elements.length * 104 }}>
          <thead><tr>
            <th scope="col" style={{ width: 160 }}><span className="label">Role</span></th>
            {elements.map(([element, icon]) => <th key={element} scope="col" title={element} style={centered}>
              <img src={icon} alt={element} width="24" height="24" />
            </th>)}
          </tr></thead>
          <tbody>{roles.list.map(([role, name]) => <tr key={role} style={{ cursor: 'default' }}>
            <th scope="row" className="label">{name}</th>
            {elements.map(([element]) => <td key={element} style={centered}>
              <Cell cell={m.cells[role][element]} label={title(element, role)}
                selected={active?.role === role && active.element === element} onClick={() => onPick({ role, element })} />
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <div className="muted" style={{ marginTop: 12 }}>
        <div>Shows usual roles, not team combinations.</div>
        <div>Roles from {roles.source}, updated {gapDate(new Date(roles.updated + 'T12:00:00'))}.</div>
        {m.unknownRole.length > 0 && <div>Role unknown: {m.unknownRole.map(nameOf).join(', ')}.</div>}
        {m.noElement > 0 && <div>{m.noElement} without an element not shown.</div>}
      </div>
    </section>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16, marginTop: 16, alignItems: 'start' }}>
      <section className="widget">
        <div className="w-head">Biggest gaps</div>
        {!gaps.length && <div>No gaps<div className="muted">Every element and role has a built character.</div></div>}
        {gaps.map(({ key, element, role, fill }) => {
          const name = fill.id && nameOf(fill.id);
          const line = fillText(fill, name);
          return <div key={key} className="kv-row"><div>
            <div>{title(element, role)}</div>
            <div className="muted">{name ? <><a href={charHref(gameId, fill.id)}>{name}</a>{line.slice(name.length)}</> : line}</div>
          </div></div>;
        })}
      </section>
      {selected && <section className="widget">
        <div className="w-head">{title(active.element, active.role)}</div>
        <Members cell={selected} gameId={gameId} m={m} nameOf={nameOf} />
      </section>}
    </div>
  </>;
}

export async function loadGapDetails(mod) {
  try {
    return (await mod.loadDetails()) ?? null;
  } catch {
    return null;
  }
}

export function DetailsState({ details }) {
  if (details === undefined) return <div className="empty muted">Loading</div>;
  return <div className="empty">
    <div>Coverage unknown</div>
    <div className="muted">Could not load character details. Reopen Gaps to try again.</div>
  </div>;
}

export default function RosterGaps({ gameId, mod, owned, builds, banners, last }) {
  const [details, setDetails] = useState();
  const [picked, onPick] = useState(null);
  const hasOwned = owned.length > 0;
  useEffect(() => {
    if (!hasOwned) return;
    let live = true;
    setDetails(undefined);
    loadGapDetails(mod).then(d => { if (live) setDetails(d); });
    return () => { live = false; };
  }, [mod, hasOwned]);
  if (!hasOwned) return <Empty gameId={gameId} />;
  if (!details) return <DetailsState details={details} />;
  const byId = buildsByChar(mod.characters, builds, c => details.characters?.[c.id]);
  const elements = mod.elements.map(([name, icon]) => [name, mod.elementIcon?.(name) ?? icon]);
  const m = matrix(mod.characters, owned, byId, mod.roles, elements);
  const gaps = biggestGaps(m, mod.roles, elements, banners, last, Date.now());
  const nameOf = id => mod.label?.(m.byId[id].name) ?? m.byId[id].name;
  return <GapsView gameId={gameId} m={m} roles={mod.roles} elements={elements} gaps={gaps}
    nameOf={nameOf} picked={picked} onPick={onPick} />;
}
