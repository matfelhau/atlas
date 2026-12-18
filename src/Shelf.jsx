import { shortGame } from './labels.js';
import { columns, suggestion, waitingUntil, STATUSES, LABELS, HEADS } from './shelf.js';

// Home › Week › Game shelf. Presentasjon: all logikk ligger i src/shelf.js. `now` sendes inn så siden er testbar.

function Card({ item, status, now, setShelf }) {
  const { game, clear, line1, line2 } = item;
  const pick = (next) => {
    const until = next === 'waiting' ? waitingUntil(game, now) : null;
    setShelf?.(game.id, until ? { status: next, until } : { status: next });
  };
  return (
    <div className={`game-row${clear ? '' : ' faded'}`} style={{ '--accent': game.accent }}>
      <a className="game-thumb" href={`#/game/${game.id}`} tabIndex={-1} aria-hidden="true"><img src={game.art} alt="" /></a>
      <div className="game-info">
        <div className="game-meta"><a className="game-name" href={`#/game/${game.id}`} title={game.name}>{shortGame(game)}</a></div>
        <div className="game-meta muted">{item.line1}</div>
        {line2 && <div className="game-meta muted">{line2}</div>}
        <select className="btn small" aria-label={`Status for ${game.name}`} value={status} onChange={(e) => pick(e.target.value)}>
          {STATUSES.map((s) => <option key={s} value={s}>{LABELS[s]}</option>)}
        </select>
      </div>
    </div>
  );
}

function Group({ group, now, setShelf }) {
  return (
    <div>
      <div className="label">{HEADS[group.status]} <span className="muted">{group.games.length}</span></div>
      {group.games.length ? group.games.map((item) => <Card key={item.game.id} item={item} status={group.status} now={now} setShelf={setShelf} />) : <div className="muted small">None</div>}
    </div>
  );
}

export default function Shelf({ state, now = Date.now(), setShelf }) {
  const games = state?.games || [];
  if (!games.length) {
    return (
      <section className="widget">
        <div className="w-head">Game shelf</div>
        <div className="empty"><div>No games yet.</div><div className="muted">Add a game in Settings.</div></div>
      </section>
    );
  }
  const cols = columns(state, now);
  const by = Object.fromEntries(cols.map((c) => [c.status, c]));
  const tip = suggestion(state, now);
  return (
    <section className="widget">
      <div className="w-head">Game shelf</div>
      {tip && (
        <div className="shelf-tip">
          <span>{tip.game.name} has not been opened in {tip.days} days. <span className="muted">Move it to On break? It leaves the rail and Coming up. It comes back on its next session.</span></span>
          <button className="btn small" onClick={() => setShelf?.(tip.game.id, { status: cols.find((c) => c.games.some((x) => x.game.id === tip.game.id)).status, kept: now })}>Keep</button>
          <button className="btn small" onClick={() => setShelf?.(tip.game.id, { status: 'break' })}>Move to on break</button>
        </div>
      )}
      <div className="shelf">
        <Group group={by.main} now={now} setShelf={setShelf} />
        <Group group={by.side} now={now} setShelf={setShelf} />
        <Group group={by.waiting} now={now} setShelf={setShelf} />
        <div>
          <Group group={by.break} now={now} setShelf={setShelf} />
          <Group group={by.dropped} now={now} setShelf={setShelf} />
        </div>
      </div>
    </section>
  );
}
