import { useEffect, useMemo, useState } from 'react';
import { buildFor, talentLevels, charHref } from '../character.js';
import { nextUpgrade, addToPlan } from '../teamUpgrade.js';
import GearCheck from '../GearCheck.jsx';
import { cleanTeams, setSlot, slotKeys, duplicates, seasonLegal, currentSeason, usage } from '../teams.js';

// Teams-fanen. Spillets lagmoduser, resonans og sesonger kommer fra spillmodulen (mod.teams), ikke herfra.
// Lagene velges fra figurene man eier.
// Next upgrade row inside the open slot (M3). Presentational: `result` comes from nextUpgrade(), `add` appends it to the plan.
export function NextUpgrade({ result, href, add }) {
  const [added, setAdded] = useState(false);
  let body;
  if (result.status === 'ready') {
    body = added ? <span className="chip up">Added to plan</span> : <button className="btn small" onClick={() => { add(result.item); setAdded(true); }}>Add to plan</button>;
  } else if (result.status === 'inPlan') {
    body = <span className="chip up">{added ? 'Added to plan' : result.text}</span>;
  } else if (result.status === 'unknown') {
    body = <><span className="muted">{result.text}</span><a className="text-btn" href={href}>Open character page</a></>;
  } else body = <span className="muted">{result.text}</span>;
  return (
    <div className="team-next">
      <span className="label">Next upgrade</span>
      {result.status === 'ready' && <span>{result.reason}</span>}
      {body}
    </div>
  );
}

export default function Teams({ mod, owned, teams, setTeams, gameId, builds, plan = [], setPlan, gear, loadouts, pieces = [], setLoadout, sample }) {
  const { characters, elementIcon = () => null, label = (n) => n } = mod;
  const cfg = mod.teams;
  const keys = useMemo(() => slotKeys(cfg), [cfg]);
  const byId = useMemo(() => Object.fromEntries(characters.map((c) => [c.id, c])), [characters]);
  const data = useMemo(() => cleanTeams(teams, keys, new Set(owned)), [teams, keys, owned]);
  const [pick, setPick] = useState(null); // { slot, index }
  const planCfg = mod.plan?.levelCaps && mod.plan?.talentGoal && setPlan ? mod.plan : null;
  const [details, setDetails] = useState(null);
  useEffect(() => {
    if (!planCfg || !mod.loadDetails) return undefined;
    let live = true;
    mod.loadDetails().then((d) => live && setDetails(d));
    return () => { live = false; };
  }, [mod, planCfg]);
  const suggestion = (id) => {
    const d = details?.characters?.[id];
    const build = buildFor(builds, d);
    return nextUpgrade(id, build, build ? talentLevels(build, d).map((t) => t.base) : null, plan, planCfg);
  };
  const [query, setQuery] = useState('');
  const groupOf = (slot) => cfg.groups.find((g) => g.slots.some((s) => s.key === slot));
  const seasonOf = (g) => (g.seasons ? currentSeason(g.seasons) : null);
  const flagged = (g, id) => !!(id && g.seasons && !seasonLegal(byId[id], seasonOf(g)));

  const choose = (id) => { setTeams(setSlot(data, keys, pick.slot, pick.index, id)); setPick(null); setQuery(''); };
  const { free, top } = usage(data, keys, owned);

  // Kalles som funksjon (ikke som komponent), så søkefeltet ikke mister fokus mens man skriver.
  const team = (g, { key: slot, title }, note) => {
    const ids = data[slot];
    const tags = cfg.tags ? cfg.tags(ids.map((id) => byId[id]?.element)) : [];
    const out = ids.filter((id) => flagged(g, id));
    const dupes = g.unique ? duplicates(...g.slots.map((x) => data[x.key])) : [];
    return (
      <div key={slot} className="team">
        <div className="team-head"><span>{title}</span>{note}</div>
        <div className="team-slots">
          {ids.map((id, i) => {
            const c = byId[id];
            const open = pick?.slot === slot && pick.index === i;
            const bad = dupes.includes(id);
            return (
              <button key={i} className={`team-slot${c ? ` r${c.rarity}` : ' empty'}${open ? ' open' : ''}${bad || flagged(g, id) ? ' warn' : ''}`}
                title={c ? c.name : 'Pick a character'} onClick={() => { setPick(open ? null : { slot, index: i }); setQuery(''); }}>
                <span className="team-art">
                  {c ? <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" /> : '+'}
                  {c?.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
                </span>
                <span className="team-name">{c ? label(c.name) : 'Empty'}</span>
              </button>
            );
          })}
        </div>
        <div className="team-tags">
          {tags.map((t) => <span key={t} className="chip">{t}</span>)}
          {out.map((id) => <span key={id} className="chip down">{label(byId[id].name)} is not allowed this season</span>)}
          {dupes.map((id) => <span key={id} className="chip down">{label(byId[id]?.name || id)} is in more than one team here</span>)}
        </div>
        {pick?.slot === slot && (
          <div className="team-pick">
            <input className="search" autoFocus placeholder="Search owned characters" aria-label="Search owned characters" value={query} onChange={(e) => setQuery(e.target.value)} />
            {ids[pick.index] && <button className="btn" onClick={() => choose(null)}>Clear slot</button>}
            {planCfg && details && ids[pick.index] && byId[ids[pick.index]] && (
              <NextUpgrade key={ids[pick.index]} result={suggestion(ids[pick.index])} href={charHref(gameId, ids[pick.index], 'build')}
                add={(item) => { const next = addToPlan(plan, item, `p${Date.now().toString(36)}`); if (next) setPlan(next); }} />
            )}
            <div className="team-pool">
              {owned.map((id) => byId[id]).filter((c) => c && c.name.toLowerCase().includes(query.trim().toLowerCase())).map((c) => (
                <button key={c.id} className={`chip${ids.includes(c.id) ? ' strong' : ''}${flagged(g, c.id) ? ' down' : ''}`} onClick={() => choose(c.id)}>
                  <img src={c.icon || c.remote} alt="" />{label(c.name)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const box = (g, inner) => {
    const season = seasonOf(g);
    const eligible = season ? owned.filter((id) => byId[id] && seasonLegal(byId[id], season)).length : owned.length;
    const note = season ? <span className={`chip ${eligible ? 'up' : 'down'}`}>{eligible} of {owned.length} owned are eligible</span> : null;
    return (
      <section key={g.title} className="team-box">
        <h3 className="team-title">{g.title}
          {season && <span className="team-els">{season.elements.map((e) => <img key={e} src={elementIcon(e)} alt={e} title={e} />)}</span>}
        </h3>
        {inner(note)}
        {g.unique && g.slots.length >= 2 && gear?.source === 'builds' && setLoadout && (
          <GearCheck mod={mod} group={g} data={data} builds={builds} words={gear} loadouts={loadouts} pieces={pieces} setLoadout={setLoadout} sample={sample}
            names={(id) => label(byId[id]?.name || id)} />
        )}
      </section>
    );
  };
  const wide = cfg.groups.filter((g) => g.slots.length > 1);
  const narrow = cfg.groups.filter((g) => g.slots.length === 1);

  if (!owned.length) return <div className="widget muted">Mark characters as owned on the Characters tab to build teams.</div>;
  return (
    <div className="teams">
      {wide.map((g) => box(g, () => <div className="team-halves">{g.slots.map((sl) => team(g, sl))}</div>))}
      <div className="team-row">
        {narrow.map((g) => box(g, (note) => team(g, g.slots[0], note)))}
        <section className="team-box">
          <h3 className="team-title">Not in a team<span className="muted">{free.length} of {owned.length}</span></h3>
          <div className="team-pool">
            {free.map((id) => byId[id]).filter(Boolean).slice(0, 12).map((c) => (
              <span key={c.id} className="chip"><img src={c.icon || c.remote} alt="" />{label(c.name)}</span>
            ))}
            {!free.length && <span className="muted">Everyone is in a team.</span>}
          </div>
          {top && <div className="team-most"><span className="muted">Most used</span><b>{label(byId[top.id]?.name || top.id)} · {top.teams} {top.teams === 1 ? 'team' : 'teams'}</b></div>}
        </section>
      </div>
    </div>
  );
}
