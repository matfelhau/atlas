import { useEffect, useMemo, useState } from 'react';
import { gameModule, features } from '../games/index.js';
import { buildsByChar } from '../roster.js';
import { buildContext, evaluate, nearestMode, homeLine, homeResetText, STATUS } from '../endgame.js';

// Home › Week: en linje per spill med endgame, bare de siste 7 dagene før nullstillingen.
export default function NextCycle({ games, state }) {
  const ready = games.filter((g) => features(g).includes('endgame') && gameModule(g.id)?.endgame && gameModule(g.id)?.loadDetails);
  if (!ready.length) return null;
  return <Lines games={ready} state={state} />;
}

function Lines({ games, state }) {
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    for (const g of games) gameModule(g.id).loadDetails().then((d) => live && setDetails((x) => ({ ...x, [g.id]: d })));
    return () => { live = false; };
  }, [games]);
  const now = Date.now();
  const rows = useMemo(() => games.flatMap((g) => {
    const mod = gameModule(g.id);
    const near = nearestMode(g, mod.endgame.modes, now);
    if (!near) return [];
    const ctx = buildContext({
      characters: mod.characters, owned: state.owned?.[g.id], builds: state.builds?.[g.id], details: details[g.id],
      targets: state.targets?.[g.id], presets: mod.targetPresets, buildsByChar,
    });
    const card = evaluate({ game: g, endgame: mod.endgame, teams: state.teams?.[g.id], ctx, now }).find((m) => m.mode === near.mode);
    const line = homeLine(g, near.mode, card.picked, card.halves.map((h) => h.status), now);
    return line ? [{ game: g, ...line }] : [];
  }), [games, state.owned, state.builds, state.targets, state.teams, details, now]);
  // Uten lastede detaljer er "Not scanned" bare en følge av at byggene ikke er lest ennå.
  const loaded = games.every((g) => details[g.id]);
  return <NextCycleView rows={rows.filter((r) => loaded || r.status === null)} />;
}

// Selve visningen, skilt ut så render-testen kan sjekke klassene (test/readiness-render.test.mjs).
export function NextCycleView({ rows }) {
  if (!rows.length) return null;
  return (
    <section className="widget next-cycle">
      <div className="w-head">Next cycle</div>
      {rows.map((r) => {
        const st = r.status ? STATUS[r.status] : null;
        return (
          <a key={`${r.game.id}-${r.mode}`} className="kv-row" href={`#/game/${r.game.id}/endgame`}>
            <b>{r.mode}</b>
            <span className="muted">Resets {homeResetText(r.at)}</span>
            <span className={`chip ${st ? st.chip : ''}`.trim()}>{st ? st.label : 'Lineup not known'}</span>
          </a>
        );
      })}
    </section>
  );
}
