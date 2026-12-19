import React, { useState } from 'react';
import { firstPick, MAX_NOTE, noteFor, tierRows, writtenText } from '../charNotes.js';

function NoteField({ note, save, sample }) {
  const [draft, setDraft] = useState(null);
  const text = draft ?? note?.text ?? '';
  return <>
    <textarea className="search" aria-label="Why this tier?" placeholder="Why this tier? For example: Stop at C2."
      maxLength={MAX_NOTE} value={text} onChange={e => setDraft(e.target.value)}
      onBlur={() => {
        if (text.trim() !== (note?.text ?? '')) save(text);
        setDraft(null);
      }} />
    <div className="muted">{note?.at ? writtenText(note.at) + '. ' : ''}{sample ? 'Demo changes are temporary.' : 'Notes stay on this PC.'}</div>
    {text.length > 240 && <div className="muted">{text.length} of {MAX_NOTE}</div>}
  </>;
}

export default function CharacterNotes({ gameId, mod, owned, data, setCharNote, sample }) {
  const rows = tierRows(mod.characters, owned, data?.tiers);
  const [picked, pick] = useState(() => firstPick(rows));
  const [confirm, setConfirm] = useState(false);
  const id = owned.includes(picked) ? picked : firstPick(rows);
  const character = mod.characters.find(c => c.id === id);
  if (!character) return <div className="empty">
    No owned characters yet
    <p className="muted">Mark characters as owned to rank them.</p>
    <a className="btn" href={`#/game/${gameId}/characters/roster`}>Open roster</a>
  </div>;

  const current = data?.tiers?.[id] ?? null;
  const move = (char, tier) => {
    if (owned.includes(char) && (data?.tiers?.[char] ?? null) !== tier) setCharNote(gameId, { tier: { char, tier } });
  };
  return <div className="char-two wide-left char-notes">
    <section className="widget">
      <div className="w-head">My tier list<span className="w-note">Drag characters between rows</span>
        {confirm ? <>
          <button className="btn danger small" onClick={() => { setCharNote(gameId, { resetTiers: true }); setConfirm(false); }}>Reset all tiers</button>
          <button className="btn ghost small" onClick={() => setConfirm(false)}>Cancel</button>
        </> : <button className="btn ghost small" onClick={() => setConfirm(true)}>Reset tiers</button>}
      </div>
      {rows.map(({ tier, chars }) => <div className="kv-row" key={tier ?? 'unranked'}
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); move(e.dataTransfer.getData('application/x-atlas-character'), tier); }}>
        <span className="label">{tier ?? 'Unranked'}</span>
        <div className="note-options">
          {!chars.length && <span className="muted">Empty</span>}
          {chars.map(c => <button key={c.id} className={c.id === id ? 'chip on' : 'chip'} title={c.name}
            aria-pressed={c.id === id} onClick={() => pick(c.id)} draggable
            onDragStart={e => e.dataTransfer.setData('application/x-atlas-character', c.id)}>
            {c.icon && <img src={c.icon} alt="" draggable={false} />}{mod.label?.(c.name) ?? c.name}
          </button>)}
        </div>
      </div>)}
    </section>
    <section className="widget">
      <div className="w-head">Why<span className="w-note">{mod.label?.(character.name) ?? character.name}</span></div>
      <div>{current ? 'Tier ' + current : 'Unranked'}</div>
      <div className="note-options">
        {rows.map(({ tier }) => <button key={tier ?? 'unranked'} className={current === tier ? 'chip on' : 'chip'}
          aria-pressed={current === tier} onClick={() => move(id, tier)}>{tier ?? 'Unranked'}</button>)}
      </div>
      <NoteField key={id} sample={sample} note={noteFor(data?.notes, id)} save={text => setCharNote(gameId, { note: { char: id, text } })} />
    </section>
  </div>;
}
