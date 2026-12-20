import { INSIGHTS_VIEWS, insightsView, insightsHref, insightsLayout, insightsMenu } from '../nav.js';
import Report from './Report.jsx';
import ComparePlay from './ComparePlay.jsx';
import Timeline from './Timeline.jsx';
import Roadmap from './Roadmap.jsx';
import Resolutions from './Resolutions.jsx';
import Shift from './Shift.jsx';
import Wrapped from './Wrapped.jsx';
import Pulls from './Pulls.jsx';
import First30 from './First30.jsx';

import SideMenu from '../SideMenu.jsx';
import { closedFor, toggleSection } from '../sideMenu.js';
import shared from '../../electron/sidemenu.cjs';
const { withClosed } = shared;

export function InsightsShell({ view, views = INSIGHTS_VIEWS, closed = [], onToggle, children }) {
  const menu = insightsLayout(views) === 'menu' ? insightsMenu(views) : null;
  const section = menu?.find((s) => s.items.some((item) => item.key === view));
  const entry = section?.items.find((item) => item.key === view);
  const body = <div className="insights-body">{children}</div>;
  return (
    <div className="page insights-page">
      <header className="page-head">
        <h1>Insights</h1>
        <span className="muted">All games</span>
      </header>
      {menu ? (
        <div className="ws">
          <SideMenu menu={menu} current={view} label="Insights sections" closed={closed} onToggle={onToggle} />
          <div className="ws-body">
            {entry && <div className="ws-head"><span className="ws-crumb">{section.label}</span><h2>{entry.label}</h2></div>}
            {body}
          </div>
        </div>
      ) : (
        <>
          <div className="tabs">
            {views.map(([key, label]) => <a key={key} href={insightsHref(key)} className={key === view ? 'on' : ''}>{label}</a>)}
          </div>
          {body}
        </>
      )}
    </div>
  );
}

export default function Insights({ state, route, setPulls, setResolutions }) {
  const { view, param } = insightsView(route);
  const setting = state.settings?.menuClosed;
  const closed = closedFor(setting, 'insights');
  const onToggle = (key) => {
    const next = withClosed(setting, 'insights', toggleSection(insightsMenu(INSIGHTS_VIEWS), closed, key));
    if (next) window.atlas.setSetting('menuClosed', next);
  };
  return (
    <InsightsShell view={view} closed={closed} onToggle={onToggle}>
      {view === 'report' ? <Report key={param} state={state} month={param || undefined} />
        : view === 'compare' ? <ComparePlay state={state} />
        : view === 'first30' ? <First30 state={state} param={param} />
        : view === 'timeline' ? <Timeline key={param} state={state} year={/^\d{4}$/.test(param) ? Number(param) : undefined} />
        : view === 'shift' ? <Shift key={param} state={state} year={/^\d{4}$/.test(param) ? Number(param) : undefined} />
        : view === 'wrapped' ? <Wrapped key={param} state={state} period={param || undefined} />
        : view === 'roadmap' ? <Roadmap state={state} />
        : view === 'resolutions' ? <Resolutions state={state} year={param} setResolutions={setResolutions} />
        : <Pulls state={state} setPulls={setPulls} />}
    </InsightsShell>
  );
}
