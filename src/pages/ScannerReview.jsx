import { useEffect, useState } from 'react';
import { cards, parseInput, EMPTY_TEXT, NO_CROP } from '../scanReview.js';

// Scanner › Review. Henter utsnittene (bare i minnet i main) og gir resten til den rene visningen under.
export default function ScannerReview({ game, mod, state }) {
  const [crops, setCrops] = useState({});
  const list = cards(state.review, (id) => mod.find(id)?.name || id);
  const ids = list.map((c) => c.id).join('|');
  useEffect(() => {
    let live = true;
    Promise.all(list.map((c) => window.atlas.reviewCrop(c.id).then((png) => [c.id, png]))).then((rows) => live && setCrops(Object.fromEntries(rows.filter(([, p]) => p))));
    return () => { live = false; };
  }, [ids]);
  return <Review cards={list} crops={crops} resolve={(id, value) => window.atlas.reviewResolve(id, value)} />;
}

// Selve siden, uten datalasting (render-test i test/scanner-review-render.test.mjs).
export function Review({ cards: list, crops = {}, resolve }) {
  return (
    <div className="scanner">
      <p className="muted">The scanner was not sure about these values, so it kept your current ones.</p>
      {list.length === 0 ? (
        <section className="widget">
          <div className="w-head">Review misreads</div>
          <div className="empty"><span>{EMPTY_TEXT}</span></div>
        </section>
      ) : list.map((c) => <Card key={c.id} card={c} crop={crops[c.id]} resolve={resolve} />)}
    </div>
  );
}

function Card({ card, crop, resolve }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const send = async (value) => {
    const r = await resolve(card.id, value);
    if (r && !r.ok) setError(r.error || 'Could not save.');
  };
  const save = () => {
    const v = parseInput(card.field, text);
    if (v === null) { setError('Enter a valid value for this field.'); return; }
    setError('');
    send(v);
  };
  return (
    <section className="widget">
      <div className="w-head">{card.title}</div>
      <p className="muted">Read as “{card.raw}” · {card.conf}% sure</p>
      {crop ? <img className="review-crop" src={crop} alt={`What the scanner saw for ${card.title}`} /> : <p className="muted">{NO_CROP}</p>}
      {card.options.length > 0 && (
        <div className="set-buttons" role="group" aria-label="Alternatives">
          {card.options.map((o) => <button key={o.label} className="chip" onClick={() => send(o.value)}>{o.label}</button>)}
        </div>
      )}
      <div className="set-buttons">
        <input className="search" placeholder="Other value" aria-label={`Other value for ${card.title}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className="btn" onClick={save}>Save</button>
        <button className="btn ghost" onClick={() => send(null)}>Skip</button>
      </div>
      {error && <p className="down">{error}</p>}
    </section>
  );
}
