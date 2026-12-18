import { useState } from 'react';
import { Row } from '../settingsParts.jsx';
import { ITEMS, LEVELS, LEVEL_LABELS, ITEM_INFO, VIEWERS, VIEWER_LABELS, normalize, withLevel, localData, preview, summary } from '../privacy.js';
import settingsLib from '../../electron/settings.cjs';

// Settings > Privacy (idea 54): local choices only. Nothing is sent anywhere; sharing arrives with sign-in.
export default function PrivacySettings({ state }) {
  const [viewer, setViewer] = useState('friend');
  const p = normalize(state.settings.privacy);
  const choose = (item, level) => {
    const next = withLevel(p, item, level);
    if (next && settingsLib.valid('privacy', next)) window.atlas.setSetting('privacy', next);
  };
  // Demo data is never shown as yours: real sessions only, and no roster while demo characters may be mixed in.
  const real = state.sessions.slice(0, state.realSessions);
  const data = localData({ games: state.games, playing: state.playing, sessions: real, owned: state.settings.demo ? null : state.owned, uids: state.profile?.uids });
  const rows = preview(p, viewer, data);

  return (
    <div className="priv-grid">
      <section className="widget">
        <div className="w-head priv-head"><span>Sharing and privacy</span><span className="set-text">{summary(p)}</span></div>
        {ITEMS.map((id) => (
          <Row key={id} title={ITEM_INFO[id].label} text={ITEM_INFO[id].text}>
            <div className="seg small" role="group" aria-label={`${ITEM_INFO[id].label}: who can see`}>
              {LEVELS.map((l) => (
                <button key={l} className={p[id] === l ? 'on' : ''} aria-pressed={p[id] === l} onClick={() => choose(id, l)}>{LEVEL_LABELS[l]}</button>
              ))}
            </div>
          </Row>
        ))}
        <p className="set-text priv-note">Nothing is sent anywhere. These choices are saved on this PC and take effect when sign-in arrives.</p>
      </section>

      <div className="priv-side">
        <section className="widget">
          <div className="w-head priv-head"><span>What a friend would see</span><span className="set-text">Preview</span></div>
          <div className="seg small priv-viewers" role="group" aria-label="Preview as">
            {VIEWERS.map((v) => (
              <button key={v} className={viewer === v ? 'on' : ''} aria-pressed={viewer === v} onClick={() => setViewer(v)}>{VIEWER_LABELS[v]}</button>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.id} className="priv-line">
              <span className="muted">{r.label}</span>
              <span className={r.shown ? 'priv-val' : 'priv-val hidden'}>{r.value}</span>
            </div>
          ))}
          {state.settings.demo && <p className="set-text priv-note">Demo data is never shared. Turn it off under Data to preview your characters.</p>}
        </section>
        <section className="widget">
          <div className="w-head">Your data</div>
          <Row title="Delete shared data" text="Available when sign-in arrives. Local data stays on this PC.">
            <button className="btn danger" disabled>Delete</button>
          </Row>
        </section>
      </div>
    </div>
  );
}
