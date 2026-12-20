// Footeren nederst i vinduet: versjon, What's new (prikk når det er noe nytt du ikke har sett),
// tastatursnarveier og oppdateringsstatus. Bare det nødvendige.
import { HREF, versionLabel, updateText, hasUnseen } from './changelog.js';

export default function Footer({ version, update, seen, active = false, status }) {
  const own = updateText(update);
  // Uten status: bare oppdateringsteksten, som før.
  const list = Array.isArray(status) ? status : own ? [{ id: 'update', ...own, href: null }] : [];
  const unseen = hasUnseen(seen, version);
  return (
    <footer className="app-footer">
      <span>{versionLabel(version)}</span>
      <a href={HREF} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
        What's new{unseen && !active && <i className="foot-dot" aria-label="New changes" />}
      </a>
      <button className="text-btn" onClick={() => window.dispatchEvent(new Event('atlas:shortcuts'))}>Keyboard shortcuts</button>
      {list.length > 0 && (
        <div className="foot-health" aria-label="Atlas status">
          {list.map((x) => {
            const cls = `foot-status ${x.tone || ''} ${x.id !== 'update' && !x.tone ? 'quiet' : ''}`.replace(/\s+/g, ' ').trim();
            return x.href ? <a key={x.id} className={cls} href={x.href}>{x.text}</a> : <span key={x.id} className={cls}>{x.text}</span>;
          })}
        </div>
      )}
    </footer>
  );
}
