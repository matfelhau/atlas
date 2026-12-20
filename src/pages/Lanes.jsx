import { uiDate, shortGame } from '../labels.js';
import { lanes } from '../lanes.js';
import { clock } from '../time.js';
import LaneCaps from './LaneCaps.jsx';
import { serverNote, clockNotice } from '../serverClocks.js';

const dayText = (t) => uiDate(t, { weekday: 'short', day: 'numeric', month: 'short' });
const KIND = { 'banner-end': 'Banner ends', event: 'Event ends', claim: 'Claim by', shop: 'Shop closes', patch: 'Patch', reset: 'Reset' };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// Two-week lanes on Home > Week: one lane per game with banners, event ends, patch day and resets on one day axis.
// Days where two or more games have a deadline are highlighted. Logic: src/lanes.js.
// `now` is read on every render and never cached: the game week resets at the game's own clock time (not local midnight),
// so a memo keyed on data or on the local day would keep an old weekly-cap status after the reset (spec 141).
export default function Lanes({ state, now = Date.now() }) {
  const r = lanes(state, now);
  if (!r.lanes.length) return null;
  const name = (id) => { const g = state.games.find((x) => x.id === id); return shortGame(g); };
  const next = r.busy[0];
  const gs = state.settings?.gameServers;
  const notice = clockNotice(state.games, now).text?.line;

  return (
    <section className="widget lanes">
      <div className="w-head">Reset lanes<span className="w-note">Next two weeks</span></div>
      <div className="lanes-grid" role="table" aria-label="Reset lanes, next two weeks">
        <div className="lanes-row lanes-days" role="row">
          <span />
          <div className="lanes-cols">
            {r.days.map((d) => (
              <span key={d.index} className={`lanes-day${d.today ? ' today' : ''}${d.busy ? ' busy' : ''}`} title={dayText(d.day)}>
                <b>{uiDate(d.day, { weekday: 'short' })}</b>{new Date(d.day).getDate()}
              </span>
            ))}
          </div>
        </div>
        {r.lanes.map((l) => {
          const markRow = l.bars.reduce((n, b) => Math.max(n, b.row + 1), 0) + 1;
          return (
          <div key={l.game.id} className="lanes-row" role="row" style={{ '--accent': l.game.accent }}>
            <a className="lanes-game" href={`#/game/${l.game.id}`}>
              <span className="thumb"><img src={l.game.icon} alt="" /></span>
              <span><b>{shortGame(l.game)}</b>{l.daily && <span className="muted small">Daily reset {l.daily}{serverNote(l.game, gs) && ` · ${serverNote(l.game, gs)}`}</span>}</span>
            </a>
            <div className="lanes-cols">
              {r.days.map((d) => <i key={d.index} className={`lanes-bg${d.busy ? ' busy' : ''}`} style={{ gridColumn: d.index + 1 }} />)}
              {l.empty && <span className="lanes-empty muted small">Nothing tracked yet</span>}
              {l.bars.map((b, i) => (
                <span key={i} className={`lanes-bar${b.cutStart ? ' cut-s' : ''}${b.cutEnd ? ' cut-e' : ''}`} style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.row + 1 }}>{b.label}</span>
              ))}
              {l.marks.map((m, k) => (
                <span key={m.index} className="lanes-mark" style={{ gridColumn: `${m.index + 1} / span ${Math.min(3, (l.marks[k + 1]?.index ?? r.days.length) - m.index, r.days.length - m.index)}`, gridRow: markRow }}
                  title={m.items.map((i) => `${KIND[i.kind]}: ${i.label}${i.at ? ` ${clock(i.at)}` : ''}`).join('\n')}>
                  {m.items.map((i) => i.text ?? i.label).join(' · ')}
                </span>
              ))}
            </div>
            <LaneCaps rows={l.caps} />
          </div>
          );
        })}
      </div>
      <div className="lanes-key muted small">
        <span><i className="lanes-sw bar" />Banner</span>
        <span><i className="lanes-sw mark" />Event end, claim, shop, patch or reset</span>
        <span><i className="lanes-sw busy" />Busy day: 2+ games</span>
      </div>
      {notice && <div className="lanes-note muted small">{notice}</div>}
      {next ? (
        <div className="lanes-note">
          <span className="chip down">Busy day</span>
          <b>{dayText(next.day)}</b>
          <span className="muted">{list([...new Set(next.items.map((i) => `${name(i.game)} ${i.text ?? i.label}`))])}</span>
          {r.busy.length > 1 && <span className="muted small">+{r.busy.length - 1} more busy {r.busy.length === 2 ? 'day' : 'days'}</span>}
        </div>
      ) : <div className="lanes-note muted small">No day with deadlines in two games.</div>}
    </section>
  );
}
