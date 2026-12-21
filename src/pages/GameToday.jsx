import { coinsNow, shopRows, fmtCoins } from '../realm.js';
import { useState } from 'react';
import { dayKey, clock } from '../time.js';
import { uiDate } from '../labels.js';
import { valueState, REASON } from '../missing.js';
import { Dash, StatValue, PanelNote } from '../Missing.jsx';
import { commissionsView, passView, confLevel, CONF_LABEL, readText } from '../dailyRead.js';
import { cards, readyText, confirmedText, parseReady, LABEL_MAX, MAX_LENGTH, OWN_MAX } from '../cooldowns.js';
import { FarmToday } from './FarmDays.jsx';

// Play › Today: Cooldowns (docs/specs/126.md) over Realm currency (docs/specs/120.md). Hver del vises bare for spill som har den.
// Realm har ingen inntasting (alt kommer fra teapot-skjermene skanneren leser); Cooldowns bekreftes med ett klikk.
export default function GameToday({ game, realm, cooldowns, checks, demo, scannerOn, setCooldown, daily, resolve, mod, feats, plan }) {
  const top = feats?.includes('farm-days') ? <FarmToday game={game} mod={mod} plan={plan} /> : null;
  return <Today top={top} game={game} daily={daily} resolve={resolve} entry={demo ? null : realm?.[game.id]} cooldowns={cooldowns?.[game.id]} checks={checks} setCooldown={setCooldown} demo={!!demo} scannerOn={!!scannerOn} now={Date.now()} />;
}

// Selve siden, uten datalasting (render-test i test/realm-render.test.mjs og test/cooldowns-render.test.mjs).
export function Today({ top, game, entry, cooldowns, checks, setCooldown, demo, scannerOn, now, daily, resolve }) {
  const hasCooldowns = !!game?.cooldowns?.length;
  if (!game?.realm && !hasCooldowns && !game?.daily) {
    return <div className="empty"><span className="muted">Nothing to show for this game yet.</span></div>;
  }
  return (
    <div className="realm">
      {top}
      {hasCooldowns && <Cooldowns game={game} entries={cooldowns} checks={checks} setCooldown={setCooldown} now={now} />}
      {game.daily && <CommissionsCard game={game} entry={daily} scannerOn={scannerOn} now={now} resolve={resolve} />}
      {game.daily && <PassCard game={game} entry={daily} scannerOn={scannerOn} now={now} resolve={resolve} />}
      {game.realm && <Realm game={game} entry={entry} demo={demo} scannerOn={scannerOn} now={now} />}
    </div>
  );
}

export function OwnCard({ card, name, act, now, open = false }) {
  const [editing, setEditing] = useState(open);
  const [error, setError] = useState(false);
  const note = card.full ? OWN_MAX + ' of ' + OWN_MAX + ' timers' : confirmedText(card);
  const close = () => { setEditing(false); setError(false); };
  const save = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const readyAt = parseReady(data.get('date'), data.get('time'));
    const current = Date.now();
    if (readyAt === null || readyAt <= current || readyAt > current + MAX_LENGTH) {
      setError(true);
      return;
    }
    act(card.id, { add: { label: data.get('label'), readyAt } });
    close();
  };
  return (
    <section className="widget">
      <div className="w-head">
        {name}
        {note && <span className="w-note">{note}</span>}
        {!card.full && !editing && <button className="btn small" onClick={() => setEditing(true)}>Add timer</button>}
      </div>
      {editing && !card.full && (
        <>
          <form className="kv-row" onSubmit={save} noValidate>
            <input className="search" type="text" name="label" maxLength={LABEL_MAX} placeholder="What it is (optional)" aria-label="What it is" />
            <input className="search" type="date" name="date" defaultValue={dayKey(now)} aria-label="Ready date" />
            <input className="search" type="time" name="time" aria-label="Ready time" />
            <button className="btn small" type="submit">Save</button>
            <button className="btn ghost small" type="button" onClick={close}>Cancel</button>
          </form>
          {error && <p className="muted" role="alert">Pick a time later than now, at most 30 days ahead.</p>}
        </>
      )}
      {!card.items.length && (
        <>
          <div><Dash /></div>
          <p className="muted">Nothing entered. Add a timer when you start something in game.</p>
        </>
      )}
      {card.items.map(item => (
        <div key={item.at} className="kv-row">
          <span><b>{item.label || name}</b> {readyText({ kind: 'timer', ...item }, now)}</span>
          <span>
            {item.state === 'ready' && <span className="chip up">Ready</span>}
            {item.state === 'stale' && <span className="chip">Check in game</span>}
            <button className="btn small" onClick={() => act(card.id, { remove: item.at })}>{item.state === 'running' ? 'Remove' : 'Collected'}</button>
          </span>
        </div>
      ))}
    </section>
  );
}

// Cooldowns: ett kort per ting, faste klokkeslett og aldri nedtelling.
function Cooldowns({ game, entries, checks, setCooldown, now }) {
  const act = (id, action) => setCooldown && setCooldown(game.id, id, action);
  return (
    <>
      <h3>{game.cooldownsText?.title || 'Cooldowns'}</h3>
      <p className="muted">{game.cooldownsText?.sub || 'When things you started are ready again. Fixed times from what you last confirmed.'}</p>
      {cards(game, entries, checks, now).map((c) => c.kind === 'own' ? (
        <OwnCard key={c.id} card={c} name={c.name} act={act} now={now} />
      ) : (
        <section key={c.id} className="widget">
          <div className="w-head">{c.name}{confirmedText(c) && <span className="w-note">{confirmedText(c)}</span>}</div>
          {c.kind === 'checklist' ? (
            <div className="kv-row">
              <span className="muted">{readyText(c, now)}</span>
              {c.done ? <span className="chip up">Done this week</span> : <span>Open this week</span>}
            </div>
          ) : (
            <>
              {c.state === 'unknown' && <div><Dash /></div>}
              <div className="kv-row">
                <span className={c.state === 'unknown' ? 'muted' : undefined}>{readyText(c, now)}</span>
                {c.state === 'ready' && <span className="chip up">Ready</span>}
                {c.state === 'stale' && <span className="chip">Check in game</span>}
              </div>
              {c.hours.length > 0 && (
                <div className="kv-row">
                  {c.hours.length > 1 ? (
                    <span><span className="muted">Started now </span>{c.hours.map((h) => <button key={h} type="button" className="chip" onClick={() => act(c.id, { start: h })}>{h} h</button>)}</span>
                  ) : (
                    <button type="button" className="btn small" onClick={() => act(c.id, { start: c.hours[0] })}>Started now</button>
                  )}
                  <button type="button" className="btn small" onClick={() => act(c.id, { collected: true })}>Collected</button>
                </div>
              )}
            </>
          )}
        </section>
      ))}
    </>
  );
}

// Daily commissions and Battle Pass read from the screen (docs/specs/101.md). Data-free: entry is the stored read for this game.
function ReadNote({ conf, at, now, reset }) {
  const level = confLevel(conf);
  return <span className="w-note"><span className={level === 'high' ? 'chip up' : 'chip'}>{CONF_LABEL[level]}</span> {readText(at, now, reset)}</span>;
}

function Held({ text, kind, game, resolve }) {
  return (
    <div className="kv-row">
      <span><span className="chip down">Check</span> {text}</span>
      <span>
        <button type="button" className="btn small" onClick={() => resolve && resolve(game.id, kind, true)}>Use this read</button>
        <button type="button" className="btn ghost small" onClick={() => resolve && resolve(game.id, kind, false)}>Dismiss</button>
      </span>
    </div>
  );
}

// Why a daily read is missing: the game has no reader, the scanner is off, or nothing was read yet. One muted line, never a button.
function NoRead({ hint, scannerOn, game }) {
  const text = game?.daily?.reader === false ? REASON.reader : scannerOn ? hint : 'Turn on the scanner in Settings to read this.';
  return <PanelNote text={text} />;
}

export function CommissionsCard({ game, entry, scannerOn, now, resolve }) {
  const d = game?.daily?.commissions;
  if (!d) return null;
  const v = commissionsView(entry, game.checklist?.reset, now);
  const known = v.state !== 'none';
  return (
    <section className="widget">
      <div className="w-head">{d.name}{known && <ReadNote conf={v.conf} at={v.at} now={now} reset={game.checklist?.reset} />}</div>
      <StatValue state={valueState({ value: v.state === 'fresh' ? `${v.done}/${v.total}` : null, why: game.daily?.reader === false ? 'reader' : 'add' })} />
      <div className="label">Done today</div>
      {v.state === 'fresh' && (v.left === 0 ? <span className="chip up">All done today</span> : <div>{v.left} left today</div>)}
      {v.state === 'old' && (
        <>
          <span className="chip">Not read today</span>
          <div className="muted">Last read {uiDate(v.at, { day: 'numeric', month: 'short' })} {clock(v.at)}: {v.done}/{v.total}</div>
        </>
      )}
      {v.held && <Held kind="commissions" game={game} resolve={resolve} text={`Read as ${v.held.done}/${v.held.total}. Low confidence.`} />}
      {!known && !v.held && <NoRead game={game} scannerOn={scannerOn} hint="Open the commissions page in the game with the scanner on." />}
    </section>
  );
}

export function PassCard({ game, entry, scannerOn, now, resolve }) {
  const d = game?.daily?.pass;
  if (!d) return null;
  const v = passView(entry, game.checklist?.reset, now);
  const known = v.state === 'read';
  const xp = known && v.xp !== null && v.xpMax !== null;
  const week = known && v.weekFresh && v.week !== null && v.weekMax !== null;
  return (
    <section className="widget">
      <div className="w-head">{d.name}{known && <ReadNote conf={v.conf} at={v.at} now={now} reset={game.checklist?.reset} />}</div>
      <StatValue state={valueState({ value: known ? `Level ${v.level}` : null, why: game.daily?.reader === false ? 'reader' : 'add' })} />
      <div className="label">Level</div>
      {known && (
        <>
          <div className={xp ? undefined : 'muted'}>{xp ? `Level progress ${v.xp}/${v.xpMax}` : 'Level progress: Unknown'}</div>
          {week ? (
            <>
              <div>This week {v.week}/{v.weekMax}</div>
              <div className="meter"><i style={{ width: `${Math.min(100, Math.round((v.week / Math.max(1, v.weekMax)) * 100))}%` }} /></div>
            </>
          ) : <div className="muted">This week: Unknown</div>}
        </>
      )}
      {v.held && <Held kind="pass" game={game} resolve={resolve} text={`Read as level ${v.held.level}. Low confidence.`} />}
      {!known && !v.held && <NoRead game={game} scannerOn={scannerOn} hint="Open the Battle Pass in the game with the scanner on." />}
    </section>
  );
}

function Realm({ game, entry, demo, scannerOn, now }) {
  const head = (
    <>
      <h3>Realm currency</h3>
      <p className="muted">Serenitea Pot coins against the cap, and what you bought in the realm shop this week.</p>
    </>
  );
  if (demo) {
    return (
      <>
        {head}
        <div className="empty">
          <span>Demo data has no realm currency.</span>
          <span className="muted">Turn off demo data in Settings to see your own.</span>
        </div>
      </>
    );
  }
  const c = coinsNow(entry?.coins, now, game.realm);
  const rows = shopRows(entry?.shop, now, game.checklist?.reset);
  const old = rows.length > 0 && rows.every((r) => r.state === 'old');
  return (
    <>
      {head}
      <section className={c.state === 'stale' ? 'widget muted' : 'widget'}>
        <div className="w-head">Coins in the teapot{c.state !== 'unknown' && <span className="w-note">{c.full || (c.exact ? 'Exact' : 'Estimate')}</span>}</div>
        {c.state === 'unknown' ? (
          <>
            <div><Dash /></div>
            <div className="muted">{c.text}</div>
          </>
        ) : (
          <>
            <div className="kv-row"><b>{fmtCoins(c.value)} / {fmtCoins(c.cap)} cap</b></div>
            <div className="meter"><i style={{ width: `${Math.min(100, (c.value / c.cap) * 100)}%` }} /></div>
            <div className="muted">{c.text}</div>
          </>
        )}
        {!scannerOn && (
          <div className="kv-row">
            <span className="muted">Turn on Read character screens to keep this up to date</span>
            <a className="btn small ghost" href="#/settings">Open settings</a>
          </div>
        )}
      </section>
      <section className="widget">
        <div className="w-head">Shop this week{old && <span className="w-note">New week: not scanned yet</span>}</div>
        {rows.length === 0 ? (
          <>
            <div><Dash /></div>
            <div className="muted">Open the realm shop in game to read this week's purchases.</div>
          </>
        ) : rows.map((r) => (
          <div key={r.name} className={r.state === 'old' ? 'kv-row muted' : 'kv-row'}>
            <span>{r.qty != null ? `${r.name} × ${r.qty}` : r.name}</span>
            {r.state === 'bought' && <span className="chip up">Bought</span>}
            {r.state === 'not' && <span className="chip">Not bought</span>}
          </div>
        ))}
      </section>
    </>
  );
}
