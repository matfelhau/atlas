import { useEffect, useMemo, useRef, useState } from 'react';
import { Dash, StatValue } from '../Missing.jsx';
import { valueState } from '../missing.js';
import { elementIcon, loadDetails, ELEMENT_TONE, CHARACTERS } from '../games/genshin.js';
import {
  CHAR_TABS, charTab, switchList, neighbours, charHref, switchKey, artSources, enkaIcon, setBonuses,
  talentLevels, mainStats, manualValues, manualForm, MANUAL_FIELDS, consIconSources, CONS_ARC, consArcPath, firstCons, formatAttr, emptyBuild, talentCost, ascensionCost, moraFirst, farmDays, boldParts, statList, buildFor, thousands,
} from '../character.js';
import { ago } from '../time.js';
import { COMPARE_TAB, snapshotsFor, canCompare, snapDate } from '../compare.js';
import { gameModule } from '../games/index.js';
import { entriesFor, characterRecords, recordLine } from '../records.js';
import Compare from './Compare.jsx';
import PRESETS from '../data/genshin-targets.json';
import { TARGET_STATS, cleanTargets, mergeTargets, targetRows, metCount, targetText, editForm, setField, commitForm } from '../targets.js';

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

import ConflictCard, { conflictActions } from './ConflictCard.jsx';
import CharacterHistory from './CharacterHistory.jsx';
import { conflicts } from '../valueHistory.js';

// Åpne konflikter for karakteren (idé 77), som kort øverst.
function ConflictCards({ c, manual }) {
  return conflicts(manual).map((x) => <ConflictCard key={x.field} name={c.name} conflict={x} actions={conflictActions(c.id, manual?.manual)} />);
}

const KINDS = ['Normal attack', 'Elemental skill', 'Elemental burst'];
const SHORT = ['Normal', 'Skill', 'Burst'];

export default function Character(props) {
  const [d, setD] = useState(null);
  useEffect(() => { let live = true; loadDetails().then((all) => live && setD(all)); return () => { live = false; }; }, []);
  return <CharacterView {...props} data={d} />;
}

export function CharacterView({ data: d, game, c, tab, owned, setOwned, wish = [], setWish, builds, history, valuehist, manual, scannerOn, targets, setTargets, pinned = false, togglePin }) {
  const details = d?.characters?.[c.id] || null;
  const build = buildFor(builds, details);
  const current = charTab(tab);
  const levels = talentLevels(build, details);
  const tone = ELEMENT_TONE[c.element] || '#A6B0F2';
  const mine = owned.includes(c.id);
  const base = `#/game/${game.id}/characters/${c.id}`;
  const [editing, setEditing] = useState(false);
  const [tgtEdit, setTgtEdit] = useState(false);
  useEffect(() => { setEditing(false); setTgtEdit(false); }, [c.id]);
  // Compare: egne bilder (state.history) og andre karakterer med build. Fanen skjules når det ikke er noe å sammenligne med.
  const snapshots = snapshotsFor(history, details ? [details.enka, ...(details.alt || [])] : []);
  const others = d ? CHARACTERS.filter((x) => x.id !== c.id).map((x) => ({ id: x.id, name: x.name, build: buildFor(builds, d.characters?.[x.id]) })).filter((x) => x.build) : [];
  const comparable = canCompare(snapshots, others.length);
  // 58C: rekorder i rosteret (bare spill med `records` i modulen): kronen for førsteplass og avstand til rekorden.
  const recs = gameModule(game.id)?.records;
  const records = useMemo(() => {
    if (!recs || !d) return [];
    return characterRecords(entriesFor(CHARACTERS, builds, history, (x) => d.characters?.[x.id]), recs.stats, c.id);
  }, [recs, d, builds, history, c.id]);
  const recLine = recordLine(records, snapDate);

  const tabs = (
    <div className="tabs char-tabs">
      {[...CHAR_TABS, ...(comparable ? [COMPARE_TAB] : [])].map(([k, t]) => <a key={k} href={k === 'build' ? base : `${base}/${k}`} className={k === current ? 'on' : ''}>{t}</a>)}
      <Switcher game={game} c={c} tab={current} owned={owned} editing={editing} />
      <Source build={build} />
    </div>
  );
  const edit = editing && d && <Edit key={c.id} c={c} build={build} levels={levels} close={() => setEditing(false)} />;
  const editBtn = <button className="btn" aria-pressed={editing} onClick={() => setEditing(!editing)}>{build ? 'Edit' : 'Add level, cons and talents'}</button>;

  // Alle faner: figuren i bakgrunnen og karakteren nederst til venstre. Build har utstyr og stats i en smal kolonne
  // til høyre; de andre fanene (.wide) bruker et bredere innholdsfelt.
  const open = conflicts(manual);
  const cards = open.length > 0 ? open.map((x) => <ConflictCard key={x.field} name={c.name} conflict={x} actions={conflictActions(c.id, manual?.manual)} />) : null;
  const page = !d ? null : current === 'history' ? <><ConflictCards c={c} manual={manual} /><CharacterHistory c={c} hist={valuehist} rec={manual} weapons={d.weapons} /></>
    : current === 'build' ? <>{cards}<Gear c={c} build={build} scannerOn={scannerOn} sets={d.sets} weapons={d.weapons} targets={targets} setTargets={setTargets} tgtEdit={tgtEdit} /></>
    : current === 'talents' ? <Talents c={c} details={details} levels={levels} build={build} />
    : current === 'constellations' ? <Constellations c={c} details={details} build={build} />
    : current === 'compare' ? (comparable ? <Compare c={c} build={build} snapshots={snapshots} others={others} d={d} /> : <div className="widget empty muted">Nothing to compare with yet.</div>)
    : current === 'materials' ? <Materials details={details} build={build} materials={d.materials} />
    : <About details={details} build={build} mine={mine} toggle={() => setOwned(c.id, !mine)}
      wished={wish.includes(c.id)} toggleWish={setWish && (() => setWish(wish.includes(c.id) ? wish.filter((x) => x !== c.id) : [...wish, c.id]))} />;
  return (
    <div className={current === 'build' ? 'hero' : 'hero wide'} style={{ '--el': tone }}>
      <div className="hero-layer"><div className="hero-bg"><Img key={c.id} className="hero-img" srcs={artSources(c, details)} /></div></div>
      <div className="hero-top">{tabs}{edit}</div>
      <div className="hero-left">
        <div className="char-meta">
          {c.element && <img src={elementIcon(c.element)} alt={c.element} />}
          <span className="stars">{'★'.repeat(c.rarity)}</span>
          <span className="muted">{c.weapon}</span>
        </div>
        <h1 title={c.name}>{c.name}</h1>
        {details?.title && <div className="hero-title muted">{details.title}</div>}
        {recLine && <a className={recLine.first ? 'char-record first' : 'char-record'} href={`#/game/${game.id}/hall-of-fame`} title="Open Hall of fame"><span aria-hidden="true">{recLine.first ? '♛' : '↑'}</span>{recLine.text}</a>}
        {build && (
          <>
            <div className="hero-nums">
              <div><div className="big">{build.level}</div><div className="label">Level</div></div>
              <div><StatValue state={valueState({ value: build.cons })}>C{build.cons}</StatValue><div className="label">Cons.</div></div>
            </div>
            <div className="hero-tal">
              {levels.map((t, i) => (
                <div key={i}>
                  <Icon name={details?.talents?.[i]?.icon} element={c.element} />
                  <b className={t.level >= 10 ? 'gold' : ''}>{t.level || '–'}</b>
                  <span className="label">{SHORT[i]}</span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="hero-btns">
          {togglePin && <button className="btn" aria-pressed={pinned} title={pinned ? 'Unpin from Home' : 'Pin to Home'} onClick={togglePin}>{pinned ? '★ Pinned' : '☆ Pin'}</button>}
          {editBtn}
          {current === 'build' && build && setTargets && <button className="btn" aria-pressed={tgtEdit} onClick={() => setTgtEdit(!tgtEdit)}>Targets</button>}
        </div>
      </div>
      <div className="hero-right">{page}</div>
    </div>
  );
}

// Rask bytte mellom karakterer: portretter av dine karakterer, forrige/neste og piltastene. Fanen beholdes.
function Switcher({ game, c, tab, owned, editing }) {
  const list = switchList(CHARACTERS, owned, c.id);
  const { prev, next } = neighbours(list, c.id);
  const strip = useRef(null);
  useEffect(() => {
    strip.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [c.id]);
  useEffect(() => {
    const onKey = (e) => {
      const d = switchKey(e, editing);
      const to = d < 0 ? prev : d > 0 ? next : null;
      if (to) { e.preventDefault(); location.hash = charHref(game.id, to.id, tab); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, game.id, tab, editing]);
  if (!prev) return <span className="tabs-fill" />;
  return (
    <div className="switcher">
      <a className="btn" href={charHref(game.id, prev.id, tab)} title={`${prev.name} (←)`} aria-label={`Previous: ${prev.name}`}>‹</a>
      <div className="switch-strip" ref={strip}>
        {list.map((x) => (
          <a key={x.id} className={x.id === c.id ? 'on' : ''} href={charHref(game.id, x.id, tab)} title={x.name} aria-label={x.name} aria-current={x.id === c.id ? 'page' : undefined}>
            <img src={x.icon || x.remote} alt="" loading="lazy" />
          </a>
        ))}
      </div>
      <a className="btn" href={charHref(game.id, next.id, tab)} title={`${next.name} (→)`} aria-label={`Next: ${next.name}`}>›</a>
    </div>
  );
}

// Når builden ble skannet, eller at den er endret for hånd.
function Source({ build }) {
  if (!build?.scanned && !build?.manual) return null;
  return <span className="char-sync"><span className="muted small">{build.manual ? 'Edited by you' : `Scanned ${ago(build.scanned).toLowerCase()}`}</span></span>;
}

// Level, constellation og talents for hånd. Det som lagres her vinner over skanneren.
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

function Empty({ scannerOn }) {
  const [title, text] = emptyBuild(scannerOn);
  return <div className="widget empty"><b>{title}</b><span className="muted">{text}</span></div>;
}

// Våpen, artefakter (sett + hovedstats) og totale stats, som glasspaneler over figuren.
function Gear({ c, build, scannerOn, sets, weapons, targets, setTargets, tgtEdit }) {
  if (!build) return <Empty scannerOn={scannerOn} />;
  const w = build.weapon;
  const bonus = setBonuses(build.relics, sets, build.sets);
  return (
    <>
      <section className="glass">
        <div className="label">Weapon</div>
        {w ? (
          <div className="glass-line">
            <div className={`weapon-art sm r${w.rarity}`}><Img srcs={[enkaIcon(w.icon || weapons[w.id]?.icon)]} /></div>
            <span><b>{weapons[w.id]?.name || 'Weapon'}</b><span className="muted small">Lv. {w.level} · R{w.refinement}</span></span>
          </div>
        ) : <div className="muted small glass-line">No weapon.</div>}
      </section>
      <section className="glass">
        <div className="label">Artifacts</div>
        <div className="glass-sets">
          {bonus.length ? bonus.map((b) => <span key={b.id} className="setchip"><span>{b.pieces}</span>{b.name}</span>) : <span className="muted small">No set bonus</span>}
        </div>
        <div className="glass-mains">
          {mainStats(build.relics).map((m) => (
            <div key={m.slot}>
              {m.icon ? <div className="relic-img"><Img srcs={[enkaIcon(m.icon)]} /></div> : <div className="relic-img none" />}
              <b>{m.stat}</b>
              <span className="label">{m.label}</span>
            </div>
          ))}
        </div>
      </section>
      <Targets c={c} build={build} saved={targets} save={setTargets} editing={tgtEdit} />
      <section className="glass">
        <div className="label">Stats</div>
        {statList(build.stats, c.element).map(([k, v]) => <div key={k} className="glass-stat"><span>{k}</span><b>{v}</b></div>)}
      </section>
    </>
  );
}

// Mål per stat: nåverdi, fremdrift og hva som mangler. Uten egne mål brukes forslaget (src/data/genshin-targets.json).
function Targets({ c, build, saved, save, editing }) {
  const { targets, preset } = mergeTargets(PRESETS, cleanTargets(saved), c.id);
  const rows = targetRows(build.stats, targets);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (!editing) return;
    setForm(editForm(targets));
    setErrors({});
  }, [editing, c.id]);
  if (!save) return null;
  // Lagres først ved blur: et midlertidig min > max mens man skriver sletter ikke det lagrede målet.
  const commit = () => {
    const r = commitForm(form, cleanTargets(saved)[c.id]);
    setErrors(r.errors);
    save(c.id, r.targets);
  };
  const reset = () => { setForm(editForm(mergeTargets(PRESETS, {}, c.id).targets)); setErrors({}); save(c.id, {}); };
  if (editing) {
    return (
      <section className="glass targets">
        <div className="label">Targets<span className="muted small"> min and max, empty for none</span></div>
        {TARGET_STATS.map((s) => (
          <div key={s.key} className="tgt-edit">
            <span>{s.label}</span>
            <input className="search num" inputMode="decimal" placeholder="Min" aria-label={`${s.label} min`} value={form[s.key]?.min ?? ''} onChange={(e) => setForm(setField(form, s.key, 'min', e.target.value))} onBlur={commit} />
            <input className="search num" inputMode="decimal" placeholder="Max" aria-label={`${s.label} max`} value={form[s.key]?.max ?? ''} onChange={(e) => setForm(setField(form, s.key, 'max', e.target.value))} onBlur={commit} />
          </div>
        ))}
        {Object.keys(errors).length > 0 && <div className="tgt-over small" role="alert">{TARGET_STATS.filter((s) => errors[s.key]).map((s) => `${s.short}: ${errors[s.key]}`).join('. ')}. Not saved.</div>}
        {!preset && <button className="btn" onClick={reset}>Reset to suggested</button>}
      </section>
    );
  }
  if (!rows.length) return null;
  const met = metCount(rows);
  return (
    <section className="glass targets">
      <div className="label">Build targets<span className="muted small">{preset ? ' suggested' : ''}</span></div>
      <div className="tgt-sum"><b>{met} / {rows.length}</b> <span className="muted">targets met</span></div>
      {rows.map((r) => (
        <div key={r.key} className="tgt">
          <div className="tgt-top"><span>{r.label}</span><b>{r.current == null ? '–' : r.pct ? `${r.current.toFixed(1)}%` : Math.round(r.current).toLocaleString('en-US')}</b></div>
          <div className={`tgt-bar ${r.status || ''}`}><i style={{ width: `${Math.round(r.progress * 100)}%` }} /></div>
          <div className="tgt-sub small"><span className="muted">Target {targetText(r.key, r.target)}</span>
            {r.status === 'met' ? <span className="tgt-ok">Met</span> : r.current == null ? <span className="muted">Not read</span> : <span className={r.status === 'under' ? 'tgt-short' : 'tgt-over'}>{r.text}</span>}</div>
        </div>
      ))}
    </section>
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
              <div className="desc"><Rich text={(i === 0 ? t.desc.split('\n').slice(1, 2) : t.desc.split('\n').slice(0, 1)).join('')} /></div>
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
                <div><b>{p.name}</b><div className="desc"><Rich text={p.desc} /></div></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// Som Constellation-fanen i spillet, men rett over figuren uten eget panel: de seks ikonene i en bue
// (låste med hengelås), og teksten til den valgte under. Klikk et ikon for å lese det.
function Constellations({ c, details, build }) {
  const have = build?.cons;
  const [pick, setPick] = useState(() => firstCons(have));
  // Ny karakter eller builden kom etter at siden åpnet: vis den neste som mangler igjen.
  useEffect(() => { setPick(firstCons(have)); }, [c.id, have]);
  if (details?.cons?.length !== 6) return <div className="widget empty muted">No constellation data for this character yet.</div>;
  const k = details.cons[pick];
  return (
    <div>
      <div className="cons-title"><b>{details.constellation}</b><span className="muted">
        {!build ? 'Open the character in Genshin or press Add level, cons and talents to set which you have'
          : have == null ? <><Dash /> Constellation not recorded. Use Edit to add it.</> : `${have} of 6 unlocked`}
      </span></div>
      <div className="sky">
        <svg className="sky-arc" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={consArcPath()} /></svg>
        {CONS_ARC.map(([x, y], i) => (
          <button key={i} className={`sky-node${i < have ? ' on' : ''}${i === pick ? ' pick' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}
            onClick={() => setPick(i)} aria-label={`C${i + 1} ${details.cons[i].name}`} aria-pressed={i === pick}>
            <span className="sky-ico"><Img srcs={consIconSources(c, details, i)} /></span>
            {have != null && i >= have && <svg className="sky-lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2z" /></svg>}
          </button>
        ))}
      </div>
      <section className={have != null && pick >= have ? 'cons off' : 'cons'}>
        <div className="cons-n">C{pick + 1}{have != null && pick >= have ? ' · Locked' : ''}</div>
        <b>{k.name}</b>
        <div className="desc"><Rich text={k.desc} /></div>
      </section>
    </div>
  );
}

function Rich({ text }) {
  return boldParts(text).map((p, i) => (p.bold ? <b key={i}>{p.text}</b> : p.text));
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
  const missingAscension = build && build.ascension == null;
  const ascension = missingAscension ? [] : ascensionCost(details.costs.ascend, build?.ascension ?? 0);
  const days = [...new Set([...talents, ...ascension].map(([id]) => farmDays(materials[id]?.days) && id))].filter(Boolean);
  return (
    <div className="char-two">
      <section className="widget">
        <div className="w-head">Talents to 10 <span className="w-note">{build ? `From ${base.join(' / ')}` : 'From level 1'}</span></div>
        {talents.length ? <MatList list={talents} materials={materials} /> : <div className="muted small">All talents are at 10.</div>}
      </section>
      <div className="char-stack">
        <section className="widget">
          <div className="w-head">Ascension <span className="w-note">{!build ? 'From level 1' : missingAscension ? <Dash /> : `${build.ascension} / 6`}</span></div>
          {missingAscension ? <div className="muted small">Shows after ascension is recorded.</div>
            : ascension.length ? <MatList list={ascension} materials={materials} /> : <div className="muted small">Fully ascended.</div>}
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

function About({ details, build, mine, toggle, wished, toggleWish }) {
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
        {toggleWish && (
          <div className="kv2 center-v"><span>On wishlist</span>
            <button className={wished ? 'toggle on' : 'toggle'} role="switch" aria-checked={wished} aria-label="On wishlist" onClick={toggleWish}><i /></button></div>
        )}
        {build && <>
          <div className="kv2"><span>Friendship</span><span>{build.friendship}</span></div>
          <div className="kv2"><span>Ascension</span><span>{build.ascension == null ? <Dash /> : `${build.ascension} / 6`}</span></div>
          <div className="kv2"><span>Constellation</span><span>{build.cons == null ? <Dash /> : `C${build.cons}`}</span></div>
        </>}
      </section>
    </div>
  );
}

