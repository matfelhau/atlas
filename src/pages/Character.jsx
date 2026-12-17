import { useEffect, useState } from 'react';
import { elementIcon, loadDetails, ELEMENT_TONE } from '../genshin.js';
import {
  CHAR_TABS, charTab, artSources, enkaIcon, propName, formatProp, isCrit, critValue, totalCrit, setBonuses,
  talentLevels, manualValues, manualForm, MANUAL_FIELDS, consArtSources, consIconSources, CONS_ARC, firstCons, formatAttr, emptyBuild, talentCost, ascensionCost, moraFirst, farmDays, statList, buildFor, thousands,
} from '../character.js';
import { ago } from '../time.js';

// Bilde med reservebilder: prøver neste kilde når en ikke laster (f.eks. uten nett).
function Img({ srcs, className, alt = '' }) {
  const [i, setI] = useState(0);
  const list = srcs.filter(Boolean);
  if (i >= list.length) return null;
  return <img className={className} src={list[i]} alt={alt} onError={() => setI(i + 1)} />;
}

// Rundt talent-/constellation-ikon. Uten ikon vises elementikonet.
function Icon({ name, element, off }) {
  return (
    <div className={off ? 'c-ico off' : 'c-ico'}>
      <Img key={name} srcs={[enkaIcon(name), elementIcon(element)]} />
    </div>
  );
}

const KINDS = ['Normal attack', 'Elemental skill', 'Elemental burst'];
const SHORT = ['Normal', 'Skill', 'Burst'];

export default function Character({ game, c, tab, owned, setOwned, builds, scannerOn }) {
  const [d, setD] = useState(null);
  useEffect(() => { let live = true; loadDetails().then((all) => live && setD(all)); return () => { live = false; }; }, []);
  const details = d?.characters?.[c.id] || null;
  const build = buildFor(builds, details);
  const current = charTab(tab);
  const levels = talentLevels(build, details);
  const tone = ELEMENT_TONE[c.element] || '#A6B0F2';
  const mine = owned.includes(c.id);
  const base = `#/game/${game.id}/characters/${c.id}`;
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); }, [c.id]);

  return (
    <div className="char-page" style={{ '--el': tone }}>
      <aside className="char-art">
        <Img key={c.id} className="char-img" srcs={artSources(c, details)} />
        <div className="char-id">
          <div className="char-meta">
            {c.element && <img src={elementIcon(c.element)} alt={c.element} />}
            <span className="stars">{'★'.repeat(c.rarity)}</span>
            <span className="muted">{c.weapon}</span>
          </div>
          <h1 title={c.name}>{c.name}</h1>
          {details?.title && <div className="muted">{details.title}</div>}
          {build && (
            <div className="char-nums">
              <div><div className="big">{build.level}</div><div className="label">Level</div></div>
              <div><div className="big">C{build.cons}</div><div className="label">Cons.</div></div>
              <div><div className="big">{build.relics.length ? totalCrit(build.relics).toFixed(0) : '–'}</div><div className="label">Crit value</div></div>
            </div>
          )}
          <button className="btn char-edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>{build ? 'Edit level, cons and talents' : 'Add level, cons and talents'}</button>
        </div>
      </aside>

      <div className="char-main">
        <div className="tabs char-tabs">
          {CHAR_TABS.map(([k, t]) => <a key={k} href={k === 'build' ? base : `${base}/${k}`} className={k === current ? 'on' : ''}>{t}</a>)}
          <span className="tabs-fill" />
          <Sync builds={builds} build={build} />
        </div>

        {editing && d && <Edit key={c.id} c={c} build={build} levels={levels} close={() => setEditing(false)} />}

        {!d ? null : current === 'build' ? <Build c={c} build={build} builds={builds} scannerOn={scannerOn} details={details} sets={d.sets} weapons={d.weapons} levels={levels} />
          : current === 'talents' ? <Talents c={c} details={details} levels={levels} build={build} />
          : current === 'constellations' ? <Constellations c={c} details={details} build={build} />
          : current === 'materials' ? <Materials details={details} build={build} materials={d.materials} />
          : <About details={details} build={build} mine={mine} toggle={() => setOwned(mine ? owned.filter((x) => x !== c.id) : [...owned, c.id])} />}
      </div>
    </div>
  );
}

function Sync({ builds, build }) {
  // Skannet karakter: vis når den ble skannet, men behold Refresh når en UID er satt.
  if (build?.scanned || build?.manual) {
    return (
      <span className="char-sync">
        <span className="muted small">{build.manual ? 'Edited by you' : `Scanned ${ago(build.scanned).toLowerCase()}`}</span>
        {builds?.uid && <button className="btn" disabled={builds.busy} onClick={() => window.atlas.refreshBuilds()}>Refresh</button>}
      </span>
    );
  }
  if (!builds?.uid) return <button className="btn" onClick={() => { location.hash = '#/settings'; }}>Add UID</button>;
  return (
    <span className="char-sync">
      <span className="muted small">{builds.busy ? 'Syncing…' : builds.error || (builds.updated ? `Synced ${ago(builds.updated).toLowerCase()}` : 'Not synced')}</span>
      <button className="btn" disabled={builds.busy} onClick={() => window.atlas.refreshBuilds()}>Refresh</button>
    </span>
  );
}

// Level, constellation og talents for hånd. Det som lagres her vinner over skanneren og Enka.
function Edit({ c, build, levels, close }) {
  const [form, setForm] = useState(() => manualForm(build, levels));
  const [error, setError] = useState(null);
  const save = async (values) => {
    if (await window.atlas.setManual(c.id, values)) close();
    else setError('Could not save');
  };
  const submit = (e) => {
    e.preventDefault();
    const r = manualValues(form);
    if (r.error) setError(r.error);
    else save(r.values);
  };
  return (
    <form className="widget manual" onSubmit={submit}>
      <div className="w-head">Edit {c.name}<span className="w-note">Talents as shown in the game, with +3 from constellations</span></div>
      <div className="manual-row">
        {MANUAL_FIELDS.map(([key, label, lo, hi]) => (
          <label key={key}>
            <span className="label">{label}</span>
            <input className="search num" inputMode="numeric" value={form[key]} placeholder={`${lo}–${hi}`} aria-label={label}
              onChange={(e) => { setError(null); setForm({ ...form, [key]: e.target.value.replace(/\D/g, '').slice(0, 3) }); }} />
          </label>
        ))}
        <span className="tabs-fill" />
        {build?.manual && <button type="button" className="btn" onClick={() => save(null)}>Reset</button>}
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="submit" className="btn primary">Save</button>
      </div>
      {error && <div className="small manual-error">{error}</div>}
    </form>
  );
}

function Empty({ builds, scannerOn }) {
  const [title, text] = emptyBuild(builds, scannerOn);
  return <div className="widget empty"><b>{title}</b><span className="muted">{text}</span></div>;
}

function TalentTiles({ c, levels, details }) {
  return (
    <div className="tl3">
      {levels.map((t, i) => (
        <div key={i}>
          <Icon name={details?.talents?.[i]?.icon} element={c.element} />
          <div className={t.level >= 10 ? 'lvl max' : 'lvl'}>{t.level || '–'}</div>
          <div className="label">{SHORT[i]}</div>
        </div>
      ))}
    </div>
  );
}

function Build({ c, build, builds, scannerOn, details, sets, weapons, levels }) {
  if (!build) return <Empty builds={builds} scannerOn={scannerOn} />;
  const bonus = setBonuses(build.relics, sets, build.sets);
  const w = build.weapon;
  const cvMax = 50;
  return (
    <div className="char-grid">
      <section className="widget">
        <div className="w-head">Relics {bonus.map((b) => <span key={b.id} className="setchip"><span>{b.pieces}</span>{b.name}</span>)}</div>
        {build.relics.length ? build.relics.map((r) => {
          const cv = critValue(r);
          return (
            <div key={r.slot} className="relrow">
              <div className="relic-img"><Img srcs={[enkaIcon(r.icon)]} /></div>
              <div className="rel-main">
                <div className="label" title={r.slot}>{propName(r.main.prop)}</div>
                <b>{formatProp(r.main.prop, r.main.value)}</b>
              </div>
              <div className="rel-subs">
                {[0, 1, 2, 3].map((i) => {
                  const s = r.subs[i];
                  return <div key={i} className={s && isCrit(s.prop) ? 'rel-sub crit' : 'rel-sub'}>{s ? <>{propName(s.prop)} <b>{formatProp(s.prop, s.value)}</b></> : null}</div>;
                })}
              </div>
              <div className="rel-cv"><b>{cv.toFixed(1)}</b><div className="cvbar"><i style={{ width: `${Math.min(100, (cv / cvMax) * 100)}%` }} /></div></div>
            </div>
          );
        }) : <div className="muted small">{build.scanned ? 'Relic stats are not scanned yet.' : 'No relics equipped.'}</div>}
      </section>

      <div className="char-two">
        <section className="widget">
          <div className="w-head">Weapon</div>
          {w ? (
            <div className="weapon">
              <div className={`weapon-art r${w.rarity}`}><Img srcs={[enkaIcon(w.icon)]} /></div>
              <div>
                <b>{weapons[w.id]?.name || 'Weapon'}</b>
                <div className="muted small">Lv. {w.level} · R{w.refinement}</div>
                <div className="weapon-nums">
                  <div><div className="big sm">{w.baseAtk}</div><div className="label">Base ATK</div></div>
                  {w.sub && <div><div className="big sm">{formatProp(w.sub.prop, w.sub.value)}</div><div className="label">{propName(w.sub.prop)}</div></div>}
                </div>
              </div>
            </div>
          ) : <div className="muted small">No weapon.</div>}
        </section>
        <section className="widget">
          <a className="w-head link" href={`#/game/genshin/characters/${c.id}/talents`}>Talents <span className="w-note">All ›</span></a>
          <TalentTiles c={c} levels={levels} details={details} />
        </section>
      </div>

      <section className="widget">
        <div className="w-head">Stats</div>
        <div className="statstrip">
          {statList(build.stats, c.element).map(([k, v]) => <div key={k}><div className="big sm">{v}</div><div className="label">{k}</div></div>)}
        </div>
      </section>
    </div>
  );
}

// Viktigste linjer først; resten av tabellen er for lang for en oversikt.
const ROWS = 6;

function Talents({ c, details, levels, build }) {
  if (!details?.talents?.length) return <div className="widget empty muted">No talent data for this character yet.</div>;
  return (
    <div className="char-grid">
      {details.talents.map((t, i) => {
        const lv = levels[i].level || 10;
        return (
          <section key={i} className="widget talent">
            <div>
              <div className="talent-head">
                <Icon name={t.icon} element={c.element} />
                <div className="grow"><div className="label">{KINDS[i]}</div><b className="talent-name">{t.name}</b></div>
                <div className={lv >= 10 ? 'lvl max' : 'lvl'}>{lv}{levels[i].extra ? <span className="muted small"> +{levels[i].extra}</span> : null}</div>
              </div>
              <div className="desc">{(i === 0 ? t.desc.split('\n').slice(1, 2) : t.desc.split('\n').slice(0, 1)).join('')}</div>
            </div>
            <div>
              <div className="label">{build ? `At level ${lv}` : 'At level 10'}</div>
              {t.labels.slice(0, ROWS).map((l) => {
                const [name, value] = formatAttr(l, t.params, lv);
                return <div key={l} className="kv2"><span>{name}</span><span>{value}</span></div>;
              })}
            </div>
          </section>
        );
      })}
      {details.passives.length > 0 && (
        <section className="widget">
          <div className="w-head">Passives</div>
          <div className="passives">
            {details.passives.map((p) => (
              <div key={p.name} className="passive">
                <Icon name={p.icon} element={c.element} />
                <div><b>{p.name}</b><div className="desc">{p.desc}</div></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// Som Constellation-fanen i spillet: stjernebildet til venstre, de seks ikonene i en bue til
// høyre (låste med hengelås), og teksten til den valgte under. Klikk et ikon for å lese det.
function Constellations({ c, details, build }) {
  const have = build ? build.cons : 0;
  const [pick, setPick] = useState(() => firstCons(have));
  // Ny karakter eller builden kom etter at siden åpnet: vis den neste som mangler igjen.
  useEffect(() => { setPick(firstCons(have)); }, [c.id, have]);
  if (details?.cons?.length !== 6) return <div className="widget empty muted">No constellation data for this character yet.</div>;
  const k = details.cons[pick];
  return (
    <div>
      <div className="cons-title"><b>{details.constellation}</b><span className="muted">{build ? `${have} of 6 unlocked` : 'Open the character in Genshin or add your UID to see which you have'}</span></div>
      <div className="sky">
        <Img key={c.id} className="sky-art" srcs={consArtSources(details)} />
        {CONS_ARC.map(([x, y], i) => (
          <button key={i} className={`sky-node${i < have ? ' on' : ''}${i === pick ? ' pick' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}
            onClick={() => setPick(i)} aria-label={`C${i + 1} ${details.cons[i].name}`} aria-pressed={i === pick}>
            <span className="sky-ico"><Img srcs={consIconSources(c, details, i)} /></span>
            {i >= have && <svg className="sky-lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2z" /></svg>}
            <span className="sky-name">{details.cons[i].name}</span>
          </button>
        ))}
      </div>
      <section className={pick < have ? 'cons' : 'cons off'}>
        <div className="cons-n">C{pick + 1}{pick < have ? '' : ' · Locked'}</div>
        <b>{k.name}</b>
        <div className="desc">{k.desc}</div>
      </section>
    </div>
  );
}

function MatList({ list, materials }) {
  return moraFirst(list).map(([id, n]) => (
    <div key={id} className="mat">
      <div className="mat-img"><Img srcs={[enkaIcon(materials[id]?.icon)]} /></div>
      <span>{materials[id]?.name || `Item ${id}`}</span>
      <b>{thousands(n)}</b>
    </div>
  ));
}

function Materials({ details, build, materials }) {
  if (!details) return <div className="widget empty muted">No material data for this character yet.</div>;
  const base = build ? talentLevels(build, details).map((t) => t.base) : [1, 1, 1];
  const talents = details.talents.length ? talentCost(details.costs.talent, base) : [];
  const ascension = ascensionCost(details.costs.ascend, build ? build.ascension : 0);
  const days = [...new Set([...talents, ...ascension].map(([id]) => farmDays(materials[id]?.days) && id))].filter(Boolean);
  return (
    <div className="char-two">
      <section className="widget">
        <div className="w-head">Talents to 10 <span className="w-note">{build ? `From ${base.join(' / ')}` : 'From level 1'}</span></div>
        {talents.length ? <MatList list={talents} materials={materials} /> : <div className="muted small">All talents are at 10.</div>}
      </section>
      <div className="char-stack">
        <section className="widget">
          <div className="w-head">Ascension <span className="w-note">{build ? `${build.ascension} / 6` : 'From level 1'}</span></div>
          {ascension.length ? <MatList list={ascension} materials={materials} /> : <div className="muted small">Fully ascended.</div>}
        </section>
        {days.length > 0 && (
          <section className="widget">
            <div className="w-head">Farming days</div>
            {days.map((id) => <div key={id} className="kv2"><span>{materials[id].name}</span><span>{farmDays(materials[id].days)}</span></div>)}
          </section>
        )}
      </div>
    </div>
  );
}

function About({ details, build, mine, toggle }) {
  const rows = details ? [['Title', details.title], ['Birthday', details.birthday], ['Region', details.region], ['Affiliation', details.affiliation],
    ['Constellation', details.constellation], ['Released', details.version && `Version ${details.version}`],
    ['English voice', details.cv.english], ['Japanese voice', details.cv.japanese]].filter(([, v]) => v) : [];
  return (
    <div className="char-two wide-left">
      <section className="widget">
        <div className="w-head">Profile</div>
        {details?.description && <p className="char-quote">{details.description}</p>}
        <div className="kv-grid">{rows.map(([k, v]) => <div key={k} className="kv2"><span>{k}</span><span>{v}</span></div>)}</div>
      </section>
      <section className="widget">
        <div className="w-head">Your account</div>
        <div className="kv2 center-v"><span>Owned</span>
          <button className={mine ? 'toggle on' : 'toggle'} role="switch" aria-checked={mine} aria-label="Owned" onClick={toggle}><i /></button></div>
        {build && <>
          <div className="kv2"><span>Friendship</span><span>{build.friendship}</span></div>
          <div className="kv2"><span>Ascension</span><span>{build.ascension} / 6</span></div>
          <div className="kv2"><span>Constellation</span><span>C{build.cons}</span></div>
        </>}
      </section>
    </div>
  );
}

