export default function SlimWidget({ title, hint, onHide }) {
  return (
    <section className="widget slim">
      <div className="w-head">
        {title}
        {onHide && <button className="btn ghost small" aria-label={`Hide ${title}`} title="Bring it back with Edit layout." onClick={onHide}>Hide</button>}
      </div>
      <div className="muted small">{hint}</div>
    </section>
  );
}
