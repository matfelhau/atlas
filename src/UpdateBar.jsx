import { useState } from 'react';
import { updateNotice } from './update.js';

// Gul stripe under toppfeltet når en oppdatering er klar. Knappene er den vanlige .btn (mørk variant
// fordi stripen er gul); «Restart to update» har samme tekst som i Innstillinger.
// «What's new» viser punktene fra release notes, når versjonen har dem.
export default function UpdateBar({ update }) {
  const [dismissed, setDismissed] = useState(null);
  const [open, setOpen] = useState(false);
  const notice = updateNotice(update, dismissed);
  if (!notice) return null;
  return (
    <div className="update-bar" role="status">
      <span className="update-text">{notice.text}</span>
      {notice.notes.length > 0 && (
        <button className="btn dark" aria-expanded={open} onClick={() => setOpen(!open)}>What's new</button>
      )}
      <button className="btn dark" onClick={() => window.atlas.installUpdate()}>Restart to update</button>
      <button className="icon-btn on-gold" title="Hide until next start" aria-label="Hide" onClick={() => setDismissed(notice.version)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      {open && notice.notes.length > 0 && (
        <div className="update-notes">
          <div className="bell-head">What's new in {notice.version}</div>
          <ul>
            {notice.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
          {notice.more > 0 && <div className="muted small">and {notice.more} more</div>}
        </div>
      )}
    </div>
  );
}
