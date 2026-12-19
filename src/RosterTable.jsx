import { useEffect, useMemo, useState } from 'react';
import { rosterRows, sortRows, buildsByChar, STALE_DAYS, ageText } from './roster.js';

const KEY = 'atlas.rosterView';
// Valgt visning (grid eller table) huskes mellom besøk.
export const loadView = () => { try { return localStorage.getItem(KEY) === 'table' ? 'table' : 'grid'; } catch { return 'grid'; } };
export const saveView = (v) => { try { localStorage.setItem(KEY, v); } catch { /* lagring utilgjengelig */ } };

// [kolonne, tittel, første sorteringsretning]
const COLS = [['name', 'Character', 'asc'], ['level', 'Lv.', 'desc'], ['cons', 'Cons.', 'desc'], ['talents', 'Talents', 'desc'],
  ['weapon', 'Weapon', 'asc'], ['sets', 'Set', 'asc'], ['cv', 'Crit value', 'desc'], ['er', 'ER', 'desc'], ['age', 'Scanned', 'asc']];

// Én rad per karakter i listen som har en build. list: karakterene etter filter/søk i Characters.
export default function RosterTable({ gameId, mod, list, builds }) {
  const [details, setDetails] = useState(null);
  const [sort, setSort] = useState({ by: 'cv', dir: 'desc' });
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);

  const rows = useMemo(() => {
    if (!details) return [];
    const byId = buildsByChar(list, builds, (c) => details.characters?.[c.id]);
    const { by, dir } = sort;
    return sortRows(rosterRows(list, byId, { enkaOf: (c) => c.id, sets: details.sets }), by, dir);
  }, [details, list, builds, sort]);

  const click = (k, first) => setSort((s) => (s.by === k ? { by: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { by: k, dir: first }));
  const icon = new Map(list.map((c) => [c.id, c.icon || c.remote]));

  if (!details) return <div className="empty muted">Loading</div>;
  return <RosterView gameId={gameId} mod={mod} rows={rows} icon={icon} sort={sort} click={click} />;
}

// Selve tabellen, uten datalasting, slik at den kan tegnes i test.
export function RosterView({ gameId, mod, rows, icon, sort, click }) {
  const top = Math.max(1, ...rows.map((r) => r.cv));
  return (
    <div className="roster-wrap">
      <table className="roster">
        <thead>
          <tr>
            {COLS.map(([k, t, first]) => (
              <th key={k} className={`${k === 'name' || k === 'weapon' || k === 'sets' ? '' : 'num'}${sort.by === k ? ' on' : ''}`}
                aria-sort={sort.by === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button onClick={() => click(k, first)}>{t}{sort.by === k ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={() => { location.hash = `#/game/${gameId}/characters/${r.id}`; }}>
              <td>
                <span className="roster-name">
                  {icon.get(r.id) && <img className="roster-ico" src={icon.get(r.id)} alt="" loading="lazy" />}
                  {r.element && mod.elementIcon?.(r.element) && <img className="roster-el" src={mod.elementIcon(r.element)} alt={r.element} />}
                  <a href={`#/game/${gameId}/characters/${r.id}`} onClick={(e) => e.stopPropagation()}>{mod.label ? mod.label(r.name) : r.name}</a>
                </span>
              </td>
              <td className="num">{r.level ?? '—'}</td>
              <td className="num">{r.cons == null ? '—' : `C${r.cons}`}</td>
              <td className="num">{r.talents ? r.talents.join(' / ') : '—'}</td>
              <td>{r.weapon ? <>{r.weapon}{r.refinement ? <span className="muted"> R{r.refinement}</span> : null}</> : '—'}</td>
              <td className="muted">{r.sets || '—'}</td>
              <td className="num">
                <span className="roster-cv"><i style={{ width: `${Math.round((r.cv / top) * 100)}%` }} /></span><b>{Math.round(r.cv)}</b>
              </td>
              <td className="num">{r.er === null ? '—' : `${Math.round(r.er)}%`}</td>
              <td className={`num${r.stale ? ' stale' : ''}`} title={r.stale ? `Scan is older than ${STALE_DAYS} days` : undefined}>
                {ageText(r.age)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="empty muted">No scanned builds yet.</div>}
    </div>
  );
}
