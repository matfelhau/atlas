// Kort bekreftelse etter at et klikk fjernet en karakter. Området finnes alltid, så skjermleseren leser teksten når den dukker opp.
export default function UndoNotice({ notice, onUndo }) {
  return (
    <div className="undo-notice" aria-live="polite">
      {notice && (
        <div className="kv-row">
          <span>{notice.text} · </span>
          <button type="button" className="btn small" onClick={onUndo}>Undo</button>
        </div>
      )}
    </div>
  );
}
