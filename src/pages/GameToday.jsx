import { coinsNow, shopRows, fmtCoins } from '../realm.js';

// Play › Today: Realm currency (docs/specs/120.md). Ingen inntasting: alt kommer fra teapot-skjermene skanneren leser.
export default function GameToday({ game, realm, demo, scannerOn }) {
  return <Today game={game} entry={demo ? null : realm?.[game.id]} demo={!!demo} scannerOn={!!scannerOn} now={Date.now()} />;
}

// Selve siden, uten datalasting (render-test i test/realm-render.test.mjs).
export function Today({ game, entry, demo, scannerOn, now }) {
  if (!game?.realm) {
    return <div className="empty"><span className="muted">Nothing to show for this game yet.</span></div>;
  }
  const head = (
    <>
      <h3>Realm currency</h3>
      <p className="muted">Serenitea Pot coins against the cap, and what you bought in the realm shop this week.</p>
    </>
  );
  if (demo) {
    return (
      <div className="realm">
        {head}
        <div className="empty">
          <span>Demo data has no realm currency.</span>
          <span className="muted">Turn off demo data in Settings to see your own.</span>
        </div>
      </div>
    );
  }
  const c = coinsNow(entry?.coins, now, game.realm);
  const rows = shopRows(entry?.shop, now, game.checklist?.reset);
  const old = rows.length > 0 && rows.every((r) => r.state === 'old');
  return (
    <div className="realm">
      {head}
      <section className={c.state === 'stale' ? 'widget muted' : 'widget'}>
        <div className="w-head">Coins in the teapot{c.state !== 'unknown' && <span className="w-note">{c.full || (c.exact ? 'Exact' : 'Estimate')}</span>}</div>
        {c.state === 'unknown' ? (
          <>
            <div className="muted">Unknown</div>
            <div className="muted">{c.text}</div>
          </>
        ) : (
          <>
            <div className="kv-row"><b>{fmtCoins(c.value)} / {fmtCoins(c.cap)} cap</b></div>
            <div className="meter"><i style={{ width: `${Math.min(100, (c.value / c.cap) * 100)}%` }} /></div>
            <div className="muted">{c.text}</div>
          </>
        )}
        {!scannerOn && (
          <div className="kv-row">
            <span className="muted">Turn on Read character screens to keep this up to date</span>
            <a className="btn small ghost" href="#/settings">Open settings</a>
          </div>
        )}
      </section>
      <section className="widget">
        <div className="w-head">Shop this week{old && <span className="w-note">New week: not scanned yet</span>}</div>
        {rows.length === 0 ? (
          <>
            <div className="muted">Unknown</div>
            <div className="muted">Open the realm shop in game to read this week's purchases.</div>
          </>
        ) : rows.map((r) => (
          <div key={r.name} className={r.state === 'old' ? 'kv-row muted' : 'kv-row'}>
            <span>{r.qty != null ? `${r.name} × ${r.qty}` : r.name}</span>
            {r.state === 'bought' && <span className="chip up">Bought</span>}
            {r.state === 'not' && <span className="chip">Not bought</span>}
          </div>
        ))}
      </section>
    </div>
  );
}
