import { useMemo, useState } from 'react';
import { changeText, cycleDone, scoreText, resultModes, resultRows, resultStats, cycleText, depthText, starsText, readLevel, readDate,
  historyBars, hoverText, modeEnded, showCycles, isZeroCycle, zeroCycleCount } from '../endgame.js';
import EndgameHistoryChart from '../EndgameHistoryChart.jsx';

const unknown = <span className="muted">Unknown</span>;

// Progress › Endgame › Results (idea 100): what the scanner read from the endgame result screen, one row per cycle and mode.
// The teams in a row are the ones saved in Atlas when the result was read, never read from the screen.
export default function EndgameResults({ game, mod, runs, scannerOn, canRead, demo, setRun }) {
  const modes = mod.endgame?.modes || [];
  const reads = game.endgameRead || {};
  const find = (id) => mod.find?.(id);
  return <ResultsView game={game} capsHref={game.weeklyCaps?.length ? '#/' : null} canRead={canRead} demo={demo} modes={modes} reads={reads} runs={runs} find={find} scannerOn={scannerOn} now={Date.now()} setRun={(value) => setRun(game.id, value)} />;
}

// The widget itself, without data fetching, so the render test can check the classes and texts (test/endgame-render.test.mjs).
// modes: [{ name, halves: [{ slot, title }] }], reads: the game's endgameRead, runs: [{ at, mode, stars, starsMax, depth, score, rank, cycles, conf, sure, teams }],
// find: id -> { name, icon?, remote? } or undefined.
export function ResultsView({ game, modes: configured, canRead = true, demo = false, reads = {}, read: selectedRead, capsHref, runs = [], find = () => undefined, scannerOn, now = Date.now(), setRun = () => {} }) {
  const modes = resultModes(configured, demo ? [] : runs, game, now);
  const [picked, setPicked] = useState(modes[0]?.name);
  const [hovered, setHovered] = useState(null);
  const mode = modes.find((m) => m.name === picked) || modes[0];
  const read = selectedRead ?? reads[mode?.name] ?? game.endgameRead?.[mode?.name] ?? {};
  const value = read.value || 'stars';
  const starsMax = read.starsMax ?? null;
  const rows = useMemo(() => (mode ? resultRows(runs, game, mode.name, read) : []), [runs, game, mode, read]);
  const stats = useMemo(() => (mode ? resultStats(rows, read, game, mode.name, now) : null), [rows, read, game, mode, now]);
  if (!mode) return null;
  const halves = mode.halves || [];
  const ranked = read.score || read.ranks;
  const done = ranked && cycleDone(rows, read, game, mode.name, now);
  let thisCycle = starsText({ stars: stats.stars, starsMax });
  if (value === 'score' || (read.score && starsMax === null)) thisCycle = scoreText(stats.score);
  else if (starsMax === null && read.ranks?.includes(stats.rank)) thisCycle = stats.rank;
  const bars = ranked ? [] : historyBars(rows, value, starsMax);
  const current = bars.find(b => b.key === hovered);
  const note = halves.length ? 'Read from the result screen. Teams are the ones saved in Atlas at that time.' : 'Read from the result screen.';
  const withCycles = showCycles(read, runs.filter(r => r.mode === mode.name));

  return (
    <div className="endgame">
      <section className="widget">
        <div className="w-head">Results<span className="w-note">{done ? 'Done this cycle.' : current && bars.length > 1 ? hoverText(current, value) : note}</span></div>
        {modes.length > 1 && (
          <div className="kv-row">
            <span>
              {modes.map((m) => (
                <button key={m.name} className={`chip${m.name === mode.name ? ' on' : ''}`} aria-pressed={m.name === mode.name} onClick={() => { setHovered(null); setPicked(m.name); }}>{m.name}</button>
              ))}
            </span>
          </div>
        )}
        {rows.length === 0 ? (
          <div className="empty">
            <span>No results read yet</span>
            <span className="muted">{!canRead ? "Atlas cannot read this game's result screen yet." : scannerOn ? 'Open the result summary in the game after a run with the scanner on.' : 'Turn on the scanner in Settings to read results.'}</span>
          </div>
        ) : (
          <>
            <div className="statbar kpis">
              {!modeEnded(game, mode.name, now) && <div className="stat"><div className="big">{thisCycle}</div><div className="label">This cycle</div></div>}
              {read.score && starsMax === null ? (
                <div className="stat">
                  {stats.bestScore === null
                    ? <div className="big muted"><span role="img" aria-label="Unknown">—</span></div>
                    : <div className="big">{scoreText(stats.bestScore)}</div>}
                  <div className="label">Best score</div>
                  {stats.bestScore === null && <div className="muted">No confirmed score yet.</div>}
                </div>
              ) : <div className="stat"><div className="big">{stats.streak === null ? 'Unknown' : stats.streak}</div><div className="label">Full clears in a row</div></div>}
              <div className="stat"><div className="big">{depthText(stats.depth)}</div><div className="label">Deepest, last read</div></div>
              {withCycles && <div className="stat"><div className="big">{zeroCycleCount(rows)}</div><div className="label">Zero-cycle clears</div></div>}
            </div>
            <EndgameHistoryChart bars={bars} value={value} starsMax={starsMax} hovered={hovered} onHover={bar => setHovered(bar?.key ?? null)} />
            <div className="roster-wrap flat">
              <table className="roster">
                <thead>
                  <tr>
                    <th>Cycle</th><th>Stars</th>{(read.score || value === 'score') && <th>Score</th>}{read.ranks && <th>Rank</th>}<th>Deepest</th>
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
                        <td>{cycleText(r.cycle, r.run.at)}
                          {isZeroCycle(r.run) ? <> <span className="chip strong">0 cycles</span></>
                            : r.run.cycles > 0 ? <> <span className="muted">{r.run.cycles} cycles</span></> : null}
                        </td>
                        <td>{r.run.stars == null ? unknown : full ? <span className="chip up">{starsText(r.run)}</span> : starsText(r.run)}</td>
                        {read.score ? (
                          <td><span className="num">{scoreText(r.run.score)}</span>
                            {r.change !== null && r.bestScore !== r.run.score && (
                              <div className="muted">Best score <span className="num">{scoreText(r.bestScore)}</span></div>
                            )}
                            {r.change !== null && <div className="muted">{changeText(r.change)}</div>}
                          </td>
                        ) : value === 'score' && <td>{r.run.score == null ? unknown : r.run.score.toLocaleString('en-US')}</td>}
                        {read.ranks && <td>{read.ranks.includes(r.run.rank)
                          ? <span className={r.run.rank === read.ranks[0] ? 'chip up' : 'chip'}>{r.run.rank}</span>
                          : unknown}</td>}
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
            {capsHref && <div className="kv-row">
              <span>Weekly progress is under Reset lanes on Home.</span>
              <a className="btn small" href={capsHref}>Open Home</a>
            </div>}
          </>
        )}
      </section>
    </div>
  );
}
