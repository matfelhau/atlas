import { StatValue, PanelNote } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { useEffect, useState } from 'react';
import { buildsByChar } from '../roster.js';
import { rankOf } from '../ranks.js';
import { wornPieces, rollMatrix, setCounts, critSummary, pieceError, savePiece } from '../gear.js';
import { uiDate } from '../labels.js';

export default function GearRolls({ game, state, mod, setGear }) {
  const [details, setDetails] = useState(null);
  const [picked, setPicked] = useState(null);
  useEffect(() => {
    if (!mod.loadDetails) return;
    let live = true;
    mod.loadDetails().then(data => { if (live) setDetails(data); });
    return () => { live = false; };
  }, [mod]);

  const { id, gear } = game;
  const owned = new Set(state.owned?.[id]);
  const worn = state.gear?.[id]?.worn || {};
  const builds = buildsByChar(mod.characters, state.builds?.[id], c => details?.characters?.[c.id]);
  const characters = mod.characters.filter(c => owned.has(c.id)).map(c => ({
    ...c, pieces: wornPieces(c.id, gear, builds[c.id], worn),
  })).sort((a, b) => Number(!!b.pieces.length) - Number(!!a.pieces.length) || a.name.localeCompare(b.name));
  const selected = characters.find(c => c.id === picked) || characters[0];
  const charId = selected?.id;
  const build = builds[charId];
  // Edit the stored values, not roll counts inferred from the display values.
  const pieces = (selected?.pieces || []).map(p => ({ ...p, raw: worn[charId]?.[p.slot] }));
  const rank = rankOf(charId, build?.cover?.cons === false && build.cons === 0 ? null : builds, state.ranks?.[id]).rank;
  const canEdit = gear.source === 'manual' && !!setGear && !state.sampleOwned?.includes(id);
  const save = (slot, piece) => setGear(id, { worn: { char: charId, slot, piece } });
  return <Rolls key={charId} game={game} characters={characters} charId={charId} pieces={pieces}
    rank={rank} canEdit={canEdit} save={save} onPick={setPicked} />;
}

const label = (schema, prop) => schema.props.find(p => p.id === prop)?.label || prop;
const valueText = (value, percent) => value == null ? 'Unknown' : `${value}${percent ? '%' : ''}`;

function Matrix({ schema, matrix, sets }) {
  const { cols, rows } = matrix;
  return (
    <section className="widget" style={{ minWidth: 0 }}>
      <div className="w-head" style={{ flexWrap: 'wrap', whiteSpace: 'normal' }}>Substat rolls
        <span className="w-note">{sets.map(s => `${s.name} ${s.pieces}`).join(' · ')}</span>
      </div>
      <p className="muted">Each number is how many times that substat was rolled on that piece. A new substat counts as 1. Bold means 3 or more.</p>
      <div className="roster-wrap">
        <table className="roster" style={{ tableLayout: 'fixed', minWidth: (cols.length + 2) * 112 }}>
          <thead><tr>
            <th>Substat</th>
            {cols.map(col => (
              <th className="num" key={col.slot} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                {col.label}
                {col.main && <div className="muted">{label(schema, col.main)}</div>}
                {col.level != null && <div className="muted">Level {col.level}</div>}
              </th>
            ))}
            <th className="num">Total rolls</th>
          </tr></thead>
          <tbody>{rows.map(row => (
            <tr key={row.prop}>
              <td style={{ whiteSpace: 'normal' }}>{row.crit ? <span className="chip strong">{row.label}</span> : row.label}</td>
              {row.cells.map((cell, i) => (
                <td className="num" key={cols[i].slot}>
                  {cell === null ? '—' : cell === 'unknown' ? (
                    <span className="muted" title="Roll count unknown">{valueText(row.values[i], schema.props.find(p => p.id === row.prop)?.percent)}</span>
                  ) : cell >= 3 ? <b>{cell}</b> : cell === 0 ? <span style={{ color: 'var(--dim)' }}>0</span> : cell}
                </td>
              ))}
              <td className="num"><b>{row.total ?? 'Unknown'}</b></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

const slotText = slot => slot ? `${slot.label}, ${slot.count}` : 'Unknown';

function Summary({ sets, stats }) {
  return (
    <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <section className="widget">
        <div className="w-head">Set bonuses</div>
        {sets.length ? sets.map(s => <div className="kv-row" key={s.name}><span>{s.name}</span><b>{s.pieces} pieces</b></div>)
          : <span className="muted">No set bonus</span>}
      </section>
      <section className="widget">
        <div className="w-head">Crit rolls<span className="w-note">of all substat rolls</span></div>
        <StatValue state={valueState({ value: stats.crit == null ? null : `${stats.crit} of ${stats.total} rolls` })} />
        {stats.crit == null && <PanelNote text="Some roll counts are missing." />}
        {stats.total != null && <div className="meter"><i style={{ width: `${stats.total ? 100 * stats.crit / stats.total : 0}%` }} /></div>}
        <div className="kv-row"><span className="label">Most rolled</span><b>{slotText(stats.most)}</b></div>
        <div className="kv-row"><span className="label">Fewest crit rolls</span><b>{slotText(stats.weakest)}</b></div>
      </section>
    </div>
  );
}

export function Rolls({ game, characters, charId, pieces, rank, canEdit, save, onPick }) {
  const [edit, setEdit] = useState(null);
  const schema = game.gear;
  const char = characters.find(c => c.id === charId);
  if (!char) return (
    <div className="empty">
      <span>No characters yet</span><span className="muted">Mark the characters you own first.</span>
      <a className="btn" href={`#/game/${game.id}/characters/roster`}>Open characters</a>
    </div>
  );
  const manual = schema.source === 'manual';
  const matrix = rollMatrix(pieces, schema);
  const sets = setCounts(pieces);
  const last = pieces.filter(p => p.at).sort((a, b) => b.at - a.at)[0];
  const noun = schema.pieces.toLowerCase();
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div><h3>Substat rolls</h3><p className="muted">How many times each substat was rolled on each piece.</p></div>
      <section className="widget">
        <div className="w-head" style={{ flexWrap: 'wrap', whiteSpace: 'normal' }}>
          <select className="btn" aria-label="Character" value={charId} onChange={e => onPick(e.target.value)}>
            {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="muted">{[char.path, char.element].filter(Boolean).join(' · ')}</span>
          {rank != null && game.ranks && <span className="chip">{game.ranks.short}{rank}</span>}
          {last && <span className="chip">{last.src === 'scan' ? 'Scanned' : 'Edited'} {uiDate(last.at, { day: 'numeric', month: 'short' })}</span>}
        </div>
      </section>
      {pieces.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'start' }}>
          <div style={{ flex: '3 1 650px', minWidth: 0 }}><Matrix schema={schema} matrix={matrix} sets={sets} /></div>
          <div style={{ flex: '1 1 260px' }}><Summary sets={sets} stats={critSummary(matrix)} /></div>
        </div>
      ) : (
        <div className="empty"><span>No {noun} for {char.name} yet</span>
          <span className="muted">{manual ? 'Press Edit on a slot to add a piece.' : `Open the character's ${noun} in the game with the scanner on.`}</span>
        </div>
      )}
      {manual && <section className="widget">
        <div className="w-head">Pieces</div>
        {schema.slots.map(slot => {
          const p = pieces.find(item => item.slot === slot.id);
          return (
            <div key={slot.id}>
              <div className="kv-row">
                <b>{slot.label}</b>
                <span>{p ? `${p.set || 'Unknown set'} · ${label(schema, p.main.prop)}` : 'Empty'}</span>
                {canEdit && <button className="btn small" onClick={() => setEdit(slot.id)}>Edit</button>}
              </div>
              {canEdit && edit === slot.id && <PieceEditor schema={schema} slot={slot} piece={p?.raw || p}
                save={value => save(slot.id, value)} cancel={() => setEdit(active => active === slot.id ? null : active)} />}
            </div>
          );
        })}
      </section>}
    </div>
  );
}

const numberOrNull = text => text === '' || text == null ? null : Number(text);
const fieldStyle = { width: '100%', minWidth: 0 };
const fields = { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) repeat(2, minmax(0, 1fr))', gap: 12 };

export function PieceEditor({ schema, slot, piece, save, cancel }) {
  const [form, setForm] = useState(() => ({
    set: piece?.set ?? '', level: piece?.level ?? '', main: piece?.main || { prop: '' },
    subs: Array.from({ length: 4 }, (_, i) => piece?.subs[i] || { prop: '', value: '', rolls: '' }),
  }));
  const [error, setError] = useState(null);
  const change = patch => { setForm({ ...form, ...patch }); setError(null); };
  const sub = (index, patch) => change({ subs: form.subs.map((s, i) => i === index ? { ...s, ...patch } : s) });
  const [pending, setPending] = useState(false);
  const persist = async value => {
    if (pending) return;
    setPending(true);
    await savePiece(() => save(value), cancel, setError);
    setPending(false);
  };
  const submit = e => {
    e.preventDefault();
    const message = pieceError(form, schema);
    if (message) { setError(message); return; }
    persist({
      set: form.set.trim() || null, level: numberOrNull(form.level), rarity: piece?.rarity ?? null,
      main: { prop: form.main.prop, value: form.main.value ?? null },
      subs: form.subs.filter(s => s.prop).map(s => ({
        prop: s.prop, value: numberOrNull(s.value), rolls: numberOrNull(s.rolls),
      })),
      at: Date.now(), src: 'manual',
    });
  };
  const setProps = { style: fieldStyle, value: form.set, onChange: e => change({ set: e.target.value }) };
  return (
    <form className="widget" noValidate onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <div className="w-head">Edit {slot.label}</div>
      <div style={fields}>
        <label>Set
          {schema.sets.length ? (
            <select className="btn" {...setProps}>
              <option value="">Unknown set</option>
              {schema.sets.map(name => <option key={name}>{name}</option>)}
            </select>
          ) : <input className="search" maxLength={60} {...setProps} />}
        </label>
        <label>Level
          <input className="search" style={fieldStyle} type="number" min="0" max={schema.maxLevel} value={form.level} onChange={e => change({ level: e.target.value })} />
        </label>
        <label>Main stat
          <select className="btn" style={fieldStyle} value={form.main.prop} onChange={e => change({ main: { prop: e.target.value, value: null } })}>
            <option value="">—</option>
            {schema.props.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
      </div>
      <div className="label" style={fields}><span>Substat</span><span>Value</span><span>Rolls</span></div>
      {form.subs.map((s, i) => (
        <div key={i} style={fields}>
          <select className="btn" style={fieldStyle} aria-label={`Substat ${i + 1}`} value={s.prop}
            onChange={e => sub(i, { prop: e.target.value, value: '', rolls: '' })}>
            <option value="">—</option>
            {schema.props.filter(p => p.sub).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <input className="search" style={fieldStyle} aria-label={`Value ${i + 1}`} type="number" min="0" step="any"
            disabled={!s.prop} value={s.value ?? ''} onChange={e => sub(i, { value: e.target.value })} />
          <input className="search" style={fieldStyle} aria-label={`Rolls ${i + 1}`} type="number" min="1" max="6"
            disabled={!s.prop} value={s.rolls ?? ''} onChange={e => sub(i, { rolls: e.target.value })} />
        </div>
      ))}
      {error && <div className="muted" role="alert">{error}</div>}
      <div className="kv-row">
        <button className="btn primary" type="submit" disabled={pending}>Save</button>
        <button className="btn" type="button" disabled={pending} onClick={cancel}>Cancel</button>
        {piece && <button className="btn ghost small" type="button" disabled={pending} onClick={() => persist(null)}>Remove piece</button>}
      </div>
    </form>
  );
}
