import { useMemo } from 'react';
import { CHARACTERS, elementIcon, shortName } from '../genshin.js';
import { gameEvents, clock } from '../time.js';

const DAY = 86_400_000;
const fmt = (t, o) => new Date(t).toLocaleDateString('en-GB', o);
const date = (t) => fmt(t, { weekday: 'short', day: 'numeric', month: 'short' });
const byId = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
const REMOTE = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/static/images/characters/';

// Bannerdataene bruker "hu_tao"; figurlisten vår bruker "hu-tao". Ukjente (helt nye) figurer
// får bildet fra kilden og et navn laget av id-en.
function character(id) {
  const c = byId[id.replace(/_/g, '-')];
  if (c) return c;
  const name = id.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  return { id, name, element: null, remote: REMOTE + id + '.png' };
}

// "19 days left" / "Ends today": grovt med vilje, ingen nedtelling.
function left(end, now) {
  const d = Math.floor((end - now) / DAY);
  return d < 1 ? 'Ends today' : `${d} ${d === 1 ? 'day' : 'days'} left`;
}

// Fase 1 eller 2 innen samme versjon, ut fra rekkefølgen.
function phases(list) {
  const seen = {};
  return list.map((b) => ({ ...b, phase: b.version ? (seen[b.version] = (seen[b.version] || 0) + 1) : null }));
}

export default function Banners({ game, banners, owned }) {
  const now = Date.now();
  const have = useMemo(() => new Set(owned), [owned]);
  const list = useMemo(() => phases(banners || []), [banners]);
  const current = list.filter((b) => b.start <= now && now < b.end);
  const next = list.filter((b) => b.start > now);
  // Uten kjente neste bannere: vis når neste fase/versjon ventes fra patch-kalenderen.
  const expected = useMemo(() => {
    if (next.length) return null;
    const after = Math.max(now, ...current.map((b) => b.start));
    return gameEvents(game, now + 120 * DAY).find((e) => (e.at || e.day) > after) || null;
  }, [game, next.length, current, now]);

  return (
    <div className="banners">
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
          {b.featured.map((id) => <Portrait key={id} c={character(id)} rarity={5} owned={have.has(id.replace(/_/g, '-'))} />)}
        </div>
        <div className="banner-four">
          {b.featuredRare.map((id) => <Portrait key={id} c={character(id)} rarity={4} owned={have.has(id.replace(/_/g, '-'))} />)}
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
