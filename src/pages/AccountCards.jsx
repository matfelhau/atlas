import { useEffect, useState } from 'react';
import { resources, pullsCard, showcase, fromPlan, targetChip } from '../account.js';
import { charHref } from '../character.js';
import { reserveValue, num } from '../stamina.js';
import { valueState } from '../missing.js';
import { StatValue, MissingRow } from '../Missing.jsx';
import { StaminaForm, useStaminaEdit } from '../StaminaStrip.jsx';


// Kontokortene på Overview (#91): Resources, Pulls, Showcase og From your plan. Detaljene (build-id-er og plankostnad)
// lastes her, på samme måte som Plan og Characters gjør det; selve tegningen ligger i AccountView.
export default function AccountCards({ game, mod, feats, state, owned, setStamina }) {
  const stamina = useStaminaEdit(state, setStamina);
  const [details, setDetails] = useState(null);
  useEffect(() => {
    let live = true;
    if (mod?.loadDetails) mod.loadDetails().then((d) => live && setDetails(d)).catch(() => {});
    return () => { live = false; };
  }, [mod]);
  return <AccountView game={game} mod={mod} feats={feats} state={state} owned={owned} details={details} stamina={setStamina ? stamina : null} />;
}

export function AccountView({ game, mod, feats, state, owned, details = null, now = Date.now(), stamina = null }) {
  const res = resources(game, state, now);
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const pulls = pullsCard(game, feats, state, state.wishlist?.[game.id] || [], names, now);
  const hasChars = feats.includes('characters') && !!mod?.characters;
  const hasPlan = feats.includes('plan') && !!mod?.plan;
  const loaded = !mod?.loadDetails || !!details;
  const enkaOf = (c) => details?.characters?.[c.id]?.enka;
  const show = hasChars ? showcase(mod.characters, state.builds?.[game.id], owned, 5, enkaOf) : [];
  const steps = hasPlan ? fromPlan(mod, state.plan?.[game.id], details, now) : [];
  const first = [res && <Resources key="r" game={game} res={res} edit={stamina} />, pulls && <Pulls key="p" game={game} pulls={pulls} rank={game.pulls.ranks?.[5]} />].filter(Boolean);
  const second = [
    hasChars && <Showcase key="s" game={game} mod={mod} rows={show} loaded={loaded} />,
    hasPlan && <Plan key="f" game={game} steps={steps} />,
  ].filter(Boolean);
  return (
    <>
      {first.length > 0 && <div className={`ov-cards${first.length === 1 ? ' one' : ''}`}>{first}</div>}
      {second.length > 0 && <div className={`ov-cards${second.length === 1 ? ' one' : ''}`}>{second}</div>}
    </>
  );
}

// `edit` comes from useStaminaEdit: the values are typed here (spec 241).
function Resources({ game, res, edit }) {
  const s = res.stamina;
  const open = !!s && edit?.edit === game.id;
  const set = s?.current !== null;
  return (
    <section className="widget">
      <div className="w-head">Resources
        <span className="set-buttons">
          {s?.seen && <span className="w-note">{s.seen}</span>}
          {s && set && edit && !open && <button className="btn small" aria-label={`Edit ${s.label}`} onClick={() => edit.on.open(game)}>Edit</button>}
        </span>
      </div>
      {open && <StaminaForm g={game} form={edit.form} ok={edit.ok} hasEntry={edit.hasEntry} on={edit.on} />}
      {s && !open && (
        <div className="acct-stamina">
          <MissingRow label={s.label} state={valueState({ value: s.current === null ? null : `${num(s.current)} / ${num(s.max)}` })} action="Set" onAdd={edit ? () => edit.on.open(game) : undefined} />
          <div className={`meter${s.lost ? ' over' : ''}`}><i style={{ width: `${s.pct}%` }} /></div>
          {s.text && <div className="muted small">{s.text}</div>}
          {s.reserve && (
            <>
              <MissingRow label={s.reserve.name} state={valueState({ value: s.reserve.set ? reserveValue(s.reserve, '') : null })} />
              {s.reserve.text && <div className="muted small">{s.reserve.text}</div>}
            </>
          )}
        </div>
      )}
      {res.chips.map((c) => (
        <div key={c.key} className="kv-row"><span>{c.key === 'daily' ? 'Daily tasks' : 'Weekly tasks'}</span><span className={`chip${c.tone ? ` ${c.tone}` : ''}`}>{c.label}</span></div>
      ))}
    </section>
  );
}

function Pulls({ game, pulls, rank = 'top-rank' }) {
  const t = pulls.target;
  const [tone, label] = targetChip(t);
  return (
    <section className="widget">
      <div className="w-head">Pulls</div>
      <div className="acct-pulls">
        <div className="acct-pity">
          <StatValue state={valueState({ value: pulls.pity === null ? null : String(pulls.pity) })} />
          <div className="label">of {pulls.hard} pity</div>
          <div className="meter"><i style={{ width: `${pulls.pct}%` }} /></div>
        </div>
        <div>
          {pulls.guaranteed !== null && (
            <div className="kv-row"><span>Next {rank}</span><span className={`chip${pulls.guaranteed ? ' up' : ''}`}>{pulls.guaranteed ? 'Guaranteed' : '50/50'}</span></div>
          )}
          <MissingRow label="Saved" state={valueState({ value: pulls.have === null ? null : `${pulls.have} pulls` })} action="Add pulls" href={`#/game/${game.id}/pulls/pity`} />
          {t && <div className="kv-row"><span>First wishlist target</span><span>{t.name} <span className={`chip${tone ? ` ${tone}` : ''}`}>{label}</span></span></div>}
        </div>
      </div>
    </section>
  );
}

function Showcase({ game, mod, rows, loaded }) {
  return (
    <section className="widget">
      <div className="w-head">Showcase<span className="w-note">Your highest builds</span></div>
      {!loaded ? null : rows.length ? (
        <div className="acct-show">
          {rows.map((r) => {
            const c = mod.find?.(r.id);
            const icon = mod.elementIcon?.(r.element);
            return (
              <a key={r.id} className={`card r${r.rarity} owned`} href={charHref(game.id, r.id)} title={r.name}>
                <div className="card-art">
                  {(c?.icon || c?.remote) && <img src={c.icon || c.remote} alt="" loading="lazy" decoding="async" />}
                  {icon && <img className="card-el" src={icon} alt={r.element} />}
                </div>
                <div className="card-name">{mod.label ? mod.label(r.name) : r.name}</div>
                <div className="card-name muted small">{r.level === null ? 'Lv. Unknown' : `Lv. ${r.level}`} · {r.cons == null ? '—' : `C${r.cons}`}</div>
              </a>
            );
          })}
        </div>
      ) : (
        <div className="empty">
          <span>No builds yet</span>
          <span className="muted">Scan a character or add its levels by hand.</span>
          <span><a className="btn" href={`#/game/${game.id}/characters`}>Open characters</a></span>
        </div>
      )}
    </section>
  );
}

function Plan({ game, steps }) {
  const href = `#/game/${game.id}/plan/upgrades`;
  return (
    <section className="widget">
      <div className="w-head">From your plan</div>
      {steps.length ? steps.map((s) => (
        <a key={s.key} className="kv-row" href={href}><span>{s.title}</span><span className="muted">{s.sub}</span></a>
      )) : (
        <div className="empty">
          <span>Nothing planned</span>
          <span className="muted">Add an upgrade to see the next step here.</span>
          <span><a className="btn" href={href}>Open plan</a></span>
        </div>
      )}
    </section>
  );
}
