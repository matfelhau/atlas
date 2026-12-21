import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { SPAN, SIZES, label, visible, hidden, move, shift, resize, setHidden, column, columns, setColumn, shiftIn, dropOn, dropInColumn } from './layout.js';

// Smalt vindu (1100 px og under): sidekolonnen legges under hovedkolonnen.
export function useNarrow() {
  const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 1100px)') : null);
  const [narrow, setNarrow] = useState(() => !!mq()?.matches);
  useEffect(() => {
    const m = mq();
    if (!m) return undefined;
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

// Widget-området på Home. Viser widgets i lagret rekkefølge og størrelse (rutenett på 3 kolonner).
// I redigeringsmodus får hver widget en verktøylinje: dra-håndtak, opp/ned, S/M/L og skjul.
// `items` er { id: element }; widgets som tegner ingenting skjules av CSS (.hw:empty).
export default function LayoutArea({ tab, layout, items, editing, onChange, narrow }) {
  const [drag, setDrag] = useState(null);
  const auto = useNarrow();
  const ref = useRef(null);
  const [blank, setBlank] = useState([]);
  // Widgets som tegner ingenting (falsk verdi, eller en komponent som gir null): .hw er da tom i DOM.
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ids = [...ref.current.querySelectorAll(':scope > .home-col > .hw')].filter((el) => !el.firstChild).map((el) => el.dataset.id).sort();
    setBlank((old) => (old.join('|') === ids.join('|') ? old : ids));
  });
  const today = tab === 'today';
  const shown = visible(layout);
  const gone = hidden(layout);

  if (!editing && today) {
    const cols = columns(layout, { narrow: narrow ?? auto, empty: (id) => !items[id] || blank.includes(id) });
    return (
      <div ref={ref} className={`home-cols${cols.one ? ' one' : ''}`}>
        {['main', 'side'].map((c) => (
          <div key={c} className={`home-col ${c}${cols.none[c] ? ' none' : ''}`}>
            {cols[c].map((e) => <div key={e.id} data-id={e.id} className="hw">{items[e.id]}</div>)}
          </div>
        ))}
      </div>
    );
  }

  if (!editing) {
    return (
      <div className={`home-grid${tab === 'week' ? ' week' : ''}`}>
        {shown.map((e) => <div key={e.id} className={`hw s${SPAN[e.size]}`}>{items[e.id]}</div>)}
      </div>
    );
  }

  const drop = (target) => {
    if (drag) onChange(today ? dropOn(layout, drag, target) : move(layout, drag, layout.findIndex((e) => e.id === target)));
    setDrag(null);
  };
  const dropCol = (c) => {
    if (drag) onChange(dropInColumn(layout, drag, c));
    setDrag(null);
  };

  const widget = (e, i, list) => (
    <div key={e.id} className={`hw${today ? '' : ` s${SPAN[e.size]}`}${drag === e.id ? ' dragging' : ''}`}
      onDragOver={(ev) => { if (drag && drag !== e.id) ev.preventDefault(); }}
      onDrop={(ev) => { ev.preventDefault(); ev.stopPropagation(); drop(e.id); }}>
      <div className="hw-bar" role="toolbar" aria-label={`${label(tab, e.id)} layout`}>
        <span className="hw-name">{label(tab, e.id)}</span>
        <span className="hw-grip" draggable title="Drag to reorder" aria-hidden="true"
          onDragStart={(ev) => { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.id); setDrag(e.id); }}
          onDragEnd={() => setDrag(null)}>⠿</span>
        <button className="btn" aria-label={`Move ${label(tab, e.id)} up`} disabled={i === 0} onClick={() => onChange(today ? shiftIn(layout, e.id, -1) : shift(layout, e.id, -1))}>↑</button>
        <button className="btn" aria-label={`Move ${label(tab, e.id)} down`} disabled={i === list.length - 1} onClick={() => onChange(today ? shiftIn(layout, e.id, 1) : shift(layout, e.id, 1))}>↓</button>
        {today ? (
          <span className="seg small" role="group" aria-label="Column">
            {[['main', 'Main'], ['side', 'Side']].map(([c, name]) => (
              <button key={c} className={column(e) === c ? 'on' : ''} aria-pressed={column(e) === c} onClick={() => onChange(setColumn(layout, e.id, c))}>{name}</button>
            ))}
          </span>
        ) : (
          <span className="seg small" role="group" aria-label="Size">
            {SIZES.map((s) => (
              <button key={s} className={e.size === s ? 'on' : ''} aria-pressed={e.size === s} onClick={() => onChange(resize(layout, e.id, s))}>{s}</button>
            ))}
          </span>
        )}
        <button className="btn" aria-label={`Hide ${label(tab, e.id)}`} title="Hide" onClick={() => onChange(setHidden(layout, e.id, true))}>−</button>
      </div>
      {items[e.id]}
    </div>
  );

  return (
    <>
      <div className={`hidden-strip${drag ? ' hot' : ''}`} aria-label="Hidden widgets"
        onDragOver={(ev) => { if (drag) ev.preventDefault(); }}
        onDrop={(ev) => { ev.preventDefault(); if (drag) onChange(setHidden(layout, drag, true)); setDrag(null); }}>
        <span className="label">Hidden</span>
        {gone.map((e) => (
          <button key={e.id} className="btn" onClick={() => onChange(setHidden(layout, e.id, false))}>+ {label(tab, e.id)}</button>
        ))}
        {!gone.length && <span className="muted small">Nothing hidden</span>}
        <span className="muted small hint">Drag a widget here to hide it</span>
      </div>
      {today ? (
        <div className="home-cols editing">
          {[['main', 'Main column'], ['side', 'Side column']].map(([c, name]) => {
            const list = shown.filter((e) => column(e) === c);
            return (
              <div key={c} className={`home-col ${c}`}
                onDragOver={(ev) => { if (drag) ev.preventDefault(); }}
                onDrop={(ev) => { ev.preventDefault(); dropCol(c); }}>
                <span className="label">{name}</span>
                {list.map(widget)}
                {!list.length && <p className="muted small">Nothing in this column. Drag a widget here.</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`home-grid${tab === 'week' ? ' week' : ''} editing`}>
          {shown.map((e, i) => widget(e, i, shown))}
        </div>
      )}
    </>
  );
}
