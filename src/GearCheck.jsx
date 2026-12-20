import { useEffect, useMemo, useState } from 'react';
import { buildsByChar } from './roster.js';
import { setupCheck, gearSources, headNote, rowTitle, snapshot, savedText } from './gearConflicts.js';

// Gear check under a team group with unique slots (Genshin: Spiral Abyss). docs/specs/134.md.
// Presentational. check comes from setupCheck(); slots are [{ key, title }]; names is a function (id) => name;
// words is game.gear ({ piece, pieces }); saved is { [slotKey]: loadout | undefined }; on is { save(key), clear(key) }.
export function GearCheckView({ check, slots, names, words, saved = {}, sample = false, on }) {
  const nm = (id) => (typeof names === 'function' ? names(id) : names?.[id] ?? id);
  const half = (key) => slots.find((s) => s.key === key)?.title.toLowerCase() || '';
  const body = !check.ready ? (
    <div className="empty"><span>Pick both teams to check their gear.</span></div>
  ) : check.noGear ? (
    <div className="empty"><span>No gear read yet.</span><span className="muted">Open a character screen in the game while the scanner is on.</span></div>
  ) : (
    <>
      {check.rows.map((r) => (
        <div key={r.id} className="kv-row">
          <div>
            <b>{rowTitle(r.relic)}</b>
            <div><span className="muted">{nm(r.a.char)}, {half(r.a.slot)}. {nm(r.b.char)}, {half(r.b.slot)}.</span></div>
            <div><span className="muted">{r.seenOn ? `Last seen on ${nm(r.seenOn)}.` : 'Last seen on: Unknown.'}</span></div>
            {r.status === 'check' && <div><span className="muted">Atlas cannot tell if this is one {words.piece.toLowerCase()} or two.</span></div>}
          </div>
          <span className={r.status === 'shared' ? 'chip down' : 'chip'}>{r.status === 'shared' ? 'Shared' : 'Check gear'}</span>
        </div>
      ))}
      {check.unknown.length > 0 && <p className="muted">Gear unknown: {check.unknown.map(nm).join(', ')}. They are not checked.</p>}
      {slots.map((s) => (
        <div key={s.key} className="kv-row">
          <div><b>{s.title}</b><div><span className="muted">{savedText(saved[s.key])}</span></div></div>
          <span>
            <button className="btn small" disabled={sample} onClick={() => on.save(s.key)}>Save current gear</button>
            {saved[s.key] && <button className="text-btn" disabled={sample} onClick={() => on.clear(s.key)}>Clear saved gear</button>}
          </span>
        </div>
      ))}
      {sample && <p className="muted">Sample teams. Pick your own teams to save gear.</p>}
    </>
  );
  return (
    <div className="widget">
      <div className="w-head">Gear check{check.ready && !check.noGear && <span className="w-note">{headNote(check, words)}</span>}</div>
      <p className="muted">{words.pieces} that both teams use. Atlas shows it and moves nothing in the game.</p>
      {body}
    </div>
  );
}

// group: the team group ({ slots: [{ key, title }] }), data: cleaned teams of the game, builds: raw builds of the game.
export default function GearCheck({ mod, group, data, builds, words, loadouts, pieces, setLoadout, sample, names }) {
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!mod.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mod]);
  const byChar = useMemo(() => buildsByChar(mod.characters, builds, (c) => details?.characters?.[c.id]), [mod, builds, details]);
  const slots = group.slots.map((s) => ({ ...s, ids: (data[s.key] || []).filter(Boolean) }));
  const mine = loadouts || {};
  const src = gearSources(!!sample, byChar, mine);
  const check = setupCheck({ slots, builds: src.builds, loadouts: src.loadouts, pieces });
  const on = {
    save: (key) => {
      const value = snapshot(slots.find((s) => s.key === key)?.ids, src.builds, Date.now());
      if (value) setLoadout(key, value);
    },
    clear: (key) => setLoadout(key, null),
  };
  return <GearCheckView check={check} slots={group.slots} names={names} words={words} saved={src.loadouts} sample={!!sample} on={on} />;
}
