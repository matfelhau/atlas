import ScannerHealth from './ScannerHealth.jsx';

// Genshin › Account › Scanner. Skallet for visningene (Health nå; Activity og Review kommer fra idé 73 og 74).
export default function Scanner({ game, state, view }) {
  return <ScannerHealth game={game} state={state} view={view} />;
}
