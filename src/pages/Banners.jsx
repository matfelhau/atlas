import { useMemo, useState } from 'react';
import { CHARACTERS, elementIcon, shortName } from '../games/genshin.js';
import { gameEvents, clock } from '../time.js';
import { DAY, localId, nameFromId, left, withPhases, split, expectedNext, wishStatus, bannerId, wishMatches } from '../banners.js';

const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const date = (t) => fmt(t, { weekday: 'short', day: 'numeric', month: 'short' });
const byId = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
const REMOTE = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/static/images/characters/';

// Ukjente (helt nye) figurer får bildet fra kilden og et navn laget av id-en.
function character(id) {
  return byId[localId(id)] || { id, name: nameFromId(id), element: null, remote: REMOTE + id + '.png' };
}

export default function Banners({ game, banners, last, owned, wish = [], setWish }) {
  const now = Date.now();
  const have = useMemo(() => new Set(owned), [owned]);
  const list = useMemo(() => withPhases(banners || []), [banners]);
  const { current, next } = split(list, now);
  // Uten kjente neste bannere: vis når neste fase/versjon ventes fra patch-kalenderen.
  const expected = expectedNext(gameEvents(game, now + 120 * DAY), current, next, now);

  return (
    <div className="banners">
      {setWish && <Wishlist list={list} last={last} wish={wish} setWish={setWish} now={now} game={game} />}
      {current.map((b) => (
        <Banner key={b.start} b={b} have={have}
          note={<>{left(b.end, now)}<i>·</i>Ends {date(b.end)}, {clock(b.end)}</>} />
      ))}
      {!current.length && <div className="widget muted">No banners are up right now.</div>}

      {next.map((b) => (
        <Banner key={b.start} b={b} have={have} soon note={<>Starts {date(b.start)}, {clock(b.start)}</>} />
      ))}
      {expected && (
        <div className="banner-next muted">
          Next: {expected.kind === 'phase2' ? `${expected.version} phase 2` : `Version ${expected.version || 'update'}`}
          {', '}{expected.expected ? 'expected ' : ''}{date(expected.at || expected.day)}
          {expected.at ? `, ${clock(expected.at)}` : ''}
        </div>
      )}
      <div className="banner-src">Banner data: <a href="https://paimon.moe/timeline" target="_blank" rel="noreferrer">paimon.moe</a></div>
    </div>
  );
}

function Banner({ b, have, note, soon }) {
  const title = b.version ? `Version ${b.version}${b.phase ? ` · Phase ${b.phase}` : ''}` : 'Banner';
  return (
    <section className={`widget banner-box${soon ? ' soon' : ''}`}>
      <div className="w-head">{soon ? `Up next · ${title}` : title}<span className="w-note">{note}</span></div>
      <div className="banner-row">
        <div className="banner-five">
          {b.featured.map((id) => <Portrait key={id} c={character(id)} rarity={5} owned={have.has(localId(id))} />)}
        </div>
        <div className="banner-four">
          {b.featuredRare.map((id) => <Portrait key={id} c={character(id)} rarity={4} owned={have.has(localId(id))} />)}
        </div>
      </div>
    </section>
  );
}

function Portrait({ c, rarity, owned }) {
  return (
    <div className={`card owned r${rarity} banner-char`} title={`${c.name}${owned ? ' · owned' : ''}`}>
      <div className="card-art">
        <img src={c.icon || c.remote} alt="" decoding="async" />
        {c.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
        {owned && <span className="banner-owned">Owned</span>}
      </div>
      <div className="card-name">{shortName(c.name)}</div>
    </div>
  );
}

// Ønskelisten: figurer man vil ha, med hvor de står (på banner nå, neste banner, sist på banner).
function Wishlist({ list, last, wish, setWish, now, game }) {
  const [edit, setEdit] = useState(false);
  const [q, setQ] = useState('');
  const hits = wishMatches(q, CHARACTERS, wish);
  const add = (id) => { setWish([...wish, id]); setQ(''); };
  return (
    <section className="widget wishlist">
      <div className="w-head">
        Wishlist
        <span className="wish-tools">
          {wish.length > 0 && <span className="w-note">Shown in Coming up when they are on a banner</span>}
          <button className="btn" onClick={() => { setEdit(!edit); setQ(''); }}>{edit ? 'Done' : wish.length ? 'Edit' : 'Add'}</button>
        </span>
      </div>
      {!wish.length && !edit && <div className="muted small">Add the characters you want, and Atlas shows when they are on a banner.</div>}
      {wish.length > 0 && (
        <div className="wish-row">
          {wish.map((id) => {
            const c = byId[id];
            if (!c) return null;
            const s = wishStatus(bannerId(id), list, last, now);
            return (
              <div key={id} className="wish">
                <a className={`card owned r${c.rarity || 5}`} href={`#/game/${game.id}/characters/${id}`} title={c.name}>
                  <div className="card-art">
                    <img src={c.icon} alt="" decoding="async" />
                    {c.element && <img className="card-el" src={elementIcon(c.element)} alt={c.element} />}
                  </div>
                  <div className="card-name">{shortName(c.name)}</div>
                </a>
                <div className={`wish-status ${s.kind}`}>{statusText(s, now).map((t, i) => <div key={i}>{t}</div>)}</div>
                {edit && <button className="icon-btn badge" onClick={() => setWish(wish.filter((x) => x !== id))} aria-label={`Remove ${c.name}`}>×</button>}
              </div>
            );
          })}
        </div>
      )}
      {edit && (
        <div className="wish-add">
          <input className="search" autoFocus placeholder="Add a character" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) add(hits[0].id); if (e.key === 'Escape') setEdit(false); }} />
          {hits.map((c) => (
            <button key={c.id} className="chip" onClick={() => add(c.id)}><img src={c.icon} alt="" />{shortName(c.name)}</button>
          ))}
        </div>
      )}
    </section>
  );
}

// To linjer: hva (på banner nå, neste banner, sist på banner) og når.
function statusText(s, now) {
  if (s.kind === 'now') return ['On banner now', left(s.end, now)];
  if (s.kind === 'next') return ['Next banner', fmt(s.start, { day: 'numeric', month: 'short' })];
  if (s.kind === 'past') return ['Last banner', s.version ? `Version ${s.version}` : fmt(s.end, { month: 'short', year: 'numeric' })];
  return ['No banner yet', '\u00a0'];
}
