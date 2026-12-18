import { summary } from '../savings.js';

const fmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const STATUS = { covered: ['up', 'Covered'], maybe: ['', 'Only with luck'], short: ['down', 'Short'] };

export default function Savings({ game, mod, value, settings = {}, setSettings, wishlist }) {
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const s = summary(game, value, settings, wishlist, names, Date.now());
  const cfg = game.pulls;
  const banner = cfg.banners[0];
  const max = Math.max(1, ...s.series.map((p) => p.pulls), ...s.targets.map((t) => t.worstCum));
  const hasWelkin = game.savings.income.some((i) => i.toggle === 'welkin');
  return (
    <div className="savings">
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{s.have}</div><div className="label">Pulls now</div></div>
        <div className="stat"><div className="stat-value">{s.pity}</div><div className="label">{banner.name} pity</div>{banner.guarantee && <span className="chip">{s.guaranteed ? 'Guaranteed' : '50/50'}</span>}</div>
        <div className="stat"><div className="stat-value">{s.income ? `+${s.income.pulls}` : '–'}</div><div className="label">{s.patch ? `Income until ${fmt(s.patch.day)}` : 'Income'}</div></div>
        <div className="stat"><div className="stat-value">{s.patch ? fmt(s.patch.day) : '–'}</div><div className="label">Next patch</div>{s.patch && <span className="chip">{s.patch.version ? `Patch ${s.patch.version}` : 'Expected'} · in {s.daysLeft} days</span>}</div>
      </div>
      {!s.patch && <p className="muted savings-note">No patch date known for this game, so only the pulls you have now are counted.</p>}
      <div className="savings-cols">
        <section className="widget">
          <div className="label">Saving for</div>
          {!s.targets.length && <p className="muted savings-note">Your wishlist is empty. Add characters to it from the Characters or Banners tab.</p>}
          {s.targets.map((t) => {
            const [tone, text] = STATUS[s.patch ? t.patch : t.now];
            return (
              <div key={t.id} className="savings-target">
                <div className="savings-row"><b>{t.name}</b><span className="muted">Best {t.best} · worst {t.worst} pulls (total {t.worstCum})</span><span className={`chip ${tone}`}>{t.short ? `${t.short} short` : text}</span></div>
                <div className="tgt-bar"><i style={{ width: `${Math.min(100, ((s.byPatch ?? s.have) / t.worstCum) * 100)}%` }} /></div>
              </div>
            );
          })}
        </section>
        <section className="widget">
          <div className="label">Income{s.patch ? ` until ${fmt(s.patch.day)}` : ''}</div>
          {s.income?.lines.map((l) => <div key={l.id} className="pulls-row"><span className="muted">{l.name}</span><b>{l.amount.toLocaleString('en-GB')}{l.unit === 'pull' ? ` ${cfg.item}s` : ''}</b></div>)}
          {s.income && <div className="pulls-row"><span className="muted">Total</span><b>+{s.income.pulls} pulls</b></div>}
          <div className="label pulls-sub">Your settings</div>
          {hasWelkin && <label className="muted"><input type="checkbox" checked={!!settings.welkin} onChange={(e) => setSettings({ ...settings, welkin: e.target.checked })} /> Blessing of the Welkin</label>}
          <label className="muted savings-extra">Extra {cfg.currency} per day<input className="search" type="number" min="0" value={settings.extra ?? ''} onChange={(e) => setSettings({ ...settings, extra: e.target.value === '' ? 0 : Math.floor(Number(e.target.value)) })} /></label>
        </section>
      </div>
      {s.series.length > 0 && (
        <section className="widget">
          <div className="label">Pulls by week</div>
          <div className="savings-chart">
            {s.series.map((p, i) => <div key={p.day} className="savings-bar"><i style={{ height: `${(p.pulls / max) * 100}%` }} title={`${p.pulls} pulls`} /><span className="muted">{i === 0 ? 'Today' : fmt(p.day)}</span></div>)}
          </div>
          <div className="muted savings-note">Projected from the income model above. Edit the pulls on the Pulls page.</div>
        </section>
      )}
    </div>
  );
}
