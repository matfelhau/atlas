// Alle innstillinger på ett sted: standardverdier og validering.
// Nye innstillinger legges til her; ukjente nøkler avvises.
const { SETTINGS: NOTIFY, migrate } = require('./notify.cjs');
const { SETTINGS: OVERVIEW } = require('./overview.cjs');

const DEFAULTS = {
  keepRunning: true,      // lukk vindu = fortsett i systemstatusfeltet
  paused: false,          // pause all tidsmåling
  disabledGames: [],      // spill som ikke skal måles
  demo: true,             // vis demo-data (midlertidig, til ekte data finnes)
  scanner: true,          // les karakterskjermene i Genshin mens spillet er åpent (bare skjermen)
  ...OVERVIEW.defaults,   // spilloversikt: Compact/Rich og siste side per spill
  ...NOTIFY.defaults,     // varsler: Windows-hovedbryter, Bell/Windows per type, gruppering, dempede spill, hold, stille timer
};

const VALID = {
  keepRunning: (v) => typeof v === 'boolean',
  paused: (v) => typeof v === 'boolean',
  demo: (v) => typeof v === 'boolean',
  scanner: (v) => typeof v === 'boolean',
  ...OVERVIEW.valid,
  ...NOTIFY.valid,
  disabledGames: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
};

// Bare kjente nøkler: gamle innstillinger som ikke finnes lenger (f.eks. genshinUid) hoppes over.
function read(data) {
  const saved = migrate(data.settings || {}); // gamle varselnøkler får samme betydning i nye
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, Object.hasOwn(saved, k) ? saved[k] : v]));
}

function write(data, key, value) {
  if (!VALID[key] || !VALID[key](value)) return false;
  data.settings = { ...read(data), [key]: value };
  return true;
}

module.exports = { read, write };
