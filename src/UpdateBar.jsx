import { useState } from 'react';
import { updateNotice } from './update.js';

// Gul stripe under toppfeltet når en oppdatering er klar. Knappen er den vanlige .btn (mørk variant
// fordi stripen er gul) og har samme tekst som i Innstillinger.
export default function UpdateBar({ update }) {
  const [dismissed, setDismissed] = useState(null);
  const notice = updateNotice(update, dismissed);
  if (!notice) return null;
  return (
    <div className="update-bar" role="status">
      <span className="update-text">{notice.text}</span>
      <button className="btn dark" onClick={() => window.atlas.installUpdate()}>Restart to update</button>
      <button className="update-x" title="Hide until next start" aria-label="Hide" onClick={() => setDismissed(notice.version)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  );
}
