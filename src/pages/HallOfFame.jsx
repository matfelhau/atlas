import { useEffect, useMemo, useState } from 'react';
import { characterGroups, gameModule } from '../games/index.js';
import { entriesFor, rank, podium, bestPiece, recordLog, recordSeries, acrossGames, formatValue } from '../records.js';
import { setsText } from '../roster.js';
import { snapDate } from '../compare.js';

// Karakterdetaljer (build-id-er og settnavn) lastes per spill; gir { gameId: { entries, sets } }.
function useGroups(state, only) {
  const groups = useMemo(() => characterGroups(state.games).filter((g) => gameModule(g.game.id)?.records && (!only || g.game.id === only)), [state.games, only]);
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    groups.forEach(({ game }) => gameModule(game.id).loadDetails().then((d) => live && setDetails((x) => ({ ...x, [game.id]: d }))));
    return () => { live = false; };
  }, [groups]);
  const ready = groups.every((g) => details[g.game.id]);
  const data = useMemo(() => groups.map(({ game, characters }) => {
    const d = details[game.id];
    const mod = gameModule(game.id);
    return { game, stats: mod.records.stats, sets: d?.sets || {}, entries: d ? entriesFor(characters, state.builds?.[game.id], state.history?.[game.id], (c) => d.characters?.[c.id]) : [] };
  }), [groups, details, state.builds, state.history]);
  return { data, ready };
}

const sub = (e, sets) => [e.build?.weapon?.name && `${e.build.weapon.name}${e.build.weapon.refinement ? ` R${e.build.weapon.refinement}` : ''}`, setsText(e.build, sets)].filter(Boolean).join(' · ');
const href = (gameId, id) => `#/game/${gameId}/characters/${encodeURIComponent(id)}`;
const EMPTY = 'No scanned builds yet. Turn on Read character screens in Settings, or add a build by hand on a character page.';

// 58A: Hall of fame for ett spill (i spillets side-meny). 58B: gameId utelatt = alle spill (Records).
export default function HallOfFame({ state, gameId = '' }) {
  const { data, ready } = useGroups(state, gameId);
  if (!ready) return <div className="empty muted">Loading…</div>;
  if (gameId) return data[0] ? <Game g={data[0]} /> : <div className="empty muted">This game has no Hall of fame.</div>;
  return <Across data={data} />;
}

function Game({ g }) {
  const { game, stats, entries, sets } = g;
  const [key, setKey] = useState(stats[0].key);
  const def = stats.find((s) => s.key === key) || stats[0];
  const ranked = useMemo(() => rank(entries, def), [entries, def]);
  const top = podium(ranked);
  const log = useMemo(() => recordLog(entries, def), [entries, def]);
  const piece = useMemo(() => bestPiece(entries, def), [entries, def]);
  const bests = useMemo(() => stats.map((s) => ({ def: s, first: rank(entries, s)[0] })).filter((b) => b.first), [entries, stats]);
  if (!ranked.length && !bests.length) return <div className="empty muted">{EMPTY}</div>;
  const order = top.length >= 3 ? [top[1], top[0], top[2], ...top.slice(3)] : top;

  return (
    <div className="hof">
      <div className="toolbar">
        <div className="count"><b>Best builds</b><span className="muted"> from your scans</span></div>
        <div className="seg">{stats.map((s) => <button key={s.key} className={s.key === def.key ? 'on' : ''} onClick={() => setKey(s.key)}>{s.label}</button>)}</div>
      </div>
      {!ranked.length ? <div className="empty muted">No build has a {def.label} value yet.</div> : (
        <div className="hof-podium">
          {order.map((e) => (
            <a key={e.id} href={href(game.id, e.id)} className={`hof-card p${Math.min(e.rank, 3)}`}>
              {e.icon && <img src={e.icon} alt="" loading="lazy" decoding="async" />}
              <span className="hof-rank">{e.rank}</span>
              <div className="hof-info">
                <b>{e.name}</b>
                <span className="muted small">{sub(e, sets)}</span>
              </div>
              <div className="hof-val"><b>{formatValue(def, e.value)}</b><span className="label">{def.label}</span></div>
            </a>
          ))}
        </div>
      )}
      {ranked.length > 3 && (
        <div className="widget hof-top">
          <div className="w-head">Top {Math.min(5, ranked.length)}</div>
          {ranked.slice(0, 5).map((e) => (
            <a key={e.id} href={href(game.id, e.id)} className="hof-row"><span className="hof-n">{e.rank}</span><span>{e.name}</span><b>{formatValue(def, e.value)}</b></a>
          ))}
        </div>
      )}
      <div className="hof-cols">
        <div className="widget">
          <div className="w-head">Personal bests</div>
          {piece && <div className="hof-row static"><span className="hof-n">★</span><span>{def.pieceLabel || 'Best single piece'}<span className="muted small"> · {piece.name}{piece.slot ? ` · ${piece.slot}` : ''}</span></span><b>{formatValue(def, piece.value)}</b></div>}
          {bests.map((b) => (
            <a key={b.def.key} href={href(game.id, b.first.id)} className="hof-row"><span className="hof-n" /><span>{b.def.label}<span className="muted small"> · {b.first.name}</span></span><b>{formatValue(b.def, b.first.value)}</b></a>
          ))}
        </div>
        <div className="widget">
          <div className="w-head">Changes at the top</div>
          {!log.length && <div className="muted small">No history yet. Each scan that changes a build is saved, so the log fills in as you play.</div>}
          {[...log].reverse().slice(0, 8).map((l) => (
            <div key={`${l.at}-${l.id}-${l.kind}`} className="hof-row static">
              <span className="hof-date muted">{snapDate(l.at)}</span>
              <span>{line(l)}</span>
              {l.delta ? <span className={`chip ${l.delta > 0 ? 'up' : 'down'}`}>{l.delta > 0 ? '+' : ''}{formatValue(def, l.delta)}</span> : <span className="chip">{formatValue(def, l.value)}</span>}
            </div>
          ))}
        </div>
      </div>
      {log.length > 1 && <Graph series={recordSeries(log)} def={def} />}
    </div>
  );
}

function line(l) {
  if (l.kind === 'first') return `First scan: ${l.name} on top`;
  if (l.kind === 'took') return `${l.name} took first place from ${l.fromName}`;
  if (l.kind === 'inherited') return `${l.name} moved up to first after ${l.fromName} fell`;
  return `${l.name} set a new record`;
}

// Rekorden over tid som trappelinje (en ny verdi gjelder til neste endring).
function Graph({ series, def }) {
  const W = 600, H = 120, P = 6;
  const t0 = series[0].at, t1 = Math.max(series[series.length - 1].at, t0 + 1);
  const lo = Math.min(...series.map((s) => s.value)), hi = Math.max(...series.map((s) => s.value));
  const x = (t) => P + ((t - t0) / (t1 - t0)) * (W - 2 * P);
  const y = (v) => (hi === lo ? H / 2 : H - P - ((v - lo) / (hi - lo)) * (H - 2 * P));
  const pts = series.flatMap((s, i) => (i ? [[x(s.at), y(series[i - 1].value)], [x(s.at), y(s.value)]] : [[x(s.at), y(s.value)]]));
  const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  return (
    <div className="widget hof-graph">
      <div className="w-head">Record over time<span className="muted small">{snapDate(t0)} to {snapDate(series[series.length - 1].at)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${def.label} record over time, from ${formatValue(def, series[0].value)} to ${formatValue(def, series[series.length - 1].value)}`}>
        <path d={`${d} L${x(t1).toFixed(1)} ${pts[pts.length - 1][1].toFixed(1)}`} />
      </svg>
      <div className="hof-axis muted small"><span>{formatValue(def, lo)}</span><span>{formatValue(def, hi)}</span></div>
    </div>
  );
}

// 58B: mesteren per stat i hvert spill, side om side.
function Across({ data }) {
  const list = acrossGames(data);
  if (!list.length) return <div className="empty muted">{data.length ? EMPTY : 'No game with scanned builds yet.'}</div>;
  return (
    <div className="hof-across">
      {list.map(({ game, champions }) => (
        <div key={game.id} className="widget" style={{ '--accent': game.accent }}>
          <div className="w-head"><a href={`#/game/${game.id}/hall-of-fame`}>{game.name}</a><span className="muted small">{champions[0].count} {champions[0].count === 1 ? "build" : "builds"}</span></div>
          {champions.map(({ def, champion, tied }) => (
            <a key={def.key} href={href(game.id, champion.id)} className="hof-row">
              <span className="hof-n" />
              <span>{def.label}<span className="muted small"> · {champion.name}{tied > 1 ? ` +${tied - 1}` : ''}</span></span>
              <b>{formatValue(def, champion.value)}</b>
            </a>
          ))}
        </div>
      ))}
    </div>
  );
}
