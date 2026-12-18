import { shortGame } from '../labels.js';
import { useMemo, useState } from 'react';
import { characterGroups, gameModule } from '../games/index.js';
import { stats, hours } from '../time.js';
import { NAME_MAX, FAVOURITES_MAX, uidError, readProfile, profileView, topStats, milestones, ownedChars, toggleFavourite, isFavourite, withUid } from '../profile.js';

// Lokal profil. Navn, avatar, banner, favoritter og UID-er lagres i store-nøkkelen "profile" (electron/profile.cjs).
export default function Profile({ state, setProfile }) {
  const demo = !!state.settings.demo;
  const saved = readProfile(state.profile);
  const view = profileView(saved, state.games, gameModule);
  const groups = useMemo(() => characterGroups(state.games), [state.games]);
  const choices = useMemo(() => ownedChars(groups, state.owned), [groups, state.owned]);
  const top = useMemo(() => topStats(state.sessions, state.owned), [state.sessions, state.owned]);
  const marks = useMemo(() => milestones(state.sessions), [state.sessions]);
  const [draft, setDraft] = useState(null);
  const editing = !!draft;
  const cur = draft || saved;
  const shown = draft ? profileView(draft, state.games, gameModule) : view;
  const errors = draft ? Object.fromEntries(state.games.map((g) => [g.id, uidError(g, draft.uids?.[g.id])])) : {};
  const bad = Object.values(errors).some(Boolean);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const modName = (c) => (gameModule(c.game)?.label || ((n) => n))(c.name);

  return (
    <div className="page profile-page">
      <header className={shown.banner?.focus ? 'banner full' : 'banner'} style={shown.banner ? { '--accent': shown.banner.accent } : undefined}>
        {shown.banner && <img src={shown.banner.art} alt="" style={shown.banner.focus ? { objectPosition: shown.banner.focus } : undefined} />}
      </header>

      <div className="prof-head">
        <span className="prof-avatar">
          {shown.avatar ? <img src={shown.avatar.icon || shown.avatar.remote} alt="" /> : <span className="avatar">{shown.name[0].toUpperCase()}</span>}
        </span>
        <div className="prof-who">
          {editing
            ? <input className="search" value={cur.name} maxLength={NAME_MAX} placeholder="Display name" aria-label="Display name" onChange={(e) => set({ name: e.target.value })} />
            : <h1>{shown.name}</h1>}
          <div className="muted">{top.games ? `${top.games} ${top.games === 1 ? 'game' : 'games'} played` : 'Local profile, stored on this PC'}</div>
        </div>
        <div className="prof-actions">
          {editing ? (
            <>
              <button className="btn" onClick={() => setDraft(null)}>Cancel</button>
              <button className="btn primary" disabled={bad} onClick={() => { setProfile(draft); setDraft(null); }}>Save</button>
            </>
          ) : (
            <button className="btn" disabled={demo} title={demo ? 'Turn off demo data in Settings to edit your profile' : undefined} onClick={() => setDraft(readProfile(saved))}>Edit</button>
          )}
        </div>
      </div>

      <div className="statbar kpis">
        <Stat value={`${top.hours}h`} label="Total play time" note={top.daysPlayed ? `${top.daysPlayed} days played` : null} />
        <Stat value={top.games} label="Games" />
        <Stat value={top.characters} label="Characters owned" />
        <Stat value={top.bestStreak ? `${top.bestStreak} ${top.bestStreak === 1 ? 'day' : 'days'}` : '–'} label="Longest streak" />
      </div>

      <div className="prof-grid">
        <div className="prof-main">
          <section className="widget">
            <div className="w-head">Showcase<span className="w-note">{editing ? `${cur.favourites.length} of ${FAVOURITES_MAX} picked` : `Up to ${FAVOURITES_MAX}`}</span></div>
            {editing ? (
              <Picker choices={choices} on={(c) => isFavourite(cur.favourites, c.game, c.id)} pick={(c) => set({ favourites: toggleFavourite(cur.favourites, c.game, c.id) })} label={modName} />
            ) : shown.favourites.length ? (
              <div className="cards prof-fav">
                {shown.favourites.map((c) => (
                  <a key={`${c.game}/${c.id}`} className={`card r${c.rarity} owned`} href={`#/game/${c.game}/characters/${c.id}`} title={c.name}>
                    <div className="card-art"><img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" /></div>
                    <div className="card-name">{modName(c)}</div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="muted small">{choices.length ? 'Press Edit to pick your favourite characters.' : 'Mark characters as owned on a game page to show them here.'}</div>
            )}
          </section>

          <section className="widget">
            <div className="w-head">Games</div>
            {state.games.map((g) => {
              const uid = (editing ? cur.uids : saved.uids)?.[g.id];
              return (
                <div key={g.id} className="prof-game">
                  <span className="thumb"><img src={g.icon} alt="" /></span>
                  <div className="prof-game-name"><b>{g.name}</b></div>
                  {editing ? (
                    <div className="prof-uid">
                      <input className="search" inputMode="numeric" value={uid || ''} placeholder="UID (optional)" aria-label={`${g.name} UID`} onChange={(e) => setDraft(withUid(draft, g.id, e.target.value))} />
                      {errors[g.id] && <span className="prof-err">{errors[g.id]}</span>}
                    </div>
                  ) : uid ? <span className="chip prof-chip">UID {uid}</span> : null}
                  <b className="prof-hours">{hours(stats(state.sessions, g.id).total)}</b>
                </div>
              );
            })}
          </section>

          {editing && (
            <section className="widget">
              <div className="w-head">Avatar<span className="w-note">From characters you own</span></div>
              <Picker choices={choices} round on={(c) => cur.avatar?.game === c.game && cur.avatar?.id === c.id} pick={(c) => set({ avatar: cur.avatar?.game === c.game && cur.avatar?.id === c.id ? null : { game: c.game, id: c.id } })} label={modName} />
              <div className="w-head prof-sub">Banner</div>
              <div className="seg">
                <button className={cur.banner ? '' : 'on'} onClick={() => set({ banner: null })}>None</button>
                {state.games.map((g) => <button key={g.id} className={cur.banner === g.id ? 'on' : ''} onClick={() => set({ banner: g.id })}>{shortGame(g)}</button>)}
              </div>
            </section>
          )}
        </div>

        <aside className="prof-side">
          <section className="widget">
            <div className="w-head">Milestones</div>
            {marks.length ? (
              <div className="prof-marks">
                {marks.map((m) => (
                  <div key={m.label}>
                    <div className="stat-value">{m.value}</div>
                    <div className="label">{m.label}</div>
                    {m.note && <span className="chip">{m.note}</span>}
                  </div>
                ))}
              </div>
            ) : <div className="muted small">Play a game to start collecting milestones.</div>}
          </section>
        </aside>
      </div>
    </div>
  );
}

const Stat = ({ value, label, note }) => (
  <div className="stat">
    <div className="stat-value">{value}</div>
    <div className="label">{label}</div>
    {note && <span className="chip">{note}</span>}
  </div>
);

// Rutenett av eide figurer; "on" markerer de valgte.
function Picker({ choices, on, pick, label, round }) {
  if (!choices.length) return <div className="muted small">No owned characters yet. Mark characters as owned on a game page.</div>;
  return (
    <div className={round ? 'prof-picker round' : 'prof-picker'}>
      {choices.map((c) => (
        <button key={`${c.game}/${c.id}`} className={on(c) ? 'on' : ''} title={label(c)} aria-pressed={on(c)} onClick={() => pick(c)}>
          <img src={c.icon} alt={c.name} loading="lazy" decoding="async" />
        </button>
      ))}
    </div>
  );
}
