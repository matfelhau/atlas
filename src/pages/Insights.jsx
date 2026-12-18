import { INSIGHTS_VIEWS, insightsView, insightsHref } from '../nav.js';
import Report from './Report.jsx';
import ComparePlay from './ComparePlay.jsx';
import Timeline from './Timeline.jsx';
import Shift from './Shift.jsx';
import Wrapped from './Wrapped.jsx';
import Pulls from './Pulls.jsx';
import First30 from './First30.jsx';

// Tverrspill-innsikt: én side med understrekede faner. Rute: #/insights/<visning>[/<param>] (se insightsView i src/nav.js).
export default function Insights({ state, route, setPulls }) {
  const { view, param } = insightsView(route);
  return (
    <div className="page insights-page">
      <header className="page-head">
        <h1>Insights</h1>
        <span className="muted">All games</span>
      </header>
      <div className="tabs">
        {INSIGHTS_VIEWS.map(([key, label]) => <a key={key} href={insightsHref(key)} className={key === view ? 'on' : ''}>{label}</a>)}
      </div>
      <div className="insights-body">
        {view === 'report' ? <Report key={param} state={state} month={param || undefined} />
          : view === 'compare' ? <ComparePlay state={state} />
          : view === 'first30' ? <First30 state={state} param={param} />
          : view === 'timeline' ? <Timeline key={param} state={state} year={/^\d{4}$/.test(param) ? Number(param) : undefined} />
          : view === 'shift' ? <Shift key={param} state={state} year={/^\d{4}$/.test(param) ? Number(param) : undefined} />
          : view === 'wrapped' ? <Wrapped key={param} state={state} period={param || undefined} />
          : <Pulls state={state} setPulls={setPulls} />}
      </div>
    </div>
  );
}
