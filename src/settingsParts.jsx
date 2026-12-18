// Små byggeklosser delt av Settings-sidene.
export function HourSelect({ label, value, onChange }) {
  return (
    <select className="btn" aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
    </select>
  );
}

export function Toggle({ on, onChange, label, disabled = false }) {
  return (
    <button className={on ? 'toggle on' : 'toggle'} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

export function Row({ title, text, children }) {
  return (
    <div className="set-row">
      <div>
        <div className="set-title">{title}</div>
        {text && <div className="set-text">{text}</div>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}
