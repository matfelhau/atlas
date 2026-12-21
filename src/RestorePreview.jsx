import { StatValue, PanelNote } from './Missing.jsx';
import { valueState } from './missing.js';
import { useEffect, useState } from 'react';
import { sessionRow, sectionRow, problemText, longDate, clock, kindLine } from './backups.js';

// Idé 155: Settings › Data › Preview restore. Viser hva en backup ville fjernet, byttet ut og lagt til.
const GROUPS = [['removed', 'Removed', 'Will be removed'], ['replaced', 'Replaced', 'Will be replaced'], ['added', 'Added', 'Will be added']];
const KINDS = ['games', 'sessions', 'builds', 'sections'];
const KIND_TITLE = { games: 'Games', sessions: 'Sessions', builds: 'Builds', sections: 'Sections' };

// Sum av tellingene i en gruppe; null hvis en av dem ikke kan leses (aldri 0 for ukjent).
export const groupTotal = (g) => (KINDS.some((k) => g[k].count === null) ? null : KINDS.reduce((n, k) => n + g[k].count, 0));

const rowText = (kind, r, games) => (kind === 'sessions' ? sessionRow(r, games) : kind === 'sections' ? sectionRow(r) : r.name);

function Group({ id, head, g, skip, games }) {
  const total = groupTotal(g);
  const kinds = KINDS.filter((k) => !skip.includes(k) && g[k].count !== 0);
  return (
    <div className={`restore-group ${id}`}>
      <div className="label">{head} <span className={id === 'removed' && total > 0 ? 'chip down' : 'chip'}>{total === null ? 'Unknown' : total}</span></div>
      {kinds.length === 0 && <div className="muted">Nothing</div>}
      {kinds.map((k) => (
        <div key={k}>
          <div className="kv-row"><b>{g[k].count === null ? KIND_TITLE[k] : kindLine(k, g[k].count)}</b>{g[k].count === null && <span className="muted">Unknown</span>}</div>
          {g[k].rows.map((r, i) => <div key={i} className="kv-row"><span>{rowText(k, r, games)}</span></div>)}
          {g[k].count > g[k].rows.length && <div className="kv-row"><span className="muted">{g[k].count - g[k].rows.length} more</span></div>}
        </div>
      ))}
    </div>
  );
}

// Selve panelet, uten datahenting (testes direkte). preview: svar fra previewRestore, eller null mens det leses.
export function RestoreView({ preview, games = [], saved = '', stale = false, onSave = () => {}, onRestore = () => {}, onCancel = () => {} }) {
  const blocked = !!preview && !preview.ok;
  const g = preview?.groups;
  const skip = [];
  const notes = [];
  if (preview?.untouched?.includes('scans.json')) { skip.push('builds'); notes.push('Builds are not in this backup. Your current builds are kept.'); }
  if (preview?.untouched?.includes('history.json')) notes.push('Build history is not in this backup. Your current build history is kept.');
  const unknownNow = (preview?.currentUnknown || []).length > 0;
  const matches = !!g && !unknownNow && GROUPS.every(([id]) => groupTotal(g[id]) === 0);
  const note = preview?.ok ? `Backup from ${longDate(preview.at)}, ${clock(preview.at)} · compared ${clock(preview.compared || Date.now())}` : '';
  return (
    <section className="widget restore-preview">
      <div className="w-head">
        <span>Restore preview {note && <span className="w-note">{note}</span>}</span>
        <span className="set-buttons">
          {saved && <span className="muted">Saved {saved}</span>}
          <button className="btn ghost small" onClick={onSave}>Save current data first</button>
        </span>
      </div>
      {stale && <div className="kv-row" role="status"><span>The backup or your data changed. Check the new preview and confirm again.</span></div>}
      {!preview && <div className="empty"><span>Reading the backup…</span></div>}
      {blocked && (
        <>
          <div className="empty"><span>This backup cannot be restored.</span><span className="muted">Part of it could not be read. Nothing was changed.</span></div>
          {preview.problems.map((p, i) => <div key={i} className="kv-row"><span>{problemText(p)}</span><span className="chip down">Unreadable</span></div>)}
        </>
      )}
      {preview?.ok && (
        <>
          {unknownNow && <div className="kv-row"><span className="muted">Current data: Unknown</span></div>}
          <div className="statbar kpis">
            {GROUPS.map(([id, label]) => {
              const n = groupTotal(g[id]);
              return <div key={id} className="stat"><StatValue state={valueState({ value: n })} /><div className="label">{label}</div></div>;
            })}
          </div>
          {GROUPS.some(([id]) => groupTotal(g[id]) === null) && <PanelNote text="Some counts could not be read." />}
          {GROUPS.map(([id, , head]) => <Group key={id} id={id} head={head} g={g[id]} skip={skip} games={games} />)}
          {notes.map((t) => <div key={t} className="kv-row"><span className="muted">{t}</span></div>)}
          {matches && <div className="empty"><span>This backup matches your data.</span></div>}
        </>
      )}
      <div className="set-buttons">
        <button className="btn danger" disabled={!preview?.ok} onClick={onRestore}>Restore and restart</button>
        <button className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}

// Henter forhåndsvisningen for den valgte backupen (bare lesing) og laster den på nytt når valget endres.
export default function RestorePreview({ name, games = [], onCancel }) {
  const [preview, setPreview] = useState(null);
  const [saved, setSaved] = useState('');
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let live = true;
    setPreview(null);
    setStale(false);
    window.atlas.previewRestore(name).then((r) => { if (live) setPreview(r || { ok: false, problems: [{ reason: 'unreadable' }] }); }).catch(() => { if (live) setPreview({ ok: false, problems: [{ reason: 'unreadable' }] }); });
    return () => { live = false; };
  }, [name]);
  // Panelet ligger langt nede på siden: hold det i syne når det åpnes eller bytter backup.
  useEffect(() => { if (preview) document.querySelector('.restore-preview')?.scrollIntoView?.({ block: 'start' }); }, [preview]);
  const save = async () => { if (await window.atlas.backupNow()) setSaved(clock(Date.now())); };
  // Bekreftelsen gjelder bare det som ble vist (fingerprint). Er noe endret, kommer en ny forhåndsvisning og en ny bekreftelse kreves.
  const restore = async () => {
    const r = await window.atlas.restoreBackup(name, { confirmed: true, fingerprint: preview?.fingerprint });
    if (r && r.stale) { setPreview(r.preview); setStale(true); }
  };
  return <RestoreView preview={preview} games={games} saved={saved} stale={stale} onSave={save} onRestore={restore} onCancel={onCancel} />;
}
