import { uiDate } from '../labels.js';
import { useEffect, useMemo, useState } from 'react';
import PRESETS from '../data/genshin-targets.json';
import { mergeTargets } from '../targets.js';
import { buildsByChar } from '../roster.js';
import { formatProp, propName } from '../character.js';
import { MAX_TRACKED, historyRows, trackedTitle, followState, pendingId, pendingText, wearerLines } from '../gear.js';
import { artifactBuilds, rankFits, pieceOwner, followRequest, teamConflict, conflictText, abyssTeams, slotName, NOT_SCORED, inventory, verdict, invStats, usedProps, filterInventory, FILTERS, PAGE, runStats, runsByWeek, runsByDomain } from '../gear.js';

const propLabel = (prop) => {
  const names = { CRITICAL: 'CRIT Rate', CRITICAL_HURT: 'CRIT DMG', CHARGE_EFFICIENCY: 'Energy Recharge', ELEMENT_MASTERY: 'Elemental Mastery', HP: 'HP', ATTACK: 'ATK', DEFENSE: 'DEF', HP_PERCENT: 'HP%', ATTACK_PERCENT: 'ATK%', DEFENSE_PERCENT: 'DEF%', HEAL_ADD: 'Healing Bonus' };
  const k = String(prop).replace('FIGHT_PROP_', '');
  return names[k] || k.replace(/_ADD_HURT$/, ' DMG Bonus').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
};
const PCT = /CRITICAL|CHARGE|_PERCENT|_ADD/;
const fmt = (s) => `${propLabel(s.prop)} ${PCT.test(s.prop) ? `${Math.round(s.value * 10) / 10}%` : Math.round(s.value).toLocaleString('en-US')}`;
const date = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const CHIP = { wears: '', 'wrong-set': 'down', upgrade: 'up', none: '', unscanned: '' };

// Account › Gear › Artifacts. Laster karakterdetaljer (build-id) og gir resten til den rene visningen under.
export default function GearArtifacts({ view, tracked, link, reject, unfollow, ...props }) {
  const [picked, onPick] = useState(null);
  if (view === 'history') {
    return <UpgradeHistory tracked={tracked} nameOf={id => props.mod?.find(id)?.name || id}
      picked={picked} onPick={onPick} onLink={link} onReject={reject} onUnfollow={unfollow} />;
  }
  return <ArtifactDetails {...props} tracked={tracked} />;
}

function ArtifactDetails({ gearDemo, tracked, follow, game, mod, owned, builds, targets, teams, last, scannerOn, setOwner, pieces, runs, removePiece, removeRun }) {
  const [details, setDetails] = useState(null);
  useEffect(() => { let live = true; mod.loadDetails().then((d) => live && setDetails(d)); return () => { live = false; }; }, [mod]);
  const byChar = useMemo(() => buildsByChar(mod.characters, builds, (c) => details?.characters?.[c.id]), [mod, builds, details]);
  return <Artifacts gearDemo={gearDemo} tracked={tracked} follow={follow} game={game} mod={mod} owned={owned} builds={byChar} targets={targets} teams={teams} last={last} scannerOn={scannerOn} setOwner={setOwner} pieces={pieces} runs={runs} removePiece={removePiece} removeRun={removeRun} />;
}

// Selve siden, uten datalasting (render-test i test/gear-render.test.mjs).
export function Artifacts({ gearDemo, tracked, follow, game, mod, owned = [], builds, targets, teams, last, scannerOn, setOwner, pieces = [], runs = [], removePiece, removeRun, now = Date.now() }) {
  const name = (id) => mod.find(id)?.name || id;
  const relic = last?.relic || null;
  const scanBuilds = artifactBuilds(builds, gearDemo, gearDemo?.last);
  const fits = useMemo(() => rankFits(relic, scanBuilds, owned, (id) => mergeTargets(PRESETS, targets, id).targets, 3, name), [relic, scanBuilds, owned, targets]);
  const { owner, known } = pieceOwner(last, builds, gearDemo);
  const top = fits[0];
  const conflict = top && known ? teamConflict(top.char, owner, teams) : null;
  const rows = abyssTeams(teams);
  const targetsFor = (id) => mergeTargets(PRESETS, targets, id).targets;
  const items = useMemo(() => {
    const rows = inventory(pieces, builds, name, last, gearDemo);
    return rows.map((row) => {
      const rowBuilds = artifactBuilds(builds, gearDemo, row.id.startsWith('demo-'));
      return { row, verdict: verdict(row, rowBuilds, owned, targetsFor, name) };
    });
  }, [pieces, builds, owned, targets, last, gearDemo]);
  const stats = invStats(items.map((i) => i.row), items.map((i) => i.verdict));
  const strong = useMemo(() => usedProps(owned, targetsFor), [owned, targets]);
  const head = (
    <>
      <h3>Who should wear this?</h3>
      <p className="muted">When the scanner reads a new artifact, Atlas lists which of your characters it fits best, from their build targets.</p>
      <div className="statbar kpis">
        {[['Artifacts read', stats.read], ['Equipped', stats.equipped], ['Unused', stats.unused], ['Safe fodder', stats.fodder]].map(([label, n]) => <div className="stat" key={label}><div className="big">{n}</div><div className="label">{label}</div></div>)}
      </div>
    </>
  );
  const lower = (
    <>
      <Inventory tracked={tracked} follow={follow} items={items} strong={strong} name={name} gameId={game?.id} removePiece={removePiece} />
      <DomainDrops runs={runs} reset={game?.checklist?.reset} now={now} removeRun={removeRun} />
    </>
  );
  if (!relic) {
    return (
      <div className="gear">
        {head}
        <div className="empty">
          <span>No artifact scanned yet</span>
          <span className="muted">{scannerOn ? 'Open an artifact in the game with the scanner on.' : 'Turn on Read character screens in Settings, then open an artifact in the game.'}</span>
          {!scannerOn && <span><a className="btn" href="#/settings">Open settings</a></span>}
        </div>
        {lower}
      </div>
    );
  }
  const seenOn = last.char ? `Last seen on ${name(last.char)} · scan ${date(last.at)}` : `Scan ${date(last.at)}`;
  const markable = !!gearDemo?.builds === !!gearDemo?.last && top && top.char !== owner && owned.includes(top.char);
  return (
    <div className="gear">
      {head}
      <section className="widget">
        <div className="w-head">Just scanned<span className="w-note">{seenOn}</span></div>
        <div className="kv-row"><b>{relic.setName || 'Unknown set'} · {slotName(relic.slot)}{relic.level != null ? ` +${relic.level}` : ''}</b>{!known && <span className="chip">Unknown owner</span>}</div>
        <div className="kv-row"><span>{fmt(relic.main)}</span><span className="muted">Main stat</span></div>
        {relic.subs.map((s, i) => <div className="kv-row" key={i}><span>{fmt(s)}</span><span className="muted">Substat</span></div>)}
        <FollowButton relic={relic} wearer={owner} known={known} tracked={tracked} follow={follow} />
        {known && owner && <div className="w-note">Worn by {name(owner)}</div>}
      </section>
      <section className="widget">
        <div className="w-head">Best fits<span className="w-note">{NOT_SCORED}</span></div>
        {fits.length === 0 && (
          <div className="empty">
            <span>No build targets yet</span>
            <span className="muted">Set targets on a character to see who this piece suits.</span>
            <span><a className="btn" href={`#/game/${game.id}/characters`}>Open characters</a></span>
          </div>
        )}
        {fits.map((f, i) => (
          <div className="plan-row fit-row" key={f.char}>
            <span className="ph" />
            <div className="plan-what">
              <b>{name(f.char)}</b>
              {i === 0 && conflict && <span className="chip down">{conflictText(name(owner), conflict)}</span>}
            </div>
            <div className="plan-cost">{f.score === null ? <span className="muted">No score</span> : <><div className="meter"><i style={{ width: `${Math.max(0, Math.min(100, f.score))}%` }} /></div><span className="muted">{f.score} points</span></>}</div>
            <span><span className={`chip ${CHIP[f.kind]}`.trim()}>{f.label}</span></span>
          </div>
        ))}
        {markable && (
          <>
            <div><button className="btn" onClick={() => setOwner(top.char)}>Mark as {name(top.char)}'s</button></div>
            <div className="w-note">Nothing moves in the game. You swap it yourself.</div>
          </>
        )}
      </section>
      <section className="widget">
        <div className="w-head">Your Abyss teams</div>
        {rows.every((r) => !r.ids.length) ? (
          <div className="empty">
            <span>No Abyss teams yet</span>
            <span className="muted">Pick your teams to see who else uses a piece.</span>
            <span><a className="btn" href={`#/game/${game.id}/teams`}>Open teams</a></span>
          </div>
        ) : rows.map((r) => (
          <div className="kv-row" key={r.team}><b>Team {r.team}</b><span className="muted">{r.ids.length ? r.ids.map(name).join(', ') : 'Empty'} · {r.half} half</span></div>
        ))}
      </section>
      {lower}
    </div>
  );
}

const VERDICT = { keep: ['Keep', 'chip up'], maybe: ['Maybe', 'chip'], fodder: ['Fodder', 'chip'], unknown: ['No targets', 'chip'] };

// "Inventory": every artifact Atlas has read plus the equipped ones, with a verdict from the build targets.
// items: [{ row, verdict }] from inventory() and verdict(); strong: set of props a target uses.
export function Inventory({ tracked, follow, items = [], strong = new Set(), name = (id) => id, gameId, removePiece }) {
  const [filter, setFilter] = useState('all');
  const [shown, setShown] = useState(PAGE);
  const visible = filterInventory(items, filter);
  return (
    <section className="widget">
      <div className="w-head">Inventory<span className="w-note">Verdict follows your build targets</span></div>
      {!items.length ? (
        <div className="empty">
          <span>No artifacts read yet</span>
          <span className="muted">Open an artifact in the game with the scanner on.</span>
        </div>
      ) : (
        <>
          <div className="set-buttons" role="group" aria-label="Filter pieces">
            {FILTERS.map(([key, label]) => <button key={key} className={filter === key ? 'chip on' : 'chip'} aria-pressed={filter === key} onClick={() => { setFilter(key); setShown(PAGE); }}>{label}</button>)}
          </div>
          {!visible.length ? <div className="empty"><span>No pieces match.</span></div> : (
            <div className="roster-wrap"><table className="roster">
              <thead><tr><th>Main stat</th><th>Piece</th><th>Substats</th><th>Worn by</th><th>Verdict</th><th aria-label="Actions" /></tr></thead>
              <tbody>{visible.slice(0, shown).map(({ row, verdict: v }) => {
                const [label, cls] = VERDICT[v.kind];
                const { relic } = row;
                return (
                  <tr key={row.id}>
                    <td>{fmt(relic.main)}</td>
                    <td>{slotName(relic.slot)} · {relic.setName || 'Unknown set'}<span className="muted">{relic.level != null ? ` +${relic.level}` : ''}</span></td>
                    <td>{relic.subs.map((s, i) => <span key={i} className={strong.has(s.prop) ? 'chip strong' : 'chip'}>{fmt(s)}</span>)}{' '}</td>
                    <td>{row.wearer ? <a href={`#/game/${gameId}/characters/${row.wearer}`}>{name(row.wearer)}</a> : row.wearerKnown ? <span className="chip">Unused</span> : <span className="chip">Unknown owner</span>}</td>
                    <td><span className={cls} title={v.reason}>{label}</span></td>
                    <td><FollowButton rowId={row.id} relic={relic} wearer={row.wearer} known={row.wearerKnown} tracked={tracked} follow={follow} />{row.removable && <button className="btn ghost small" onClick={() => removePiece?.(row.id)}>Remove</button>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
          {visible.length > shown && <button className="btn block" onClick={() => setShown(shown + PAGE)}>Show more</button>}
          <div className="w-note">Atlas suggests. You lock, use or destroy pieces in the game yourself.</div>
        </>
      )}
    </section>
  );
}

const per = (n) => (n === null ? 'Unknown' : n.toFixed(2));

// "Domain drops": domain runs read from the reward screen, 5-star pieces per run over the last 8 game weeks and per domain.
export function DomainDrops({ runs = [], reset, now = Date.now(), removeRun }) {
  const [hover, setHover] = useState(null);
  const total = runStats(runs);
  const weeks = useMemo(() => runsByWeek(runs, reset, now), [runs, reset, now]);
  const domains = useMemo(() => runsByDomain(runs), [runs]);
  const newest = runs.reduce((m, r) => (!m || r.at >= m.at ? r : m), null);
  const top = Math.max(1, ...weeks.map((w) => w.perRun || 0));
  const h = hover === null ? null : weeks[hover];
  return (
    <section className="widget">
      <div className="w-head">Domain drops<span className="w-note">Read from the reward screen after each run</span></div>
      {!runs.length ? (
        <div className="empty">
          <span>No domain runs read yet</span>
          <span className="muted">Finish an artifact domain with the scanner on. Atlas reads the reward screen.</span>
        </div>
      ) : null}
      <div className="statbar kpis">
        <div className="stat"><div className="big">{total.runs}</div><div className="label">Runs logged</div></div>
        <div className="stat"><div className="big">{per(total.perRun)}</div><div className="label">5-star per run</div></div>
      </div>
      {runs.length > 0 && (
        <>
          <div className="w-head">5-star per run, last 8 weeks<span className="w-note">{h ? (h.runs ? `${per(h.perRun)} per run, ${h.runs} runs` : 'No runs') : ''}</span></div>
          <div className="chart2">
            <div className="y">{[1, 0.5].map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{(top * g).toFixed(1)}</span>)}</div>
            <div className="plot" onMouseLeave={() => setHover(null)}>
              {[1, 0.5].map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
              {weeks.map((w, i) => (
                <div key={w.week} className={`col${hover === i ? ' hover' : ''}${i === weeks.length - 1 ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
                  <div className={w.runs ? 'b' : 'b none'} style={w.runs ? { height: `${Math.max(2, (w.perRun / top) * 100)}%` } : undefined} />
                  <span className="tick">{date(Date.parse(w.week + 'T12:00:00Z'))}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="w-head">By domain</div>
          <div className="roster-wrap"><table className="roster">
            <thead><tr><th>Domain</th><th className="num">Runs</th><th className="num">5-star per run</th></tr></thead>
            <tbody>{domains.map((d) => <tr key={d.name}><td>{d.name}</td><td className="num">{d.runs}</td><td className="num">{per(d.perRun)}</td></tr>)}</tbody>
          </table></div>
          <div><button className="btn ghost small" onClick={() => removeRun?.(newest.at)}>Remove last run</button></div>
        </>
      )}
    </section>
  );
}

function FollowButton({ rowId, relic, wearer, known, tracked, follow }) {
  const state = followState(relic, tracked);
  if (state === 'following') return <span className="chip">Following</span>;
  const full = state === 'full';
  return <button className="btn small" disabled={full || relic.level == null}
    title={full ? 'You follow 20 pieces. Stop following one first.' : undefined}
    onClick={() => follow(followRequest(relic, wearer, known), rowId)}>Follow upgrades</button>;
}

export function ConfirmRemoval({ onRemove, onKeep }) {
  return (
    <div className="w-note">
      Remove this history?{' '}
      <button className="btn danger small" onClick={onRemove}>Remove</button>{' '}
      <button className="btn small" onClick={onKeep}>Keep</button>
    </div>
  );
}

function RollCell({ cell }) {
  if (cell.value === null) return <td><span className="muted">{cell.state === 'none' ? 'None' : 'Unknown'}</span></td>;
  const value = formatProp(cell.prop, cell.value);
  return <td>{cell.state === 'rolled' ? <span className="chip strong">{value}</span> : value}</td>;
}

function PieceHistory({ piece, nameOf, onLink, onReject, onUnfollow }) {
  const [confirm, setConfirm] = useState(false);
  const { cols, rows, firstLevel } = historyRows(piece);
  const { now, earlier } = wearerLines(piece, nameOf);
  const answerId = pendingId(piece);
  return (
    <section className="widget">
      <div className="w-head">
        {trackedTitle(piece)}
        {!confirm && <button className="btn ghost small" onClick={() => setConfirm(true)}>Stop following</button>}
      </div>
      {confirm && <ConfirmRemoval onRemove={() => onUnfollow(piece.id)} onKeep={() => setConfirm(false)} />}
      <div><span className="chip">{piece.wearers.at(-1).char ? `Worn by ${now}` : now}</span></div>
      {earlier.map(({ name, until }, i) => <div className="w-note" key={i}>Seen on {name} until {date(until)}</div>)}
      {piece.pending && (
        <div>
          {pendingText(piece, nameOf)}{' '}
          <button className="btn small" onClick={() => onLink(answerId)}>Same piece</button>{' '}
          <button className="btn ghost small" onClick={() => onReject(answerId)}>Not the same</button>
        </div>
      )}
      <div className="roster-wrap flat">
        <table className="roster">
          <thead><tr><th>Level</th>{cols.map(prop => <th key={prop}>{propName(prop)}</th>)}</tr></thead>
          <tbody>{rows.map(({ level, cells }) => (
            <tr key={level}>
              <td>Level {level}</td>
              {cells.length > 0 && cells.every(c => c.state === 'unknown')
                ? <td className="muted" colSpan={cols.length}>Unknown</td>
                : cells.map(cell => <RollCell key={cell.prop} cell={cell} />)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {rows.length === 1 && <div className="w-note">Level it in the game and open it again. Atlas asks before adding the new read.</div>}
      {rows.some(r => r.cells.some(c => c.state === 'rolled')) && <div className="w-note">The marked value is the roll at that level.</div>}
      {firstLevel > 0 && <div className="w-note">First read at level {firstLevel}. Earlier rolls are unknown.</div>}
      {rows.filter(r => !r.read).map(r => <div className="w-note" key={r.level}>Level {r.level} was not read. Its roll stays unknown.</div>)}
    </section>
  );
}

export function UpgradeHistory({ tracked = [], nameOf, picked, onPick, onLink, onReject, onUnfollow }) {
  const piece = tracked.find(t => t.id === picked) || tracked[0];
  return (
    <div className="gear">
      <h3>Upgrade history</h3>
      <p className="muted">Follow one artifact as you level it and see which substat each roll went to.</p>
      {!piece ? (
        <div className="empty">
          <span>No artifact followed yet</span>
          <span className="muted">Read an artifact in the game, then press Follow upgrades on the Artifacts tab.</span>
          <span><a className="btn" href="#/game/genshin/gear/artifacts">Open artifacts</a></span>
        </div>
      ) : (
        <>
          <section className="widget">
            <div className="w-head">Following<span className="w-note">{tracked.length} of {MAX_TRACKED}</span></div>
            {tracked.map(t => (
              <button className="row-btn" key={t.id} aria-pressed={t.id === piece.id} onClick={() => onPick(t.id)}>
                <span>{trackedTitle(t)}</span>
                <span className="muted">Level {t.snaps.at(-1).level}</span>
                {t.pending && <span className="chip down">Check</span>}
              </button>
            ))}
          </section>
          <PieceHistory key={piece.id} piece={piece} nameOf={nameOf} onLink={onLink} onReject={onReject} onUnfollow={onUnfollow} />
        </>
      )}
    </div>
  );
}
