import { useState } from 'react';
import Logo from '../Logo.jsx';
import { cleanUid, scanText, SHOWCASE_HINT } from '../character.js';

const UPDATE_TEXT = {
  off: () => 'Automatic updates turn on once an update source is set up.',
  idle: () => 'Updates are checked automatically every few hours.',
  checking: () => 'Checking for updates…',
  current: () => 'You have the latest version.',
  downloading: (u) => `Downloading version ${u.version} in the background…`,
  ready: (u) => `Version ${u.version} is ready. It installs when you restart Atlas.`,
  error: () => 'Could not check for updates. Atlas will try again later.',
};

function Toggle({ on, onChange, label }) {
  return (
    <button className={on ? 'toggle on' : 'toggle'} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

function Row({ title, text, children }) {
  return (
    <div className="set-row">
      <div>
        <div className="set-title">{title}</div>
        {text && <div className="set-text">{text}</div>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

export default function Settings({ state }) {
  const s = state.settings;
  const set = (k, v) => window.atlas.setSetting(k, v);
  const disabled = new Set(s.disabledGames);

  return (
    <div className="page settings">
      <header className="page-head"><h1>Settings</h1></header>

      <section className="widget">
        <div className="w-head">Account</div>
        <div className="account">
          <div className="avatar">?</div>
          <div>
            <div className="set-title">Not signed in</div>
            <div className="set-text">Sign in to sync play time and characters between devices. Coming soon.</div>
          </div>
          <button className="btn" disabled>Sign in</button>
        </div>
      </section>

      <section className="widget">
        <div className="w-head">General</div>
        <Row title="Start with Windows" text="Atlas starts minimised in the tray, so play time is always recorded.">
          <Toggle label="Start with Windows" on={s.startWithWindows} onChange={(v) => set('startWithWindows', v)} />
        </Row>
        <Row title="Keep running in the tray" text="Closing the window keeps tracking in the background. Turn off to quit Atlas when the window closes.">
          <Toggle label="Keep running in the tray" on={s.keepRunning} onChange={(v) => set('keepRunning', v)} />
        </Row>
      </section>

      <section className="widget">
        <div className="w-head">Tracking</div>
        <Row title="Pause tracking" text="No new sessions are recorded while paused.">
          <Toggle label="Pause tracking" on={s.paused} onChange={(v) => set('paused', v)} />
        </Row>
        {state.games.map((g) => (
          <Row key={g.id} title={<span className="set-game"><img src={g.icon} alt="" />{g.name}</span>} text={g.processes.join(' · ')}>
            <Toggle label={`Track ${g.name}`} on={!disabled.has(g.id)}
              onChange={(v) => set('disabledGames', v ? s.disabledGames.filter((x) => x !== g.id) : [...s.disabledGames, g.id])} />
          </Row>
        ))}
      </section>

      <UidRow uid={s.genshinUid} builds={state.builds?.genshin} save={(v) => set('genshinUid', v)} scanner={s.scanner} setScanner={(v) => set('scanner', v)} />

      <section className="widget">
        <div className="w-head">Data</div>
        <Row title="Show demo data" text="Sample sessions so you can see the statistics before you have played. Never saved, never mixed with your own data.">
          <Toggle label="Show demo data" on={s.demo} onChange={(v) => set('demo', v)} />
        </Row>
        <Row title="Export data" text={`${state.realSessions} recorded sessions, owned characters and settings as one JSON file.`}>
          <button className="btn" onClick={() => window.atlas.exportData()}>Export</button>
        </Row>
        <Row title="Data folder" text={state.app.data}>
          <button className="btn" onClick={() => window.atlas.openDataFolder()}>Open</button>
        </Row>
        <Row title="Delete play history" text="Removes all recorded sessions. Asks before deleting.">
          <button className="btn danger" disabled={!state.realSessions} onClick={() => window.atlas.clearHistory()}>Delete</button>
        </Row>
      </section>

      <section className="widget">
        <div className="w-head">About</div>
        <Row title={<span className="set-game"><Logo size={22} />Atlas {state.app.version}</span>} text={UPDATE_TEXT[state.update.status]?.(state.update) ?? ''}>
          {state.update.status === 'ready' ? (
            <button className="btn primary" onClick={() => window.atlas.installUpdate()}>Restart to update</button>
          ) : (
            <button className="btn" disabled={state.update.status === 'off' || state.update.status === 'checking' || state.update.status === 'downloading'}
              onClick={() => window.atlas.checkUpdate()}>Check for updates</button>
          )}
        </Row>
      </section>
    </div>
  );
}

// Skjermlesing og Genshin-UID for builds fra Enka. Lagres først når den er gyldig (9–10 siffer) eller tom.
function UidRow({ uid, builds, save, scanner, setScanner }) {
  const [text, setText] = useState(uid || '');
  const value = cleanUid(text);
  const changed = value !== (uid || '');
  const status = !uid ? 'Shows level, weapon, relics and talents for the characters in your in-game showcase, from Enka.Network.'
    : builds?.busy ? 'Syncing…' : builds?.error ? `${builds.error}. ${SHOWCASE_HINT}` : `${builds?.showcase ?? 0} characters from your showcase.`;
  return (
    <section className="widget">
      <div className="w-head">Genshin builds</div>
      <Row title="Read character screens" text={scanText(scanner, builds?.scan)}>
        <Toggle label="Read character screens" on={scanner} onChange={setScanner} />
      </Row>
      <Row title="Genshin UID" text={status}>
        <form className="uid-form" onSubmit={(e) => { e.preventDefault(); if (value !== null && changed) save(value); }}>
          <input className="search uid" value={text} placeholder="UID" inputMode="numeric" maxLength={10} spellCheck={false}
            onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} aria-label="Genshin UID" />
          <button className="btn" type="submit" disabled={value === null || !changed}>Save</button>
        </form>
      </Row>
    </section>
  );
}
