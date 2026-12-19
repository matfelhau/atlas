import { rosterStatus, nextUp, tally, tabList, STEPS } from '../scanRoster.js';
import { ageText } from '../roster.js';

const STATE = { complete: ['chip up', 'Complete'], partial: ['chip', 'Partial'], none: ['chip', 'Not scanned'] };
const DAY = 86_400_000;

// Kortet "Open in game now": neste karakter å åpne, eller beskjed om hva som hindrer skanning.
export function OpenNow({ rows, scannerOn, playing, now = Date.now(), gameName, bondTab }) {
  const next = nextUp(rows, bondTab);
  const done = rows.length > 0 && !next;
  const oldest = done ? Math.min(...rows.map((r) => r.scanned || now)) : null;
  const age = oldest === null ? null : Math.max(0, Math.floor((now - oldest) / DAY));
  return (
    <div className="widget">
      <div className="w-head"><span>Open in game now</span></div>
      {next ? <p>Open <b>{next.name}</b> and look at {tabList(next.tabs)}.</p>
        : done && <p>All {rows.length} owned characters are scanned.</p>}
      {done && age !== null && <p className="muted">Oldest scan: {ageText(age)}.</p>}
      {!scannerOn && <p className="muted">Turn on Read character screens in <a className="text-btn" href="#/settings/games">Settings</a>.</p>}
      {scannerOn && !playing && next && <p className="muted">Start {gameName} to scan.</p>}
    </div>
  );
}

export function Empty({ line, hint, onCards }) {
  return (
    <div className="empty">
      <span>{line}</span>
      {hint && <span className="muted">{hint}</span>}
      {onCards && <span><button className="btn" onClick={onCards}>Open characters</button></span>}
    </div>
  );
}

// Presentasjonsdel: rows fra rosterStatus. Testes uten data i test/scan-roster-render.test.mjs.
export function ScanStatusView({ rows, demo, scannerOn, playing, onCards, icons = {}, now, gameName }) {
  if (demo) return <Empty line="Demo data has no scan status." hint="Turn off demo data in Settings to see what your own scans cover." />;
  if (!rows.length) return <Empty line="Mark characters as owned to build a scan list." onCards={onCards} />;
  const t = tally(rows);
  return (
    <div className="scan-status">
      <div className="page-head"><h2>Scan status</h2><span className="muted">{t.complete} of {t.total} characters fully scanned.</span></div>
      <OpenNow rows={rows} scannerOn={scannerOn} playing={playing} now={now} gameName={gameName} />
      <div className="widget">
        {rows.map((r) => {
          const [cls, word] = STATE[r.state];
          return (
            <div className="plan-row" key={r.id}>
              <span />
              {icons[r.id] ? <img src={icons[r.id]} alt="" loading="lazy" /> : <span className="ph" />}
              <div className="plan-what">
                <b>{r.name}</b>
                <div>
                  {STEPS.map((s) => (
                    <span key={s.key} className={r.done.includes(s.key) ? 'chip strong' : 'chip'}>{s.tab}</span>
                  ))}
                </div>
                {r.hand.length > 0 && <span className="muted">Entered by hand: {tabList(STEPS.filter((s) => r.hand.includes(s.key)).map((s) => s.tab))}.</span>}
              </div>
              <span />
              <div className="plan-when">
                <span className={`muted${r.stale ? ' stale' : ''}`}>{r.scanned ? `Scanned ${ageText(Math.max(0, Math.floor(((now ?? Date.now()) - r.scanned) / DAY))).toLowerCase()}` : 'Never'}</span>
              </div>
              <span><span className={cls}>{word}</span></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// characters: mod.characters, owned: id-er, builds: state.builds[game], enkaOf: karakter -> spillets id.
export default function ScanStatus({ characters, owned, builds, enkaOf, scannerOn, playing, onCards, gameName }) {
  const now = Date.now();
  const rows = rosterStatus(characters, owned, builds, { now, enkaOf });
  const icons = Object.fromEntries(characters.map((c) => [c.id, c.icon || c.remote]));
  return <ScanStatusView rows={rows} demo={builds?.demo === true} scannerOn={scannerOn} playing={playing} onCards={onCards} icons={icons} now={now} gameName={gameName} />;
}
