import ScannerHealth from './ScannerHealth.jsx';
import ScannerActivity from './ScannerActivity.jsx';
import ScannerReview from './ScannerReview.jsx';

// {spill} › Account › Scanner. Skallet for visningene: Health (idé 76) og Activity (idé 73); Review (idé 74).
export default function Scanner({ game, mod, state, view, owned }) {
  if (view === 'activity') return <ScannerActivity game={game} mod={mod} state={state} owned={owned} />;
  if (view === 'review') return <ScannerReview game={game} mod={mod} state={state} />;
  return <ScannerHealth game={game} mod={mod} state={state} view={view} />;
}
