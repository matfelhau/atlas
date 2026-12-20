import { useEffect, useState } from 'react';
import { bytesText, cleanedText, totalText, kindRows, backupRow, backupsNote, cleanLabel, canClean, measuredText } from './storage.js';

// Idé 163: Settings › Data › Atlas storage. Measured when it opens and after every clean-up or delete. No timer.
export function StorageView({ report, busy = false, failed = false, cleaned = '', confirm = '', onClean = () => {}, onPreview = () => {}, onAskDelete = () => {}, onDelete = () => {}, onKeep = () => {}, onOpen = () => {}, onClose = () => {} }) {
  const close = <button className="btn ghost small" onClick={onClose}>Close</button>;
  if (!report) {
    return (
      <section className="widget storage-panel">
        <div className="w-head"><span>Atlas storage</span>{close}</div>
        {failed
          ? <div className="empty"><span>Storage could not be measured.</span><span className="muted">Open the data folder to look yourself.</span><button className="btn" onClick={onOpen}>Open folder</button></div>
          : <div className="empty"><span>Measuring…</span></div>}
      </section>
    );
  }
  const rows = kindRows(report);
  return (
    <>
      <section className="widget storage-panel">
        <div className="w-head">
          <span>Atlas storage <span className="w-note">{measuredText(report.at)}</span></span>
          {close}
        </div>
        <div className="kpis">
          <div className="stat"><div className="big">{totalText(report)}</div><div className="label">Used on this PC</div></div>
          <div className="stat"><div className="big">{bytesText(report.freeable)}</div><div className="label">Can be cleared</div></div>
        </div>
        {rows.map((r) => (
          <div key={r.key}>
            <div className="kv-row">
              <span><b>{r.label}</b><br /><span className="muted">{r.hint}</span></span>
              {r.unknown ? <span className="muted num">Unknown</span> : <span className="num">{r.size}</span>}
            </div>
            {!r.unknown && <div className="meter"><i style={{ width: `${r.pct}%` }} /></div>}
          </div>
        ))}
        <div className="set-buttons">
          <button className="btn" disabled={busy || !canClean(report)} onClick={onClean}>{cleanLabel(report)}</button>
          <button className="btn" onClick={onOpen}>Open folder</button>
        </div>
        {cleaned && <div className="kv-row" role="status"><span>{cleaned}</span></div>}
      </section>
      <section className="widget storage-backups">
        <div className="w-head"><span>Backups <span className="w-note">{backupsNote(report)}</span></span></div>
        <div className="kv-row"><span className="muted">Atlas always keeps the newest backup and the newest Before restore copy.</span></div>
        {report.backups.length === 0 && <div className="empty"><span>No backup yet.</span><span className="muted">Atlas makes one every day.</span></div>}
        {report.backups.map((b) => {
          const r = backupRow(b);
          return (
            <div key={b.name}>
              <div className="kv-row">
                <span>{r.title}</span>
                <span className="set-buttons">
                  <span className="num">{r.size}</span>
                  {r.chip === 'Kept' && <span className="chip" title="Atlas always keeps the newest backup and the newest Before restore copy.">Kept</span>}
                  {r.chip === 'Unreadable' && <span className="chip down">Unreadable</span>}
                  {r.canPreview && <button className="btn small" onClick={() => onPreview(b.name)}>Preview</button>}
                  {r.canDelete && <button className="btn ghost small" disabled={busy} onClick={() => onAskDelete(b.name)}>Delete</button>}
                </span>
              </div>
              {confirm === b.name && r.canDelete && (
                <div className="kv-row">
                  <span>Delete this backup? <span className="muted">This cannot be undone.</span></span>
                  <span className="set-buttons">
                    <button className="btn danger small" disabled={busy} onClick={() => onDelete(b.name)}>Delete backup</button>
                    <button className="btn small" onClick={onKeep}>Keep</button>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}

export default function StoragePanel({ onPreview, onClose }) {
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cleaned, setCleaned] = useState('');
  const [confirm, setConfirm] = useState('');
  const take = (r) => { if (r && Array.isArray(r.kinds)) { setReport(r); setFailed(false); } else if (!report) setFailed(true); };
  useEffect(() => { window.atlas.storageUsage().then(take).catch(() => setFailed(true)); }, []);
  const clean = async () => {
    setBusy(true); setConfirm('');
    try {
      const r = await window.atlas.storageClean();
      if (r?.ok && r.report) { take(r.report); setCleaned(cleanedText(r.freed, r.report)); }
    } catch { /* the report stays as it was */ }
    setBusy(false);
  };
  const del = async (name) => {
    setBusy(true);
    try { const r = await window.atlas.storageDeleteBackup(name); if (r?.report) take(r.report); } catch { /* unchanged */ }
    setConfirm(''); setBusy(false);
  };
  return <StorageView report={report} failed={failed} busy={busy} cleaned={cleaned} confirm={confirm}
    onClean={clean} onPreview={onPreview} onAskDelete={setConfirm} onDelete={del} onKeep={() => setConfirm('')} onOpen={() => window.atlas.openDataFolder()} onClose={onClose} />;
}
