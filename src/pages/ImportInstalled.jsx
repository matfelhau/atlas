import { useEffect, useRef, useState } from 'react';
import { TEMPLATE_LIST, MAX } from '../customGames.js';
import { rows as makeRows, filterBySource, counts, selection, addLabel, resultText, markAdded, SOURCE_LABELS, FILTERS } from '../installed.js';

// Settings › Games › Your games › Find installed games (spec 68). Skanningen starter når panelet åpnes (brukeren trykket knappen),
// aldri ved oppstart. initial brukes bare av testene: { scan, picks?, source?, result? }.
export default function ImportInstalled({ state, onClose, onManual, initial = null }) {
  const [scan, setScan] = useState(initial?.scan || null);
  const [picks, setPicks] = useState(initial?.picks || {});
  const [source, setSource] = useState(initial?.source || 'all');
  const [result, setResult] = useState(initial?.result || null);
  const [added, setAdded] = useState(new Set(initial?.added || []));
  const [busy, setBusy] = useState(false);

  const latest = useRef(0);
  const run = async () => {
    const mine = ++latest.current;
    // Hver skanning starter blankt: valg, avkryssing og "lagt til" gjelder bare radene fra den forrige skanningen.
    setScan(null); setResult(null); setAdded(new Set()); setPicks({});
    let next;
    try { next = await window.atlas.installed.scan(); } catch { next = { found: [], sources: [], partial: false }; }
    if (mine === latest.current) setScan(next);
  };
  useEffect(() => { if (!initial?.scan) run(); }, []);

  const found = (scan?.found || []).map((r) => (added.has(r.key) && !r.knownId ? { ...r, knownId: 'added' } : r));
  const all = makeRows(found, picks);
  const list = filterBySource(all, source);
  const c = counts(all);
  const picked = selection(all);
  const real = (state.customGames || []).filter((g) => !g.demo).length;
  const set = (key, patch) => setPicks({ ...picks, [key]: { ...(picks[key] || {}), ...patch } });

  const add = async () => {
    setBusy(true);
    const mine = latest.current;
    let r = null;
    try { r = await window.atlas.installed.add(picked); } catch { r = null; }
    setBusy(false);
    if (mine !== latest.current) return; // en ny skanning har startet: dette svaret gjelder ikke lenger
    // Bare rader main sier er lagt til, markeres som lagt til; alt annet er avvist eller hoppet over ved grensen.
    setAdded(markAdded(added, r));
    setResult(r || { added: [], skipped: picked.map((p) => ({ key: p.key, error: 'failed' })) });
  };

  return (
    <section className="widget import-installed">
      <div className="w-head">Installed games
        <span className="cg-side">
          <span className="w-note">Found on this PC</span>
          <button className="btn ghost small" disabled={!scan || busy} onClick={run}>Scan again</button>
        </span>
      </div>
      <div className="set-text">Atlas reads launcher library files on this PC. It never reads your account, the network or game memory.</div>
      {!scan && <div className="set-text">Looking for games.</div>}
      {scan?.partial && <div className="set-text">The list may be incomplete. Some folders were too large to read.</div>}
      {scan && all.length === 0 && (
        <div className="empty"><div>No installed games found.</div><div className="muted">Atlas looks in Steam, Epic and HoYoPlay folders.</div>
          <button className="btn" onClick={onManual}>Add game by hand</button></div>
      )}
      {scan && all.length > 0 && (
        <>
          <div className="seg small" role="group" aria-label="Source">
            {FILTERS.map((f) => (
              <button key={f} className={source === f ? 'on' : ''} aria-pressed={source === f} onClick={() => setSource(f)}>{f === 'all' ? 'All' : SOURCE_LABELS[f]} {c[f]}</button>
            ))}
          </div>
          <div className="roster-wrap"><table className="roster">
            <thead><tr><th aria-label="Pick" /><th>Game</th><th>Source</th><th>Process</th><th>Template</th></tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.key} className={r.state === 'known' ? 'faded' : ''}>
                <td>{r.state !== 'known' && <button className={r.ticked ? 'toggle on' : 'toggle'} role="switch" aria-checked={r.ticked} aria-label={`Add ${r.name}`} disabled={r.state !== 'ready'} onClick={() => set(r.key, { ticked: !r.ticked })}><i /></button>}</td>
                <td><div>{r.name}</div><div className="set-text">{r.folder}</div></td>
                <td><span className="chip">{SOURCE_LABELS[r.source]}</span></td>
                <td>
                  {r.state === 'known' ? <span className="chip">Already in Atlas</span>
                    : r.processes.length > 1 ? (
                      <select className="btn" aria-label={`Process for ${r.name}`} value={r.process} onChange={(e) => set(r.key, { process: e.target.value })}>
                        {r.processes.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>)
                    : r.processes.length === 1 ? r.process
                    : <><span className="chip down">Process unknown</span> <input className="search" aria-label={`Process for ${r.name}`} placeholder="Game.exe" value={r.process} maxLength={400} onChange={(e) => set(r.key, { process: e.target.value })} /></>}
                </td>
                <td>{r.state !== 'known' && (
                  <select className="btn" aria-label={`Template for ${r.name}`} value={r.template} onChange={(e) => set(r.key, { template: e.target.value })}>
                    {TEMPLATE_LIST.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>)}</td>
              </tr>))}</tbody>
          </table></div>
        </>
      )}
      {real >= MAX && <div className="set-text">You have {MAX} games. Remove one to add another.</div>}
      {result && <div className="set-text">{resultText(result)}</div>}
      <div className="set-buttons">
        {all.length > 0 && <button className="btn primary" disabled={!picked.length || busy || real >= MAX} onClick={add}>{addLabel(picked.length)}</button>}
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    </section>
  );
}
