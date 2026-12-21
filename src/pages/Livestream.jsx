import { StatValue, PanelNote } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { useState } from 'react';
import { versionList, streamInfo, sortReveals, addCode, addReveal, setVerdict, setNote, toggleUsed, removeCode, removeReveal, counts, emptyBoard, MAX_CODES, MAX_REVEALS } from '../livestream.js';
import { dayLabel } from '../updateDay.js';
import { uiDate } from '../labels.js';

const dateOf = (ms) => uiDate(ms, { weekday: 'short', day: 'numeric', month: 'short' });
const clockOf = (ms) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
const VERDICTS = [['want', 'Want'], ['maybe', 'Maybe'], ['skip', 'Skip']];
const copy = (text) => { try { navigator.clipboard?.writeText(text); } catch { /* clipboard not available */ } };

// Versions › Livestream (docs/specs/104.md): stream date from the game file, codes and reveals typed in by the user.
// boards = { [version]: { codes, reveals } } for this game; setBoard(version, board) saves one board. No countdown, no guessed dates.
// initial: version picked first (default the newest).
export default function Livestream({ game, boards, setBoard, initial }) {
  const list = versionList(game);
  const [picked, setPicked] = useState(initial || list[0] || null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  if (!picked) return <div className="empty"><div>No versions known for this game.</div></div>;
  const board = boards?.[picked] || emptyBoard();
  const info = streamInfo(game, picked);
  const c = counts(board);
  const save = (b) => setBoard(picked, b);

  const addCodeNow = () => {
    const next = addCode(board, code);
    if (next === board) return;
    save(next);
    setCode('');
  };
  const addRevealNow = () => {
    const next = addReveal(board, name);
    if (next === board) return;
    save(next);
    setName('');
  };

  return (
    <div className="ud">
      <div className="ls-chips">
        {list.slice(0, 4).map((v) => (
          <button key={v} className={`chip${v === picked ? ' on' : ''}`} aria-pressed={v === picked} onClick={() => setPicked(v)}>{v}</button>
        ))}
      </div>

      <div className="statbar kpis">
        <div className="stat">
          <StatValue state={valueState({ value: info.state === 'unknown' ? null : info.at !== null ? dateOf(info.at) : dayLabel(info.date) })} />
          <div className="label">Livestream</div>
        </div>
        <div className="stat">
          <StatValue state={valueState({ value: info.at !== null ? clockOf(info.at) : null })} />
          <div className="label">Starts, your time</div>
          {info.at !== null && <><span className="muted">Server time {info.server}</span> <span className={`chip${info.state === 'confirmed' ? ' up' : ''}`}>{info.state === 'confirmed' ? 'Confirmed' : 'Estimated'}</span></>}
        </div>
        <div className="stat"><div className="big">{c.want}</div><div className="label">Want</div></div>
        <div className="stat"><div className="big">{c.codesLeft}</div><div className="label">Codes to redeem</div></div>
      </div>

      {info.at === null && <PanelNote text={info.state === 'unknown' ? 'Not announced yet.' : 'Time unknown.'} />}
      <div className="ud-cols">
        <section className="widget">
          <div className="w-head">Codes<span className="w-note">Typed in by you</span></div>
          <div className="kv-row">
            <input className="search" placeholder="Code from the stream" aria-label="Code from the stream" value={code} maxLength={40}
              onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && board.codes.length < MAX_CODES) addCodeNow(); }} />
            <button className="btn small" disabled={board.codes.length >= MAX_CODES} onClick={addCodeNow}>Add</button>
          </div>
          {board.codes.length ? board.codes.map((k) => (
            <div key={k.code} className="kv-row">
              <span><b>{k.code}</b> {k.used && <span className="chip up">Redeemed</span>}</span>
              <span>
                <button className="btn small" onClick={() => copy(k.code)}>Copy</button>{' '}
                <button className="btn small" onClick={() => save(toggleUsed(board, k.code))}>Mark redeemed</button>{' '}
                <button className="btn ghost small" onClick={() => save(removeCode(board, k.code))}>Remove</button>
              </span>
            </div>
          )) : <div className="empty"><div>No codes yet.</div><div className="muted">Type the codes in as they are shown in the stream.</div></div>}
          <div className="muted">Redeem codes in game. Atlas does not know when they expire.</div>
        </section>

        <section className="widget">
          <div className="w-head">Reveals<span className="w-note">{c.want} want, {c.maybe} maybe, {c.skip} skip</span></div>
          <div className="kv-row">
            <input className="search" placeholder="Character, weapon or event" aria-label="Character, weapon or event" value={name} maxLength={60}
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && board.reveals.length < MAX_REVEALS) addRevealNow(); }} />
            <button className="btn small" disabled={board.reveals.length >= MAX_REVEALS} onClick={addRevealNow}>Add</button>
          </div>
          {board.reveals.length ? sortReveals(board.reveals).map((r) => (
            <div key={r.id}>
              <div className="kv-row">
                <b className={r.verdict === 'skip' ? 'muted' : ''}>{r.name}</b>
                <span className="ls-chips">
                  {VERDICTS.map(([v, label]) => (
                    <button key={v} className={`chip${r.verdict === v ? ' on' : ''}`} aria-pressed={r.verdict === v} onClick={() => save(setVerdict(board, r.id, v))}>{label}</button>
                  ))}{' '}
                  <button className="btn ghost small" onClick={() => save(removeReveal(board, r.id))}>Remove</button>
                </span>
              </div>
              <input className="search note" placeholder="What did you think?" aria-label={`Note for ${r.name}`} maxLength={140} defaultValue={r.note}
                onBlur={(e) => { if (e.target.value.trim() !== r.note) save(setNote(board, r.id, e.target.value)); }} />
            </div>
          )) : <div className="empty"><div>No reveals noted.</div><div className="muted">Add what was shown and mark what you want.</div></div>}
        </section>
      </div>
    </div>
  );
}
