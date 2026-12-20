import { useEffect, useRef, useState } from 'react';
import MonthPicker, { ChoiceGrid, monthTitle } from './MonthPicker.jsx';
import { HOWS, cleanValues } from './collection.js';

export default function CollectionEditor({ name, manual, estimate, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => cleanValues(manual));
  const panel = useRef(null);
  useEffect(() => { panel.current?.querySelector('button[aria-pressed="true"]')?.focus(); }, []);
  return <div ref={panel} className="coll-edit" role="group" aria-label={'Edit ' + name}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}>
    <div className="coll-edit-heading">
      <strong>{name}</strong>
      <span className="muted" aria-live="polite">{draft.date ? monthTitle(draft.date) :
        estimate ? 'Estimated · ' + monthTitle(estimate) : <span role="img" aria-label="Unknown">—</span>}</span>
    </div>
    <div className="coll-fields">
      <MonthPicker value={draft.date || ''} estimate={estimate} onChange={date => setDraft({ ...draft, date })} />
      <div>
        <div className="month-line"><span className="label">Obtained via</span></div>
        <ChoiceGrid label="Obtained via" options={[['', 'Auto'], ...HOWS]} value={draft.how || ''}
          onChange={how => setDraft({ ...draft, how })} />
      </div>
    </div>
    <div className="coll-actions">
      <button type="button" className="btn danger small" disabled={!draft.date && !draft.how} onClick={() => setDraft({})}>Reset</button>
      <button type="button" className="btn ghost small" onClick={onCancel}>Cancel</button>
      <button type="button" className="btn primary small" onClick={() => onSave(cleanValues(draft))}>Save</button>
    </div>
  </div>;
}
