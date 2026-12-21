import { StatValue, PanelNote, ReasonLine } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { uiDate } from '../labels.js';
import { summary, walletForView, netByVersion, averageNet, reserveWishlist, MAX_RESERVE } from '../savings.js';
import { reserveOdds, guaranteeKnown, splitLabel, featuredLine, featuredBranches } from '../odds.js';
import { pullRates } from '../games/index.js';
import { versionsFrom } from '../versions.js';
import { itemPlural } from '../pulls.js';
import { open, remainingReward } from '../events.js';

const fmt = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const STATUS = { covered: ['up', 'Covered'], maybe: ['', 'Only with luck'], short: ['strong', 'Short'], unknown: ['', 'Unknown'] };

export default function Savings({ game, mod, value: saved, settings = {}, setSettings, wishlist, wishlistDemo = false, events = [], walletLog, demoPulls = false, now = Date.now() }) {
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  // Same rule as Home: the sample wallet next to the user's own wishlist is Unknown, not sample pulls and guarantee.
  const value = walletForView(saved, demoPulls, wishlist, wishlistDemo);
  const s = summary(game, value, settings, wishlist, names, now, undefined, events, demoPulls);
  const rewards = mod?.events ? remainingReward(open(events)) : 0;
  const cfg = game.pulls;
  const banner = cfg.banners[0];
  // The forecast assumes zero pity without a reading. Only display a recorded count.
  const pity = valueState({ value: value?.pity?.[banner.id] });
  const rates = pullRates(game.id)?.[banner.id];
  const showGuarantee = banner.guarantee && rates && guaranteeKnown(value, banner.id, rates);
  const notes = [];
  if (s.have === null) notes.push('Enter your pulls on the Pulls page.');
  else if (pity.kind === 'add') notes.push('Not recorded.');
  if (!s.patch) notes.push('No patch date known for this game, so only the pulls you have now are counted.');
  const max = Math.max(1, ...s.series.map((p) => p.pulls), ...s.targets.map((t) => t.worstCum));
  const hasWelkin = game.savings.income.some((i) => i.toggle === 'welkin');
  return (
    <div className="savings">
      <div className="statbar kpis">
        <div className="stat"><StatValue state={valueState({ value: s.have })} /><div className="label">Pulls now</div></div>
        <div className="stat"><StatValue state={pity} /><div className="label">{banner.name} pity</div>{showGuarantee && <span className="chip">{s.guaranteed ? 'Guaranteed' : '50/50'}</span>}</div>
        <div className="stat"><StatValue state={valueState({ value: s.income ? `${s.income.pulls} est.` : null })} /><div className="label">{s.patch ? `Estimated income until ${fmt(s.patch.day)}` : 'Estimated income'}</div></div>
        <div className="stat"><StatValue state={valueState({ value: s.patch ? fmt(s.patch.day) : null })} /><div className="label">Next patch</div>{s.patch && <span className="chip">{s.patch.version ? `Patch ${s.patch.version}` : 'Expected'} · in {s.daysLeft} days</span>}</div>
      </div>
      {notes.length > 0 && <PanelNote text={notes.join(' ')} />}
      <Reserve game={game} mod={mod} value={value} settings={settings} setSettings={setSettings} wishlist={reserveWishlist(wishlist, wishlistDemo, demoPulls, settings)} s={s} />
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
      <NetIncome game={game} log={walletLog} settings={settings} events={events} now={now} />
    </div>
  );
}

// Reserve (docs/specs/135.md): spilleren velger hvor mange pulls som skal beholdes. Atlas foreslår aldri et tall og
// gir ingen dom. Sjansen bruker bare de frie pullene (Pull odds, #107). Pity og garanti vises som to separate fakta.
export function Reserve({ game, mod, value, settings = {}, setSettings, wishlist = [], s }) {
  const r = s.reserve;
  const banner = game.pulls.banners[0];
  const rates = pullRates(game.id);
  const cfg = rates?.[banner.id];
  const first = (wishlist || [])[0];
  const name = first ? (mod?.characters || []).find((c) => c.id === first)?.name || first : null;
  const showOdds = r.set && s.reserveHave !== null && !!mod?.characters && !!cfg;
  const odds = showOdds && first ? reserveOdds({ ...game, rates }, value, { id: first, name, track: banner.id }, r.free, rates) : null;
  // Pity and guarantee are the player's own facts, shown with any reserve whether or not a character is picked. A sample
  // wallet next to a personal reserve (reserveHave null while have is set) is not theirs: Unknown, never the sample's values.
  const own = s.have !== null && s.reserveHave === null ? undefined : value;
  const pityNow = Number.isFinite(own?.pity?.[banner.id]) ? own.pity[banner.id] : null;
  const known = !!cfg && guaranteeKnown(own, banner.id, cfg);
  const guaranteed = !!banner.guarantee && !!own?.guaranteed?.[banner.id];
  const change = (e) => {
    const { reserve, demoReserve, ...rest } = settings || {}; // editing the reserve makes it the user's own
    const v = e.target.value === '' ? 0 : Number(e.target.value);
    setSettings(v === 0 ? rest : { ...rest, reserve: v });
  };
  return (
    <section className="widget">
      <div className="w-head">Reserve<span className="w-note">You choose it</span></div>
      {!r.set && (
        <div className="empty">
          <span>No reserve set.</span>
          <span className="muted">Enter the pulls you want to keep. Atlas shows what is left to use.</span>
        </div>
      )}
      {r.set && (
        <div className="statbar kpis">
          <div className="stat"><StatValue state={valueState({ value: r.free })} /><div className="label">Before your reserve</div></div>
          <div className="stat"><div className="big">{r.reserve}</div><div className="label">Reserved</div></div>
        </div>
      )}
      {r.set && r.free === null && <PanelNote text="Enter your pulls on the Pulls page." />}
      {r.set && s.reserveHave !== null && <p className="muted">{s.reserveHave} pulls now. {r.reserve} reserved. {r.free} before you touch the reserve.</p>}
      {r.set && r.short > 0 && <p className="muted">You are {r.short} pulls short of your reserve.</p>}
      {r.set && s.reserveByPatch && s.patch && <p className="muted">By {fmt(s.patch.day)}: {s.reserveByPatch.free} est. before your reserve.</p>}
      {showOdds && !first && <p className="muted">Add a character to your wishlist to see the chance.</p>}
      {odds && (
        <>
          <div className="kv-row">
            <span>{odds.known ? `${featuredLine(odds.name, odds.chance, r.free)}.` : featuredBranches(odds.name, odds.branches, r.free, splitLabel(cfg))}</span>
            <span className="muted">Estimate if featured</span>
          </div>
        </>
      )}
      {r.set && (
        <>
          <div className="kv-row"><span>{banner.name} pity</span><b>{pityNow === null ? 'Unknown' : pityNow}</b></div>
          <div className="kv-row"><span>Guarantee</span><b>{known ? (guaranteed ? 'Guaranteed' : splitLabel(cfg)) : 'Unknown'}</b></div>
        </>
      )}
      <label className="muted savings-extra">Pulls to keep in reserve<input className="search" type="number" min="0" max={MAX_RESERVE} value={settings?.reserve ?? ''} onChange={change} /></label>
    </section>
  );
}

const n = (v) => Math.abs(Math.round(v)).toLocaleString('en-GB');
const signed = (v) => (v < 0 ? `Down ${n(v)}` : n(v));
const versionName = (v) => v.name || fmt(v.start);

// Net income by version (docs/specs/124.md): netto endring av lommeboken mellom lagrede avlesninger, aldri en kilde.
export function NetIncome({ game, log, settings = {}, events = [], now = Date.now() }) {
  const cfg = game.pulls;
  const versions = versionsFrom(game, now);
  const eventIds = new Set((events || []).map((e) => e.id));
  const first = Math.min(...(log || []).map((r) => r.at));
  // Versjoner som sluttet før første avlesning er ikke "ukjente", Atlas hadde bare ikke begynt å logge da.
  const rows = log?.length && versions.length ? netByVersion(log, versions, game.savings, settings, cfg.rate || 160, eventIds).filter((r) => r.end === null || r.end > first) : [];
  if (!rows.some((r) => r.readings > 0)) {
    return (
      <section className="widget">
        <div className="w-head">Net income by version<span className="w-note">From your saved wallet</span></div>
        <div className="empty">
          <span>No wallet history yet.</span>
          <span className="muted">Save your pulls on the Pulls page. Atlas compares each save with the one before.</span>
          <span><a className="btn" href={`#/game/${game.id}/pulls/pity`}>Open pulls</a></span>
        </div>
      </section>
    );
  }
  const avg = averageNet(rows);
  const cur = rows.find((r) => r.now);
  const current = valueState({ value: cur?.net == null ? null : signed(cur.net) });
  const average = valueState({ value: avg === null ? null : signed(avg) });
  const scale = Math.max(1, ...rows.map((r) => (r.net === null ? 0 : Math.max(Math.abs(r.net), r.est))));
  const crossing = rows.reduce((t, r) => t + r.crossing, 0);
  return (
    <section className="widget">
      <div className="w-head">Net income by version<span className="w-note">From your saved wallet</span></div>
      <div className="statbar kpis">
        <div className="stat"><StatValue state={current} /><div className="label">Net this version</div></div>
        <div className="stat"><StatValue state={average} /><div className="label">Your average per version</div></div>
      </div>
      <ReasonLine states={[current, average]} />
      {rows.map((r) => (
        <div key={r.start}>
          <div className="pulls-row">
            <span>{versionName(r)}</span>
            {r.state === 'unknown' ? <b className="muted">Unknown</b> : <b>{r.net < 0 ? `Down ${n(r.net)}` : n(r.net)} {cfg.currency}</b>}
            {r.state !== 'unknown' && <span className="muted">{n(r.est)} est.</span>}
            {r.state === 'partial' && <span className="chip">Partial</span>}
          </div>
          <div className="meter"><i style={{ width: `${r.net === null ? 0 : (Math.abs(r.net) / scale) * 100}%` }} /></div>
          {r.state === 'unknown' && <div className="muted savings-note">Save your wallet at least twice in a version to see its net change.</div>}
          {r.state !== 'unknown' && <div className="muted savings-note">{r.diff > 0 ? `${n(r.diff)} more than the model. Source unknown.` : r.diff < 0 ? `${n(r.diff)} less than the model. Spent or not collected, Atlas cannot tell.` : 'Matches the model.'}</div>}
          {r.state === 'partial' && <div className="muted savings-note">{r.coveredDays} of {r.days} days covered.</div>}
        </div>
      ))}
      {crossing > 0 && <div className="muted savings-note">{crossing === 1 ? '1 change spans two versions and is not counted.' : `${crossing} changes span two versions and are not counted.`}</div>}
      <div className="muted savings-note">Net change between the wallets you saved. Atlas cannot see where the currency came from.</div>
    </section>
  );
}
