import { useEffect, useState } from 'react';
import { ruleRows, previewRows, singleRows, changeChip, biggestRows, programRows, dirty, idleHint, idleNote, savedRules } from './trackRules.js';
import { duration } from './time.js';

const RULE_NOTE = 'Rules change what Atlas shows. Switch back any time.';

// Viser regler, forhåndsvisning, største endringer og målte programmer. Uten data selv, så den kan tegnes i tester.
export function TrackingRulesView({ draft, saved, report, programs, games = [], onPick, onSave, onReset }) {
  const rows = previewRows(report);
  const hint = idleHint(report, draft);
  return (
    <>
      <section className="widget">
        <div className="w-head">What counts as playing<span className="w-note">Saved sessions are never changed</span></div>
        {ruleRows(draft).map((r) => (
          <div key={r.key} className="set-row">
            <div>
              <div className="set-title">{r.title}</div>
              <div className="set-text">{r.text}</div>
              {r.key === 'idleTimeout' && hint && <div className="set-text muted">{hint}</div>}
            </div>
            <div className="set-control">
              <select className="btn" aria-label={r.title} value={r.value} onChange={(e) => onPick(r.key, Number(e.target.value))}>
                {r.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>
        ))}
        <div className="set-row">
          <div className="set-text muted">{RULE_NOTE}</div>
          <div className="set-control set-buttons">
            <button className="btn ghost small" disabled={!dirty(saved, draft)} onClick={onReset}>Reset</button>
            <button className="btn primary small" disabled={!dirty(saved, draft)} onClick={onSave}>Save rules</button>
          </div>
        </div>
      </section>

      <section className="widget">
        <div className="w-head">Preview on your last 30 days<span className="w-note">{idleNote(report)}</span></div>
        {!report || (report.before.sessions === 0 && report.after.sessions === 0) ? (
          <div className="empty">
            <span>No play in the last 30 days.</span>
            <span className="muted">The preview fills in once Atlas has recorded sessions.</span>
          </div>
        ) : (
          <>
            <div className="statbar kpis">
              <div className="stat"><div className="big">{duration(report.after.ms)}</div><div className="label">With these rules</div><span className="chip">{changeChip(report)}</span></div>
              <div className="stat"><div className="big">{duration(report.before.ms)}</div><div className="label">With saved rules</div></div>
            </div>
            {rows.map((r) => <div key={r.label} className="kv-row"><span>{r.label}</span><b className="num">{r.before} to {r.after}</b></div>)}
            {singleRows(report).map((r) => <div key={r.label} className="kv-row"><span>{r.label}</span><b className="num">{r.value}</b></div>)}
          </>
        )}
      </section>

      <section className="widget">
        <div className="w-head">Biggest changes</div>
        {biggestRows(report, games).length === 0 ? (
          <div className="empty">
            <span>No day changes.</span>
            <span className="muted">Pick another rule to see its effect.</span>
          </div>
        ) : biggestRows(report, games).map((r) => <div key={r.key} className="kv-row"><span>{r.label}</span><b className="num">{r.value}</b></div>)}
      </section>

      <section className="widget">
        <div className="w-head">Tracked programs<span className="w-note">Launchers are not counted</span></div>
        {programs.length === 0 ? (
          <div className="empty">
            <span>No games yet.</span>
            <span className="muted">Add a game under Games.</span>
          </div>
        ) : programs.map((p) => (
          <div key={`${p.game}|${p.exe}`} className="kv-row">
            <span><b className="num">{p.exe}</b> <span className="muted">{p.game}</span></span>
            <span className={p.counted ? 'chip up' : 'chip'}>{p.counted ? 'Counted' : 'Not tracked'}</span>
          </div>
        ))}
      </section>
    </>
  );
}

// Henter forhåndsvisningen fra main (bare lesing) når siden åpnes og etter hvert valg. Ingenting lagres før «Save rules».
export default function TrackingRules({ games, settings, onSave }) {
  const saved = savedRules(settings);
  const [draft, setDraft] = useState(saved);
  const [report, setReport] = useState(null);
  const key = JSON.stringify([draft, saved]);
  useEffect(() => {
    let live = true;
    window.atlas.trackRulesPreview(draft).then((r) => { if (live) setReport(r); }).catch(() => { if (live) setReport(null); });
    return () => { live = false; };
  }, [key, games.length]);
  // Når lagrede regler endres utenfra (lagring, annen kilde), følger utkastet med hvis det ikke var rørt.
  const savedKey = JSON.stringify(saved);
  useEffect(() => { setDraft(saved); }, [savedKey]);
  return (
    <TrackingRulesView
      draft={draft} saved={saved} report={report} games={games}
      programs={programRows(games, settings.disabledGames)}
      onPick={(k, v) => setDraft({ ...draft, [k]: v })}
      onReset={() => setDraft(saved)}
      onSave={() => onSave(saved, draft)}
    />
  );
}
