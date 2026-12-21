import { uiDate } from '../labels.js';
import { StatValue, PanelNote } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { useEffect, useState } from 'react';
import { versionOptions, changesFor, build, KIND_LABEL } from '../patchChanges.js';
import { buildFor } from '../character.js';
import shared from '../../electron/patchchanges.cjs';
import links from '../../electron/links.cjs';

// Patch changes (docs/specs/98.md): hva de offisielle patchnotatene endret for karakterene dine.
// Dataene kommer fra mod.patchChanges (fylt av ukesjekken). Prøverader (demoRows) brukes bare i demo-modus og bare for en versjon som ikke er lest i filen.
const fmtDay = (d) => uiDate(`${d}T00:00:00Z`, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function PatchChanges({ game, mod, owned = [], builds, demoRows = null, now = Date.now(), version: v0, scope: s0 }) {
  const data = mod?.patchChanges;
  const options = versionOptions(game, data, now);
  const [pickV, setVersion] = useState(v0 || null);
  const [scope, setScope] = useState(s0 || 'roster');
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod?.loadDetails?.().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);

  const version = options.includes(pickV) ? pickV : options[0] || null;
  const chars = mod?.characters || [];
  const all = scope === 'all';
  let res = changesFor(data, version, owned, all, chars);
  let mine = res.state === 'unknown' || all ? changesFor(data, version, owned, false, chars) : res;
  let demo = false;
  if (res.state === 'unknown' && Array.isArray(demoRows) && demoRows.length && version) {
    const entry = { checked: true, source: null, changes: demoRows.filter((c) => shared.KINDS.includes(c.kind)) };
    res = build(entry, owned, all, chars); mine = build(entry, owned, false, chars); demo = true;
  }
  const unknown = res.state === 'unknown';
  const updated = !unknown && !demo && data?.updated ? data.updated : null;
  const touched = new Set(mine.rows.map((r) => r.char)).size;
  const byId = new Map(chars.map((c) => [c.id, c]));
  const level = (id) => buildFor(builds, details?.characters?.[id])?.level ?? null;
  const label = (c) => (mod?.label ? mod.label(c.name) : c.name);
  const open = (id) => { location.hash = `#/game/${game.id}/characters/${id}`; };

  return (
    <div className="patch-changes-page">
      <p className="muted">What the official patch notes changed for your characters.</p>
      {all || owned.length > 0 ? null : (
        <div className="empty">
          <span>No characters marked as owned.</span>
          <span className="muted">Mark your characters to see what changed for them.</span>
          <span><a className="btn" href={`#/game/${game.id}/characters/roster`}>Open roster</a></span>
        </div>
      )}
      {(all || owned.length > 0) && (
        <>
          <div className="set-buttons" role="group" aria-label="Version and scope">
            {options.map((o) => <button key={o} className={`chip${o === version ? ' on' : ''}`} onClick={() => setVersion(o)}>{o}</button>)}
            {[['roster', 'Your roster'], ['all', 'Everyone']].map(([k, t]) => <button key={k} className={`chip${k === scope ? ' on' : ''}`} onClick={() => setScope(k)}>{t}</button>)}
          </div>
          <div className="statbar kpis">
            <div className="stat"><StatValue state={valueState({ value: unknown ? null : mine.rows.length })} /><div className="label">Changes for your roster</div></div>
            <div className="stat"><StatValue state={valueState({ value: unknown ? null : touched })} /><div className="label">Characters touched</div></div>
            <div className="stat"><StatValue state={valueState({ value: version })} /><div className="label">Version</div></div>
          </div>
          {unknown && <PanelNote text={version ? `The notes for version ${version} are not checked yet.` : 'No version known.'} />}
          <section className="widget">
            <div className="w-head">Version {version}{updated && <span className="w-note">Checked {fmtDay(updated)}</span>}</div>
            {unknown && <div className="kv-row">Unknown</div>}
            {res.state === 'none' && <div className="kv-row">No character changes in version {version}.</div>}
            {res.state === 'none-owned' && <><div className="kv-row">Nothing changed for your roster in version {version}.</div><div className="kv-row muted">{res.hidden} {res.hidden === 1 ? 'change' : 'changes'} for characters you do not own.</div></>}
            {res.state === 'list' && (
              <div className="roster-wrap">
                <table className="roster">
                  <tbody>
                    {res.rows.map((r, i) => {
                      const c = byId.get(r.char);
                      const lv = level(r.char);
                      return (
                        <tr key={`${r.char}-${i}`} onClick={() => open(r.char)}>
                          <td>
                            <span className="roster-name">
                              <img className="roster-ico" src={c?.icon || c?.remote} alt="" loading="lazy" />
                              <a href={`#/game/${game.id}/characters/${r.char}`} onClick={(e) => e.stopPropagation()}>{c ? label(c) : r.char}</a>
                            </span>
                          </td>
                          <td><span className={r.kind === 'adjustment' ? 'chip strong' : 'chip'}>{KIND_LABEL[r.kind]}</span></td>
                          <td>{r.text}</td>
                          <td className="muted">{lv !== null ? `Level ${lv}` : ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {res.source && links.isSafeExternal(res.source) && <div className="kv-row"><a className="text-btn" href={res.source} target="_blank" rel="noreferrer">Official notes</a></div>}
          </section>
        </>
      )}
    </div>
  );
}
