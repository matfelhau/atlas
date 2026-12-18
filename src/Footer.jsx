// Footeren nederst i vinduet: versjon, What's new (prikk når det er noe nytt du ikke har sett),
// tastatursnarveier og oppdateringsstatus. Bare det nødvendige.
import { HREF, versionLabel, updateText, hasUnseen } from './changelog.js';

export default function Footer({ version, update, seen, active = false }) {
  const status = updateText(update);
  const unseen = hasUnseen(seen, version);
  return (
    <footer className="app-footer">
      <span>{versionLabel(version)}</span>
      <a href={HREF} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
        What's new{unseen && !active && <i className="foot-dot" aria-label="New changes" />}
      </a>
      <button className="text-btn" onClick={() => window.dispatchEvent(new Event('atlas:shortcuts'))}>Keyboard shortcuts</button>
      {status && <span className={`foot-status ${status.tone}`.trim()}>{status.text}</span>}
    </footer>
  );
}
