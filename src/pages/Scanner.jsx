import ScannerHealth from './ScannerHealth.jsx';
import ScannerActivity from './ScannerActivity.jsx';

// Genshin › Account › Scanner. Skallet for visningene: Health (idé 76) og Activity (idé 73); Review kommer fra idé 74.
export default function Scanner({ game, mod, state, view, owned }) {
  if (view === 'activity') return <ScannerActivity game={game} mod={mod} state={state} owned={owned} />;
  return <ScannerHealth game={game} state={state} view={view} />;
}
