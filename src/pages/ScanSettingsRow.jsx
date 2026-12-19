import { scanText } from '../character.js';
import { Toggle } from '../settingsParts.jsx';

// Settings › Games › Read character screens. The games named here are the ones with an active reader (state.scanner has a key
// for each), so a game appears the day its first reader is switched on. Rendered as one row of the settings list.
export function scanSummary(state) {
  const games = (state.games || []).filter((g) => state.scanner?.[g.id]);
  const names = games.map((g) => g.short).join(', ');
  const on = !!state.settings?.scanner;
  return {
    games,
    // "{names} builds. {scan text}", or a line saying nothing can be read yet.
    text: games.length ? `${names} builds. ${scanText(on, state.builds?.[games[0].id]?.scan)}` : 'No game can be read yet.',
  };
}

export function scanRow(state, set) {
  const { games, text } = scanSummary(state);
  const many = games.length > 1;
  return {
    id: 'scan', section: 'games', title: 'Read character screens',
    text,
    detail: games.length ? scanText(!!state.settings?.scanner, state.builds?.[games[0].id]?.scan) : text,
    control: (
      <span className="set-buttons">
        {games.map((g) => [
          <a key={`s-${g.id}`} className="text-btn" href={`#/game/${g.id}/characters/scan-status`}>See what is scanned{many ? ` (${g.short})` : ''}</a>,
          <a key={`h-${g.id}`} className="text-btn" href={`#/game/${g.id}/scanner/health`}>Scanner health{many ? ` (${g.short})` : ''}</a>,
        ])}
        <Toggle label="Read character screens" on={!!state.settings?.scanner} onChange={set} />
      </span>
    ),
  };
}
