import { summary } from '../savings.js';
import { itemPlural } from '../pulls.js';
import { open, remainingReward } from '../events.js';

const fmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const STATUS = { covered: ['up', 'Covered'], maybe: ['', 'Only with luck'], short: ['down', 'Short'], unknown: ['', 'Unknown'] };

export default function Savings({ game, mod, value, settings = {}, setSettings, wishlist, events = [] }) {
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const s = summary(game, value, settings, wishlist, names, Date.now(), undefined, events);
  const rewards = mod?.events ? remainingReward(open(events)) : 0;
  const cfg = game.pulls;
  const banner = cfg.banners[0];
  const max = Math.max(1, ...s.series.map((p) => p.pulls), ...s.targets.map((t) => t.worstCum));
  const hasWelkin = game.savings.income.some((i) => i.toggle === 'welkin');
  return (
    <div className="savings">
      <div className="statbar kpis">
        <div className="stat"><div className="stat-value">{s.have === null ? <span className="muted">Unknown</span> : s.have}</div><div className="label">Pulls now</div>{s.have === null && <span className="muted">Enter your pulls on the Pulls page.</span>}</div>
        <div className="stat"><div className="stat-value">{s.pity}</div><div className="label">{banner.name} pity</div>{banner.guarantee && <span className="chip">{s.guaranteed ? 'Guaranteed' : '50/50'}</span>}</div>
        <div className="stat"><div className="stat-value">{s.income ? `${s.income.pulls} est.` : '–'}</div><div className="label">{s.patch ? `Estimated income until ${fmt(s.patch.day)}` : 'Estimated income'}</div></div>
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
                <div className="savings-row"><b>{t.name}</b><span className="muted">Best {t.best}, worst {t.worst} pulls. {s.have === null ? `Worst case ${t.worstCum} in total.` : s.income ? `Worst case ${t.worstCum} of ${s.have} plus ${s.income.pulls} est.` : `Worst case ${t.worstCum} of ${s.have}.`}</span><span className={`chip ${tone}`}>{t.short ? `${t.short} short` : text}</span></div>
                <div className="tgt-bar"><i style={{ width: `${Math.min(100, (((s.byPatch ?? s.have) || 0) / t.worstCum) * 100)}%` }} /></div>
              </div>
            );
          })}
        </section>
        <section className="widget">
          <div className="label">Estimated income{s.patch ? ` until ${fmt(s.patch.day)}` : ''}</div>
          {s.income?.lines.map((l) => <div key={l.id} className="pulls-row"><span className="muted">{l.name}</span><b>{l.amount.toLocaleString('en-GB')}{l.unit === 'pull' ? ` ${itemPlural(cfg.item)}` : ''}</b></div>)}
          {s.income && <div className="pulls-row"><span className="muted">Total</span><b>{s.income.pulls} pulls est.</b></div>}
          {rewards > 0 && <div className="pulls-row"><span className="muted">Event rewards still to claim</span><b>{rewards.toLocaleString('en-GB')} {mod.events.currency}, not in the total</b></div>}
          <div className="label pulls-sub">Your settings</div>
          {hasWelkin && <label className="muted"><input type="checkbox" checked={!!settings.welkin} onChange={(e) => setSettings({ ...settings, welkin: e.target.checked })} /> Blessing of the Welkin</label>}
          <label className="muted savings-extra">Extra {cfg.currency} per day<input className="search" type="number" min="0" value={settings.extra ?? ''} onChange={(e) => setSettings({ ...settings, extra: e.target.value === '' ? 0 : Math.floor(Number(e.target.value)) })} /></label>
        </section>
      </div>
      {s.series.length > 0 && (
        <section className="widget">
          <div className="label">Pulls by week</div>
          <div className="savings-chart">
            {s.series.map((p, i) => <div key={p.day} className="savings-bar"><i style={{ height: `${(p.pulls / max) * 100}%` }} title={`${p.pulls} pulls${i === 0 ? '' : ' est.'}`} /><span className="muted">{i === 0 ? 'Today' : fmt(p.day)}</span></div>)}
          </div>
          <div className="muted savings-note">Estimated from the income model above. The first bar is what you have.</div>
        </section>
      )}
    </div>
  );
}
