// Oppstart med Windows og "kjører nå"-status. Rene hjelpere, delt av main og renderer.

// Innstillinger som hører til oppstart. startWithWindows lagres hos operativsystemet (login item), ikke i store.
const SETTINGS = {
  defaults: { startMinimised: true }, // ved oppstart med Windows: bare systemstatusfeltet, ikke vindu
  valid: { startMinimised: (v) => typeof v === 'boolean' },
};
const LOGIN_KEY = 'startWithWindows';

// Bare Windows får "Start with Windows". Andre plattformer skjuler og avviser innstillingen.
const loginSupported = (platform) => platform === 'win32';

// Argumentene Windows starter Atlas med. --hidden = ingen vindu (main.cjs leser det).
function loginItemArgs(startMinimised) {
  return startMinimised === false ? [] : ['--hidden'];
}

// Innstillingene til app.setLoginItemSettings, eller null når verdien er ugyldig eller plattformen ikke støtter det.
function loginItem(enabled, startMinimised, platform = process.platform) {
  if (typeof enabled !== 'boolean' || !loginSupported(platform)) return null;
  return { openAtLogin: enabled, args: loginItemArgs(startMinimised) };
}

// Teksten i tittellinjen for spill som måles nå. Ingen tid, bare hvilke. null når ingenting kjører.
function runningChip(games = []) {
  const names = games.map((g) => g && (g.short || g.name)).filter(Boolean);
  if (!names.length) return null;
  return names.length === 1 ? `${names[0]} running` : `${names.length} games running`;
}

// Spillene fra state.playing som finnes i listen (ukjente id-er hoppes over, doble tas én gang).
function runningGames(playing, games = []) {
  const ids = new Set(Array.isArray(playing) ? playing : []);
  return games.filter((g) => ids.has(g.id));
}

module.exports = { SETTINGS, LOGIN_KEY, loginSupported, loginItemArgs, loginItem, runningChip, runningGames };
