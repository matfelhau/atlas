import { pairPlan, trackState, inSentence, lossStreak, carryRows, pathWorst } from '../pullPlan.js';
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
        <div className="kv-row"><span>Guarantee</span>{t.guaranteed === null ? <Dash /> : <span className="chip">{t.guaranteed ? 'Guaranteed' : 'Not guaranteed'}</span>}</div>
      )}
      {t.path && t.guaranteed === null && <div className="muted small">Guarantee unknown until a {inSentence(t.name)} pull is logged.</div>}
      {t.item && <div className="muted small">Uses {itemPlural(t.item)}. Not part of your pull budget.</div>}
    </section>
  );
}

const Dash = ({ label = 'Unknown' }) => <span className="muted" aria-label={label}>—</span>;

// openPoints: the range also comes from unknown path points, so the guarantee wording would be wrong.
const Status = ({ c, openPoints = false }) => {
  if (c.status === 'unknown') return <Dash />;
  if (c.status === 'covered') return <span className="chip up">Covered</span>;
  if (c.status === 'depends' && !openPoints) return <span className="chip">Covered if guaranteed. {c.short.high} short if not.</span>;
  return <span className="chip">{num(c.short)} short</span>;
};

export function Budget({ plan, pulls }) {
  const { first, second, budget, have, reserve } = plan;
  const none = budget === null;
  // A path banner's worst case never depends on its guarantee, and nothing is counted for it while the rule is unknown.
  const unknownG = [first, second].filter((t) => !t.path && t.hasGuarantee && t.guaranteed === null);
  const assumed = plan.pityAssumed.filter((n) => !(second.path && !plan.both.worst && n === second.name));
  // Path games also show the cost of each worst case in the game's currency.
  const cost = (w) => {
    if (!second.path || !w || !pulls?.rate) return null;
    const c = (n) => (n * pulls.rate).toLocaleString('en-US');
    return <div className="muted small">{w.low === w.high ? c(w.low) : `${c(w.low)} to ${c(w.high)}`} {pulls.currency}</div>;
  };
  return (
    <section className="widget">
      <div className="w-head">Budget<span className="w-note">Worst case from your pity</span></div>
      <div className="statbar kpis">
        <div className="stat"><div className={none ? 'big muted' : 'big'} aria-label={none ? 'Unknown' : undefined}>{none ? '—' : budget}</div><div className="label">Pulls to spend</div></div>
        <div className="stat">{plan.alone.worst ? <div className="big">{num(plan.alone.worst)}</div> : dash}{cost(plan.alone.worst)}<div className="label">Worst case, {first.short}</div></div>
        <div className="stat">{plan.both.worst ? <div className="big">{num(plan.both.worst)}</div> : dash}{cost(plan.both.worst)}<div className="label">Worst case, both</div></div>
      </div>
      {none && <div className="muted small">Enter your pulls on the Pity page.</div>}
      {reserve > 0 && !none && <div className="muted small">{have} pulls now. {reserve} reserved. The plan uses the {budget} before your reserve.</div>}
      <div className="kv-row"><span>{first.name} alone</span><Status c={plan.alone} /></div>
      <div className="kv-row"><span>Left for the {inSentence(second.short)}</span>{plan.left ? <b>{num(plan.left)} pulls</b> : <Dash />}</div>
      <div className="kv-row"><span>Both banners</span><Status c={plan.both} openPoints={!!second.path && second.points === null} /></div>
      {unknownG.map((t) => <div key={t.track} className="muted small">Guarantee unknown on the {t.name}. Each range runs from not guaranteed to guaranteed.</div>)}
      {assumed.map((n) => <div key={n} className="muted small">Pity unknown on the {n}. Counted as 0, so the real worst case is the same or lower and the real chance the same or higher.</div>)}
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
      {chances.rows && (<>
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
      </>)}
    </section>
  );
}

// The path banner (#173): the chosen item, its points and the worst case to it. Only for a banner with `path`.
export function Path({ t }) {
  const { name, points: word, max } = t.path;
  const known = Number.isInteger(max);
  const worst = pathWorst(t, t.pity, t.points);
  const kind = inSentence(t.short);
  return (
    <section className="widget">
      <div className="w-head">{name}<span className="w-note">You type it</span></div>
      <div className="kv-row"><span>Chosen {kind}</span>{t.chosen ? <b>{t.chosen}</b> : <Dash label="Not set" />}</div>
      <div className="kv-row"><span>{word}</span>{known && t.points !== null ? <span className="chip">{t.points} of {max}</span> : <Dash />}</div>
      {known && t.points !== null && <div className="meter"><i style={{ width: `${(t.points / max) * 100}%` }} /></div>}
      <div className="kv-row"><span>Worst case to {t.chosen || `your chosen ${kind}`}</span>{worst ? <b>{num(worst)} pulls</b> : <Dash />}</div>
      {!known && <div className="muted small">The rule for {name} is not confirmed yet, so the worst case is unknown.</div>}
      {known && t.points === null && <div className="muted small">{word} unknown. Enter them under Edit counters on the Pity page.</div>}
      {known && t.points !== null && !t.chosen && <div className="muted small">Enter the chosen {kind} under Edit counters on the Pity page.</div>}
    </section>
  );
}

// A rule of one banner only (game.pulls.radiance), with the losses in a row from the pull log. Never part of any chance.
export function Radiance({ game, value, plan }) {
  const rule = game.pulls.radiance;
  const banner = rule && game.pulls.banners.find((b) => b.id === rule.banner);
  if (!banner) return null;
  const other = [plan.first, plan.second].find((t) => t.track !== banner.id);
  const lost = lossStreak(value?.log, banner.id);
  return (
    <section className="widget">
      <div className="w-head">{rule.name}</div>
      <div className="kv-row"><span>Applies to</span><b>{banner.name} only</b></div>
      <div className="kv-row"><span>Lost in a row</span>{lost === null ? <Dash /> : <b>{lost}</b>}</div>
      {lost === null && <div className="muted small">Shows after a 50/50 result is logged on the {banner.name}.</div>}
      <div className="muted small">Not part of the estimate.{other && ` It does not apply to the ${other.name}.`}</div>
    </section>
  );
}

export function Carry({ game }) {
  const rows = carryRows(game);
  if (!rows.length) return null;
  return (
    <section className="widget">
      <div className="w-head">When a banner ends</div>
      {rows.map((r) => (
        <div key={`${r.banner}-${r.what}`} className="kv-row"><span>{r.label}</span>{r.carries === null ? <Dash /> : <span className="chip">{r.carries ? 'Carries over' : 'Resets'}</span>}</div>
      ))}
      {rows.some((r) => r.carries === null) && <div className="muted small">The rules for when a banner ends are not confirmed yet.</div>}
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
      <Budget plan={plan} pulls={game.pulls} />
      {plan.chances && <Chances plan={plan} />}
      {(plan.second.path || game.pulls.radiance || carryRows(game).length > 0) && (
        <div className="pulls-cols">
          {plan.second.path && <Path t={plan.second} />}
          <Radiance game={game} value={v} plan={plan} />
          <Carry game={game} />
        </div>
      )}
    </div>
  );
}
