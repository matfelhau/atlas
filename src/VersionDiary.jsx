import { useMemo, useState } from 'react';
import { diaryView, MAX_NOTE } from './versionDiary.js';
import { hours, startOfDay } from './time.js';

const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const day = (t) => fmt(t, { day: 'numeric', month: 'short' });

// Version diary on Home > Week: one lane per game with patch dates on a shared time axis, a Today line and one-line notes.
// Logic: src/versionDiary.js. The note editor is a separate presentational row so it can be rendered without state.
export default function VersionDiary({ games, sessions, notes, setNote, now = Date.now() }) {
  const today = startOfDay(now); // regnes på nytt over midnatt
  const view = useMemo(() => diaryView(games, sessions, notes, now), [games, sessions, notes, today]);
  return <VersionDiaryView view={view} setNote={setNote} />;
}

export function VersionDiaryView({ view, setNote = () => {}, open = null }) {
  const [sel, setSel] = useState(open);
  const { axis, lanes } = view;
  if (!lanes.length) {
    return (
      <section className="widget">
        <div className="w-head">Version diary<span className="w-note">Dates from game files</span></div>
        <div className="empty"><div>No version dates yet</div><div className="muted">Games with known patch dates show up here</div></div>
      </section>
    );
  }
  const span = axis.to - axis.from;
  const at = (t) => `${Math.min(100, Math.max(0, ((t - axis.from) / span) * 100))}%`;
  const picked = sel && lanes.find((l) => l.game.id === sel.game)?.versions.find((v) => v.name === sel.name);
  const pickedGame = picked && lanes.find((l) => l.game.id === sel.game).game;
  return (
    <section className="widget vdy">
      <div className="w-head">Version diary<span className="w-note">Dates from game files</span></div>
      <div className="vdy-row vdy-axis">
        <span />
        <div className="vdy-track">
          {axis.ticks.map((t) => <span key={t} className="vdy-tick" style={{ left: at(t) }}>{fmt(t, { month: 'short' })}</span>)}
          <span className="vdy-today-label" style={{ left: at(axis.today) }}>Today, {fmt(axis.today, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </div>
      </div>
      {lanes.map(({ game, versions }) => (
        <div key={game.id} className="vdy-row" style={{ '--accent': game.accent }}>
          <a className="vdy-game" href={`#/game/${game.id}`}>{game.short || game.name}</a>
          <div className="vdy-track">
            {axis.ticks.map((t) => <i key={t} className="vdy-grid" style={{ left: at(t) }} />)}
            {versions.map((v) => {
              const label = v.name ?? `Version after ${previous(versions, v)}`;
              const when = `${v.estimated ? '~' : ''}${day(v.start)}`;
              const title = `${v.name ?? 'Unknown version'}\n${when} to ${v.estimated ? '~' : ''}${day(v.end)}${v.note ? `\n${v.note}` : ''}`;
              const isSel = sel && sel.game === game.id && sel.name === v.name && v.name !== null;
              return (
                <div key={v.start} role="button" tabIndex={0} title={title}
                  className={`vdy-seg${v.estimated ? ' est' : ''}${isSel ? ' sel' : ''}`}
                  style={{ left: at(v.start), width: `${v.width * 100}%` }}
                  onClick={() => setSel({ game: game.id, name: v.name, start: v.start })}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel({ game: game.id, name: v.name, start: v.start }); } }}>
                  <span className="vdy-name">{label}{v.now && <span className="chip up">Now</span>}</span>
                  <span className="vdy-meta muted">{v.ms ? `${hours(v.ms)} played` : 'No sessions'}</span>
                  <span className="vdy-meta muted">{when}</span>
                  {v.note && <span className="vdy-note">{v.note}</span>}
                </div>
              );
            })}
            <i className="vdy-today" style={{ left: at(axis.today) }} />
          </div>
        </div>
      ))}
      {sel && picked && (
        <NoteEditor key={`${sel.game}:${sel.name}:${sel.start}`} game={pickedGame} version={picked}
          onSave={(text) => { setNote(sel.game, sel.name, text); setSel(null); }} onCancel={() => setSel(null)} />
      )}
    </section>
  );
}

const previous = (versions, v) => {
  const i = versions.indexOf(v);
  for (let j = i - 1; j >= 0; j--) if (versions[j].name !== null) return versions[j].name;
  return '?';
};

export function NoteEditor({ game, version, onSave, onCancel }) {
  const [text, setText] = useState(version.note || '');
  const locked = version.name === null;
  const label = `Note for ${game.short || game.name} ${version.name ?? ''}`.trim();
  return (
    <div className="vdy-edit">
      <label className="muted" htmlFor="vdy-note">{label}</label>
      <input id="vdy-note" className="search" value={text} maxLength={MAX_NOTE} disabled={locked} autoFocus={!locked}
        placeholder="A few words to remember this version" onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !locked) onSave(text); if (e.key === 'Escape') onCancel(); }} />
      {locked && <span className="muted">Name unknown, so no note</span>}
      <button className="btn small" disabled={locked} onClick={() => onSave(text)}>Save</button>
      <button className="btn ghost small" onClick={onCancel}>Cancel</button>
    </div>
  );
}
