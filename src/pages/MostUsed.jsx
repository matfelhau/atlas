import { useEffect, useState } from 'react';
import { slotKeys } from '../teams.js';
import { buildsByChar } from '../roster.js';
import { builtIds, PERIODS, rank, reasonText, tallyTeams } from '../mostUsed.js';

const SOURCES = { teams: 'Teams', endgame: 'Endgame', play: 'Play' };
const EMPTY = {
  teams: ['No saved teams yet', 'Save a team to see who you use.'],
  endgame: ['No endgame results in this period', 'Open a result summary in the game with the scanner on.'],
  play: ['No party reads in this period', 'Play with the scanner on. Atlas reads the party list on the right side of the game screen.'],
};
const PAGE_SIZE = 30;

function note(source, n) {
  if (source === 'teams') return 'From your ' + n + (n === 1 ? ' saved team' : ' saved teams');
  return 'From ' + n + (source === 'play' ? ' party reads' : ' endgame teams');
}

export function MostUsedList({ gameId, total, rows, available = ['teams'], source = 'teams', period = '30D', onSource, onPeriod }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [title, hint] = EMPTY[source];
  return (
    <>
      {(available.length > 1 || source !== 'teams') && (
        <div className="toolbar">
          {available.length > 1 && <div className="seg" role="group" aria-label="Source">
            {available.map(key => <button key={key} className={source === key ? 'on' : ''} onClick={() => onSource(key)}>{SOURCES[key]}</button>)}
          </div>}
          {source !== 'teams' && <div className="seg small" role="group" aria-label="Period">
            {PERIODS.map(key => <button key={key} className={period === key ? 'on' : ''} onClick={() => onPeriod(key)}>{key}</button>)}
          </div>}
        </div>
      )}
      <section className="widget">
        <div className="w-head">Most used{total > 0 && <span className="w-note">{note(source, total)}</span>}</div>
        {!total ? (
          <div className="empty">
            <div>{title}</div><div className="muted">{hint}</div>
            {source === 'teams' && <a href={`#/game/${gameId}/teams`} className="btn">Open teams</a>}
          </div>
        ) : (
          <div className="roster-wrap flat">
            <table className="roster">
              <thead><tr><th>Character</th><th className="num">Share</th><th>Where</th></tr></thead>
              <tbody>
                {rows.slice(0, limit).map(row => {
                  const href = `#/game/${gameId}/characters/${row.id}`;
                  return (
                    <tr key={row.id} onClick={() => { location.hash = href; }}>
                      <td>
                        <span className="roster-name">
                          {row.icon && <img className="roster-ico" src={row.icon} alt="" loading="lazy" />}
                          <a href={href} onClick={e => e.stopPropagation()}>{row.name}</a>
                          {row.bench && <span className="chip">On the bench</span>}
                        </span>
                      </td>
                      <td className="num"><span className="meter roster-cv"><i style={{ width: row.share + '%' }} /></span>{row.share}%</td>
                      <td>{reasonText(row, source)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length > limit && <button className="btn block" onClick={() => setLimit(n => n + PAGE_SIZE)}>Show more</button>}
          </div>
        )}
      </section>
    </>
  );
}

export default function MostUsed({ gameId, mod, owned, teams, builds, sampleTeams = false }) {
  const sameSource = sampleTeams === !!builds?.demo;
  const readBuilds = sameSource && !!builds?.chars;
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!mod.loadDetails || !readBuilds) return;
    let live = true;
    mod.loadDetails().then(data => { if (live) setDetails(data); });
    return () => { live = false; };
  }, [mod, readBuilds]);

  const chars = new Map(mod.characters.map(c => [c.id, c]));
  // A sample roster cannot tell us which members of a personal team are owned.
  const known = sameSource ? new Set((owned || []).filter(id => chars.has(id))) : new Set(chars.keys());
  const tally = tallyTeams(sampleTeams && !sameSource ? {} : teams, slotKeys(mod.teams), known);
  const byId = readBuilds ? buildsByChar(mod.characters, builds, c => details?.characters?.[c.id]) : {};
  const rows = rank(tally, mod.characters, owned, builtIds(byId)).map(row => {
    const c = chars.get(row.id);
    return { ...row, icon: c.icon || c.remote, level: byId[row.id]?.level };
  });
  return <MostUsedList gameId={gameId} total={tally.total} rows={rows} />;
}
