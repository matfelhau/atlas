import { backGames, sinceLeft, stopped, onBreak } from './welcome.js';
import { nextUp } from './overview.js';
import { duration } from './time.js';
import { uiDate } from './labels.js';

// Home › Today › Welcome back. Presentasjon: all logikk ligger i src/welcome.js. `now` sendes inn så siden er testbar.
// Uten spill som er tilbake tegnes ingenting og widgeten tar ingen plass.

const date = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const label = (g) => g.short || g.name || g.id;

function Group({ title, children }) {
  return (
    <div className="welcome-group">
      <div className="label">{title}</div>
      {children}
    </div>
  );
}

const Row = ({ at, children }) => (
  <div className="status-line">
    <span>{children}</span>
    {at ? <span className="muted">{date(at)}</span> : null}
  </div>
);

export default function WelcomeBack({ state, now = Date.now(), setWelcome }) {
  const back = backGames(state, now);
  if (!back.length) return null;
  const [first, ...others] = back;
  const { game } = first;
  const since = sinceLeft(state, game, first.from, first.to);
  const where = stopped(state, game, first.last);
  const next = nextUp(game, { banners: state.banners?.[game.id] }, now, 4);
  const breaks = onBreak(state, now);
  const lastText = `Last session ${date(where.date)} · ${duration(where.ms)}`;
  return (
    <section className="widget welcome-back">
      <div className="w-head">
        Welcome back
        <span className="w-actions">
          <button className="btn small" type="button" onClick={() => setWelcome?.(game.id, now)}>Mark as caught up</button>
          <a className="btn ghost small" href={`#/game/${game.id}`}>Open {label(game)}</a>
        </span>
      </div>
      <div className="status-line" style={{ '--accent': game.accent }}>
        <span className="thumb"><img src={game.icon} alt="" /></span>
        <b>{label(game)}</b>
        <span className="muted">You were away {first.days} days. {lastText}.</span>
      </div>
      <div className="welcome-groups">
        <Group title="Since you left">
          {since.rows.length ? since.rows.map((r) => <Row key={`${r.at}${r.title}`} at={r.at}>{r.title}</Row>) : <div className="status-line muted">Nothing new on record.</div>}
          {since.more > 0 && <div className="status-line muted">{since.more} more</div>}
        </Group>
        <Group title="Where you stopped">
          <Row>{lastText}</Row>
          {where.note ? <div className="status-line">{where.note}</div> : <div className="status-line muted">No note</div>}
          {where.versionNote && <div className="status-line"><span>{where.versionNote.version}: {where.versionNote.text}</span></div>}
        </Group>
        <Group title="Now">
          {next.length ? next.map((n) => <Row key={n.key}>{n.label}<span className="muted"> {n.when}</span></Row>) : <div className="status-line muted">Nothing coming up on record.</div>}
        </Group>
      </div>
      {others.map((o) => <div key={o.game.id} className="status-line muted">Also back: {label(o.game)}</div>)}
      {breaks.length > 0 && (
        <div>
          <div className="label">Still on a break</div>
          {breaks.map((b) => <a key={b.game.id} className="chip" href={`#/game/${b.game.id}`}>{label(b.game)} · {b.days} days</a>)}
        </div>
      )}
    </section>
  );
}
