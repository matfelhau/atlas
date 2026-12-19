import { useMemo, useState } from 'react';
import { Toggle } from '../settingsParts.jsx';
import { Avatars } from './Readiness.jsx';
import { buildsByChar } from '../roster.js';
import { buildContext, evaluate, addWish, share } from '../endgame.js';
import { bossesFor } from '../weeklyBosses.js';
import { bossRows, bossTeam, bannerFits, dateText, dayKey, NO_MATCH } from '../bosses.js';

const EMPTY = {
  weekly: 'Boss list unknown',
  world: 'No world bosses in the data yet',
  endgame: 'No endgame bosses known yet',
};
const EMPTY_HINT = 'Atlas adds them in the weekly data update. Nothing is guessed.';
const NO_FIT = 'No fitting character on a current or known banner';
const join = (list) => list.join(', ');

// Progress › Endgame › Bosses and suggested teams. Filter and toggle are component state and never stored.
export default function BossTeams({ game, mod, details, state, wish, setWish }) {
  const [filter, setFilter] = useState(mod.bosses.kinds[0].id);
  const [show, setShow] = useState(false);
  // The memo keys on the calendar day, not on Date.now(), which changes every render and made the memo useless.
  const day = dayKey(Date.now());
  const banners = state.banners?.[game.id];
  const model = useMemo(() => {
    const now = Date.now();
    const ctx = buildContext({
      characters: mod.characters, owned: state.owned?.[game.id], builds: state.builds?.[game.id], details,
      targets: state.targets?.[game.id], presets: mod.targetPresets, buildsByChar,
    });
    const known = (mod.elements || []).map(([name]) => name);
    const modes = evaluate({ game, endgame: mod.endgame, teams: state.teams?.[game.id], ctx, now });
    const rows = bossRows(bossesFor(game, details), mod.bosses.list, modes, known).map((r) => ({ ...r, ...bossTeam(r, ctx, known) }));
    const fits = Object.fromEntries(rows.map((r) => [r.key, bannerFits(r, ctx, banners, now)]));
    const shares = Object.fromEntries(Object.entries(ctx.rows).map(([id, list]) => [id, share(list)]));
    return { rows, fits, shares };
  }, [game, mod, details, state.owned, state.builds, state.targets, state.teams, banners, day]);

  return (
    <BossTeamsView
      game={game} rows={model.rows} filter={filter} setFilter={setFilter} kinds={mod.bosses.kinds} show={show} setShow={setShow}
      fits={model.fits} chars={Object.fromEntries(mod.characters.map((c) => [c.id, c]))} shares={model.shares}
      elementIcon={mod.elementIcon} label={mod.label} wish={wish} onWish={(id) => setWish(addWish(wish, id))}
    />
  );
}

// The plain view, split out so the render test can check classes and texts without game data (test/boss-teams-render.test.mjs).
export function BossTeamsView({ rows, filter, setFilter, kinds, show, setShow, fits = {}, chars, shares = {}, elementIcon, label, wish = [], onWish }) {
  const tabs = [...kinds, { id: 'endgame', label: 'Endgame' }];
  const shown = rows.filter((r) => r.kind === filter);
  const anyFit = shown.some((r) => (fits[r.key] || []).length);
  const avatars = { chars, shares, elementIcon, label };
  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">
          Bosses and suggested teams
          <span className="w-note">A team from the characters you own, for every boss Atlas knows.</span>
          <div className="seg">
            {tabs.map((t) => <button key={t.id} className={t.id === filter ? 'on' : ''} onClick={() => setFilter(t.id)}>{t.label}</button>)}
          </div>
        </div>
        <div className="kv-row">
          <span>Show banner characters that fit</span>
          <Toggle on={show} onChange={setShow} label="Show banner characters that fit" />
        </div>
        <p className="muted">Ranked by element and build targets only</p>
        {show && !anyFit && shown.length > 0 && <p className="muted">{NO_FIT}</p>}

        {!shown.length && (
          <div className="empty">
            <span>{EMPTY[filter] || EMPTY.weekly}</span>
            <span className="muted">{EMPTY_HINT}</span>
          </div>
        )}

        {shown.map((r) => (
          <div key={r.key}>
            <div className="kv-row">
              <span><b>{r.name}</b>{r.where && <> <span className="muted">{r.where}</span></>}</span>
              {!r.team && <span><span className="chip">No suggestion</span> <span className="muted">{r.reason}</span></span>}
              {r.team && r.match === false && <span><span className="chip">No owned match</span> <span className="muted">{NO_MATCH}</span></span>}
            </div>
            {r.team && <Avatars ids={r.team} {...avatars} meter />}
            {r.elements.length > 0 && <p className="muted">Source names {join(r.elements)}</p>}
            {r.avoid.length > 0 && <p className="muted">Immune to {join(r.avoid)}</p>}
            {show && (fits[r.key] || []).length > 0 && (
              <>
                <div className="kv-row"><span className="label">On a banner</span></div>
                {fits[r.key].map((f) => (
                  <div className="kv-row" key={f.id}>
                    <span>
                      {chars[f.id]?.name || f.id} <span className="chip">{f.kind === 'now' ? 'On banner now' : 'Next banner'}</span>{' '}
                      <span className="muted">{f.kind === 'now' ? 'Ends' : 'Starts'} {dateText(f.at)}</span>
                    </span>
                    {wish.includes(f.id) ? <span className="chip">On wishlist</span> : <button className="btn small" onClick={() => onWish(f.id)}>Add to wishlist</button>}
                  </div>
                ))}
              </>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
