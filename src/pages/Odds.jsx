import { oddsSummary } from '../odds.js';
import { pullRates } from '../games/index.js';

// 99.6% skal ikke bli "100%" og 0.3% ikke "0%".
const pct = (p) => (p === null ? '–' : p >= 1 ? '100%' : p <= 0 ? '0%' : p < 0.005 ? '<1%' : Math.round(p * 100) >= 100 ? '>99%' : `${Math.round(p * 100)}%`);
const fmt = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// Ett mål: tre tall (nå, ved patch, ved sparemålet) og pulls som trengs for 50 % / 90 %.
function Track({ title, s }) {
  const patchLabel = s.patch ? `BY ${s.patch.version || fmt(s.patch.day).toUpperCase()}` : 'BY NEXT PATCH';
  const rows = s.branches ? [['If guaranteed', s.branches.guaranteed], ['If 50/50', s.branches.fifty]] : [[null, s]];
  const goal = rows.map(([, r]) => r.goal).join(' / ');
  const cols = [
    ['now', 'NOW', `${s.have} pulls`],
    ['byPatch', patchLabel, s.patch ? `${s.pullsByPatch} pulls projected` : 'No patch date known'],
    ['atGoal', 'AT YOUR GOAL', `${goal} pulls, worst case`],
  ];
  return (
    <section className="widget odds-track">
      <div className="label">{title}</div>
      <p className="muted odds-sub">Chance to get {s.name} with the pulls you have.</p>
      {s.branches && <p className="muted odds-sub">Guarantee unknown – showing both: If guaranteed {pct(s.branches.guaranteed.now)} · If 50/50 {pct(s.branches.fifty.now)}</p>}
      <div className="statbar kpis">
        {cols.map(([k, label, note]) => (
          <div key={k} className="stat">
            {rows.map(([name, r]) => (
              <div key={name || 'one'}><span className="stat-value">{k === 'byPatch' && !s.patch ? '–' : pct(r[k])}</span>{name && <span className="muted"> {name}</span>}</div>
            ))}
            <div className="label">{label}</div>
            <span className="chip">{note}</span>
          </div>
        ))}
      </div>
      {rows.map(([name, r]) => (
        <div key={name || 'one'} className="pulls-row">{name && <span className="muted">{name}</span>}<b>50% at {r.need50 ?? '–'} pulls · 90% at {r.need90 ?? '–'} pulls</b></div>
      ))}
      <div className="muted odds-note">Pity {s.pity}{s.known ? (s.guaranteed ? ' · guaranteed' : ' · 50/50') : ''}. Includes soft pity and the 50/50.</div>
    </section>
  );
}

export default function Odds({ game, mod, value, settings, wish = [] }) {
  const rates = pullRates(game.id);
  if (!rates) return <div className="widget odds-page"><div className="muted pulls-empty">Pull odds are not available for {game.name} yet.</div></div>;
  const g = { ...game, rates };
  const banners = game.pulls.banners;
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const now = Date.now();
  const first = wish[0];
  // Spill med karakterliste (Genshin): målet er første på ønskelisten, og ønskelisten rommer bare karakterer, så bare
  // karakterbanneret vises. Spill uten (HSR): begge pity-tellerne vises hver for seg, uten navngitt mål.
  const targets = mod?.characters
    ? (first ? [{ id: first, name: names[first] || first, track: banners[0].id }] : [])
    : banners.map((b, i) => ({ id: b.id, name: i === 0 ? 'the featured character' : `the featured ${b.name.replace(/ banner$/i, '').toLowerCase()}`, track: b.id }));
  if (!targets.length) {
    return (
      <div className="widget odds-page">
        <div className="muted pulls-empty">Pick a target on your wishlist.</div>
        <a className="btn" href={`#/game/${game.id}/pulls/banners`}>Open Wishlist</a>
      </div>
    );
  }
  return (
    <div className="odds-page" style={{ '--accent': game.accent }}>
      <h3 className="odds-h">Odds</h3>
      {targets.map((t) => {
        const s = oddsSummary(g, value, settings, t, now);
        return s && <Track key={t.track} title={banners.find((b) => b.id === t.track).name} s={s} />;
      })}
    </div>
  );
}
