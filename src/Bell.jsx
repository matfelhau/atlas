import { useEffect, useRef, useState } from 'react';
import { unreadCount, list, applyRead, FILTERS, ago, panelPos } from './inbox.js';

// Varselklokka i tittellinjen: prikk for uleste og et lite panel med de siste varslene.
// Tilstanden (state.inbox) kommer fra main; lest-status settes via applyRead, delt med main.
export default function Bell({ inbox, setInbox }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('all');
  const [pos, setPos] = useState(null);
  const box = useRef(null);
  const button = useRef(null);
  const unread = unreadCount(inbox);
  const groups = list(inbox, { type, now: Date.now() });

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    // Esc lukker panelet og gir fokus tilbake til bjella, så tastaturbrukere ikke starter fra toppen igjen.
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    // Panelet ligger fast i vinduet, så det følger knappen når vinduet endrer størrelse.
    const place = () => {
      const el = button.current;
      if (!el) return;
      const scale = parseFloat(getComputedStyle(el.closest('.app') || document.documentElement).zoom) || 1;
      setPos(panelPos(el.getBoundingClientRect(), window.innerWidth, scale));
    };
    place();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', place); };
  }, [open]);

  const mark = (value) => {
    const next = applyRead(inbox, value);
    if (!next) return;
    setInbox(next);
    window.atlas.setInboxRead(value);
  };

  return (
    <span className="bell" ref={box}>
      <button ref={button} className="icon-btn" onClick={() => setOpen(!open)} title="Notifications" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <i className="bell-dot" />}
      </button>
      {open && (
        <div className="bell-panel" style={pos || undefined}>
          <div className="bell-head">
            <b>Notifications</b>
            {unread > 0 && <span className="muted">{unread} new</span>}
            <button className="btn ghost small" disabled={!unread} onClick={() => mark('all')}>Mark all read</button>
          </div>
          <div className="bell-tabs">
            {FILTERS.map(([id, label]) => <button key={id} className={type === id ? 'on' : ''} onClick={() => setType(id)}>{label}</button>)}
          </div>
          {groups.length ? groups.map((g) => (
            <div key={g.label}>
              <div className="bell-day">{g.label}</div>
              {g.items.map((i) => {
                const inner = (
                  <>
                    <span><b>{i.title}</b><span className="muted">{i.body}{i.status === 'held' ? ' · held until you stop playing' : ''}</span></span>
                    {i.unread && <i className="bell-dot inline" />}
                    <span className="muted">{ago(i.at, Date.now())}</span>
                  </>
                );
                // Et varsel med lenke åpner siden og merkes som lest.
                return i.href
                  ? <a key={i.key} className="bell-item" href={i.href} onClick={() => { if (i.unread) mark([i.key]); setOpen(false); }}>{inner}</a>
                  : <button key={i.key} className="bell-item" onClick={() => i.unread && mark([i.key])}>{inner}</button>;
              })}
            </div>
          )) : <div className="muted bell-none">Nothing here yet. Notifications show up once they are turned on in Settings.</div>}
          <a className="bell-foot" href="#/settings/notifications" onClick={() => setOpen(false)}>Notification settings</a>
        </div>
      )}
    </span>
  );
}
