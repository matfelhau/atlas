import { shortGame } from '../labels.js';
import { chartKey, swatchStyle, contrastRows } from '../a11y.js';

// Fast eksempelrekke (ikke dine data): viser hvordan farger og mønstre ser ut i et diagram.
const SAMPLE = [3, 5, 2, 6, 3, 4, 2];
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function A11yPreview({ games, settings }) {
  const shown = games.slice(0, 3);
  const key = chartKey(shown, settings.colourBlind);
  return (
    <>
      <section className="widget a11y-preview">
        <div className="w-head">Preview<span className="w-note">Sample bars, not your data</span></div>
        <div className="a11y-bars">
          {SAMPLE.map((v, i) => {
            const g = shown[i % shown.length];
            return g ? (
              <div key={i} className="col"><i className="bar" style={{ height: `${v * 14}px`, ...swatchStyle(key[g.id].color, key[g.id].pattern) }} /><span className="tick">{DAYS[i]}</span></div>
            ) : null;
          })}
        </div>
        <div className="legend">
          {shown.map((g) => (
            <span key={g.id} title={g.name}><i className="dot" style={swatchStyle(key[g.id].color, key[g.id].pattern)} />{key[g.id].letter && <em className="key-letter">{key[g.id].letter}</em>}{shortGame(g)}</span>
          ))}
        </div>
      </section>
      <section className="widget">
        <div className="w-head">Contrast check</div>
        {contrastRows(settings).map((r) => (
          <div key={r.label} className="set-row">
            <div className="set-title">{r.label}</div>
            <div className="set-control"><b className="num">{r.ratio.toFixed(1)} : 1</b> <span className="muted">{r.grade}</span></div>
          </div>
        ))}
      </section>
    </>
  );
}
