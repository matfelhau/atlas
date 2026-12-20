import { useMemo, useState } from 'react';
import { Toggle } from '../settingsParts.jsx';
import { buildsByChar } from '../roster.js';
import { summary } from '../savings.js';
import { buildContext, evaluate, addWish, share, resetText, STATUS, TEAM_SIZE } from '../endgame.js';

const EMPTY_LINE = 'Next lineup not known yet';
const EMPTY_HINT = 'Atlas adds it in the weekly data update. Nothing is guessed.';

// Progress › Endgame › Next cycle readiness: laster byggedata, regner ut statusene og viser dem.
export default function Readiness({ game, mod, details, state, wish, setWish }) {
  const [include, setInclude] = useState(false);
  const now = Date.now();
  const model = useMemo(() => {
    const ctx = buildContext({
      characters: mod.characters, owned: state.owned?.[game.id], builds: state.builds?.[game.id], details,
      targets: state.targets?.[game.id], presets: mod.targetPresets, buildsByChar,
    });
    const modes = evaluate({ game, endgame: mod.endgame, teams: state.teams?.[game.id], ctx, now });
    const shares = Object.fromEntries(Object.entries(ctx.rows).map(([id, rows]) => [id, share(rows)]));
    return { modes, shares };
  }, [game, mod, details, state.owned, state.builds, state.targets, state.teams, now]);

  const hasSavings = !!(game.savings && game.pulls?.banners?.length);
  const pulls = useMemo(() => {
    if (!hasSavings) return {};
    const names = Object.fromEntries(mod.characters.map((c) => [c.id, c.name]));
    return Object.fromEntries(summary(game, state.pulls?.[game.id], state.savings?.[game.id], wish, names, now).targets.map((t) => [t.id, t]));
  }, [game, mod, hasSavings, state.pulls, state.savings, wish, now]);

  return (
    <ReadinessView
      game={game} modes={model.modes} shares={model.shares} include={include} setInclude={setInclude}
      chars={Object.fromEntries(mod.characters.map((c) => [c.id, c]))} elementIcon={mod.elementIcon} label={mod.label}
      wish={wish} pulls={pulls} hasSavings={hasSavings} onWish={(id) => setWish(addWish(wish, id))}
    />
  );
}

const full = (team) => team.length === TEAM_SIZE && team.every(Boolean);

export function Avatars({ ids, chars, shares, elementIcon, label = (n) => n, meter }) {
  return (
    <div className="team-slots">
      {ids.map((id, i) => {
        const c = chars[id];
        return (
          <div key={i} className={`team-slot${c ? ` r${c.rarity}` : ' empty'}`} title={c?.name}>
            <span className="team-art">
              {c && <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />}
              {c?.element && elementIcon && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
            </span>
            <span className="team-name">{c ? label(c.name) : 'Empty'}</span>
            {meter && c && <div className="meter" title={`${Math.round((shares[id] || 0) * 100)}% of targets met`}><i style={{ width: `${Math.round((shares[id] || 0) * 100)}%` }} /></div>}
          </div>
        );
      })}
    </div>
  );
}

// Selve visningen, skilt ut så render-testen kan sjekke klassene uten spilldata (test/readiness-render.test.mjs).
export function ReadinessView({ game, modes, shares = {}, include, setInclude, chars, elementIcon, label, wish = [], pulls = {}, hasSavings, onWish }) {
  const known = modes.filter((m) => m.picked);
  const avatars = { chars, shares, elementIcon, label };
  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">Next cycle readiness<span className="w-note">The next lineup against your saved teams, so you know what to prepare before reset.</span></div>
        <div className="kv-row">
          <span>Include characters I do not own</span>
          <Toggle on={include} onChange={setInclude} label="Include characters I do not own" />
        </div>
        {hasSavings && <div className="kv-row"><span className="muted">Wishlist characters are counted in the pull plan.</span><a className="btn ghost small" href={`#/game/${game.id}/pulls/savings`}>Open savings</a></div>}
      </section>

      {!known.length && (
        <div className="empty">
          <span>{EMPTY_LINE}</span>
          <span className="muted">{EMPTY_HINT}</span>
        </div>
      )}

      {known.length > 0 && modes.map((m) => !m.picked ? (
        <section className="widget" key={m.mode}>
          <div className="w-head">{m.mode}</div>
          <div className="empty"><span>{EMPTY_LINE}</span><span className="muted">{EMPTY_HINT}</span></div>
        </section>
      ) : m.halves.map((h) => {
        const st = STATUS[h.status];
        return (
          <section className="widget" key={`${m.mode}-${h.slot}`}>
            <div className="w-head">{m.mode} · {h.title}<span className="w-note">{m.picked.when === 'next' ? `Resets ${resetText(m.picked.at)}` : 'Current cycle'}</span></div>

            <div className="kv-row"><span className="label">Enemies</span></div>
            {h.enemies.map((e) => (
              <div className="kv-row" key={e.name}><span>{e.name}</span>{e.boss && <span className="chip strong">Boss</span>}</div>
            ))}
            <p className="muted">{h.elements.length ? `Source names ${h.elements.join(', ')}` : 'No element advice for this half'}</p>

            <div className="kv-row"><span className="label">Your team</span><span className={`chip ${st.chip}`.trim()}>{st.label}</span></div>
            <Avatars ids={full(h.team) ? h.team : [...h.team, null, null, null, null].slice(0, TEAM_SIZE)} {...avatars} />
            {h.reason && <p className="muted">{h.reason}</p>}
            {!full(h.team) && <p><a className="btn" href={`#/game/${game.id}/teams`}>Open teams</a></p>}

            <div className="kv-row"><span className="label">Suggested team</span></div>
            {h.same ? <p className="muted">Your saved team is the best fit</p>
              : h.suggestion ? <Avatars ids={h.suggestion} {...avatars} meter /> : null}
            <p className="muted">Ranked by element and build targets only</p>

            {include && (
              <>
                <div className="kv-row"><span className="label">Not owned</span></div>
                {!h.elements.length && <p className="muted">No element advice, so nothing to suggest</p>}
                {h.fits.map((id) => {
                  const on = wish.includes(id);
                  const p = pulls[id];
                  return (
                    <div className="kv-row" key={id}>
                      <span>{chars[id]?.name || id} <span className="chip">Not owned</span></span>
                      {on ? (
                        <span>
                          <span className="chip">On wishlist</span>
                          {p && <span className="muted"> Best {p.best}, worst {p.worst} pulls </span>}
                          {p?.short > 0 && <span className="chip strong">{p.short} pulls short</span>}
                        </span>
                      ) : <button className="btn small" onClick={() => onWish(id)}>Add to wishlist</button>}
                    </div>
                  );
                })}
              </>
            )}
          </section>
        );
      }))}
    </div>
  );
}
