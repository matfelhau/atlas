import { useMemo, useState } from 'react';
import { resultRows, resultStats, cycleText, depthText, starsText, readLevel, readDate } from '../endgame.js';

const unknown = <span className="muted">Unknown</span>;

// Progress › Endgame › Results (idea 100): what the scanner read from the endgame result screen, one row per cycle and mode.
// The teams in a row are the ones saved in Atlas when the result was read, never read from the screen.
export default function EndgameResults({ game, mod, runs, scannerOn, setRun }) {
  const modes = mod.endgame?.modes || [];
  const reads = game.endgameRead || {};
  const find = (id) => mod.find?.(id);
  return <ResultsView game={game} modes={modes} reads={reads} runs={runs} find={find} scannerOn={scannerOn} now={Date.now()} setRun={(value) => setRun(game.id, value)} />;
}

// The widget itself, without data fetching, so the render test can check the classes and texts (test/endgame-render.test.mjs).
// modes: [{ name, halves: [{ slot, title }] }], reads: the game's endgameRead, runs: [{ at, mode, stars, starsMax, depth, conf, sure, teams }],
// find: id -> { name, icon?, remote? } or undefined.
export function ResultsView({ game, modes, reads = {}, runs = [], find = () => undefined, scannerOn, now = Date.now(), setRun = () => {} }) {
  const [picked, setPicked] = useState(modes[0]?.name);
  const mode = modes.find((m) => m.name === picked) || modes[0];
  const starsMax = mode ? reads[mode.name]?.starsMax ?? null : null;
  const rows = useMemo(() => (mode ? resultRows(runs, game, mode.name) : []), [runs, game, mode]);
  const stats = useMemo(() => (mode ? resultStats(rows, starsMax, game, mode.name, now) : null), [rows, starsMax, game, mode, now]);
  if (!mode) return null;
  const halves = mode.halves || [];

  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">Results<span className="w-note">Read from the result screen. Teams are the ones saved in Atlas at that time.</span></div>
        {modes.length > 1 && (
          <div className="kv-row">
            <span>
              {modes.map((m) => (
                <button key={m.name} className={`chip${m.name === mode.name ? ' on' : ''}`} aria-pressed={m.name === mode.name} onClick={() => setPicked(m.name)}>{m.name}</button>
              ))}
            </span>
          </div>
        )}
        {rows.length === 0 ? (
          <div className="empty">
            <span>No results read yet</span>
            <span className="muted">{scannerOn ? 'Open the result summary in the game after a run with the scanner on.' : 'Turn on the scanner in Settings to read results.'}</span>
          </div>
        ) : (
          <>
            <div className="statbar kpis">
              <div className="stat"><div className="big">{stats.stars === null ? 'Unknown' : `${stats.stars}/${starsMax ?? ''}`.replace(/\/$/, '')}</div><div className="label">This cycle</div></div>
              <div className="stat"><div className="big">{stats.streak === null ? 'Unknown' : stats.streak}</div><div className="label">Full clears in a row</div></div>
              <div className="stat"><div className="big">{depthText(stats.depth)}</div><div className="label">Deepest, last read</div></div>
            </div>
            <div className="roster-wrap flat">
              <table className="roster">
                <thead>
                  <tr>
                    <th>Cycle</th><th>Stars</th><th>Deepest</th>
                    {halves.map((h) => <th key={h.slot}>{h.title}</th>)}
                    <th>Read</th><th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const level = readLevel(r.run);
                    const full = r.run.stars !== null && starsMax !== null && r.run.stars === starsMax;
                    return (
                      <tr key={r.run.at}>
                        <td>{cycleText(r.cycle)}</td>
                        <td>{r.run.stars === null ? unknown : full ? <span className="chip up">{starsText(r.run)}</span> : starsText(r.run)}</td>
                        <td>{r.run.depth ? depthText(r.run.depth) : unknown}</td>
                        {halves.map((h) => {
                          const ids = (r.run.teams?.[h.slot] || []).filter(Boolean);
                          return (
                            <td key={h.slot}>
                              {ids.length ? (
                                <span className="sf-chars">
                                  {ids.map((id) => { const c = find(id); return c?.icon || c?.remote ? <img key={id} src={c.icon || c.remote} alt={c.name} title={c.name} /> : <span key={id} className="ph" title={c?.name || id} />; })}
                                </span>
                              ) : unknown}
                            </td>
                          );
                        })}
                        <td><span className={`chip${level.chip ? ` ${level.chip}` : ''}`}>{level.label}</span> <span className="muted">{readDate(r.run.at)}</span></td>
                        <td>
                          {!r.run.sure && <><button className="btn small" onClick={() => setRun({ confirm: r.run.at, mode: r.run.mode })}>Confirm</button>{' '}</>}
                          <button className="btn ghost small" onClick={() => setRun({ remove: r.run.at, mode: r.run.mode })}>Remove</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
