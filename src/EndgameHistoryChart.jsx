import { historyScale, hoverText } from './endgameHistory.js';
import './endgameHistory.css';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

// The parent owns the hover selection so its existing widget note can show the value.
export default function EndgameHistoryChart({ bars, value = 'stars', starsMax, hovered, onHover }) {
  if (bars.length < 2) return null;
  const max = historyScale(bars.map(b => b.value), value, starsMax);
  const ticks = max ? [0, 50, 100] : [0];
  return (
    <div className="chart2">
      <div className="y">
        {ticks.map(n => <span key={n} style={{ bottom: n + '%' }}>{compact.format(max * n / 100)}</span>)}
      </div>
      <div className="plot" onMouseLeave={() => onHover?.(null)}>
        {ticks.map(n => <div key={n} className="gridline" style={{ bottom: n + '%' }} />)}
        {bars.map(bar => (
          <div key={bar.key} className={`col${bar.now ? ' now' : ''}${bar.key === hovered ? ' hover' : ''}`}
            role="img" aria-label={hoverText(bar, value)} onMouseEnter={() => onHover?.(bar)}>
            <div className={bar.unknown ? 'b unknown' : bar.gold ? 'b best' : 'b'}
              style={bar.unknown ? undefined : { height: bar.pct + '%' }} />
            <span className="tick">{bar.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
