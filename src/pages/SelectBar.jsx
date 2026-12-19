// Handlingsrad og bildeark for flervalg på karakterkort (idé 88). Begge er rene visninger uten data.
import { EXPORT_MAX, selectedText } from '../multiselect.js';

export function SelectBar({ count = 0, hidden = 0, allOwned = false, allWished = false, canOwn = true, canWish = true, canBuilds = true, ready = true, result = '', onWish, onOwned, onCopy, onExport, onClear }) {
  const none = count === 0;
  const tooMany = count > EXPORT_MAX;
  return (
    <div className="select-bar">
      <span className="muted">{selectedText(count, hidden)}</span>
      {canWish && <button className="btn small" disabled={none} onClick={onWish}>{allWished ? 'Remove from wishlist' : 'Add to wishlist'}</button>}
      {canOwn && <button className="btn small" disabled={none} onClick={onOwned}>{allOwned ? 'Mark as not owned' : 'Mark as owned'}</button>}
      {canBuilds && <button className="btn small" disabled={none || !ready} onClick={onCopy}>Copy builds</button>}
      <button className="btn small" disabled={none || tooMany} title={tooMany ? `Pick ${EXPORT_MAX} or fewer to export` : undefined} onClick={onExport}>Export image</button>
      <button className="btn ghost small" disabled={none} onClick={onClear}>Clear</button>
      {result && <span className="muted" role="status">{result}</span>}
    </div>
  );
}

// Arket som erstatter kortrutenettet. picked: [{ id, name, rarity, element, icon }]. sheetRef peker på .widget (det som fanges).
export function ExportSheet({ name = '', picked = [], owned = [], elementIcon = () => null, shortName = (n) => n, saved = '', cell, sheetRef, onSave, onClose }) {
  const have = new Set(owned);
  return (
    <div>
      <div className="select-bar">
        <button className="btn primary small" onClick={onSave}>Save image</button>
        <button className="btn small" onClick={onClose}>Close</button>
        {saved && <span className="muted" role="status">{saved === true ? 'Image saved' : saved}</span>}
      </div>
      <div className="widget export-sheet" ref={sheetRef}>
        <div className="w-head">{name}<span className="w-note">{picked.length} characters</span></div>
        <div className="cards" style={cell ? { gridTemplateColumns: `repeat(10, ${cell}px)` } : undefined}>
          {picked.map((c) => (
            <div key={c.id} className={`card r${c.rarity}${have.has(c.id) ? ' owned' : ''}`}>
              <div className="card-art">
                <img src={c.icon || c.remote} alt="" />
                {c.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
              </div>
              <div className="card-name">{shortName(c.name)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
