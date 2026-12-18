import { useEffect, useState } from 'react';
import { groupedShortcuts, matchesShortcut, shortcutsAsText } from './shortcuts.js';

// Snarveisoversikten (idé 85): åpnes med ?, eller fra søket (Ctrl+K). Innholdet kommer fra src/shortcuts.js.
export default function ShortcutsOverlay() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (matchesShortcut('help', e)) { e.preventDefault(); setOpen((o) => !o); }
      else if (open && matchesShortcut('close', e)) setOpen(false);
    };
    const show = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('atlas:shortcuts', show);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('atlas:shortcuts', show); };
  }, [open]);

  useEffect(() => { if (!open) setCopied(false); }, [open]);
  if (!open) return null;

  const copy = () => navigator.clipboard?.writeText(shortcutsAsText()).then(() => setCopied(true), () => {});

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="dialog keys" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="keys-head">
          <h2>Keyboard shortcuts</h2>
          <span className="muted">Press ? anywhere to open this</span>
          <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close" autoFocus>×</button>
        </div>
        <div className="keys-grid">
          {groupedShortcuts().map(({ group, items }) => (
            <section key={group} className="panel keys-group">
              <div className="keys-label">{group}</div>
              {items.map((s) => (
                <div key={s.id} className="keys-row">
                  <span>{s.label}</span>
                  <span className="keys-keys">{s.keys.map((k) => <span key={k} className="kbd">{k}</span>)}</span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className="keys-foot">
          <span className="muted">Shortcuts also show next to menu items.</span>
          <button className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy as list'}</button>
        </div>
      </div>
    </div>
  );
}
