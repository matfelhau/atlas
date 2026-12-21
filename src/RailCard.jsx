// The small card of a rail game (spec 168). Read only: no button or link inside. Data comes from railCard (src/waiting.js).
export default function RailCard({ card, top, id }) {
  if (!card) return null;
  return (
    <div className="rail-card" role="tooltip" id={id} style={{ top }}>
      <b>{card.name}</b>
      <span className="muted">{card.played}</span>
      {card.rows.map((r) => (
        <div className="do-now-what" key={r.key}><b>{r.title}</b><span className="muted">{r.reason}</span></div>
      ))}
      {card.more > 0 && <p className="muted">{card.more} more on Home</p>}
      {card.status === 'calm' && <p className="muted">Nothing waiting today.</p>}
      {card.status === 'unknown' && <p className="muted">Nothing tracked yet.</p>}
      {card.stamina && <div className="kv-row"><span>{card.stamina.label}</span><span className="muted">{card.stamina.text}</span></div>}
    </div>
  );
}
