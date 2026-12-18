import { useState } from 'react';
import { SPAN, SIZES, label, visible, hidden, move, shift, resize, setHidden } from './layout.js';

// Widget-området på Home. Viser widgets i lagret rekkefølge og størrelse (rutenett på 3 kolonner).
// I redigeringsmodus får hver widget en verktøylinje: dra-håndtak, opp/ned, S/M/L og skjul.
// `items` er { id: element }; widgets som tegner ingenting skjules av CSS (.hw:empty).
export default function LayoutArea({ tab, layout, items, editing, onChange }) {
  const [drag, setDrag] = useState(null);
  const shown = visible(layout);
  const gone = hidden(layout);

  if (!editing) {
    return (
      <div className="home-grid">
        {shown.map((e) => <div key={e.id} className={`hw s${SPAN[e.size]}`}>{items[e.id]}</div>)}
      </div>
    );
  }

  const drop = (target) => {
    if (drag) onChange(move(layout, drag, layout.findIndex((e) => e.id === target)));
    setDrag(null);
  };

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
      <div className="home-grid editing">
        {shown.map((e, i) => (
          <div key={e.id} className={`hw s${SPAN[e.size]}${drag === e.id ? ' dragging' : ''}`}
            onDragOver={(ev) => { if (drag && drag !== e.id) ev.preventDefault(); }}
            onDrop={(ev) => { ev.preventDefault(); drop(e.id); }}>
            <div className="hw-bar" role="toolbar" aria-label={`${label(tab, e.id)} layout`}>
              <span className="hw-name">{label(tab, e.id)}</span>
              <span className="hw-grip" draggable title="Drag to reorder" aria-hidden="true"
                onDragStart={(ev) => { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.id); setDrag(e.id); }}
                onDragEnd={() => setDrag(null)}>⠿</span>
              <button className="btn" aria-label={`Move ${label(tab, e.id)} up`} disabled={i === 0} onClick={() => onChange(shift(layout, e.id, -1))}>↑</button>
              <button className="btn" aria-label={`Move ${label(tab, e.id)} down`} disabled={i === shown.length - 1} onClick={() => onChange(shift(layout, e.id, 1))}>↓</button>
              <span className="seg small" role="group" aria-label="Size">
                {SIZES.map((s) => (
                  <button key={s} className={e.size === s ? 'on' : ''} aria-pressed={e.size === s} onClick={() => onChange(resize(layout, e.id, s))}>{s}</button>
                ))}
              </span>
              <button className="btn" aria-label={`Hide ${label(tab, e.id)}`} title="Hide" onClick={() => onChange(setHidden(layout, e.id, true))}>−</button>
            </div>
            {items[e.id]}
          </div>
        ))}
      </div>
    </>
  );
}
