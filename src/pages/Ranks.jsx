import { useEffect, useState } from 'react';
import { buildsByChar } from '../roster.js';
import { rankRows, rankStats, filterRows, closest, step } from '../ranks.js';

export default function Ranks({ game, state, mod, setRank }) {
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!mod.loadDetails) return;
    let live = true;
    mod.loadDetails().then(data => { if (live) setDetails(data); });
    return () => { live = false; };
  }, [mod]);

  const { id, ranks } = game;
  const builds = buildsByChar(mod.characters, state.builds?.[id], c => details?.characters?.[c.id]);
  // A partial scan can contain a placeholder zero for an unread rank.
  for (const [key, build] of Object.entries(builds)) {
    if (build.cover?.cons === false && build.cons === 0) delete builds[key];
  }
  const rows = rankRows(mod.characters, state.owned?.[id], builds, state.ranks?.[id], ranks);
  const sample = state.ranksDemo?.includes(id) || state.sampleOwned?.includes(id);
  const canEdit = !!setRank && !sample && (!mod.loadDetails || !!details);
  return <RankList game={game} rows={rows} stats={rankStats(rows, ranks.max)} near={closest(rows, ranks.max)}
    canEdit={canEdit} setRank={setRank} />;
}

export function RankList({ game, rows, stats, near, canEdit, setRank, initialFilter = 'all' }) {
  const [filter, setFilter] = useState(initialFilter);
  const { word, plural, short, max } = game.ranks;
  if (!rows.length) {
    return (
      <div className="empty">
        <span>No characters yet</span>
        <span className="muted">Mark the characters you own to track their copies.</span>
        <span><a className="btn" href={`#/game/${game.id}/characters/roster`}>Open roster</a></span>
      </div>
    );
  }

  const filters = [['all', 'All'], ['copies', 'With copies'], ['zero', `At ${short}0`]];
  const visible = filterRows(rows, filter);
  const change = (row, dir) => {
    const rank = step(row.rank, dir, max);
    if (rank !== null) setRank(game.id, row.id, rank);
  };

  return (
    <div className="prof-grid">
      <section className="widget gear-weapons">
        <div className="w-head">{plural}<span className="w-note">{rows.length} owned</span></div>
        <div className="set-buttons" role="group" aria-label={`Filter ${plural}`}>
          {filters.map(([id, label]) => (
            <button key={id} className={filter === id ? 'chip on' : 'chip'} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        {!visible.length ? (
          <div className="empty"><span>Nothing here</span><span className="muted">No character matches this filter.</span></div>
        ) : (
          <div className="roster-wrap flat">
            <table className="roster" aria-label={plural}>
              <tbody>
                {visible.map(row => (
                  <tr key={row.id}>
                    <td>
                      <span className="roster-name">{row.name}</span>
                      {row.rank !== null && (
                        <div className="meter" role="progressbar" aria-label={`${row.name} ${word}`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={row.rank}>
                          <i style={{ width: `${row.rank / max * 100}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="num">
                      {row.rank === null ? <span className="chip">{row.text}</span> : (
                        <>
                          <div>{short}{row.rank}</div>
                          {row.maxed ? <span className="chip up">{row.text}</span> : <span className="muted">{row.text}</span>}
                        </>
                      )}
                    </td>
                    <td>
                      {row.source === 'build' ? <span className="muted">From the character page</span> : canEdit && (
                        <>
                          {row.rank !== null && <button className="btn small" disabled={row.rank === 0} onClick={() => change(row, -1)}>Lower</button>}{' '}
                          <button className="btn small" disabled={row.maxed} onClick={() => change(row, 1)}>{row.rank === null ? `Set to ${short}0` : 'Raise'}</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <aside className="prof-side">
        <section className="widget">
          <div className="w-head">Copies</div>
          <div className="big">{stats.total}</div>
          <div className="label">{plural} owned</div>
          <div className="kv-row"><span>At {short}0</span><b>{stats.zero}</b></div>
          {max > 1 && <div className="kv-row"><span>{short}1 to {short}{max - 1}</span><b>{stats.some}</b></div>}
          <div className="kv-row"><span>{short}{max}</span><b>{stats.maxed}</b></div>
          {stats.unknown > 0 && <div className="kv-row"><span>Unknown</span><b>{stats.unknown}</b></div>}
        </section>
        {near.length > 0 && (
          <section className="widget">
            <div className="w-head">Closest to max<span className="w-note">Copies left</span></div>
            {near.map(row => <div key={row.id} className="kv-row"><span>{row.name}</span><b>{row.left} to {short}{max}</b></div>)}
          </section>
        )}
      </aside>
    </div>
  );
}
