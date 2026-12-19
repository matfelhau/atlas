import { friendshipRows, closest, bondText, MAX_FRIENDSHIP } from '../friendship.js';
import { rosterStatus } from '../scanRoster.js';
import { OpenNow, Empty } from './ScanStatus.jsx';

// Presentasjonsdel. rows fra friendshipRows, scanRows fra rosterStatus(withFriendship: true).
// bond: spillmodulens bond-felt; alle ord kommer fra bondText(bond).
export function FriendshipView({ rows, scanRows, demo, scannerOn, playing, onCards, icons = {}, bond, gameName }) {
  const t = bondText(bond);
  const max = bond?.max ?? MAX_FRIENDSHIP;
  if (demo) return <Empty line={t.demo} hint="Turn off demo data in Settings to see what your own scans read." />;
  if (!rows.length) return <Empty line={t.noOwned} onCards={onCards} />;
  const top = closest(rows);
  return (
    <div className="scan-status">
      <div className="page-head"><h2>{t.heading}</h2><span className="muted">{t.sub}</span></div>
      <div className="widget">
        <div className="w-head"><span>{t.top}</span></div>
        {top.length ? top.map((r) => <p key={r.id}><b>{r.name}</b> <span className="muted">Lv {r.level}, {t.togo(r.togo)}</span></p>)
          : <p className="muted">{t.none}</p>}
      </div>
      <OpenNow rows={scanRows} scannerOn={scannerOn} playing={playing} gameName={gameName} bondTab={bond?.tab} />
      <div className="widget">
        {rows.map((r) => (
          <div className="plan-row" key={r.id}>
            <span />
            {icons[r.id] ? <img src={icons[r.id]} alt="" loading="lazy" /> : <span className="ph" />}
            <div className="plan-what">
              <b>{r.name}</b>
              {r.level === null
                ? <span className="muted">{t.hint(r.name)}</span>
                : <div className="meter"><i style={{ width: `${(r.level / max) * 100}%` }} /></div>}
            </div>
            <span className="muted">{r.level === null ? '' : `Lv ${r.level}`}</span>
            <div className="plan-when">{r.group === 'close' || r.group === 'rest' ? <span className="muted">{t.togo(r.togo)}</span> : null}</div>
            <span>{r.group === 'done' ? <span className="chip up">Done</span> : r.group === 'unknown' ? <span className="chip">Not scanned</span> : null}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Friendship({ characters, owned, builds, teams, enkaOf, scannerOn, playing, onCards, bond, gameName }) {
  const rows = friendshipRows(characters, owned, builds, teams, { enkaOf, max: bond?.max, close: bond?.close });
  const scanRows = rosterStatus(characters, owned, builds, { enkaOf, withFriendship: true, bondTab: bond?.tab });
  const icons = Object.fromEntries(characters.map((c) => [c.id, c.icon || c.remote]));
  return <FriendshipView rows={rows} scanRows={scanRows} demo={builds?.demo === true} scannerOn={scannerOn} playing={playing} onCards={onCards} icons={icons} bond={bond} gameName={gameName} />;
}
