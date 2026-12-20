import { useMemo, useState } from 'react';
import { PERIODS, duration } from './time.js';
import { StatValue, PanelNote } from './Missing.jsx';
import { valueState } from './missing.js';
import { heat, commonStart, typical, noteText, cellText, startText, shade, DAYS } from './whenYouPlay.js';

const pad = (h) => String(h).padStart(2, '0');

// "When you play": ukedag × time, mest vanlige start og typisk økt. Delt av Home, Journal og Overview (spec 160).
// Periodevalg vises bare når setPeriod er gitt (Home); ellers følger widgeten sidens egen periode via `from`.
export default function WhenYouPlay({ sessions, from = 0, period, setPeriod }) {
  const h = useMemo(() => heat(sessions, from), [sessions, from]);
  const start = useMemo(() => commonStart(sessions, from), [sessions, from]);
  const typ = useMemo(() => typical(sessions, from), [sessions, from]);
  const [hover, setHover] = useState(null);
  const seg = setPeriod && (
    <div className="seg small">
      {PERIODS.map(([k, l]) => <button key={k} className={k === period ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}
    </div>
  );
  // Overskriften holdes på én linje; notatet (mønster eller hover-avlesning) står under rutenettet.
  const head = () => <div className="w-head">When you play{seg}</div>;

  if (!h.total)
    return (
      <section className="widget when">
        {head()}
        <div className="empty">
          <div>No play in this range</div>
          <div className="muted">Pick a longer range.</div>
        </div>
      </section>
    );

  const note = hover ? cellText(hover[0], hover[1], h.grid[hover[0]][hover[1]]) : noteText(h);
  const unknown = !start || typ == null;
  return (
    <section className="widget when">
      {head()}
      <div className="heat" role="img" aria-label="Play time by weekday and hour" onMouseLeave={() => setHover(null)}>
        {h.grid.map((row, d) => (
          <div key={d} className="heat-row">
            <span className={`heat-day${hover?.[0] === d ? ' hl' : ''}`}>{DAYS[d]}</span>
            {row.map((v, hr) => {
              const at = hover?.[0] === d && hover?.[1] === hr;
              const cross = !at && (hover?.[0] === d || hover?.[1] === hr);
              return (
                <i key={hr} onMouseEnter={() => setHover([d, hr])}
                  style={{ opacity: v && !at ? shade(v, h.max) : undefined }}
                  className={[v && 'on', at && 'at', cross && 'cross'].filter(Boolean).join(' ') || undefined} />
              );
            })}
          </div>
        ))}
        <div className="heat-row heat-axis"><span className="heat-day" />{[0, 6, 12, 18].map((x) => <span key={x}>{pad(x)}</span>)}</div>
      </div>
      <div className="w-note heat-note">{note}</div>
      <div className="statbar kpis">
        <div className="stat">
          <StatValue state={valueState({ value: start ? startText(start) : null, why: 'history' })} />
          <div className="label">Most common start</div>
        </div>
        <div className="stat">
          <StatValue state={valueState({ value: typ == null ? null : duration(typ), why: 'history' })} />
          <div className="label">Typical session</div>
        </div>
      </div>
      {unknown && <PanelNote text="Needs five sessions in this range." />}
    </section>
  );
}
