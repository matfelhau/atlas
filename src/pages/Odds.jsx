import { StatValue, PanelNote } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { uiDate } from '../labels.js';
import { useState } from 'react';
import { oddsSummary, pct, featuredLine, featuredBranches } from '../odds.js';
import { pullRates } from '../games/index.js';

// pct bor i src/odds.js; eksporteres videre her så docs/specs/135.md ("reuse pct from Odds.jsx") fortsatt stemmer.
export { pct };

// 99.6% skal ikke bli "100%" og 0.3% ikke "0%".
const fmt = (t) => uiDate(t, { day: 'numeric', month: 'short' });

// Ett mål (docs/specs/107.md): Now og By {patch} som .kpis, linjen med 50 % / 90 % og ev. ukjent garanti i en .widget.
// Med ukjent garanti viser tallene 50/50 (det sikre anslaget), og linjen gir begge.
function Track({ s }) {
  const r = s.branches ? s.branches.fifty : s;
  const when = s.branches ? s.split : ''; // ukjent garanti: tallene over er 50/50-tilfellet og merkes slik (spec 135)
  const none = s.have === null; // ingen lommebok: Unknown, aldri 0 pulls / 0 % (M2)
  const patchLabel = s.patch ? `By ${s.patch.version || fmt(s.patch.day)}` : 'By next patch';
  return (
    <>
      {!none && <p className="muted">{featuredLine(s.name, r.now, s.have, '', when)}.</p>}
      {!none && s.patch && s.pullsByPatch !== null && <p className="muted">{featuredLine(s.name, r.byPatch, s.pullsByPatch, `by ${s.patch.version || fmt(s.patch.day)}`, when)}.</p>}
      <div className="statbar kpis">
        <div className="stat"><StatValue state={valueState({ value: none || r.now == null ? null : pct(r.now) })} /><div className="label">{s.branches ? `Now if ${s.split}` : 'Now'}</div>{!none && <span className="chip">{s.have} pulls</span>}</div>
        <div className="stat"><StatValue state={valueState({ value: none || !s.patch || r.byPatch == null ? null : pct(r.byPatch) })} /><div className="label">{s.branches ? `${patchLabel} if ${s.split}` : patchLabel}</div>{!none && s.patch && <span className="chip">{s.pullsByPatch} pulls projected</span>}</div>
      </div>
      {(none || !s.patch) && <PanelNote text={[none && 'Enter your pulls on the Pulls page.', !s.patch && 'No patch date known.'].filter(Boolean).join(' ')} />}
      <section className="widget">
        <div className="w-head">Odds<span className="w-note">Estimate if featured</span></div>
        <div className="kv-row"><b>50% at {r.need50 ?? '–'} pulls, 90% at {r.need90 ?? '–'} pulls</b></div>
        {s.branches && none && <div className="kv-row">Guarantee unknown.</div>}
        {s.branches && !none && <div className="kv-row">{featuredBranches(s.name, { guaranteed: s.branches.guaranteed.now, fifty: s.branches.fifty.now }, s.have, s.split)}</div>}
        <div className="muted small">Pity {s.pity}{s.known ? (s.guaranteed ? ', guaranteed' : `, ${s.split}`) : ''}. Includes soft pity and the {s.split}. Rates are community estimates.</div>
      </section>
    </>
  );
}

export default function Odds({ game, mod, value, settings, wish = [], track, now = Date.now() }) {
  const rates = pullRates(game.id);
  const banners = game.pulls?.banners || [];
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const first = wish[0];
  // Spill med karakterliste (Genshin): målet er første på ønskelisten (bare karakterbanneret). Spill med trackSwitch (HSR): et
  // .seg.small bytter mellom karakter- og Light Cone-sporet på samme side.
  const targets = (mod?.characters && !mod.trackSwitch)
    ? (first ? [{ id: first, name: names[first] || first, track: banners[0]?.id, label: 'Character' }] : [])
    : banners.slice(0, 2).map((b, i) => ({ id: b.id, name: i === 0 ? 'the featured character' : `the featured ${b.name.replace(/ banner$/i, '').toLowerCase()}`, track: b.id, label: b.name.replace(/ banner$/i, '').replace(/\b\w/g, (c) => c.toUpperCase()) }));
  const [pick, setPick] = useState(Math.max(0, targets.findIndex((x) => x.track === track)));
  if (!rates) return null;
  if (!targets.length) {
    return (
      <div className="empty">
        <span>Pick a target on your wishlist.</span>
        <span className="muted">Odds use the first character on it.</span>
        <span><a className="btn" href={`#/game/${game.id}/pulls/banners`}>Open wishlist</a></span>
      </div>
    );
  }
  const t = targets[Math.min(pick, targets.length - 1)];
  const s = oddsSummary({ ...game, rates }, value, settings, t, now);
  return (
    <div className="odds-page">
      {targets.length > 1 && (
        <div className="seg small" role="group" aria-label="Banner">
          {targets.map((x, i) => <button key={x.track} className={x === t ? 'on' : ''} onClick={() => setPick(i)}>{x.label}</button>)}
        </div>
      )}
      {s && <Track s={s} />}
    </div>
  );
}
