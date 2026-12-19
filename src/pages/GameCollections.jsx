import { useRef, useState } from 'react';
import { shouldCloseForm, draftKey } from '../dexForm.js';
import { rows as dexRows, kpis as dexKpis, changes as dexChanges, hasValues, MAX_COUNT } from '../dex.js';
import { uiDate } from '../labels.js';
import { clock } from '../time.js';

const dateOf = (t) => uiDate(t, { day: 'numeric', month: 'short' });
const stamp = (t) => `${dateOf(t)} ${clock(t)}`;
const num = (n) => n.toLocaleString('en-GB');
// Collections (idea 70): the game's own collection book, counts per category. Atlas stores only the numbers.
export default function GameCollections({ game, dex, sample = false, setDex, readDex }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const read = async () => {
    setBusy(true);
    try { setResult(await readDex(game.id)); } catch { setResult({ ok: false, status: 'none', saved: [], error: 'Could not start.' }); }
    setBusy(false);
  };
  return <GameCollectionsView config={game.collections} dex={dex} sample={sample} busy={busy} result={result} onRead={read} onSave={(value) => setDex(game.id, value)} />;
}

// result: { ok, status, saved, error } from readDex, or null. Presentational, so the render test can check the classes.
export function GameCollectionsView({ config, dex, sample = false, result, busy = false, onRead, onSave }) {
  const [editing, setEditing] = useState(null);
  // Every opening of the form is a new session. A save reply only closes the session it was sent from,
  // so cancel + reopen of the same category is a different session too.
  const counter = useRef(0);
  const openRef = useRef(null);
  const closeForm = () => { openRef.current = null; setEditing(null); };
  const [refused, setRefused] = useState('');
  const [have, setHave] = useState('');
  const [total, setTotal] = useState('');
  const cats = config?.categories || [];
  const source = config?.source || 'collection book';
  const list = dexRows(dex, cats);
  const stats = dexKpis(dex, cats);
  const feed = dexChanges(dex, cats);

  const nHave = /^\d{1,4}$/.test(have.trim()) ? Number(have) : null;
  const nTotal = total.trim() === '' ? null : /^\d{1,4}$/.test(total.trim()) ? Number(total) : NaN;
  const ok = nHave !== null && nHave <= MAX_COUNT && (nTotal === null || (Number.isInteger(nTotal) && nTotal >= 1 && nTotal <= MAX_COUNT && nHave <= nTotal));
  // Sample numbers are read-only: Edit starts blank, and what is typed is the user's own first count.
  const edit = (r) => { openRef.current = ++counter.current; setEditing(r.id); setRefused(''); setHave(r.have === null || sample ? '' : String(r.have)); setTotal(r.total === null || sample ? '' : String(r.total)); };
  // The page only reports success once the main process has accepted the count.
  // A late reply only closes the form session it was sent from, never one opened since.
  const draftRef = useRef('');
  draftRef.current = draftKey(have, total);
  const saveSeq = useRef(0);
  const send = (value, session = null, sentDraft = null, saveId = null) => Promise.resolve(onSave(value)).then((saved) => {
    if (saved === false) { setRefused('Could not save that count.'); return; }
    setRefused('');
    if (shouldCloseForm(openRef.current, session, draftRef.current, sentDraft, saveSeq.current, saveId)) closeForm();
  });
  const save = () => { if (ok) send({ cat: editing, have: nHave, total: nTotal }, openRef.current, draftKey(have, total), ++saveSeq.current); };
  // Main takes the step from the stored count, so two quick clicks add two.
  const step = (r, by) => send({ cat: r.id, by });

  return (
    <div className="plan">
      <h3>Collections</h3>
      <p className="muted">Counts from the game's {source}. Atlas stores only the numbers.</p>

      <div className="statbar kpis">
        <div className="stat">
          {stats.have === null ? <div className="big muted">Unknown</div> : <div className="big">{num(stats.have)} of {num(stats.total)}</div>}
          <div className="label">Registered</div>
          {stats.have !== null && <span className="chip">In {stats.counted} of {stats.categories} categories</span>}
        </div>
        <div className="stat">
          {stats.pct === null ? <div className="big muted">Unknown</div> : <div className="big">{stats.pct}%</div>}
          <div className="label">Complete</div>
        </div>
        <div className="stat">
          {stats.newSince === null ? <div className="big muted">Unknown</div> : <div className="big">{num(stats.newSince.n)}</div>}
          <div className="label">New since last read</div>
          {stats.newSince !== null && <span className="chip">On {dateOf(stats.newSince.day)}</span>}
        </div>
        <div className="stat">
          {stats.lastAt === null ? <div className="big muted">Unknown</div> : <div className="big">{stamp(stats.lastAt)}</div>}
          <div className="label">Last read</div>
        </div>
      </div>

      {sample && <p className="muted">These are sample numbers. Press Edit on a category to type your own.</p>}
      {refused && <p className="muted" role="alert">{refused}</p>}

      {!hasValues(dex) && (
        <div className="empty">
          <span>No counts yet</span>
          <span className="muted">Type a category's numbers with Edit.</span>
        </div>
      )}

      <section className="widget">
        <div className="w-head">Categories<span className="w-note">From the {source} home screen</span></div>
        {list.map((r) => (
          <div key={r.id}>
            <div className="kv-row">
              <span>{r.label}</span>
              {editing === r.id ? (
                <span>
                  <input className="search" inputMode="numeric" placeholder="Have" aria-label={`Have in ${r.label}`} value={have} onChange={(e) => setHave(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />{' '}
                  <input className="search" inputMode="numeric" placeholder="Total" aria-label={`Total in ${r.label}`} value={total} onChange={(e) => setTotal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
                </span>
              ) : r.have === null ? <span className="muted">Unknown</span>
                : <b>{r.total === null ? `${num(r.have)}, total unknown` : `${num(r.have)} of ${num(r.total)}`}</b>}
            </div>
            {r.share !== null && editing !== r.id && <div className="meter"><i style={{ width: `${Math.round(r.share * 100)}%` }} /></div>}
            <div className="kv-row">
              <span className="muted">{r.at === null ? '' : r.src === 'manual' ? `Typed ${dateOf(r.at)}` : `Read ${stamp(r.at)}`}</span>
              <span>
                {editing === r.id ? (
                  <>
                    <button className="btn small" disabled={!ok} onClick={save}>Save</button>{' '}
                    <button className="btn ghost small" onClick={closeForm}>Cancel</button>
                  </>
                ) : (
                  <>
                    <button className="btn ghost small" onClick={() => edit(r)}>Edit</button>
                    {r.have !== null && !sample && (
                      <>
                        {' '}<button className="btn ghost small" disabled={r.have >= MAX_COUNT || (r.total !== null && r.have >= r.total)} onClick={() => step(r, 1)}>Add one</button>
                        {' '}<button className="btn ghost small" disabled={r.have <= 0} onClick={() => step(r, -1)}>Remove one</button>
                      </>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>
        ))}
      </section>

      <div className="tlw-lower">
        <section className="widget">
          <div className="w-head">Read from {source}</div>
          {config?.reader === true ? (
            <>
              <ol className="muted">
                <li>Open the {source} in the game.</li>
                <li>Stay on its home screen with all categories visible.</li>
                <li>Press Read. Atlas reads the game window once.</li>
              </ol>
              <div className="kv-row">
                <button className="btn small" disabled={busy} onClick={onRead}>Read {source}</button>
                <ReadResult result={result} source={source} />
              </div>
              <p className="muted">Atlas reads only the game window and never clicks for you. No picture is saved.</p>
            </>
          ) : (
            <p className="muted">Screen reading for this page is not switched on yet. Type the numbers with Edit.</p>
          )}
        </section>

        <section className="widget">
          <div className="w-head">Changes</div>
          {feed.length === 0 ? (
            <div className="empty">
              <span>No changes yet</span>
              <span className="muted">A change shows here the second time a category is read or typed.</span>
            </div>
          ) : feed.map((c, i) => (
            <div key={i} className="kv-row">
              <span>{c.label} <span className="muted">{c.from} to {c.to}</span></span>
              <span><span className="chip">{Math.abs(c.diff)} {c.diff > 0 ? 'more' : 'fewer'}</span> <span className="muted">{dateOf(c.at)}</span></span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

function ReadResult({ result, source }) {
  if (!result) return null;
  if (!result.ok) {
    return <span><span className="chip down">Could not start</span> <span className="muted">{result.error}</span></span>;
  }
  if (result.status === 'saved') return <span className="muted">Saved {result.saved.length} {result.saved.length === 1 ? 'category' : 'categories'}.</span>;
  if (result.status === 'unchanged') return <span className="muted">No change.</span>;
  return <span><span className="chip down">Unreadable</span> <span className="muted">Open the {source} home screen and read again.</span></span>;
}
