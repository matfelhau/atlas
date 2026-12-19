import { useState } from 'react';
import { Toggle } from '../settingsParts.jsx';
import { checks, accuracy, canTest, fieldLabel, testSummary, forGame, emptyHint, noTest, LAYOUT_WARN } from '../scannerHealth.js';

const CHIP = { ok: 'chip up', warn: 'chip down', unknown: 'chip' };

// Scanner › Health. Tar skannerloggen og tilstanden fra state; testlesingen går via window.atlas.scanTest og lagrer ingenting.
export default function ScannerHealth({ game, mod, state }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const info = state.scanner?.[game.id] || {};
  const log = forGame(state.scanlog, game.id);
  const run = async () => {
    setBusy(true);
    try { setResult(await window.atlas.scanTest(game.id)); } catch { setResult({ ok: false, error: noTest(game.short) }); } finally { setBusy(false); }
  };
  return (
    <Health
      log={log} now={Date.now()} result={result} busy={busy}
      name={game.short} scan={mod?.scan}
      ctx={{ gameName: game.short, scannerOn: !!state.settings?.scanner, running: !!info.running, size: info.size || null, sizeAt: info.sizeAt || null, cost: info.cost || null, yields: !!info.yields }}
      setScanner={(v) => window.atlas.setSetting('scanner', v)}
      test={run}
      clear={() => window.atlas.clearScanlog(game.id).then((done) => { if (done) setResult(null); })}
    />
  );
}

// Selve siden, uten datalasting (render-test i test/scanner-render.test.mjs).
export function Health({ log, now, ctx, name = ctx.gameName, scan, result, busy = false, setScanner, test, clear }) {
  const rows = checks(log, ctx);
  const acc = accuracy(log, now, Object.keys(scan?.screens || {}));
  const can = canTest(ctx);
  const empty = !log.entries.length;
  const warn = rows.find((r) => r.id === 'layout' && r.state === 'warn');
  return (
    <div className="scanner">
      <p className="muted">Checks that the scanner can read your character screens.</p>
      {!ctx.scannerOn && <ScannerOff setScanner={setScanner} />}
      <section className="widget">
        <div className="w-head">Scanner health</div>
        {rows.map((r) => (
          <div key={r.id} className="set-row">
            <div className="set-title">{r.label}</div>
            <div className="set-control"><span className={CHIP[r.state]}>{r.text}</span></div>
          </div>
        ))}
        {warn && <p className="muted">{LAYOUT_WARN}</p>}
      </section>
      <section className="widget">
        <div className="w-head">Accuracy<span className="w-note">Last 30 days</span></div>
        {empty ? (
          <div className="empty">
            <span>No reads yet.</span>
            <span className="muted">{emptyHint(name)}</span>
          </div>
        ) : (
          <div className="roster-wrap flat">
            <table className="roster">
              <thead>
                <tr><th>Screen</th><th className="num">Reads</th><th className="num">Corrected</th><th className="num">Accuracy</th></tr>
              </thead>
              <tbody>
                {acc.map((a) => (
                  <tr key={a.screen}>
                    <td>{scan.screens[a.screen]}</td>
                    <td className="num">{a.reads}</td>
                    <td className="num">{a.corrected}</td>
                    <td className="num">{a.pct === null ? <span className="muted">Not enough reads</span> : `${a.pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="widget">
        <div className="w-head">Test</div>
        <div className="set-buttons">
          <button className="btn" disabled={!can.ok || busy} title={can.ok ? undefined : can.reason} onClick={test}>Test a read</button>
          <button className="btn danger" disabled={empty} onClick={clear}>Clear log</button>
        </div>
        {!can.ok && <p className="muted">{can.reason}</p>}
        {result && (
          <div className="scan-result" aria-live="polite">
            <p>{testSummary(result, name)}</p>
            {result.ok && result.fields.map((f) => (
              <div key={f.field} className="kv-row"><span className="muted">{fieldLabel(f.field, scan)}</span><b>{f.value}</b></div>
            ))}
            {result.ok && <p className="muted">Nothing was saved.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

// Banneret når skanneren er av, delt av Health og Activity.
export function ScannerOff({ setScanner }) {
  return (
    <section className="widget">
      <div className="set-row">
        <div>
          <div className="set-title">Scanner is off</div>
          <div className="set-text">Turn on Read character screens to read new values. What was read before still shows here.</div>
        </div>
        <div className="set-control"><Toggle label="Read character screens" on={false} onChange={setScanner} /></div>
      </div>
    </section>
  );
}
