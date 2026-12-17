import { useMemo, useState } from 'react';
import { cleanTeams, setSlot, resonance, duplicates, theaterLegal, currentSeason, usage, CANOPY, SIZE } from '../teams.js';

// Teams-fanen: Spiral Abyss (to halvdeler), Imaginarium Theater og Overworld. Lagene velges fra figurene man eier.
export default function Teams({ game, mod, owned, teams, setTeams }) {
  const { characters, elementIcon = () => null, label = (n) => n } = mod;
  const byId = useMemo(() => Object.fromEntries(characters.map((c) => [c.id, c])), [characters]);
  const data = useMemo(() => cleanTeams(teams, new Set(owned)), [teams, owned]);
  const [pick, setPick] = useState(null); // { slot, index }
  const [query, setQuery] = useState('');
  const season = currentSeason(game.theater);
  const flagged = (slot, id) => slot === 'theater' && id && !theaterLegal(byId[id], season);

  const choose = (id) => { setTeams(setSlot(data, pick.slot, pick.index, id)); setPick(null); setQuery(''); };
  const dupes = duplicates(data.abyssA, data.abyssB);
  const { free, top } = usage(data, owned);
  const eligible = season ? owned.filter((id) => byId[id] && theaterLegal(byId[id], season)).length : owned.length;

  // Kalles som funksjon (ikke som komponent), så søkefeltet ikke mister fokus mens man skriver.
  const team = (slot, title, note) => {
    const ids = data[slot];
    const res = resonance(ids.map((id) => byId[id]?.element));
    const out = ids.filter((id) => flagged(slot, id));
    return (
      <div key={slot} className="team">
        <div className="team-head"><span>{title}</span>{note}</div>
        <div className="team-slots">
          {ids.map((id, i) => {
            const c = byId[id];
            const open = pick?.slot === slot && pick.index === i;
            const bad = (slot === 'abyssA' || slot === 'abyssB') && dupes.includes(id);
            return (
              <button key={i} className={`team-slot${c ? ` r${c.rarity}` : ' empty'}${open ? ' open' : ''}${bad || flagged(slot, id) ? ' warn' : ''}`}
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
          {res.map((r) => <span key={r} className="chip">{r === CANOPY ? r : `${r} resonance`}</span>)}
          {out.map((id) => <span key={id} className="chip down">{label(byId[id].name)} is not allowed this season</span>)}
          {slot === 'abyssA' && dupes.map((id) => <span key={id} className="chip down">{label(byId[id]?.name || id)} is in both halves</span>)}
        </div>
        {pick?.slot === slot && (
          <div className="team-pick">
            <input className="search" autoFocus placeholder="Search owned characters" value={query} onChange={(e) => setQuery(e.target.value)} />
            {ids[pick.index] && <button className="btn" onClick={() => choose(null)}>Clear slot</button>}
            <div className="team-pool">
              {owned.map((id) => byId[id]).filter((c) => c && c.name.toLowerCase().includes(query.trim().toLowerCase())).map((c) => (
                <button key={c.id} className={`chip${ids.includes(c.id) ? ' strong' : ''}${slot === 'theater' && !theaterLegal(c, season) ? ' down' : ''}`} onClick={() => choose(c.id)}>
                  <img src={c.icon || c.remote} alt="" />{label(c.name)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!owned.length) return <div className="widget muted">Mark characters as owned on the Characters tab to build teams.</div>;
  return (
    <div className="teams">
      <section className="team-box">
        <h3 className="team-title">Spiral Abyss</h3>
        <div className="team-halves">{team('abyssA', 'First half')}{team('abyssB', 'Second half')}</div>
      </section>
      <div className="team-row">
        <section className="team-box">
          <h3 className="team-title">Imaginarium Theater
            {season && <span className="team-els">{season.elements.map((e) => <img key={e} src={elementIcon(e)} alt={e} title={e} />)}</span>}
          </h3>
          {team('theater', 'Team', season ? <span className={`chip ${eligible ? 'up' : 'down'}`}>{eligible} of {owned.length} owned are eligible</span> : null)}
        </section>
        <section className="team-box">
          <h3 className="team-title">Overworld</h3>
          {team('overworld', 'Team')}
        </section>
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
