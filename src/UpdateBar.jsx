import { useState } from 'react';
import { updateNotice } from './update.js';

// Gul stripe under toppfeltet når en oppdatering er klar. Knappen installerer og starter på nytt.
export default function UpdateBar({ update }) {
  const [dismissed, setDismissed] = useState(null);
  const notice = updateNotice(update, dismissed);
  if (!notice) return null;
  return (
    <div className="update-bar" role="status">
      <span className="update-text">{notice.text}</span>
      <button className="update-go" onClick={() => window.atlas.installUpdate()}>
        <i><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg></i>
        Restart now
      </button>
      <button className="update-x" title="Hide until next start" aria-label="Hide" onClick={() => setDismissed(notice.version)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  );
}
