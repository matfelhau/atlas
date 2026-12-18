import notify from '../../electron/notify.cjs';
import { HourSelect, Toggle, Row } from '../settingsParts.jsx';

const { TYPE_INFO, SETTINGS, pref, withType, withMute } = notify;

// Settings › Notifications (#/settings/notifications): all notification settings live here.
// Bell = the list inside Atlas, Windows = a popup outside it. Rows without a data source yet stay off and say so.
export default function NotificationSettings({ state, embedded = false }) {
  const s = { ...SETTINGS.defaults, ...state.settings };
  const set = (k, v) => window.atlas.setSetting(k, v);
  const setType = (type, channel, v) => { const next = withType(s.notifyTypes, type, channel, v); if (next) set('notifyTypes', next); };
  const setMuted = (game, muted) => { const next = withMute(s.notifyMute, game, muted); if (next) set('notifyMute', next); };

  return (
    <div className="page settings notif-settings">
      {!embedded && <header className="page-head"><a className="muted" href="#/settings">Settings</a><h1>Notifications</h1></header>}
      <p className="set-text notif-intro">Choose what Atlas tells you about. The bell keeps a list inside Atlas, Windows shows a popup outside it.</p>

      <div className="notif-grid">
        <section className="widget">
          <div className="notif-row notif-head">
            <span className="w-head">Notify me about</span><span className="w-head">Bell</span><span className="w-head">Windows</span>
          </div>
          {TYPE_INFO.map((t) => {
            const p = pref(s, t.id);
            return (
              <div key={t.id} className={t.available ? 'notif-row' : 'notif-row off'}>
                <div>
                  <div className="set-title">{t.label}</div>
                  <div className="set-text">{t.available ? t.text : 'Not available yet'}</div>
                </div>
                <Toggle label={`${t.label}: Bell`} on={t.available && p.bell} disabled={!t.available} onChange={(v) => setType(t.id, 'bell', v)} />
                <Toggle label={`${t.label}: Windows`} on={t.available && p.windows} disabled={!t.available} onChange={(v) => setType(t.id, 'windows', v)} />
              </div>
            );
          })}
          {!s.notify && <div className="set-text notif-note">Windows popups are off. Turn them on under When to send.</div>}
        </section>

        <div className="notif-side">
          <section className="widget">
            <div className="w-head">When to send</div>
            <Row title="Windows popups" text="Master switch. Off until you turn it on.">
              <Toggle label="Windows popups" on={s.notify} onChange={(v) => set('notify', v)} />
            </Row>
            <Row title="Quiet hours" text="No Windows popups in this window. The bell still collects them.">
              <span className="quiet">
                <HourSelect label="Quiet from" value={s.quietFrom} onChange={(v) => set('quietFrom', v)} />
                <HourSelect label="Quiet until" value={s.quietTo} onChange={(v) => set('quietTo', v)} />
                <Toggle label="Quiet hours" on={s.quietHours} onChange={(v) => set('quietHours', v)} />
              </span>
            </Row>
            <Row title="Hold while I play" text="Popups wait until you close the game.">
              <Toggle label="Hold while I play" on={s.notifyHold} onChange={(v) => set('notifyHold', v)} />
            </Row>
            <Row title="Group into one popup" text="Several at once become one.">
              <Toggle label="Group into one popup" on={s.notifyGroup} onChange={(v) => set('notifyGroup', v)} />
            </Row>
            <Row title="Send a test" text="Shows one popup now, ignoring the rules above.">
              <button className="btn" disabled={!s.notify} onClick={() => window.atlas.notifyTest()}>Send a test</button>
            </Row>
          </section>

          <section className="widget">
            <div className="w-head">Per game</div>
            {state.games.map((g) => {
              const muted = s.notifyMute[g.id] === true;
              return (
                <Row key={g.id} title={<span className="set-game"><img src={g.icon} alt="" />{g.name}</span>} text={muted ? 'Muted: no bell, no popups' : 'All on'}>
                  <Toggle label={`Notifications for ${g.name}`} on={!muted} onChange={(v) => setMuted(g.id, !v)} />
                </Row>
              );
            })}
          </section>
        </div>
      </div>
    </div>
  );
}
