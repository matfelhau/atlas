import { friendshipRows, closest, MAX_FRIENDSHIP } from '../friendship.js';
import { rosterStatus } from '../scanRoster.js';
import { OpenNow, Empty } from './ScanStatus.jsx';

const togoText = (n) => `${n} ${n === 1 ? 'level' : 'levels'} to level ${MAX_FRIENDSHIP}`;

// Presentasjonsdel. rows fra friendshipRows, scanRows fra rosterStatus(withFriendship: true).
export function FriendshipView({ rows, scanRows, demo, scannerOn, playing, gameName, onCards, icons = {} }) {
  if (demo) return <Empty line="Demo data has no friendship levels." hint="Turn off demo data in Settings to see what your own scans read." />;
  if (!rows.length) return <Empty line="Mark characters as owned to see friendship levels." onCards={onCards} />;
  const top = closest(rows);
  return (
    <div className="scan-status">
      <div className="page-head"><h2>Friendship</h2><span className="muted">Companionship level per character and who is closest to level {MAX_FRIENDSHIP}.</span></div>
      <div className="widget">
        <div className="w-head"><span>Closest to level {MAX_FRIENDSHIP}</span></div>
        {top.length ? top.map((r) => <p key={r.id}><b>{r.name}</b> <span className="muted">Lv {r.level}, {togoText(r.togo)}</span></p>)
          : <p className="muted">No one is at level 8 or higher yet.</p>}
      </div>
      <OpenNow rows={scanRows} scannerOn={scannerOn} playing={playing} gameName={gameName} />
      <div className="widget">
        {rows.map((r) => (
          <div className="plan-row" key={r.id}>
            <span />
            {icons[r.id] ? <img src={icons[r.id]} alt="" loading="lazy" /> : <span className="ph" />}
            <div className="plan-what">
              <b>{r.name}</b>
              {r.level === null
                ? <span className="muted">Open {r.name} and look at Profile.</span>
                : <div className="meter"><i style={{ width: `${(r.level / MAX_FRIENDSHIP) * 100}%` }} /></div>}
            </div>
            <span className="muted">{r.level === null ? '' : `Lv ${r.level}`}</span>
            <div className="plan-when">{r.group === 'close' || r.group === 'rest' ? <span className="muted">{togoText(r.togo)}</span> : null}</div>
            <span>{r.group === 'done' ? <span className="chip up">Done</span> : r.group === 'unknown' ? <span className="chip">Not scanned</span> : null}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Friendship({ characters, owned, builds, teams, enkaOf, scannerOn, playing, gameName, onCards }) {
  const rows = friendshipRows(characters, owned, builds, teams, { enkaOf });
  const scanRows = rosterStatus(characters, owned, builds, { enkaOf, withFriendship: true });
  const icons = Object.fromEntries(characters.map((c) => [c.id, c.icon || c.remote]));
  return <FriendshipView rows={rows} scanRows={scanRows} demo={builds?.demo === true} scannerOn={scannerOn} playing={playing} gameName={gameName} onCards={onCards} icons={icons} />;
}
