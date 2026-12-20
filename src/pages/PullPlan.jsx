import { pairPlan, trackState, inSentence } from '../pullPlan.js';
import { walletForView } from '../savings.js';
import { pct, featuredLine, featuredBranches, splitLabel } from '../odds.js';
import { itemPlural } from '../pulls.js';
import { pullRates } from '../games/index.js';

// Banner plan (#186, shared with #188 and #173): the pair of banners on one pull budget. Logic lives in src/pullPlan.js.
const num = (r) => (r.low === r.high ? `${r.low}` : `${r.low} to ${r.high}`);
const pctRange = (r) => (r.low === r.high ? pct(r.low) : `${pct(r.low)} to ${pct(r.high)}`);
const dash = <div className="big muted" aria-label="Unknown">—</div>;

// One .widget per banner: pity, soft pity and guarantee. A banner with its own pull item (#188) is never in the pair: it comes
// after the pair, shows pity only and says it uses another item.
export function Channels({ plan, game, value }) {
  const own = game.pulls.banners.filter((b) => b.item).map((b) => trackState(game, value, b.id));
  return (
    <div className="pulls-cols">
      {[plan.first, plan.second, ...own].map((t) => <Channel key={t.track} t={t} />)}
    </div>
  );
}

function Channel({ t }) {
  return (
    <section className="widget">
      <div className="w-head">{t.name}</div>
      {t.pityKnown ? <div className="big">{t.pity}<span className="muted"> / {t.hard}</span></div> : <div className="big muted" aria-label="Unknown">—</div>}
      {t.pityKnown ? <div className="meter"><i style={{ width: `${Math.min(100, (t.pity / t.hard) * 100)}%` }} /></div> : <div className="muted small">Pity unknown. Enter it on the Pity page.</div>}
      <div className="muted small">Soft pity at {t.soft}</div>
      {t.hasGuarantee && (
        <div className="kv-row"><span>Guarantee</span>{t.guaranteed === null ? <span className="muted">Unknown</span> : <span className="chip">{t.guaranteed ? 'Guaranteed' : 'Not guaranteed'}</span>}</div>
      )}
      {t.item && <div className="muted small">Uses {itemPlural(t.item)}. Not part of your pull budget.</div>}
    </section>
  );
}

const Status = ({ c }) => {
  if (c.status === 'unknown') return <span className="muted">Unknown</span>;
  if (c.status === 'covered') return <span className="chip up">Covered</span>;
  if (c.status === 'depends') return <span className="chip">Covered if guaranteed. {c.short.high} short if not.</span>;
  return <span className="chip">{num(c.short)} short</span>;
};

export function Budget({ plan }) {
  const { first, second, budget, have, reserve } = plan;
  const none = budget === null;
  const unknownG = [first, second].filter((t) => t.hasGuarantee && t.guaranteed === null);
  return (
    <section className="widget">
      <div className="w-head">Budget<span className="w-note">Worst case from your pity</span></div>
      <div className="statbar kpis">
        <div className="stat"><div className={none ? 'big muted' : 'big'} aria-label={none ? 'Unknown' : undefined}>{none ? '—' : budget}</div><div className="label">Pulls to spend</div></div>
        <div className="stat">{plan.alone.worst ? <div className="big">{num(plan.alone.worst)}</div> : dash}<div className="label">Worst case, {first.short}</div></div>
        <div className="stat">{plan.both.worst ? <div className="big">{num(plan.both.worst)}</div> : dash}<div className="label">Worst case, both</div></div>
      </div>
      {none && <div className="muted small">Enter your pulls on the Pity page.</div>}
      {reserve > 0 && !none && <div className="muted small">{have} pulls now. {reserve} reserved. The plan uses the {budget} before your reserve.</div>}
      <div className="kv-row"><span>{first.name} alone</span><Status c={plan.alone} /></div>
      <div className="kv-row"><span>Left for the {inSentence(second.short)}</span>{plan.left ? <b>{num(plan.left)} pulls</b> : <span className="muted" aria-label="Unknown">—</span>}</div>
      <div className="kv-row"><span>Both banners</span><Status c={plan.both} /></div>
      {unknownG.map((t) => <div key={t.track} className="muted small">Guarantee unknown on the {t.name}. Each range runs from not guaranteed to guaranteed.</div>)}
      {plan.pityAssumed.map((n) => <div key={n} className="muted small">Pity unknown on the {n}. Counted as 0, so the real worst case is the same or lower and the real chance the same or higher.</div>)}
    </section>
  );
}

export function Chances({ plan }) {
  const { first, second, chances, budget } = plan;
  const cfg = first.cfg;
  const label = (r) => (r.key === 'even' ? `Even split, ${r.pulls[0]} and ${r.pulls[1]}` : `${r.key === 'first' ? first.short : second.short} first`);
  const alone = first.guaranteed === null
    ? featuredBranches(first.target, { guaranteed: chances.alone.high, fifty: chances.alone.low }, budget, splitLabel(cfg))
    : `${featuredLine(first.target, chances.alone.low, budget)}.`;
  return (
    <section className="widget">
      <div className="w-head">Chances<span className="w-note">Estimate if featured</span></div>
      <div className="kv-row">{alone}</div>
      <div className="roster-wrap">
        <table className="roster">
          <thead><tr><th>Order</th><th className="num">{first.short}</th><th className="num">{second.short}</th><th className="num">Both</th></tr></thead>
          <tbody>
            {chances.rows.map((r) => (
              <tr key={r.key}><td>{label(r)}</td><td className="num">{pctRange(r.first)}</td><td className="num">{pctRange(r.second)}</td><td className="num">{pctRange(r.both)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="muted small">Every chance assumes the target is featured on its banner. Rates are community estimates.</div>
    </section>
  );
}

export default function PullPlan({ game, mod, value, settings, wish = [], demoPulls = false, wishlistDemo = false }) {
  const v = walletForView(value, demoPulls, wish, wishlistDemo);
  const stored = !!v && typeof v === 'object' && Object.keys(v).length > 0;
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const wishName = wish[0] ? names[wish[0]] || null : null;
  // The reserve is the player's own: it never goes with a sample wallet unless it is the sample reserve.
  const reserve = game.features?.includes('savings') && (!demoPulls || settings?.demoReserve === true) ? settings?.reserve : 0;
  const plan = stored ? pairPlan(game, v, { rates: pullRates(game.id), wishName, reserve }) : null;
  if (!plan) {
    return (
      <div className="empty">
        <span>No pulls entered.</span>
        <span className="muted">Enter your pulls and pity on the Pity page.</span>
        <span><a className="btn" href={`#/game/${game.id}/pulls/pity`}>Open pity</a></span>
      </div>
    );
  }
  const others = game.pulls.banners.some((b) => b.item);
  return (
    <div className="odds-page">
      <p className="muted">{others ? 'Two channels, one budget. Other channels use their own pull item and are left out.' : 'Two banners, one budget. Worst cases come from your pity. Chances are estimates.'}</p>
      <Channels plan={plan} game={game} value={v} />
      <Budget plan={plan} />
      {plan.chances && <Chances plan={plan} />}
    </div>
  );
}
