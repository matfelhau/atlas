import { uiDate } from '../labels.js';
import { useState } from 'react';
import { Row } from '../settingsParts.jsx';

const STATUS = { newer: ['File is newer', 'up'], new: ['New', 'gold'], same: ['Same', ''], older: ['Mine is newer', 'down'] };
const SECTION_NAMES = { notes: 'Notes', plan: 'Upgrade plans', obtained: 'Obtained dates', pulls: 'Pull data', teams: 'Teams', targets: 'Build targets', savings: 'Savings', journal: 'Journal', events: 'Events' };

const when = (iso) => (iso ? uiDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }) : 'unknown date');
const line = (b) => (b ? [b.level != null && `Lv ${b.level}`, b.cons != null && `C${b.cons}`].filter(Boolean).join(', ') || 'No details' : 'Not on this PC');

// Import: choose or drop a file, see what will happen, then merge (nothing is lost) or replace.
export function ImportPanel() {
  const [res, setRes] = useState(null);
  const [choices, setChoices] = useState({});
  const [withSettings, setWithSettings] = useState(false);
  const [done, setDone] = useState(null);
  const [over, setOver] = useState(false);
  const show = (r) => { if (r) { setRes(r); setChoices({}); setWithSettings(false); setDone(null); } };
  const pick = async () => show(await window.atlas.importPick());
  const drop = async (e) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) show(await window.atlas.importText(await f.text(), f.name));
  };
  const apply = async (mode) => {
    const counts = await window.atlas.importApply({ mode, settings: withSettings, choices });
    if (!counts) return;
    setDone(counts);
    setRes(null);
  };
  const cancel = () => { window.atlas.importCancel(); setRes(null); };
  const p = res?.ok ? res.preview : null;

  return (
    <div className="xfer-import">
      <div className={`xfer-drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <div className="set-text">Drop an .atlas file here, or</div>
        <button className="btn" onClick={pick}>Choose file</button>
      </div>
      {res && !res.ok && <div className="xfer-error" role="alert">{res.error}</div>}
      {done && <div className="set-text">Imported: {done.sessions} sessions, {done.builds} characters, {done.other} other items{done.settings ? `, ${done.settings} settings` : ''}. Nothing of yours was removed.</div>}
      {p && (
        <div className="xfer-preview">
          <div className="xfer-head">
            <span className="set-title">Preview of {res.name}</span>
            <span className="set-text">Made {when(p.exported)}{p.app ? ` by Atlas ${p.app}` : ''}</span>
          </div>
          <div className="xfer-stats">
            <div><b>{p.sessions.add}</b><span>new sessions{p.sessions.duplicate ? ` (${p.sessions.duplicate} already here)` : ''}</span></div>
            <div><b>{p.builds.filter((b) => b.status === 'new' || b.status === 'newer').length}</b><span>characters added or updated</span></div>
            <div><b>{(p.lists.owned || 0) + (p.lists.wishlist || 0)}</b><span>owned or wishlist items added</span></div>
            <div><b>{p.sections.reduce((n, s) => n + s.add, 0)}</b><span>other items added</span></div>
          </div>
          {p.sections.some((s) => s.add) && <div className="set-text">Also adds: {p.sections.filter((s) => s.add).map((s) => `${SECTION_NAMES[s.key] || s.key} (${s.add})`).join(', ')}. Things you already have are kept.</div>}
          {p.builds.map((b) => {
            const [label, tone] = STATUS[b.status];
            const use = choices[b.id] || (b.status === 'new' || b.status === 'newer' ? 'file' : 'mine');
            return (
              <div className="xfer-row" key={b.id}>
                <div className="xfer-who">
                  <div className="set-title">{b.name}</div>
                  <div className="set-text">File: {line(b.file)}. This PC: {line(b.mine)}</div>
                </div>
                <span className={`chip ${tone}`}>{label}</span>
                <div className="seg small" role="group" aria-label={`Use for ${b.name}`}>
                  <button className={use === 'file' ? 'on' : ''} aria-pressed={use === 'file'} onClick={() => setChoices({ ...choices, [b.id]: 'file' })}>Use file</button>
                  <button className={use === 'mine' ? 'on' : ''} aria-pressed={use === 'mine'} onClick={() => setChoices({ ...choices, [b.id]: 'mine' })}>Keep mine</button>
                </div>
              </div>
            );
          })}
          {p.settings.length > 0 && (
            <label className="xfer-check"><input type="checkbox" checked={withSettings} onChange={(e) => setWithSettings(e.target.checked)} /> Also use the file's settings ({p.settings.length} differ from this PC)</label>
          )}
          <div className="xfer-actions">
            <button className="btn primary" onClick={() => apply('merge')}>Merge, newest wins</button>
            <button className="btn" onClick={() => apply('replace')}>Replace what the file contains</button>
            <button className="btn" onClick={cancel}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExportRows({ state }) {
  const chars = state.builds?.genshin?.demo ? 0 : state.builds?.genshin?.scan?.count || 0;
  return [
    { id: 'export-all', title: 'Export everything', text: `Play time (${state.realSessions} sessions), characters, wishlist and settings as one .atlas file. Move it to a new PC, or keep it as a backup. Demo data is never included.`, action: () => window.atlas.exportAtlas('all') },
    { id: 'export-characters', title: 'Export characters only', text: `Builds (${chars} read), owned, wishlist, targets and plans.`, action: () => window.atlas.exportAtlas('characters') },
    { id: 'export-csv', title: 'Export play time as CSV', text: 'One row per recorded session, for a spreadsheet.', action: () => window.atlas.exportCsv(), label: 'Export CSV' },
  ].map((r) => ({ id: r.id, section: 'data', title: r.title, text: r.text, control: <button className="btn" onClick={r.action}>{r.label || 'Export'}</button> }));
}

export const IMPORT_ROW = { id: 'import', section: 'data', title: 'Import data', text: 'Import an .atlas file. You see what will be added or changed first. Merging never removes anything; sessions already here are skipped, and the newest character scan wins.', node: <><Row title="Import data" text="Import an .atlas file. You see what will be added or changed first. Merging never removes anything." /><ImportPanel /></> };
