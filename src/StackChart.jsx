import { shortGame } from './labels.js';
import { useState } from 'react';
import { duration, niceMax, HOUR } from './time.js';
import { chartKey, swatchStyle } from './a11y.js';
import { useColourBlind } from './a11yContext.js';

const axis = (ms) => (ms >= HOUR ? `${+(ms / HOUR).toFixed(1)}h` : `${Math.round(ms / 60_000)}m`);

// Stablede søyler per spill (i spillets farge). Brukes på tvers av spill: Library og Wrapped.
// bars: [{ key, tick, title, ms, by: { spill: ms }, now, future, ghost? }] (ghost: strek for samme dag forrige måned)
export default function StackChart({ title, note, bars, games, height = 190 }) {
  const [hover, setHover] = useState(null);
  const key = chartKey(games, useColourBlind());
  const top = niceMax(Math.max(...bars.map((b) => Math.max(b.ms, b.ghost || 0)), HOUR / 2));
  const grid = [1, 0.5];
  const h = hover !== null ? bars[hover] : null;
  const readout = h && (h.future ? h.title : `${h.title} · ${h.ms ? duration(h.ms) : 'No play'}${h.note ? `. ${h.note}` : ''}`);

  return (
    <section className="widget">
      <div className="w-head">
        {title}
        <span className="w-note">{readout || note}</span>
      </div>
      <div className="chart2" style={{ height }}>
        <div className="y">
          {grid.map((g) => <span key={g} style={{ bottom: `${g * 100}%` }}>{axis(top * g)}</span>)}
        </div>
        <div className="plot" onMouseLeave={() => setHover(null)}>
          {grid.map((g) => <div key={g} className="gridline" style={{ bottom: `${g * 100}%` }} />)}
          {bars.map((b, i) => (
            <div key={b.key} className={`col${hover === i ? ' hover' : ''}${b.now ? ' now' : ''}`} onMouseEnter={() => setHover(i)}>
              {b.ms ? (
                <div className="stack" style={{ height: `${Math.max(2, (b.ms / top) * 100)}%` }}>
                  {games.filter((g) => b.by[g.id]).map((g) => (
                    <i key={g.id} style={{ flexGrow: b.by[g.id], ...swatchStyle(key[g.id].color, key[g.id].pattern) }} />
                  ))}
                </div>
              ) : (
                <div className={b.future ? 'b none future' : 'b none'} />
              )}
              {b.ghost ? <i className="ghost" style={{ bottom: `${(b.ghost / top) * 100}%` }} /> : null}
              <span className="tick">{b.tick}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Farge-prikk + navn + tid for hvert spill som har tid i perioden.
export function Legend({ games, by }) {
  const key = chartKey(games, useColourBlind());
  const shown = games.filter((g) => by[g.id]);
  if (!shown.length) return null;
  return (
    <div className="legend">
      {shown.map((g) => (
        <span key={g.id} title={g.name}><i className="dot" style={swatchStyle(key[g.id].color, key[g.id].pattern)} />{key[g.id].letter && <em className="key-letter">{key[g.id].letter}</em>}{shortGame(g)}<b>{duration(by[g.id])}</b></span>
      ))}
    </div>
  );
}
