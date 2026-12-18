import { useMemo } from 'react';
import { regionTotals, regionView } from '../codex.js';

// Codex-siden: regioner med eide karakterer, fraksjoner, ordliste og OST-lenker. Data fra <id>-codex.json.
export default function Codex({ gameId, mod, owned, region }) {
  const codex = mod?.codex;
  const totals = useMemo(() => regionTotals(codex, owned), [codex, owned]);
  const view = useMemo(() => regionView(codex, region, owned, mod?.find), [codex, region, owned, mod]);
  if (!view) return <div className="empty"><div>No codex for this game</div></div>;
  const icon = view.element && mod.elementIcon?.(view.element);
  const people = (list) => (
    <div className="codex-chars">
      {list.map(({ id, c, owned: own }) => (
        <a key={id} href={`#/game/${gameId}/characters/${id}`} className={own ? 'codex-char on' : 'codex-char'} title={`${c.name}${own ? '' : ' (not owned)'}`}>
          <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />
          <span>{mod.label ? mod.label(c.name) : c.name}</span>
        </a>
      ))}
    </div>
  );
  return (
    <div className="codex">
      <nav className="widget codex-regions" aria-label="Regions">
        <div className="label">Regions</div>
        {totals.regions.map((r) => (
          <a key={r.id} href={`#/game/${gameId}/codex/${r.id}`} className={r.id === view.id ? 'on' : ''}>
            <span>{r.name}</span><span className="muted">{r.owned} / {r.total}</span>
          </a>
        ))}
        {totals.other > 0 && <><div className="label">Other</div><div className="codex-other"><span>Not in a region</span><span className="muted">{totals.other}</span></div></>}
      </nav>
      <section className="widget codex-main">
        <h3>{view.name}</h3>
        {view.blurb && <p className="muted">{view.blurb}</p>}
        <div className="codex-chips">
          {view.element && <span className="chip">{icon && <img src={icon} alt="" />}{view.element}</span>}
          {view.version && <span className="chip">Version {view.version}</span>}
          <span className="chip">{view.owned} of {view.characters.length} owned</span>
        </div>
        {view.factions.filter((f) => f.characters.length).map((f) => (
          <div key={f.name} className="codex-group"><div className="label">{f.name}</div>{f.blurb && <div className="muted">{f.blurb}</div>}{people(f.characters)}</div>
        ))}
        <div className="codex-group"><div className="label">{view.factions.length ? 'All characters' : 'Characters'}</div>{people(view.characters)}</div>
      </section>
      <aside className="codex-side">
        {codex.glossary?.length > 0 && (
          <section className="widget"><div className="label">Terms</div>
            {codex.glossary.map((g) => <div key={g.term} className="codex-term"><b>{g.term}</b><div className="muted">{g.text}</div></div>)}
          </section>
        )}
        {codex.ost?.links?.length > 0 && (
          <section className="widget"><div className="label">Soundtrack</div>
            <div className="codex-term"><b>{codex.ost.title}</b>{codex.ost.note && <div className="muted">{codex.ost.note}</div>}</div>
            <div className="codex-links">
              {codex.ost.links.map((l) => <a key={l.url} className="btn" href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
