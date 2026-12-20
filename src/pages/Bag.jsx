import { useEffect, useMemo, useState } from 'react';
import { needByMaterial, rows as bagRows, kpis as bagKpis, MAX_COUNT } from '../bag.js';
import { surplusFor, surplusText } from '../surplus.js';
import { valid } from '../upgrades.js';
import { uiDate } from '../labels.js';

const dateOf = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const timeOf = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const LEVEL = { high: ['chip up', 'High'], medium: ['chip', 'Medium'], unrated: ['chip', 'Not rated'], typed: ['chip', 'Typed'] };
const STATE = { enough: ['chip up', 'Enough'], 'not-needed': ['chip', 'Not needed'], 'not-read': ['chip', 'Not read'] };

// Progress › Plan › Bag (idea 99): what the scanner read from the inventory, against what the upgrade plan needs.
export default function Bag({ gameId, mod, plan, bag, scannerOn, setBag }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);
  const mine = bag?.[gameId];
  const queue = useMemo(() => (plan || []).filter(valid), [plan]);
  const needs = useMemo(() => (details ? needByMaterial(queue, details) : {}), [queue, details]);
  const list = useMemo(() => bagRows(mine, needs, details), [mine, needs, details]);
  const surplus = surplusFor(mod.plan, mine, needs, queue, details);
  return <BagView rows={list} surplus={surplus} last={lastRead(mine, details)} scannerOn={scannerOn} set={(id, value) => setBag(gameId, id, value)} />;
}

// The newest read: { at, name } or null. Typed counts are not reads.
function lastRead(bag, details) {
  const scanned = Object.entries(bag?.items || {}).filter(([, e]) => e.src === 'scan');
  const held = Object.entries(bag?.held || {});
  const all = [...scanned.map(([id, e]) => [id, e.at]), ...held.map(([id, e]) => [id, e.at])].sort((a, b) => b[1] - a[1]);
  return all.length ? { at: all[0][1], name: details?.materials?.[all[0][0]]?.name || `Material ${all[0][0]}` } : null;
}

// Selve visningen, uten data, så render-testen kan sjekke klassene (test/bag-render.test.mjs).
export function BagView({ rows, last, scannerOn, set, surplus }) {
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const stats = bagKpis(rows);
  const parsed = /^\d{1,5}$/.test(draft.trim()) ? Number(draft) : null;
  const ok = parsed !== null && parsed <= MAX_COUNT;
  const save = (id) => { if (ok) { set(id, parsed); setEditing(null); } };
  const edit = (r) => { setEditing(r.id); setDraft(r.have === null ? '' : String(r.have)); };

  return (
    <div className="plan bag">
      <h3>Bag</h3>
      <p className="muted">Material counts read from the inventory screen in the game. Atlas stores only the numbers.</p>
      {rows.length === 0 ? (
        <div className="empty">
          <span>No bag counts yet</span>
          <span className="muted">{scannerOn ? 'Open the inventory in the game with the scanner on and select a material.' : 'Turn on the scanner in Settings to read bag counts.'}</span>
        </div>
      ) : (
        <>
          <div className="statbar kpis">
            <div className="stat"><div className="big">{stats.items}</div><div className="label">Items read</div></div>
            <div className="stat"><div className="big">{stats.short}</div><div className="label">Short for your plan</div></div>
            <div className="stat"><div className="big">{stats.check}</div><div className="label">To check</div></div>
          </div>
          <section className="widget">
            <div className="w-head">Bag<span className="w-note">Have and need for your upgrade plan</span></div>
            <div className="roster-wrap flat">
              <table className="roster">
                <thead>
                  <tr><th>Material</th><th className="num">Have</th><th className="num">Need</th><th>Status</th><th>Read</th><th /></tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const [stateCls, stateText] = r.state === 'short' ? ['chip strong', `Short ${r.short.toLocaleString('en-GB')}`] : STATE[r.state];
                    const [levelCls, levelText] = r.level ? LEVEL[r.level] : [null, null];
                    return [
                      <tr key={r.id}>
                        <td>{r.name}{r.held && <> <span className="chip down">Check</span></>}</td>
                        <td className="num">{editing === r.id
                          ? <input className="search" inputMode="numeric" placeholder="Count" aria-label={`Count of ${r.name}`} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save(r.id)} />
                          : r.have === null ? <span className="muted">Unknown</span> : r.have.toLocaleString('en-GB')}</td>
                        <td className="num">{r.need ? r.need.toLocaleString('en-GB') : <span className="muted">0</span>}</td>
                        <td><span className={stateCls}>{stateText}</span></td>
                        <td>{levelCls ? <><span className={levelCls}>{levelText}</span> <span className="muted">{dateOf(r.at)}</span></> : <span className="muted">Unknown</span>}</td>
                        <td>
                          {editing === r.id ? (
                            <>
                              <button className="btn small" disabled={!ok} onClick={() => save(r.id)}>Save</button>{' '}
                              <button className="btn ghost small" onClick={() => { set(r.id, null); setEditing(null); }}>Remove</button>
                            </>
                          ) : <button className="btn ghost small" onClick={() => edit(r)}>Edit</button>}
                        </td>
                      </tr>,
                      r.held && (
                        <tr key={`${r.id}-held`}>
                          <td colSpan={6}>
                            <span className="muted">Read as {r.held.value.toLocaleString('en-GB')}. Low confidence.</span>{' '}
                            <button className="btn small" onClick={() => set(r.id, r.held.value)}>Use {r.held.value.toLocaleString('en-GB')}</button>{' '}
                            <button className="btn ghost small" onClick={() => set(r.id, 'dismiss')}>Dismiss</button>
                          </td>
                        </tr>
                      ),
                    ];
                  })}
                </tbody>
              </table>
            </div>
            <p className="muted small">Tiers are counted separately. Crafting is not counted.</p>
          </section>
        </>
      )}
      {surplus && <SurplusView {...surplus} />}
      <section className="widget">
        <div className="w-head">How it reads</div>
        <p className="muted">Open the inventory in the game and select a material. Atlas reads the selected item when the screen stands still. Atlas never clicks for you.</p>
        <p className="muted">{last ? `Last read ${dateOf(last.at)} ${timeOf(last.at)} · ${last.name}` : 'Last read: Unknown'}</p>
      </section>
    </div>
  );
}

const chips = { needed: 'chip strong', optional: 'chip', rescan: 'chip down' };

export function SurplusView({ rows = [], unknown }) {
  return (
    <section className="widget">
      <div className="w-head">Surplus<span className="w-note">After every step in your upgrade plan</span></div>
      {unknown || !rows.length ? (
        <div className="empty">
          <span>{unknown ? 'Surplus unknown' : 'No surplus'}</span>
          <span className="muted">{unknown ? 'A step in your upgrade plan has unknown costs.' : 'Nothing in your bag is above what your plan needs.'}</span>
        </div>
      ) : (
        <>
          <div className="roster-wrap flat">
            <table className="roster">
              <thead><tr><th>Material</th><th className="num">Left over</th><th>Suggestion</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map(row => {
                  const text = surplusText(row);
                  return (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td className="num">{text.have}</td>
                      <td>{text.action}
                        {row.state !== 'rescan' && <div className="muted">{row.ratio} {row.name} make 1 {row.toName}</div>}
                      </td>
                      <td><span className={chips[row.state]}>{text.chip}</span>
                        {row.state === 'needed' && <div className="muted">Plan is short {row.toShort}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted">Atlas never crafts for you. Read the material again after crafting.</p>
        </>
      )}
    </section>
  );
}
