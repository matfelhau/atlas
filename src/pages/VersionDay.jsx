import { forYou, planChanges, doFirstFor, withDismissed } from '../versionDay.js';
import { versionOf, clockIn, FOCUS_KEY } from '../updateDay.js';

// Version-day mode (#93): "Version X is live"-blokken øverst på Overview de tre første dagene av en versjon.
export default function VersionDay({ game, mod, state, day, owned, currency }) {
  return <VersionDayView game={game} mod={mod} state={state} day={day} owned={owned} currency={currency} hasPlan={(state.plan?.[game.id] || []).length > 0} />;
}

// Presentasjon uten innlasting: testes i test/version-day-render.test.mjs. hasPlan = planen har innhold.
export function VersionDayView({ game, mod, state, day, owned, currency, hasPlan }) {
  const v = versionOf(game, day.version, currency);
  const chars = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c]));
  const names = Object.fromEntries((mod?.characters || []).map((c) => [c.id, c.name]));
  const mine = forYou(day.version, state.banners?.[game.id], state.banners?.[game.id + 'Last'], owned, state.wishlist?.[game.id], names);
  const changes = planChanges(v, game.pulls?.rate);
  const step = doFirstFor(game, day.version, state.updateDay?.[game.id], currency);
  const dismiss = () => {
    const next = withDismissed(state.settings?.dismissedVersion, game.id, day.version);
    if (next) window.atlas.setSetting('dismissedVersion', next);
  };
  const ended = day.maintenanceEnd !== null ? ` Maintenance ended ${clockIn(day.maintenanceEnd)}${day.estimated ? ' (estimated)' : ''}.` : '';

  return (
    <div className="ov-cards one">
      <section className="widget vd">
        <div className="w-head">Update day<span className="vd-side"><span className="w-note">Day {day.daysIn + 1}</span><button className="btn ghost small" onClick={dismiss}>Dismiss for this version</button></span></div>
        <div className="vd-title">Version {day.version} is live</div>
        <div className="muted small">What is new for your account.{ended}</div>
        {mine.length > 0 && (
          <div className="vd-part">
            <div className="label">What is new for you<span className="muted"> · Based on your roster, wishlist and plan</span></div>
            {mine.map((m) => {
              const c = chars[m.charId];
              return (
                <div key={m.charId} className="plan-row">
                  <span />
                  {c?.icon || c?.remote ? <img src={c.icon || c.remote} alt="" /> : <span className="ph" />}
                  <div className="plan-what"><b>{m.label}</b><span className="muted">{m.kind === 'new' ? 'New on a banner this version' : 'Back on a banner this version'}</span></div>
                  <span />
                  <span>{m.kind === 'new' && <span className="chip strong">New</span>}</span>
                  <span><span className="chip">{m.chip}</span></span>
                </div>
              );
            })}
          </div>
        )}
        {hasPlan && changes.length > 0 && (
          <div className="vd-part">
            <div className="label">Changes to your plan</div>
            {changes.map((c) => (
              <div key={c.title} className="plan-row">
                <span />
                <span className="ph" />
                <div className="plan-what"><b>{c.title}</b><span className="muted">{c.sub}</span></div>
                <span />
                <span />
                <span><span className="chip up">{c.chip}</span></span>
              </div>
            ))}
          </div>
        )}
        {step && (
          <div className="vd-part">
            <div className="label">Do first</div>
            <div className="kv-row"><span>{step.label}</span><a className="text-btn vd-link" href={`#/game/${game.id}/versions/update`} onClick={() => { try { window.sessionStorage.setItem(FOCUS_KEY, step.id); } catch { /* ingen lagring: lenka åpner bare siden */ } }}>Versions › Update day →</a></div>
          </div>
        )}
      </section>
    </div>
  );
}
